/**
 * Proctor without a model (signed out, offline, or the model failed): ready-made experiment
 * recipes matched from what was asked. The goat communication study is written out in full; any
 * other request becomes a general study of its participants and its goal.
 */
import type { CharacterPersonality } from '@institute/shared';
import { countAsked, defaultRoom, GOAT_LOOK, findRoom, type PlanCharacter, type ProctorContext, type ProctorPlan, type ProctorTurn } from './plan';

const NUM: Record<string, number> = { one: 1, a: 1, an: 1, two: 2, pair: 2, three: 3, four: 4, five: 5, six: 6 };

function countOf(s: string, nouns: string): number {
  const m = s.match(new RegExp(`\\b(\\d|one|two|three|four|five|six|a|an|pair of)\\s+(?:\\w+\\s+){0,2}(?:${nouns})`, 'i'));
  if (!m) return 0;
  const w = m[1].toLowerCase().replace(' of', '');
  return Number(w) || NUM[w] || 1;
}

/** Which room to use, or the question to ask. */
export function roomFor(ctx: ProctorContext, said: string): { roomId?: string; ask?: ProctorTurn } {
  const named = findRoom(ctx, said) ?? defaultRoom(ctx);
  if (named) return { roomId: named };
  if (ctx.rooms.length === 1) return { roomId: ctx.rooms[0].id };
  if (!ctx.rooms.length) return { ask: { reply: 'There are no rooms on this map yet. Build a room first (Library → Walls, or draw one in the editor), then tell me again and I’ll set it up in there.' } };
  const chips = [...(ctx.newest ? ['The room I just made'] : []), ...(ctx.lookingAt ? ['The room I’m looking at'] : []), ...ctx.rooms.filter((r) => !r.outdoor).slice(0, 5).map((r) => r.name)];
  return { ask: { reply: 'Which room should it run in?', chips } };
}

const AGENT_GOAT: Omit<PlanCharacter, 'model' | 'look'>[] = [
  {
    key: 'agent',
    firstName: 'Ada',
    lastName: 'Rennick',
    kind: 'subject',
    role: 'AI researcher (communicator)',
    occupation: 'Comparative cognition researcher',
    age: 34,
    gender: 'Female',
    brief: 'A patient comparative-cognition researcher who must open two-way communication with the goat.',
    background:
      'An AI research agent placed in the room to open a line of communication with a goat. Trained on animal behaviour and learning theory. Patient, observant and methodical: she treats every bleat, ear flick and step as data.',
    instructions:
      'Your job is to establish two-way communication with the goat. Observe first, then act. Speak softly and move slowly. Build a small shared vocabulary: pair one clear cue (a gesture, a sound or a touch) with one consistent outcome, repeat it, and watch whether the goat starts to respond. Read the goat’s signals and say out loud what you think each one means and how sure you are. Change one thing at a time. Never frighten or corner the goat. Keep a running count of cues that work.',
    knowledge: [
      'Goats signal mostly with their bodies: ears forward means attention or interest, ears back or flat means unease, tail up means alert or excited, and a lowered head or stamping can be a warning.',
      'Bleats vary: short soft bleats are contact calls; long, loud or repeated bleats mean distress, frustration or wanting something. Pitch and length rise with arousal.',
      'Goats watch faces and gaze at people when they want help with something they cannot do; a goat looking from you to an object is a request.',
      'Goats can learn to follow human pointing and touching cues, and they learn associations quickly when a cue is always followed by the same reward (a little food works best).',
      'Approach from the side, not head-on; move slowly, crouch to look smaller, and let the goat come to you. Sudden movements and loud voices reset trust.',
      'Method: watch for a few minutes to learn the goat’s baseline, then teach one cue at a time, three to five repetitions each, and test it before adding the next.',
      'Success for this run: the goat answers at least two of your cues reliably, you can read at least three of its signals, and at least one exchange starts from the goat and is answered correctly by you.',
      'The goat is tethered to a stake and can only move a short way from it.',
    ],
    personality: { confidence: 60, curiosity: 90, introversion: 55, sociability: 60, empathy: 85, humor: 35, competitiveness: 20, riskTolerance: 35, decisionTendencies: 'Observes before acting, tests one idea at a time, keeps notes.' },
    responseStyle: 'conversational',
  },
  {
    key: 'goat',
    firstName: 'Clover',
    lastName: 'Goat',
    kind: 'subject',
    role: 'Animal subject',
    occupation: 'Goat',
    age: 3,
    brief: 'A curious, food-motivated goat on a tether; wary of strangers, quick to notice anything new.',
    background: 'A curious three-year-old goat, tethered in the room. Food-motivated, a little wary of strangers, quick to notice anything new.',
    instructions:
      'You are a goat. You do not understand or speak human language and you never use words. You act and react only as a real goat would: bleats (short or long, soft or loud), ear and tail positions, stepping closer or backing away, staring at the person or at an object, sniffing, nudging, pawing, chewing, head shakes. Describe what you do in short plain actions. You like food and calm voices, you dislike sudden movements and being cornered. You learn slowly: only after a cue has been followed by the same thing several times do you start to respond to it, and you sometimes forget. You cannot go further than your tether allows.',
    knowledge: [
      'There is a stranger in the room. Strangers who move slowly and smell of food are usually safe.',
      'You are tethered to a stake and can only move a few steps from it.',
    ],
    personality: { confidence: 45, curiosity: 80, introversion: 50, sociability: 55, empathy: 40, humor: 50, competitiveness: 30, riskTolerance: 40, decisionTendencies: 'Goes toward food and novelty, backs off from sudden moves.' },
    responseStyle: 'terse',
  },
];

