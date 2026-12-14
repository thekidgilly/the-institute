// @vitest-environment jsdom
import { createHash, randomBytes } from 'node:crypto';
import { zipSync, strToU8 } from 'fflate';
import { describe, expect, it, vi } from 'vitest';

// In-memory stand-ins for the Android app: the web view and the app's file storage.
const directories: string[] = [];
const removed: string[] = [];
const written = new Map<string, string>();
const web = { base: '/android_asset/public', setTo: [] as string[], persisted: 0 };

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true },
  WebView: {
    getServerBasePath: async () => ({ path: web.base }),
    setServerBasePath: async ({ path }: { path: string }) => {
      web.setTo.push(path);
    },
    persistServerBasePath: async () => {
      web.persisted++;
    },
  },
}));

vi.mock('@capacitor/filesystem', () => ({
  Directory: { Data: 'DATA' },
  Filesystem: {
    rmdir: async ({ path }: { path: string }) => { removed.push(path); },
    writeFile: async ({ path, data }: { path: string; data: string }) => {
      written.set(path, data);
      return { uri: `file:///data/user/0/app/files/${path}` };
    },
    getUri: async ({ path }: { path: string }) => ({ uri: `file:///data/user/0/app/files/${path}` }),
    readdir: async () => ({ files: directories.map(name => ({ name })) }),
  },
}));

const zip = zipSync({ 'index.html': strToU8('<!doctype html><title>new</title>'), 'assets/app.js': strToU8('console.log(1)'), 'brand/logo.png': new Uint8Array(randomBytes(20000)) });
const sum = createHash('sha256').update(zip).digest('hex');

function serve(latest: object, body: Uint8Array) {
  globalThis.fetch = vi.fn(async (url: string | URL) => {
    if (String(url).includes('latest.json')) return new Response(JSON.stringify(latest));
    // Stream the zip in small chunks so progress moves.
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < body.length; i += 1024) c.enqueue(body.subarray(i, i + 1024));
        c.close();
      },
    });
    return new Response(stream, { headers: { 'content-length': String(body.length) } });
  }) as typeof fetch;
}

describe('in-app update (Android, no updater plugin)', () => {
  it('downloads with progress, verifies, unpacks into app storage and switches the web view to it', async () => {
    const { apply, check, useUpdates } = await import('../src/cloud/updates');
    const seen = new Set<number>();
    useUpdates.subscribe((s) => seen.add(s.percent));
    useUpdates.setState({ native: true, current: '1.0.1', status: 'idle' });
    serve({ version: '9.9.9', url: 'updates/9.9.9.zip', checksum: sum, size: zip.length }, zip);
    await check();
    await vi.waitFor(() => expect(useUpdates.getState().status).toBe('ready'));
    expect([...seen].some((p) => p > 0 && p < 80)).toBe(true); // real download progress
    expect(useUpdates.getState().percent).toBe(100);
    expect([...written.keys()].sort()).toEqual(['updates/9.9.9/assets/app.js', 'updates/9.9.9/brand/logo.png', 'updates/9.9.9/index.html']);
    expect(atob(written.get('updates/9.9.9/index.html')!)).toContain('<title>new</title>');
    await apply();
    expect(web.setTo).toEqual(['/data/user/0/app/files/updates/9.9.9']);
  });

  it('keeps a newer update directory while it is still being written', async () => {
    vi.resetModules();
    vi.useFakeTimers();
    try {
      localStorage.clear();
      const { init, useUpdates } = await import('../src/cloud/updates');
      serve({version: '1.0.50'}, zip);
      await init();
      useUpdates.setState({current: '1.0.50'});
      directories.push('1.0.49', '1.0.50', '1.0.51');
      removed.length = 0;
      await vi.advanceTimersByTimeAsync(15000);
      expect(removed).toEqual(['updates/1.0.49']);
    } finally {
      directories.length = 0;
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('refuses a download whose checksum does not match, and says so', async () => {
    vi.resetModules();
    const { check, useUpdates } = await import('../src/cloud/updates');
    useUpdates.setState({ native: true, current: '1.0.1', status: 'idle' });
    localStorage.clear();
    serve({ version: '9.9.8', url: 'updates/9.9.8.zip', checksum: 'ab'.repeat(32) }, zip);
    await check();
    await vi.waitFor(() => expect(useUpdates.getState().status).toBe('error'));
    expect(useUpdates.getState().message).toMatch(/did not verify/);
  });
});
