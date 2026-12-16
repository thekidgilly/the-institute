/**
 * Passing inner thoughts for thought bubbles: first-person, short, drawn from what the character
 * is doing, who is near, how they feel, their needs and personality, and the experiment they are
 * in. Local and deterministic for a given moment; clearly the character's head, not their mouth.
 */
import { hashString, Rng, type ThoughtContext } from '@institute/shared';

const EXPERIMENT_GENERAL = [
  'Why are they watching us so closely?',
  'Is this part of the test, or am I imagining it?',
  'I should look calm. They write down everything.',
  'What do they actually want to find out?',
  'Somebody is behind that glass. I can feel it.',
  'Just do what they say and it will be over.',
  'I wonder if the others were told something different.',
  'Count the minutes. It has to end soon.',
];
const EXPERIMENT_BY_CATEGORY: Record<string, string[]> = {
  social: ['Can I trust {other}?', 'Is {other} acting, or is this really them?', 'I need {other} on my side for this.', 'Say less. Listen more.'],
  trust: ['If I share first, will {other} do the same?', '{other} is hiding something. I know it.', 'Trust is the experiment. Of course it is.'],
  memory: ['That room again. Why does it feel familiar?', 'I remember this. Or I remember being told about it.', 'Was that yesterday, or a dream?'],
  stress: ['Breathe. In for four, out for four.', 'My hands will not stop shaking.', 'Do not let them see it.'],
  isolation: ['How long have I been in here?', 'Talking to myself is fine. Answering is not.', 'Quiet. Too quiet.'],
  cognitive: ['There is a pattern here. I just need to see it.', 'Think. What would a clever person do?', 'Wrong answer. Try another way.'],
  cooperation: ['We get further if we work together.', '{other} is pulling their weight. Good.', 'Somebody has to take the lead.'],
  competition: ['I am not losing to {other}.', 'Only one of us comes out ahead.', 'Watch {other}. Learn the tells.'],
};
const STAFF_EXPERIMENT = ['Record everything. Interpret later.', 'Their reactions are textbook so far.', 'Note the hesitation before answering.', 'This will look good in the report.', "Don't intervene. Let it play out."];
const DIRECTOR_EXPERIMENT = ['Exactly as predicted.', 'Push them a little further.', 'Interesting. That was not in the model.', 'Patience. The results come at the end.'];

const MOOD: Record<string, string[]> = {
  anxious: ['Something is wrong. I can feel it.', 'Stop thinking about it. Stop.', 'What if they never let us leave?'],
  afraid: ['Stay out of sight.', 'I heard something.', 'Do not panic. Not here.'],
  angry: ['Nobody listens down here.', 'I am done being polite.', 'One more word and I swear...'],
  sad: ['I miss home.', 'Does anyone up there remember me?', 'Just get through today.'],
  happy: ['Not a bad day, all things considered.', 'Maybe this place is not so bad.', 'I could get used to this.'],
  curious: ['What is behind that door?', 'There is more to this place than they say.', 'I want to see the Archive.'],
  bored: ['Same walls. Same light. Same day.', 'Even the clock seems slow down here.', 'I would kill for a window.'],
  calm: ['One thing at a time.', 'Steady.', 'Quiet for once.'],
  tired: ['I could sleep standing up.', 'Five more minutes.', 'My eyes are burning.'],
  suspicious: ['They are not telling us everything.', 'Who wrote these rules?', 'Keep an eye on the cameras.'],
};

const NEEDS = {
  hunger: ['I am starving.', 'When is the next meal?', 'Even the cafeteria stew sounds good right now.'],
  energy: ['I need to lie down.', 'So tired.', 'Bed. Now.'],
  social: ['I need someone to talk to.', 'It is lonely down here.', 'Where is everyone?'],
  comfort: ['This chair is killing me.', 'It is cold in here.', 'I would give anything for a proper pillow.'],
};

/** Listening to someone address the room ({speaker}). */
const HEARING = [
  'Listen. {speaker} chose every word of this.',
  'Where is {speaker} going with this?',
  'Remember this part.',
  'Does everyone here believe it?',
  '{speaker} is looking right at me.',
  'Sit still. Hear it out.',
  'That is not what we were told before.',
  'I want to believe {speaker}.',
];

const NEAR_LIKE = ['Good, {other} is here.', '{other} always makes this easier.', 'I should check on {other}.'];
const NEAR_DISLIKE = ['Not {other} again.', 'Keep your distance, {other}.', 'Why is {other} always around?'];
const NEAR_STRANGER = ['Who is that?', 'I have not met {other} yet.', '{other}. New face.'];

