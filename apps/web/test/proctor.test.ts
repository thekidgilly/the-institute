/**
 * Proctor: a request becomes a checked plan (participants from the Library, a model each, what they
 * know, the room), and the plan becomes characters in the room, their briefings and a saved
 * experiment that can be started. Plans from the model are made safe before they are shown.
 */
import { describe, expect, it } from 'vitest';
import { LocalBrain } from '@institute/ai';
import { createBlankWorld, type AIProvider, type CharacterDraft } from '@institute/shared';
import { applyDirectorCommand, Simulation } from '@institute/sim';
import { buildContext, checkPlan, countAsked, findRoom, GOAT_LOOK, runPlan, runTune, spots, type LookInfo, type ProctorPlan } from '../src/proctor/plan';
import { recipeTurn } from '../src/proctor/recipes';
import { answer, profileInput, readTurn, systemPrompt, transcript, type Caller, type ChatLine } from '../src/proctor/brain';

const PROVIDERS: AIProvider[] = [
  { id: 'local', name: 'Local', kind: 'local', configured: true, models: [{ id: 'local', providerId: 'local', name: 'Rule-based', inputCostPerMTok: 0, outputCostPerMTok: 0 }] },
  {
    id: 'kimi',
    name: 'Kimi',
    kind: 'kimi',
    configured: true,
    models: ['auto', 'kimi-k3.1-pro', 'kimi-k3.1-pro-highspeed', 'kimi-k3'].map((id) => ({ id, providerId: 'kimi', name: id, inputCostPerMTok: 0, outputCostPerMTok: 0 })),
  },
];
const look = (id: string, firstName: string, extra: Partial<LookInfo> = {}): LookInfo => ({ id, label: id, pack: 'Temple', draft: { kind: 'subject', firstName, lastName: 'Doe', appearance: { look: id } as CharacterDraft['appearance'] }, ...extra });
const LOOKS: LookInfo[] = [look('rt-discoverer-1', 'Iris'), look('rt-discoverer-2', 'Bram')];
/** As in the app: the facility's drawn looks first, then the Library's sprites (one posed). */
const LIBRARY: LookInfo[] = [
  { id: 'facility-researcher', label: 'Facility staff', pack: 'Facility', drawn: true, draft: { kind: 'staff', occupation: 'Researcher', appearance: { hairStyle: 'bun' } as CharacterDraft['appearance'] } },
  { id: 'facility-subject', label: 'Facility subject', pack: 'Facility', drawn: true, draft: { kind: 'subject', occupation: 'Test subject', appearance: { hairStyle: 'crew' } as CharacterDraft['appearance'] } },
  look('rt-cultist-1', 'Ash'),
  look('rt-cultist-2', 'Bea'),
  look('rt-cultist-3', 'Cal'),
  look('rt-cultist-4', 'Dee'),
  look('rt-cultist-5', 'Eve'),
  look('rt-seated-1', 'Fay', { still: true }),
  { ...look('rt-ghost', 'Shade'), draft: { kind: 'subject', firstName: 'Shade', occupation: 'Summoned spirit', appearance: { look: 'rt-ghost' } as CharacterDraft['appearance'] } },
];

function world(rooms: number) {
  const sim = new Simulation(createBlankWorld(5), { fallback: new LocalBrain(5), brain: new LocalBrain(5), now: () => '2026-12-15T00:00:00.000Z' });
  for (let i = 0; i < rooms; i++) {
    const r = applyDirectorCommand(sim, { type: 'editFacility', edit: { op: 'buildRoom', template: 'empty', x: 100 + i * 14, y: 100, w: 12, h: 10, manualWalls: true, furnish: false, name: `Lab ${i + 1}` } }, true);
    expect(r.ok).toBe(true);
  }
  return sim;
}
const ctxOf = (sim: Simulation, o: { lookingAt?: string; selected?: string; looks?: LookInfo[] } = {}) => buildContext(sim.world as never, PROVIDERS, o.looks ?? LOOKS, { signedIn: true, lookingAt: o.lookingAt, selected: o.selected });
const runner = (sim: Simulation) => async (cmd: Parameters<typeof applyDirectorCommand>[1]) => applyDirectorCommand(sim, cmd, true);
const roomId = (sim: Simulation, name: string) => sim.world.facility.rooms.find((r) => r.name === name)!.id;

