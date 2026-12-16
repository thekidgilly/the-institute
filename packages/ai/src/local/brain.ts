/**
 * LOCAL BEHAVIOUR: the rule-based brain that keeps the facility alive without any AI provider.
 * It scores each possible activity from needs, the time of day, personality and the situation,
 * then picks one with a little deterministic randomness. Everything it produces is labelled
 * source 'local' so the Director can always tell it apart from model output.
 */
import {
  clamp,
  hashString,
  Rng,
  type ActivityKind,
  type AddressContext,
  type AddressResult,
  type Brain,
  type ConversationContext,
  type ConversationResult,
  type Decision,
  type DecisionContext,
  type PersonSummary,
  type ThoughtContext,
} from '@institute/shared';
import { localAddress } from './address';
import { localConversation } from './dialogue';
import { localThought } from './thoughts';

interface Option {
  activity: ActivityKind;
  score: number;
  reason: string;
  roomId?: string;
  targetCharacterId?: string;
}

const MEAL_BLOCKS = new Set(['breakfast', 'lunch', 'dinner']);
const WORK_BLOCKS = new Set(['work', 'afternoon']);

export class LocalBrain implements Brain {
  constructor(private readonly seed = 1971) {}

  decide(ctx: DecisionContext): Decision {
    const rng = new Rng(hashString(`${ctx.self.id}:${Math.floor(ctx.time.simMinutes * 10)}:${this.seed}`));
    const options = scoreOptions(ctx).filter((o) => o.score > 0 && ctx.allowedActivities.includes(o.activity));
    if (!options.length) return { activity: 'idle', durationMin: 3, reason: 'Nothing pressing', source: 'local' };
    // Sharpen so the best option usually wins, but not always (people are not perfectly rational).
    const weights = options.map((o) => Math.pow(o.score, 2.2));
    const total = weights.reduce((a, b) => a + b, 0);
    let r = rng.next() * total;
    let chosen = options[0];
    for (let i = 0; i < options.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        chosen = options[i];
        break;
      }
    }
    return {
      activity: chosen.activity,
      roomId: chosen.roomId,
      targetCharacterId: chosen.targetCharacterId,
      reason: chosen.reason,
      source: 'local',
    };
  }

  converse(ctx: ConversationContext): ConversationResult {
    return localConversation(ctx, this.seed);
  }

  address(ctx: AddressContext): AddressResult {
    return localAddress(ctx, this.seed);
  }

  think(ctx: ThoughtContext): string | null {
    return localThought(ctx, this.seed);
  }
}

function reachable(ctx: DecisionContext, roomId: string | undefined): boolean {
  if (!roomId) return false;
  return !!ctx.rooms.find((r) => r.id === roomId && r.reachable);
}

function anyRoomFor(ctx: DecisionContext, purpose: string): boolean {
  return ctx.rooms.some((r) => r.reachable && r.purposes.includes(purpose as never));
}

