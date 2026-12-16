/**
 * Proctor's plans: what an experiment needs (who takes part, what they know, which model each one
 * thinks with, which room) as plain data the assistant writes, checked here against what the map
 * and the account actually have, then carried out as ordinary director commands (each one undoable).
 *
 * What a plan guarantees once checked (whatever the model wrote):
 * - every look, room, model and character id exists; unknown ones are replaced and reported;
 * - each person has their own sprite while unused ones remain (the facility's drawn looks can be
 *   shared: each copy gets its own face, hair and build), and posed sprites that don't walk go
 *   only to people who stay in one place;
 * - names are unique on the map;
 * - people are spread over the room's free floor, not stacked or on furniture.
 */
import {
  displayName,
  FACE_STYLES,
  SKIN_TONES,
  TILE,
  type AIProvider,
  type AutonomyMode,
  type CharacterAppearance,
  type CharacterDraft,
  type CharacterPersonality,
  type CommandResult,
  type DirectorCommand,
  type Experiment,
  type ParticipantConduct,
  type ParticipantPost,
  type FacialHair,
  type HairStyle,
  type RelationshipValues,
  type ResponseStyle,
  type WorldView,
} from '@institute/shared';

import { furnitureOf, placesIn, takenPlaces, type Place } from './places';

/** The goat from the Goat communication pack (not a look of the characters atlas). */
export const GOAT_LOOK = 'goat';

export interface LookInfo {
  id: string;
  label: string;
  pack: string;
  /** Who the look is when brought in (name, kind, story); the plan can change any of it. */
  draft: CharacterDraft;
  /** A posed sprite (seated or standing still): it doesn't walk. */
  still?: boolean;
  /** Drawn by the app from the appearance (any number can be used, each with its own face). */
  drawn?: boolean;
}

export interface ModelChoice {
  providerId: string;
  modelId: string;
}

export interface RoomInfo {
  id: string;
  name: string;
  code: string;
  theme: string;
  outdoor: boolean;
  w: number;
  h: number;
  /** Who is in it now. */
  people: string[];
  /** Free floor to stand on (not furniture, not taken). */
  free: number;
  /** Seats and podiums, in a few words ("112 seats in rows facing the front, a podium to speak from"). */
  furniture?: string;
  newest?: true;
  selected?: true;
  inView?: true;
}

export interface ProctorContext {
  rooms: RoomInfo[];
  /** The room in the middle of the map view, the one picked on the map, the one built last. */
  lookingAt?: string;
  selected?: string;
  newest?: string;
  /** Library looks: who each is, whether it walks, how many on the map use it already. */
  looks: { id: string; label: string; pack: string; who: string; still?: true; drawn?: true; used: number }[];
  characters: { id: string; name: string; look: string; kind: string; species?: string; room?: string; occupation: string; model: string; autonomy: string; background: string; instructions: string }[];
  models: { providerId: string; provider: string; modelId: string; name: string; ready: boolean }[];
  /** Models a new participant gets when the plan doesn't say: a strong one and a quick one. */
  defaults: { strong: ModelChoice; quick: ModelChoice };
  signedIn: boolean;
  experiments: { id: string; name: string; status: string; room?: string; roomId?: string; participants: string[] }[];
}

/** For the facility's drawn looks: what this person looks like (all optional). */
export interface LookHints {
  frame?: 'masculine' | 'feminine';
  skin?: 'light' | 'medium' | 'dark';
  hair?: HairStyle;
  hairColor?: string;
  facialHair?: FacialHair;
  glasses?: boolean;
}

export interface PlanRelationship {
  /** The other person's key in this plan. */
  key: string;
  /** What this person knows or feels about them (told to them as a memory). */
  note: string;
  trust?: number;
  familiarity?: number;
  friendship?: number;
  rivalry?: number;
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
  gender?: string;
  /** One or two lines: who they are and their part (the roster's summary). */
  brief: string;
  background: string;
  /** How they think and act in this experiment: their mission prompt (custom AI instructions). */
  instructions: string;
  /** What they know when the run starts (told to them as memories). */
  knowledge: string[];
  /** Something only they know (a private memory): a hidden goal, a secret. */
  secret?: string;
  relationships?: PlanRelationship[];
  personality?: Partial<CharacterPersonality>;
  model: ModelChoice;
  responseStyle?: ResponseStyle;
  autonomy?: AutonomyMode;
  /** A room of their own (else the plan's room). */
  roomId?: string;
  hints?: LookHints;
  /** Where they are for the run: a seat, the podium, the front of the room, or anywhere (spread out). */
  post?: PostKind;
  /** free: about the room, paired up to talk; hold: stay in their place, listening; address: speak to the room from it. */
  conduct?: ParticipantConduct;
}

export type PostKind = 'seat' | 'podium' | 'front' | 'any';

export interface ProctorPlan {
  title: string;
  summary: string;
  roomId: string;
  scenario: string;
  startingConditions: string;
  successCriteria: string;
  durationMin: number;
  characters: PlanCharacter[];
  /** Start the run as soon as everything is set up. */
  startNow?: boolean;
  /** Add these people to this (draft) experiment instead of saving a new one. */
  experimentId?: string;
}

/** A change to a character already on the map ("make the agent more patient"). */
export interface TuneOp {
  characterId: string;
  background?: string;
  /** Replaces the whole mission prompt. */
  instructions?: string;
  /** Added to the end of the mission prompt (an adjustment: "be more aggressive"). */
  addInstructions?: string;
  model?: ModelChoice;
  addKnowledge?: string[];
  personality?: Partial<CharacterPersonality>;
  moveToRoom?: string;
  /** Their place in their experiment (a seat, the podium; 'none': no place), even during a run. */
  post?: PostKind | 'none';
  conduct?: ParticipantConduct;
  /** Take them off the map (archived: undo brings them back). */
  remove?: boolean;
}

export interface ProctorTurn {
  reply: string;
  chips?: string[];
  plan?: ProctorPlan;
  tune?: TuneOp[];
  /** An experiment to start now. */
  start?: string;
}

const TRAITS: (keyof CharacterPersonality)[] = ['confidence', 'curiosity', 'introversion', 'sociability', 'empathy', 'humor', 'competitiveness', 'riskTolerance'];
const NEUTRAL: CharacterPersonality = { confidence: 50, curiosity: 50, introversion: 50, sociability: 50, empathy: 50, humor: 40, competitiveness: 40, riskTolerance: 45, decisionTendencies: '' };
const REL_KEYS = ['trust', 'familiarity', 'friendship', 'rivalry'] as const;

const text = (v: unknown, max: number, fallback = '') => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : fallback);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// ------------------------------------------------------------------ what the map has