/** A stand-in for Kimi: the roster call answers `roster`, each profile call a profile for that person. */
function kimi(roster: object, profile?: (who: { firstName: string; key: string }, input: Record<string, unknown>) => object) {
  const asked: { system: string; user: string }[] = [];
  const call: Caller = async (req) => {
    asked.push(req);
    if (req.system.startsWith('You write the profile')) {
      const input = JSON.parse(req.user) as { thisPerson: { firstName: string; key: string } } & Record<string, unknown>;
      const p = input.thisPerson;
      return { text: JSON.stringify(profile?.(p, input) ?? { background: `${p.firstName} grew up by the sea.`, instructions: `You are ${p.firstName}. Get the biggest share you can.`, knowledge: ['The money is $10,000.', 'All must agree.'], secret: `${p.firstName} owes money.` }) };
    }
    return { text: JSON.stringify(roster) };
  };
  return { call, asked };
}
const person = (key: string, firstName: string, look: string, more: object = {}) => ({ key, firstName, lastName: 'Stone', look, role: 'Participant', brief: `${firstName} wants a fair deal.`, model: { providerId: 'kimi', modelId: 'kimi-k3.1-pro' }, ...more });

describe('Proctor', () => {
  it('asks which room when there are several and none was named', () => {
    const sim = world(2);
    const t = recipeTurn(ctxOf(sim), 'I want an AI agent and a goat in the room; the agent has to establish communication');
    expect(t.plan).toBeUndefined();
    expect(t.chips).toEqual(['The room I just made', 'Lab 1', 'Lab 2']);
    expect(t.pending).toContain('goat');
    // The answer, with the request remembered.
    const t2 = recipeTurn(ctxOf(sim), 'Lab 1', t.pending);
    expect(t2.plan?.roomId).toBe(roomId(sim, 'Lab 1'));
    expect(recipeTurn(ctxOf(sim), 'The room I just made', t.pending).plan?.roomId).toBe(roomId(sim, 'Lab 2'));
  });

  it('finds the room the Director means, and how many people they want', () => {
    const sim = world(3);
    const ctx = ctxOf(sim, { lookingAt: roomId(sim, 'Lab 1') });
    expect(findRoom(ctx, 'fill the room I just made')).toBe(roomId(sim, 'Lab 3'));
    expect(findRoom(ctx, 'put them in this room')).toBe(roomId(sim, 'Lab 1'));
    expect(findRoom(ctxOf(sim, { lookingAt: roomId(sim, 'Lab 1'), selected: roomId(sim, 'Lab 2') }), 'in here')).toBe(roomId(sim, 'Lab 2'));
    expect(findRoom(ctx, 'two guards in lab 2')).toBe(roomId(sim, 'Lab 2'));
    expect(findRoom(ctx, 'a goat study')).toBeNull();
    expect(countAsked('Fill the room I just made with 4 different character sprites')).toBe(4);
    expect(countAsked('three thieves plan a heist')).toBe(3);
    expect(countAsked('a pair of guards')).toBe(2);
    expect(countAsked('Make Theo calmer')).toBeNull();
  });

  it('sets up an agent and a goat in the room, briefed, each with a model, as a startable experiment', async () => {
    const sim = world(1);
    const lab = sim.world.facility.rooms.find((r) => r.name === 'Lab 1')!;
    const t = recipeTurn(ctxOf(sim), 'Running an experiment: an AI agent and a goat, the agent must establish communication');
    const plan = t.plan!;
    expect(plan.roomId).toBe(lab.id);
    expect(plan.characters.map((c) => c.look)).toEqual(['rt-discoverer-1', GOAT_LOOK]);
    expect(plan.characters[0].model).toEqual({ providerId: 'kimi', modelId: 'kimi-k3.1-pro-highspeed' });
    expect(plan.characters[1].model).toEqual({ providerId: 'kimi', modelId: 'kimi-k3.1-pro-highspeed' });

    const seen: string[] = [];
    const out = await runPlan(plan, sim.world as never, LOOKS, runner(sim), (s) => seen.push(s.map((x) => x.state[0]).join('')));
    expect(out.error ?? 'ok').toBe('ok');
    expect(seen[seen.length - 1]).toMatch(/^d+$/);
    const [agent, goat] = out.characterIds.map((id) => sim.character(id)!);
    // In the room, inside its walls.
    for (const c of [agent, goat]) expect(sim.world.facility.floors[0].areas[sim.grid.idx(c.position.x, c.position.y)]).toBe(lab.id);
    expect(goat.species).toBe('goat');
    expect(goat.leashAnchor).toEqual(goat.position);
    expect(agent.appearance.look).toBe('rt-discoverer-1');
    // Participants wait in place until the run starts.
    expect(agent.autonomy).toBe('frozen');
    expect(agent.ai).toMatchObject({ providerId: 'kimi', modelId: 'kimi-k3.1-pro-highspeed' });
    expect(agent.ai.customInstructions).toMatch(/communication/);
    expect(goat.ai.customInstructions).toMatch(/never use words/);
    const briefed = (id: string) => sim.world.memories.filter((m) => m.characterId === id && m.tags.includes('briefing')).length;
    expect(briefed(agent.id)).toBe(plan.characters[0].knowledge.length);
    expect(briefed(goat.id)).toBe(plan.characters[1].knowledge.length);
    // The briefings don't each fill the incident log.
    expect(sim.world.incidents.filter((i) => i.summary.startsWith('Added a memory')).length).toBe(0);
    const ex = sim.world.experiments.find((e) => e.id === out.experimentId)!;
    expect(ex).toMatchObject({ name: 'Goat communication', roomId: lab.id, status: 'draft' });
    expect(ex.participants.map((p) => p.modelId)).toEqual(['kimi-k3.1-pro-highspeed', 'kimi-k3.1-pro-highspeed']);
    expect(applyDirectorCommand(sim, { type: 'startExperiment', id: ex.id }, true).ok).toBe(true);
  });

  it('makes a model’s plan safe: unknown looks, models and rooms are replaced', () => {
    const sim = world(2);
    const lab2 = sim.world.facility.rooms.find((r) => r.name === 'Lab 2')!;
    const ctx = ctxOf(sim);
    const t = readTurn(
      'Sure! ```json\n' +
        JSON.stringify({
          reply: 'Done.',
          chips: ['Make them argue', 'Start now'],
          plan: {
            title: 'T',
            roomId: 'Lab 2',
            characters: [
              { key: 'a', look: 'wizard-99', firstName: 'A', model: { providerId: 'openai', modelId: 'gpt-9' }, knowledge: ['x', 7, ''] },
              { key: 'a', look: 'goat', firstName: 'G' },
            ],
          },
        }) +
        '\n```',
      ctx,
    );
    expect(t.plan!.roomId).toBe(lab2.id);
    expect(t.plan!.characters[0].look).toBe('rt-discoverer-1');
    expect(t.plan!.characters[0].model.modelId).toBe('kimi-k3.1-pro-highspeed');
    expect(t.plan!.characters[0].knowledge).toEqual(['x']);
    expect(t.plan!.characters[1].key).not.toBe('a');
    // What was put right quietly (the look) isn't listed; what the Director should know is.
    expect(t.problems).toEqual([expect.stringMatching(/gpt-9/)]);
    // No suggestion chips with a plan.
    expect(t.chips).toBeUndefined();
    // No room at all, several rooms: the card asks for one.
    expect(checkPlan({ characters: [{ look: 'goat' }] }, ctx)!.needsRoom).toBe(true);
    // The conversation shows unapplied plans in full so the model can revise them.
    expect(transcript([{ role: 'proctor', text: 'Here', plan: t.plan }])).toContain('"title":"T"');
  });

  it('gives each of “4 different characters” their own Library sprite, and keeps sprites already on the map for later', () => {
    const sim = world(1);
    const ctx = ctxOf(sim, { looks: LIBRARY });
    const lab = roomId(sim, 'Lab 1');
    // The model put everyone in the facility's drawn look, and one in a seated pose.
    const raw = { roomId: lab, characters: [person('a', 'Ann', 'facility-subject'), person('b', 'Bob', 'facility-subject'), person('c', 'Cy', 'rt-seated-1'), person('d', 'Di', 'facility-researcher')] };
    const out = checkPlan(raw, ctx, { want: 4, distinct: true })!;
    const used = out.plan.characters.map((c) => c.look);
    expect(new Set(used).size).toBe(4);
    expect(used.every((l) => l.startsWith('rt-cultist-'))).toBe(true);
    expect(out.problems).toEqual([]);
    // One more person later: not a sprite someone on the map already wears.
    const map = new Map<string, number>([['rt-cultist-1', 1], ['rt-cultist-2', 1], ['rt-cultist-3', 1], ['rt-cultist-4', 1]]);
    const later = checkPlan({ roomId: lab, characters: [person('m', 'Mo', 'rt-cultist-4', { role: 'Mediator' })] }, { ...ctx, looks: ctx.looks.map((l) => ({ ...l, used: map.get(l.id) ?? 0 })) })!;
    expect(later.plan.characters[0].look).toBe('rt-cultist-5');
    // A jury of seven: no juror is a ghost; once the Library's people run out, drawn looks (each
    // drawn differently); the ghost of the story keeps the spirit's sprite.
    const jurors = Array.from({ length: 7 }, (_, i) => person(`j${i}`, `Juror${i}`, i === 0 ? 'rt-ghost' : 'rt-cultist-1', { role: 'Juror' }));
    const jury = checkPlan({ roomId: lab, characters: [...jurors, person('g', 'Gil', 'rt-cultist-2', { role: 'Ghost haunting the jury room' })] }, ctx, { distinct: true })!.plan.characters;
    expect(jury.slice(0, 7).some((c) => c.look === 'rt-ghost')).toBe(false);
    expect(jury.slice(0, 7).filter((c) => c.look.startsWith('rt-cultist-')).length).toBe(5);
    expect(jury.slice(5, 7).every((c) => c.look === 'facility-subject')).toBe(true);
    expect(jury[7].look).toBe('rt-ghost');
    // Asked for 4, given 3: the Director is told.
    expect(checkPlan({ ...raw, characters: raw.characters.slice(0, 3) }, ctx, { want: 4 })!.problems).toEqual([expect.stringMatching(/asked for 4/)]);
  });

  it('when every Library sprite is worn, “different” people get sprites from other rooms, others drawn looks', async () => {
    const sim = world(2);
    const ctx0 = ctxOf(sim, { looks: LIBRARY });
    const five = checkPlan({ roomId: roomId(sim, 'Lab 1'), characters: ['a', 'b', 'c', 'd', 'e'].map((k) => person(k, k.toUpperCase() + 'nn', 'rt-cultist-1')) }, ctx0, { distinct: true })!.plan;
    expect((await runPlan(five, sim.world as never, LIBRARY, runner(sim), () => {})).error ?? 'ok').toBe('ok');
    const ctx = ctxOf(sim, { looks: LIBRARY });
    const two = (distinct: boolean) => checkPlan({ roomId: roomId(sim, 'Lab 2'), characters: [person('x', 'Xia', 'facility-subject'), person('y', 'Yul', 'facility-subject')] }, ctx, { distinct })!.plan.characters.map((c) => c.look);
    const d = two(true);
    expect(d.every((l) => l.startsWith('rt-cultist-'))).toBe(true);
    expect(new Set(d).size).toBe(2);
    expect(two(false)).toEqual(['facility-subject', 'facility-subject']);
  });

  it('spreads people over the room’s floor', () => {
    const sim = world(1);
    const at = spots(sim.world as never, roomId(sim, 'Lab 1'), 4);
    expect(new Set(at.map((p) => `${p.x},${p.y}`)).size).toBe(4);
    let closest = Infinity;
    for (const a of at) for (const b of at) if (a !== b) closest = Math.min(closest, Math.hypot(a.x - b.x, a.y - b.y));
    expect(closest).toBeGreaterThanOrEqual(2);
    for (const p of at) expect(sim.world.facility.floors[0].areas[sim.grid.idx(p.x, p.y)]).toBe(roomId(sim, 'Lab 1'));
  });

  it('fills a room from Kimi: a roster, then each profile written on its own, private to that person', async () => {
    const sim = world(2);
    const ctx = ctxOf(sim, { looks: LIBRARY });
    const lab = roomId(sim, 'Lab 2');
    const roster = {
      reply: 'Four strangers split $10,000.',
      chips: ['Add a mediator'],
      plan: { title: 'The Split', summary: 'Agree a split', roomId: lab, scenario: 'Four strangers must agree how to split $10,000.', characters: [person('a', 'Ann', 'rt-cultist-1'), person('b', 'Bob', 'rt-cultist-2', { brief: 'Bob secretly plans to walk away with it all.' }), person('c', 'Cy', 'rt-cultist-3'), person('d', 'Di', 'rt-cultist-4')] },
    };
    const k = kimi(roster);
    const steps: string[] = [];
    const a = await answer([{ role: 'user', text: 'Fill the room I just made with 4 different characters who must split $10,000.' }], ctx, { call: k.call, progress: (s) => steps.push(s) });
    expect(a.offline).toBeUndefined();
    expect(a.chips).toBeUndefined();
    expect(a.plan!.characters.map((c) => c.firstName)).toEqual(['Ann', 'Bob', 'Cy', 'Di']);
    for (const c of a.plan!.characters) {
      expect(c.instructions).toBe(`You are ${c.firstName}. Get the biggest share you can.`);
      expect(c.secret).toBe(`${c.firstName} owes money.`);
      expect(c.knowledge.length).toBe(2);
    }
    expect(steps).toContain('Writing profiles 4/4…');
    // One roster call, then one call per person; nobody's profile call sees another's brief.
    expect(k.asked.length).toBe(5);
    const forAnn = k.asked.find((q) => q.user.includes('"firstName":"Ann"') && q.system.startsWith('You write the profile'))!;
    expect(forAnn.user).toContain('Bob Stone');
    expect(forAnn.user).not.toContain('walk away');
    expect(profileInput(a.plan!, a.plan!.characters[0], 'x', 'Lab 2')).not.toContain('owes money');
    // Set up: four characters in Lab 2, each with their own sprite, mission prompt and secret.
    const out = await runPlan(a.plan!, sim.world as never, LIBRARY, runner(sim), () => {});
    expect(out.error ?? 'ok').toBe('ok');
    const made = out.characterIds.map((id) => sim.character(id)!);
    expect(new Set(made.map((c) => c.appearance.look)).size).toBe(4);
    for (const c of made) {
      expect(sim.world.facility.floors[0].areas[sim.grid.idx(c.position.x, c.position.y)]).toBe(lab);
      expect(c.ai.customInstructions).toMatch(/biggest share/);
      expect(sim.world.memories.some((m) => m.characterId === c.id && m.private && m.tags.includes('secret'))).toBe(true);
    }
  });

  it('falls back to the recipes when Kimi fails, and to a plain profile when one profile fails', async () => {
    const sim = world(1);
    const ctx = ctxOf(sim);
    const b = await answer([{ role: 'user', text: 'an AI agent and a goat, establish communication' }], ctx, { call: async () => { throw new Error('HTTP 503'); } });
    expect(b.offline).toBe(true);
    expect(b.plan?.title).toBe('Goat communication');
    // The roster arrives; Bram's profile call fails: his profile is written from the roster.
    const roster = { reply: 'Set.', plan: { title: 'Goat talk', roomId: ctx.rooms[0].id, characters: [{ key: 'agent', look: 'rt-discoverer-2', firstName: 'Bram', brief: 'Establish a signal with the goat.' }, { key: 'goat', look: 'goat', firstName: 'Nan' }] } };
    const k = kimi(roster);
    const flaky: Caller = async (req) => {
      if (req.user.includes('"firstName":"Bram"')) throw new Error('HTTP 502');
      return k.call(req);
    };
    const c = await answer([{ role: 'user', text: 'agent and goat' }], ctx, { call: flaky });
    expect(c.offline).toBeUndefined();
    expect(c.plan!.characters[0].instructions).toMatch(/Establish a signal/);
    expect(c.plan!.characters[1].model.modelId).toBe('kimi-k3.1-pro-highspeed');
    expect(c.problems).toEqual([expect.stringMatching(/Couldn’t reach Kimi for Bram/)]);
    // The prompt stays well inside the relay's limit.
    expect(systemPrompt(ctx).length).toBeLessThan(30_000);
    // Offline, a change to people already set up doesn't start a new plan.
    expect(recipeTurn(ctx, 'make the agent more patient').plan).toBeUndefined();
  });

  it('adds people to an experiment already set up, and starts the run right away when asked', async () => {
    const sim = world(1);
    const ctx = ctxOf(sim, { looks: LIBRARY });
    const lab = roomId(sim, 'Lab 1');
    const first = (await answer([{ role: 'user', text: 'Two strangers in Lab 1 negotiate a split.' }], ctx, { call: kimi({ reply: 'Set.', plan: { title: 'Split', roomId: lab, characters: [person('a', 'Ann', 'rt-cultist-1'), person('b', 'Bob', 'rt-cultist-2')] } }).call })).plan!;
    const made = await runPlan(first, sim.world as never, LIBRARY, runner(sim), () => {});
    const lines: ChatLine[] = [
      { role: 'user', text: 'Four strangers in Lab 1 negotiate a split.' },
      { role: 'proctor', text: 'Set.', plan: first, applied: true, experimentId: made.experimentId, characterIds: made.characterIds },
      { role: 'user', text: 'Add a mediator to that experiment and start it.' },
    ];
    // The model reuses a first name already on the map and the first person's sprite.
    const more = { reply: 'Adding Ann Stone as mediator.', plan: { title: 'Split', roomId: lab, experimentId: made.experimentId, startNow: true, characters: [person('m', 'Ann', 'rt-cultist-1', { role: 'Mediator', gender: 'female' })] } };
    const a = await answer(lines, ctxOf(sim, { looks: LIBRARY }), { call: kimi(more).call });
    // Only the new person: no "you asked for 4" from the first message.
    expect(a.problems).toBeUndefined();
    const m = a.plan!.characters[0];
    expect(m.firstName).not.toBe('Ann');
    expect(a.reply).toBe(`Adding ${m.firstName} Stone as mediator.`);
    expect(m.look).not.toMatch(/rt-cultist-[12]$/);
    const out = await runPlan(a.plan!, sim.world as never, LIBRARY, runner(sim), () => {});
    expect(out.error ?? 'ok').toBe('ok');
    expect(out.started).toBe(true);
    const ex = sim.world.experiments.find((e) => e.id === made.experimentId)!;
    expect(ex.participants.length).toBe(3);
    expect(ex.status).toBe('running');
    expect(sim.world.experiments.length).toBe(1);
  });

  it('tunes characters already on the map: an added instruction, model, knowledge, room; the run keeps the new model', async () => {
    const sim = world(2);
    const out = await runPlan(recipeTurn(ctxOf(sim), 'agent and goat in Lab 1').plan!, sim.world as never, LOOKS, runner(sim), () => {});
    const id = out.characterIds[0];
    const before = sim.character(id)!.ai.customInstructions;
    const lab2 = roomId(sim, 'Lab 2');
    const turn = readTurn(
      JSON.stringify({
        reply: 'Done. Want anything else?',
        chips: ['Start the run'],
        tune: [{ characterId: id, addInstructions: 'Be more patient with the goat.', model: { providerId: 'kimi', modelId: 'kimi-k3.1-pro-highspeed' }, addKnowledge: ['Goats like hay.'], moveToRoom: 'Lab 2' }, { characterId: 'nobody', instructions: 'x' }],
      }),
      ctxOf(sim),
    );
    expect(turn.chips).toBeUndefined();
    const ops = turn.tune!;
    expect(ops.length).toBe(1);
    expect((await runTune(ops, sim.world as never, runner(sim))).ok).toBe(true);
    const c = sim.character(id)!;
    // The mission prompt is kept, with the change added at the end.
    expect(c.ai.customInstructions).toBe(`${before.trim()}\n\nBe more patient with the goat.`);
    expect(c.ai.modelId).toBe('kimi-k3.1-pro-highspeed');
    expect(sim.world.memories.some((m) => m.characterId === id && m.content === 'Goats like hay.')).toBe(true);
    expect(sim.world.facility.floors[0].areas[sim.grid.idx(c.position.x, c.position.y)]).toBe(lab2);
    // The experiment's roster has the new model, so starting the run doesn't put the old one back.
    expect(applyDirectorCommand(sim, { type: 'startExperiment', id: out.experimentId! }, true).ok).toBe(true);
    expect(sim.character(id)!.ai.modelId).toBe('kimi-k3.1-pro-highspeed');
    // A whole new prompt replaces it.
    await runTune(readTurn(JSON.stringify({ reply: 'ok', tune: [{ characterId: out.characterIds[1], instructions: 'You are a goat. Bleat.' }] }), ctxOf(sim)).tune!, sim.world as never, runner(sim));
    expect(sim.character(out.characterIds[1])!.ai.customInstructions).toBe('You are a goat. Bleat.');
  });

  it('seats an audience and puts the speaker at the podium, and the run keeps them there', async () => {
    const sim = world(1);
    const lab = roomId(sim, 'Lab 1');
    const b = sim.world.facility.rooms.find((r) => r.id === lab)!.bounds;
    const add = (o: object) => expect(applyDirectorCommand(sim, { type: 'editFacility', edit: { op: 'add', object: o } } as never, true).ok).toBe(true);
    // A podium near the top; two rows of three chairs below it, facing it.
    add({ type: 'podium', x: b.x + 5, y: b.y + 2, w: 2, h: 1 });
    for (const row of [4, 6]) for (const dx of [3, 5, 7]) add({ type: 'chair', x: b.x + dx, y: b.y + row, w: 1, h: 1 });
    const ctx = ctxOf(sim, { looks: LIBRARY });
    expect(ctx.rooms.find((r) => r.id === lab)!.furniture).toBe('6 seats, a podium to speak from');
    expect(systemPrompt(ctx)).toContain('"conduct": "address"');
    // The model gives the leader the podium and the others seats (one asks for a seat too many).
    const roster = {
      reply: 'Set.',
      plan: {
        title: 'Passive Assembly',
        roomId: lab,
        scenario: 'The acolytes sit and listen to the High Priest.',
        characters: [
          person('aldric', 'Aldric', 'rt-cultist-1', { role: 'High Priest', conduct: 'address' }),
          person('bram', 'Bram', 'rt-cultist-2', { role: 'Acolyte', post: 'seat', conduct: 'hold' }),
          person('celia', 'Celia', 'rt-cultist-3', { role: 'Acolyte', post: 'seat', conduct: 'hold' }),
          person('dorian', 'Dorian', 'rt-cultist-4', { role: 'Acolyte', post: 'seat', conduct: 'hold' }),
        ],
      },
    };
    const k = kimi(roster);
    const a = await answer([{ role: 'user', text: 'Four people: a leader speaks, the others sit in the seats and listen.' }], ctx, { call: k.call });
    const plan = a.plan!;
    expect(plan.characters.map((c) => [c.post, c.conduct])).toEqual([
      ['podium', 'address'],
      ['seat', 'hold'],
      ['seat', 'hold'],
      ['seat', 'hold'],
    ]);
    // Each profile is written knowing the person's part.
    const forAldric = k.asked.find((q) => q.user.includes('"firstName":"Aldric"') && q.system.startsWith('You write the profile'))!;
    expect(forAldric.user).toContain('"conduct":"address"');
    expect(forAldric.system).toContain('"address" means they speak to the whole room');
    const out = await runPlan(plan, sim.world as never, LIBRARY, runner(sim), () => {});
    expect(out.error ?? 'ok').toBe('ok');
    const ex = sim.world.experiments.find((e) => e.id === out.experimentId)!;
    const [leader, ...audience] = out.characterIds;
    // The speaker behind the podium, facing the room; the audience in the front row, middle out.
    const post = (id: string) => ex.participants.find((p) => p.characterId === id)!;
    expect(post(leader)).toMatchObject({ conduct: 'address', post: { tile: { x: b.x + 5, y: b.y + 1 }, facing: 'down' } });
    expect(audience.map((id) => post(id).post!.tile)).toEqual([
      { x: b.x + 5, y: b.y + 5 },
      { x: b.x + 3, y: b.y + 5 },
      { x: b.x + 7, y: b.y + 5 },
    ]);
    for (const id of out.characterIds) expect(sim.character(id)!.position).toEqual(post(id).post!.tile);
    // Another experiment in the room doesn't get the same seats.
    const second = await runPlan({ ...plan, title: 'Second', characters: [{ ...plan.characters[1], key: 'eve', firstName: 'Eve', look: 'rt-cultist-5' }] }, sim.world as never, LIBRARY, runner(sim), () => {});
    const eve = sim.world.experiments.find((e) => e.id === second.experimentId)!.participants[0];
    expect(eve.post!.tile).toEqual({ x: b.x + 5, y: b.y + 7 });
    // The run: the audience stays seated and quiet; the leader speaks from the podium.
    expect(applyDirectorCommand(sim, { type: 'startExperiment', id: ex.id }, true).ok).toBe(true);
    let moved = 0;
    for (let i = 0; i < 600; i++) {
      sim.tick();
      for (const id of audience) if (sim.runtime.get(id)!.conversationId || sim.runtime.get(id)!.tile.y !== b.y + 5) moved++;
    }
    expect(moved).toBe(0);
    for (const id of audience) expect(sim.character(id)!.activity).toMatchObject({ kind: 'rest', facing: 'up' });
    expect(sim.runtime.get(leader)!.tile).toEqual({ x: b.x + 5, y: b.y + 1 });
    expect(sim.world.incidents.filter((i) => i.summary.startsWith(`${sim.character(leader)!.firstName} Stone addressed`)).length).toBeGreaterThanOrEqual(1);
  });

  it('re-seats an experiment that is already running: the audience sits, the leader speaks', async () => {
    const sim = world(1);
    const lab = roomId(sim, 'Lab 1');
    const b = sim.world.facility.rooms.find((r) => r.id === lab)!.bounds;
    const add = (o: object) => expect(applyDirectorCommand(sim, { type: 'editFacility', edit: { op: 'add', object: o } } as never, true).ok).toBe(true);
    add({ type: 'podium', x: b.x + 5, y: b.y + 2, w: 2, h: 1 });
    for (const dx of [3, 5, 7]) add({ type: 'chair', x: b.x + dx, y: b.y + 4, w: 1, h: 1 });
    // Set up as before the fix: nobody has a place, so the run pairs them off to talk.
    const ctx = ctxOf(sim, { looks: LIBRARY });
    const plan = readTurn(JSON.stringify({ reply: 'ok', plan: { title: 'Passive Assembly', roomId: lab, characters: [person('al', 'Aldric', 'rt-cultist-1'), person('br', 'Bram', 'rt-cultist-2'), person('ce', 'Celia', 'rt-cultist-3'), person('do', 'Dorian', 'rt-cultist-4')] } }), ctx).plan!;
    const out = await runPlan(plan, sim.world as never, LIBRARY, runner(sim), () => {});
    expect(applyDirectorCommand(sim, { type: 'startExperiment', id: out.experimentId! }, true).ok).toBe(true);
    for (let i = 0; i < 60; i++) sim.tick();
    const [aldric, ...rest] = out.characterIds;
    // "Have Aldric give the speech and the others sit and listen."
    const turn = readTurn(JSON.stringify({ reply: 'Done.', tune: [{ characterId: aldric, conduct: 'address' }, ...rest.map((id) => ({ characterId: id, post: 'seat', conduct: 'hold' }))] }), ctxOf(sim, { looks: LIBRARY }));
    expect(turn.tune!.map((t) => [t.post, t.conduct])).toEqual([['podium', 'address'], ['seat', 'hold'], ['seat', 'hold'], ['seat', 'hold']]);
    expect((await runTune(turn.tune!, sim.world as never, runner(sim))).ok).toBe(true);
    const ex = sim.world.experiments.find((e) => e.id === out.experimentId)!;
    expect(ex.status).toBe('running');
    expect(ex.participants.find((p) => p.characterId === aldric)!.post!.tile).toEqual({ x: b.x + 5, y: b.y + 1 });
    expect(rest.map((id) => ex.participants.find((p) => p.characterId === id)!.post!.tile.x).sort()).toEqual([b.x + 3, b.x + 5, b.x + 7].sort());
    let late = 0;
    for (let i = 0; i < 700; i++) {
      sim.tick();
      if (i > 350) for (const id of rest) if (sim.runtime.get(id)!.conversationId || sim.runtime.get(id)!.tile.y !== b.y + 5) late++;
    }
    expect(late).toBe(0);
    expect(sim.runtime.get(aldric)!.tile).toEqual({ x: b.x + 5, y: b.y + 1 });
    expect(sim.world.incidents.some((i) => i.summary.startsWith('Aldric Stone addressed'))).toBe(true);
    // Undo puts the old way back (no place, free to move about).
    const undo = applyDirectorCommand(sim, { type: 'setPost', experimentId: ex.id, characterId: rest[0], post: null, conduct: 'free' }, true);
    expect(undo.ok).toBe(true);
    expect(ex.participants.find((p) => p.characterId === rest[0])!.post).toBeUndefined();
  });

  it('gives a leader the front when the room has no podium, and sits an offline audience', () => {
    const sim = world(1);
    const ctx = ctxOf(sim);
    const t = readTurn(JSON.stringify({ reply: 'ok', plan: { title: 'Talk', roomId: ctx.rooms[0].id, characters: [person('a', 'Ann', 'rt-discoverer-1', { conduct: 'address' }), person('b', 'Bob', 'rt-discoverer-2', { post: 'seat', conduct: 'hold' })] } }), ctx);
    expect(t.plan!.characters.map((c) => c.post)).toEqual(['front', 'any']);
    expect(t.problems).toContain('No seats in Lab 1: they stand in place');
    // Built-in recipe: a speech to a seated room.
    const r = recipeTurn(ctx, 'Set up 3 people in Lab 1: one gives a sermon, the others sit and listen');
    expect(r.plan!.characters.map((c) => [c.post, c.conduct])).toEqual([
      ['podium', 'address'],
      ['seat', 'hold'],
      ['seat', 'hold'],
    ]);
  });

  it('keeps chips for its questions only', () => {
    const sim = world(2);
    const t = readTurn(JSON.stringify({ reply: 'Which room should it run in?', chips: ['Lab 1', 'Lab 2'] }), ctxOf(sim));
    expect(t.chips).toEqual(['Lab 1', 'Lab 2']);
    expect(readTurn(JSON.stringify({ reply: 'Ready when you are.', chips: ['Start'] }), ctxOf(sim)).chips).toBeUndefined();
  });
});

// (A plan type check: the plan shape the tests build stays assignable.)
export type _Plan = ProctorPlan;
