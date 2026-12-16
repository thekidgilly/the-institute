/**
 * The Proctor conversation: messages (kept on this device), what is being worked on, and carrying
 * out a plan or a set of changes with progress shown on its card.
 */
import { SKIN_TONES } from '@institute/shared';
import { create } from 'zustand';
import { relayAvailable, useCloud } from '../cloud/cloud';
import { lookPresets } from '../editor/looks';
import { focusRoom, getScene } from '../game/PhaserGame';
import { useEditor } from '../store/editor';
import { useStore } from '../store/store';
import { answer, type ChatLine } from './brain';
import { buildContext, runPlan, runTune, type LookInfo, type ProctorContext, type ProctorPlan, type Step, type TuneOp } from './plan';

export interface Msg extends ChatLine {
  id: string;
  chips?: string[];
  tune?: TuneOp[];
  problems?: string[];
  needsRoom?: boolean;
  offline?: boolean;
  /** An experiment to start (Proctor was asked to start a run). */
  start?: string;
  /** Carrying out this message's plan or changes. */
  steps?: Step[];
  running?: boolean;
  error?: string;
  started?: boolean;
}

interface ProctorState {
  lines: Msg[];
  busy: boolean;
  /** What Proctor is doing while busy ("Writing profiles 2/4…"). */
  busyText: string;
  /** A request the built-in recipes are waiting to finish (they asked which room). */
  pending?: string;
  send(text: string): Promise<void>;
  editPlan(id: string, plan: ProctorPlan): void;
  apply(id: string): Promise<void>;
  applyTune(id: string): Promise<void>;
  clear(): void;
}

