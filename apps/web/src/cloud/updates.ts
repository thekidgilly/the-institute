/**
 * App updates. Every push to the GitHub repository rebuilds the game and publishes it with a
 * version file (`updates/latest.json`) and a zip of the web bundle.
 *
 * - In the Android app, a new version downloads by itself and installs the next time the app
 *   starts; "Update now" switches to it at once (no reinstall). If a new bundle fails to start,
 *   the updater falls back to the previous one.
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
  /** SHA-256 of the zip (hex). The updater refuses a bundle without it. */
  checksum?: string;
}

interface UpdateState {
  native: boolean;
  current: string;
  latest: Latest | null;
  status: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'current' | 'error';
  message: string;
  checkedAt: number;
  /** Download progress 0..100 while fetching an update in the app. */
  percent: number;
}

export const useUpdates = create<UpdateState>(() => ({ native: false, current: APP_VERSION, latest: null, status: 'idle', message: '', checkedAt: 0, percent: 0 }));

const STALL_MS = 60_000;

/** Download a bundle with progress, failing if it stalls (some phones never finish otherwise). */
let inflight: { version: string; job: Promise<{ id: string }> } | null = null;

/** One download per version: the background stage and the Update button share it. */
function downloadBundle(latest: Latest): Promise<{ id: string }> {
  if (inflight?.version === latest.version) return inflight.job;
  const job = fetchBundle(latest).finally(() => {
    if (inflight?.job === job) inflight = null;
  });
  inflight = { version: latest.version, job };
  return job;
}

async function fetchBundle(latest: Latest): Promise<{ id: string }> {
  const u = await updater();
  // Already downloaded (an earlier try that finished, or a half-finished one): use it, or clear it out.
  try {
    const { bundles } = await u.list();
    for (const b of bundles as { id: string; version: string; status: string }[]) {
      if (b.version !== latest.version) continue;
      if (b.status === 'success' || b.status === 'pending') return { id: b.id };
      await u.delete({ id: b.id }).catch(() => undefined);
    }
  } catch {
    /* older plugin: just download */
  }
  // The updater verifies every bundle against its SHA-256 and rejects a download without one (this
  // is why earlier versions sat at 0%: the download was refused before it started).
  if (!latest.checksum) throw new Error('This update has no checksum. Try again in a few minutes.');
  let last = Date.now();
  const sub = await u.addListener('download', (e: { percent: number }) => {
    last = Date.now();
    useUpdates.setState({ percent: Math.max(useUpdates.getState().percent, Math.round(e.percent)) });
  });
  try {
    const job = u.download({ url: new URL(latest.url, UPDATE_BASE).toString(), version: latest.version, checksum: latest.checksum });
    const watchdog = new Promise<never>((_, reject) => {
      const t = setInterval(() => {
        if (Date.now() - last > STALL_MS) {
          clearInterval(t);
          reject(new Error('The download stalled.'));
        }
      }, 2000);
      void job.finally(() => clearInterval(t));
    });
    return await Promise.race([job, watchdog]);
  } finally {
    void sub.remove();
  }
}

/** A short reason for a failed update, without the plugin's stack noise. */
function friendly(e: unknown): string {
  const m = (e as Error)?.message || String(e);
  if (/stalled/i.test(m)) return 'The download stalled. Check your connection and tap Update again.';
  if (/checksum/i.test(m)) return 'The update did not verify. Tap Update again.';
  if (/network|connect|host|timeout/i.test(m)) return 'No connection to the update server. Tap Update again.';
  return `The update did not finish (${m.slice(0, 80)}). Tap Update again.`;
}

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
  if (st.status === 'downloading' || inflight) return;
  useUpdates.setState({ status: 'checking', message: '' });
  try {
    const r = await fetch(new URL('updates/latest.json', UPDATE_BASE).toString() + `?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`Update server answered ${r.status}`);
    const latest = (await r.json()) as Latest;
    const avail = isNewer(latest.version, useUpdates.getState().current);
    if (avail && useUpdates.getState().status === 'ready' && staged === latest.version) return;
    useUpdates.setState({ latest, status: avail ? 'available' : 'current', checkedAt: Date.now() });
    // In the app, fetch it straight away and stage it: it installs the next time the app starts
    // (or at once, from the banner).
    if (avail && useUpdates.getState().native) void stage(latest);
  } catch (e) {
    useUpdates.setState({ status: 'error', message: (e as Error).message, checkedAt: Date.now() });
  }
}

let staged = '';
let stagedId = '';

async function stage(latest: Latest): Promise<void> {
  if (staged === latest.version) return;
  try {
    useUpdates.setState({ status: 'downloading', message: '', percent: 0 });
    const u = await updater();
    const bundle = await downloadBundle(latest);
    await u.next({ id: bundle.id });
    staged = latest.version;
    stagedId = bundle.id;
    useUpdates.setState({ status: 'ready', message: '' });
  } catch (e) {
    useUpdates.setState({ status: 'error', message: friendly(e), percent: 0 });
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
    const u = await updater();
    if (stagedId && staged === latest.version) {
      await u.set({ id: stagedId }); // reloads into the new version
      return;
    }
    useUpdates.setState({ status: 'downloading', message: '', percent: 0 });
    const bundle = await downloadBundle(latest);
    useUpdates.setState({ status: 'ready' });
    await u.set({ id: bundle.id }); // reloads into the new version
  } catch (e) {
    useUpdates.setState({ status: 'error', message: friendly(e), percent: 0 });
  }
}