/** Tile indices people can stand on in a room right now (floor, not under furniture, not taken). */
export function freeTiles(world: WorldView, roomId: string): number[] {
  const fl = world.facility.floors[0];
  const W = fl.width;
  const blocked = new Set<number>();
  for (const o of world.facility.objects) {
    if (o.floorId !== fl.id) continue;
    if (o.blocking) for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) blocked.add(y * W + x);
    // Floor a piece's art covers (a hall's backdrop, walls, seats): nobody is put there.
    for (const [dx, dy, w, h] of o.blocks ?? []) for (let y = o.y + dy; y < o.y + dy + h; y++) for (let x = o.x + dx; x < o.x + dx + w; x++) blocked.add(y * W + x);
  }
  for (const c of world.characters) if (c.status === 'active') blocked.add(c.position.y * W + c.position.x);
  const out: number[] = [];
  for (let i = 0; i < fl.tiles.length; i++) {
    if (fl.areas[i] !== roomId || blocked.has(i)) continue;
    const t = fl.tiles[i];
    if (t === TILE.FLOOR || t === TILE.HALL) out.push(i);
  }
  return out;
}

/** Who can be used, where, and with which models, read from the world and the account. */
export function buildContext(world: WorldView, providers: AIProvider[], looks: LookInfo[], opts: { lookingAt?: string; selected?: string; signedIn: boolean }): ProctorContext {
  const fl = world.facility.floors[0];
  const roomOf = (x: number, y: number) => fl.areas[y * fl.width + x];
  const usable = world.facility.rooms.filter((r) => r.bounds.w >= 2 && r.bounds.h >= 2 && !(r.outdoor && r.bounds.w * r.bounds.h > 400));
  // Rooms are kept in the order they were built: the last is the newest.
  const newest = [...usable].reverse().find((r) => !r.outdoor)?.id;
  const ids = new Set(usable.map((r) => r.id));
  const lookingAt = opts.lookingAt && ids.has(opts.lookingAt) ? opts.lookingAt : undefined;
  const selected = opts.selected && ids.has(opts.selected) ? opts.selected : undefined;
  const active = world.characters.filter((c) => c.status === 'active' && c.kind !== 'director');
  const rooms: RoomInfo[] = usable.map((r) => {
    const furniture = furnitureOf(world, r.id);
    return {
      id: r.id,
      name: r.name,
      code: r.code,
      theme: r.theme,
      outdoor: !!r.outdoor,
      w: r.bounds.w,
      h: r.bounds.h,
      people: active.filter((c) => roomOf(c.position.x, c.position.y) === r.id).map(displayName),
      free: freeTiles(world, r.id).length,
      ...(furniture ? { furniture } : {}),
      ...(r.id === newest ? { newest: true as const } : {}),
      ...(r.id === selected ? { selected: true as const } : {}),
      ...(r.id === lookingAt ? { inView: true as const } : {}),
    };
  });
  const models: ProctorContext['models'] = [];
  for (const p of providers) {
    if (p.id === 'local') continue;
    for (const m of p.models) if (m.id !== 'auto') models.push({ providerId: p.id, provider: p.name, modelId: m.id, name: m.name, ready: p.configured });
  }
  const ready = models.filter((m) => m.ready);
  const pool = ready.length ? ready : models;
  // A strong model for the one doing the work, a quick one for animals and extras. Kimi: Pro and
  // Pro Highspeed. Elsewhere: the first listed, and one whose name says it is quick.
  // Kimi: Highspeed for everyone by default (2-5 s a reply against Pro's 5-30 s, as good in
  // experiments); Pro when the Director asks for it.
  const strong = pool.find((m) => m.modelId === 'kimi-k3.1-pro-highspeed') ?? pool.find((m) => m.modelId === 'kimi-k3.1-pro') ?? pool[0];
  const quick = pool.find((m) => /highspeed|mini|flash|haiku|fast/i.test(m.modelId + m.name)) ?? strong;
  const pick = (m?: { providerId: string; modelId: string }): ModelChoice => (m ? { providerId: m.providerId, modelId: m.modelId } : { providerId: 'local', modelId: 'local' });
  const used = (look: string) => active.filter((c) => (look === GOAT_LOOK ? c.species === 'goat' : c.appearance.look === look)).length;
  return {
    rooms,
    lookingAt,
    selected,
    newest,
    looks: [
      ...looks.map((l) => ({
        id: l.id,
        label: l.label,
        pack: l.pack,
        who: [l.draft.occupation, l.draft.kind].filter(Boolean).join(', '),
        ...(l.still ? { still: true as const } : {}),
        ...(l.drawn ? { drawn: true as const } : {}),
        used: l.drawn ? 0 : used(l.id),
      })),
      { id: GOAT_LOOK, label: 'Experiment goat', pack: 'Goat communication', who: 'goat (animal)', used: used(GOAT_LOOK) },
    ],
    characters: active.map((c) => {
      const area = roomOf(c.position.x, c.position.y);
      return {
        id: c.id,
        name: displayName(c),
        look: c.species === 'goat' ? GOAT_LOOK : (c.appearance.look ?? 'drawn'),
        kind: c.kind,
        species: c.species,
        room: world.facility.rooms.find((r) => r.id === area)?.name,
        occupation: c.occupation,
        model: `${c.ai.providerId}/${c.ai.modelId}`,
        autonomy: c.autonomy,
        background: c.background.slice(0, 140),
        instructions: c.ai.customInstructions.slice(0, 300),
      };
    }),
    models,
    defaults: { strong: pick(strong), quick: pick(quick) },
    signedIn: opts.signedIn,
    experiments: world.experiments.map((e) => ({
      id: e.id,
      name: e.name,
      status: e.status,
      room: world.facility.rooms.find((r) => r.id === e.roomId)?.name,
      roomId: e.roomId,
      participants: e.participants.map((p) => {
        const c = world.characters.find((x) => x.id === p.characterId);
        // How they take part ("seated, listens"), so a change can build on it.
        const how = p.conduct === 'address' ? 'speaks to the room' : p.conduct === 'hold' ? (p.post?.objectId ? 'seated, listens' : 'stays in place') : '';
        return `${c ? displayName(c) : p.characterId}${how ? ` (${how})` : ''}`;
      }),
    })),
  };
}

/** A room the person named or pointed at, or null. */
export function findRoom(ctx: ProctorContext, said: string): string | null {
  const s = said.toLowerCase();
  // "the room I just made", "the new room"
  if (ctx.newest && /\b(just (made|built|created|drew)|new(est)?|last) room\b|\broom i (just )?(made|built|created|drew)\b/.test(s)) return ctx.newest;
  if (/\b(this|that|current|here)\b/.test(s) || /looking at|where i.?m looking|in view|selected|picked/.test(s)) {
    if (ctx.selected) return ctx.selected;
    if (ctx.lookingAt) return ctx.lookingAt;
  }
  // Longest names first, so "Observation 2" wins over "Observation".
  for (const r of [...ctx.rooms].sort((a, b) => b.name.length - a.name.length)) {
    if (r.name && s.includes(r.name.toLowerCase())) return r.id;
    if (r.code && r.code.length > 2 && s.includes(r.code.toLowerCase())) return r.id;
  }
  return null;
}