/** People looks, the ones that suit a researcher first (scholars, explorers, doctors). */
function researcherLooks(ctx: ProctorContext) {
  const people = ctx.looks.filter((l) => l.id !== GOAT_LOOK);
  const fit = (l: (typeof people)[number]) => {
    const s = `${l.who} ${l.label}`;
    return /cultist|acolyte|ghost|spirit|priest|leader/i.test(s) ? 2 : /scholar|explorer|research|doctor|scien|discoverer/i.test(s) ? 0 : 1;
  };
  return [...people].sort((a, b) => fit(a) - fit(b));
}

function goatPlan(ctx: ProctorContext, roomId: string, people: number): ProctorPlan {
  const agents: PlanCharacter[] = [];
  const looks = researcherLooks(ctx);
  for (let i = 0; i < Math.max(1, Math.min(3, people)); i++) {
    const base = AGENT_GOAT[0];
    agents.push({
      ...base,
      key: i ? `agent${i + 1}` : 'agent',
      firstName: i ? ['Theo', 'Mara'][i - 1] : base.firstName,
      lastName: i ? ['Quill', 'Sato'][i - 1] : base.lastName,
      look: looks[i % Math.max(1, looks.length)]?.id ?? '',
      model: ctx.defaults.strong,
      knowledge: [...base.knowledge],
    });
  }
  return {
    title: 'Goat communication',
    summary: `${agents.length === 1 ? 'An AI agent tries' : `${agents.length} AI agents try`} to establish two-way communication with a tethered goat.`,
    roomId,
    scenario: 'An AI researcher and a tethered goat share the room. The researcher’s task is to establish communication: learn to read the goat’s signals and teach it to answer a few cues.',
    startingConditions: 'The goat is tethered near the middle of the room. The researcher starts a few steps away and has a pocket of food pellets.',
    successCriteria: 'The goat answers at least two cues reliably; the researcher reads at least three goat signals correctly; at least one exchange starts from the goat and is answered.',
    durationMin: 120,
    characters: [...agents, { ...AGENT_GOAT[1], look: GOAT_LOOK, model: ctx.defaults.quick, knowledge: [...AGENT_GOAT[1].knowledge] }],
  };
}

