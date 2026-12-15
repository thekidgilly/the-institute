/**
 * Proctor's plans: what an experiment needs (who takes part, what they know, which model each one
 * thinks with, which room) as plain data the assistant writes, checked here against what the map
 * and the account actually have, then carried out as ordinary director commands (each one undoable).
 */
import {
  displayName,
  type AIProvider,
  type AutonomyMode,
  type CharacterDraft,
  type CharacterPersonality,
  type CommandResult,
  type DirectorCommand,
  type ResponseStyle,
  type WorldView,
} from '@institute/shared';

/** The goat from the Goat communication pack (not a look of the characters atlas). */
export const GOAT_LOOK = 'goat';

export interface LookInfo {
  id: string;
  label: string;
  pack: string;
  /** Who the look is when brought in (name, kind, story); the plan can change any of it. */
  draft: CharacterDraft;
}

export interface ModelChoice {
  providerId: string;
  modelId: string;
}

export interface ProctorContext {
  rooms: { id: string; name: string; code: string; theme: string; outdoor: boolean; w: number; h: number; people: string[] }[];
  /** The room in the middle of the map view, if any. */
  lookingAt?: string;
  /** Library looks, with who each one is when brought in (helps pick a look that fits a role). */
  looks: { id: string; label: string; pack: string; who: string }[];
  characters: { id: string; name: string; kind: string; species?: string; room?: string; occupation: string; model: string; background: string }[];
  models: { providerId: string; provider: string; modelId: string; name: string; ready: boolean }[];
  /** Models a new participant gets when the plan doesn't say: a strong one and a quick one. */
  defaults: { strong: ModelChoice; quick: ModelChoice };
  signedIn: boolean;
  experiments: { id: string; name: string; status: string; room?: string }[];
}

export interface PlanCharacter {
  /** A short handle used inside the plan (e.g. "agent", "goat"). */
  key: string;
  /** A look id from the Library (or "goat"). */
  look: string;
  firstName: string;
  lastName: string;
  kind: 'subject' | 'staff';
  role: string;
  occupation: string;
  age?: number;
  background: string;
  /** How they think and act in this experiment (the character's custom instructions). */
  instructions: string;
  /** What they know when the run starts (told to them as memories). */
  knowledge: string[];
  personality?: Partial<CharacterPersonality>;
  model: ModelChoice;
  responseStyle?: ResponseStyle;
  autonomy?: AutonomyMode;
}

export interface ProctorPlan {
  title: string;
  summary: string;
  roomId: string;
  scenario: string;
  startingConditions: string;
  successCriteria: string;
  durationMin: number;
  characters: PlanCharacter[];
}

/** A change to a character already on the map ("make the agent more patient"). */
export interface TuneOp {
  characterId: string;
  background?: string;
  instructions?: string;
  model?: ModelChoice;
  addKnowledge?: string[];
  personality?: Partial<CharacterPersonality>;
  moveToRoom?: string;
}

export interface ProctorTurn {
  reply: string;
  chips?: string[];
  plan?: ProctorPlan;
  tune?: TuneOp[];
}

const TRAITS: (keyof CharacterPersonality)[] = ['confidence', 'curiosity', 'introversion', 'sociability', 'empathy', 'humor', 'competitiveness', 'riskTolerance'];
const NEUTRAL: CharacterPersonality = { confidence: 50, curiosity: 50, introversion: 50, sociability: 50, empathy: 50, humor: 40, competitiveness: 40, riskTolerance: 45, decisionTendencies: '' };

