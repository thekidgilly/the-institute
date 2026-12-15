import type { AIProvider, Character, CommandResult, DirectorCommand, Incident, RenderFrame, WorldView } from '@institute/shared';
import { create } from 'zustand';
import type { ConnectionState, HostMode, SimulationHost } from '../host/types';

export type SectionId = 'facility' | 'people' | 'proctor' | 'experiments' | 'cameras' | 'log' | 'editor' | 'settings';

export type Selection = { kind: 'character'; id: string } | { kind: 'room'; id: string } | null;

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'error' | 'ok';
}

export type BuildingView = 'auto' | 'exterior' | 'dynamic' | 'interior';

export const BUILDING_VIEWS: { id: BuildingView; label: string; sub: string }[] = [
  { id: 'auto', label: 'Automatic', sub: 'Inside the rooms up close; the exterior when you zoom far out or film the campus.' },
  { id: 'exterior', label: 'Full exterior', sub: 'The whole building closed up: facades, roof and rooftop systems.' },
  { id: 'dynamic', label: 'Dynamic', sub: 'Exterior everywhere except an x-ray opening around your focus: the selected room or person, or the middle of the view.' },
  { id: 'interior', label: 'Interior', sub: 'Inside every room, no roof: the full working facility.' },
];

/** Display options for the facility view (renderer only; never part of the simulation). */
export interface Visuals {
  /** Cinematic grade: bloom, vignette, scanlines, grain (WebGL only). */
  cinematic: boolean;
  /** Dust drifting through lamp light. */
  motes: boolean;
  /** Room name plates on the map. */
  labels: boolean;
  /** How the main building is shown (see FacilityScene.updateRoof). */
  building: BuildingView;
  /** Thought bubbles: for people in a running experiment (and whoever is selected), everyone, or nobody. */
  thoughts: 'experiments' | 'all' | 'off';
}

const VISUALS_KEY = 'institute.visuals.v1';
function loadVisuals(): Visuals {
  const d: Visuals = { cinematic: true, motes: true, labels: true, building: 'interior', thoughts: 'experiments' };
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(VISUALS_KEY) : null;
    const v = raw ? { ...d, ...(JSON.parse(raw) as Partial<Visuals>) } : d;
    // "Cutaway" was removed with the front-facing camera: show those players the interior.
    // The map always shows the walls with no roofs (the exterior and dynamic views are gone).
    v.building = 'interior';
    // No longer settings: the cinematic look and dust are always on, and thought bubbles show
    // during experiments.
    v.cinematic = true;
    v.motes = true;
    v.thoughts = 'experiments';
    return v;
  } catch {
    return d;
  }
}

export interface SpeechEntry {
  characterId: string;
  text: string;
  source: string;
  at: number;
}

interface State {
  host: SimulationHost | null;
  mode: HostMode | null;
  connection: ConnectionState;
  connectionDetail?: string;
  world: WorldView | null;
  providers: AIProvider[];
  /** Newest last; capped. */
  incidents: Incident[];
  speech: SpeechEntry[];
  section: SectionId | null;
  selection: Selection;
  /** A room tapped once on a touch screen: it glows; a second tap opens it. */
  highlight: string | null;
  /** The experiment being watched on the map (its HUD is shown and its people think aloud). */
  watching: string | null;
  follow: boolean;
  toasts: Toast[];
  /** Latest render frame. The Phaser scene reads frames directly through frameBus (not through React). */
  lastFrameSim: number;
  /** Increments when a new world is loaded or the simulation is reset (renderer rebuilds the map). */
  epoch: number;
  visuals: Visuals;
}

interface Actions {
  setHost(h: SimulationHost): void;
  run(cmd: DirectorCommand, okText?: string): Promise<CommandResult>;
  setSection(s: SectionId | null): void;
  /** Open a section (never toggles it closed). */
  openSection(s: SectionId | null): void;
  setHighlight(id: string | null): void;
  watch(experimentId: string | null): void;
  select(s: Selection, follow?: boolean): void;
  setFollow(f: boolean): void;
  toast(text: string, tone?: Toast['tone']): void;
  dismissToast(id: number): void;
  setVisual<K extends keyof Visuals>(key: K, value: Visuals[K]): void;
}

let toastId = 0;

/** A phone-sized screen: sections fill it, so they replace the inspector sheet rather than stack on it. */
const phone = () => typeof window !== 'undefined' && !!window.matchMedia?.('(max-width: 760px), (max-height: 520px)').matches;