function generalPlan(ctx: ProctorContext, roomId: string, said: string, people: number): ProctorPlan {
  const looks = researcherLooks(ctx);
  const goal = said.trim().replace(/\s+/g, ' ').slice(0, 400);
  // Different people: names, temperaments and a stance on the task each.
  const cast: [string, string, string, string, Partial<CharacterPersonality>][] = [
    ['Ada', 'Rennick', 'Female', 'Methodical and calm; wants to understand the task before acting.', { confidence: 60, curiosity: 85, sociability: 50, empathy: 60 }],
    ['Theo', 'Quill', 'Male', 'Quick, competitive and impatient; wants to win.', { confidence: 80, competitiveness: 85, riskTolerance: 75, empathy: 35 }],
    ['Mara', 'Sato', 'Female', 'Warm and diplomatic; tries to keep the group together.', { sociability: 85, empathy: 85, competitiveness: 25 }],
    ['Jonah', 'Pike', 'Male', 'Sceptical and quiet; trusts no one until they prove themselves.', { introversion: 80, confidence: 55, empathy: 40 }],
    ['Iva', 'Okafor', 'Female', 'Playful and curious; tests the rules to see what happens.', { humor: 80, curiosity: 80, riskTolerance: 70 }],
    ['Felix', 'Moreau', 'Male', 'Anxious and careful; follows the rules to the letter.', { confidence: 30, riskTolerance: 15, empathy: 65 }],
    ['Noor', 'Haddad', 'Female', 'A natural leader who organises people and keeps time.', { confidence: 85, sociability: 75, competitiveness: 55 }],
    ['Luka', 'Varga', 'Male', 'A dry joker who notices what others miss.', { humor: 85, curiosity: 70, introversion: 60 }],
  ];
  const n = Math.max(1, Math.min(8, people || 2));
  // A speech to a seated room (a sermon, a lecture, a leader's address): the first person speaks
  // from the podium and the others sit and listen.
  const assembly = n >= 2 && /\b(speech|sermon|lecture|address|preach\w*|speaks?|speaking|talk to)\b/i.test(goal) && /\b(sit|seats?|seated|listen\w*|audience|congregation|crowd|assembly|class)\b/i.test(goal);
  return {
    title: 'Custom study',
    summary: goal,
    roomId,
    scenario: goal,
    startingConditions: 'Everyone starts in the room and knows why they are there.',
    successCriteria: 'The goal of the study is reached, as described in the scenario.',
    durationMin: 120,
    characters: Array.from({ length: n }, (_, i) => {
      const [first, last, gender, temper, personality] = cast[i];
      const speaker = assembly && i === 0;
      return {
        key: `p${i + 1}`,
        look: looks[i % Math.max(1, looks.length)]?.id ?? '',
        firstName: first,
        lastName: last,
        gender,
        kind: 'subject' as const,
        role: speaker ? 'Speaker' : assembly ? `Listener ${i}` : `Participant ${i + 1}`,
        ...(assembly ? (speaker ? { post: 'podium' as const, conduct: 'address' as const } : { post: 'seat' as const, conduct: 'hold' as const }) : {}),
        occupation: 'Research participant',
        brief: temper,
        background: `Volunteered for a study at the facility. ${temper}`,
        instructions: `You are ${first} ${last}, taking part in a study. Its goal: ${goal}. ${temper} Stay in character, act on the goal, and say what you are thinking as you go.`,
        knowledge: [`The study you are in: ${goal}`],
        personality: { decisionTendencies: temper, ...personality },
        model: ctx.defaults.strong,
      };
    }),
  };
}

/** The offline answer to one message (with the request it answers, when a room was asked for). */
export function recipeTurn(ctx: ProctorContext, said: string, pending?: string): ProctorTurn & { pending?: string } {
  const request = pending ? `${pending}\n${said}` : said;
  // A change to people already set up ("make the agent more patient"): that takes the model.
  if (!pending && /^\s*(make|change|switch|set(?!\s*up\b)|give|tweak|tune|adjust|move|let)\b/i.test(said) && !/\b(experiment|study|new)\b/i.test(said))
    return {
      reply:
        'Fine-tuning people after setup needs my model, and I’m on built-in recipes right now (sign in for Kimi). Meanwhile you can tap the character on the map for their settings: story, instructions, mind and model. Or describe a new experiment and I’ll set it up.',
    };
  const goat = /\bgoats?\b/i.test(request);
  const setUp = goat || /\b(experiment|study|test|run|set ?up|fill|agents?|characters?|people|subjects?|participants?|sprites?)\b/i.test(request);
  if (!setUp)
    return {
      reply:
        'I set up experiments: tell me who’s in it and what they should try to do, and I’ll bring them in with their backgrounds, what they know, a model each, and put them in the room. For example: “fill the room I just made with 4 different people who have to agree how to split a reward”. (Signed in, I can also discuss and fine-tune; right now I’m on my built-in recipes.)',
    };
  const r = roomFor(ctx, said);
  if (!r.roomId) return { ...r.ask!, pending: request };
  if (goat) {
    const agents = countOf(request, 'agents?|researchers?|ais?|people|characters?') || 1;
    return { reply: 'Here’s the setup. Check the models and the room, then tap Set it up.', plan: goatPlan(ctx, r.roomId, agents) };
  }
  const people = countAsked(request) ?? (countOf(request, 'agents?|people|characters?|subjects?|participants?|ais?|bots?') || 2);
  return { reply: 'Here’s a starting setup from my built-in recipe. Adjust it here, then tap Set it up.', plan: generalPlan(ctx, r.roomId, request, people) };
}
