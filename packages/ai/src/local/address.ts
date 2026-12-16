/**
 * LOCAL BEHAVIOUR for a speech to a room (when no model is at hand): a few plain lines in the
 * speaker's register, built from who they are and the situation, varied by part. Labelled local.
 */
import { hashString, Rng, type AddressContext, type AddressResult } from '@institute/shared';

const OPEN = {
  rite: ['Be still, all of you. Look to me.', 'We gather because we were called. Hear it.', 'Silence. The hall is listening, and so am I.'],
  teach: ['Good. Settle in; we have a lot to get through.', 'Eyes up here, please. Let us begin.', 'Thank you all for being here. We start now.'],
  plain: ['Thank you for coming. Please listen.', 'I will keep this short. Hear me out.', 'Settle, everyone. There is something you need to know.'],
};
const MIDDLE = {
  rite: ['What you are given here, you keep. What you are told, you carry.', 'Each of you was chosen. Not one seat in this hall is empty by chance.', 'Do not look to the one beside you. Look to the eye above us.', 'Doubt is a door. Tonight we close it.'],
  teach: ['Remember the question, not just the answer.', 'Write nothing down; just notice what you feel when I say it.', 'You will be asked about this later. Not by me.', 'Look around. Every one of you is part of the result.'],
  plain: ['What happens in this room stays with each of you.', 'You were each chosen for a reason. You will learn it soon.', 'Nothing is required of you but attention.', 'When I finish, stay where you are.'],
};
const CLOSE = {
  rite: ['Sit with that. We are not finished.', 'Hold it close. I will speak again.', 'Remain. The rite is not yet done.'],
  teach: ['Think on that; I will come back to it.', 'That is the first part. Stay with me.', 'Hold that thought. There is more.'],
  plain: ['That is all for now. Stay seated.', 'I will say more in a moment.', 'Think on that.'],
};

function register(ctx: AddressContext): keyof typeof OPEN {
  const who = `${ctx.speaker.self.occupation} ${ctx.speaker.self.ai.customInstructions} ${ctx.scenario ?? ''}`.toLowerCase();
  if (/priest|cult|leader|rite|ritual|ceremon|prophet|preach|sermon|temple|congregat|acolyte/.test(who)) return 'rite';
  if (/teach|lectur|professor|class|lesson|student|instructor|doctor|scien|research/.test(who)) return 'teach';
  return 'plain';
}

export function localAddress(ctx: AddressContext, seed = 1971): AddressResult {
  const rng = new Rng(hashString(`${ctx.speaker.self.id}:${ctx.part}:${seed}`));
  const r = register(ctx);
  const pick = (xs: string[]) => xs[rng.int(0, xs.length - 1)];
  const said = new Set(ctx.earlier);
  const fresh = (xs: string[]) => {
    const left = xs.filter((x) => !said.has(x));
    return pick(left.length ? left : xs);
  };
  const lines = [ctx.part === 1 ? fresh(OPEN[r]) : fresh(MIDDLE[r]), fresh(MIDDLE[r]), fresh(CLOSE[r])].filter((l, i, a) => a.indexOf(l) === i);
  const name = ctx.speaker.self.name.split(' ')[0];
  return { lines, summary: ctx.part === 1 ? `${name} opened the address.` : `${name} went on speaking to the room.`, source: 'local' };
}