export const useStore = create<State & Actions>((set, get) => ({
  host: null,
  mode: null,
  connection: 'connecting',
  world: null,
  providers: [],
  incidents: [],
  speech: [],
  section: null,
  selection: null,
  highlight: null,
  watching: null,
  follow: false,
  toasts: [],
  lastFrameSim: 0,
  epoch: 0,
  visuals: loadVisuals(),

  setVisual(key, value) {
    const visuals = { ...get().visuals, [key]: value };
    set({ visuals });
    try {
      localStorage.setItem(VISUALS_KEY, JSON.stringify(visuals));
    } catch {
      /* storage unavailable: keep for this session only */
    }
  },

  setHost(host) {
    set({ host, mode: host.mode });
  },
  async run(cmd, okText) {
    const host = get().host;
    if (!host) return { ok: false, error: 'Not connected' };
    const r = await host.command(cmd);
    if (!r.ok) get().toast(r.error ?? 'Command failed', 'error');
    else if (okText) get().toast(okText, 'ok');
    return r;
  },
  setSection(section) {
    const next = get().section === section ? null : section;
    set({ section: next, ...(next && phone() ? { selection: null, highlight: null } : {}) });
  },
  openSection(section) {
    set({ section, ...(section && phone() ? { selection: null, highlight: null } : {}) });
  },
  setHighlight(highlight) {
    set({ highlight });
  },
  watch(watching) {
    set({ watching });
  },
  select(selection, follow = false) {
    // On a phone, opening the inspector closes a full-screen section.
    set({ selection, follow: selection?.kind === 'character' ? follow : false, highlight: null, ...(selection && phone() ? { section: null } : {}) });
  },
  setFollow(follow) {
    set({ follow });
  },
  toast(text, tone = 'info') {
    const id = ++toastId;
    // The same message again (a repeated tap) refreshes the one showing instead of stacking copies.
    const others = get().toasts.filter((t) => t.text !== text);
    set({ toasts: [...others.slice(-3), { id, text, tone }] });
    setTimeout(() => get().dismissToast(id), tone === 'error' ? 6000 : 3500);
  },
  dismissToast(id) {
    set({ toasts: get().toasts.filter((t) => t.id !== id) });
  },
}));

/**
 * Frames arrive ~10 times a second; they bypass React state and go straight to the renderer.
 * During a Studio replay the renderer is fed recorded frames instead; live frames keep arriving
 * (the simulation does not stop) and are still offered to live listeners such as session capture.
 */
type FrameListener = (f: RenderFrame) => void;
const frameListeners = new Set<FrameListener>();
const liveListeners = new Set<FrameListener>();
export const frameBus = {
  latest: null as RenderFrame | null,
  live: null as RenderFrame | null,
  replaying: false,
  publish(f: RenderFrame) {
    frameBus.live = f;
    for (const l of liveListeners) l(f);
    if (frameBus.replaying) return;
    frameBus.latest = f;
    for (const l of frameListeners) l(f);
  },
  /** Recorded frames from a Studio replay. */
  publishReplay(f: RenderFrame) {
    frameBus.latest = f;
    for (const l of frameListeners) l(f);
  },
  setReplaying(on: boolean) {
    frameBus.replaying = on;
    if (!on && frameBus.live) {
      frameBus.latest = frameBus.live;
      for (const l of frameListeners) l(frameBus.live);
    }
  },
  subscribe(l: FrameListener) {
    frameListeners.add(l);
    return () => frameListeners.delete(l);
  },
  /** Live frames only, also during replays. */
  subscribeLive(l: FrameListener) {
    liveListeners.add(l);
    return () => liveListeners.delete(l);
  },
};

/** People seen in a replay who are no longer (or not yet) in the live world. */
export const replayCast = new Map<string, Pick<Character, 'id' | 'firstName' | 'lastName' | 'title' | 'kind' | 'subjectNumber' | 'appearance' | 'species' | 'leashAnchor'>>();

/** A character by id: the live world first, then the cast of the replay being shown. */
export function castMember(id: string): Pick<Character, 'id' | 'firstName' | 'lastName' | 'title' | 'kind' | 'subjectNumber' | 'appearance' | 'species' | 'leashAnchor'> | undefined {
  if (frameBus.replaying && replayCast.has(id)) return replayCast.get(id);
  return useStore.getState().world?.characters.find((c) => c.id === id) ?? replayCast.get(id);
}

/** Wire a host's events into the store. */
export function connectHost(host: SimulationHost): void {
  const s = useStore;
  s.getState().setHost(host);
  host.start({
    init(world, providers) {
      s.setState((st) => ({ world, providers, incidents: world.incidents.slice(-300), epoch: st.epoch + 1 }));
    },
    view(world) {
      const prev = s.getState().world;
      if (prev && world.clock.step < prev.clock.step) s.setState((st) => ({ world, epoch: st.epoch + 1, incidents: world.incidents.slice(-300) }));
      else s.setState({ world });
    },
    frame(f) {
      frameBus.publish(f);
      // Update React-visible clock at most twice a second.
      if (Math.abs(f.simMinutes - s.getState().lastFrameSim) >= 0.5 || f.paused) s.setState({ lastFrameSim: f.simMinutes });
    },
    incidents(list) {
      s.setState((st) => ({ incidents: [...st.incidents, ...list].slice(-400) }));
    },
    speech(characterId, text, source) {
      s.setState((st) => ({ speech: [...st.speech, { characterId, text, source, at: Date.now() }].slice(-60) }));
    },
    connection(connection, connectionDetail) {
      s.setState({ connection, connectionDetail });
    },
  });
}
