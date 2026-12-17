// @vitest-environment jsdom
import { createHash, randomBytes } from 'node:crypto';
import { zipSync, strToU8 } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// In-memory stand-ins for the Android app: the web view and the app's file storage.
const ROOT = '/data/user/0/app/files/';
const files = new Map<string, Uint8Array>(); // path under files/ -> bytes
const order: string[] = [];
const removed: string[] = [];
const web = { base: 'public', setTo: [] as string[], persisted: 0 };
/** Files to drop right after they are written (a phone that loses writes). */
const lose = new Set<string>();
/** While set, writes wait on it (a slow phone, mid-install). */
let writeGate: Promise<void> | null = null;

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
  Encoding: { UTF8: 'utf8' },
  Filesystem: {
    rmdir: async ({ path }: { path: string }) => {
      removed.push(path);
      for (const k of [...files.keys()]) if (k.startsWith(path + '/')) files.delete(k);
    },
    writeFile: async ({ path, data }: { path: string; data: string }) => {
      order.push(path);
      if (writeGate) await writeGate;
      if (![...lose].some((l) => path.endsWith(l))) files.set(path, Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));
      return { uri: `file://${ROOT}${path}` };
    },
    readFile: async ({ path }: { path: string }) => {
      const f = files.get(path);
      if (!f) throw new Error('File does not exist');
      return { data: new TextDecoder().decode(f) };
    },
    stat: async ({ path }: { path: string }) => {
      const f = files.get(path);
      if (!f) throw new Error('File does not exist');
      return { type: 'file', size: f.length, mtime: 0, uri: `file://${ROOT}${path}`, name: path };
    },
    getUri: async ({ path }: { path: string }) => ({ uri: `file://${ROOT}${path}` }),
    readdir: async ({ path }: { path: string }) => ({
      files: [...new Set([...files.keys()].filter((k) => k.startsWith(path + '/')).map((k) => k.slice(path.length + 1).split('/')[0]))].map((name) => ({ name })),
    }),
  },
}));

const bundle: Record<string, Uint8Array> = {
  'brand/logo.png': new Uint8Array(randomBytes(20000)),
  'assets/app.js': strToU8('console.log(1)'),
  'index.html': strToU8('<!doctype html><title>new</title><script type="module" src="./assets/app.js"></script>'),
};
const manifest = strToU8(JSON.stringify({ files: Object.fromEntries(Object.entries(bundle).map(([k, v]) => [k, v.length])) }));
const full = zipSync({ ...bundle, 'bundle.json': manifest });
const core = zipSync({ 'assets/app.js': bundle['assets/app.js'], 'index.html': bundle['index.html'], 'bundle.json': manifest });
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const latestFor = (version: string) => ({
  version,
  url: `updates/${version}-core.zip`,
  checksum: sha(core),
  size: core.length,
  full: { url: `updates/${version}.zip`, checksum: sha(full), size: full.length },
});

