/**
 * Proctor's mind: Kimi through the same signed-in relay the characters use (the key stays in the
 * Supabase function). Two passes, so a cast of any size fits Kimi's reply limits and arrives fast:
 *
 * 1. The roster: Proctor reads the conversation and the map (rooms, who is where, the Library's
 *    looks, the models) and answers with a short reply and, when setting people up, a roster:
 *    who, which sprite, which model, their part in one or two lines, and the experiment's outline.
 * 2. The profiles: one call per new person, all at once: their backstory, mission prompt (their
 *    AI's custom instructions), what they know, a secret, how they know the others, personality.
 *
 * Every answer is JSON, read and checked against the map (plan.ts) before it is shown. A reply that
 * isn't JSON or was cut off is asked for again once; a profile that still fails is written from
 * the roster's summary, so the setup never stalls. Without a model it uses the recipes.
 */
import { KIMI } from '@institute/ai';
import { KIMI_RELAY_URL, relayAvailable, relayHeaders } from '../cloud/cloud';
import { checkPlan, checkTune, countAsked, GOAT_LOOK, type PlanCharacter, type ProctorContext, type ProctorPlan, type ProctorTurn } from './plan';
import { recipeTurn } from './recipes';

export interface ChatLine {
  role: 'user' | 'proctor';
  text: string;
  /** A plan shown with this message, and whether it was carried out (and what it made). */
  plan?: ProctorPlan;
  applied?: boolean;
  experimentId?: string;
  characterIds?: string[];
}

/**
 * Proctor thinks with Kimi K3.1 Pro Highspeed, its deep-thinking pass switched off: a full roster in
 * about 6 s and each profile in about 6 s (the profiles are written at once). Measured against
 * K3.1 Pro on the same requests (23 to 29 s each, with thinking on over 100 s), the writing was as
 * good. The characters themselves keep the models chosen for them.
 */
export const PROCTOR_MODEL = KIMI.ambient;

/** One model call: the reply's text, why it stopped ('length' when cut off), whether it thought. */
export type Caller = (req: { system: string; user: string; maxTokens: number }) => Promise<{ text: string; finish?: string; thought?: boolean }>;

/**
 * The signed-in relay (Kimi), or null when it can't be used. `think: false` asks Kimi to answer
 * without its long thinking pass (the relay falls back to thinking for models that can't).
 */
export function relayCaller(model = PROCTOR_MODEL, think = false): Caller | null {
  if (!relayAvailable()) return null;
  return async ({ system, user, maxTokens }) => {
    const headers = await relayHeaders();
    if (!headers) throw new Error('Not signed in');
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), 120_000);
    try {
      const res = await fetch(KIMI_RELAY_URL, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ model, system, user, maxTokens, json: true, ...(think ? {} : { thinking: false }) }), signal: ac.signal });
      const data = (await res.json().catch(() => ({}))) as { text?: string; finish?: string; thought?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      return { text: data.text ?? '', finish: data.finish, thought: data.thought };
    } finally {
      clearTimeout(t);
    }
  };
}

/** Parse the first JSON object in a reply. */
export function parseJson(text: string): Record<string, unknown> | null {
  try {
    const o = JSON.parse(text);
    return o && typeof o === 'object' ? o : null;
  } catch {
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      const o = JSON.parse(m[0]);
      return o && typeof o === 'object' ? o : null;
    } catch {
      return null;
    }
  }
}

/** Ask, and ask once more if the answer isn't JSON or was cut off. */
async function askJson(call: Caller, system: string, user: string, maxTokens: number): Promise<Record<string, unknown>> {
  let r = await call({ system, user, maxTokens });
  let o = parseJson(r.text);
  if (o && r.finish !== 'length') return o;
  const why = r.finish === 'length' ? 'Your answer was cut off. Answer again, more briefly, as one complete JSON object.' : 'Your answer could not be read as JSON. Answer again with only the JSON object.';
  r = await call({ system, user: `${user}\n\n${why}`, maxTokens });
  o = parseJson(r.text);
  if (!o) throw new Error('Proctor’s answer could not be read');
  return o;
}

// ------------------------------------------------------------------ pass 1: the roster

