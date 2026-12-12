import { describe, expect, it, vi } from 'vitest';

const calls: { download: unknown[]; next: unknown[] } = { download: [], next: [] };
let listener: ((e: { percent: number }) => void) | null = null;
const seen: number[] = [];

vi.mock('@capgo/capacitor-updater', () => ({
  CapacitorUpdater: {
    list: async () => ({ bundles: [] }),
    delete: async () => undefined,
    addListener: async (_: string, cb: (e: { percent: number }) => void) => {
      listener = cb;
      return { remove: async () => undefined };
    },
    download: async (o: unknown) => {
      calls.download.push(o);
      for (const p of [0, 5, 40, 70, 100]) {
        listener?.({ percent: p });
        await new Promise((r) => setTimeout(r, 1));
      }
      return { id: 'bundle-1', version: '9.9.9' };
    },
    next: async (o: unknown) => {
      calls.next.push(o);
    },
    set: async () => undefined,
  },
}));

describe('in-app update download (Android)', () => {
  it('passes the checksum, reports progress and stages the bundle', async () => {
    const { check, useUpdates } = await import('../src/cloud/updates');
    useUpdates.subscribe((s) => seen.push(s.percent));
    useUpdates.setState({ native: true, current: '1.0.1', status: 'idle' });
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ version: '9.9.9', url: 'updates/9.9.9.zip', checksum: 'ab'.repeat(32) }))) as typeof fetch;
    await check();
    await vi.waitFor(() => expect(useUpdates.getState().status).toBe('ready'));
    expect(calls.download[0]).toMatchObject({ version: '9.9.9', checksum: 'ab'.repeat(32) });
    expect(String((calls.download[0] as { url: string }).url)).toMatch(/updates\/9\.9\.9\.zip$/);
    expect(calls.next[0]).toEqual({ id: 'bundle-1' });
    expect(seen).toContain(40);
    expect(useUpdates.getState().percent).toBe(100);
  });
});