const text = (v: unknown, max: number, fallback = '') => (typeof v === 'string' ? v.trim().slice(0, max) : fallback);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Who the plan can use, where, and with which models, read from the world and the account. */
export function buildContext(world: WorldView, providers: AIProvider[], looks: LookInfo[], opts: { lookingAt?: string; signedIn: boolean }): ProctorContext {
  const fl = world.facility.floors[0];
  const roomOf = (x: number, y: number) => fl.areas[y * fl.width + x];
  const rooms = world.facility.rooms
    .filter((r) => r.bounds.w >= 2 && r.bounds.h >= 2 && !(r.outdoor && r.bounds.w * r.bounds.h > 400))
    .map((r) => ({
      id: r.id,
      name: r.name,
      code: r.code,
      theme: r.theme,
      outdoor: !!r.outdoor,
      w: r.bounds.w,
      h: r.bounds.h,
      people: world.characters.filter((c) => c.status === 'active' && roomOf(c.position.x, c.position.y) === r.id).map(displayName),
    }));
  const models: ProctorContext['models'] = [];
  for (const p of providers) {
    if (p.id === 'local') continue;
    for (const m of p.models) if (m.id !== 'auto') models.push({ providerId: p.id, provider: p.name, modelId: m.id, name: m.name, ready: p.configured });
  }
  const ready = models.filter((m) => m.ready);
  const pool = ready.length ? ready : models;
  // A strong model for the one doing the work, a quick one for animals and extras. Kimi: Pro and
  // Pro Highspeed. Elsewhere: the first listed, and one whose name says it is quick.
  const strong = pool.find((m) => m.modelId === 'kimi-k3.1-pro') ?? pool[0];
  const quick = pool.find((m) => /highspeed|mini|flash|haiku|fast/i.test(m.modelId + m.name)) ?? strong;
  const pick = (m?: { providerId: string; modelId: string }): ModelChoice => (m ? { providerId: m.providerId, modelId: m.modelId } : { providerId: 'local', modelId: 'local' });
  return {
    rooms,
    lookingAt: opts.lookingAt && rooms.some((r) => r.id === opts.lookingAt) ? opts.lookingAt : undefined,
    looks: [...looks.map((l) => ({ id: l.id, label: l.label, pack: l.pack, who: [l.draft.occupation, l.draft.kind].filter(Boolean).join(', ') })), { id: GOAT_LOOK, label: 'Experiment goat', pack: 'Goat communication', who: 'goat (animal)' }],
    characters: world.characters
      .filter((c) => c.status === 'active' && c.kind !== 'director')
      .map((c) => {
        const area = roomOf(c.position.x, c.position.y);
        return {
          id: c.id,
          name: displayName(c),
          kind: c.kind,
          species: c.species,
          room: world.facility.rooms.find((r) => r.id === area)?.name,
          occupation: c.occupation,
          model: `${c.ai.providerId}/${c.ai.modelId}`,
          background: c.background.slice(0, 160),
        };
      }),
    models,
    defaults: { strong: pick(strong), quick: pick(quick) },
    signedIn: opts.signedIn,
    experiments: world.experiments.map((e) => ({ id: e.id, name: e.name, status: e.status, room: world.facility.rooms.find((r) => r.id === e.roomId)?.name })),
  };
}

/** A room the person named (by name or plate), or null. */
export function findRoom(ctx: ProctorContext, said: string): string | null {
  const s = said.toLowerCase();
  if (ctx.lookingAt && (/\b(this|current|here)\b/.test(s) || /looking at|where i.?m looking/.test(s))) return ctx.lookingAt;
  // Longest names first, so "Observation 2" wins over "Observation".
  for (const r of [...ctx.rooms].sort((a, b) => b.name.length - a.name.length)) {
    if (r.name && s.includes(r.name.toLowerCase())) return r.id;
    if (r.code && s.includes(r.code.toLowerCase())) return r.id;
  }
  return null;
}

function modelOk(ctx: ProctorContext, m: unknown): ModelChoice | null {
  const o = m as Partial<ModelChoice> | undefined;
  if (!o || typeof o.providerId !== 'string') return null;
  if (o.providerId === 'local') return { providerId: 'local', modelId: 'local' };
  const hit = ctx.models.find((x) => x.providerId === o.providerId && x.modelId === o.modelId) ?? ctx.models.find((x) => x.modelId === o.modelId);
  return hit ? { providerId: hit.providerId, modelId: hit.modelId } : null;
}

function personalityOk(p: unknown): Partial<CharacterPersonality> | undefined {
  if (!p || typeof p !== 'object') return undefined;
  const o = p as Record<string, unknown>;
  const out: Partial<CharacterPersonality> = {};
  for (const k of TRAITS) if (typeof o[k] === 'number' && Number.isFinite(o[k])) (out as Record<string, number>)[k] = clamp(Math.round(o[k] as number), 0, 100);
  if (typeof o.decisionTendencies === 'string') out.decisionTendencies = o.decisionTendencies.slice(0, 300);
  return out;
}