export function systemPrompt(ctx: ProctorContext): string {
  return `You are Proctor, the research assistant of Artificial Kontrol, a facility that runs behavioural experiments with AI-driven characters on a map. You set experiments up for the Director: you choose the people (from the Library's looks), what each one is for, the model each one thinks with, and the room. From your roster the app writes each person's full profile (backstory, mission prompt, what they know) and carries everything out when the Director taps "Set it up".

Answer with ONE JSON object and nothing else:
{
  "reply": "what you say: plain and short (one or two sentences when there is a plan: the app shows the plan as a card)",
  "chips": ["only when you ask a question: its likely answers, short, for the Director to tap"],
  "plan": { when setting people up, see below },
  "tune": [ when changing people already on the map, see below ],
  "start": "an experiment id, when asked to start a run"
}

plan = {
  "title": "short name", "summary": "one sentence",
  "roomId": "id from rooms",
  "scenario": "what happens and what the participants are there to do (told to them when the run starts)",
  "startingConditions": "the situation at the start",
  "successCriteria": "observable, checkable criteria",
  "durationMin": 120,
  "startNow": false,
  "experimentId": "",
  "characters": [{
    "key": "short handle", "look": "look id",
    "firstName": "", "lastName": "", "gender": "Male|Female|Nonbinary", "age": 30,
    "kind": "subject|staff", "occupation": "",
    "role": "their part in this experiment",
    "brief": "one or two sentences: who they are, what they want or must do here, what makes them interesting",
    "model": {"providerId": "", "modelId": ""},
    "roomId": "only if this person goes in a different room",
    "post": "seat|podium|front|any (where they are for the run; leave out for people who move about)",
    "conduct": "free|hold|address",
    "hints": {"frame": "masculine|feminine", "skin": "light|medium|dark", "hair": "short|crew|side-part|long|bob|bun|curly|bald|ponytail|pompadour|messy|afro|braids", "hairColor": "black|brown|auburn|red|blonde|grey|white", "facialHair": "none|mustache|beard|stubble|goatee", "glasses": false},
    "keep": false
  }]
}

tune = [{ "characterId": "id from characters", "addInstructions"?: "added to the end of their mission prompt", "instructions"?: "a whole new mission prompt", "background"?: "", "model"?: {"providerId": "", "modelId": ""}, "addKnowledge"?: ["..."], "personality"?: {"confidence": 0-100, ...}, "moveToRoom"?: "room id", "post"?: "seat|podium|front|any|none", "conduct"?: "free|hold|address", "remove"?: true }]

Rules:
- Make the plan straight away once you know who takes part and what they should do. Fill gaps with good choices; the Director can change anything on the card. Ask one short question (with chips) only when you can't go on. No chips otherwise (no suggestions after a plan).
- Room: "this room" is the selected room, else the one in view; "the room I just made", "the new room" is the newest; a room named by the Director by its name. If no room is named, use the selected room, else the one in view, else the free room that suits the experiment best, and say which in the reply (the Director can change it on the card). A room another unfinished experiment (draft, running or paused) is using is busy: put a new experiment there only if the Director named it, otherwise choose a free room; if none is free, ask (chips: room names).
- People: exactly as many as asked. Use the Library's character sprites first (looks without "drawn"), a different one for each person, those with "used": 0 first. Looks marked "still" are posed and don't walk: only for people who stay in one place. The "drawn" facility looks are for facility staff and test subjects, or when the Library's sprites run out: they can be used for several people (give each different hints). Animals use their own look ("goat"); an animal never speaks.
- Keep the number of people within the room's "free" floor unless asked.
- Places and conduct: "free" people move about the room and talk in pairs (the default). An audience, congregation, jury, class or anyone told to sit and listen gets "post": "seat" (rooms[].furniture says how many seats a room has) and "conduct": "hold": they stay in their places, facing the front, and only listen (no pairing off). Whoever speaks to them (a leader, preacher, teacher, lecturer, host) gets "post": "podium" (or "front" when the room has no podium) and "conduct": "address": they speak to the whole room in parts through the run, and their brief must say what the speech is about and what it tries to do (never that nobody speaks). Someone told to stand somewhere and watch: "post": "any", "conduct": "hold".
- Models: the Director's choice if given. Otherwise defaults.strong for people who lead, reason or talk a lot, defaults.quick for animals, extras and simple roles (Pro only when the Director asks for it). Never ask for API keys and never invent them. If signedIn is false or no model is ready, say once that people use built-in behaviour until the Director signs in.
- Make it a real experiment: a clear task, something at stake, people who differ (goals, temperaments, what they know), and success criteria you could check by watching.
- durationMin is in simulated minutes (one passes in about a real second at normal speed); one conversation between two people takes several, so give 90 or more (120 to 240 for most runs) unless the Director names a length.
- "startNow": true only when the Director asks to start right away.
- Revising a plan that isn't set up yet: give the whole roster again; mark unchanged people "keep": true, and give changed people a new brief that says what changed.
- After a plan is set up: change those people with tune (by their ids in characters). To seat people or have someone speak in an experiment that is already set up (even while it runs), tune their "post" and "conduct" (as for a plan) instead of making a new plan. To change how someone behaves, use addInstructions (in the second person, a few sentences) and personality; "instructions" replaces their whole mission prompt, so use it only to rewrite it completely. To add people to that experiment, make a plan with its experimentId and only the new people.
- If the Director names someone who isn't in characters (or several could be meant), don't guess: say so and ask who they mean (chips: the likely names).
- New people get names nobody on the map has (first names too).
- Stay in the facility's tone: precise, calm, clinical, a little dry. No emoji.

Context:
${JSON.stringify(ctx)}`;
}

