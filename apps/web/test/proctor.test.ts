/**
 * Proctor: a request becomes a checked plan (participants from the Library, a model each, what they
 * know, the room), and the plan becomes characters in the room, their briefings and a saved
 * experiment that can be started. Plans from the model are made safe before they are shown.
 */
import { describe, expect, it } from 'vitest';
import { LocalBrain } from '@institute/ai';
import { createBlankWorld, type AIProvider, type CharacterDraft } from '@institute/shared';
import { applyDirectorCommand, Simulation } from '@institute/sim';
import { buildContext, checkPlan, GOAT_LOOK, runPlan, runTune, type LookInfo } from '../src/proctor/plan';
import { recipeTurn } from '../src/proctor/recipes';
import { answer, readTurn, systemPrompt, transcript } from '../src/proctor/brain';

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
const LOOKS: LookInfo[] = [
  { id: 'rt-discoverer-1', label: 'Discoverer 1', pack: 'Temple', draft: { kind: 'subject', firstName: 'Iris', lastName: 'Hale', autonomy: 'frozen', appearance: { look: 'rt-discoverer-1' } as CharacterDraft['appearance'] } },
  { id: 'rt-discoverer-2', label: 'Discoverer 2', pack: 'Temple', draft: { kind: 'subject', firstName: 'Bram', lastName: 'Kettle', appearance: { look: 'rt-discoverer-2' } as CharacterDraft['appearance'] } },
];

function world(rooms: number) {
  const sim = new Simulation(createBlankWorld(5), { fallback: new LocalBrain(5), brain: new LocalBrain(5), now: () => '2026-12-15T00:00:00.000Z' });
  for (let i = 0; i < rooms; i++) {
    const r = applyDirectorCommand(sim, { type: 'editFacility', edit: { op: 'buildRoom', template: 'empty', x: 100 + i * 14, y: 100, w: 12, h: 10, manualWalls: true, furnish: false, name: `Lab ${i + 1}` } }, true);
    expect(r.ok).toBe(true);
  }
  return sim;
}
const ctxOf = (sim: Simulation, lookingAt?: string) => buildContext(sim.world as never, PROVIDERS, LOOKS, { signedIn: true, lookingAt });
const runner = (sim: Simulation) => async (cmd: Parameters<typeof applyDirectorCommand>[1]) => applyDirectorCommand(sim, cmd, true);