function knowledgeOk(k: unknown): string[] {
  return Array.isArray(k) ? k.map((x) => text(x, 500)).filter(Boolean).slice(0, 10) : [];
}

/**
 * The assistant's plan made safe to show and run: unknown looks, models and rooms replaced with
 * ones that exist (problems lists what was changed), everything trimmed to sane sizes.
 * Returns null when there is nobody to place.
 */
export function checkPlan(raw: unknown, ctx: ProctorContext): { plan: ProctorPlan; problems: string[]; needsRoom: boolean } | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const problems: string[] = [];
  const list = Array.isArray(o.characters) ? o.characters.slice(0, 6) : [];
  const keys = new Set<string>();
  const characters: PlanCharacter[] = [];
  for (const [i, c0] of list.entries()) {
    if (!c0 || typeof c0 !== 'object') continue;
    const c = c0 as Record<string, unknown>;
    let look = text(c.look, 60);
    const goat = look === GOAT_LOOK || /goat/i.test(look);
    if (goat) look = GOAT_LOOK;
    else if (!ctx.looks.some((l) => l.id === look)) {
      // Not a Library look: the first person look not used yet in this plan.
      const free = ctx.looks.find((l) => l.id !== GOAT_LOOK && !characters.some((x) => x.look === l.id));
      if (look) problems.push(`No look “${look}” in the Library: used ${free?.label ?? 'the default look'}`);
      look = free?.id ?? '';
    }
    let key = text(c.key, 24).toLowerCase().replace(/[^a-z0-9-]/g, '') || `p${i + 1}`;
    while (keys.has(key)) key += '2';
    keys.add(key);
    const fallbackModel = goat ? ctx.defaults.quick : ctx.defaults.strong;
    const model = modelOk(ctx, c.model) ?? fallbackModel;
    if (c.model && !modelOk(ctx, c.model)) problems.push(`Model ${(c.model as ModelChoice).modelId ?? '?'} isn't available: used ${model.modelId}`);
    characters.push({
      key,
      look,
      firstName: text(c.firstName, 40, goat ? 'Experiment' : 'Subject'),
      lastName: text(c.lastName, 40, goat ? 'Goat' : String(i + 1)),
      kind: c.kind === 'staff' ? 'staff' : 'subject',
      role: text(c.role, 80, goat ? 'Animal subject' : 'Participant'),
      occupation: text(c.occupation, 80, goat ? 'Goat' : 'Research participant'),
      age: typeof c.age === 'number' ? clamp(Math.round(c.age), 1, 120) : undefined,
      background: text(c.background, 1200),
      instructions: text(c.instructions, 2000),
      knowledge: knowledgeOk(c.knowledge),
      personality: personalityOk(c.personality),
      model,
      responseStyle: c.responseStyle === 'terse' || c.responseStyle === 'expressive' ? c.responseStyle : 'conversational',
      // Participants wait where they were placed until the run starts (starting a run sets them
      // going, and puts this back when it ends).
      autonomy: c.autonomy === 'directed' || c.autonomy === 'autonomous' ? c.autonomy : 'frozen',
    });
  }
  if (!characters.length) return null;
  let roomId = text(o.roomId, 80);
  if (!ctx.rooms.some((r) => r.id === roomId)) {
    const named = roomId ? findRoom(ctx, roomId) : null;
    roomId = named ?? (ctx.rooms.length === 1 ? ctx.rooms[0].id : (ctx.lookingAt ?? ''));
  }
  const dur = typeof o.durationMin === 'number' ? Math.round(o.durationMin) : 60;
  return {
    plan: {
      title: text(o.title, 120, 'New experiment'),
      summary: text(o.summary, 600),
      roomId,
      scenario: text(o.scenario, 2000),
      startingConditions: text(o.startingConditions, 1000),
      successCriteria: text(o.successCriteria, 1000),
      durationMin: clamp(dur, 5, 24 * 60),
      characters,
    },
    problems,
    needsRoom: !roomId,
  };
}