/** The room to use when the plan doesn't name one: picked on the map, in view, the only one. */
export function defaultRoom(ctx: ProctorContext): string {
  return ctx.selected ?? ctx.lookingAt ?? (ctx.rooms.filter((r) => !r.outdoor).length === 1 ? ctx.rooms.find((r) => !r.outdoor)!.id : '');
}

/** "4 characters", "four people": the number of people asked for, if any. */
export function countAsked(said: string): number | null {
  const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, pair: 2, couple: 2 };
  const m = said.toLowerCase().match(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|pair|couple)\s+(?:of\s+)?(?:\w+\s+){0,3}?(characters?|people|persons?|agents?|subjects?|participants?|ais?|bots?|sprites?|humans?|researchers?|guards?|kids?|students?|strangers?|members?|players?|thieves|men|women)\b/);
  if (!m) return null;
  const n = Number(m[1]) || NUM[m[1]];
  return n > 0 && n <= 12 ? n : null;
}

// ------------------------------------------------------------------ checking a plan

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

function hintsOk(h: unknown): LookHints | undefined {
  if (!h || typeof h !== 'object') return undefined;
  const o = h as Record<string, unknown>;
  const out: LookHints = {};
  if (o.frame === 'masculine' || o.frame === 'feminine') out.frame = o.frame;
  if (o.skin === 'light' || o.skin === 'medium' || o.skin === 'dark') out.skin = o.skin;
  if (typeof o.hair === 'string' && ['short', 'crew', 'side-part', 'long', 'bob', 'bun', 'curly', 'bald', 'ponytail', 'pompadour', 'messy', 'afro', 'braids'].includes(o.hair)) out.hair = o.hair as HairStyle;
  if (typeof o.hairColor === 'string') out.hairColor = o.hairColor.slice(0, 20);
  if (typeof o.facialHair === 'string' && ['none', 'mustache', 'beard', 'stubble', 'goatee'].includes(o.facialHair)) out.facialHair = o.facialHair as FacialHair;
  if (typeof o.glasses === 'boolean') out.glasses = o.glasses;
  return Object.keys(out).length ? out : undefined;
}

function relationshipsOk(r: unknown): PlanRelationship[] {
  if (!Array.isArray(r)) return [];
  const out: PlanRelationship[] = [];
  for (const x0 of r.slice(0, 8)) {
    if (!x0 || typeof x0 !== 'object') continue;
    const x = x0 as Record<string, unknown>;
    const key = text(x.key, 24).toLowerCase();
    const note = text(x.note, 300);
    if (!key || !note) continue;
    const rel: PlanRelationship = { key, note };
    for (const k of REL_KEYS) if (typeof x[k] === 'number' && Number.isFinite(x[k])) rel[k] = clamp(Math.round(x[k] as number), 0, 100);
    out.push(rel);
  }
  return out;
}

const FIRST = {
  female: ['Noor', 'Iva', 'Lena', 'Maya', 'Rhea', 'Tess', 'Zara', 'Ines', 'Kaia', 'Sana', 'Odile', 'Yara'],
  male: ['Felix', 'Luka', 'Omar', 'Jonas', 'Rafe', 'Idris', 'Teo', 'Milo', 'Anton', 'Kofi', 'Bram', 'Cyrus'],
  any: ['Rowan', 'Quinn', 'Sage', 'Remy', 'Arden', 'Blake', 'Emery', 'Lumi', 'Kit', 'Robin'],
};
const SURNAMES = ['Rennick', 'Quill', 'Sato', 'Pike', 'Okafor', 'Lindqvist', 'Moreau', 'Haddad', 'Varga', 'Ibarra', 'Novak', 'Achterberg', 'Kowal', 'Mbeki', 'Castell', 'Dunmore'];

/** A look (by who it is) or a role that isn't a living person. */
const UNEARTHLY = /\b(spirits?|ghosts?|ghostly|phantoms?|wraiths?|spectres?|specters?|apparitions?|haunt\w*|demons?|monsters?|creatures?|undead|supernatural|entity)\b/i;

/** A role that stays in one place (so a posed, non-walking sprite suits it). */
const STAYS = /\b(sit|sits|seated|sitting|desk|stationary|stays?|still|statue|guard post|behind the counter|chained|bedridden|asleep|motionless)\b/i;

/**
 * The model's plan made safe to show and run (see the top of this file). `prev` is the plan this
 * one revises: people marked keep take their details from it. `want` is how many people were asked
 * for. Returns null when there is nobody to place.
 */
const CONDUCTS: ParticipantConduct[] = ['free', 'hold', 'address'];
const POSTS: PostKind[] = ['seat', 'podium', 'front', 'any'];

/** A person's place and conduct from the model: a speaker needs somewhere to speak from. */
function placeOk(c: Record<string, unknown>, before?: PlanCharacter): Pick<PlanCharacter, 'post' | 'conduct'> {
  const conduct = CONDUCTS.find((x) => x === c.conduct) ?? before?.conduct;
  let post = POSTS.find((x) => x === c.post) ?? before?.post;
  if (conduct === 'address' && (!post || post === 'seat' || post === 'any')) post = 'podium';
  if (conduct === 'hold' && !post) post = 'any';
  return { ...(post ? { post } : {}), ...(conduct && conduct !== 'free' ? { conduct } : {}) };
}

function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of xs) m.set(key(x), [...(m.get(key(x)) ?? []), x]);
  return m;
}

