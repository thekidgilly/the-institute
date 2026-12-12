/**
 * App updates. Every push to the GitHub repository rebuilds the game and publishes it with a
 * version file (`updates/latest.json`) and a zip of the web bundle.
 *
 * - In the Android app, "Update" downloads that bundle and switches to it (no reinstall). If a
 *   new bundle fails to start, the updater falls back to the previous one.
 * - On the desktop site the new version is already online; "Update" just reloads the page.
 */
import { create } from 'zustand';

declare const __APP_VERSION__: string;
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
export const UPDATE_BASE: string = (import.meta.env.VITE_UPDATE_URL as string | undefined) ?? 'https://thekidgilly.github.io/the-institute/';

export interface Latest {
  version: string;
  url: string;
  date?: string;
  notes?: string;
}

interface UpdateState {
  native: boolean;
  current: string;
  latest: Latest | null;
  status: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'current' | 'error';
  message: string;
  checkedAt: number;
}

export const useUpdates = create<UpdateState>(() => ({ native: false, current: APP_VERSION, latest: null, status: 'idle', message: '', checkedAt: 0 }));

const isNative = () => !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();

async function updater() {
  const m = await import('@capgo/capacitor-updater');
  return m.CapacitorUpdater;
}

/** Newer by dotted numbers (1.0.12 > 1.0.9); any difference counts when not numeric. */
export function isNewer(latest: string, current: string): boolean {
  if (!latest || latest === current) return false;
  const a = latest.split('.').map(Number);
  const b = current.split('.').map(Number);
  if (a.some(Number.isNaN) || b.some(Number.isNaN)) return current === 'dev' ? false : latest !== current;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d > 0;
  }
  return false;
}

export async function init(): Promise<void> {
  const native = isNative();
  useUpdates.setState({ native });
  if (native) {
    try {
      const u = await updater();
      // Tell the updater this bundle started fine, so it does not roll back.
      await u.notifyAppReady();
      const cur = await u.current();
      const v = cur.bundle?.version && cur.bundle.version !== 'builtin' ? cur.bundle.version : APP_VERSION;
      useUpdates.setState({ current: v });
    } catch {
      /* plugin missing in this build */
    }
  }
  if (APP_VERSION === 'dev' && !native) return;
  void check();
  setInterval(() => void check(), 15 * 60_000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - useUpdates.getState().checkedAt > 60_000) void check();
  });
}

export async function check(): Promise<void> {
  const st = useUpdates.getState();
  if (st.status === 'downloading') return;
  useUpdates.setState({ status: 'checking', message: '' });
  try {
    const r = await fetch(new URL('updates/latest.json', UPDATE_BASE).toString() + `?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`Update server answered ${r.status}`);
    const latest = (await r.json()) as Latest;
    const avail = isNewer(latest.version, useUpdates.getState().current);
    useUpdates.setState({ latest, status: avail ? 'available' : 'current', checkedAt: Date.now() });
  } catch (e) {
    useUpdates.setState({ status: 'error', message: (e as Error).message, checkedAt: Date.now() });
  }
}

/** Apply the latest version: download and switch bundles in the app, reload on the web. */
export async function apply(beforeReload?: () => Promise<void>): Promise<void> {
  const st = useUpdates.getState();
  if (!st.latest) await check();
  const latest = useUpdates.getState().latest;
  if (!latest) return;
  await beforeReload?.().catch(() => undefined);
  if (!st.native) {
    location.reload();
    return;
  }
  try {
    useUpdates.setState({ status: 'downloading', message: '' });
    const u = await updater();
    const url = new URL(latest.url, UPDATE_BASE).toString();
    const bundle = await u.download({ url, version: latest.version });
    useUpdates.setState({ status: 'ready' });
    await u.set({ id: bundle.id }); // reloads into the new version
  } catch (e) {
    useUpdates.setState({ status: 'error', message: (e as Error).message });
  }
}