/** The conversation for the model: recent messages, plans in short form (full details aren't needed). */
export function transcript(lines: ChatLine[]): string {
  const recent = lines.slice(-14);
  const out: string[] = [];
  for (const l of recent) {
    if (l.role === 'user') out.push(`Director: ${l.text}`);
    else {
      out.push(`Proctor: ${l.text}`);
      if (l.plan) {
        const roster = l.plan.characters.map((c) => ({ key: c.key, name: `${c.firstName} ${c.lastName}`, look: c.look, role: c.role, model: c.model.modelId, brief: c.brief, ...(c.post ? { post: c.post } : {}), ...(c.conduct ? { conduct: c.conduct } : {}) }));
        out.push(
          l.applied
            ? `[Set up: "${l.plan.title}" in room ${l.plan.roomId}${l.experimentId ? `, experiment ${l.experimentId}` : ''}${l.characterIds?.length ? `, character ids ${l.characterIds.join(', ')}` : ''}]`
            : `[Proposed, not set up yet: ${JSON.stringify({ title: l.plan.title, roomId: l.plan.roomId, durationMin: l.plan.durationMin, experimentId: l.plan.experimentId, characters: roster })}]`,
        );
      }
    }
  }
  return `${out.join('\n')}\n\nAnswer the Director's last message with one JSON object.`;
}

/** Read the roster answer, checked against the context. */
export function readTurn(text: string | Record<string, unknown>, ctx: ProctorContext, opts: { prev?: ProctorPlan; want?: number | null; distinct?: boolean } = {}): ProctorTurn & { problems?: string[]; needsRoom?: boolean } {
  const o = typeof text === 'string' ? parseJson(text) : text;
  if (!o) return { reply: (typeof text === 'string' ? text.trim().slice(0, 1200) : '') || 'I didn’t catch that. Could you say it again?' };
  const turn: ProctorTurn & { problems?: string[]; needsRoom?: boolean } = { reply: typeof o.reply === 'string' ? o.reply.trim().slice(0, 1500) : '' };
  if (Array.isArray(o.chips)) turn.chips = o.chips.filter((c): c is string => typeof c === 'string' && !!c.trim()).map((c) => c.trim().slice(0, 60)).slice(0, 6);
  const checked = o.plan ? checkPlan(o.plan, ctx, opts) : null;
  if (checked) {
    turn.plan = checked.plan;
    if (checked.problems.length) turn.problems = checked.problems;
    // The reply names people as the roster did: use the names they ended up with.
    for (const [was, now] of checked.renamed) turn.reply = turn.reply.split(was).join(now);
    turn.needsRoom = checked.needsRoom;
  }
  const tune = checkTune(o.tune, ctx);
  if (tune.length) turn.tune = tune;
  const ex = typeof o.start === 'string' ? ctx.experiments.find((e) => e.id === o.start || e.name.toLowerCase() === String(o.start).toLowerCase()) : undefined;
  if (ex && (ex.status === 'draft' || ex.status === 'completed')) turn.start = ex.id;
  if (!turn.reply) turn.reply = turn.plan ? 'Here’s the setup.' : turn.tune ? 'Here are the changes.' : turn.start ? 'Ready to start.' : '…';
  // Tap-to-answer chips only answer a question Proctor asked (no suggestion chips).
  if (turn.chips && (turn.plan || turn.tune || turn.start || !turn.reply.includes('?'))) delete turn.chips;
  return turn;
}

// ------------------------------------------------------------------ pass 2: the profiles