/** Clean tune operations (only characters that exist). */
export function checkTune(raw: unknown, ctx: ProctorContext): TuneOp[] {
  if (!Array.isArray(raw)) return [];
  const out: TuneOp[] = [];
  for (const t0 of raw.slice(0, 8)) {
    if (!t0 || typeof t0 !== 'object') continue;
    const t = t0 as Record<string, unknown>;
    const id = text(t.characterId, 80);
    if (!ctx.characters.some((c) => c.id === id)) continue;
    const op: TuneOp = { characterId: id };
    if (typeof t.background === 'string') op.background = text(t.background, 1200);
    if (typeof t.instructions === 'string') op.instructions = text(t.instructions, 2000);
    const m = modelOk(ctx, t.model);
    if (m) op.model = m;
    const k = knowledgeOk(t.addKnowledge);
    if (k.length) op.addKnowledge = k;
    const p = personalityOk(t.personality);
    if (p && Object.keys(p).length) op.personality = p;
    const room = typeof t.moveToRoom === 'string' ? (ctx.rooms.find((r) => r.id === t.moveToRoom)?.id ?? findRoom(ctx, t.moveToRoom)) : null;
    if (room) op.moveToRoom = room;
    if (Object.keys(op).length > 1) out.push(op);
  }
  return out;
}

// ------------------------------------------------------------------ carrying a plan out

export interface Step {
  label: string;
  state: 'todo' | 'doing' | 'done' | 'failed';
  error?: string;
}

export type Runner = (cmd: DirectorCommand, label: string) => Promise<CommandResult>;

/** Where each participant stands: spread across the middle row of the room, inside its walls. */
export function spots(room: { x: number; y: number; w: number; h: number }, n: number): { x: number; y: number }[] {
  const y = room.y + Math.floor(room.h / 2);
  return Array.from({ length: n }, (_, i) => ({ x: room.x + Math.floor(((i + 1) * room.w) / (n + 1)), y }));
}

export function stepsOf(plan: ProctorPlan): Step[] {
  return [
    ...plan.characters.map((c) => ({ label: `Bring in ${c.firstName} ${c.lastName} (${c.role})`, state: 'todo' as const })),
    ...plan.characters.filter((c) => c.knowledge.length).map((c) => ({ label: `Brief ${c.firstName}: ${c.knowledge.length} thing${c.knowledge.length === 1 ? '' : 's'} to know`, state: 'todo' as const })),
    { label: `Save the experiment “${plan.title}”`, state: 'todo' },
  ];
}

export function draftOf(c: PlanCharacter, looks: LookInfo[]): CharacterDraft {
  const preset = looks.find((l) => l.id === c.look)?.draft;
  const goat = c.look === GOAT_LOOK;
  const personality: CharacterPersonality = { ...NEUTRAL, ...(preset?.personality ?? {}), ...(c.personality ?? {}) };
  if (!personality.decisionTendencies) personality.decisionTendencies = c.instructions.slice(0, 200);
  return {
    ...(goat ? { species: 'goat' as const } : {}),
    ...(preset && !goat ? { appearance: preset.appearance, genderPresentation: preset.genderPresentation, age: preset.age } : {}),
    kind: c.kind,
    firstName: c.firstName,
    lastName: c.lastName,
    occupation: c.occupation,
    // (A person's age: the simulation keeps people 18 to 110; an animal keeps its default.)
    ...(c.age && !goat ? { age: clamp(c.age, 18, 110) } : {}),
    background: c.background,
    personality,
    autonomy: c.autonomy ?? 'frozen',
    ai: { providerId: c.model.providerId, modelId: c.model.modelId, customInstructions: c.instructions, memoryDepth: 12, responseStyle: c.responseStyle ?? 'conversational', decisionFrequency: 'high' },
  };
}

/**
 * Carry the plan out, step by step (progress after each). Stops at the first failure; what was done
 * stays done (and can be undone from the log). Returns the new characters and the experiment.
 */
