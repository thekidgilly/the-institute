/**
 * Accounts and cloud saves (Supabase). The facility runs on whichever device you are using and
 * saves to your account; another device signed in to the same account picks up where you left
 * off. Only the browser-run builds (the phone app and the desktop site) use this; the Node
 * server keeps its own database.
 *
 * The Supabase URL and publishable key are public by design: every account can only read and
 * write its own row (row-level security on `public.saves`).
 */
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { WORLD_SCHEMA_VERSION, type WorldState } from '@institute/shared';
import { create } from 'zustand';
import { packWorld } from '../store/packing';

const URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? 'https://opmgtmdscajscfuewrbf.supabase.co';
const KEY = (import.meta.env.VITE_SUPABASE_KEY as string | undefined) ?? 'sb_publishable_hB4WTEaAni9aSkC0QVagJA_ZFwomly7';

/** The game saved on this device, its maps packed (see store/packing.ts). */
export const WORLD_KEY = 'institute.world.v2';
/** Where versions up to 1.0.52 saved it, unpacked. Read if there is no newer save; removed on saving. */
export const OLD_WORLD_KEY = 'institute.world.v1';
/** When this device last saved its world locally (ms since epoch). */
export const SAVED_AT_KEY = 'institute.world.savedAt';
/** The cloud save this device last loaded or wrote (its updated_at), to spot other devices' saves. */
const SYNCED_KEY = 'institute.cloud.syncedAt';
const OFFLINE_KEY = 'institute.cloud.offline';
const SYNC_EVERY_MS = 60_000;

export type CloudStatus = 'idle' | 'syncing' | 'synced' | 'error' | 'conflict';

interface CloudState {
  enabled: boolean;
  session: Session | null;
  /** The player chose to play without an account on this device. */
  offline: boolean;
  /** The sign-in screen has been dealt with (signed in or offline). */
  ready: boolean;
  status: CloudStatus;
  lastSync: number;
  message: string;
  /** Another device saved after this one last synced. */
  conflict: { device: string; at: string } | null;
}

export const useCloud = create<CloudState>(() => ({
  enabled: true,
  session: null,
  offline: false,
  ready: false,
  status: 'idle',
  lastSync: 0,
  message: '',
  conflict: null,
}));

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  client ??= createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'institute.auth' } });
  return client;
}

const ls = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* storage full or unavailable */
    }
  },
  del: (k: string) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  },
};

export function deviceName(): string {
  const ua = navigator.userAgent;
  const native = !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
  if (native || /Android/i.test(ua)) return 'Android phone';
  if (/iPhone|iPad/i.test(ua)) return 'iPhone';
  if (/Mac/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows PC';
  return 'Browser';
}

interface SaveRow {
  world: WorldState;
  schema_version: number;
  device: string;
  updated_at: string;
  sim_minutes: number;
}

async function fetchSave(): Promise<SaveRow | null> {
  const uid = useCloud.getState().session?.user.id;
  if (!uid) return null;
  const { data, error } = await supabase().from('saves').select('world, schema_version, device, updated_at, sim_minutes').eq('user_id', uid).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as SaveRow | null) ?? null;
}

async function fetchStamp(): Promise<{ updated_at: string; device: string } | null> {
  const uid = useCloud.getState().session?.user.id;
  if (!uid) return null;
  const { data, error } = await supabase().from('saves').select('updated_at, device').eq('user_id', uid).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as { updated_at: string; device: string } | null) ?? null;
}

/** Put a cloud save into local storage so the engine starts from it. */
function adopt(row: SaveRow): boolean {
  if (row.schema_version !== WORLD_SCHEMA_VERSION) return false;
  ls.del(OLD_WORLD_KEY);
  ls.set(WORLD_KEY, JSON.stringify(packWorld(row.world)));
  ls.set(SAVED_AT_KEY, String(Date.parse(row.updated_at)));
  ls.set(SYNCED_KEY, row.updated_at);
  return true;
}

/**
 * Before the simulation starts: restore the session and, if the account has a newer save than
 * this device, load it. Never blocks for long; offline play carries on with the local save.
 */
export async function prepare(): Promise<void> {
  const offline = ls.get(OFFLINE_KEY) === '1';
  useCloud.setState({ offline });
  try {
    const { data } = await withTimeout(supabase().auth.getSession(), 4000);
    useCloud.setState({ session: data.session });
    if (data.session) {
      const row = await withTimeout(fetchSave(), 6000);
      // Another device saved since this one last synced: carry on from that facility.
      if (row && row.updated_at !== ls.get(SYNCED_KEY)) adopt(row);
      useCloud.setState({ ready: true, status: 'synced', lastSync: Date.now() });
      return;
    }
  } catch (e) {
    // No network: play on with what this device has, and sync later.
    const had = !!useCloud.getState().session;
    useCloud.setState({ ready: had || offline, status: had ? 'error' : 'idle', message: (e as Error).message });
    return;
  }
  useCloud.setState({ ready: offline });
}