export function profilePrompt(): string {
  return `You write the profile of one participant in a behavioural experiment run with AI-driven characters at the Artificial Kontrol facility. The character's own AI reads this profile: the instructions are their mission prompt, the knowledge is what they were told.

Answer with ONE JSON object and nothing else:
{
  "background": "who they are, 3 to 5 sentences in the third person: history, work, what shaped them, one telling detail",
  "instructions": "their mission prompt in the second person, 5 to 9 sentences: who they are in a line; why they are here and what they must try to do; what they know about the setup and the others; how they behave and talk; what they would never do; and to stay in character throughout. An animal acts and reacts only as that animal would (sounds, posture, movement, gaze), learns cues slowly through repetition and never uses words.",
  "knowledge": ["4 to 7 self-contained things they know or were told that help them act: accurate facts and methods from the real subject, the rules of the task, how success is judged"],
  "secret": "something only they know that matters here (a hidden goal, a lie, a fear), or an empty string",
  "relationships": [{"key": "another person's key", "note": "what this person knows or feels about them, one sentence", "familiarity": 0, "trust": 0, "friendship": 0, "rivalry": 0}],
  "personality": {"confidence": 0, "curiosity": 0, "introversion": 0, "sociability": 0, "empathy": 0, "humor": 0, "competitiveness": 0, "riskTolerance": 0, "decisionTendencies": "one sentence"},
  "responseStyle": "terse|conversational|expressive"
}
If thisPerson has a conduct: "hold" means they stay in their place for the whole run and listen (the instructions say so and what they listen for or hope to hear; they speak only if spoken to); "address" means they speak to the whole room from their place (the instructions give the speech's subject, aims, key points and how they deliver it, in their own voice). Personality and relationship values are 0 to 100. This person knows only their own brief: what the others want or hide is unknown to them (their knowledge must not include it), unless the brief says they know each other. Give relationships only then (strangers have none). Make this person distinct from the others. No emoji.`;
}

export function profileInput(plan: ProctorPlan, c: PlanCharacter, said: string, roomName: string): string {
  return JSON.stringify({
    experiment: { title: plan.title, summary: plan.summary, scenario: plan.scenario, startingConditions: plan.startingConditions, successCriteria: plan.successCriteria, room: roomName },
    // Only what anyone in the room could see of the others: their private goals stay theirs.
    everyone: plan.characters.filter((x) => x.key !== c.key).map((x) => ({ key: x.key, name: `${x.firstName} ${x.lastName}`, role: x.role, occupation: x.occupation, animal: x.look === GOAT_LOOK || undefined, speaks: x.conduct === 'address' || undefined })),
    thisPerson: { key: c.key, firstName: c.firstName, lastName: c.lastName, gender: c.gender, age: c.age, kind: c.kind, occupation: c.occupation, role: c.role, brief: c.brief, animal: c.look === GOAT_LOOK || undefined, post: c.post, conduct: c.conduct },
    directorAsked: said,
  });
}

/** A profile written from the roster alone (when the model can't be reached for it). */
export function plainProfile(plan: ProctorPlan, c: PlanCharacter): Pick<PlanCharacter, 'background' | 'instructions' | 'knowledge'> {
  const animal = c.look === GOAT_LOOK;
  return {
    background: c.background || c.brief || `${c.firstName} ${c.lastName}, ${c.occupation}.`,
    instructions:
      c.instructions ||
      (animal
        ? `You are ${c.firstName}, a goat. You never use words: you act and react only as a goat would. ${c.brief}`
        : `You are ${c.firstName} ${c.lastName}, ${c.occupation}, here as ${c.role}. ${c.brief} ${plan.scenario}${c.conduct === 'hold' ? ' You stay in your place for the whole run and listen.' : c.conduct === 'address' ? ' You speak to the whole room from your place.' : ''} Stay in character throughout.`),
    knowledge: c.knowledge.length ? c.knowledge : [plan.scenario, plan.successCriteria ? `Success means: ${plan.successCriteria}` : ''].filter(Boolean),
  };
}

