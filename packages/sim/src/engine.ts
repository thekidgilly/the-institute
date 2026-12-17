/**
 * THE INSTITUTE simulation engine.
 *
 * Owns the rules of the world: time, needs, activities, movement, collisions, doors,
 * conversations, incidents and Director commands. It never renders and never calls an AI
 * provider directly: it asks a Brain for an intent, validates it, then executes it.
 */
import {
  type ScenarioEventKind,
  areaAt,
  areaName,
  clamp,
  createSeedWorld,
  deepClone,
  displayName,
  formatSimTime,
  hashString,
  newId,
  RELATIONSHIP_KEYS,
  Rng,
  simHour,
  type ActivityKind,
  type Brain,
  type Character,
  type CharacterActivity,
  type CharacterFrame,
  type CharacterMemory,
  type CharacterRelationship,
  type CommandResult,
  type AddressContext,
  type AddressResult,
  type ConversationContext,
  type ConversationResult,
  type Decision,
  type DecisionContext,
  type DecisionRecord,
  type DialogueLine,
  type DirectorCommand,
  type Emotion,
  type Facility,
  type Facing,
  type Incident,
  type IncidentCategory,
  type PersonSummary,
  type RelationshipValues,
  type RenderFrame,
  type Room,
  type RoomOption,
  type SelfSummary,
  type Vec2,
  type WorldState,
  type DecisionSource,
  withDecor,
  withExtras,
  grownOpenMap,
  reviseHall,
  reviseMaps,
  type RoomShift,
} from '@institute/shared';
import { ACTIVITIES, CHOOSABLE_ACTIVITIES, NEED_DECAY, scheduleBlock } from './activities';
import { applyDirectorCommand, startScenario } from './director';
import { experimentFor, tickExperiments } from './experiments';
import { NavGrid } from './grid';
import { pruneMemories, retrieveMemories } from './memory';

/** Simulated minutes per engine step. 10 steps = 1 sim minute; at normal speed hosts run 10 steps per real second. */
export const STEP_MINUTES = 0.1;
export const STEPS_PER_REAL_SECOND = 10;
export const WALK_SPEED = 0.3; // tiles per step
// How long a character waits for its model before carrying on with local behaviour: at normal
// speed 25 s for a decision and 40 s for a conversation. Without thinking, Kimi K3.1 Pro Highspeed
// answers in 2-5 s, K3.1 Pro in 10-27 s; the provider scheduler gives up on a call after 40 s.
const AI_WAIT_STEPS = 250;
const CONVERSE_WAIT_STEPS = 400;
const MAX_DECISIONS_KEPT = 25;
const MAX_MEMORIES_PER_CHARACTER = 250;

export type SimEvent =
  | { type: 'speech'; characterId: string; text: string; source: string }
  | { type: 'incident'; incident: Incident }
  | { type: 'reset' };

export interface SimulationOptions {
  /** The brain used for characters with an AI provider assigned. Should itself fall back on failure. */
  brain?: Brain;
  /** Local fallback brain (required). Used for 'local' characters, failures, timeouts and fast-forward. */
  fallback: Brain;
  /** Real-time clock for incident timestamps (injectable for tests). */
  now?: () => string;
  maxIncidents?: number;
  onEvent?: (e: SimEvent) => void;
  /** The world a reset starts over from (default: the demonstration world). */
  startWorld?: (seed: number) => WorldState;
}

interface Runtime {
  id: string;
  tile: Vec2;
  prev: Vec2; // fractional position at the previous step (for interpolation)
  next: Vec2 | null;
  progress: number;
  path: Vec2[];
  goal: Vec2 | null;
  waitSteps: number;
  pendingDecision: number; // 0 = none, otherwise step requested
  decisionToken: number;
  speech: { text: string; source: string; untilStep: number } | null;
  /** A passing inner thought for the thought bubble. */
  thought: { text: string; untilStep: number } | null;
  nextThoughtStep: number;
  conversationId: string | null;
  /** Speaking to the room (an address in progress). */
  addressId: string | null;
  lastArea: string;
  moodUntil: number;
  retargetAt: number;
  spotKey: string | null;
  nextSocialAt: number;
  /** No urgent need breaks off what they are doing before this step (see interrupt). */
  needsQuietUntil?: number;
}

interface Conversation {
  id: string;
  aId: string;
  bId: string;
  roomId?: string;
  startStep: number;
  pending: boolean;
  token: number;
  result: ConversationResult | null;
  lineIdx: number;
  nextLineStep: number;
  dialogue: DialogueLine[];
}

/** One person speaking to a room: a part of a speech, line by line. */
interface Address {
  id: string;
  speakerId: string;
  listenerIds: string[];
  roomId?: string;
  startStep: number;
  pending: boolean;
  token: number;
  result: AddressResult | null;
  lineIdx: number;
  nextLineStep: number;
  dialogue: DialogueLine[];
  experimentId?: string;
}

interface InboxItem {
  kind: 'decision' | 'conversation' | 'address';
  id: string;
  token: number;
  decision?: Decision;
  conversation?: ConversationResult;
  address?: AddressResult;
  error?: string;
}

