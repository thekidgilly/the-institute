/**
 * App updates. Every push to the GitHub repository rebuilds the game and publishes it with a
 * version file (`updates/latest.json`) and zips of the web bundle.
 *
 * In the Android app the update is done here, in plain code we control, with no updater plugin:
 *  1. fetch the complete zip (`latest.full`) from GitHub Pages, showing real progress, and stop if it stalls;
 *  2. check its SHA-256;
 *  3. unzip it into a folder of its own in the app's storage (`files/updates/<version>-<stamp>/`),
 *     then read every file back to make sure it is all there;
 *  4. point the app's web view at that folder (Capacitor's built-in WebView.setServerBasePath).
 * A new version becomes the one the app opens with (persistServerBasePath) only once it has
 * actually started: the map is loaded and the screen is up. One that never starts is never kept,
 * and the next launch opens the last version that worked.
 *
 * Every bundle carries `bundle.json`, the size of each of its files. Once started, a downloaded
 * version checks its own folder against it, and if anything is missing it fetches the complete
 * bundle again and switches to that. Old downloads are cleared only when nothing is being written.
 *
 * Apps up to 1.0.51 use `latest.url`, and could delete a download while it was still being
 * written: for them `url` is a small core zip (the code, written last and fast) that starts and then
 * repairs itself from the complete zip.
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
  /** The complete bundle. `url` may be a smaller core bundle meant for apps up to 1.0.51. */
  full?: { url: string; checksum?: string; size?: number };
}