describe('Proctor', () => {
  it('asks which room when there are several and none was named', () => {
    const sim = world(2);
    const t = recipeTurn(ctxOf(sim), 'I want an AI agent and a goat in the room; the agent has to establish communication');
    expect(t.plan).toBeUndefined();
    expect(t.chips).toEqual(['Lab 1', 'Lab 2']);
    expect(t.pending).toContain('goat');
    // The answer, with the request remembered.
    const t2 = recipeTurn(ctxOf(sim), 'Lab 2', t.pending);
    expect(t2.plan?.roomId).toBe(sim.world.facility.rooms.find((r) => r.name === 'Lab 2')!.id);
  });

  it('sets up an agent and a goat in the room, briefed, each with a model, as a startable experiment', async () => {
    const sim = world(1);
    const lab = sim.world.facility.rooms.find((r) => r.name === 'Lab 1')!;
    const t = recipeTurn(ctxOf(sim), 'Running an experiment: an AI agent and a goat, the agent must establish communication');
    const plan = t.plan!;
    expect(plan.roomId).toBe(lab.id);
    expect(plan.characters.map((c) => c.look)).toEqual(['rt-discoverer-1', GOAT_LOOK]);
    expect(plan.characters[0].model).toEqual({ providerId: 'kimi', modelId: 'kimi-k3.1-pro' });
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
    expect(agent.ai).toMatchObject({ providerId: 'kimi', modelId: 'kimi-k3.1-pro' });
    expect(agent.ai.customInstructions).toMatch(/communication/);
    expect(goat.ai.customInstructions).toMatch(/never use words/);
    const briefed = (id: string) => sim.world.memories.filter((m) => m.characterId === id && m.tags.includes('briefing')).length;
    expect(briefed(agent.id)).toBe(plan.characters[0].knowledge.length);
    expect(briefed(goat.id)).toBe(plan.characters[1].knowledge.length);
    const ex = sim.world.experiments.find((e) => e.id === out.experimentId)!;
    expect(ex).toMatchObject({ name: 'Goat communication', roomId: lab.id, status: 'draft' });
    expect(ex.participants.map((p) => p.modelId)).toEqual(['kimi-k3.1-pro', 'kimi-k3.1-pro-highspeed']);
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
    expect(t.plan!.characters[0].model.modelId).toBe('kimi-k3.1-pro');
    expect(t.plan!.characters[0].knowledge).toEqual(['x']);
    expect(t.plan!.characters[1].key).not.toBe('a');
    expect(t.problems!.length).toBe(2);
    // No room at all, several rooms: the card asks for one.
    expect(checkPlan({ characters: [{ look: 'goat' }] }, ctx)!.needsRoom).toBe(true);
    // The conversation shows unapplied plans in full so the model can revise them.
    expect(transcript([{ role: 'proctor', text: 'Here', plan: t.plan }])).toContain('"title":"T"');
  });

  it('tunes characters already on the map: instructions, model, knowledge, room', async () => {
    const sim = world(2);
    const out = await runPlan(recipeTurn(ctxOf(sim), 'agent and goat in Lab 1').plan!, sim.world as never, LOOKS, runner(sim), () => {});
    const id = out.characterIds[0];
    const lab2 = sim.world.facility.rooms.find((r) => r.name === 'Lab 2')!;
    const ops = readTurn(JSON.stringify({ reply: 'ok', tune: [{ characterId: id, instructions: 'Be patient.', model: { providerId: 'kimi', modelId: 'kimi-k3' }, addKnowledge: ['Goats like hay.'], moveToRoom: 'Lab 2' }, { characterId: 'nobody', instructions: 'x' }] }), ctxOf(sim)).tune!;
    expect(ops.length).toBe(1);
    expect((await runTune(ops, sim.world as never, runner(sim))).ok).toBe(true);
    const c = sim.character(id)!;
    expect(c.ai).toMatchObject({ customInstructions: 'Be patient.', modelId: 'kimi-k3' });
    expect(sim.world.memories.some((m) => m.characterId === id && m.content === 'Goats like hay.')).toBe(true);
    expect(sim.world.facility.floors[0].areas[sim.grid.idx(c.position.x, c.position.y)]).toBe(lab2.id);
  });

  it('talks to the model when it can, and falls back to the recipes when the model fails', async () => {
    const sim = world(1);
    const ctx = ctxOf(sim);
    let asked = '';
    const plan = { title: 'Goat talk', roomId: ctx.rooms[0].id, characters: [{ key: 'agent', look: 'rt-discoverer-2', firstName: 'Bram' }, { key: 'goat', look: 'goat' }] };
    const a = await answer([{ role: 'user', text: 'agent and goat' }], ctx, undefined, {
      call: async (system, user) => {
        asked = system + user;
        return JSON.stringify({ reply: 'Set.', plan });
      },
    });
    expect(asked).toContain('rt-discoverer-2');
    expect(a.offline).toBeUndefined();
    expect(a.plan!.characters[1].model.modelId).toBe('kimi-k3.1-pro-highspeed');
    // The prompt stays well inside the relay's limit.
    expect(systemPrompt(ctx).length).toBeLessThan(30_000);
    const b = await answer([{ role: 'user', text: 'an AI agent and a goat, establish communication' }], ctx, undefined, { call: async () => { throw new Error('HTTP 503'); } });
    expect(b.offline).toBe(true);
    expect(b.plan?.title).toBe('Goat communication');
    // Offline, a change to people already set up doesn't start a new plan.
    expect(recipeTurn(ctx, 'make the agent more patient').plan).toBeUndefined();
  });
});