const DIRS: Vec2[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/** Next to each other, diagonals included (furniture often leaves only a corner free to stand at). */
function nearby(a: Vec2, b: Vec2): boolean {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1;
}

export class SimulationError extends Error {}

export class Simulation {
  world!: WorldState;
  grid!: NavGrid;
  rng!: Rng;
  /** Increments whenever persistable state changes (not on pure movement). Hosts use it to throttle saves and broadcasts. */
  version = 0;
  readonly runtime = new Map<string, Runtime>();
  readonly occupancy = new Map<number, string>();
  readonly reserved = new Map<number, string>();
  readonly spots = new Map<string, string>();
  readonly conversations = new Map<string, Conversation>();
  readonly addresses = new Map<string, Address>();
  /** What each speaker said in their last finished address (for the next part to carry on from). */
  readonly lastAddress = new Map<string, string[]>();
  readonly doorOpen = new Map<string, number>();
  private inbox: InboxItem[] = [];
  private fastForward = false;
  private recentEvents: string[] = [];
  readonly opts: SimulationOptions;

  constructor(world: WorldState, opts: SimulationOptions) {
    this.opts = opts;
    this.load(world);
  }

  // ---------------------------------------------------------------- setup

  load(world: WorldState): void {
    // Worlds saved before the rooms were dressed get their set dressing now.
    world.facility = withDecor(world.facility, world.characters.map((c) => c.position));
    // Pieces from the licensed art packs, placed once.
    world.facility = withExtras(world.facility, world.characters.map((c) => c.position));
    // Open maps from before every tile could be built on grow to the new size (nothing moves).
    world.facility = grownOpenMap(world.facility);
    // Art-pack halls: the floor their art covers, the stage as floor, the podium's speaking place.
    world.facility = reviseHall(world.facility);
    // Ready-made maps the app has revised since this one was saved (addMapReviser).
    world.facility = reviseMaps(world.facility);
    this.world = world;
    const floor = world.facility.floors[0];
    if (!floor) throw new SimulationError('World has no facility floor');
    this.grid = new NavGrid(floor, world.facility);
    this.rng = new Rng(world.settings.seed + world.clock.step);
    this.runtime.clear();
    this.occupancy.clear();
    this.reserved.clear();
    this.spots.clear();
    this.conversations.clear();
    this.addresses.clear();
    this.inbox = [];
    this.doorOpen.clear();
    for (const d of world.facility.doors) this.doorOpen.set(d.id, 0);
    for (const c of world.characters) {
      if (c.status !== 'active') continue;
      // Activities and conversations are not resumed across loads; characters re-decide.
      if (c.activity?.kind === 'converse') c.activity = null;
      if (c.activity) c.activity = null;
      this.spawnRuntime(c);
    }
    this.version++;
  }

  /**
   * Swap in an edited facility (map editor): rebuild navigation, release spots on furniture that
   * is gone, move anyone left on a blocked tile, and make walkers re-plan their routes.
   */
  applyFacilityChange(next: Facility, shift?: RoomShift): void {
    const resized = next.floors[0].width !== this.grid.width || next.floors[0].height !== this.grid.height;
    this.world.facility = next;
    this.grid = new NavGrid(next.floors[0], next);
    // Grid indexes mean other tiles on a map of another size.
    if (resized) this.occupancy.clear();
    // A room moved with people in it: they go with it (whatever they were doing there carries on).
    if (shift && !resized) {
      const inRoom = [...this.runtime.values()].filter((rt) => rt.tile.x >= shift.x && rt.tile.x < shift.x + shift.w && rt.tile.y >= shift.y && rt.tile.y < shift.y + shift.h);
      for (const rt of inRoom) for (const [k, v] of this.occupancy) if (v === rt.id) this.occupancy.delete(k);
      for (const rt of inRoom) {
        const c = this.world.characters.find((x) => x.id === rt.id);
        rt.tile = { x: rt.tile.x + shift.dx, y: rt.tile.y + shift.dy };
        rt.prev = { ...rt.tile };
        if (c) c.position = { ...rt.tile };
        this.occupancy.set(this.grid.idx(rt.tile.x, rt.tile.y), rt.id);
        this.clearMovement(rt);
      }
    }
    const ids = new Set(next.objects.map((o) => o.id));
    for (const [key, holder] of [...this.spots]) {
      if (ids.has(key.split(':')[0])) continue;
      this.spots.delete(key);
      const rt = this.runtime.get(holder);
      const c = this.world.characters.find((x) => x.id === holder);
      if (rt && c) {
        rt.spotKey = null;
        this.endActivity(c, rt);
      }
    }
    for (const rt of this.runtime.values()) {
      const c = this.world.characters.find((x) => x.id === rt.id);
      if (!c) continue;
      // A new map can be a different size: bring anyone off its edge back onto it first.
      const out = rt.tile.x < 0 || rt.tile.y < 0 || rt.tile.x >= this.grid.width || rt.tile.y >= this.grid.height;
      if (out || this.grid.cost[this.grid.idx(rt.tile.x, rt.tile.y)] === 0) {
        const from = out ? { x: Math.max(1, Math.min(this.grid.width - 2, rt.tile.x)), y: Math.max(1, Math.min(this.grid.height - 2, rt.tile.y)) } : rt.tile;
        const to = this.findFreeTileNear(from, out ? 60 : 6, rt.id) ?? this.findFreeTileNear(from, 200, rt.id);
        if (to) {
          for (const [k, v] of this.occupancy) if (v === rt.id) this.occupancy.delete(k);
          rt.tile = { ...to };
          rt.prev = { ...to };
          c.position = { ...to };
          this.occupancy.set(this.grid.idx(to.x, to.y), rt.id);
        }
      }
      if (rt.path.length || rt.next) this.clearMovement(rt);
    }
    if (resized) for (const rt of this.runtime.values()) this.occupancy.set(this.grid.idx(rt.tile.x, rt.tile.y), rt.id);
    this.version++;
  }

  reset(): void {
    this.load(this.freshWorld());
    this.emit({ type: 'reset' });
  }

  /** A new starting world, as this simulation was set up to start over. */
  freshWorld(): WorldState {
    const seed = this.world.settings.seed;
    return (this.opts.startWorld ?? createSeedWorld)(seed);
  }

  private spawnRuntime(c: Character): Runtime {
    let tile = { x: Math.round(c.position.x), y: Math.round(c.position.y) };
    if (!this.grid.isWalkable(tile.x, tile.y) || this.occupancy.has(this.grid.idx(tile.x, tile.y))) {
      // (Further afield if need be: someone left behind a hall's backdrop is a fair way from the floor.)
      const free = this.findFreeTileNear(tile, 8) ?? this.findFreeTileNear(tile, 40);
      if (!free) throw new SimulationError(`No free tile for ${displayName(c)}`);
      tile = free;
    }
    c.position = { ...tile };
    const rt: Runtime = {
      id: c.id,
      tile,
      prev: { ...tile },
      next: null,
      progress: 0,
      path: [],
      goal: null,
      waitSteps: 0,
      pendingDecision: 0,
      decisionToken: 0,
      speech: null,
      thought: null,
      nextThoughtStep: this.world.clock.step + 40 + (hashString(c.id) % 200),
      conversationId: null,
      addressId: null,
      lastArea: areaAt(this.grid.floor, tile.x, tile.y),
      moodUntil: 0,
      retargetAt: 0,
      spotKey: null,
      nextSocialAt: this.world.clock.step + this.rng.int(50, 600),
    };
    this.runtime.set(c.id, rt);
    this.occupancy.set(this.grid.idx(tile.x, tile.y), c.id);
    return rt;
  }

  /** Remove a character from the map (archive/delete). */
  despawn(id: string): void {
    const rt = this.runtime.get(id);
    if (!rt) return;
    if (rt.conversationId) this.endConversation(rt.conversationId, true);
    this.releaseSpot(rt);
    this.clearMovement(rt);
    const i = this.grid.idx(rt.tile.x, rt.tile.y);
    if (this.occupancy.get(i) === id) this.occupancy.delete(i);
    this.runtime.delete(id);
  }

  ensureRuntime(c: Character): void {
    if (c.status === 'active' && !this.runtime.has(c.id)) this.spawnRuntime(c);
  }

  get now(): number {
    return this.world.clock.simMinutes;
  }

  get step(): number {
    return this.world.clock.step;
  }

  realNow(): string {
    return this.opts.now ? this.opts.now() : new Date().toISOString();
  }

  character(id: string | undefined): Character | undefined {
    if (!id) return undefined;
    return this.world.characters.find((c) => c.id === id);
  }

  activeCharacters(): Character[] {
    return this.world.characters.filter((c) => c.status === 'active');
  }

  room(id: string | undefined): Room | undefined {
    if (!id) return undefined;
    return this.world.facility.rooms.find((r) => r.id === id);
  }

  emit(e: SimEvent): void {
    this.opts.onEvent?.(e);
  }

  touch(): void {
    this.version++;
  }

  // ---------------------------------------------------------------- main loop

  /** Advance the simulation by one fixed step (6 simulated seconds). */
  tick(): void {
    if (this.world.settings.paused) return;
    this.advance();
  }

  /** Advance one step regardless of pause (used by tick and advanceTime). */
  advance(): void {
    const clock = this.world.clock;
    clock.step += 1;
    clock.simMinutes = Math.round((clock.simMinutes + STEP_MINUTES) * 10) / 10;
    this.processInbox();
    this.updateScenarioEvents();
    const chars = this.activeCharacters();
    for (const c of chars) {
      const rt = this.runtime.get(c.id);
      if (!rt) continue;
      rt.prev = this.position(rt);
      if (rt.speech && rt.speech.untilStep <= clock.step) rt.speech = null;
      if (rt.thought && rt.thought.untilStep <= clock.step) rt.thought = null;
      if (clock.step >= rt.nextThoughtStep) this.ambientThought(c, rt);
      if (c.autonomy === 'frozen') {
        this.holdFrozen(rt);
        continue;
      }
      // The Head Doctor is the Director's own avatar: her needs do not run down.
      if (c.kind !== 'director') this.updateNeeds(c);
      if (clock.step % 10 === 0) this.updateEmotion(c, rt);
      this.think(c, rt);
      this.move(c, rt);
    }
    this.updateConversations();
    this.updateAddresses();
    this.updateDoors();
    if (clock.step % 10 === 0) tickExperiments(this);
    if (clock.step % 20 === 0) this.checkEncounters();
    if (clock.step % 600 === 0) this.pruneAllMemories();
  }

  /** Run steps instantly. AI requests are not made while fast-forwarding; local behaviour is used. */
  advanceMinutes(minutes: number): void {
    const steps = Math.round(minutes / STEP_MINUTES);
    this.fastForward = true;
    try {
      for (let i = 0; i < steps; i++) this.advance();
    } finally {
      this.fastForward = false;
    }
    this.touch();
  }

  // ---------------------------------------------------------------- needs & emotion

  private updateNeeds(c: Character): void {
    const a = c.activity;
    const performing = a && a.phase === 'perform';
    const spec = performing ? ACTIVITIES[a.kind] : undefined;
    const n = c.needs;
    for (const k of Object.keys(NEED_DECAY) as (keyof typeof NEED_DECAY)[]) {
      let rate = -NEED_DECAY[k];
      if (k === 'social') rate *= 0.4 + c.personality.sociability / 100;
      if (k === 'energy' && a?.kind === 'sleep' && performing) rate = 0;
      if ((k === 'hunger' || k === 'social') && a?.kind === 'sleep' && performing) rate *= 0.4;
      if (spec?.effects[k]) rate += spec.effects[k]!;
      n[k] = clamp(n[k] + rate * STEP_MINUTES, 0, 100);
    }
    let stressRate = (spec?.stressPerMin ?? 0) - 0.015 * Math.sign(c.emotion.stress - 20);
    if (n.hunger < 20) stressRate += 0.03;
    if (n.energy < 15) stressRate += 0.03;
    if (n.social < 15 && c.personality.sociability > 60) stressRate += 0.02;
    c.emotion.stress = clamp(c.emotion.stress + stressRate * STEP_MINUTES, 0, 100);
  }

  private updateEmotion(c: Character, rt: Runtime): void {
    const n = c.needs;
    const e = c.emotion;
    const avg = (n.hunger + n.energy + n.social + n.focus + n.comfort) / 5;
    e.valence = clamp(Math.round(avg - 50 - e.stress * 0.4 + c.personality.humor * 0.1), -100, 100);
    e.arousal = clamp(Math.round(30 + e.stress * 0.5 + (c.activity?.kind === 'sleep' ? -25 : 0)), 0, 100);
    if (this.step < rt.moodUntil) return;
    let mood: Emotion = 'calm';
    if (this.world.activeEvents.some((ev) => ev.kind === 'alarm' || ev.kind === 'lockdown' || ev.kind === 'blackout')) mood = e.stress > 50 ? 'afraid' : 'anxious';
    else if (e.stress > 70) mood = 'anxious';
    else if (n.energy < 20) mood = 'tired';
    else if (n.hunger < 20) mood = 'irritated';
    else if (n.social < 25 && c.personality.sociability > 55) mood = 'lonely';
    else if (c.activity?.kind === 'work' || c.activity?.kind === 'experiment') mood = 'focused';
    else if (c.activity?.kind === 'investigate') mood = 'curious';
    else if (e.valence > 25) mood = c.personality.humor > 60 ? 'cheerful' : 'content';
    else if (e.valence < -20) mood = c.personality.empathy < 40 ? 'irritated' : 'anxious';
    e.mood = mood;
  }

  // ---------------------------------------------------------------- decisions

  private think(c: Character, rt: Runtime): void {
    if (rt.conversationId) return;
    const a = c.activity;
    if (rt.pendingDecision) {
      if (this.step - rt.pendingDecision > AI_WAIT_STEPS) {
        // The provider is too slow: continue on local behaviour (spec §9).
        rt.pendingDecision = 0;
        rt.decisionToken++;
        this.world.aiUsage.fallbacks++;
        this.decideLocally(c, 'idle', 'AI response took too long; local behaviour used');
      }
      return;
    }
    if (c.autonomy === 'controlled') {
      if (a && a.phase === 'perform' && a.kind === 'goto' && this.performElapsed(a) >= a.durationMin) this.completeActivity(c, rt);
      if (a && a.phase === 'perform' && a.source !== 'controlled' && a.source !== 'director' && this.performElapsed(a) >= a.durationMin) this.completeActivity(c, rt);
      else if (a && a.phase === 'perform' && (a.source === 'director') && this.performElapsed(a) >= a.durationMin) this.completeActivity(c, rt);
      return;
    }
    if (!a) {
      this.requestDecision(c, rt, c.objective?.status === 'active' ? 'objective' : 'idle');
      return;
    }
    // Urgent needs interrupt low-priority activities (autonomous only).
    if (c.autonomy === 'autonomous' && a.source !== 'director' && a.source !== 'experiment' && this.step >= (rt.needsQuietUntil ?? 0)) {
      if (c.needs.hunger < 10 && a.kind !== 'eat' && a.priority < 4) return this.interrupt(c, rt, 'hunger');
      if (c.needs.energy < 8 && a.kind !== 'sleep' && a.kind !== 'rest' && a.priority < 4) return this.interrupt(c, rt, 'exhaustion');
    }
    if (a.phase === 'perform') {
      if (a.kind === 'socialize' && a.targetCharacterId && !rt.conversationId && this.step >= rt.retargetAt) {
        // Looking for company: if the target wandered off, follow them.
        const target = this.runtime.get(a.targetCharacterId);
        if (target && !nearby(target.tile, rt.tile)) {
          rt.retargetAt = this.step + 25;
          this.retargetSocial(c, rt, a);
        } else if (target) {
          this.tryStartConversation(c, a.targetCharacterId);
        }
      }
      if (this.performElapsed(a) >= a.durationMin) this.completeActivity(c, rt);
    } else if (a.kind === 'socialize' && a.targetCharacterId && this.step >= rt.retargetAt) {
      rt.retargetAt = this.step + 25;
      const target = this.runtime.get(a.targetCharacterId);
      if (!target) {
        this.completeActivity(c, rt);
      } else if (rt.goal && manhattan(target.tile, rt.goal) > 2) {
        this.retargetSocial(c, rt, a);
      }
    }
  }

  private performElapsed(a: CharacterActivity): number {
    return a.performStartedAt === undefined ? 0 : this.now - a.performStartedAt;
  }

  private interrupt(c: Character, rt: Runtime, why: string): void {
    // Whatever they choose now stands for half an hour: on a map with nowhere to eat or sleep
    // (a computer lab) the need can't be met, and asking again every step left them frozen,
    // breaking off and re-deciding all day.
    rt.needsQuietUntil = this.step + 300;
    this.endActivity(c, rt);
    this.requestDecision(c, rt, 'interrupted', `Interrupted by ${why}`);
  }

  /** Ask the right brain for a decision. */
  requestDecision(c: Character, rt: Runtime, trigger: DecisionContext['trigger'], lastRejection?: string): void {
    // Directed characters follow their objective deterministically.
    if (c.objective?.status === 'active' && (c.autonomy === 'directed' || c.objective.issuedBy === 'experiment')) {
      const o = c.objective;
      const activity: ActivityKind = o.activity ?? (o.targetCharacterId ? 'socialize' : 'goto');
      const d: Decision = {
        activity,
        roomId: o.targetRoomId,
        targetCharacterId: o.targetCharacterId,
        reason: `Following objective: ${o.description}`,
        source: o.issuedBy === 'experiment' ? 'experiment' : 'director',
        ...(o.targetSpot ? { spot: o.targetSpot } : {}),
        ...(o.targetTile ? { tile: o.targetTile } : {}),
        ...(o.facing ? { facing: o.facing } : {}),
        ...(o.durationMin ? { durationMin: o.durationMin } : {}),
      };
      if (this.applyDecision(c, d)) return;
      // Objective cannot be carried out right now: say why and fall through to autonomous behaviour.
    }
    const ctx = this.buildDecisionContext(c, trigger, lastRejection);
    const useAI = !!this.opts.brain && this.world.settings.aiEnabled && !this.fastForward && c.ai.providerId !== 'local';
    if (!useAI) {
      this.decideLocally(c, trigger, undefined, ctx);
      return;
    }
    let out: Decision | Promise<Decision>;
    try {
      out = this.opts.brain!.decide(ctx);
    } catch (err) {
      this.decideLocally(c, trigger, `Brain error: ${(err as Error).message}`, ctx);
      return;
    }
    if (isPromise(out)) {
      rt.pendingDecision = this.step;
      const token = ++rt.decisionToken;
      out.then(
        (decision) => this.inbox.push({ kind: 'decision', id: c.id, token, decision }),
        (err: Error) => this.inbox.push({ kind: 'decision', id: c.id, token, error: err?.message ?? String(err) }),
      );
    } else {
      if (!this.applyDecision(c, out)) this.decideLocally(c, 'rejected', c.decisions[0]?.rejectionReason, ctx);
    }
  }

  private decideLocally(c: Character, trigger: DecisionContext['trigger'], note?: string, ctx?: DecisionContext): void {
    const context = ctx ?? this.buildDecisionContext(c, trigger, note);
    if (note) context.lastRejection = note;
    let d = this.opts.fallback.decide(context);
    if (isPromise(d)) {
      // The fallback brain must be synchronous; treat anything else as idle.
      d = { activity: 'idle', reason: 'Fallback brain returned asynchronously', source: 'local' };
    }
    if (note) d = { ...d, reason: `${d.reason} (${note})` };
    if (!this.applyDecision(c, d)) {
      this.applyDecision(c, { activity: 'idle', durationMin: 3, reason: 'Nothing else possible right now', source: 'local' });
    }
  }

  private processInbox(): void {
    if (!this.inbox.length) return;
    const items = this.inbox;
    this.inbox = [];
    for (const it of items) {
      if (it.kind === 'decision') {
        const c = this.character(it.id);
        const rt = this.runtime.get(it.id);
        if (!c || !rt || rt.decisionToken !== it.token || !rt.pendingDecision) continue; // stale
        rt.pendingDecision = 0;
        if (c.autonomy === 'frozen' || c.autonomy === 'controlled' || c.status !== 'active') continue;
        if (it.error || !it.decision) {
          this.world.aiUsage.fallbacks++;
          this.decideLocally(c, 'idle', `AI unavailable: ${it.error ?? 'no decision'}`);
          continue;
        }
        if (it.decision.source !== 'ai') this.world.aiUsage.fallbacks += 0; // brain already fell back internally
        if (!this.applyDecision(c, it.decision)) this.decideLocally(c, 'rejected', c.decisions[0]?.rejectionReason);
      } else if (it.kind === 'address') {
        const ad = this.addresses.get(it.id);
        if (!ad || ad.token !== it.token || !ad.pending) continue;
        ad.pending = false;
        if (it.error || !it.address?.lines.length) {
          this.world.aiUsage.fallbacks++;
          ad.result = this.localAddress(ad);
        } else ad.result = it.address;
        ad.nextLineStep = this.step;
      } else {
        const conv = this.conversations.get(it.id);
        if (!conv || conv.token !== it.token || !conv.pending) continue;
        conv.pending = false;
        if (it.error || !it.conversation) {
          this.world.aiUsage.fallbacks++;
          conv.result = this.localConversation(conv);
        } else conv.result = it.conversation;
        conv.nextLineStep = this.step;
      }
    }
  }

  /** Validation layer (spec §9): returns null when valid, otherwise a human-readable reason. */
  validateDecision(c: Character, d: Decision): string | null {
    if (!d || typeof d !== 'object') return 'Decision is not an object';
    if (!CHOOSABLE_ACTIVITIES.includes(d.activity) && d.activity !== 'goto') return `Unknown activity "${String(d.activity)}"`;
    if (c.autonomy === 'frozen') return 'Character is frozen';
    if (d.roomId !== undefined) {
      const room = this.room(d.roomId);
      if (!room) return `Unknown room "${d.roomId}"`;
      const here = areaAt(this.grid.floor, this.runtime.get(c.id)!.tile.x, this.runtime.get(c.id)!.tile.y);
      if (room.accessLevel > c.clearance && here !== room.id) return `${room.name} requires clearance ${room.accessLevel}; ${displayName(c)} has ${c.clearance}`;
      const spec = ACTIVITIES[d.activity];
      // Company can be found wherever there are people (a room built on the map for an experiment
      // has no purposes, yet its participants must be able to seek each other out).
      const company = d.activity === 'socialize' && this.world.characters.some((o) => o.id !== c.id && o.status === 'active' && this.areaOf(o) === room.id);
      // A particular place (an experiment post: a seat, the podium) says what is done there itself.
      const placed = !!d.spot || !!d.tile;
      if (spec.purposes.length && !spec.purposes.some((p) => room.purposes.includes(p)) && d.activity !== 'investigate' && d.activity !== 'goto' && d.activity !== 'idle' && !company && !placed)
        return `${spec.label} isn't possible in ${room.name}`;
    }
    if (d.targetCharacterId !== undefined) {
      const t = this.character(d.targetCharacterId);
      if (!t) return 'Target character does not exist';
      if (t.id === c.id) return 'Target is the same character';
      if (t.status !== 'active') return `${displayName(t)} is not in the facility`;
    }
    if (d.durationMin !== undefined && (!Number.isFinite(d.durationMin) || d.durationMin <= 0)) return 'Invalid duration';
    if (d.spot) {
      const o = this.world.facility.objects.find((x) => x.id === d.spot!.objectId);
      if (!o?.spots[d.spot.index]) return 'That place is no longer there';
    }
    return null;
  }

  /** Validate, plan and start a decision. Returns false when it was rejected. */
  applyDecision(c: Character, d: Decision, priorityOverride?: number): boolean {
    const rt = this.runtime.get(c.id);
    if (!rt) return false;
    const record: DecisionRecord = {
      id: newId(),
      at: this.now,
      source: d.source,
      model: d.model,
      intent: describeIntent(this, d),
      reason: (d.reason || '').slice(0, 300),
      thought: d.thought?.slice(0, 300),
      accepted: false,
    };
    const invalid = this.validateDecision(c, d);
    if (invalid) {
      record.rejectionReason = invalid;
      this.pushDecision(c, record);
      if (d.source === 'ai') this.recordIncident('decision', `${displayName(c)}'s model proposed an invalid action and was overruled: ${invalid}.`, { participants: [c.id], source: 'system', severity: 1 });
      return false;
    }
    const source: CharacterActivity['source'] =
      d.source === 'ai' ? 'ai' : d.source === 'director' ? 'director' : d.source === 'experiment' ? 'experiment' : 'routine';
    const planned = this.planActivity(c, rt, d.activity, {
      roomId: d.roomId,
      targetCharacterId: d.targetCharacterId,
      durationMin: d.durationMin,
      source,
      priority: priorityOverride,
      spot: d.spot,
      tile: d.tile,
      facing: d.facing,
    });
    if (typeof planned === 'string') {
      record.rejectionReason = planned;
      this.pushDecision(c, record);
      return false;
    }
    record.accepted = true;
    this.pushDecision(c, record);
    if (d.thought) this.setThought(rt, d.thought);
    if (d.mood) {
      c.emotion.mood = d.mood;
      rt.moodUntil = this.step + 600;
    }
    if (d.say) this.say(c, d.say, d.source === 'ai' ? d.model ?? 'ai' : d.source);
    if (d.remember?.content) {
      this.addMemory({
        characterId: c.id,
        category: 'discovery',
        epistemic: 'believes',
        content: d.remember.content.slice(0, 400),
        importance: clamp(Math.round(d.remember.importance ?? 5), 0, 10),
        private: !!d.remember.private,
        aboutCharacterIds: d.targetCharacterId ? [d.targetCharacterId] : [],
        roomId: d.roomId,
        tags: [],
        source: d.source,
      });
    }
    return true;
  }

  private pushDecision(c: Character, r: DecisionRecord): void {
    c.decisions.unshift(r);
    if (c.decisions.length > MAX_DECISIONS_KEPT) c.decisions.length = MAX_DECISIONS_KEPT;
    this.touch();
  }

  // ---------------------------------------------------------------- activities

  /**
   * Turn an intent into an activity with a destination and a path.
   * Returns a reason string when it cannot be carried out.
   */
  planActivity(
    c: Character,
    rt: Runtime,
    kind: ActivityKind,
    o: { roomId?: string; targetCharacterId?: string; durationMin?: number; source: CharacterActivity['source']; priority?: number; tile?: Vec2; spot?: { objectId: string; index: number }; facing?: Facing },
  ): CharacterActivity | string {
    if (c.leashAnchor && !o.tile && !o.spot && !o.targetCharacterId && !['idle','converse','socialize'].includes(kind)) kind = 'wander';
    const spec = ACTIVITIES[kind];
    const here = areaAt(this.grid.floor, rt.tile.x, rt.tile.y);
    let goal: Vec2 | null = null;
    let roomId = o.roomId;
    let spotKey: string | null = null;
    let objectId: string | undefined;
    let spotIndex: number | undefined;
    let facing: Facing | undefined;

    if (o.spot) {
      // A particular piece's spot (a seat, behind the podium): kept for this character.
      const obj = this.world.facility.objects.find((x) => x.id === o.spot!.objectId);
      const s = obj?.spots[o.spot.index];
      if (!obj || !s) return 'That place is no longer there';
      const key = `${obj.id}:${o.spot.index}`;
      const holder = this.spots.get(key);
      if (holder && holder !== c.id) return `${displayName(this.character(holder) ?? c)} is in that place`;
      if (!this.grid.passable(s.tile.x, s.tile.y, c.clearance)) return 'That place cannot be reached';
      goal = { ...s.tile };
      roomId = obj.roomId;
      spotKey = key;
      objectId = obj.id;
      spotIndex = o.spot.index;
      facing = s.facing;
    } else if (o.tile) {
      if (!this.grid.passable(o.tile.x, o.tile.y, c.clearance)) return 'That tile cannot be reached';
      goal = { ...o.tile };
      roomId = areaAt(this.grid.floor, goal.x, goal.y) || undefined;
      if (o.facing) facing = o.facing;
    } else if (kind === 'idle') {
      goal = { ...rt.tile };
      roomId = this.room(here) ? here : undefined;
    } else if (kind === 'socialize' && o.targetCharacterId) {
      const trt = this.runtime.get(o.targetCharacterId);
      if (!trt) return 'Target is not on this floor';
      goal = this.freeNeighbour(trt.tile, c, rt);
      if (!goal) return `Cannot get next to ${displayName(this.character(o.targetCharacterId)!)}`;
      roomId = areaAt(this.grid.floor, trt.tile.x, trt.tile.y) || undefined;
    } else if (kind === 'wander' || (kind === 'patrol' && !roomId)) {
      goal = this.randomWanderTile(c, rt, kind === 'patrol');
      if (!goal) return 'Nowhere to walk';
      roomId = areaAt(this.grid.floor, goal.x, goal.y) || undefined;
    } else {
      const candidates = roomId ? [this.room(roomId)!] : this.candidateRooms(c, kind);
      if (!candidates.length) return `No room available for ${spec.label.toLowerCase()}`;
      let best: { goal: Vec2; room: Room; len: number; spot?: { key: string; objectId: string; index: number; facing: Facing } } | null = null;
      for (const room of candidates) {
        const spot = this.findSpot(room, kind, rt);
        const tile = spot ? spot.tile : this.freeTileInRoom(room, rt);
        if (!tile) continue;
        const path = tile.x === rt.tile.x && tile.y === rt.tile.y ? [] : this.grid.findPath(rt.tile, tile, { clearance: c.clearance, leash: c.leashAnchor });
        if (!path) continue;
        const preferred = (kind === 'sleep' && room.id === c.residenceRoomId) || ((kind === 'work' || kind === 'experiment') && room.id === c.workRoomId);
        const len = path.length - (preferred ? 1000 : 0) + this.rng.next() * 6 + this.openAirBias(c, room, kind);
        if (!best || len < best.len) best = { goal: tile, room, len, spot: spot ? { key: spot.key, objectId: spot.objectId, index: spot.index, facing: spot.facing } : undefined };
        if (roomId) break;
      }
      if (!best) {
        const where = roomId ? this.room(roomId)?.name ?? roomId : 'any suitable room';
        return `No authorised route from ${areaName(this.world.facility, here)} to ${where}`;
      }
      goal = best.goal;
      roomId = best.room.id;
      if (best.spot) {
        spotKey = best.spot.key;
        objectId = best.spot.objectId;
        spotIndex = best.spot.index;
        facing = best.spot.facing;
      }
    }

    const path = goal.x === rt.tile.x && goal.y === rt.tile.y ? [] : this.grid.findPath(rt.tile, goal, { clearance: c.clearance, leash: c.leashAnchor });
    if (!path) return `No authorised route to ${areaName(this.world.facility, roomId)}`;

    // Commit: end the previous activity, reserve the spot, set the path.
    this.endActivity(c, rt);
    if (spotKey) {
      this.spots.set(spotKey, c.id);
      rt.spotKey = spotKey;
    }
    const duration = clamp(Math.round(o.durationMin ?? this.rng.int(spec.duration[0], spec.duration[1])), 1, 720);
    const activity: CharacterActivity = {
      kind,
      label: activityLabel(this, kind, roomId, o.targetCharacterId),
      roomId,
      objectId,
      spotIndex,
      targetTile: { ...goal },
      targetCharacterId: o.targetCharacterId,
      priority: o.priority ?? (o.source === 'director' ? 9 : o.source === 'experiment' ? 8 : spec.priority),
      source: o.source,
      phase: 'travel',
      startedAt: this.now,
      durationMin: duration,
    };
    c.activity = activity;
    rt.path = path;
    rt.goal = goal;
    rt.waitSteps = 0;
    if (facing) activity.facing = facing;
    if (path.length === 0) this.arrive(c, rt);
    this.touch();
    return activity;
  }

  /**
   * Open-air areas: in daylight, leisure often draws people outside even if it is a longer walk;
   * after dark almost nobody chooses to sit in the yard. Path-length units (tiles).
   */
  private openAirBias(c: Character, room: Room, kind: ActivityKind): number {
    if (!room.outdoor) return 0;
    const minutes = this.world.clock.simMinutes;
    const hour = (((minutes % 1440) + 1440) % 1440) / 60;
    if (hour < 7 || hour >= 20) return 200;
    if (kind !== 'socialize' && kind !== 'read' && kind !== 'rest') return 0;
    // A per-person, per-hour mood for fresh air (deterministic; does not consume the engine's RNG).
    let h = Math.floor(minutes / 60) * 2654435761;
    for (let i = 0; i < c.id.length; i++) h = Math.imul(h ^ c.id.charCodeAt(i), 16777619);
    return ((h >>> 0) % 100) / 100 < 0.55 ? -45 : 10;
  }

  private candidateRooms(c: Character, kind: ActivityKind): Room[] {
    const spec = ACTIVITIES[kind];
    let rooms = this.world.facility.rooms.filter((r) => spec.purposes.length === 0 || spec.purposes.some((p) => r.purposes.includes(p)));
    rooms = rooms.filter((r) => r.accessLevel <= c.clearance || r.id === areaAt(this.grid.floor, c.position.x, c.position.y));
    // Subjects do not wander into staff work areas to "work"; they go to their assigned lab.
    // (Without a workplace on this map, such as a map of the Director's own, they pitch in wherever
    // there is work to do.)
    if (kind === 'work' && c.kind === 'subject' && c.workRoomId && this.room(c.workRoomId)) rooms = rooms.filter((r) => r.id === c.workRoomId || r.purposes.includes('read'));
    if (kind === 'sleep') rooms.sort((a) => (a.id === c.residenceRoomId ? -1 : 1));
    return rooms;
  }

  private findSpot(room: Room, kind: ActivityKind, rt: Runtime): { key: string; tile: Vec2; objectId: string; index: number; facing: Facing } | null {
    const options: { key: string; tile: Vec2; objectId: string; index: number; facing: Facing; d: number }[] = [];
    // The Head Doctor's own chair at the streaming desk is his alone, and he prefers it.
    const isDirector = room.id === 'command' && this.world.characters.find((c) => c.id === rt.id)?.kind === 'director';
    for (const o of this.world.facility.objects) {
      if (o.roomId !== room.id) continue;
      o.spots.forEach((s, i) => {
        if (!s.activities.includes(kind)) return;
        const own = o.type === 'stream-desk' && i === 0;
        if (own && !isDirector) return;
        const key = `${o.id}:${i}`;
        const holder = this.spots.get(key);
        if (holder && holder !== rt.id) return;
        const occ = this.occupancy.get(this.grid.idx(s.tile.x, s.tile.y));
        if (occ && occ !== rt.id) return;
        options.push({ key, tile: s.tile, objectId: o.id, index: i, facing: s.facing, d: manhattan(s.tile, rt.tile) + this.rng.next() * 8 - (own ? 100 : 0) });
      });
    }
    options.sort((a, b) => a.d - b.d);
    return options[0] ?? null;
  }

  freeTileInRoom(room: Room, rt?: Runtime): Vec2 | null {
    const b = room.bounds;
    for (let attempt = 0; attempt < 60; attempt++) {
      const x = b.x + this.rng.int(0, b.w - 1);
      const y = b.y + this.rng.int(0, b.h - 1);
      if (this.isFreeStandTile(x, y, rt?.id)) return { x, y };
    }
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (this.isFreeStandTile(x, y, rt?.id)) return { x, y };
    return null;
  }

  /** A tile someone may stand on and stop: walkable, plain floor, not a door, not occupied or reserved, not a reserved spot. */
  isFreeStandTile(x: number, y: number, selfId?: string): boolean {
    if (!this.grid.isWalkable(x, y) || this.grid.doorOf(x, y)) return false;
    if (this.grid.cost[this.grid.idx(x, y)] > 1) return false;
    const i = this.grid.idx(x, y);
    const occ = this.occupancy.get(i);
    if (occ && occ !== selfId) return false;
    const res = this.reserved.get(i);
    if (res && res !== selfId) return false;
    for (const [key, holder] of this.spots) {
      if (holder === selfId) continue;
      const [objId, idx] = key.split(':');
      const obj = this.world.facility.objects.find((o) => o.id === objId);
      const s = obj?.spots[Number(idx)];
      if (s && s.tile.x === x && s.tile.y === y) return false;
    }
    // Keep goals for other walkers free.
    for (const r of this.runtime.values()) if (r.id !== selfId && r.goal && r.goal.x === x && r.goal.y === y) return false;
    return true;
  }

  findFreeTileNear(p: Vec2, radius: number, selfId?: string): Vec2 | null {
    for (let r = 0; r <= radius; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = Math.round(p.x) + dx;
          const y = Math.round(p.y) + dy;
          if (this.isFreeStandTile(x, y, selfId)) return { x, y };
        }
    return null;
  }

  private freeNeighbour(target: Vec2, c: Character, rt: Runtime): Vec2 | null {
    const opts = DIRS.map((d) => ({ x: target.x + d.x, y: target.y + d.y }))
      .filter((p) => (p.x === rt.tile.x && p.y === rt.tile.y) || (this.isFreeStandTile(p.x, p.y, c.id) && this.grid.passable(p.x, p.y, c.clearance)))
      .sort((a, b) => manhattan(a, rt.tile) - manhattan(b, rt.tile));
    return opts[0] ?? null;
  }

  private randomWanderTile(c: Character, rt: Runtime, patrol: boolean): Vec2 | null {
    if (c.leashAnchor) {
      for (let attempt = 0; attempt < 32; attempt++) {
        const x = c.leashAnchor.x + this.rng.int(-2, 2);
        const y = c.leashAnchor.y + this.rng.int(-2, 2);
        if ((x !== rt.tile.x || y !== rt.tile.y) && this.isFreeStandTile(x,y,c.id) &&
            this.grid.findPath(rt.tile,{x,y},{clearance:c.clearance, leash:c.leashAnchor})) return {x,y};
      }
      return null;
    }
    const halls = this.world.facility.hallways;
    for (let attempt = 0; attempt < 30; attempt++) {
      let tile: Vec2 | null = null;
      // Maps built from scratch may have no corridors: wander the rooms and open ground instead.
      if (halls.length && (patrol || this.rng.chance(0.7))) {
        const h = this.rng.pick(halls);
        const r = this.rng.pick(h.rects);
        tile = { x: r.x + this.rng.int(0, r.w - 1), y: r.y + this.rng.int(0, r.h - 1) };
      } else {
        const rooms = this.world.facility.rooms.filter((r) => r.accessLevel <= c.clearance);
        const room = this.rng.pick(rooms);
        tile = this.freeTileInRoom(room, rt);
      }
      if (!tile || !this.isFreeStandTile(tile.x, tile.y, c.id)) continue;
      if (manhattan(tile, rt.tile) < 5) continue;
      if (this.grid.findPath(rt.tile, tile, { clearance: c.clearance, maxExpand: 4000 })) return tile;
    }
    return null;
  }

  private retargetSocial(c: Character, rt: Runtime, a: CharacterActivity): void {
    const trt = a.targetCharacterId ? this.runtime.get(a.targetCharacterId) : undefined;
    if (!trt) return this.completeActivity(c, rt);
    const goal = this.freeNeighbour(trt.tile, c, rt);
    if (!goal) return;
    if (goal.x === rt.tile.x && goal.y === rt.tile.y) {
      if (a.phase !== 'perform') this.arrive(c, rt);
      return;
    }
    const path = this.grid.findPath(rt.tile, goal, { clearance: c.clearance, leash: c.leashAnchor });
    if (!path) return this.completeActivity(c, rt);
    a.phase = 'travel';
    a.targetTile = goal;
    rt.goal = goal;
    rt.path = path;
  }

  private arrive(c: Character, rt: Runtime): void {
    const a = c.activity;
    if (!a) return;
    a.phase = 'perform';
    a.performStartedAt = this.now;
    const f = a.facing;
    if (f) c.facing = f;
    if (a.kind === 'socialize' && a.targetCharacterId) {
      const t = this.runtime.get(a.targetCharacterId);
      if (t) c.facing = facingToward(rt.tile, t.tile);
      this.tryStartConversation(c, a.targetCharacterId);
    }
    if (a.kind === 'goto' && c.objective?.status === 'active' && c.objective.activity === undefined) {
      // A pure "go here" objective is complete on arrival.
    }
    const area = areaAt(this.grid.floor, rt.tile.x, rt.tile.y);
    const room = this.room(area);
    if (room && a.kind !== 'idle' && a.kind !== 'converse' && a.kind !== 'socialize') {
      this.recordIncident('movement', `${displayName(c)} arrived in ${room.name} (${ACTIVITIES[a.kind].label.toLowerCase()}).`, {
        participants: [c.id],
        roomId: room.id,
        source: a.source === 'ai' ? 'ai' : a.source === 'director' ? 'director' : 'local',
        severity: room.accessLevel >= 2 || room.id === 'isolation' ? 1 : 0,
      });
    }
    this.touch();
  }

  completeActivity(c: Character, rt: Runtime): void {
    const a = c.activity;
    if (a && c.objective?.status === 'active') {
      const o = c.objective;
      const matchesRoom = !o.targetRoomId || a.roomId === o.targetRoomId;
      const matchesActivity = !o.activity || o.activity === a.kind;
      const matchesTarget = !o.targetCharacterId || a.targetCharacterId === o.targetCharacterId || a.kind === 'converse';
      if (matchesRoom && matchesActivity && matchesTarget && (a.source === 'director' || a.source === 'experiment' || a.source === 'ai')) {
        o.status = 'completed';
        // An experiment's own housekeeping (gather in the room, pair up to talk) is neither news nor
        // something to remember: logged, it filled the log and the participants' memories (which
        // their AI reads) with "completed the objective: …: idle in Lab A".
        const quiet = o.issuedBy === 'experiment';
        if (!quiet) this.recordIncident('decision', `${displayName(c)} completed the objective: ${o.description}`, { participants: [c.id], roomId: a.roomId, source: 'director', severity: 1 });
        if (!quiet) this.addMemory({
          characterId: c.id,
          category: 'recent',
          epistemic: 'experienced',
          content: `Carried out the order: ${o.description}`,
          importance: 4,
          private: false,
          aboutCharacterIds: [],
          roomId: a.roomId,
          tags: ['objective'],
          source: 'system',
        });
        c.objective = null;
        if (c.autonomy === 'directed') c.autonomy = 'autonomous';
      }
    }
    this.endActivity(c, rt);
    this.touch();
  }

  endActivity(c: Character, rt: Runtime): void {
    this.releaseSpot(rt);
    c.activity = null;
    rt.goal = null;
    rt.path = [];
  }

  private releaseSpot(rt: Runtime): void {
    if (rt.spotKey && this.spots.get(rt.spotKey) === rt.id) this.spots.delete(rt.spotKey);
    rt.spotKey = null;
  }

  // ---------------------------------------------------------------- movement & collisions

  position(rt: Runtime): Vec2 {
    if (!rt.next) return { x: rt.tile.x, y: rt.tile.y };
    return { x: rt.tile.x + (rt.next.x - rt.tile.x) * rt.progress, y: rt.tile.y + (rt.next.y - rt.tile.y) * rt.progress };
  }

  private holdFrozen(rt: Runtime): void {
    // Frozen characters stop where they stand (snap to their tile).
    if (rt.next) this.clearMovement(rt);
    rt.prev = { ...rt.tile };
  }

  clearMovement(rt: Runtime): void {
    if (rt.next) {
      const ni = this.grid.idx(rt.next.x, rt.next.y);
      if (this.reserved.get(ni) === rt.id) this.reserved.delete(ni);
    }
    rt.next = null;
    rt.progress = 0;
  }

  private move(c: Character, rt: Runtime): void {
    if (!rt.next) {
      if (!rt.path.length) {
        // Never stop on a door tile.
        if (this.grid.doorOf(rt.tile.x, rt.tile.y) && !c.activity) {
          const off = this.findFreeTileNear(rt.tile, 3, c.id);
          if (off) rt.path = this.grid.findPath(rt.tile, off, { clearance: 3 }) ?? [];
        }
        return;
      }
      const cand = rt.path[0];
      if (c.leashAnchor && Math.max(Math.abs(cand.x-c.leashAnchor.x),Math.abs(cand.y-c.leashAnchor.y)) > 2) {
        this.clearMovement(rt);
        return;
      }
      if (!this.grid.passable(cand.x, cand.y, c.clearance)) {
        return this.repath(c, rt, false);
      }
      const ci = this.grid.idx(cand.x, cand.y);
      const occ = this.occupancy.get(ci);
      const res = this.reserved.get(ci);
      let blocked = (occ && occ !== c.id) || (res && res !== c.id);
      if (blocked && occ && !res) {
        // Head-on pass: the other walker wants my tile at the same time.
        const other = this.runtime.get(occ);
        const otherWants = other && (other.next ?? other.path[0]);
        if (other && otherWants && otherWants.x === rt.tile.x && otherWants.y === rt.tile.y) blocked = false;
      }
      if (blocked) {
        rt.waitSteps++;
        if (rt.waitSteps === 8 || rt.waitSteps === 24) this.repath(c, rt, true);
        else if (rt.waitSteps > 50) {
          // Give up and choose something else.
          rt.waitSteps = 0;
          if (c.activity && c.activity.kind !== 'converse') {
            const reason = `Path blocked by ${displayName(this.character(occ ?? res!) ?? c)}`;
            this.endActivity(c, rt);
            if (c.autonomy !== 'controlled') this.requestDecision(c, rt, 'interrupted', reason);
          }
        }
        return;
      }
      rt.waitSteps = 0;
      rt.next = { ...cand };
      rt.path.shift();
      this.reserved.set(ci, c.id);
      c.facing = facingToward(rt.tile, rt.next);
    }
    rt.progress += WALK_SPEED;
    if (rt.progress >= 1) this.completeStep(c, rt);
  }

  /** Finish a step onto rt.next. If this is one half of a head-on pass, finish the other half too. */
  private completeStep(c: Character, rt: Runtime): void {
    const nx = rt.next!;
    const ni = this.grid.idx(nx.x, nx.y);
    const occId = this.occupancy.get(ni);
    if (occId && occId !== c.id) {
      const other = this.runtime.get(occId);
      const oc = this.character(occId);
      if (other && oc && other.next && other.next.x === rt.tile.x && other.next.y === rt.tile.y) {
        // Swap both walkers in one go so they never share a tile.
        const myOld = this.grid.idx(rt.tile.x, rt.tile.y);
        this.occupancy.delete(myOld);
        this.occupancy.delete(ni);
        this.finishOnto(c, rt);
        this.finishOnto(oc, other);
        return;
      }
    }
    const oldI = this.grid.idx(rt.tile.x, rt.tile.y);
    if (this.occupancy.get(oldI) === c.id) this.occupancy.delete(oldI);
    this.finishOnto(c, rt);
  }

  private finishOnto(c: Character, rt: Runtime): void {
    const nx = rt.next!;
    const ni = this.grid.idx(nx.x, nx.y);
    if (this.reserved.get(ni) === c.id) this.reserved.delete(ni);
    this.occupancy.set(ni, c.id);
    rt.tile = { ...nx };
    rt.next = null;
    rt.progress = 0;
    c.position = { ...rt.tile };
    const area = areaAt(this.grid.floor, nx.x, nx.y);
    if (area !== rt.lastArea) rt.lastArea = area;
    if (!rt.path.length && rt.goal && rt.goal.x === nx.x && rt.goal.y === nx.y) this.arrive(c, rt);
    else if (!rt.path.length && c.activity?.phase === 'travel') this.arrive(c, rt);
  }

  private repath(c: Character, rt: Runtime, avoidPeople: boolean): void {
    if (!rt.goal) {
      rt.path = [];
      return;
    }
    const blocked = new Set<number>();
    if (avoidPeople) for (const [i, id] of this.occupancy) if (id !== c.id) blocked.add(i);
    const path = this.grid.findPath(rt.tile, rt.goal, { clearance: c.clearance, blocked, leash: c.leashAnchor });
    if (path) rt.path = path;
    else if (!avoidPeople) {
      rt.path = [];
      if (c.activity) {
        const reason = 'Route closed (door locked or access changed)';
        this.endActivity(c, rt);
        if (c.autonomy !== 'controlled' && c.autonomy !== 'frozen') this.requestDecision(c, rt, 'interrupted', reason);
      }
    }
  }

  private updateDoors(): void {
    for (const d of this.world.facility.doors) {
      let near = false;
      if (!d.locked) {
        for (const rt of this.runtime.values()) {
          for (const t of d.tiles) {
            const p = rt.next ?? rt.tile;
            if (Math.abs(p.x - t.x) + Math.abs(p.y - t.y) <= 1 || Math.abs(rt.tile.x - t.x) + Math.abs(rt.tile.y - t.y) <= 1) {
              near = true;
              break;
            }
          }
          if (near) break;
        }
      }
      const cur = this.doorOpen.get(d.id) ?? 0;
      const target = near ? 1 : 0;
      this.doorOpen.set(d.id, cur < target ? Math.min(1, cur + 0.34) : Math.max(0, cur - 0.12));
    }
  }

  // ---------------------------------------------------------------- conversations

  speechOf(id: string): { text: string; source: string } | undefined {
    const rt = this.runtime.get(id);
    return rt?.speech ? { text: rt.speech.text, source: rt.speech.source } : undefined;
  }

  say(c: Character, text: string, source: string, steps?: number): void {
    const rt = this.runtime.get(c.id);
    if (!rt) return;
    const clean = text.replace(/\s+/g, ' ').trim().slice(0, 220);
    if (!clean) return;
    rt.speech = { text: clean, source, untilStep: this.step + (steps ?? Math.min(70, 22 + Math.round(clean.length / 3))) };
    this.emit({ type: 'speech', characterId: c.id, text: clean, source });
  }

  isAvailableForConversation(c: Character): boolean {
    if (c.status !== 'active' || c.autonomy === 'frozen') return false;
    const rt = this.runtime.get(c.id);
    if (!rt || rt.conversationId || rt.addressId) return false;
    // Holding a post in an experiment (in a seat, at the podium): not to be drawn into chat.
    if (c.objective?.status === 'active' && c.objective.issuedBy === 'experiment' && (c.objective.targetSpot || c.objective.targetTile)) return false;
    const a = c.activity;
    if (!a) return true;
    if (a.kind === 'sleep') return false;
    return ACTIVITIES[a.kind].interruptible || a.kind === 'socialize';
  }

  /** Start a conversation if the target accepts. Returns true when it started. */
  tryStartConversation(a: Character, targetId: string, force = false): boolean {
    const b = this.character(targetId);
    const art = this.runtime.get(a.id);
    const brt = this.runtime.get(targetId);
    if (!b || !art || !brt || art.conversationId || art.addressId) return false;
    if (!nearby(art.tile, brt.tile) || art.next || brt.next) return false;
    if (!this.isAvailableForConversation(b) && !force) return false;
    if (b.autonomy === 'controlled' && !force && b.kind !== 'director') return false;
    if (!force) {
      const rel = this.relationship(b.id, a.id);
      const willing =
        0.25 +
        (b.personality.sociability / 100) * 0.45 +
        ((rel?.friendship ?? 30) / 100) * 0.35 -
        ((rel?.conflict ?? 0) / 100) * 0.3 +
        (b.needs.social < 40 ? 0.2 : 0) +
        (a.kind === 'director' ? 0.5 : 0);
      if (!this.rng.chance(clamp(willing, 0.1, 0.97))) {
        this.recordIncident('encounter', `${displayName(a)} tried to start a conversation with ${displayName(b)}, who was not interested.`, {
          participants: [a.id, b.id],
          roomId: this.room(areaAt(this.grid.floor, art.tile.x, art.tile.y))?.id,
          source: 'local',
          severity: 0,
        });
        this.nudgeRelationship(a.id, b.id, { friendship: -2, familiarity: 1 });
        this.completeActivity(a, art);
        art.nextSocialAt = this.step + 900;
        return false;
      }
    }
    const conv: Conversation = {
      id: newId(),
      aId: a.id,
      bId: b.id,
      roomId: this.room(areaAt(this.grid.floor, art.tile.x, art.tile.y))?.id,
      startStep: this.step,
      pending: true,
      token: 1,
      result: null,
      lineIdx: 0,
      nextLineStep: this.step,
      dialogue: [],
    };
    this.conversations.set(conv.id, conv);
    for (const [c, rt, other] of [
      [a, art, brt],
      [b, brt, art],
    ] as const) {
      if (c.activity?.kind !== 'socialize' || c.id === b.id) this.releaseSpot(rt);
      this.clearMovement(rt);
      rt.path = [];
      rt.goal = null;
      rt.conversationId = conv.id;
      c.facing = facingToward(rt.tile, other.tile);
      c.activity = {
        kind: 'converse',
        label: `Talking with ${displayName(c.id === a.id ? b : a)}`,
        roomId: conv.roomId,
        targetCharacterId: c.id === a.id ? b.id : a.id,
        priority: ACTIVITIES.converse.priority,
        source: 'social',
        phase: 'perform',
        startedAt: this.now,
        performStartedAt: this.now,
        durationMin: 10,
      };
    }
    const ctx = this.buildConversationContext(a, b);
    const useAI = !!this.opts.brain && this.world.settings.aiEnabled && !this.fastForward && a.ai.providerId !== 'local';
    let out: ConversationResult | Promise<ConversationResult>;
    try {
      out = useAI ? this.opts.brain!.converse(ctx) : this.opts.fallback.converse(ctx);
    } catch {
      out = this.opts.fallback.converse(ctx);
    }
    if (isPromise(out)) {
      const token = conv.token;
      out.then(
        (r) => this.inbox.push({ kind: 'conversation', id: conv.id, token, conversation: r }),
        (err: Error) => this.inbox.push({ kind: 'conversation', id: conv.id, token, error: err?.message ?? 'failed' }),
      );
    } else {
      conv.pending = false;
      conv.result = out;
    }
    this.touch();
    return true;
  }

  private localConversation(conv: Conversation): ConversationResult {
    const a = this.character(conv.aId)!;
    const b = this.character(conv.bId)!;
    const r = this.opts.fallback.converse(this.buildConversationContext(a, b));
    if (isPromise(r)) return { lines: [], summary: 'They exchanged a few words.', aToB: {}, bToA: {}, shared: [], source: 'local' };
    return r;
  }

  private updateConversations(): void {
    for (const conv of [...this.conversations.values()]) {
      const a = this.character(conv.aId);
      const b = this.character(conv.bId);
      if (!a || !b || a.status !== 'active' || b.status !== 'active') {
        this.endConversation(conv.id, true);
        continue;
      }
      if (a.autonomy === 'frozen' || b.autonomy === 'frozen') continue; // paused mid-conversation
      if (conv.pending) {
        if (this.step - conv.startStep > CONVERSE_WAIT_STEPS) {
          conv.pending = false;
          conv.token++;
          this.world.aiUsage.fallbacks++;
          conv.result = this.localConversation(conv);
          conv.nextLineStep = this.step;
        } else {
          // Small talk placeholder while the model thinks: show the "thinking" state only.
          continue;
        }
      }
      const res = conv.result!;
      if (this.step < conv.nextLineStep) continue;
      if (conv.lineIdx < res.lines.length) {
        const line = res.lines[conv.lineIdx++];
        const speaker = line.speakerId === b.id ? b : a;
        const label = res.source === 'ai' ? res.model ?? 'ai' : res.source;
        const steps = Math.min(75, 26 + Math.round(line.text.length / 2.6));
        this.say(speaker, line.text, label, steps);
        conv.dialogue.push({ speakerId: speaker.id, text: line.text, at: this.now, source: res.source, model: res.model });
        conv.nextLineStep = this.step + steps + 4;
      } else {
        this.endConversation(conv.id, false);
      }
    }
  }

  endConversation(id: string, aborted: boolean): void {
    const conv = this.conversations.get(id);
    if (!conv) return;
    this.conversations.delete(id);
    const a = this.character(conv.aId);
    const b = this.character(conv.bId);
    for (const c of [a, b]) {
      if (!c) continue;
      const rt = this.runtime.get(c.id);
      if (rt) rt.conversationId = null;
      if (c.activity?.kind === 'converse') {
        c.activity = null;
        if (rt) {
          rt.nextSocialAt = this.step + this.rng.int(400, 1400);
          rt.goal = null;
          rt.path = [];
        }
      }
    }
    if (aborted || !a || !b || !conv.result) {
      this.touch();
      return;
    }
    const res = conv.result;
    this.applyRelationshipDelta(a.id, b.id, res.aToB);
    this.applyRelationshipDelta(b.id, a.id, res.bToA);
    if (res.moodA) a.emotion.mood = res.moodA;
    if (res.moodB) b.emotion.mood = res.moodB;
    const where = conv.roomId ? this.room(conv.roomId)?.name : areaName(this.world.facility, areaAt(this.grid.floor, a.position.x, a.position.y));
    const isTerse = res.summary.trim().length === 0;
    const summary = isTerse ? `${displayName(a)} and ${displayName(b)} talked.` : res.summary;
    for (const [self, other] of [
      [a, b],
      [b, a],
    ] as const) {
      this.addMemory({
        characterId: self.id,
        category: 'conversation',
        epistemic: 'experienced',
        content: `Talked with ${displayName(other)} in ${where}: ${summary}`.slice(0, 400),
        importance: 4,
        private: false,
        aboutCharacterIds: [other.id],
        roomId: conv.roomId,
        tags: ['conversation'],
        source: res.source,
      });
    }
    for (const s of res.shared ?? []) {
      const listener = this.character(s.toId);
      const speaker = this.character(s.fromId);
      if (!listener || !speaker || (s.toId !== a.id && s.toId !== b.id)) continue;
      this.addMemory({
        characterId: listener.id,
        category: 'conversation',
        epistemic: 'told',
        content: `${displayName(speaker)} said: ${s.content}`.slice(0, 400),
        importance: clamp(Math.round(s.importance ?? 5), 0, 10),
        private: false,
        sourceCharacterId: speaker.id,
        aboutCharacterIds: [speaker.id],
        roomId: conv.roomId,
        tags: ['told'],
        source: res.source,
      });
    }
    const incident = this.recordIncident('conversation', summary, {
      participants: [a.id, b.id],
      roomId: conv.roomId,
      dialogue: conv.dialogue,
      source: res.source,
      severity: 1,
    });
    void incident;
    const big = (d: Partial<RelationshipValues>) => Object.values(d).some((v) => Math.abs(v ?? 0) >= 8);
    if (big(res.aToB) || big(res.bToA)) {
      this.recordIncident('relationship', `The relationship between ${displayName(a)} and ${displayName(b)} shifted noticeably after their conversation.`, {
        participants: [a.id, b.id],
        roomId: conv.roomId,
        source: res.source,
        severity: 2,
      });
    }
    this.touch();
  }

  // ---------------------------------------------------------------- relationships & encounters

  private setThought(rt: Runtime, text: string): void {
    const t = text.trim().slice(0, 160);
    if (!t) return;
    rt.thought = { text: t, untilStep: this.step + Math.min(90, 40 + Math.round(t.length / 2)) };
  }

  /**
   * Now and then everyone has a passing thought; people in a running experiment think far more
   * often, so watching one shows what is going on in their heads. Local, instant and free.
   */
  private ambientThought(c: Character, rt: Runtime): void {
    const ex = experimentFor(this, [c.id]);
    const jitter = hashString(`${c.id}:${this.step}`) % 120;
    rt.nextThoughtStep = this.step + (ex ? 110 : 650) + jitter;
    if (rt.speech || rt.conversationId || c.activity?.kind === 'sleep') return;
    const brain = this.opts.fallback;
    if (!brain.think) return;
    const area = this.areaOf(c);
    const nearby = this.activeCharacters()
      .filter((o) => o.id !== c.id && this.areaOf(o) === area)
      .slice(0, 6)
      .map((o) => {
        const r = this.relationship(c.id, o.id);
        return { name: displayName(o), affinity: r ? Math.round(r.friendship + r.trust / 2 - r.conflict - r.rivalry / 2) || 1 : 0 };
      });
    const part = ex?.participants.find((p) => p.characterId === c.id);
    // Someone speaking to this room (or, in a speech's pauses, their experiment's speaker here).
    const addr = [...this.addresses.values()].find((a) => a.speakerId !== c.id && (a.listenerIds.includes(c.id) || (a.roomId !== undefined && a.roomId === area)));
    const speakerPart = !addr && part?.conduct === 'hold' ? ex?.participants.find((p) => p.conduct === 'address' && p.characterId !== c.id) : undefined;
    const speaker = this.character(addr?.speakerId ?? speakerPart?.characterId ?? '');
    const text = brain.think({
      id: c.id,
      name: displayName(c),
      kind: c.kind,
      mood: c.emotion.mood,
      stress: c.emotion.stress,
      needs: c.needs,
      personality: c.personality,
      activity: c.activity?.label ?? 'idle',
      room: areaName(this.world.facility, area),
      nearby,
      experiment: ex ? { name: ex.name, category: ex.category, scenario: ex.scenario, role: part?.role ?? '', minutesIn: Math.max(0, this.now - (ex.startedAt ?? this.now)) } : undefined,
      reason: c.decisions[0]?.accepted ? c.decisions[0].reason : undefined,
      event: this.world.activeEvents[0] ? this.world.activeEvents[0].kind.replace('-', ' ') : undefined,
      ...(speaker && speaker.status === 'active' && this.areaOf(speaker) === area ? { hearing: displayName(speaker) } : {}),
      simMinutes: this.now,
    });
    if (text) this.setThought(rt, text);
  }

  relationship(fromId: string, toId: string): CharacterRelationship | undefined {
    return this.world.relationships.find((r) => r.fromId === fromId && r.toId === toId);
  }

  /** The room or hallway a character is standing in. */
  areaOf(c: Character): string {
    const t = this.runtime.get(c.id)?.tile ?? c.position;
    return areaAt(this.grid.floor, t.x, t.y);
  }

  /** Scenario events started by an experiment (same as the Director's, without the action log). */
  startScenarioFromExperiment(kind: ScenarioEventKind, roomId: string | undefined, message: string | undefined, minutes: number): void {
    startScenario(this, kind, roomId, message, minutes);
  }

  /** Remove a character an experiment created (a doppelgänger) with everything attached to it. */
  removeCharacterForExperiment(id: string): void {
    const w = this.world;
    this.despawn(id);
    w.characters = w.characters.filter((x) => x.id !== id);
    w.memories = w.memories.filter((m) => m.characterId !== id);
    w.relationships = w.relationships.filter((r) => r.fromId !== id && r.toId !== id);
    for (const o of w.characters) if (o.objective?.targetCharacterId === id) o.objective = null;
  }

  ensureRelationship(fromId: string, toId: string): CharacterRelationship {
    let r = this.relationship(fromId, toId);
    if (!r) {
      r = { fromId, toId, familiarity: 0, trust: 30, friendship: 20, conflict: 0, cooperation: 30, rivalry: 0, interactions: 0 };
      this.world.relationships.push(r);
    }
    return r;
  }

  applyRelationshipDelta(fromId: string, toId: string, d: Partial<RelationshipValues>): void {
    const r = this.ensureRelationship(fromId, toId);
    for (const k of RELATIONSHIP_KEYS) {
      const v = d[k];
      if (typeof v === 'number' && Number.isFinite(v)) r[k] = clamp(Math.round(r[k] + clamp(v, -15, 15)), 0, 100);
    }
    r.familiarity = clamp(r.familiarity + 3, 0, 100);
    r.interactions += 1;
    r.lastInteraction = this.now;
    this.touch();
  }

  nudgeRelationship(fromId: string, toId: string, d: Partial<RelationshipValues>): void {
    const r = this.ensureRelationship(fromId, toId);
    for (const k of RELATIONSHIP_KEYS) {
      const v = d[k];
      if (typeof v === 'number') r[k] = clamp(r[k] + v, 0, 100);
    }
    r.lastInteraction = this.now;
  }

  private checkEncounters(): void {
    const chars = this.activeCharacters().filter((c) => c.autonomy !== 'frozen');
    for (let i = 0; i < chars.length; i++)
      for (let j = i + 1; j < chars.length; j++) {
        const a = chars[i];
        const b = chars[j];
        const ra = this.runtime.get(a.id)!;
        const rb = this.runtime.get(b.id)!;
        if (manhattan(ra.tile, rb.tile) > 6) continue;
        const area = areaAt(this.grid.floor, ra.tile.x, ra.tile.y);
        if (area !== areaAt(this.grid.floor, rb.tile.x, rb.tile.y)) continue;
        const rab = this.relationship(a.id, b.id);
        const rba = this.relationship(b.id, a.id);
        if (!rab || !rba) {
          // First encounter.
          const room = this.room(area);
          const where = room?.name ?? areaName(this.world.facility, area);
          this.ensureRelationship(a.id, b.id).familiarity += 5;
          this.ensureRelationship(b.id, a.id).familiarity += 5;
          for (const [self, other] of [
            [a, b],
            [b, a],
          ] as const) {
            this.addMemory({
              characterId: self.id,
              category: 'relationship',
              epistemic: 'experienced',
              content: `First saw ${displayName(other)} (${other.occupation}) in ${where}.`,
              importance: 4,
              private: false,
              aboutCharacterIds: [other.id],
              roomId: room?.id,
              tags: ['first-meeting'],
              source: 'system',
            });
          }
          this.recordIncident('encounter', `${displayName(a)} and ${displayName(b)} crossed paths for the first time in ${where}.`, {
            participants: [a.id, b.id],
            roomId: room?.id,
            source: 'system',
            severity: 1,
          });
          continue;
        }
        // Spontaneous conversation between idle/socialising neighbours.
        if (manhattan(ra.tile, rb.tile) === 1 && this.step >= ra.nextSocialAt && this.step >= rb.nextSocialAt) {
          const aIdle = !a.activity || ['idle', 'socialize', 'eat', 'rest', 'wander'].includes(a.activity.kind);
          const bIdle = !b.activity || ['idle', 'socialize', 'eat', 'rest', 'wander'].includes(b.activity.kind);
          if (aIdle && bIdle && a.autonomy === 'autonomous' && this.rng.chance(0.25 + a.personality.sociability / 300)) {
            ra.nextSocialAt = this.step + 300;
            if (!ra.next && !rb.next) this.tryStartConversation(a, b.id);
          }
        }
      }
  }

  // ---------------------------------------------------------------- memories & incidents

  addMemory(m: Omit<CharacterMemory, 'id' | 'simTime'> & Partial<Pick<CharacterMemory, 'id' | 'simTime'>>): CharacterMemory {
    const mem: CharacterMemory = { id: m.id ?? newId(), simTime: m.simTime ?? this.now, ...m } as CharacterMemory;
    this.world.memories.push(mem);
    this.touch();
    return mem;
  }

  private pruneAllMemories(): void {
    for (const c of this.world.characters) {
      this.world.memories = pruneMemories(this.world.memories, c.id, MAX_MEMORIES_PER_CHARACTER, this.now);
    }
  }

  recordIncident(
    category: IncidentCategory,
    summary: string,
    o: { participants?: string[]; roomId?: string; dialogue?: DialogueLine[]; source?: DecisionSource; severity?: number; experimentId?: string } = {},
  ): Incident {
    const inc: Incident = {
      id: newId(),
      number: this.world.nextIncidentNumber++,
      simTime: this.now,
      realTime: this.realNow(),
      roomId: o.roomId,
      participants: o.participants ?? [],
      category,
      summary,
      dialogue: o.dialogue ?? [],
      experimentId: o.experimentId ?? experimentFor(this, o.participants ?? [])?.id,
      source: o.source ?? 'system',
      severity: o.severity ?? 0,
    };
    this.world.incidents.push(inc);
    const max = this.opts.maxIncidents ?? 5000;
    if (this.world.incidents.length > max) this.world.incidents.splice(0, this.world.incidents.length - max);
    this.recentEvents.push(`${formatSimTime(this.now, false)} ${summary}`);
    if (this.recentEvents.length > 30) this.recentEvents.shift();
    this.emit({ type: 'incident', incident: inc });
    this.touch();
    return inc;
  }

  // ---------------------------------------------------------------- scenario events

  private updateScenarioEvents(): void {
    const evs = this.world.activeEvents;
    if (!evs.length) return;
    for (const ev of [...evs]) {
      if (this.now >= ev.endsAt) this.endScenarioEvent(ev);
    }
  }

  endScenarioEvent(ev: WorldState['activeEvents'][number]): void {
    this.world.activeEvents = this.world.activeEvents.filter((e) => e !== ev);
    if (ev.kind === 'lockdown') {
      const prev = new Set(ev.previousLocks ?? []);
      for (const d of this.world.facility.doors) d.locked = prev.has(d.id);
    }
    this.recordIncident('scenario', `Scenario ended: ${ev.kind.replace('-', ' ')}.`, { roomId: ev.roomId, source: 'system', severity: 0 });
    this.touch();
  }

  // ---------------------------------------------------------------- context building (what a character can perceive)

  selfSummary(c: Character): SelfSummary {
    return {
      id: c.id,
      name: displayName(c),
      kind: c.kind,
      age: c.age,
      occupation: c.occupation,
      background: c.background,
      personality: c.personality,
      needs: { ...c.needs },
      emotion: { ...c.emotion },
      autonomy: c.autonomy,
      currentActivity: c.activity?.label ?? 'nothing',
      objective: c.objective,
      residenceRoomId: c.residenceRoomId,
      workRoomId: c.workRoomId,
      ai: c.ai,
    };
  }

  buildDecisionContext(c: Character, trigger: DecisionContext['trigger'], lastRejection?: string): DecisionContext {
    const rt = this.runtime.get(c.id)!;
    const area = areaAt(this.grid.floor, rt.tile.x, rt.tile.y);
    const room = this.room(area);
    const reach = this.grid.reachableFrom(rt.tile, c.clearance);
    const people: PersonSummary[] = this.activeCharacters()
      .filter((o) => o.id !== c.id)
      .map((o) => {
        const ort = this.runtime.get(o.id)!;
        const oArea = areaAt(this.grid.floor, ort.tile.x, ort.tile.y);
        const known = this.relationship(c.id, o.id);
        return {
          id: o.id,
          name: known || oArea === area ? displayName(o) : `${o.occupation} (unknown)`,
          kind: o.kind,
          occupation: o.occupation,
          activity: oArea === area ? o.activity?.label ?? 'standing around' : 'elsewhere',
          relationship: known ? pickRel(known) : null,
          sameRoom: oArea === area,
          distance: manhattan(ort.tile, rt.tile),
          available: this.isAvailableForConversation(o) && reach.has(this.grid.idx(ort.tile.x, ort.tile.y)),
        };
      })
      // A character only perceives people nearby or people they know.
      .filter((p) => p.sameRoom || p.relationship || p.distance < 10);
    const rooms: RoomOption[] = this.world.facility.rooms.map((r) => {
      const centre = { x: Math.floor(r.bounds.x + r.bounds.w / 2), y: Math.floor(r.bounds.y + r.bounds.h / 2) };
      let reachable = false;
      const b = r.bounds;
      if (reach.size < b.w * b.h) {
        // (A big room out of reach, such as the black open ground round a building, would mean a
        // look at every tile of the map: the floor people can reach is the shorter list.)
        const W = this.grid.width;
        for (const i of reach) {
          const x = i % W, y = (i - x) / W;
          if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) {
            reachable = true;
            break;
          }
        }
      } else
        for (let y = b.y; y < b.y + b.h && !reachable; y++)
          for (let x = b.x; x < b.x + b.w; x++)
            if (reach.has(this.grid.idx(x, y))) {
              reachable = true;
              break;
            }
      const occupants = this.activeCharacters().filter((o) => areaAt(this.grid.floor, o.position.x, o.position.y) === r.id).length;
      return { id: r.id, name: r.name, purposes: r.purposes, reachable, occupants, distance: manhattan(centre, rt.tile) };
    });
    const memories = retrieveMemories(this.world.memories, {
      characterId: c.id,
      now: this.now,
      roomId: room?.id,
      peopleIds: people.filter((p) => p.sameRoom).map((p) => p.id),
      keywords: [room?.name ?? '', c.activity?.kind ?? '', c.objective?.description ?? ''].flatMap((s) => s.toLowerCase().split(/\W+/)).filter(Boolean),
      limit: clamp(c.ai.memoryDepth, 1, 30),
    });
    const scenario = [this.experimentSituation(c), this.world.activeEvents.map((e) => `${e.kind}${e.roomId ? ` in ${this.room(e.roomId)?.name}` : ''}${e.message ? `: ${e.message}` : ''}`).join('; ')].filter(Boolean).join(' ');
    return {
      self: this.selfSummary(c),
      time: { simMinutes: this.now, label: formatSimTime(this.now), block: scheduleBlock(this.now), hour: simHour(this.now) },
      location: { areaId: area, areaName: areaName(this.world.facility, area), roomId: room?.id },
      people,
      rooms,
      memories,
      allowedActivities: CHOOSABLE_ACTIVITIES.filter((k) => k !== 'patrol' || c.kind === 'staff'),
      recentEvents: this.recentEvents.slice(-6),
      scenario: scenario || undefined,
      trigger,
      lastRejection,
    };
  }

  /** The experiment a character is in, as they should understand it (for their model's prompts). */
  experimentSituation(c: Character): string {
    const ex = experimentFor(this, [c.id]);
    if (!ex || ex.status !== 'running') return '';
    const p = ex.participants.find((x) => x.characterId === c.id);
    const how = p?.conduct === 'hold' ? ' You stay at your place for the whole session.' : p?.conduct === 'address' ? ' You speak to the room from your place.' : '';
    return `You are taking part in "${ex.name}": ${ex.scenario || ex.description}${p?.role ? ` Your role: ${p.role}.` : ''}${how}`.slice(0, 900);
  }

  // ---------------------------------------------------------------- speaking to a room

  /** Is this character speaking to a room (or waiting for the words)? */
  isAddressing(id: string): boolean {
    return [...this.addresses.values()].some((ad) => ad.speakerId === id);
  }

  /**
   * Start a part of an address: the speaker speaks to the room, line by line, the listeners hear
   * it (an experiment's speech, sermon or lecture). Returns false when the speaker can't now.
   */
  startAddress(speaker: Character, listeners: Character[], o: { part: number; earlier: string[]; experimentId?: string; scenario?: string }): boolean {
    const rt = this.runtime.get(speaker.id);
    if (!rt || speaker.status !== 'active' || rt.conversationId || rt.addressId) return false;
    const area = areaAt(this.grid.floor, rt.tile.x, rt.tile.y);
    const ad: Address = {
      id: newId(),
      speakerId: speaker.id,
      listenerIds: listeners.map((l) => l.id),
      roomId: this.room(area)?.id,
      startStep: this.step,
      pending: true,
      token: 1,
      result: null,
      lineIdx: 0,
      nextLineStep: this.step,
      dialogue: [],
      experimentId: o.experimentId,
    };
    this.addresses.set(ad.id, ad);
    rt.addressId = ad.id;
    const ctx = this.buildAddressContext(speaker, listeners, o);
    const useAI = !!this.opts.brain?.address && this.world.settings.aiEnabled && !this.fastForward && speaker.ai.providerId !== 'local';
    let out: AddressResult | Promise<AddressResult>;
    try {
      out = useAI ? this.opts.brain!.address!(ctx) : this.plainAddress(ctx);
    } catch {
      out = this.plainAddress(ctx);
    }
    if (isPromise(out)) {
      const token = ad.token;
      out.then(
        (r) => this.inbox.push({ kind: 'address', id: ad.id, token, address: r }),
        (err: Error) => this.inbox.push({ kind: 'address', id: ad.id, token, error: err?.message ?? 'failed' }),
      );
    } else {
      ad.pending = false;
      ad.result = out;
    }
    this.touch();
    return true;
  }

  buildAddressContext(speaker: Character, listeners: Character[], o: { part: number; earlier: string[]; scenario?: string }): AddressContext {
    const rt = this.runtime.get(speaker.id)!;
    const area = areaAt(this.grid.floor, rt.tile.x, rt.tile.y);
    return {
      speaker: {
        self: this.selfSummary(speaker),
        relationship: null,
        memories: retrieveMemories(this.world.memories, { characterId: speaker.id, now: this.now, roomId: this.room(area)?.id, peopleIds: listeners.map((l) => l.id), limit: clamp(speaker.ai.memoryDepth, 2, 16) }),
      },
      audience: listeners.map((l) => ({ id: l.id, name: displayName(l), occupation: l.occupation, relationship: this.relationship(speaker.id, l.id) ? pickRel(this.relationship(speaker.id, l.id)!) : null })),
      location: { areaId: area, areaName: areaName(this.world.facility, area) },
      time: { simMinutes: this.now, label: formatSimTime(this.now), block: scheduleBlock(this.now) },
      scenario: o.scenario,
      part: o.part,
      earlier: o.earlier.slice(-12),
      maxLines: 5,
    };
  }

  /** The words when no model is at hand: the local brain's, or a plain opening and close. */
  private plainAddress(ctx: AddressContext): AddressResult {
    const r = this.opts.fallback.address?.(ctx);
    if (r && !isPromise(r) && r.lines.length) return r;
    const who = ctx.speaker.self.name.split(' ')[0];
    return { lines: ctx.part === 1 ? ['Settle, everyone. Thank you for coming.', 'Listen closely; I will not say this twice.'] : ['Where was I. Yes.', 'Hold on to what you have heard.'], summary: `${who} spoke to the room.`, source: 'local' };
  }

  private localAddress(ad: Address): AddressResult {
    const speaker = this.character(ad.speakerId)!;
    const listeners = ad.listenerIds.map((id) => this.character(id)).filter((c): c is Character => !!c);
    return this.plainAddress(this.buildAddressContext(speaker, listeners, { part: 1, earlier: [] }));
  }

  private updateAddresses(): void {
    for (const ad of [...this.addresses.values()]) {
      const speaker = this.character(ad.speakerId);
      if (!speaker || speaker.status !== 'active') {
        this.endAddress(ad.id, true);
        continue;
      }
      if (speaker.autonomy === 'frozen') continue;
      if (ad.pending) {
        if (this.step - ad.startStep > CONVERSE_WAIT_STEPS) {
          ad.pending = false;
          ad.token++;
          this.world.aiUsage.fallbacks++;
          ad.result = this.localAddress(ad);
          ad.nextLineStep = this.step;
        } else continue;
      }
      const res = ad.result!;
      if (this.step < ad.nextLineStep) continue;
      if (ad.lineIdx < res.lines.length) {
        const text = res.lines[ad.lineIdx++];
        const label = res.source === 'ai' ? res.model ?? 'ai' : res.source;
        // Speeches are read more slowly than chat: a line stays up a little longer.
        const steps = Math.min(90, 32 + Math.round(text.length / 2.4));
        this.say(speaker, text, label, steps);
        ad.dialogue.push({ speakerId: speaker.id, text, at: this.now, source: res.source, model: res.model });
        ad.nextLineStep = this.step + steps + 6;
      } else this.endAddress(ad.id, false);
    }
  }

  endAddress(id: string, aborted: boolean): void {
    const ad = this.addresses.get(id);
    if (!ad) return;
    this.addresses.delete(id);
    const speaker = this.character(ad.speakerId);
    const rt = this.runtime.get(ad.speakerId);
    if (rt) rt.addressId = null;
    if (aborted || !speaker || !ad.result || !ad.dialogue.length) {
      this.touch();
      return;
    }
    const res = ad.result;
    this.lastAddress.set(speaker.id, ad.dialogue.map((d) => d.text));
    if (res.mood) speaker.emotion.mood = res.mood;
    const where = ad.roomId ? this.room(ad.roomId)?.name ?? 'the room' : 'the room';
    const summary = res.summary.trim() || `${displayName(speaker)} spoke to ${where}.`;
    const listeners = ad.listenerIds.map((i) => this.character(i)).filter((c): c is Character => !!c && c.status === 'active');
    this.addMemory({ characterId: speaker.id, category: 'conversation', epistemic: 'experienced', content: `Spoke to ${where}: ${summary}`.slice(0, 400), importance: 5, private: false, aboutCharacterIds: listeners.map((l) => l.id), roomId: ad.roomId, tags: ['address'], source: res.source });
    // The listeners heard it: what was said, in the speaker's words (the strongest line) and in sum.
    const strongest = [...ad.dialogue].sort((x, y) => y.text.length - x.text.length)[0]?.text ?? '';
    for (const l of listeners) {
      if (this.areaOf(l) !== (ad.roomId ?? this.areaOf(speaker))) continue;
      this.addMemory({ characterId: l.id, category: 'conversation', epistemic: 'told', content: `${displayName(speaker)} addressed ${where}: ${summary}${strongest ? ` ("${strongest.slice(0, 160)}")` : ''}`.slice(0, 400), importance: 5, private: false, sourceCharacterId: speaker.id, aboutCharacterIds: [speaker.id], roomId: ad.roomId, tags: ['told', 'address'], source: res.source });
    }
    this.recordIncident('conversation', `${displayName(speaker)} addressed ${where}: ${summary}`.slice(0, 300), {
      participants: [speaker.id, ...listeners.map((l) => l.id)],
      roomId: ad.roomId,
      dialogue: ad.dialogue,
      source: res.source,
      severity: 1,
      ...(ad.experimentId ? { experimentId: ad.experimentId } : {}),
    });
    this.touch();
  }

  buildConversationContext(a: Character, b: Character): ConversationContext {
    const art = this.runtime.get(a.id)!;
    const area = areaAt(this.grid.floor, art.tile.x, art.tile.y);
    const forPart = (self: Character, other: Character) => ({
      self: this.selfSummary(self),
      relationship: this.relationship(self.id, other.id) ? pickRel(this.relationship(self.id, other.id)!) : null,
      memories: retrieveMemories(this.world.memories, {
        characterId: self.id,
        now: this.now,
        roomId: this.room(area)?.id,
        peopleIds: [other.id],
        limit: clamp(self.ai.memoryDepth, 2, 20),
      }),
    });
    return {
      a: forPart(a, b),
      b: forPart(b, a),
      location: { areaId: area, areaName: areaName(this.world.facility, area) },
      time: { simMinutes: this.now, label: formatSimTime(this.now), block: scheduleBlock(this.now) },
      scenario: [this.experimentSituation(a), this.world.activeEvents.map((e) => e.kind + (e.message ? `: ${e.message}` : '')).join('; ')].filter(Boolean).join(' ') || undefined,
      maxLines: 6,
    };
  }

  // ---------------------------------------------------------------- Director commands

  apply(cmd: DirectorCommand): CommandResult {
    try {
      const r = applyDirectorCommand(this, cmd, true);
      this.touch();
      return r;
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  }

  // ---------------------------------------------------------------- frames

  frame(alpha = 1): RenderFrame {
    const chars: CharacterFrame[] = [];
    for (const c of this.activeCharacters()) {
      const rt = this.runtime.get(c.id);
      if (!rt) continue;
      const cur = this.position(rt);
      const x = rt.prev.x + (cur.x - rt.prev.x) * alpha;
      const y = rt.prev.y + (cur.y - rt.prev.y) * alpha;
      chars.push({
        id: c.id,
        x,
        y,
        facing: c.facing,
        moving: !!rt.next,
        kind: c.kind,
        autonomy: c.autonomy,
        activityKind: c.autonomy === 'frozen' ? 'frozen' : c.activity?.kind ?? 'idle',
        activityLabel: c.autonomy === 'frozen' ? 'Frozen' : c.activity?.label ?? (rt.pendingDecision ? 'Deciding…' : 'Standing by'),
        performing: c.activity?.phase === 'perform',
        speech: rt.speech ? { text: rt.speech.text, source: rt.speech.source } : undefined,
        thought: rt.thought?.text,
        experimentId: experimentFor(this, [c.id])?.id,
        emotion: c.emotion.mood,
        appearanceKey: appearanceKey(c),
        thinking: !!rt.pendingDecision || [...this.conversations.values()].some((cv) => cv.pending && (cv.aId === c.id || cv.bId === c.id)) || [...this.addresses.values()].some((ad) => ad.pending && ad.speakerId === c.id),
      });
    }
    const doors: Record<string, number> = {};
    for (const [k, v] of this.doorOpen) doors[k] = v;
    return {
      simMinutes: this.now,
      step: this.step,
      alpha,
      characters: chars,
      doors,
      lockedDoors: this.world.facility.doors.filter((d) => d.locked).map((d) => d.id),
      events: this.world.activeEvents,
      paused: this.world.settings.paused,
    };
  }

  /** A deep copy of the persistable world. */
  snapshot(): WorldState {
    return deepClone(this.world);
  }
}

// ---------------------------------------------------------------- helpers

export function manhattan(a: Vec2, b: Vec2): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function facingToward(from: Vec2, to: Vec2): Facing {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

function isPromise<T>(v: T | Promise<T>): v is Promise<T> {
  return !!v && typeof (v as Promise<T>).then === 'function';
}

function pickRel(r: CharacterRelationship): RelationshipValues {
  return { familiarity: r.familiarity, trust: r.trust, friendship: r.friendship, conflict: r.conflict, cooperation: r.cooperation, rivalry: r.rivalry };
}

export function appearanceKey(c: Character): string {
  const a = c.appearance;
  return [c.species ?? 'human', a.skinTone, a.hairStyle, a.hairColor, a.face, a.facialHair, a.clothing, a.clothingColor, a.accentColor, a.accessories.join('+'), a.build, a.frame, a.shirtColor, a.pantsColor, a.shoes, a.spriteUrl ? hashString(a.spriteUrl) : '', a.look ?? '', c.kind].join('|');
}

function activityLabel(sim: Simulation, kind: ActivityKind, roomId?: string, targetId?: string): string {
  const spec = ACTIVITIES[kind];
  const room = sim.room(roomId);
  const target = sim.character(targetId);
  if (kind === 'socialize' && target) return `Going to talk to ${displayName(target)}`;
  if (kind === 'goto') return room ? `Heading to ${room.name}` : 'Moving';
  if (kind === 'investigate' && room) return `Investigating ${room.name}`;
  if (room && kind !== 'idle' && kind !== 'wander') return `${spec.label} · ${room.name}`;
  return spec.label;
}

function describeIntent(sim: Simulation, d: Decision): string {
  const room = sim.room(d.roomId);
  const target = sim.character(d.targetCharacterId);
  return [d.activity, room ? `in ${room.name}` : '', target ? `with ${displayName(target)}` : ''].filter(Boolean).join(' ');
}