export function checkPlan(raw: unknown, ctx: ProctorContext, opts: { prev?: ProctorPlan; want?: number | null; distinct?: boolean } = {}): { plan: ProctorPlan; problems: string[]; needsRoom: boolean; renamed: [string, string][] } | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const problems: string[] = [];
  const list = Array.isArray(o.characters) ? o.characters.slice(0, 8) : [];
  const keys = new Set<string>();
  const characters: PlanCharacter[] = [];
  const lookIds = new Set(ctx.looks.map((l) => l.id));
  const people = ctx.looks.filter((l) => l.id !== GOAT_LOOK);
  const takenNames = new Set(ctx.characters.map((c) => c.name.toLowerCase()));
  for (const [i, c0] of list.entries()) {
    if (!c0 || typeof c0 !== 'object') continue;
    const c = c0 as Record<string, unknown>;
    let key = text(c.key, 24).toLowerCase().replace(/[^a-z0-9-]/g, '') || `p${i + 1}`;
    while (keys.has(key)) key += '2';
    keys.add(key);
    const before = c.keep ? opts.prev?.characters.find((p) => p.key === key) : undefined;
    let look = text(c.look, 60) || before?.look || '';
    const goat = look === GOAT_LOOK || /goat/i.test(look);
    if (goat) look = GOAT_LOOK;
    else if (!lookIds.has(look)) {
      // (Quietly: the card shows the look that was chosen.)
      look = '';
    }
    const fallbackModel = goat ? ctx.defaults.quick : ctx.defaults.strong;
    const model = modelOk(ctx, c.model) ?? before?.model ?? fallbackModel;
    if (c.model && !modelOk(ctx, c.model)) problems.push(`Model ${(c.model as ModelChoice).modelId ?? '?'} isn't available: used ${model.modelId}`);
    const role = text(c.role, 80, before?.role ?? (goat ? 'Animal subject' : 'Participant'));
    const brief = text(c.brief, 400, before?.brief ?? '');
    characters.push({
      key,
      look,
      firstName: text(c.firstName, 40, before?.firstName ?? (goat ? 'Clover' : 'Subject')),
      lastName: text(c.lastName, 40, before?.lastName ?? (goat ? 'Goat' : SURNAMES[i % SURNAMES.length])),
      kind: c.kind === 'staff' ? 'staff' : c.kind === 'subject' ? 'subject' : (before?.kind ?? 'subject'),
      role,
      occupation: text(c.occupation, 80, before?.occupation ?? (goat ? 'Goat' : 'Research participant')),
      age: typeof c.age === 'number' ? clamp(Math.round(c.age), 1, 120) : before?.age,
      gender: text(c.gender, 30, before?.gender ?? ''),
      brief,
      background: text(c.background, 1500, before?.background ?? ''),
      instructions: text(c.instructions, 2500, before?.instructions ?? ''),
      knowledge: c.knowledge ? knowledgeOk(c.knowledge) : (before?.knowledge ?? []),
      secret: text(c.secret, 400, before?.secret ?? '') || undefined,
      relationships: c.relationships ? relationshipsOk(c.relationships) : before?.relationships,
      personality: personalityOk(c.personality) ?? before?.personality,
      model,
      responseStyle: c.responseStyle === 'terse' || c.responseStyle === 'expressive' || c.responseStyle === 'conversational' ? c.responseStyle : (before?.responseStyle ?? (goat ? 'terse' : 'conversational')),
      // Participants wait where they were placed until the run starts (starting a run sets them
      // going, and puts this back when it ends).
      autonomy: c.autonomy === 'directed' || c.autonomy === 'autonomous' ? c.autonomy : 'frozen',
      roomId: text(c.roomId, 80) || before?.roomId,
      hints: hintsOk(c.hints) ?? before?.hints,
      ...placeOk(c, before),
    });
  }
  if (!characters.length) return null;

  // Rooms.
  const roomOk = (id: string) => (ctx.rooms.some((r) => r.id === id) ? id : findRoom(ctx, id) ?? '');
  let roomId = text(o.roomId, 80);
  roomId = roomId ? roomOk(roomId) : '';
  if (!roomId) roomId = opts.prev?.roomId && ctx.rooms.some((r) => r.id === opts.prev!.roomId) ? opts.prev.roomId : defaultRoom(ctx);
  for (const c of characters) if (c.roomId) c.roomId = roomOk(c.roomId) || undefined;
  // Places the room has to give: a speaker with no podium speaks from the front; seats that
  // aren't there (or too few) mean standing in place.
  for (const [rid, group] of groupBy(characters, (c) => c.roomId ?? roomId)) {
    const info = ctx.rooms.find((r) => r.id === rid);
    const seats = Number(/(\d+) seats?/.exec(info?.furniture ?? '')?.[1] ?? 0);
    const podium = /to speak from|podiums/.test(info?.furniture ?? '');
    let seated = 0;
    for (const c of group) {
      if (c.post === 'podium' && !podium) c.post = 'front';
      if (c.post === 'seat' && ++seated > seats) {
        c.post = 'any';
        if (seated === seats + 1) problems.push(seats ? `Only ${seats} seats in ${info?.name ?? 'the room'}: the rest stand` : `No seats in ${info?.name ?? 'the room'}: they stand in place`);
      }
    }
  }

  // Sprites: each person their own while unused ones remain; posed sprites only for people who
  // stay put; a spirit's sprite only for a spirit; drawn looks for the rest (each copy drawn
  // differently, so they still look like different people).
  const taken = new Set<string>();
  const usedOnMap = new Map(ctx.looks.map((l) => [l.id, l.used]));
  const fits = (l: (typeof people)[number], c: PlanCharacter) => (!l.still || STAYS.test(`${c.role} ${c.brief}`)) && (!UNEARTHLY.test(l.who) || UNEARTHLY.test(`${c.role} ${c.occupation} ${c.brief}`));
  // A Library sprite nobody wears yet (two people in one sprite look like the same person).
  const fresh = (c: PlanCharacter) => people.filter((x) => !x.drawn && !taken.has(x.id) && !(usedOnMap.get(x.id) ?? 0) && fits(x, c));
  // The sprites already worn in the room a person goes to.
  const roomName = (id?: string) => ctx.rooms.find((r) => r.id === id)?.name;
  const inRoom = (c: PlanCharacter) => new Set(ctx.characters.filter((x) => x.room && x.room === roomName(c.roomId ?? roomId)).map((x) => x.look));
  // Asked for different characters: the Library's own sprites (the facility's people all wear the
  // house clothes), while one is left that nobody in this plan or this room wears.
  const libraryLeft = (c: PlanCharacter) => people.some((x) => !x.drawn && !x.still && !UNEARTHLY.test(x.who) && !taken.has(x.id) && !inRoom(c).has(x.id));
  for (const c of characters) {
    if (c.look === GOAT_LOOK) continue;
    const l = people.find((x) => x.id === c.look);
    // A facility role (staff, a researcher, a guard, a test subject) may wear the facility's look.
    // ("Research participant", the default occupation, isn't one.)
    const facilityRole = /\b(facility|test subjects?|lab(oratory)? (tech|technician|assistant|worker)s?|researchers?|scientists?|doctors?|nurses?|guards?|technicians?|staff|orderly|orderlies)\b/i.test(`${c.role} ${c.occupation}`);
    const clash = l && (l.drawn ? !!opts.distinct && libraryLeft(c) && (!facilityRole || taken.has(l.id)) : taken.has(l.id) || (!!usedOnMap.get(l.id) && fresh(c).length > 0));
    if (l && !clash && fits(l, c)) {
      taken.add(l.id);
      continue;
    }
    // (Quietly: the card shows the look chosen.) A fresh Library sprite. Then, asked for different
    // sprites, one nobody in this room wears (worn elsewhere on the map); otherwise a drawn look,
    // drawn differently for each person. Then whatever is left.
    const drawn = people.find((x) => x.drawn && (c.kind === 'staff' || facilityRole ? /staff|research/i.test(x.id) : /subject/i.test(x.id))) ?? people.find((x) => x.drawn);
    const reuse = people.filter((x) => !x.drawn && !taken.has(x.id) && fits(x, c) && !inRoom(c).has(x.id)).sort((a, b) => (usedOnMap.get(a.id) ?? 0) - (usedOnMap.get(b.id) ?? 0));
    const keepDrawn = l?.drawn && fits(l, c) ? l : undefined;
    const pick = fresh(c)[0] ?? (opts.distinct ? reuse[0] ?? keepDrawn ?? drawn : keepDrawn ?? drawn ?? reuse[0]) ?? people[0];
    c.look = pick?.id ?? '';
    if (pick) taken.add(pick.id);
  }

  // Names: first names unique on the map and in the plan (people call each other by first name),
  // full names too.
  const firsts = new Set(ctx.characters.map((c) => c.name.split(' ')[0].toLowerCase()));
  const renames: [string, string][] = [];
  const asSaid = new Map(characters.map((c) => [c.key, `${c.firstName} ${c.lastName}`.trim()]));
  for (const c of characters) {
    if (c.look === GOAT_LOOK && !firsts.has(c.firstName.toLowerCase())) {
      firsts.add(c.firstName.toLowerCase());
      continue;
    }
    if (firsts.has(c.firstName.toLowerCase())) {
      const g = (c.gender ?? '').toLowerCase();
      const pool = /female|woman/.test(g) ? FIRST.female : /male|man/.test(g) ? FIRST.male : FIRST.any;
      const free = [...pool, ...FIRST.any].find((n) => !firsts.has(n.toLowerCase()));
      if (free) {
        renames.push([c.firstName, free]);
        c.firstName = free;
      }
    }
    firsts.add(c.firstName.toLowerCase());
  }
  const used = new Set(takenNames);
  for (const c of characters) {
    let full = `${c.firstName} ${c.lastName}`.trim().toLowerCase();
    if (used.has(full)) {
      const free = SURNAMES.find((s) => !used.has(`${c.firstName} ${s}`.toLowerCase()));
      if (free) {
        c.lastName = free;
        full = `${c.firstName} ${free}`.toLowerCase();
      }
    }
    used.add(full);
  }
  // Someone renamed is renamed wherever the plan names them in full.
  const renamed: [string, string][] = [];
  for (const c of characters) {
    const was = asSaid.get(c.key)!;
    const now = `${c.firstName} ${c.lastName}`.trim();
    if (was !== now && was.includes(' ')) renamed.push([was, now]);
  }
  if (renamed.length) {
    const swap = (t: string) => renamed.reduce((acc, [a, b]) => acc.split(a).join(b), t);
    for (const c of characters) {
      c.brief = swap(c.brief);
      c.background = swap(c.background);
      c.instructions = swap(c.instructions);
      c.knowledge = c.knowledge.map(swap);
      if (c.secret) c.secret = swap(c.secret);
    }
  }

  // Relationships only between people in this plan.
  for (const c of characters) if (c.relationships) c.relationships = c.relationships.filter((r) => r.key !== c.key && keys.has(r.key));

  // Adding to an experiment that exists and isn't running.
  const exId = text(o.experimentId, 80);
  const ex = exId ? ctx.experiments.find((e) => e.id === exId) : undefined;
  if (exId && !ex) problems.push('That experiment no longer exists: these people get a new one');
  if (ex && ex.status !== 'draft' && ex.status !== 'completed') problems.push(`${ex.name} is running: these people get a new experiment`);
  const experimentId = ex && (ex.status === 'draft' || ex.status === 'completed') ? ex.id : undefined;

  if (opts.want && characters.length < opts.want) problems.push(`You asked for ${opts.want}; this plan has ${characters.length}`);
  const room = ctx.rooms.find((r) => r.id === roomId);
  const here = characters.filter((c) => !c.roomId || c.roomId === roomId).length;
  if (room && here > room.free) problems.push(`${room.name} has floor for ${room.free}: the rest will stand at the nearest free spots`);

  const dur = typeof o.durationMin === 'number' ? Math.round(o.durationMin) : (opts.prev?.durationMin ?? 120);
  return {
    plan: {
      title: text(o.title, 120, opts.prev?.title ?? 'New experiment'),
      summary: text(o.summary, 600, opts.prev?.summary ?? ''),
      roomId,
      scenario: text(o.scenario, 2500, opts.prev?.scenario ?? ''),
      startingConditions: text(o.startingConditions, 1200, opts.prev?.startingConditions ?? ''),
      successCriteria: text(o.successCriteria, 1200, opts.prev?.successCriteria ?? ''),
      durationMin: clamp(dur, 5, 24 * 60),
      characters,
      ...(o.startNow === true ? { startNow: true } : {}),
      ...(experimentId ? { experimentId } : {}),
    },
    problems,
    needsRoom: !roomId,
    renamed,
  };
}

