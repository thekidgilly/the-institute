/**
 * Prompts and structured replies. A model only ever proposes: it answers in a small JSON shape,
 * which is parsed and checked here, then validated again by the engine against the world (rooms
 * it can reach, people who are there, activities that are allowed). Nothing it says is trusted
 * blindly.
 */
import type { ActivityKind, AddressContext, AddressResult, ConversationContext, ConversationResult, Decision, DecisionContext, Emotion, RelationshipValues } from '@institute/shared';
import { z } from 'zod';

const EMOTIONS = ['calm', 'content', 'cheerful', 'curious', 'anxious', 'irritated', 'tired', 'suspicious', 'lonely', 'focused', 'afraid'] as const;

const STYLE: Record<string, string> = {
  terse: 'Keep thoughts and lines short and plain.',
  conversational: 'Speak naturally, in full sentences.',
  expressive: 'Let personality show strongly in what you think and say.',
};

function personality(p: DecisionContext['self']['personality']): string {
  const nums = Object.entries(p)
    .filter(([, v]) => typeof v === 'number')
    .map(([k, v]) => `${k} ${v}`)
    .join(', ');
  return `${nums} (0-100). Tends to: ${p.decisionTendencies || 'no notes'}`;
}

const fence = (s: string) => s.replace(/[<>]/g, '');

export function decisionPrompt(ctx: DecisionContext): { system: string; user: string } {
  const s = ctx.self;
  const system = [
    `You are ${s.name}, a character in THE INSTITUTE, a fictional 1960s-70s research facility (Level B-3). This is a simulation game; stay in character.`,
    `You decide what you do next. You only know what is listed below: never invent people, rooms or events.`,
    `Occupation: ${s.occupation}. Background: ${fence(s.background)}`,
    `Personality: ${personality(s.personality)}`,
    STYLE[s.ai.responseStyle] ?? '',
    s.ai.customInstructions ? `Director's notes for this character: ${fence(s.ai.customInstructions)}` : '',
    `Answer with ONE JSON object and nothing else:`,
    `{"activity": one of ${JSON.stringify(ctx.allowedActivities)}, "roomId": optional id from the room list, "targetCharacterId": optional id from the people list, "durationMin": optional 5-240, "reason": "one short sentence, why", "thought": "optional inner thought", "mood": optional one of ${JSON.stringify(EMOTIONS)}, "say": "optional short line said aloud", "remember": optional {"content": "...", "importance": 0-10, "private": true|false}}`,
  ]
    .filter(Boolean)
    .join('\n');
  const n = s.needs as unknown as Record<string, number>;
  const user = [
    `Time: ${ctx.time.label} (${ctx.time.block}). You are in ${ctx.location.areaName}. Now: ${s.currentActivity}.`,
    `Needs (100 = satisfied): ${Object.entries(n).map(([k, v]) => `${k} ${Math.round(v)}`).join(', ')}. Mood: ${s.emotion.mood}, stress ${Math.round(s.emotion.stress)}.`,
    s.objective ? `Your current objective: ${s.objective.description}` : '',
    ctx.scenario ? `Situation: ${fence(ctx.scenario)}` : '',
    `People: ${ctx.people.length ? ctx.people.map((p) => `${p.id} = ${p.name} (${p.occupation}, ${p.activity}${p.sameRoom ? ', here' : `, ${Math.round(p.distance)} tiles away`}${p.relationship ? `, trust ${Math.round(p.relationship.trust)}, friendship ${Math.round(p.relationship.friendship)}` : ', a stranger'}${p.available ? '' : ', busy'})`).join('; ') : 'nobody nearby'}.`,
    `Rooms you can reach: ${ctx.rooms.filter((r) => r.reachable).map((r) => `${r.id} = ${r.name} [${r.purposes.join('/')}], ${r.occupants} inside`).join('; ')}.`,
    ctx.memories.length ? `You remember:\n${ctx.memories.map((m) => `- (${m.epistemic}${m.private ? ', private' : ''}) ${fence(m.content)}`).join('\n')}` : '',
    ctx.recentEvents.length ? `Recently: ${ctx.recentEvents.map(fence).join('; ')}` : '',
    ctx.lastRejection ? `Your last choice could not be done: ${ctx.lastRejection}. Choose something possible.` : '',
    `Why you are deciding now: ${ctx.trigger}.`,
  ]
    .filter(Boolean)
    .join('\n');
  return { system, user };
}

