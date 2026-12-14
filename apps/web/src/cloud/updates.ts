/**
 * App updates. Every push to the GitHub repository rebuilds the game and publishes it with a
 * version file (`updates/latest.json`: version, zip, SHA-256 and size) and a zip of the web bundle.
 *
 * In the Android app the update is done here, in plain code we control, with no updater plugin:
 *  1. fetch the zip from GitHub Pages, showing real progress, and stop if it stalls;
 *  2. check its SHA-256 against latest.json;
 *  3. unzip it and write the files into the app's own storage (`files/updates/<version>/`);
 *  4. point the app's web view at that folder (Capacitor's built-in WebView.setServerBasePath),
 *     which reloads into the new version at once.
 * The new version makes itself the one the app opens with once it has started (persistServerBasePath),
 * so a bundle that fails to start is never kept. Installing a new APK always starts from the APK's
 * own files again (Capacitor ignores the saved folder after a new install).
 *
 * On the desktop site the new version is already online; "Update" just reloads the page.
 */
import { Capacitor, WebView } from '@capacitor/core';
import { create } from 'zustand';

declare const __APP_VERSION__: string;
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
export const UPDATE_BASE: string = (import.meta.env.VITE_UPDATE_URL as string | undefined) ?? 'https://thekidgilly.github.io/the-institute/';

export interface Latest {
  version: string;
  url: string;
  date?: string;
  notes?: string;
  /** SHA-256 of the zip (hex). */
  checksum?: string;
  /** Size of the zip in bytes (for progress when the server sends no length). */
  size?: number;
}

interface UpdateState {
  native: boolean;
  current: string;
  latest: Latest | null;
  status: 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'current' | 'error';
  message: string;
  checkedAt: number;
  /** Progress 0..100 while fetching and installing an update in the app. */
  percent: number;
  /** What the update is doing right now (shown under the bar). */
  step: string;
}

export const useUpdates = create<UpdateState>(() => ({ native: false, current: APP_VERSION, latest: null, status: 'idle', message: '', checkedAt: 0, percent: 0, step: '' }));

const PENDING_KEY = 'institute.update.pending';
const STALL_MS = 30_000;

interface Pending {
  version: string;
  path: string;
}

function readPending(): Pending | null {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    return raw ? (JSON.parse(raw) as Pending) : null;
  } catch {
    return null;
  }
}

function writePending(p: Pending | null): void {
  try {
    if (p) localStorage.setItem(PENDING_KEY, JSON.stringify(p));
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    /* storage unavailable */
  }
}

const isNative = () => {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
};

async function fs() {
  return import('@capacitor/filesystem');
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

/** A short reason for a failed update. */
function friendly(e: unknown): string {
  const m = (e as Error)?.message || String(e);
  if (/stalled/i.test(m)) return 'The download stalled. Check your connection and tap Try again.';
  if (/checksum|verify/i.test(m)) return 'The download did not verify. Tap Try again.';
  if (/fetch|network|failed to load|connect/i.test(m)) return 'No connection to the update server. Tap Try again.';
  return `The update did not finish (${m.slice(0, 90)}). Tap Try again.`;
}

const set = (p: Partial<UpdateState>) => useUpdates.setState(p);

export async function init(): Promise<void> {
  const native = isNative();
  set({ native, current: APP_VERSION });
  if (native) {
    try {
      const { path } = await WebView.getServerBasePath();
      const pending = readPending();
      // An update downloaded last time and not switched to yet: switch now (this reloads the app).
      if (pending && isNewer(pending.version, APP_VERSION) && pending.path !== path) {
        writePending(null);
        await WebView.setServerBasePath({ path: pending.path });
        return;
      }
      if (pending && !isNewer(pending.version, APP_VERSION)) writePending(null);
      // Running a downloaded version: once it has been up a few seconds, open with it from now on.
      if (path && path.includes('/updates/')) setTimeout(() => void WebView.persistServerBasePath().catch(() => undefined), 8000);
      setTimeout(() => void cleanup(path), 15000);
    } catch {
      /* web view plugin unavailable: just check */
    }
  }
  if (APP_VERSION === 'dev' && !native) return;
  void check();
  setInterval(() => void check(), 15 * 60_000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - useUpdates.getState().checkedAt > 60_000) void check();
  });
}

let job: Promise<Pending> | null = null;
let jobVersion = '';