interface UpdateState {
  applying: boolean;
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

export const useUpdates = create<UpdateState>(() => ({ applying: false, native: false, current: APP_VERSION, latest: null, status: 'idle', message: '', checkedAt: 0, percent: 0, step: '' }));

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

/** The folder the web view is serving from (a downloaded version, or the APK's own `public`). */
let running = '';
/** Settles once init() has asked the web view which folder it is serving. */
let runningKnown: Promise<void> = Promise.resolve();
/** The update folder being written right now (never cleared away while it is). */
let writing = '';
let beforeSwitch: (() => Promise<void> | void) | null = null;

/** Save the game before the app switches to another version (it reloads). */
export function setBeforeSwitch(fn: () => Promise<void> | void): void {
  beforeSwitch = fn;
}

/* A version the app switched to that never got as far as started() is remembered, so a version
   that cannot start on this phone is not switched to again and again by itself. */
const TRYING_KEY = 'institute.update.trying';
const FAILED_KEY = 'institute.update.failed';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJson(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}
const failedStarts = (version: string) => readJson<Record<string, number>>(FAILED_KEY, {})[version] ?? 0;

/** The folder being switched to (kept by cleanup while the web view reloads into it). */
let switching = '';

/**
 * Wait for a save before restarting, but not for ever: the game is already saved on the phone, and
 * the cloud copy of a big map on a slow connection could take minutes (Update looked frozen).
 * Whatever is still uploading carries on at the next sync.
 */
const SAVE_WAIT_MS = 5_000;
function briefly(work: (() => Promise<void> | void) | null | undefined): Promise<void> {
  if (!work) return Promise.resolve();
  return Promise.race([Promise.resolve().then(work).catch(() => undefined), new Promise<void>((r) => setTimeout(r, SAVE_WAIT_MS))]);
}

async function switchTo(p: Pending, fallbackSave?: () => Promise<void>): Promise<void> {
  set({ step: 'Saving' });
  await briefly(beforeSwitch ?? fallbackSave);
  set({ step: 'Restarting' });
  switching = p.path;
  writePending(null);
  writeJson(TRYING_KEY, { version: p.version, path: p.path });
  await WebView.setServerBasePath({ path: p.path }); // reloads into that version
}

/** `updates/<dir>` for a folder in the app's storage, or '' for the APK's own files. */
function relDir(path: string): string {
  const i = path.indexOf('/updates/');
  return i < 0 ? '' : path.slice(i + 1).replace(/\/$/, '');
}

export async function init(): Promise<void> {
  const native = isNative();
  set({ native, current: APP_VERSION });
  if (native) {
    let known = () => {};
    runningKnown = new Promise<void>((r) => (known = r));
    try {
      const { path } = await WebView.getServerBasePath().finally(known);
      running = path ?? '';
      // Switched to another version last time and it never started: count it against that version.
      const trying = readJson<Pending | null>(TRYING_KEY, null);
      if (trying && trying.path !== running) {
        const failed = readJson<Record<string, number>>(FAILED_KEY, {});
        failed[trying.version] = (failed[trying.version] ?? 0) + 1;
        writeJson(FAILED_KEY, failed);
        writeJson(TRYING_KEY, null);
      }
      const pending = readPending();
      // An update downloaded last time and not switched to yet: switch now (this reloads the app),
      // as long as its folder is still complete.
      if (pending && isNewer(pending.version, APP_VERSION) && pending.path !== running) {
        writePending(null);
        if (failedStarts(pending.version) < 2 && (await verifyDir(relDir(pending.path)))) {
          writeJson(TRYING_KEY, pending);
          await WebView.setServerBasePath({ path: pending.path });
          return;
        }
      }
      if (pending && !isNewer(pending.version, APP_VERSION)) writePending(null);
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

let startedOnce = false;
/**
 * Called once the app is up (map loaded, screen showing). A downloaded version now becomes the one
 * the app opens with, after checking its own folder is complete; an incomplete one repairs itself.
 */
export function started(): Promise<void> {
  if (startedOnce || !useUpdates.getState().native) return Promise.resolve();
  startedOnce = true;
  return afterStart().catch(() => undefined);
}

const REPAIR_KEY = 'institute.update.repairs';

async function afterStart(): Promise<void> {
  await runningKnown;
  writeJson(TRYING_KEY, null);
  const rel = relDir(running);
  if (!rel) {
    void cleanup();
    return;
  }
  // It started, so it is better than nothing: open with it from now on.
  await WebView.persistServerBasePath().catch(() => undefined);
  if (await verifyDir(rel)) {
    try {
      localStorage.removeItem(REPAIR_KEY);
    } catch {
      /* storage unavailable */
    }
    void cleanup();
    return;
  }
  // Files are missing (an older app's download was cut short, or this is the small core bundle):
  // fetch the complete bundle and switch to it. A few tries per version, so it never loops.
  let tries: Record<string, number> = {};
  try {
    tries = JSON.parse(localStorage.getItem(REPAIR_KEY) ?? '{}') as Record<string, number>;
  } catch {
    /* start counting again */
  }
  if ((tries[APP_VERSION] ?? 0) >= 3) return;
  tries[APP_VERSION] = (tries[APP_VERSION] ?? 0) + 1;
  try {
    localStorage.setItem(REPAIR_KEY, JSON.stringify(tries));
  } catch {
    /* storage unavailable */
  }
  const latest = await fetchLatest().catch(() => null);
  if (!latest) return;
  set({ latest, checkedAt: Date.now() });
  const target = await download(latest, true).catch(() => null);
  if (target) await switchTo(target);
}

async function fetchLatest(): Promise<Latest> {
  const r = await fetch(new URL('updates/latest.json', UPDATE_BASE).toString() + `?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`Update server answered ${r.status}`);
  return (await r.json()) as Latest;
}

let job: Promise<Pending> | null = null;
let jobVersion = '';

export async function check(): Promise<void> {
  const st = useUpdates.getState();
  if (st.status === 'downloading' || job) return;
  set({ status: 'checking', message: '' });
  try {
    const latest = await fetchLatest();
    const avail = isNewer(latest.version, useUpdates.getState().current);
    const pending = readPending();
    if (avail && pending?.version === latest.version) {
      set({ latest, status: 'ready', checkedAt: Date.now(), percent: 100 });
      return;
    }
    if (avail && failedStarts(latest.version) >= 2) {
      set({ latest, status: 'error', message: `Version ${latest.version} did not start on this phone. Tap Try again.`, checkedAt: Date.now() });
      return;
    }
    set({ latest, status: avail ? 'available' : 'current', checkedAt: Date.now() });
    // In the app, fetch it straight away; it switches over when you tap Update (or next time it opens).
    if (avail && useUpdates.getState().native) void download(latest).catch(() => undefined);
  } catch (e) {
    set({ status: 'error', message: friendly(e), checkedAt: Date.now() });
  }
}

/** Download, verify, unzip and store a version. One job per version: the background check, the
 * Update button and a repair share it. */
function download(latest: Latest, repair = false): Promise<Pending> {
  if (job && jobVersion === latest.version) return job;
  jobVersion = latest.version;
  set({ status: 'downloading', message: '', percent: 0, step: repair ? 'Finishing the update' : 'Connecting' });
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
      writing = '';
      if (startedOnce) void cleanup();
    });
  return job;
}

/** Code and the page last, so a cut-short write (by an older app) is the least likely to lose them. */
function writeOrder(name: string): number {
  if (name === 'index.html') return 3;
  if (name === 'bundle.json') return 4;
  if (/^assets\/.*\.(js|css)$/.test(name)) return 2;
  return 1;
}

async function unpack(bytes: Uint8Array): Promise<Record<string, Uint8Array>> {
  if (typeof Worker === 'undefined') return (await import('fflate')).unzipSync(bytes);
  const worker = new Worker(new URL('./unpack.worker.ts', import.meta.url), { type: 'module' });
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = e => e.data.error ? reject(new Error(e.data.error)) : resolve(e.data.files);
      worker.onerror = e => reject(new Error(e.message || 'Could not unpack update'));
      worker.postMessage(bytes, [bytes.buffer]);
    });
  } finally {
    worker.terminate();
  }
}

async function install(latest: Latest): Promise<Pending> {
  const src = latest.full ?? { url: latest.url, checksum: latest.checksum, size: latest.size };
  const bytes = await fetchZip(src.url, src.size);
  set({ step: 'Verifying', percent: 82 });
  if (src.checksum) {
    const sum = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    if (sum !== src.checksum.toLowerCase()) throw new Error('checksum mismatch');
  }
  set({ step: 'Unpacking', percent: 84 });
  const files = Object.entries(await unpack(bytes))
    .filter(([name]) => !name.endsWith('/'))
    .sort((a, b) => writeOrder(a[0]) - writeOrder(b[0]));
  if (!files.some(([name]) => name === 'index.html')) throw new Error('the update has no index.html');
  const { Filesystem, Directory } = await fs();
  // A folder of its own for every download: nothing else ever writes to or clears it while it fills.
  const name = `${latest.version}-${Date.now().toString(36)}`;
  const dir = `updates/${name}`;
  writing = name;
  let done = 0;
  for (const [file, data] of files) {
    await Filesystem.writeFile({ path: `${dir}/${file}`, data: toBase64(data), directory: Directory.Data, recursive: true });
    done++;
    set({ step: 'Installing', percent: 84 + Math.round((done / files.length) * 12) });
  }
  // Read it all back: every file there, at its full size.
  set({ step: 'Checking', percent: 97 });
  const sizes = Object.fromEntries(files.map(([file, data]) => [file, data.length]));
  if (!(await verifyDir(dir, sizes))) {
    await Filesystem.rmdir({ path: dir, directory: Directory.Data, recursive: true }).catch(() => undefined);
    throw new Error('the update was not saved completely');
  }
  const { uri } = await Filesystem.getUri({ path: dir, directory: Directory.Data });
  return { version: latest.version, path: decodeURIComponent(uri.replace(/^file:\/\//, '')) };
}

/**
 * Is a version's folder complete? Checks every file against the sizes given, or the folder's own
 * bundle.json. A folder with neither is checked for its page and the script the page starts.
 */
async function verifyDir(dir: string, sizes?: Record<string, number>): Promise<boolean> {
  if (!dir) return false;
  try {
    const { Filesystem, Directory, Encoding } = await fs();
    let want = sizes;
    if (!want) {
      try {
        const r = await Filesystem.readFile({ path: `${dir}/bundle.json`, directory: Directory.Data, encoding: Encoding.UTF8 });
        want = (JSON.parse(String(r.data)) as { files: Record<string, number> }).files;
      } catch {
        const page = await Filesystem.readFile({ path: `${dir}/index.html`, directory: Directory.Data, encoding: Encoding.UTF8 });
        const entry = /<script\b[^>]*\bsrc=["'](?:\.\/)?(assets\/[^"']+\.js)["']/i.exec(String(page.data))?.[1];
        if (!entry) return false;
        const st = await Filesystem.stat({ path: `${dir}/${entry}`, directory: Directory.Data });
        return st.size > 0;
      }
    }
    const names = Object.keys(want);
    for (let i = 0; i < names.length; i += 12) {
      const batch = names.slice(i, i + 12);
      const ok = await Promise.all(
        batch.map((n) =>
          Filesystem.stat({ path: `${dir}/${n}`, directory: Directory.Data })
            .then((st) => st.size === want![n])
            .catch(() => false),
        ),
      );
      if (ok.includes(false)) return false;
    }
    return names.length > 0;
  } catch {
    return false;
  }
}

/** Fetch a zip with progress (0..80%), aborting if no bytes arrive for a while. */
async function fetchZip(url: string, size?: number): Promise<Uint8Array> {
  const ctrl = new AbortController();
  let last = Date.now();
  const watchdog = setInterval(() => {
    if (Date.now() - last > STALL_MS) ctrl.abort();
  }, 1000);
  try {
    const res = await fetch(new URL(url, UPDATE_BASE).toString() + `?t=${Date.now()}`, { cache: 'no-store', signal: ctrl.signal });
    if (!res.ok || !res.body) throw new Error(`Update server answered ${res.status}`);
    const total = Number(res.headers.get('content-length')) || size || 0;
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

/** Remove downloaded versions other than the one running and the one waiting. Never while a
 * download is being written. */
async function cleanup(): Promise<void> {
  if (job || writing) return;
  try {
    const { Filesystem, Directory } = await fs();
    const keep = [running, readPending()?.path ?? '', switching].map(relDir).filter(Boolean);
    const { files } = await Filesystem.readdir({ path: 'updates', directory: Directory.Data });
    for (const f of files) {
      const dir = `updates/${f.name}`;
      if (keep.includes(dir) || job || writing || switching) continue;
      await Filesystem.rmdir({ path: dir, directory: Directory.Data, recursive: true }).catch(() => undefined);
    }
  } catch {
    /* nothing downloaded yet */
  }
}

/** Apply the latest version: in the app, download if needed and switch to it; on the web, reload. */
let applying: Promise<void> | null = null;
export function apply(beforeReload?: () => Promise<void>): Promise<void> {
  if (!applying) {
    set({ applying: true });
    applying = performUpdate(beforeReload).finally(() => {
      applying = null;
      set({ applying: false });
    });
  }
  return applying;
}

async function performUpdate(beforeReload?: () => Promise<void>): Promise<void> {
  if (!useUpdates.getState().latest) await check();
  const latest = useUpdates.getState().latest;
  if (!latest) return;
  if (!useUpdates.getState().native) {
    await briefly(beforeSwitch ?? beforeReload);
    location.reload();
    return;
  }
  try {
    const pending = readPending();
    // Tapping Update tries again even if this version failed to start before.
    writeJson(FAILED_KEY, null);
    const target = pending?.version === latest.version ? pending : await download(latest);
    set({ step: 'Saving' });
    await switchTo(target, beforeReload);
  } catch (e) {
    set({ status: 'error', message: friendly(e), percent: 0, step: '' });
  }
}