const fetched: string[] = [];
function serve(latest: object) {
  globalThis.fetch = vi.fn(async (url: string | URL) => {
    fetched.push(String(url));
    if (String(url).includes('latest.json')) return new Response(JSON.stringify(latest));
    const body = String(url).includes('-core.zip') ? core : full;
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

/** The version the app under test is running (read once, when the module loads). */
const runningVersion = (v: string) => {
  (globalThis as unknown as { __APP_VERSION__?: string }).__APP_VERSION__ = v;
};

/** Put a version's folder in storage as an update would have left it. */
function installed(dir: string, names = Object.keys(bundle)) {
  for (const n of names) files.set(`updates/${dir}/${n}`, bundle[n]);
  files.set(`updates/${dir}/bundle.json`, manifest);
}

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  files.clear();
  order.length = 0;
  removed.length = 0;
  fetched.length = 0;
  lose.clear();
  web.base = 'public';
  web.setTo = [];
  web.persisted = 0;
  runningVersion('dev');
});

describe('in-app update (Android, no updater plugin)', () => {
  it('downloads the complete bundle with progress, writes code and page last, checks every file and switches', async () => {
    const { apply, check, useUpdates } = await import('../src/cloud/updates');
    const seen = new Set<number>();
    useUpdates.subscribe((s) => seen.add(s.percent));
    useUpdates.setState({ native: true, current: '1.0.1', status: 'idle' });
    serve(latestFor('9.9.9'));
    await check();
    await vi.waitFor(() => expect(useUpdates.getState().status).toBe('ready'));
    expect(fetched.some((u) => u.includes('updates/9.9.9.zip'))).toBe(true); // the complete zip, not the core one
    expect([...seen].some((p) => p > 0 && p < 80)).toBe(true); // real download progress
    const dir = order[0].split('/').slice(0, 2).join('/');
    expect(dir).toMatch(/^updates\/9\.9\.9-[a-z0-9]+$/); // a folder of its own
    expect(order.map((p) => p.slice(dir.length + 1))).toEqual(['brand/logo.png', 'assets/app.js', 'index.html', 'bundle.json']);
    await apply();
    expect(web.setTo).toEqual([ROOT + dir]);
  });

  it('restarts into the update even when the cloud copy of a big map is still uploading', async () => {
    const mod = await import('../src/cloud/updates');
    mod.useUpdates.setState({ native: true, current: '1.0.1', status: 'idle' });
    serve(latestFor('9.9.9'));
    await mod.check();
    await vi.waitFor(() => expect(mod.useUpdates.getState().status).toBe('ready'));
    let saved = 0;
    mod.setBeforeSwitch(() => {
      saved++;
      return new Promise<void>(() => {}); // a sync that never finishes
    });
    vi.useFakeTimers();
    try {
      const done = mod.apply(() => new Promise<void>(() => {}));
      await vi.advanceTimersByTimeAsync(4_000);
      expect(mod.useUpdates.getState().step).toBe('Saving');
      await vi.advanceTimersByTimeAsync(7_000);
      await done;
    } finally {
      vi.useRealTimers();
    }
    expect(saved).toBe(1);
    expect(web.setTo.length).toBe(1);
  });

  it('refuses an update that was not saved completely', async () => {
    const { check, useUpdates } = await import('../src/cloud/updates');
    useUpdates.setState({ native: true, current: '1.0.1', status: 'idle' });
    lose.add('assets/app.js');
    serve(latestFor('9.9.7'));
    await check();
    await vi.waitFor(() => expect(useUpdates.getState().status).toBe('error'));
    expect(useUpdates.getState().message).toMatch(/not saved completely/);
    expect(localStorage.getItem('institute.update.pending')).toBeNull();
  });

  it('refuses a download whose checksum does not match, and says so', async () => {
    const { check, useUpdates } = await import('../src/cloud/updates');
    useUpdates.setState({ native: true, current: '1.0.1', status: 'idle' });
    serve({ ...latestFor('9.9.8'), full: { url: 'updates/9.9.8.zip', checksum: 'ab'.repeat(32) } });
    await check();
    await vi.waitFor(() => expect(useUpdates.getState().status).toBe('error'));
    expect(useUpdates.getState().message).toMatch(/did not verify/);
  });

  it('becomes the version the app opens with only once started, then clears other downloads', async () => {
    installed('1.0.60-a');
    installed('1.0.59');
    installed('1.0.58-old');
    web.base = ROOT + 'updates/1.0.60-a';
    runningVersion('1.0.60');
    const { init, started } = await import('../src/cloud/updates');
    serve(latestFor('1.0.60'));
    await init();
    expect(web.persisted).toBe(0);
    await started();
    expect(web.persisted).toBe(1);
    await vi.waitFor(() => expect(removed.sort()).toEqual(['updates/1.0.58-old', 'updates/1.0.59']));
    expect(web.setTo).toEqual([]);
  });

  it('repairs itself when files are missing from its folder (a download cut short by an older app)', async () => {
    installed('1.0.61', ['assets/app.js', 'index.html']); // the art never arrived
    web.base = ROOT + 'updates/1.0.61';
    runningVersion('1.0.61');
    const mod = await import('../src/cloud/updates');
    serve(latestFor('1.0.61'));
    let saved = 0;
    mod.setBeforeSwitch(() => {
      saved++;
    });
    await mod.init();
    await mod.started();
    expect(fetched.some((u) => u.includes('updates/1.0.61.zip'))).toBe(true);
    expect(saved).toBe(1);
    expect(web.setTo).toHaveLength(1);
    expect(web.setTo[0]).toMatch(/updates\/1\.0\.61-[a-z0-9]+$/);
    expect(files.get(web.setTo[0].slice(ROOT.length) + '/brand/logo.png')).toBeTruthy();
  });

  it('never clears a download while it is being written', async () => {
    installed('1.0.40');
    web.base = 'public';
    runningVersion('1.0.39');
    const mod = await import('../src/cloud/updates');
    serve(latestFor('1.0.62'));
    let open!: () => void;
    writeGate = new Promise((r) => (open = r));
    await mod.init(); // starts downloading 1.0.62
    await vi.waitFor(() => expect(order.length).toBeGreaterThan(0)); // writing has begun
    await mod.started(); // asks for a cleanup mid-install: skipped
    expect(removed).toEqual([]);
    writeGate = null;
    open();
    await vi.waitFor(() => expect(mod.useUpdates.getState().status).toBe('ready'));
    const pending = JSON.parse(localStorage.getItem('institute.update.pending')!);
    // Once written, the old folder goes and the new one stays.
    await vi.waitFor(() => expect(removed).toEqual(['updates/1.0.40']));
    expect(files.get(pending.path.slice(ROOT.length) + '/index.html')).toBeTruthy();
  });

  it('does not keep switching to a version that never starts', async () => {
    installed('1.0.63-a');
    const path = ROOT + 'updates/1.0.63-a';
    // Twice the app switched to 1.0.63 and it never got as far as started().
    for (let i = 0; i < 2; i++) {
      vi.resetModules();
      web.base = 'public';
      web.setTo = [];
      localStorage.setItem('institute.update.pending', JSON.stringify({ version: '1.0.63', path }));
      runningVersion('1.0.50');
      const mod = await import('../src/cloud/updates');
      serve(latestFor('1.0.63'));
      await mod.init();
      if (i === 0) expect(web.setTo).toEqual([path]);
    }
    // Third launch on the old version: no switch, no download, a message with Try again instead.
    vi.resetModules();
    web.setTo = [];
    fetched.length = 0;
    localStorage.setItem('institute.update.pending', JSON.stringify({ version: '1.0.63', path }));
    const mod = await import('../src/cloud/updates');
    serve(latestFor('1.0.63'));
    await mod.init();
    await vi.waitFor(() => expect(mod.useUpdates.getState().status).toBe('error'));
    expect(web.setTo).toEqual([]);
    expect(mod.useUpdates.getState().message).toMatch(/did not start/);
    expect(fetched.some((u) => u.endsWith('.zip') || u.includes('.zip?'))).toBe(false);
  });
});