export async function check(): Promise<void> {
  const st = useUpdates.getState();
  if (st.status === 'downloading' || job) return;
  set({ status: 'checking', message: '' });
  try {
    const r = await fetch(new URL('updates/latest.json', UPDATE_BASE).toString() + `?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`Update server answered ${r.status}`);
    const latest = (await r.json()) as Latest;
    const avail = isNewer(latest.version, useUpdates.getState().current);
    const pending = readPending();
    if (avail && pending?.version === latest.version) {
      set({ latest, status: 'ready', checkedAt: Date.now(), percent: 100 });
      return;
    }
    set({ latest, status: avail ? 'available' : 'current', checkedAt: Date.now() });
    // In the app, fetch it straight away; it switches over when you tap Update (or next time it opens).
    if (avail && useUpdates.getState().native) void download(latest).catch(() => undefined);
  } catch (e) {
    set({ status: 'error', message: friendly(e), checkedAt: Date.now() });
  }
}

/** Download, verify, unzip and store a version. One job per version: the background check and the
 * Update button share it. */
function download(latest: Latest): Promise<Pending> {
  if (job && jobVersion === latest.version) return job;
  jobVersion = latest.version;
  set({ status: 'downloading', message: '', percent: 0, step: 'Connecting' });
  job = install(latest)
    .then((p) => {
      writePending(p);
      set({ status: 'ready', percent: 100, step: '' });
      return p;
    })
    .catch((e) => {
      set({ status: 'error', message: friendly(e), percent: 0, step: '' });
      throw e;
    })
    .finally(() => {
      job = null;
    });
  return job;
}

async function install(latest: Latest): Promise<Pending> {
  const bytes = await fetchZip(latest);
  set({ step: 'Verifying', percent: 82 });
  if (latest.checksum) {
    const sum = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    if (sum !== latest.checksum.toLowerCase()) throw new Error('checksum mismatch');
  }
  set({ step: 'Unpacking', percent: 85 });
  const { unzipSync } = await import('fflate');
  const files = Object.entries(unzipSync(bytes)).filter(([name]) => !name.endsWith('/'));
  if (!files.some(([name]) => name === 'index.html')) throw new Error('the update has no index.html');
  const { Filesystem, Directory } = await fs();
  const dir = `updates/${latest.version}`;
  await Filesystem.rmdir({ path: dir, directory: Directory.Data, recursive: true }).catch(() => undefined);
  let done = 0;
  for (const [name, data] of files) {
    await Filesystem.writeFile({ path: `${dir}/${name}`, data: toBase64(data), directory: Directory.Data, recursive: true });
    done++;
    set({ step: 'Installing', percent: 85 + Math.round((done / files.length) * 15) });
  }
  const { uri } = await Filesystem.getUri({ path: dir, directory: Directory.Data });
  return { version: latest.version, path: decodeURIComponent(uri.replace(/^file:\/\//, '')) };
}

/** Fetch the zip with progress (0..80%), aborting if no bytes arrive for a while. */
async function fetchZip(latest: Latest): Promise<Uint8Array> {
  const ctrl = new AbortController();
  let last = Date.now();
  const watchdog = setInterval(() => {
    if (Date.now() - last > STALL_MS) ctrl.abort();
  }, 1000);
  try {
    const res = await fetch(new URL(latest.url, UPDATE_BASE).toString() + `?t=${Date.now()}`, { cache: 'no-store', signal: ctrl.signal });
    if (!res.ok || !res.body) throw new Error(`Update server answered ${res.status}`);
    const total = Number(res.headers.get('content-length')) || latest.size || 0;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let got = 0;
    set({ step: 'Downloading' });
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      last = Date.now();
      const pct = total ? Math.min(80, Math.round((got / total) * 80)) : Math.min(78, Math.round(got / 50_000));
      if (pct !== useUpdates.getState().percent) set({ percent: pct });
    }
    const out = new Uint8Array(got);
    let o = 0;
    for (const c of chunks) {
      out.set(c, o);
      o += c.length;
    }
    return out;
  } catch (e) {
    if (ctrl.signal.aborted) throw new Error('The download stalled.');
    throw e;
  } finally {
    clearInterval(watchdog);
  }
}

function toBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Remove downloaded versions other than the one running and the one waiting. */
async function cleanup(running: string): Promise<void> {
  try {
    const { Filesystem, Directory } = await fs();
    const current = useUpdates.getState().current;
    if (!/^\d+(?:\.\d+)*$/.test(current)) return;
    const keep = new Set([running, readPending()?.path].filter(Boolean) as string[]);
    const { files } = await Filesystem.readdir({ path: 'updates', directory: Directory.Data });
    for (const f of files) {
      // A background download can still be writing a newer directory and will only
      // mark it pending after its last write. Never collect a newer version.
      if (!/^\d+(?:\.\d+)*$/.test(f.name) || !isNewer(current, f.name)) continue;
      const { uri } = await Filesystem.getUri({ path: `updates/${f.name}`, directory: Directory.Data });
      const p = decodeURIComponent(uri.replace(/^file:\/\//, ''));
      if (![...keep].some((k) => k.replace(/\/$/, '') === p.replace(/\/$/, ''))) await Filesystem.rmdir({ path: `updates/${f.name}`, directory: Directory.Data, recursive: true }).catch(() => undefined);
    }
  } catch {
    /* nothing downloaded yet */
  }
}

/** Apply the latest version: in the app, download if needed and switch to it; on the web, reload. */
export async function apply(beforeReload?: () => Promise<void>): Promise<void> {
  if (!useUpdates.getState().latest) await check();
  const latest = useUpdates.getState().latest;
  if (!latest) return;
  if (!useUpdates.getState().native) {
    await beforeReload?.().catch(() => undefined);
    location.reload();
    return;
  }
  try {
    const pending = readPending();
    const target = pending?.version === latest.version ? pending : await download(latest);
    await beforeReload?.().catch(() => undefined);
    set({ step: 'Restarting' });
    writePending(null);
    await WebView.setServerBasePath({ path: target.path }); // reloads into the new version
  } catch (e) {
    set({ status: 'error', message: friendly(e), percent: 0, step: '' });
  }
}