export function conversationPrompt(ctx: ConversationContext): { system: string; user: string } {
  const side = (p: ConversationContext['a'], label: string) =>
    [
      `${label}: ${p.self.name} (id ${p.self.id}), ${p.self.occupation}. Personality: ${personality(p.self.personality)}. Mood: ${p.self.emotion.mood}.`,
      p.self.ai.customInstructions ? `Director's notes: ${fence(p.self.ai.customInstructions)}` : '',
      p.relationship ? `Feels about the other: trust ${Math.round(p.relationship.trust)}, friendship ${Math.round(p.relationship.friendship)}, conflict ${Math.round(p.relationship.conflict)}, familiarity ${Math.round(p.relationship.familiarity)}.` : 'Has never met the other.',
      p.memories.length ? `Might bring up (private ones only with high trust):\n${p.memories.map((m) => `- (${m.private ? 'private, ' : ''}${m.epistemic}) ${fence(m.content)}`).join('\n')}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  const system = [
    'You write short in-character dialogue for THE INSTITUTE, a fictional 1960s-70s research facility simulation. Characters only know what is listed. Keep it plausible and specific to them.',
    `Answer with ONE JSON object and nothing else: {"lines": [{"speakerId": "<id>", "text": "..."}] (2-${ctx.maxLines} lines, alternating, starting with A), "summary": "one sentence", "aToB": {"trust": -15..15, "friendship": ..., "conflict": ..., "familiarity": ..., "cooperation": ..., "rivalry": ...}, "bToA": {...same}, "shared": [{"fromId": "<id>", "toId": "<id>", "content": "a fact one told the other", "importance": 0-10}], "moodA": optional emotion, "moodB": optional emotion}`,
    `Emotions: ${EMOTIONS.join(', ')}.`,
  ].join('\n');
  const user = [`Place: ${ctx.location.areaName}. Time: ${ctx.time.label}.`, ctx.scenario ? `Situation: ${fence(ctx.scenario)}` : '', side(ctx.a, 'A (starts)'), side(ctx.b, 'B')].filter(Boolean).join('\n\n');
  return { system, user };
}

/** A part of a speech to a room (a sermon, a lecture, an address): the speaker's words only. */
export function addressPrompt(ctx: AddressContext): { system: string; user: string } {
  const s = ctx.speaker.self;
  const system = [
    `You are ${s.name}, a character in a simulation game, speaking aloud to a room of people. Stay in character.`,
    `Occupation: ${s.occupation}. Background: ${fence(s.background)}`,
    `Personality: ${personality(s.personality)}`,
    STYLE[s.ai.responseStyle] ?? '',
    s.ai.customInstructions ? `Director's notes for you (your mission): ${fence(s.ai.customInstructions)}` : '',
    `Write the next part of your address: ${ctx.maxLines - 2} to ${ctx.maxLines} lines, each a sentence or two said aloud to the room, in order. Speak to the audience as a group (you may name one of them). Carry on from what you said before; never repeat it. Only you speak; no stage directions.`,
    `Answer with ONE JSON object and nothing else: {"lines": ["...", "..."], "summary": "one sentence: what this part said", "mood": optional one of ${JSON.stringify(EMOTIONS)}}`,
  ]
    .filter(Boolean)
    .join('\n');
  const user = [
    `Place: ${ctx.location.areaName}. Time: ${ctx.time.label}.`,
    ctx.scenario ? `Situation: ${fence(ctx.scenario)}` : '',
    `Listening: ${ctx.audience.length ? ctx.audience.map((a) => `${a.name} (${a.occupation})`).join(', ') : 'the room'}.`,
    ctx.speaker.memories.length ? `You remember:\n${ctx.speaker.memories.map((m) => `- (${m.epistemic}${m.private ? ', private' : ''}) ${fence(m.content)}`).join('\n')}` : '',
    ctx.earlier.length ? `You have said so far:\n${ctx.earlier.map((l) => `- ${fence(l)}`).join('\n')}` : 'This is the opening of your address.',
    `Part ${ctx.part}.`,
  ]
    .filter(Boolean)
    .join('\n');
  return { system, user };
}

