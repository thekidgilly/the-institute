/**
 * Surveillance wall state (renderer and interface only; nothing here touches the simulation).
 * Layout, which camera is on which monitor, zoom per monitor, custom camera names and the
 * character being tracked are kept in localStorage. `rects` are measured by the wall's DOM each
 * frame it changes and read by the Phaser scene to place one camera viewport per monitor.
 */
import { create } from 'zustand';
import { WALL_ZOOM_MAX, WALL_ZOOM_MIN, type WallLayout } from '../game/camera/surveillance';

export interface SlotRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SurveillanceState {
  /** The wall is on screen (the Surveillance section is open). */
  open: boolean;
  layout: WallLayout;
  /** Camera id per monitor slot (length 9; only the first `layout` are shown). */
  feeds: string[];
  selected: number;
  zoom: number[];
  /** Custom camera names by camera id. */
  names: Record<string, string>;
  /** Character followed across cameras on monitor 1. */
  trackId: string | null;
  /** Monitor rectangles in canvas pixels, written by the DOM. */
  rects: (SlotRect | null)[];
}

interface Actions {
  setOpen(open: boolean): void;
  setLayout(layout: WallLayout): void;
  setFeed(slot: number, cameraId: string): void;
  select(slot: number): void;
  setZoom(slot: number, zoom: number): void;
  rename(cameraId: string, name: string): void;
  track(id: string | null): void;
  setRect(slot: number, r: SlotRect | null): void;
  /** Fill empty slots with defaults (called once the facility is known). */
  ensureFeeds(defaults: string[]): void;
}

const KEY = 'institute.surveillance.v1';
type Saved = Pick<SurveillanceState, 'layout' | 'feeds' | 'zoom' | 'names' | 'trackId' | 'selected'>;

function load(): Saved {
  const d: Saved = { layout: 4, feeds: Array(9).fill(''), zoom: Array(9).fill(1), names: {}, trackId: null, selected: 0 };
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    if (!raw) return d;
    const s = JSON.parse(raw) as Partial<Saved>;
    return {
      layout: s.layout === 1 || s.layout === 9 ? s.layout : 4,
      feeds: Array.from({ length: 9 }, (_, i) => (typeof s.feeds?.[i] === 'string' ? s.feeds[i] : '')),
      zoom: Array.from({ length: 9 }, (_, i) => (typeof s.zoom?.[i] === 'number' ? s.zoom[i] : 1)),
      names: s.names && typeof s.names === 'object' ? s.names : {},
      trackId: typeof s.trackId === 'string' ? s.trackId : null,
      selected: typeof s.selected === 'number' ? s.selected : 0,
    };
  } catch {
    return d;
  }
}

function save(s: SurveillanceState): void {
  try {
    const out: Saved = { layout: s.layout, feeds: s.feeds, zoom: s.zoom, names: s.names, trackId: s.trackId, selected: s.selected };
    localStorage.setItem(KEY, JSON.stringify(out));
  } catch {
    /* storage unavailable: keep for this session only */
  }
}

const sameRect = (a: SlotRect | null, b: SlotRect | null) => (!a && !b) || (!!a && !!b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h);

export const useSurveillance = create<SurveillanceState & Actions>((set, get) => {
  const commit = (partial: Partial<SurveillanceState>) => {
    set(partial);
    save(get());
  };
  return {
    open: false,
    ...load(),
    rects: Array(9).fill(null),

    setOpen(open) {
      set(open ? { open } : { open, rects: Array(9).fill(null) });
    },
    setLayout(layout) {
      commit({ layout, selected: Math.min(get().selected, layout - 1) });
    },
    setFeed(slot, cameraId) {
      const feeds = [...get().feeds];
      feeds[slot] = cameraId;
      // Assigning a camera by hand to the tracking monitor stops the tracking.
      commit(slot === 0 && get().trackId ? { feeds, trackId: null } : { feeds });
    },
    select(selected) {
      commit({ selected });
    },
    setZoom(slot, z) {
      const zoom = [...get().zoom];
      zoom[slot] = Math.max(WALL_ZOOM_MIN, Math.min(WALL_ZOOM_MAX, z));
      commit({ zoom });
    },
    rename(cameraId, name) {
      const names = { ...get().names };
      if (name.trim()) names[cameraId] = name.trim().toUpperCase();
      else delete names[cameraId];
      commit({ names });
    },
    track(trackId) {
      commit({ trackId });
    },
    setRect(slot, r) {
      if (sameRect(get().rects[slot], r)) return;
      const rects = [...get().rects];
      rects[slot] = r;
      set({ rects });
    },
    ensureFeeds(defaults) {
      const feeds = get().feeds.map((f, i) => f || defaults[i] || '');
      if (feeds.some((f, i) => f !== get().feeds[i])) commit({ feeds });
    },
  };
});

/** Internal: switch the tracking monitor without cancelling tracking. */
export function setTrackedFeed(cameraId: string): void {
  const s = useSurveillance.getState();
  if (s.feeds[0] === cameraId) return;
  const feeds = [...s.feeds];
  feeds[0] = cameraId;
  useSurveillance.setState({ feeds });
  save(useSurveillance.getState());
}