/** Clean tune operations (only characters that exist). */
export function checkTune(raw: unknown, ctx: ProctorContext): TuneOp[] {
  if (!Array.isArray(raw)) return [];
  const out: TuneOp[] = [];
  for (const t0 of raw.slice(0, 12)) {
    if (!t0 || typeof t0 !== 'object') continue;
    const t = t0 as Record<string, unknown>;
    const id = text(t.characterId, 80);
    const who = ctx.characters.find((c) => c.id === id) ?? ctx.characters.find((c) => c.name.toLowerCase() === id.toLowerCase());
    if (!who) continue;
    const op: TuneOp = { characterId: who.id };
    if (t.remove === true) {
      out.push({ characterId: who.id, remove: true });
      continue;
    }
    if (typeof t.background === 'string') op.background = text(t.background, 1500);
    if (typeof t.instructions === 'string') op.instructions = text(t.instructions, 2500);
    if (typeof t.addInstructions === 'string' && t.addInstructions.trim()) op.addInstructions = text(t.addInstructions, 800);
    const m = modelOk(ctx, t.model);
    if (m) op.model = m;
    const k = knowledgeOk(t.addKnowledge);
    if (k.length) op.addKnowledge = k;
    const p = personalityOk(t.personality);
    if (p && Object.keys(p).length) op.personality = p;
    const room = typeof t.moveToRoom === 'string' ? (ctx.rooms.find((r) => r.id === t.moveToRoom)?.id ?? findRoom(ctx, t.moveToRoom)) : null;
    if (room) op.moveToRoom = room;
    // A place in their experiment: a speaker needs somewhere to speak from.
    const conduct = CONDUCTS.find((x) => x === t.conduct);
    const post = t.post === 'none' ? 'none' : POSTS.find((x) => x === t.post);
    if (conduct) op.conduct = conduct;
    if (post) op.post = post;
    if (conduct === 'address' && (!post || post === 'seat' || post === 'any' || post === 'none')) op.post = 'podium';
    if (conduct === 'hold' && !post) op.post = 'any';
    if (conduct === 'free' && !post) op.post = 'none';
    if (Object.keys(op).length > 1) out.push(op);
  }
  return out;
}

// ------------------------------------------------------------------ how people look