const KEY = 'institute.proctor.v1';
let seq = 0;
const newId = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`;

function load(): Msg[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Msg[];
    // A card left half done when the app closed shows as stopped.
    return Array.isArray(raw) ? raw.map((m) => ({ ...m, running: false })) : [];
  } catch {
    return [];
  }
}
function save(lines: Msg[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(lines.slice(-60)));
  } catch {
    /* storage full or blocked */
  }
}

/**
 * The facility's own people (drawn by the app, so they walk and can be dressed in the character
 * editor), then the Library's ready-made characters.
 */
const FACILITY_LOOKS: LookInfo[] = [
  {
    id: 'facility-researcher',
    label: 'Facility staff',
    pack: 'Facility',
    drawn: true,
    draft: {
      kind: 'staff',
      occupation: 'Researcher',
      genderPresentation: 'Female',
      age: 34,
      appearance: { skinTone: SKIN_TONES[1], hairStyle: 'bun', hairColor: '#2a2420', face: 'sharp', facialHair: 'none', clothing: 'lab-coat', clothingColor: '#e9e9e4', accentColor: '#62a8ff', accessories: ['glasses', 'badge', 'clipboard'], frame: 'feminine', shirtColor: '#cfd8e3', pantsColor: '#3a3f48', shoes: 'shoes' },
    },
  },
  {
    id: 'facility-subject',
    label: 'Facility subject',
    pack: 'Facility',
    drawn: true,
    draft: {
      kind: 'subject',
      occupation: 'Test subject',
      genderPresentation: 'Male',
      age: 29,
      appearance: { skinTone: SKIN_TONES[0], hairStyle: 'crew', hairColor: '#3b2a1e', face: 'neutral', facialHair: 'none', clothing: 'sweats', clothingColor: '#8a8d92', accentColor: '#8a8d92', accessories: [], shirtColor: '#f2f2f0', pantsColor: '#8a8d92', shoes: 'sneakers' },
    },
  },
];

export function looks(): LookInfo[] {
  // The Library's posed characters (seated, standing still) don't walk.
  return [...FACILITY_LOOKS, ...lookPresets().map((l) => ({ ...l, still: l.draft.autonomy === 'frozen' || undefined }))];
}

/** The room picked on the map: being edited, or opened. */
export function roomSelected(): string | undefined {
  const ed = useEditor.getState().roomEdit;
  if (ed) return ed;
  const sel = useStore.getState().selection;
  return sel?.kind === 'room' ? sel.id : undefined;
}

/** The room in the middle of the map view, if any. */
export function roomInView(): string | undefined {
  const sc = getScene();
  const world = useStore.getState().world;
  const v = sc?.mapEditor?.viewTiles();
  if (!v || !world) return undefined;
  const fl = world.facility.floors[0];
  const x = Math.floor(v.cx);
  const y = Math.floor(v.cy);
  if (x < 0 || y < 0 || x >= fl.width || y >= fl.height) return undefined;
  const id = fl.areas[y * fl.width + x];
  return world.facility.rooms.some((r) => r.id === id) ? id : undefined;
}

export function context(): ProctorContext | null {
  const st = useStore.getState();
  if (!st.world) return null;
  const ctx = buildContext(st.world, st.providers, looks(), { lookingAt: roomInView(), selected: roomSelected(), signedIn: relayAvailable() });
  // Keep the prompt small on busy maps.
  ctx.characters = ctx.characters.slice(-40);
  return ctx;
}

/** Proctor's model, or the recipes, as shown in the header. */
export function brainLabel(): string {
  return relayAvailable() ? 'Kimi K3.1 Pro Highspeed' : useCloud.getState().enabled ? 'Built-in recipes · sign in for Kimi' : 'Built-in recipes';
}

const runner = async (cmd: Parameters<ReturnType<typeof useStore.getState>['run']>[0]) => {
  const host = useStore.getState().host;
  if (!host) return { ok: false, error: 'Not connected' };
  return host.command(cmd);
};

export const useProctor = create<ProctorState>((set, get) => {
  const patch = (id: string, p: Partial<Msg>) => {
    const lines = get().lines.map((m) => (m.id === id ? { ...m, ...p } : m));
    set({ lines });
    save(lines);
  };
  return {
    lines: load(),
    busy: false,
    busyText: '',
    async send(text) {
      const said = text.trim();
      if (!said || get().busy) return;
      const ctx = context();
      const user: Msg = { id: newId(), role: 'user', text: said };
      const lines = [...get().lines, user];
      set({ lines, busy: true, busyText: 'Thinking…' });
      save(lines);
      if (!ctx) {
        const l2 = [...lines, { id: newId(), role: 'proctor' as const, text: 'The facility hasn’t loaded yet. Try again in a moment.' }];
        set({ lines: l2, busy: false });
        return;
      }
      // The plan being revised (the latest one not set up yet).
      const prev = [...lines].reverse().find((m) => m.role === 'proctor' && m.plan && !m.applied)?.plan;
      const a = await answer(lines, ctx, { pending: get().pending, prev, progress: (busyText) => set({ busyText }) });
      const msg: Msg = {
        id: newId(),
        role: 'proctor',
        text: a.reply,
        chips: a.chips,
        plan: a.plan,
        tune: a.tune,
        problems: a.problems,
        needsRoom: a.needsRoom,
        offline: a.offline,
        start: a.start,
      };
      const next = [...get().lines, msg];
      set({ lines: next, busy: false, busyText: '', pending: a.offline ? a.pending : undefined });
      save(next);
    },
    editPlan(id, plan) {
      patch(id, { plan, needsRoom: !plan.roomId });
    },
    async apply(id) {
      const m = get().lines.find((x) => x.id === id);
      const world = useStore.getState().world;
      if (!m?.plan || m.running || m.applied || !world) return;
      if (!m.plan.roomId) return patch(id, { error: 'Choose a room first' });
      patch(id, { running: true, error: undefined });
      const out = await runPlan(m.plan, world, looks(), runner, (steps) => patch(id, { steps }));
      patch(id, { running: false, applied: out.ok, error: out.ok ? undefined : out.error, experimentId: out.experimentId, characterIds: out.characterIds, started: out.started });
      if (out.ok) {
        useStore.getState().toast(out.started ? `“${m.plan.title}” is running` : `“${m.plan.title}” is set up`, 'ok');
        focusRoom(m.plan.roomId);
      }
    },
    async applyTune(id) {
      const m = get().lines.find((x) => x.id === id);
      const world = useStore.getState().world;
      if (!m?.tune || m.running || m.applied || !world) return;
      patch(id, { running: true, error: undefined });
      const out = await runTune(m.tune, world, runner);
      patch(id, { running: false, applied: out.ok, error: out.error });
      if (out.ok) useStore.getState().toast(`Updated ${out.done} character${out.done === 1 ? '' : 's'}`, 'ok');
    },
    clear() {
      set({ lines: [], pending: undefined, busyText: '' });
      save([]);
    },
  };
});