export function scoreOptions(ctx: DecisionContext): Option[] {
  const s = ctx.self;
  const p = s.personality;
  const n = s.needs;
  const block = ctx.time.block;
  const staff = s.kind !== 'subject';
  const scenario = ctx.scenario ?? '';
  const out: Option[] = [];
  const add = (o: Option) => out.push({ ...o, score: clamp(o.score, 0, 100) });

  // Hunger
  const hungerNeed = 100 - n.hunger;
  if (anyRoomFor(ctx, 'eat')) {
    add({
      activity: 'eat',
      score: hungerNeed * 0.85 + (MEAL_BLOCKS.has(block) && n.hunger < 80 ? 30 : 0) - (block === 'sleep' ? 20 : 0),
      reason: n.hunger < 30 ? 'Very hungry' : MEAL_BLOCKS.has(block) ? `It is ${block} time` : 'Getting peckish',
    });
  }
  // Sleep
  const tired = 100 - n.energy;
  const home = reachable(ctx, s.residenceRoomId) ? s.residenceRoomId : undefined;
  if (home || anyRoomFor(ctx, 'sleep')) {
    add({
      activity: 'sleep',
      roomId: home,
      score: (block === 'sleep' ? 70 : 0) + (tired > 70 ? tired * 0.6 : tired * 0.15) - (block === 'work' ? 25 : 0),
      reason: block === 'sleep' ? 'It is night' : 'Exhausted',
    });
  }
  // Rest
  add({
    activity: 'rest',
    roomId: home,
    score: tired * 0.35 + s.emotion.stress * 0.35 + (100 - n.comfort) * 0.2 - (WORK_BLOCKS.has(block) && staff ? 15 : 0),
    reason: s.emotion.stress > 50 ? 'Needs to calm down' : 'Wants a break',
  });
  // Socialise
  const target = pickCompany(ctx);
  const lonely = (100 - n.social) * (0.35 + p.sociability / 120) * (1 - p.introversion / 250);
  if (target) {
    add({
      activity: 'socialize',
      targetCharacterId: target.id,
      score: lonely + (target.sameRoom ? 10 : 0) + (block === 'evening' ? 10 : 0) + (target.relationship ? target.relationship.friendship * 0.12 : 4),
      reason: target.relationship ? `Wants to talk to ${target.name}` : `Curious about ${target.name}`,
    });
  } else if (anyRoomFor(ctx, 'social')) {
    add({ activity: 'socialize', score: lonely * 0.4, reason: 'Hoping to find some company' });
  }
  // Work
  const work = reachable(ctx, s.workRoomId) ? s.workRoomId : undefined;
  // No workplace on this map (one of the Director's own, where the cast's old rooms are gone):
  // they pitch in wherever there is work, rather than never working at all.
  const unplaced = !work && !ctx.rooms.some((r) => r.id === s.workRoomId) && anyRoomFor(ctx, 'work');
  if (unplaced) {
    add({
      activity: 'work',
      score: (WORK_BLOCKS.has(block) ? (staff ? 62 : 44) : 6) + n.focus * 0.1 + p.competitiveness * 0.08 - tired * 0.2,
      reason: WORK_BLOCKS.has(block) ? 'Working hours' : 'Catching up on work',
    });
  }
  if (work) {
    add({
      activity: s.kind === 'subject' ? 'experiment' : 'work',
      roomId: work,
      score: (WORK_BLOCKS.has(block) ? (staff ? 62 : 38) : 6) + n.focus * 0.1 + p.competitiveness * 0.08 - tired * 0.2,
      reason: WORK_BLOCKS.has(block) ? 'Working hours' : 'Catching up on work',
    });
  }
  // Read
  if (anyRoomFor(ctx, 'read')) {
    add({
      activity: 'read',
      score: (100 - n.focus) * 0.25 + p.introversion * 0.22 + p.curiosity * 0.1 + (block === 'evening' ? 10 : 0),
      reason: p.introversion > 60 ? 'Prefers quiet time' : 'Something to read',
    });
  }
  // Observe (staff)
  if (staff && anyRoomFor(ctx, 'observe')) {
    add({ activity: 'observe', score: (WORK_BLOCKS.has(block) ? 25 : 5) + p.curiosity * 0.15, reason: 'Keeping an eye on the subjects' });
  }
  // Patrol (security staff)
  if (s.kind === 'staff' && /security|guard|sergeant|officer/i.test(s.occupation)) {
    add({ activity: 'patrol', score: (block === 'sleep' ? 10 : 35) + (scenario.includes('alarm') ? 40 : 0), reason: 'Routine patrol' });
  }
  // Investigate
  if (scenario && (scenario.includes('noise') || scenario.includes('alarm') || scenario.includes('blackout'))) {
    add({ activity: 'investigate', score: p.curiosity * 0.6 + p.riskTolerance * 0.3 - s.emotion.stress * 0.2, reason: 'Something strange is going on' });
  }
  // Treatment
  if (anyRoomFor(ctx, 'medical') && (s.emotion.stress > 70 || n.comfort < 20)) {
    add({ activity: 'treatment', score: s.emotion.stress * 0.4 + (100 - n.comfort) * 0.3, reason: 'Feels unwell' });
  }
  // Wander / idle
  add({ activity: 'wander', score: 8 + p.curiosity * 0.12 + p.riskTolerance * 0.05 - tired * 0.1 - (block === 'sleep' ? 10 : 0), reason: 'Restless' });
  add({ activity: 'idle', score: 6 + (block === 'sleep' ? 0 : 2), reason: 'Taking a moment' });

  // A recent rejection lowers the option that failed.
  if (ctx.lastRejection) for (const o of out) if (ctx.lastRejection.toLowerCase().includes(o.activity)) o.score *= 0.3;
  return out;
}

function pickCompany(ctx: DecisionContext): PersonSummary | undefined {
  const p = ctx.self.personality;
  let best: PersonSummary | undefined;
  let bestScore = -Infinity;
  for (const o of ctx.people) {
    if (!o.available || o.kind === 'director') continue;
    const r = o.relationship;
    let score = (o.sameRoom ? 25 : 0) - o.distance * 0.6;
    if (r) score += r.friendship * 0.5 + r.trust * 0.2 - r.conflict * (0.6 - p.competitiveness / 300) + r.familiarity * 0.1;
    else score += p.curiosity * 0.3 - p.introversion * 0.2;
    if (score > bestScore) {
      bestScore = score;
      best = o;
    }
  }
  return bestScore > -10 ? best : undefined;
}