const HAIR_COLORS: Record<string, string> = { black: '#1c1a1a', brown: '#4a3222', auburn: '#7a3a22', red: '#9a3b22', blonde: '#c9a861', grey: '#8e8e8a', gray: '#8e8e8a', white: '#d8d6d0' };
const HAIR_CYCLE = ['#2a2420', '#4a3222', '#1c1a1a', '#c9a861', '#7a3a22', '#8e8e8a'];
const MASC_HAIR: HairStyle[] = ['crew', 'short', 'side-part', 'messy', 'curly', 'bald', 'afro', 'pompadour'];
const FEM_HAIR: HairStyle[] = ['long', 'bob', 'bun', 'ponytail', 'curly', 'braids', 'afro'];

/** The facility's drawn look for one person: each copy gets its own build, skin, hair and face. */
export function drawnAppearance(base: CharacterAppearance, c: PlanCharacter, n: number): CharacterAppearance {
  const seed = [...`${c.firstName}${c.lastName}`].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) + n * 7;
  const h = c.hints ?? {};
  const g = (c.gender ?? '').toLowerCase();
  const frame = h.frame ?? (/female|woman|she/.test(g) ? 'feminine' : /male|man|he/.test(g) ? 'masculine' : seed % 2 ? 'feminine' : 'masculine');
  const skin = h.skin ? SKIN_TONES[{ light: 0, medium: 1, dark: 2 }[h.skin]] : SKIN_TONES[seed % SKIN_TONES.length];
  const hairs = frame === 'feminine' ? FEM_HAIR : MASC_HAIR;
  const hair = h.hair ?? hairs[(seed >>> 3) % hairs.length];
  const color = h.hairColor ? (HAIR_COLORS[h.hairColor.toLowerCase()] ?? (/^#[0-9a-f]{6}$/i.test(h.hairColor) ? h.hairColor : HAIR_CYCLE[0])) : (c.age ?? 30) > 58 ? '#8e8e8a' : HAIR_CYCLE[(seed >>> 5) % HAIR_CYCLE.length];
  const facial: FacialHair = h.facialHair ?? (frame === 'masculine' && (seed >>> 7) % 3 === 0 ? (['stubble', 'beard', 'mustache', 'goatee'] as FacialHair[])[(seed >>> 9) % 4] : 'none');
  const glasses = h.glasses ?? (seed >>> 11) % 4 === 0;
  const accessories = [...base.accessories.filter((a) => a !== 'glasses'), ...(glasses ? (['glasses'] as const) : [])];
  return { ...base, frame, skinTone: skin, hairStyle: hair, hairColor: color, facialHair: facial, face: FACE_STYLES[(seed >>> 13) % FACE_STYLES.length], accessories };
}

export function draftOf(c: PlanCharacter, looks: LookInfo[], n = 0): CharacterDraft {
  const preset = looks.find((l) => l.id === c.look);
  const goat = c.look === GOAT_LOOK;
  const personality: CharacterPersonality = { ...NEUTRAL, ...(preset?.draft.personality ?? {}), ...(c.personality ?? {}) };
  if (!personality.decisionTendencies) personality.decisionTendencies = c.instructions.slice(0, 200);
  const appearance = preset?.draft.appearance && !goat ? (preset.drawn ? drawnAppearance(preset.draft.appearance as CharacterAppearance, c, n) : preset.draft.appearance) : undefined;
  return {
    ...(goat ? { species: 'goat' as const } : {}),
    ...(appearance ? { appearance } : {}),
    ...(preset && !goat ? { genderPresentation: c.gender || preset.draft.genderPresentation, age: preset.draft.age } : c.gender ? { genderPresentation: c.gender } : {}),
    kind: c.kind,
    firstName: c.firstName,
    lastName: c.lastName,
    occupation: c.occupation,
    // (A person's age: the simulation keeps people 18 to 110; an animal keeps its default.)
    ...(c.age && !goat ? { age: clamp(c.age, 18, 110) } : {}),
    background: c.background || c.brief,
    personality,
    autonomy: c.autonomy ?? 'frozen',
    ai: { providerId: c.model.providerId, modelId: c.model.modelId, customInstructions: c.instructions || c.brief, memoryDepth: 12, responseStyle: c.responseStyle ?? 'conversational', decisionFrequency: 'high' },
  };
}

// ------------------------------------------------------------------ carrying a plan out

export interface Step {
  label: string;
  state: 'todo' | 'doing' | 'done' | 'failed';
  error?: string;
}

export type Runner = (cmd: DirectorCommand, label: string) => Promise<CommandResult>;

/**
 * Where n people stand in a room: an even spread over its free floor (a grid sized to the room,
 * each point taken by the nearest free tile not already used), away from the walls where there is
 * room. Falls back to the room's middle when the floor is full (the simulation then finds the
 * nearest free spot).
 */
export function spots(world: WorldView, roomId: string, n: number, taken: Set<number> = new Set()): { x: number; y: number }[] {
  const fl = world.facility.floors[0];
  const W = fl.width;
  const room = world.facility.rooms.find((r) => r.id === roomId);
  if (!room || n <= 0) return [];
  const b = room.bounds;
  const free = freeTiles(world, roomId).filter((i) => !taken.has(i));
  // Prefer tiles off the walls when the room is big enough.
  const inner = free.filter((i) => {
    const x = i % W;
    const y = (i - x) / W;
    return x > b.x && x < b.x + b.w - 1 && y > b.y && y < b.y + b.h - 1;
  });
  const pool = inner.length >= n ? inner : free;
  // An even grid of n points over the room.
  const cols = Math.max(1, Math.min(n, Math.round(Math.sqrt((n * b.w) / Math.max(1, b.h)))));
  const rows = Math.ceil(n / cols);
  const out: { x: number; y: number }[] = [];
  const left = new Set(pool);
  for (let k = 0; k < n; k++) {
    const r = Math.floor(k / cols);
    const inRow = r === rows - 1 ? n - r * cols : cols;
    const cIdx = k - r * cols;
    const px = b.x + ((cIdx + 0.5) * b.w) / inRow - 0.5;
    const py = b.y + ((r + 0.5) * b.h) / rows - 0.5;
    let best = -1;
    let bestD = Infinity;
    for (const i of left) {
      const x = i % W;
      const y = (i - x) / W;
      const d = (x - px) ** 2 + (y - py) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best < 0) {
      out.push({ x: Math.floor(b.x + b.w / 2), y: Math.floor(b.y + b.h / 2) });
      continue;
    }
    left.delete(best);
    taken.add(best);
    out.push({ x: best % W, y: Math.floor(best / W) });
  }
  return out;
}

export function stepsOf(plan: ProctorPlan): Step[] {
  const rels = plan.characters.some((c) => c.relationships?.length);
  return [
    ...plan.characters.map((c) => ({ label: `Bring in ${c.firstName} ${c.lastName} (${c.role})`, state: 'todo' as const })),
    ...plan.characters.filter((c) => c.knowledge.length || c.secret).map((c) => ({ label: `Brief ${c.firstName}: ${c.knowledge.length} thing${c.knowledge.length === 1 ? '' : 's'} to know${c.secret ? ', and a secret' : ''}`, state: 'todo' as const })),
    ...(rels ? [{ label: 'Who knows whom', state: 'todo' as const }] : []),
    { label: plan.experimentId ? 'Add them to the experiment' : `Save the experiment “${plan.title}”`, state: 'todo' },
    ...(plan.startNow ? [{ label: 'Start the run', state: 'todo' as const }] : []),
  ];
}

/**
 * Carry the plan out, step by step (progress after each). Stops at the first failure; what was done
 * stays done (and can be undone from the log). Returns the new characters and the experiment.
 */
/** The front of a room for a speaker with no podium: free floor before the seats (or the top), mid-way. */
function frontOf(world: WorldView, roomId: string, taken: Set<string>): ParticipantPost | undefined {
  const fl = world.facility.floors[0];
  const W = fl.width;
  const { seats } = placesIn(world, roomId);
  const room = world.facility.rooms.find((r) => r.id === roomId);
  if (!room) return undefined;
  const tiles = freeTiles(world, roomId).map((i) => ({ x: i % W, y: Math.floor(i / W) })).filter((t) => !taken.has(`${t.x},${t.y}`));
  const firstRow = seats.length ? Math.min(...seats.map((s) => s.tile.y)) : Infinity;
  const ahead = tiles.filter((t) => t.y < firstRow - 1);
  const pool = ahead.length ? ahead : tiles;
  const mid = seats.length ? seats.reduce((a, s) => a + s.tile.x, 0) / seats.length : room.bounds.x + room.bounds.w / 2;
  // The row nearest the seats (else the top of the room), as near the middle as it gets.
  const rowY = seats.length && ahead.length ? Math.max(...ahead.map((t) => t.y)) : Math.min(...pool.map((t) => t.y));
  const best = pool.filter((t) => t.y === rowY).sort((a, b) => Math.abs(a.x - mid) - Math.abs(b.x - mid))[0];
  return best ? { tile: best, facing: 'down', label: 'the front of the room' } : undefined;
}

/** Each person's post in their room: seats front rows first, the podium, the front of the room. */
export function postsFor(world: WorldView, roomId: string, people: PlanCharacter[], taken = takenPlaces(world)): Map<string, ParticipantPost> {
  const out = new Map<string, ParticipantPost>();
  const { seats, podiums } = placesIn(world, roomId);
  const free = (p: Place) => !taken.has(`${p.tile.x},${p.tile.y}`);
  for (const c of people) {
    let p: ParticipantPost | undefined;
    if (c.post === 'seat') p = seats.find(free);
    else if (c.post === 'podium') p = podiums.find(free);
    if (c.post === 'front' || (c.post === 'podium' && !p)) p = frontOf(world, roomId, taken);
    if (!p) continue;
    out.set(c.key, { tile: { ...p.tile }, ...(p.facing ? { facing: p.facing } : {}), ...(p.objectId ? { objectId: p.objectId, spotIndex: p.spotIndex } : {}), ...(p.label ? { label: p.label } : {}) });
    taken.add(`${p.tile.x},${p.tile.y}`);
  }
  return out;
}

export async function runPlan(plan: ProctorPlan, world: WorldView, looks: LookInfo[], run: Runner, progress: (steps: Step[]) => void): Promise<{ ok: boolean; characterIds: string[]; experimentId?: string; started?: boolean; error?: string }> {
  plan = { ...plan, characters: plan.characters.map((c) => ({ ...c, knowledge: c.knowledge.map((k) => k.trim()).filter(Boolean) })) };
  const steps = stepsOf(plan);
  let at = 0;
  const begin = () => {
    steps[at].state = 'doing';
    progress([...steps]);
  };
  const end = (r: CommandResult) => {
    steps[at].state = r.ok ? 'done' : 'failed';
    if (!r.ok) steps[at].error = r.error;
    progress([...steps]);
    at++;
    return r;
  };
  const room = world.facility.rooms.find((r) => r.id === plan.roomId);
  if (!room) return { ok: false, characterIds: [], error: 'Choose a room first' };
  // Where everyone stands, room by room.
  const taken = new Set<number>();
  const where = new Map<string, { x: number; y: number }>();
  const byRoom = new Map<string, PlanCharacter[]>();
  for (const c of plan.characters) {
    const rid = c.roomId && world.facility.rooms.some((r) => r.id === c.roomId) ? c.roomId : plan.roomId;
    byRoom.set(rid, [...(byRoom.get(rid) ?? []), c]);
  }
  // Posts first (seats, the podium), then everyone else spread over what's left.
  const posts = new Map<string, ParticipantPost>();
  const W = world.facility.floors[0].width;
  const claimed = takenPlaces(world);
  for (const [rid, cs] of byRoom) {
    for (const [k, p] of postsFor(world, rid, cs, claimed)) {
      posts.set(k, p);
      where.set(k, { ...p.tile });
      taken.add(p.tile.y * W + p.tile.x);
    }
    const rest = cs.filter((c) => !posts.has(c.key));
    spots(world, rid, rest.length, taken).forEach((p, i) => where.set(rest[i].key, p));
  }
  // Holding their place without a seat: where they were put, facing the front.
  for (const c of plan.characters) if (c.conduct === 'hold' && !posts.has(c.key) && where.get(c.key)) posts.set(c.key, { tile: { ...where.get(c.key)! }, facing: 'up', label: 'their place' });
  const ids = new Map<string, string>();
  const drawnCount = new Map<string, number>();
  for (const c of plan.characters) {
    begin();
    const n = drawnCount.get(c.look) ?? 0;
    drawnCount.set(c.look, n + 1);
    const rid = [...byRoom].find(([, cs]) => cs.includes(c))![0];
    const home = world.facility.rooms.find((r) => r.id === rid);
    const r = end(await run({ type: 'createCharacter', draft: draftOf(c, looks, n), tile: where.get(c.key), roomId: home && !home.outdoor ? home.id : undefined }, steps[at].label));
    if (!r.ok || !r.createdId) return { ok: false, characterIds: [...ids.values()], error: r.error };
    ids.set(c.key, r.createdId);
  }
  const fail = (r: CommandResult) => ({ ok: false, characterIds: [...ids.values()], error: r.error });
  for (const c of plan.characters) {
    if (!c.knowledge.length && !c.secret) continue;
    begin();
    const id = ids.get(c.key)!;
    let last: CommandResult = { ok: true };
    for (const k of c.knowledge) {
      last = await run({ type: 'addMemory', memory: { characterId: id, category: 'experiment', epistemic: 'told', content: k, importance: 8, private: false, aboutCharacterIds: [], tags: ['proctor', 'briefing'], roomId: plan.roomId }, inBatch: true }, steps[at].label);
      if (!last.ok) return fail(end(last));
    }
    if (c.secret) {
      last = await run({ type: 'addMemory', memory: { characterId: id, category: 'personal_history', epistemic: 'experienced', content: c.secret, importance: 9, private: true, aboutCharacterIds: [], tags: ['proctor', 'secret'] }, inBatch: true }, steps[at].label);
      if (!last.ok) return fail(end(last));
    }
    end(last);
  }
  if (plan.characters.some((c) => c.relationships?.length)) {
    begin();
    let last: CommandResult = { ok: true };
    for (const c of plan.characters)
      for (const rel of c.relationships ?? []) {
        const a = ids.get(c.key);
        const b = ids.get(rel.key);
        if (!a || !b) continue;
        const values: Partial<RelationshipValues> = {};
        for (const k of REL_KEYS) if (rel[k] !== undefined) values[k] = rel[k];
        if (values.familiarity === undefined) values.familiarity = 40;
        last = await run({ type: 'setRelationship', fromId: a, toId: b, values, inBatch: true }, 'Who knows whom');
        if (!last.ok) return fail(end(last));
        last = await run({ type: 'addMemory', memory: { characterId: a, category: 'relationship', epistemic: 'recalls', content: rel.note, importance: 7, private: false, aboutCharacterIds: [b], tags: ['proctor'] }, inBatch: true }, 'Who knows whom');
        if (!last.ok) return fail(end(last));
      }
    end(last);
  }
  begin();
  const newParticipants = plan.characters.map((c) => ({
    characterId: ids.get(c.key)!,
    role: c.role,
    providerId: c.model.providerId,
    modelId: c.model.modelId,
    ...(posts.get(c.key) ? { post: posts.get(c.key) } : {}),
    ...(c.conduct ? { conduct: c.conduct } : {}),
  }));
  const existing = plan.experimentId ? world.experiments.find((e) => e.id === plan.experimentId) : undefined;
  const ex = end(
    await run(
      existing
        ? { type: 'saveExperiment', experiment: { id: existing.id, participants: [...existing.participants, ...newParticipants] } as never }
        : {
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
              participants: newParticipants,
            },
          },
      steps[at].label,
    ),
  );
  if (!ex.ok) return fail(ex);
  const experimentId = existing?.id ?? ex.createdId;
  let started = false;
  if (plan.startNow && experimentId) {
    begin();
    const s = end(await run({ type: 'startExperiment', id: experimentId }, 'Start the run'));
    if (!s.ok) return { ok: false, characterIds: [...ids.values()], experimentId, error: s.error };
    started = true;
  }
  return { ok: true, characterIds: [...ids.values()], experimentId, started };
}