const ACTIVITY: Record<string, string[]> = {
  eat: ['Not bad today.', 'Slowly. Make it last.'],
  sleep: ['...', 'Dreaming of the surface.'],
  work: ['Focus. Finish this.', 'Almost done.', 'Where did I put that file?'],
  read: ['One more chapter.', 'Someone tore out the last pages.'],
  rest: ['Just a minute to myself.', 'Peace and quiet.'],
  socialize: ['What should I say?', 'Small talk. I can do small talk.'],
  observe: ['Watch and learn.', 'Interesting.'],
  investigate: ['What happened here?', 'There must be a clue.'],
};

function pick<T>(rng: Rng, list: T[]): T {
  return list[Math.floor(rng.next() * list.length) % list.length];
}

const firstName = (n: string) => n.split(' ').filter((w) => !/^(Dr\.|Sgt\.|Mr\.|Ms\.|Mrs\.)$/.test(w))[0] ?? n;

export function localThought(ctx: ThoughtContext, seed = 1971): string | null {
  const rng = new Rng(hashString(`${ctx.id}:${Math.floor(ctx.simMinutes)}:${seed}:thought`));
  const others = ctx.nearby;
  const other = others.length ? others[Math.floor(rng.next() * others.length)] : undefined;
  const fill = (t: string) => t.replace(/\{other\}/g, other ? firstName(other.name) : 'them');
  const pool: { w: number; lines: string[] }[] = [];

  if (ctx.experiment) {
    const cat = ctx.experiment.category.toLowerCase();
    const byCat = Object.entries(EXPERIMENT_BY_CATEGORY).find(([k]) => cat.includes(k))?.[1] ?? [];
    const general = ctx.kind === 'director' ? DIRECTOR_EXPERIMENT : ctx.kind === 'staff' ? STAFF_EXPERIMENT : EXPERIMENT_GENERAL;
    pool.push({ w: 3, lines: general });
    if (byCat.length && (other || !byCat.every((l) => l.includes('{other}')))) pool.push({ w: 3, lines: other ? byCat : byCat.filter((l) => !l.includes('{other}')) });
    // (Only a short role reads as a thought: Proctor's roles are often a whole sentence.)
    const role = ctx.experiment.role.trim().replace(/[.!]+$/, '');
    if (role && role.split(/\s+/).length <= 3) pool.push({ w: 1, lines: [`I am the ${role.toLowerCase()} here. Act like it.`, `They made me the ${role.toLowerCase()}. Why me?`] });
    if (ctx.experiment.minutesIn > 30) pool.push({ w: 1, lines: ['How much longer is this going to take?', 'They must have enough by now.'] });
  }
  const mood = MOOD[ctx.mood];
  if (mood) pool.push({ w: ctx.stress > 60 ? 3 : 2, lines: mood });
  const n = ctx.needs;
  if (n.hunger < 30) pool.push({ w: 3, lines: NEEDS.hunger });
  if (n.energy < 25) pool.push({ w: 3, lines: NEEDS.energy });
  if (n.social < 25) pool.push({ w: 2, lines: NEEDS.social });
  if (n.comfort < 25) pool.push({ w: 1, lines: NEEDS.comfort });
  if (other) {
    if (other.affinity > 25) pool.push({ w: 2, lines: NEAR_LIKE });
    else if (other.affinity < -15) pool.push({ w: 2, lines: NEAR_DISLIKE });
    else if (other.affinity === 0) pool.push({ w: 1, lines: NEAR_STRANGER });
  }
  if (ctx.hearing) pool.push({ w: 6, lines: HEARING.map((l) => l.replace(/\{speaker\}/g, firstName(ctx.hearing!))) });
  // (Resting in a seat through a speech isn't "a minute to myself".)
  const act = ctx.hearing ? undefined : Object.entries(ACTIVITY).find(([k]) => ctx.activity.toLowerCase().startsWith(k));
  if (act) pool.push({ w: 1, lines: act[1] });
  if (ctx.event) pool.push({ w: 3, lines: [`${ctx.event}? What now?`, 'Did everyone hear that?', 'This is not a drill. Is it?'] });
  if (ctx.reason && ctx.reason.length < 60) pool.push({ w: 1, lines: [`${ctx.reason}.`] });
  if (ctx.personality.curiosity > 70) pool.push({ w: 1, lines: ['I want to know how this place really works.'] });
  if (ctx.personality.humor > 70) pool.push({ w: 1, lines: ['At least the view is... no, there is no view.'] });
  if (!pool.length) return null;
  const total = pool.reduce((a, p) => a + p.w, 0);
  let r = rng.next() * total;
  for (const p of pool) {
    r -= p.w;
    if (r <= 0) return fill(pick(rng, p.lines));
  }
  return fill(pick(rng, pool[0].lines));
}