/** Fill in each new person's profile from one call each, a few at a time. Returns who failed. */
export async function writeProfiles(call: Caller, plan: ProctorPlan, said: string, roomName: string, ctx: ProctorContext, progress?: (s: string) => void): Promise<string[]> {
  const todo = plan.characters.filter((c) => !c.instructions || !c.background);
  const failed: string[] = [];
  if (!todo.length) return failed;
  let done = 0;
  progress?.(todo.length === 1 ? 'Writing the profile…' : `Writing profiles 0/${todo.length}…`);
  const one = async (c: PlanCharacter) => {
    try {
      const o = await askJson(call, profilePrompt(), profileInput(plan, c, said, roomName), 1600);
      // Checked like any plan: this person as a one-person plan (looks and model kept as chosen).
      const checked = checkPlan({ characters: [{ ...c, ...o, key: c.key, look: c.look, model: c.model, relationships: undefined }], roomId: plan.roomId }, { ...ctx, characters: [], looks: ctx.looks.map((l) => ({ ...l, used: 0 })) });
      const p = checked?.plan.characters[0];
      if (p) {
        c.background = p.background || c.background;
        c.instructions = p.instructions || c.instructions;
        c.knowledge = p.knowledge.length ? p.knowledge : c.knowledge;
        c.secret = p.secret;
        c.personality = p.personality ?? c.personality;
        c.responseStyle = p.responseStyle ?? c.responseStyle;
      }
      // How they know the others (only people in this plan).
      const rels = Array.isArray(o.relationships) ? (o.relationships as unknown[]) : [];
      c.relationships = rels
        .filter((r): r is { key: string; note: string } => !!r && typeof (r as { key?: unknown }).key === 'string' && typeof (r as { note?: unknown }).note === 'string')
        .map((r) => {
          const x = r as unknown as Record<string, unknown>;
          const rel: NonNullable<PlanCharacter['relationships']>[number] = { key: String(x.key).toLowerCase(), note: String(x.note).slice(0, 300) };
          for (const k of ['trust', 'familiarity', 'friendship', 'rivalry'] as const) if (typeof x[k] === 'number' && Number.isFinite(x[k])) rel[k] = Math.max(0, Math.min(100, Math.round(x[k] as number)));
          return rel;
        })
        .filter((r) => r.key !== c.key && plan.characters.some((x) => x.key === r.key))
        .slice(0, 6);
    } catch {
      failed.push(c.firstName);
    }
    Object.assign(c, plainProfile(plan, c));
    done++;
    progress?.(todo.length === 1 ? 'Writing the profile…' : `Writing profiles ${done}/${todo.length}…`);
  };
  // Four at a time keeps within the relay's limits and still writes a cast of four at once.
  const queue = [...todo];
  await Promise.all(
    Array.from({ length: Math.min(4, queue.length) }, async () => {
      for (let c = queue.shift(); c; c = queue.shift()) await one(c);
    }),
  );
  return failed;
}

// ------------------------------------------------------------------ one turn

export type Answer = ProctorTurn & { problems?: string[]; needsRoom?: boolean; pending?: string; offline?: boolean; error?: string };

/**
 * Proctor's answer to the conversation so far. Signed in: Kimi (roster, then profiles). Otherwise
 * (or if Kimi fails): the built-in recipes, told what the earlier request was when this message
 * answers a question.
 */
export async function answer(lines: ChatLine[], ctx: ProctorContext, opts: { pending?: string; prev?: ProctorPlan; call?: Caller | null; progress?: (s: string) => void } = {}): Promise<Answer> {
  const last = lines[lines.length - 1]?.text ?? '';
  // How many people were asked for: in this message, or (when this message answers Proctor's
  // question, like a room's name) in the request before it.
  const lastProctor = [...lines].reverse().find((l) => l.role === 'proctor');
  const answering = !!lastProctor && !lastProctor.plan && last.length < 80;
  const earlier = [...lines].slice(0, -1).reverse().find((l) => l.role === 'user');
  const want = countAsked(last) ?? (answering && earlier ? countAsked(earlier.text) : null);
  // "4 different characters", "use the sprites": every person a different Library sprite.
  const distinct = lines.some((l) => l.role === 'user' && /\b(different|distinct|unique|varied|variety|library|sprites?)\b/i.test(l.text));
  const call = opts.call === undefined ? relayCaller() : opts.call;
  const offline = (error?: string): Answer => {
    const r = recipeTurn(ctx, last, opts.pending);
    const checked = r.plan ? checkPlan(r.plan, ctx, { want, distinct }) : null;
    return { ...r, ...(checked ? { plan: checked.plan, problems: checked.problems.length ? checked.problems : undefined, needsRoom: checked.needsRoom } : {}), offline: true, ...(error ? { error } : {}) };
  };
  if (!call) return offline();
  try {
    opts.progress?.('Thinking…');
    const o = await askJson(call, systemPrompt(ctx), transcript(lines), 2500);
    const turn: Answer = readTurn(o, ctx, { prev: opts.prev, want, distinct });
    if (turn.plan) {
      const room = ctx.rooms.find((r) => r.id === turn.plan!.roomId)?.name ?? 'the room';
      const said = lines.filter((l) => l.role === 'user').slice(-3).map((l) => l.text).join(' / ');
      const failed = await writeProfiles(call, turn.plan, said, room, ctx, opts.progress);
      if (failed.length) turn.problems = [...(turn.problems ?? []), `Couldn’t reach Kimi for ${failed.join(', ')}: ${failed.length === 1 ? 'that profile is' : 'those profiles are'} written from the roster (edit on the card)`];
    }
    return turn;
  } catch (e) {
    return offline((e as Error).message);
  }
}