export async function signIn(email: string, password: string): Promise<string | null> {
  const { data, error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
  if (error) return error.message;
  useCloud.setState({ session: data.session });
  return afterSignIn();
}

export async function signUp(email: string, password: string): Promise<string | null> {
  const redirect = location.protocol.startsWith('http') && !location.hostname.match(/^(localhost|127\.)/) ? location.origin + location.pathname : undefined;
  const { data, error } = await supabase().auth.signUp({ email: email.trim(), password, options: redirect ? { emailRedirectTo: redirect } : undefined });
  if (error) return error.message;
  if (!data.session) return 'CHECK_EMAIL';
  useCloud.setState({ session: data.session });
  return afterSignIn();
}

/** Signed in: load the account's facility if it has one, else start it from this device's. */
async function afterSignIn(): Promise<string | null> {
  ls.del(OFFLINE_KEY);
  try {
    const row = await fetchSave();
    if (row && adopt(row)) {
      // Restart the engine from the account's facility.
      location.reload();
      return null;
    }
    useCloud.setState({ ready: true, offline: false });
    await syncNow(true);
    return null;
  } catch (e) {
    useCloud.setState({ ready: true, offline: false, status: 'error', message: (e as Error).message });
    return null;
  }
}

export function playOffline(): void {
  ls.set(OFFLINE_KEY, '1');
  useCloud.setState({ ready: true, offline: true });
}

export async function signOut(): Promise<void> {
  await syncNow(true).catch(() => undefined);
  await supabase().auth.signOut();
  ls.del(SYNCED_KEY);
  useCloud.setState({ session: null, ready: false, offline: false, status: 'idle', conflict: null });
}

// ------------------------------------------------------------------ syncing

interface WorldSource {
  world(): WorldState | null;
  version(): number;
  saveLocal(): void;
}
let source: WorldSource | null = null;
let lastVersion = -1;
let timer: ReturnType<typeof setInterval> | undefined;

/** Called by the in-browser engine once it is running. */
export function attach(src: WorldSource): void {
  source = src;
  clearInterval(timer);
  timer = setInterval(() => void syncNow(false), SYNC_EVERY_MS);
  const flush = () => {
    if (document.visibilityState === 'hidden') void syncNow(false);
  };
  document.addEventListener('visibilitychange', flush);
  window.addEventListener('pagehide', () => void syncNow(false));
}

let inFlight: Promise<void> | null = null;

/** Upload this device's facility if it changed (or always, when forced). */
export function syncNow(force: boolean): Promise<void> {
  const st = useCloud.getState();
  if (!st.session || !source || st.conflict) return Promise.resolve();
  if (!force && source.version() === lastVersion) return Promise.resolve();
  if (inFlight) return inFlight;
  inFlight = (async () => {
    useCloud.setState({ status: 'syncing' });
    try {
      // Someone else saved since this device last synced? Ask before overwriting.
      const stamp = await fetchStamp();
      const known = ls.get(SYNCED_KEY);
      if (stamp && known && stamp.updated_at !== known && Date.parse(stamp.updated_at) > Date.parse(known)) {
        useCloud.setState({ status: 'conflict', conflict: { device: stamp.device, at: stamp.updated_at } });
        return;
      }
      source!.saveLocal();
      const w = source!.world();
      if (!w) return;
      const version = source!.version();
      const world = { ...w, incidents: w.incidents.slice(-400) };
      // The database stamps updated_at with its own clock, so devices with wrong clocks still agree.
      const { data, error } = await supabase()
        .from('saves')
        .upsert({ user_id: st.session!.user.id, world, schema_version: w.schemaVersion, sim_minutes: w.clock.simMinutes, device: deviceName() })
        .select('updated_at')
        .single();
      if (error) throw new Error(error.message);
      lastVersion = version;
      ls.set(SYNCED_KEY, (data as { updated_at: string }).updated_at);
      useCloud.setState({ status: 'synced', lastSync: Date.now(), message: '' });
    } catch (e) {
      useCloud.setState({ status: 'error', message: (e as Error).message });
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/** Resolve a conflict: take the other device's facility, or keep this one and overwrite. */
export async function resolveConflict(take: 'theirs' | 'mine'): Promise<void> {
  if (take === 'theirs') {
    const row = await fetchSave();
    if (row && adopt(row)) location.reload();
    return;
  }
  const stamp = await fetchStamp();
  if (stamp) ls.set(SYNCED_KEY, stamp.updated_at);
  useCloud.setState({ conflict: null });
  await syncNow(true);
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('No connection')), ms))]);
}

/** The Supabase function that relays character requests to Kimi (the key stays on Supabase). */
export const KIMI_RELAY_URL = `${URL}/functions/v1/kimi-chat`;

/** Headers for the relay: the signed-in player's token. Null when playing offline. */
export async function relayHeaders(): Promise<Record<string, string> | null> {
  if (useCloud.getState().offline) return null;
  const { data } = await supabase().auth.getSession();
  const token = data.session?.access_token;
  return token ? { authorization: `Bearer ${token}`, apikey: KEY } : null;
}

/** Signed in, so the AI relay can be used. */
export function relayAvailable(): boolean {
  const s = useCloud.getState();
  return !s.offline && !!s.session;
}