/** The first JSON object in a reply (models sometimes wrap it in prose or a code fence). */
export function extractJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '');
  const start = t.indexOf('{');
  if (start < 0) throw new Error('No JSON object in the reply');
  let depth = 0;
  let inStr = false;
  for (let i = start; i < t.length; i++) {
    const ch = t[i];
    if (inStr) {
      if (ch === '\\') i++;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return JSON.parse(t.slice(start, i + 1));
  }
  throw new Error('Unterminated JSON object in the reply');
}

const clampN = (lo: number, hi: number) => z.coerce.number().transform((n) => Math.max(lo, Math.min(hi, n)));
const emotion = z.enum(EMOTIONS).optional().catch(undefined);
const shortText = (n: number) => z.string().transform((s) => s.trim().slice(0, n));

const DecisionSchema = z.object({
  activity: z.string(),
  roomId: z.string().optional().nullable(),
  targetCharacterId: z.string().optional().nullable(),
  durationMin: clampN(1, 600).optional().nullable(),
  reason: shortText(240).default('No reason given'),
  thought: shortText(300).optional().nullable(),
  mood: emotion,
  say: shortText(200).optional().nullable(),
  remember: z.object({ content: shortText(300), importance: clampN(0, 10).default(4), private: z.boolean().default(false) }).optional().nullable().catch(undefined),
});

/** Parse a model's decision. Throws when it is not usable at all; the engine validates the rest. */
export function parseDecision(text: string, ctx: DecisionContext, model: string): Decision {
  const raw = DecisionSchema.parse(extractJson(text));
  const activity = raw.activity.trim().toLowerCase() as ActivityKind;
  if (!ctx.allowedActivities.includes(activity)) throw new Error(`Activity "${raw.activity}" is not allowed now`);
  const d: Decision = { activity, reason: raw.reason, source: 'ai', model };
  if (raw.roomId) d.roomId = raw.roomId;
  if (raw.targetCharacterId) d.targetCharacterId = raw.targetCharacterId;
  if (raw.durationMin) d.durationMin = raw.durationMin;
  if (raw.thought) d.thought = raw.thought;
  if (raw.mood) d.mood = raw.mood as Emotion;
  if (raw.say) d.say = raw.say;
  if (raw.remember?.content) d.remember = raw.remember;
  return d;
}

const delta = z
  .object({ familiarity: clampN(-15, 15), trust: clampN(-15, 15), friendship: clampN(-15, 15), conflict: clampN(-15, 15), cooperation: clampN(-15, 15), rivalry: clampN(-15, 15) })
  .partial()
  .catch({});
const ConversationSchema = z.object({
  lines: z.array(z.object({ speakerId: z.string(), text: shortText(220) })).min(1),
  summary: shortText(240).default('They talked.'),
  aToB: delta.default({}),
  bToA: delta.default({}),
  shared: z.array(z.object({ fromId: z.string(), toId: z.string(), content: shortText(300), importance: clampN(0, 10).default(4) })).default([]).catch([]),
  moodA: emotion,
  moodB: emotion,
});

export function parseConversation(text: string, ctx: ConversationContext, model: string): ConversationResult {
  const raw = ConversationSchema.parse(extractJson(text));
  const ids = new Set([ctx.a.self.id, ctx.b.self.id]);
  // Only the two participants may speak or share; anything else is dropped.
  const lines = raw.lines.filter((l) => ids.has(l.speakerId) && l.text).slice(0, ctx.maxLines);
  if (!lines.length) throw new Error('No usable lines in the reply');
  return {
    lines,
    summary: raw.summary,
    aToB: raw.aToB as Partial<RelationshipValues>,
    bToA: raw.bToA as Partial<RelationshipValues>,
    shared: raw.shared.filter((s) => ids.has(s.fromId) && ids.has(s.toId) && s.fromId !== s.toId),
    moodA: raw.moodA as Emotion | undefined,
    moodB: raw.moodB as Emotion | undefined,
    source: 'ai',
    model,
  };
}

const AddressSchema = z.object({
  lines: z.array(z.string()).min(1),
  summary: shortText(240).default('Spoke to the room.'),
  mood: emotion,
});

export function parseAddress(text: string, ctx: AddressContext, model: string): AddressResult {
  const raw = AddressSchema.parse(extractJson(text));
  const lines = raw.lines.map((l) => l.replace(/\s+/g, ' ').trim().slice(0, 220)).filter(Boolean).slice(0, ctx.maxLines);
  if (!lines.length) throw new Error('No usable lines in the reply');
  return { lines, summary: raw.summary, mood: raw.mood as Emotion | undefined, source: 'ai', model };
}
