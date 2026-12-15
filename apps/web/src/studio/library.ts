/**
 * The clip library and replay sessions, kept in the browser's IndexedDB (videos are large and
 * belong to the person recording them, so they stay on this machine). Falls back to memory when
 * IndexedDB is unavailable, so the Studio still works for the current session.
 */
import type { Character, Incident, RenderFrame } from '@institute/shared';

export interface ClipMeta {
  id: string;
  name: string;
  createdAt: number;
  durationMs: number;
  width: number;
  height: number;
  aspect: string;
  mode: 'manual' | 'auto' | 'surveillance' | 'streamcam';
  mime: string;
  ext: 'webm' | 'mp4';
  size: number;
  /** JPEG data URL. */
  thumb: string;
  /** Replay session recorded alongside this clip, if any. */
  sessionId?: string;
  /** Set when the clip was shot from a replay rather than live. */
  replayOf?: string;
  /** Experiment run this clip records, if any. */
  experimentId?: string;
  runNumber?: number;
  /** Sim time span covered. */
  simFrom: number;
  simTo: number;
}

/** Recorded render frames plus what is needed to draw them again later. */
export interface SessionData {
  id: string;
  name: string;
  createdAt: number;
  durationMs: number;
  simFrom: number;
  simTo: number;
  /** ms since the session started, and the frame published at that moment. */
  frames: { t: number; f: RenderFrame }[];
  /** Everyone who appears, as they looked then (sprites and names). */
  cast: Pick<Character, 'id' | 'firstName' | 'lastName' | 'title' | 'kind' | 'subjectNumber' | 'appearance' | 'species' | 'leashAnchor'>[];
  incidents: Incident[];
}
export type SessionMeta = Omit<SessionData, 'frames' | 'cast' | 'incidents'> & { frameCount: number; incidentCount: number };

const DB = 'institute-studio';
const VERSION = 1;

let dbp: Promise<IDBDatabase | null> | null = null;
const mem = { clips: new Map<string, { meta: ClipMeta; blob: Blob }>(), sessions: new Map<string, SessionData>() };

function db(): Promise<IDBDatabase | null> {
  if (dbp) return dbp;
  dbp = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const req = indexedDB.open(DB, VERSION);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('clips')) d.createObjectStore('clips', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs');
        if (!d.objectStoreNames.contains('sessions')) d.createObjectStore('sessions', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('sessionMeta')) d.createObjectStore('sessionMeta', { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbp;
}

function tx<T>(d: IDBDatabase, stores: string[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const t = d.transaction(stores, mode);
    let result: T | undefined;
    const req = fn(t);
    if (req) req.onsuccess = () => (result = req.result);
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error ?? new Error('Storage transaction aborted'));
  });
}

export const library = {
  async saveClip(meta: ClipMeta, blob: Blob): Promise<void> {
    const d = await db();
    if (!d) {
      mem.clips.set(meta.id, { meta, blob });
      return;
    }
    await tx(d, ['clips', 'blobs'], 'readwrite', (t) => {
      t.objectStore('clips').put(meta);
      t.objectStore('blobs').put(blob, meta.id);
    });
  },
  async listClips(): Promise<ClipMeta[]> {
    const d = await db();
    const all = d ? ((await tx<ClipMeta[]>(d, ['clips'], 'readonly', (t) => t.objectStore('clips').getAll())) ?? []) : [...mem.clips.values()].map((c) => c.meta);
    return all.sort((a, b) => b.createdAt - a.createdAt);
  },
  async getBlob(id: string): Promise<Blob | undefined> {
    const d = await db();
    if (!d) return mem.clips.get(id)?.blob;
    return tx<Blob>(d, ['blobs'], 'readonly', (t) => t.objectStore('blobs').get(id));
  },
  async renameClip(id: string, name: string): Promise<void> {
    const d = await db();
    if (!d) {
      const c = mem.clips.get(id);
      if (c) c.meta = { ...c.meta, name };
      return;
    }
    const meta = await tx<ClipMeta>(d, ['clips'], 'readonly', (t) => t.objectStore('clips').get(id));
    if (meta) await tx(d, ['clips'], 'readwrite', (t) => void t.objectStore('clips').put({ ...meta, name }));
  },
  async deleteClip(id: string): Promise<void> {
    const d = await db();
    if (!d) {
      mem.clips.delete(id);
      return;
    }
    await tx(d, ['clips', 'blobs'], 'readwrite', (t) => {
      t.objectStore('clips').delete(id);
      t.objectStore('blobs').delete(id);
    });
  },

  async saveSession(s: SessionData): Promise<void> {
    const meta: SessionMeta = { id: s.id, name: s.name, createdAt: s.createdAt, durationMs: s.durationMs, simFrom: s.simFrom, simTo: s.simTo, frameCount: s.frames.length, incidentCount: s.incidents.length };
    const d = await db();
    if (!d) {
      mem.sessions.set(s.id, s);
      return;
    }
    await tx(d, ['sessions', 'sessionMeta'], 'readwrite', (t) => {
      t.objectStore('sessions').put(s);
      t.objectStore('sessionMeta').put(meta);
    });
  },
  async listSessions(): Promise<SessionMeta[]> {
    const d = await db();
    const all = d
      ? ((await tx<SessionMeta[]>(d, ['sessionMeta'], 'readonly', (t) => t.objectStore('sessionMeta').getAll())) ?? [])
      : [...mem.sessions.values()].map((s) => ({ id: s.id, name: s.name, createdAt: s.createdAt, durationMs: s.durationMs, simFrom: s.simFrom, simTo: s.simTo, frameCount: s.frames.length, incidentCount: s.incidents.length }));
    return all.sort((a, b) => b.createdAt - a.createdAt);
  },
  async getSession(id: string): Promise<SessionData | undefined> {
    const d = await db();
    if (!d) return mem.sessions.get(id);
    return tx<SessionData>(d, ['sessions'], 'readonly', (t) => t.objectStore('sessions').get(id));
  },
  async renameSession(id: string, name: string): Promise<void> {
    const s = await library.getSession(id);
    if (s) await library.saveSession({ ...s, name });
  },
  async deleteSession(id: string): Promise<void> {
    const d = await db();
    if (!d) {
      mem.sessions.delete(id);
      return;
    }
    await tx(d, ['sessions', 'sessionMeta'], 'readwrite', (t) => {
      t.objectStore('sessions').delete(id);
      t.objectStore('sessionMeta').delete(id);
    });
  },
};