/** Apply tune operations to characters already on the map. */
export async function runTune(ops: TuneOp[], world: WorldView, run: Runner): Promise<{ ok: boolean; error?: string; done: number }> {
  let done = 0;
  // An experiment that isn't running keeps each participant's model for its runs (a run puts it
  // back on them when it starts), so a new model goes there too, or the next run would undo it.
  const roster = new Map<string, { name: string; participants: Experiment['participants'] }>();
  for (const op of ops) {
    if (!op.model || op.remove) continue;
    for (const e of world.experiments) {
      if (e.status === 'running' || e.status === 'paused') continue;
      const cur = roster.get(e.id)?.participants ?? e.participants;
      if (!cur.some((p) => p.characterId === op.characterId)) continue;
      roster.set(e.id, { name: e.name, participants: cur.map((p) => (p.characterId === op.characterId ? { ...p, providerId: op.model!.providerId, modelId: op.model!.modelId } : p)) });
    }
  }
  for (const [id, e] of roster) {
    const r = await run({ type: 'saveExperiment', experiment: { id, participants: e.participants } as never }, `${e.name}: models updated`);
    if (!r.ok) return { ok: false, error: r.error, done };
  }
  for (const op of ops) {
    const c = world.characters.find((x) => x.id === op.characterId);
    if (!c) continue;
    const name = displayName(c);
    if (op.remove) {
      const r = await run({ type: 'archiveCharacter', id: c.id }, `${name} left`);
      if (!r.ok) return { ok: false, error: r.error, done };
      done++;
      continue;
    }
    const patch: CharacterDraft = {};
    if (op.background !== undefined) patch.background = op.background;
    if (op.personality) patch.personality = { ...c.personality, ...op.personality };
    const prompt = op.instructions !== undefined ? op.instructions : c.ai.customInstructions;
    const custom = op.addInstructions ? `${prompt.trim()}\n\n${op.addInstructions.trim()}`.trim() : prompt;
    if (op.instructions !== undefined || op.addInstructions || op.model) patch.ai = { ...c.ai, customInstructions: custom.slice(0, 4000), ...(op.model ?? {}) };
    if (Object.keys(patch).length) {
      const r = await run({ type: 'updateCharacter', id: c.id, patch }, `Tuned ${name}`);
      if (!r.ok) return { ok: false, error: r.error, done };
    }
    for (const k of op.addKnowledge ?? []) {
      const r = await run({ type: 'addMemory', memory: { characterId: c.id, category: 'experiment', epistemic: 'told', content: k, importance: 8, private: false, aboutCharacterIds: [], tags: ['proctor', 'briefing'] }, inBatch: true }, `Briefed ${name}`);
      if (!r.ok) return { ok: false, error: r.error, done };
    }
    if (op.moveToRoom) {
      const r = await run({ type: 'teleport', id: c.id, roomId: op.moveToRoom, quiet: true }, `Moved ${name}`);
      if (!r.ok) return { ok: false, error: r.error, done };
    }
    done++;
  }
  // Places in their experiments (the latest one each is in), seats front rows first.
  const placed = ops.filter((op) => !op.remove && (op.post || op.conduct));
  const claimed = takenPlaces(world);
  for (const op of placed) {
    const ex = [...world.experiments].reverse().find((e) => e.status !== 'aborted' && e.participants.some((p) => p.characterId === op.characterId));
    const c = world.characters.find((x) => x.id === op.characterId);
    if (!ex || !c) continue;
    const mine = ex.participants.find((p) => p.characterId === c.id)!.post?.tile;
    if (mine) claimed.delete(`${mine.x},${mine.y}`);
    claimed.delete(`${c.position.x},${c.position.y}`);
    let post: ParticipantPost | null | undefined;
    if (op.post === 'none') post = null;
    else if (op.post === 'any') post = { tile: { ...c.position }, facing: 'up', label: 'their place' };
    else if (op.post && ex.roomId) post = postsFor(world, ex.roomId, [{ key: c.id, post: op.post } as PlanCharacter], claimed).get(c.id) ?? null;
    if (post) claimed.add(`${post.tile.x},${post.tile.y}`);
    const r = await run({ type: 'setPost', experimentId: ex.id, characterId: c.id, ...(post !== undefined ? { post } : {}), ...(op.conduct ? { conduct: op.conduct } : {}) }, `${displayName(c)}: new place`);
    if (!r.ok) return { ok: false, error: r.error, done };
  }
  return { ok: true, done };
}
