/**
 * Procedural local conversations. Short exchanges assembled from personality, relationship,
 * mood, time of day and the participants' own memories. Clearly labelled 'local'.
 */
import {
  clamp,
  hashString,
  Rng,
  type CharacterMemory,
  type ConversationContext,
  type ConversationParticipant,
  type ConversationResult,
  type RelationshipValues,
} from '@institute/shared';

type Line = { speakerId: string; text: string };

function first(p: ConversationParticipant): string {
  return p.self.name.split(' ').filter((w) => !/^(Dr\.|Sgt\.)$/.test(w))[0] ?? p.self.name;
}

function formal(p: ConversationParticipant, other: ConversationParticipant): string {
  const name = other.self.name;
  if (/^(Dr\.|Sgt\.)/.test(name)) return name.split(' ').filter((_, i, a) => i === 0 || i === a.length - 1).join(' ');
  if (p.self.kind !== 'subject' && other.self.kind === 'subject') return first(other);
  return first(other);
}

const GREET_STRANGER = [
  "I don't think we've met. I'm {me}.",
  "You're new to me. {me}.",
  'Hello. I keep seeing you around. I am {me}.',
];
const GREET_FRIEND = ['{you}! There you are.', 'Hey, {you}. Got a minute?', '{you}. Good to see a friendly face.', 'Morning, {you}.'];
const GREET_COOL = ['{you}.', 'Oh. {you}.', "It's you."];
const REPLY_STRANGER = ['{me}. Pleasure, I suppose.', 'Hello. {me}. How long have you been down here?', "{me}. They didn't say there'd be others."];
const REPLY_FRIEND = ['Always for you, {you}.', 'Sure. What is it?', 'Hey yourself.', 'Glad it is you and not the Doctor.'];
const REPLY_COOL = ['What do you want?', 'Make it quick.', 'If you must.'];

const TOPICS: Record<string, string[]> = {
  food: ["The cafeteria's served the same stew three days running.", 'Did you try the coffee? It tastes like the pipes.', 'I swear the bread is older than I am.'],
  lights: ['The lights in the east hall keep humming. Do you hear it?', 'Have you noticed the lights dim at exactly the same time every night?', 'Somebody should fix the flicker by the Archive door.'],
  sleep: ["I didn't sleep. The vents talk at night.", 'I slept like the dead. That worries me more.', 'They wake us at six whether we like it or not.'],
  doctor: ['Holloway watched me through the glass again today.', "Have you ever seen Dr. Holloway eat? I haven't.", 'The Doctor asked me about my mother. I never told anyone about my mother.'],
  experiments: ['They had me in the chair for an hour. I remember the questions but not my answers.', 'Sorensen says the memory sessions are routine. Routine for whom?', "Do you know what they're testing in the simulation lab?"],
  work: ['The reports have to be on the Director\'s desk by Friday.', 'Another shift of watching the monitors.', 'Half the forms down here ask the same question three ways.'],
  outside: ['Do you remember what rain sounds like?', 'What day do you think it is, out there?', 'I keep thinking about the drive in. I can\'t remember the last turn.'],
};

const AGREE = ['Yes. Exactly that.', 'I thought it was only me.', "You're not wrong.", 'Funny you should say that.', "I've noticed too."];
const DISAGREE = ["I don't see it that way.", 'You worry too much.', "That's nonsense.", 'Keep your voice down about that.'];
const JOKE = ['At least the company is good. Mostly.', "If they wanted us happy they'd give us windows.", "Next they'll be charging us rent."];
const CLOSE_WARM = ["Let's talk again later.", 'Take care of yourself, {you}.', 'Same time tomorrow?'];
const CLOSE_COLD = ['I have things to do.', 'Fine. Goodbye.', "We're done here."];
const CLOSE_NEUTRAL = ['Well. Back to it.', 'I should go.', 'See you around, {you}.'];

function fill(t: string, me: string, you: string): string {
  return t.replace(/\{me\}/g, me).replace(/\{you\}/g, you);
}

function shareable(m: CharacterMemory, trust: number): boolean {
  if (m.private && trust < 75) return false;
  return m.category !== 'conversation' && m.importance >= 4 && m.content.length < 220;
}

