/**
 * Proctor's mind: Kimi through the same signed-in relay the characters use (the key stays in the
 * Supabase function). It answers in JSON: a short reply, optional answer chips, and a plan or
 * changes for the app to check and carry out. Without a model it falls back to the recipes.
 */
import { KIMI, RelayAdapter } from '@institute/ai';
import { KIMI_RELAY_URL, relayAvailable, relayHeaders } from '../cloud/cloud';
import { checkPlan, checkTune, type ProctorContext, type ProctorPlan, type ProctorTurn } from './plan';
import { recipeTurn } from './recipes';

export interface ChatLine {
  role: 'user' | 'proctor';
  text: string;
  /** A plan shown with this message, and whether it was carried out. */
  plan?: ProctorPlan;
  applied?: boolean;
}

export const PROCTOR_MODEL = KIMI.focus;

export function systemPrompt(ctx: ProctorContext): string {
  return `You are Proctor, the research assistant of Artificial Kontrol, a facility that runs behavioural experiments with AI-driven characters on a map. You help the Director set up experiments: you choose the participants (from the Library looks), write each one's background, instructions and briefing knowledge, choose the AI model each one thinks with, and choose the room. The app carries out your plan when the Director taps "Set it up".

Answer with ONE JSON object, nothing else:
{
  "reply": "what you say (plain, short; one or two sentences when you include a plan, because the app shows the plan as a card)",
  "chips": ["optional short answers the Director can tap", "..."],
  "plan": { optional, see below },
  "tune": [ optional changes to characters already on the map, see below ]
}

plan = {
  "title": "short name", "summary": "one sentence",
  "roomId": "id from rooms",
  "scenario": "what happens and the participants' task, told to them at the start",
  "startingConditions": "the situation at the start",
  "successCriteria": "observable, checkable criteria",
  "durationMin": 60,
  "characters": [{
    "key": "agent", "look": "look id from looks ('goat' for the goat)",
    "firstName": "", "lastName": "", "kind": "subject|staff", "role": "their role in this experiment",
    "occupation": "", "age": 30,
    "background": "their bio: who they are, 2-4 sentences",
    "instructions": "how they think and act in this experiment, in the second person (becomes their custom AI instructions)",
    "knowledge": ["4-8 concrete facts, methods and goals they are briefed with, each one self-contained"],
    "personality": {"confidence":0-100,"curiosity":0-100,"introversion":0-100,"sociability":0-100,"empathy":0-100,"humor":0-100,"competitiveness":0-100,"riskTolerance":0-100,"decisionTendencies":"one sentence"},
    "model": {"providerId": "", "modelId": ""},
    "responseStyle": "terse|conversational|expressive"
  }]
}

tune = [{ "characterId": "id from characters", "background"?: "", "instructions"?: "", "model"?: {"providerId":"","modelId":""}, "addKnowledge"?: ["..."], "personality"?: {...}, "moveToRoom"?: "room id" }]

Rules:
- Make a complete plan as soon as you know who takes part and what they should do. Pick sensible defaults instead of asking; the Director can change anything on the card. Ask a question only when a plan can't be made without it, one at a time, with chips. If there are several rooms and none was named or is being looked at, ask which room (chips: room names, and "The room I'm looking at" if lookingAt is set).
- Use only look ids, room ids, character ids and models from the context. Choose looks that suit each role (see each look's "who"); animals use their animal look ("goat").
- Models: give the character doing the hard thinking a strong model (defaults.strong) and animals or extras a quick one (defaults.quick), unless the Director asks otherwise. Never ask for API keys and never invent them: keys stay on the server. If signedIn is false or no model is ready, say once that characters use built-in behaviour until the Director signs in.
- Knowledge must be accurate and useful for the task: real findings and methods from the relevant science, the experiment's goal and how success is judged. Write it as things the character was told.
- An animal never speaks: its instructions say it acts and reacts only as that animal would (sounds, posture, movement, gaze), learns cue associations slowly through repetition, and never uses words.
- When the Director changes a plan that hasn't been set up yet, answer with the whole revised plan. After a plan is set up, adjust the characters with tune (by their ids in characters).
- Stay in the facility's tone: precise, calm, clinical, a little dry. No emoji.

Context:
${JSON.stringify(ctx)}`;
}

