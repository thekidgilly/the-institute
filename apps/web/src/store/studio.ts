/**
 * Institute Studios state: recording settings (saved), the live recording status, the clip and
 * session libraries, replay status, and the measured frame the main camera is composed in.
 * Renderer and interface only; nothing here touches the simulation.
 */
import { create } from 'zustand';
import type { Aspect, Quality } from '../studio/formats';
import type { ClipMeta, SessionMeta } from '../studio/library';
import type { OverlayOptions } from '../studio/overlays';
import type { ReplayStatus } from '../studio/session';

export type StudioMode = 'manual' | 'auto';
export type StudioTab = 'record' | 'camera' | 'library' | 'replay';

export interface StudioSettings {
  mode: StudioMode;
  aspect: Aspect;
  quality: Quality;
  /** 'webm' or 'mp4' (MP4 only where the browser can record it). */
  container: 'webm' | 'mp4';
  overlays: OverlayOptions;
  title: string;
  /** Use the running experiment's name as the title when there is one. */
  experimentTitle: boolean;
  /** Keep the render frames of every recording so it can be re-shot later. */
  captureSession: boolean;
  /** Show the composition frame on screen while the Studio is open. */
  framing: boolean;
}

export interface StudioState {
  settings: StudioSettings;
  tab: StudioTab;
  status: 'idle' | 'recording' | 'paused' | 'saving';
  elapsedMs: number;
  /** Monitor recorded in surveillance mode. */
  slot: number;
  error: string | null;
  /** Main camera composition frame in canvas pixels (measured by the DOM), and whether it applies. */
  frameRect: { x: number; y: number; w: number; h: number } | null;
  frameActive: boolean;
  clips: ClipMeta[];
  sessions: SessionMeta[];
  replay: ReplayStatus | null;
  /** The automatic director is cutting (while recording in auto mode, or previewing). */
  directing: boolean;
  lastCut: string;
  /** Capturing a replay session by itself (not tied to a clip). */
  capturing: boolean;
}

const KEY = 'institute.studio.v1';
const DEFAULTS: StudioSettings = {
  mode: 'manual',
  aspect: '16:9',
  quality: 1080,
  container: 'webm',
  overlays: { subtitles: true, names: false, timestamp: true, title: true },
  title: '',
  experimentTitle: true,
  captureSession: true,
  framing: true,
};

function load(): StudioSettings {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (!raw) return DEFAULTS;
    const s = JSON.parse(raw) as Partial<StudioSettings>;
    if ((s.mode as string) === 'surveillance' || (s.mode as string) === 'streamcam') s.mode = 'manual';
    return { ...DEFAULTS, ...s, overlays: { ...DEFAULTS.overlays, ...(s.overlays ?? {}) } };
  } catch {
    return DEFAULTS;
  }
}

interface Actions {
  setSettings(p: Partial<StudioSettings>): void;
  setOverlay(k: keyof OverlayOptions, v: boolean): void;
  setTab(t: StudioTab): void;
}

export const useStudio = create<StudioState & Actions>((set, get) => ({
  settings: load(),
  tab: 'record',
  status: 'idle',
  elapsedMs: 0,
  slot: 0,
  error: null,
  frameRect: null,
  frameActive: false,
  clips: [],
  sessions: [],
  replay: null,
  directing: false,
  lastCut: '',
  capturing: false,

  setSettings(p) {
    const settings = { ...get().settings, ...p };
    set({ settings });
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      /* storage unavailable: keep for this session only */
    }
  },
  setOverlay(k, v) {
    get().setSettings({ overlays: { ...get().settings.overlays, [k]: v } });
  },
  setTab(tab) {
    set({ tab });
  },
}));
