/**
 * Cinematic camera state. Renderer-only: nothing here touches the simulation.
 *
 * The camera is either playing a preset (a move through keyframes), tracking characters, or
 * free (a pose the Director steers). The Phaser scene reads this every frame and eases toward it.
 */
import { create } from 'zustand';
import type { CamPose, TrackKind } from '../game/camera/shots';

export interface SavedShot extends CamPose {
  id: string;
  name: string;
  createdAt: number;
}

export interface CameraState {
  /** Cinematic camera on (management view off). */
  active: boolean;
  presetId: string | null;
  /** performance.now() when the preset started, adjusted when paused. */
  startedAt: number;
  paused: boolean;
  pausedAt: number;
  /** Playback speed for presets. */
  speed: number;
  /** Free camera target, used when no preset or track is running. */
  pose: CamPose | null;
  track: { kind: TrackKind; ids: string[] } | null;
  /** Hide all interface chrome for clean footage. */
  hideUi: boolean;
  letterbox: boolean;
  /** Soft focus falloff in tilted shots. */
  focus: boolean;
  saved: SavedShot[];
}

interface CameraActions {
  enter(): void;
  exit(): void;
  play(presetId: string): void;
  setPose(pose: CamPose): void;
  setTrack(kind: TrackKind, ids: string[]): void;
  togglePause(): void;
  set(partial: Partial<Pick<CameraState, 'hideUi' | 'letterbox' | 'focus' | 'speed'>>): void;
  save(name: string, pose: CamPose): SavedShot;
  remove(id: string): void;
  rename(id: string, name: string): void;
}

const SAVED_KEY = 'institute.camera.saved.v1';
const PREFS_KEY = 'institute.camera.prefs.v1';

function load<T>(key: string, d: T): T {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    return raw ? (JSON.parse(raw) as T) : d;
  } catch {
    return d;
  }
}
function store(key: string, v: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* storage unavailable: keep for this session only */
  }
}

const prefs = load(PREFS_KEY, { letterbox: true, focus: true, speed: 1 });

/** The pose the scene is actually showing right now (written by the scene every frame). */
export const liveCamera: { pose: CamPose | null } = { pose: null };

export const useCamera = create<CameraState & CameraActions>((set, get) => ({
  active: false,
  presetId: null,
  startedAt: 0,
  paused: false,
  pausedAt: 0,
  speed: prefs.speed,
  pose: null,
  track: null,
  hideUi: false,
  letterbox: prefs.letterbox,
  focus: prefs.focus,
  saved: load<SavedShot[]>(SAVED_KEY, []),

  enter() {
    set({ active: true });
  },
  exit() {
    set({ active: false, presetId: null, track: null, pose: null, hideUi: false, paused: false });
  },
  play(presetId) {
    set({ active: true, presetId, startedAt: performance.now(), paused: false, track: null });
  },
  setPose(pose) {
    set({ active: true, pose, presetId: null, track: null, paused: false });
  },
  setTrack(kind, ids) {
    set({ active: true, track: { kind, ids }, presetId: null });
  },
  togglePause() {
    const s = get();
    if (!s.presetId) return;
    if (s.paused) set({ paused: false, startedAt: s.startedAt + (performance.now() - s.pausedAt) });
    else set({ paused: true, pausedAt: performance.now() });
  },
  set(partial) {
    set(partial);
    const s = get();
    store(PREFS_KEY, { letterbox: s.letterbox, focus: s.focus, speed: s.speed });
  },
  save(name, pose) {
    const shot: SavedShot = { ...pose, id: `saved-${Date.now().toString(36)}`, name: name.trim() || `Position ${get().saved.length + 1}`, createdAt: Date.now() };
    const saved = [...get().saved, shot];
    set({ saved });
    store(SAVED_KEY, saved);
    return shot;
  },
  remove(id) {
    const saved = get().saved.filter((s) => s.id !== id);
    set({ saved });
    store(SAVED_KEY, saved);
  },
  rename(id, name) {
    const saved = get().saved.map((s) => (s.id === id ? { ...s, name } : s));
    set({ saved });
    store(SAVED_KEY, saved);
  },
}));

/** Seconds into the current preset. */
export function presetTime(s: CameraState, now = performance.now()): number {
  return (((s.paused ? s.pausedAt : now) - s.startedAt) / 1000) * s.speed;
}