export function transcript(lines: ChatLine[]): string {
  const recent = lines.slice(-14);
  const out: string[] = [];
  for (const l of recent) {
    if (l.role === 'user') out.push(`Director: ${l.text}`);
    else {
      out.push(`Proctor: ${l.text}`);
      if (l.plan) out.push(l.applied ? `[Plan "${l.plan.title}" was set up.]` : `[Proposed plan, not set up yet: ${JSON.stringify(l.plan)}]`);
    }
  }
  return `${out.join('\n')}\n\nAnswer the Director's last message with one JSON object.`;
}

/** Read the model's answer: JSON (or the first {...} in it), checked against the context. */
export function readTurn(text: string, ctx: ProctorContext): ProctorTurn & { problems?: string[]; needsRoom?: boolean } {
  let o: Record<string, unknown> | null = null;
  try {
    o = JSON.parse(text);
  } catch {
    const m = text.match(/\{[\s\S]*\}/);
    if (m)
      try {
        o = JSON.parse(m[0]);
      } catch {
        /* not JSON */
      }
  }
  if (!o || typeof o !== 'object') return { reply: text.trim().slice(0, 1200) || 'I didn’t catch that. Could you say it again?' };
  const turn: ProctorTurn & { problems?: string[]; needsRoom?: boolean } = { reply: typeof o.reply === 'string' ? o.reply.trim().slice(0, 1500) : '' };
  if (Array.isArray(o.chips)) turn.chips = o.chips.filter((c): c is string => typeof c === 'string' && !!c.trim()).map((c) => c.trim().slice(0, 60)).slice(0, 6);
  const checked = o.plan ? checkPlan(o.plan, ctx) : null;
  if (checked) {
    turn.plan = checked.plan;
    if (checked.problems.length) turn.problems = checked.problems;
    turn.needsRoom = checked.needsRoom;
  }
  const tune = checkTune(o.tune, ctx);
  if (tune.length) turn.tune = tune;
  if (!turn.reply) turn.reply = turn.plan ? 'Here’s the setup.' : turn.tune ? 'Here are the changes.' : '…';
  return turn;
}

export type Answer = ProctorTurn & { problems?: string[]; needsRoom?: boolean; pending?: string; offline?: boolean; error?: string };

/**
 * Proctor's answer to the conversation so far. Signed in: Kimi. Otherwise (or if Kimi fails):
 * the built-in recipes, told what the earlier request was when this message answers a question.
 */
export async function answer(lines: ChatLine[], ctx: ProctorContext, pending?: string, opts: { call?: (system: string, user: string) => Promise<string> } = {}): Promise<Answer> {
  const last = lines[lines.length - 1]?.text ?? '';
  const call =
    opts.call ??
    (relayAvailable()
      ? async (system: string, user: string) => {
          const ac = new AbortController();
          const t = setTimeout(() => ac.abort(), 90_000);
          try {
            const r = await new RelayAdapter('kimi', KIMI_RELAY_URL, relayHeaders).call({ model: PROCTOR_MODEL, system, user, maxTokens: 3000, temperature: 0.4, json: true, signal: ac.signal });
            return r.text;
          } finally {
            clearTimeout(t);
          }
        }
      : null);
  if (call) {
    try {
      return readTurn(await call(systemPrompt(ctx), transcript(lines)), ctx);
    } catch (e) {
      const r = recipeTurn(ctx, last, pending);
      return { ...r, offline: true, error: (e as Error).message };
    }
  }
  return { ...recipeTurn(ctx, last, pending), offline: true };
}
