/**
 * The Head Doctor's streaming camera: whether the view is open, its on-screen options, and the
 * lines he says on camera. Lines come from his live in-game speech and from a typed script; both
 * go through one queue so he finishes a sentence before starting the next.
 *
 * Renderer and interface only: nothing here changes the simulation.
 */
import { create } from 'zustand';

export type CamAspect = '16:9' | '9:16' | '1:1';

export interface CamOptions {
  /** Say what he says in the simulation (default on). */
  live: boolean;
  subtitles: boolean;
  nameplate: boolean;
  /** LIVE badge, timer, camera name and clock. */
  hud: boolean;
  /** Reading speed in characters per second. */
  pace: number;
  aspect: CamAspect;
}

export interface CamLine {
  id: number;
  text: string;
  source: 'script' | 'live';
}

export interface Speaking extends CamLine {
  /** performance.now() when he started the line. */
  startedAt: number;
  durationMs: number;
}

interface StreamCamState {
  active: boolean;
  options: CamOptions;
  queue: CamLine[];
  speaking: Speaking | null;
  /** Lines said so far this session (newest last). */
  said: CamLine[];
  /** Draft text in the script box (kept while the view is closed). */
  draft: string;
  openedAt: number;
  setActive(on: boolean): void;
  setOptions(p: Partial<CamOptions>): void;
  setDraft(t: string): void;
  /** Queue one or more script lines (split on blank lines / new lines). */
  say(text: string): number;
  sayLive(text: string): void;
  skip(): void;
  clear(): void;
  /** Advance the queue; called by the renderer every frame. */
  tick(now: number): Speaking | null;
}

const KEY = 'institute.streamcam.v1';
const DEFAULTS: CamOptions = { live: true, subtitles: true, nameplate: true, hud: true, pace: 15, aspect: '16:9' };

function load(): CamOptions {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<CamOptions>) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

let nextId = 1;
const GAP_MS = 450;
let idleSince = 0;

/** Split a script into lines he says one after another; long paragraphs break at sentence ends. */
export function splitScript(text: string): string[] {
  const out: string[] = [];
  for (const para of text.split(/\n+/)) {
    const t = para.trim();
    if (!t) continue;
    if (t.length <= 140) {
      out.push(t);
      continue;
    }
    let cur = '';
    for (const s of t.match(/[^.!?]+[.!?]*\s*/g) ?? [t]) {
      if ((cur + s).length > 140 && cur) {
        out.push(cur.trim());
        cur = '';
      }
      cur += s;
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out;
}

/** How long a line stays on camera: reading time plus a short hold. */
export function lineDuration(text: string, pace: number): number {
  return Math.max(1600, (text.length / Math.max(4, pace)) * 1000 + 900);
}

export const useStreamCam = create<StreamCamState>((set, get) => ({
  active: false,
  options: load(),
  queue: [],
  speaking: null,
  said: [],
  draft: '',
  openedAt: 0,
  setActive(on) {
    set({ active: on, openedAt: on && !get().active ? performance.now() : get().openedAt });
  },
  setOptions(p) {
    const options = { ...get().options, ...p };
    set({ options });
    try {
      localStorage.setItem(KEY, JSON.stringify(options));
    } catch {
      /* storage unavailable */
    }
  },
  setDraft(draft) {
    set({ draft });
  },
  say(text) {
    const lines = splitScript(text).map((t) => ({ id: nextId++, text: t.slice(0, 400), source: 'script' as const }));
    if (lines.length) set({ queue: [...get().queue, ...lines] });
    return lines.length;
  },
  sayLive(text) {
    if (!get().options.live || !text.trim()) return;
    // Live chatter never piles up behind a script: keep at most one live line waiting.
    const keep = get().queue.filter((l) => l.source === 'script');
    set({ queue: [...keep, { id: nextId++, text: text.trim().slice(0, 400), source: 'live' }] });
  },
  skip() {
    set({ speaking: null });
    idleSince = 0;
  },
  clear() {
    set({ queue: [], speaking: null });
  },
  tick(now) {
    const st = get();
    let speaking = st.speaking;
    if (speaking && now - speaking.startedAt > speaking.durationMs) {
      set({ speaking: null, said: [...st.said, { id: speaking.id, text: speaking.text, source: speaking.source }].slice(-40) });
      speaking = null;
      idleSince = now;
    }
    if (!speaking && st.queue.length && now - idleSince > GAP_MS) {
      const [next, ...rest] = st.queue;
      speaking = { ...next, startedAt: now, durationMs: lineDuration(next.text, st.options.pace) };
      set({ speaking, queue: rest });
    }
    return speaking;
  },
}));

/** Open the camera; on a phone, close the inspector sheet first so the shot gets the screen. */
export function openStreamCam(): void {
  useStreamCam.getState().setActive(true);
  const small = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 760px), (max-height: 520px)').matches;
  if (small) void import('./store').then((m) => m.useStore.getState().select(null));
}