export function localConversation(ctx: ConversationContext, seed = 1971): ConversationResult {
  const { a, b } = ctx;
  const rng = new Rng(hashString(`${a.self.id}:${b.self.id}:${Math.floor(ctx.time.simMinutes)}:${seed}`));
  const lines: Line[] = [];
  const say = (p: ConversationParticipant, text: string) => lines.push({ speakerId: p.self.id, text });
  const relA = a.relationship;
  const relB = b.relationship;
  const strangers = !relA || relA.familiarity < 15;
  const warmA = (relA?.friendship ?? 30) - (relA?.conflict ?? 0);
  const warmB = (relB?.friendship ?? 30) - (relB?.conflict ?? 0);
  const aName = first(a);
  const bName = first(b);

  // Opening
  if (strangers) {
    say(a, fill(rng.pick(GREET_STRANGER), aName, formal(a, b)));
    say(b, fill(rng.pick(REPLY_STRANGER), bName, formal(b, a)));
  } else {
    say(a, fill(rng.pick(warmA > 35 ? GREET_FRIEND : warmA < 5 ? GREET_COOL : GREET_FRIEND), aName, formal(a, b)));
    say(b, fill(rng.pick(warmB > 35 ? REPLY_FRIEND : warmB < 5 ? REPLY_COOL : REPLY_FRIEND), bName, formal(b, a)));
  }

  // Topic
  const topicKeys = Object.keys(TOPICS).filter((k) => (k === 'work' ? a.self.kind !== 'subject' : k === 'experiments' ? a.self.kind === 'subject' || b.self.kind === 'subject' : true));
  let topic = rng.pick(topicKeys);
  if (ctx.time.block === 'breakfast' || ctx.time.block === 'lunch' || ctx.time.block === 'dinner') topic = rng.chance(0.6) ? 'food' : topic;
  if (ctx.scenario) topic = 'lights';
  const shared: ConversationResult['shared'] = [];
  const trustBA = relB?.trust ?? 30;
  const trustAB = relA?.trust ?? 30;

  // A might bring up one of their own memories.
  const memA = a.memories.find((m) => shareable(m, trustAB)) && rng.chance(0.5 + a.self.personality.sociability / 300) ? a.memories.find((m) => shareable(m, trustAB)) : undefined;
  if (ctx.scenario && rng.chance(0.8)) {
    say(a, `Did you notice that? ${ctx.scenario.split(':')[0].replace('-', ' ')}. That's not normal.`);
  } else if (memA) {
    const gist = memA.content.replace(/^(I |I'm |My )/, (s) => s);
    say(a, `Can I tell you something? ${trimSentence(gist)}`);
    shared.push({ fromId: a.self.id, toId: b.self.id, content: trimSentence(gist), importance: clamp(memA.importance - 1, 1, 9) });
  } else {
    say(a, rng.pick(TOPICS[topic]));
  }

  // B responds based on personality and feelings toward A.
  const agreeable = b.self.personality.empathy * 0.5 + warmB * 0.5 - b.self.personality.competitiveness * 0.25;
  const agrees = rng.next() * 100 < agreeable + 20;
  if (b.self.personality.humor > 65 && rng.chance(0.5)) say(b, rng.pick(JOKE));
  else say(b, rng.pick(agrees ? AGREE : DISAGREE));

  // Optional reciprocal share from B.
  const memB = b.memories.find((m) => shareable(m, trustBA));
  if (agrees && memB && rng.chance(0.35 + b.self.personality.sociability / 400) && lines.length < ctx.maxLines - 1) {
    say(b, `That reminds me. ${trimSentence(memB.content)}`);
    shared.push({ fromId: b.self.id, toId: a.self.id, content: trimSentence(memB.content), importance: clamp(memB.importance - 1, 1, 9) });
  }

  // Close
  const endWarm = agrees && warmA > 15;
  say(a, fill(rng.pick(endWarm ? CLOSE_WARM : !agrees && warmA < 10 ? CLOSE_COLD : CLOSE_NEUTRAL), aName, formal(a, b)));
  while (lines.length > ctx.maxLines) lines.splice(lines.length - 2, 1);

  // Relationship effects
  const compat = 100 - Math.abs(a.self.personality.humor - b.self.personality.humor) * 0.5 - Math.abs(a.self.personality.introversion - b.self.personality.introversion) * 0.3;
  const base = (compat - 60) / 10;
  const aToB: Partial<RelationshipValues> = {
    friendship: Math.round(base + (agrees ? 3 : -3) + rng.int(-1, 2)),
    trust: Math.round((shared.some((s) => s.fromId === b.self.id) ? 4 : 1) + (agrees ? 1 : -1)),
    conflict: Math.round(agrees ? -1 : 2 + a.self.personality.competitiveness / 40),
    cooperation: agrees ? 2 : 0,
  };
  const bToA: Partial<RelationshipValues> = {
    friendship: Math.round(base + (agrees ? 2 : -2) + rng.int(-1, 2)),
    trust: Math.round((shared.some((s) => s.fromId === a.self.id) ? 4 : 1) + (agrees ? 1 : -1)),
    conflict: Math.round(agrees ? -1 : 2 + b.self.personality.competitiveness / 40),
    cooperation: agrees ? 2 : 0,
  };
  const subject = topicSummary(memA ? 'something personal' : ctx.scenario ? 'the disturbance' : topic);
  const summary = `${a.self.name} and ${b.self.name} talked about ${subject}${agrees ? ' and mostly agreed' : ', and it did not go well'}.`;
  return {
    lines,
    summary,
    aToB,
    bToA,
    shared,
    moodA: agrees ? (a.self.personality.humor > 60 ? 'cheerful' : 'content') : 'irritated',
    moodB: agrees ? 'content' : b.self.personality.empathy > 60 ? 'anxious' : 'irritated',
    source: 'local',
  };
}

function trimSentence(s: string): string {
  const t = s.trim();
  const cut = t.length > 160 ? t.slice(0, 157).replace(/\s+\S*$/, '') + '…' : t;
  return /[.!?…]$/.test(cut) ? cut : cut + '.';
}

function topicSummary(t: string): string {
  const map: Record<string, string> = {
    food: 'the food',
    lights: 'the lights',
    sleep: 'sleeping down here',
    doctor: 'Dr. Holloway',
    experiments: 'the experiments',
    work: 'work',
    outside: 'the outside world',
  };
  return map[t] ?? t;
}