export async function runPlan(plan: ProctorPlan, world: WorldView, looks: LookInfo[], run: Runner, progress: (steps: Step[]) => void): Promise<{ ok: boolean; characterIds: string[]; experimentId?: string; error?: string }> {
  plan = { ...plan, characters: plan.characters.map((c) => ({ ...c, knowledge: c.knowledge.map((k) => k.trim()).filter(Boolean) })) };
  const steps = stepsOf(plan);
  let at = 0;
  const step = async (cmd: DirectorCommand) => {
    const s = steps[at];
    s.state = 'doing';
    progress([...steps]);
    const r = await run(cmd, s.label);
    s.state = r.ok ? 'done' : 'failed';
    if (!r.ok) s.error = r.error;
    progress([...steps]);
    at++;
    return r;
  };
  const room = world.facility.rooms.find((r) => r.id === plan.roomId);
  if (!room) return { ok: false, characterIds: [], error: 'Choose a room first' };
  const where = spots(room.bounds, plan.characters.length);
  const ids: string[] = [];
  for (const [i, c] of plan.characters.entries()) {
    const r = await step({ type: 'createCharacter', draft: draftOf(c, looks), tile: where[i], roomId: room.outdoor ? undefined : room.id });
    if (!r.ok || !r.createdId) return { ok: false, characterIds: ids, error: r.error };
    ids.push(r.createdId);
  }
  for (const [i, c] of plan.characters.entries()) {
    if (!c.knowledge.length) continue;
    const s = steps[at];
    s.state = 'doing';
    progress([...steps]);
    for (const k of c.knowledge) {
      const r = await run({ type: 'addMemory', memory: { characterId: ids[i], category: 'experiment', epistemic: 'told', content: k, importance: 8, private: false, aboutCharacterIds: [], tags: ['proctor', 'briefing'], roomId: room.id } }, s.label);
      if (!r.ok) {
        s.state = 'failed';
        s.error = r.error;
        progress([...steps]);
        return { ok: false, characterIds: ids, error: r.error };
      }
    }
    s.state = 'done';
    progress([...steps]);
    at++;
  }
  const ex = await step({
    type: 'saveExperiment',
    experiment: {
      name: plan.title,
      description: plan.summary,
      category: 'Proctor',
      roomId: room.id,
      scenario: plan.scenario,
      startingConditions: plan.startingConditions,
      durationMin: plan.durationMin,
      successCriteria: plan.successCriteria,
      variables: [],
      recording: { autoRecord: false, camera: 'room' },
      participants: plan.characters.map((c, i) => ({ characterId: ids[i], role: c.role, providerId: c.model.providerId, modelId: c.model.modelId })),
    },
  });
  return { ok: ex.ok, characterIds: ids, experimentId: ex.createdId, error: ex.error };
}

/** Apply tune operations to characters already on the map. */
export async function runTune(ops: TuneOp[], world: WorldView, run: Runner): Promise<{ ok: boolean; error?: string; done: number }> {
  let done = 0;
  for (const op of ops) {
    const c = world.characters.find((x) => x.id === op.characterId);
    if (!c) continue;
    const name = displayName(c);
    const patch: CharacterDraft = {};
    if (op.background !== undefined) patch.background = op.background;
    if (op.personality) patch.personality = { ...c.personality, ...op.personality };
    if (op.instructions !== undefined || op.model) patch.ai = { ...c.ai, ...(op.instructions !== undefined ? { customInstructions: op.instructions } : {}), ...(op.model ?? {}) };
    if (Object.keys(patch).length) {
      const r = await run({ type: 'updateCharacter', id: c.id, patch }, `Tuned ${name}`);
      if (!r.ok) return { ok: false, error: r.error, done };
    }
    for (const k of op.addKnowledge ?? []) {
      const r = await run({ type: 'addMemory', memory: { characterId: c.id, category: 'experiment', epistemic: 'told', content: k, importance: 8, private: false, aboutCharacterIds: [], tags: ['proctor', 'briefing'] } }, `Briefed ${name}`);
      if (!r.ok) return { ok: false, error: r.error, done };
    }
    if (op.moveToRoom) {
      const r = await run({ type: 'teleport', id: c.id, roomId: op.moveToRoom, quiet: true }, `Moved ${name}`);
      if (!r.ok) return { ok: false, error: r.error, done };
    }
    done++;
  }
  return { ok: true, done };
}
