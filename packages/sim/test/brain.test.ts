import { describe, expect, it } from 'vitest';
import { LocalBrain } from '@institute/ai';
import type { Brain, Decision } from '@institute/shared';
import { makeSim, byName, run } from './helpers';

const local = new LocalBrain(7);

function scripted(decide: Brain['decide']): Brain {
  return { decide, converse: (ctx) => local.converse(ctx) };
}

describe('decisions and validation', () => {
  it('rejects an impossible AI decision, logs it, and falls back to local behaviour', () => {
    const bad: Decision = { activity: 'sleep', roomId: 'archive', reason: 'Nap among the files', source: 'ai', model: 'test' };
    const { sim } = makeSim({ brain: scripted(() => bad) });
    const walter = byName(sim, 'Walter'); // clearance 0, AI-driven in the seed
    run(sim, 400);
    const rejected = walter.decisions.find((d) => !d.accepted && d.source === 'ai');
    expect(rejected?.rejectionReason).toMatch(/clearance/);
    expect(walter.decisions.some((d) => d.accepted && d.source === 'local')).toBe(true);
    expect(sim.world.incidents.some((i) => i.category === 'decision' && i.summary.includes('overruled'))).toBe(true);
  });

  it('lets a character seek company in any room where there are people', () => {
    const { sim } = makeSim();
    const walter = byName(sim, 'Walter');
    const june = byName(sim, 'June');
    // A room that isn't for company (like a room built on the map for an experiment), empty, then with June in it.
    const room = sim.room('training')!;
    for (const c of sim.world.characters) if (c.status === 'active' && sim.areaOf(c) === room.id) sim.apply({ type: 'teleport', id: c.id, roomId: 'cafeteria', quiet: true });
    const ok = (activity: Decision['activity']) => sim.validateDecision(walter, { activity, roomId: room.id, reason: '', source: 'ai' });
    expect(ok('socialize')).toMatch(new RegExp(`isn't possible in ${room.name}`));
    expect(sim.apply({ type: 'teleport', id: june.id, roomId: room.id, quiet: true }).ok).toBe(true);
    expect(ok('socialize')).toBeNull();
    expect(ok('eat')).toMatch(/isn't possible/);
  });

  it('a brain that throws never stalls the simulation', () => {
    const { sim } = makeSim({ brain: scripted(() => { throw new Error('provider down'); }) });
    const walter = byName(sim, 'Walter');
    run(sim, 600);
    expect(walter.decisions.length).toBeGreaterThan(0);
    expect(walter.decisions[0].reason).toMatch(/provider down/);
  });

  it('async decisions are applied when they arrive and stale ones are discarded', async () => {
    let resolveIt: (d: Decision) => void = () => {};
    let requests = 0;
    const { sim } = makeSim({ brain: scripted((ctx) => new Promise<Decision>((r) => { if (ctx.self.id === walterId) { requests++; resolveIt = r; } })) });
    const walter = byName(sim, 'Walter');
    const walterId = walter.id;
    sim.apply({ type: 'overrideActivity', id: walter.id, activity: 'idle' });
    // Wait for Walter's next request to the (slow) provider, then answer it while it is still pending.
    const before = requests;
    for (let i = 0; i < 400 && requests === before; i++) run(sim, 1);
    expect(requests).toBeGreaterThan(before);
    resolveIt({ activity: 'eat', roomId: 'cafeteria', reason: 'Hungry', source: 'ai', model: 'test' });
    await Promise.resolve();
    run(sim, 2);
    expect(walter.decisions.some((d) => d.source === 'ai' && d.accepted)).toBe(true);
  });

  it('turning AI off makes everyone use the local brain', () => {
    let calls = 0;
    const { sim } = makeSim({ brain: scripted((ctx) => { calls++; return local.decide(ctx); }) });
    sim.apply({ type: 'setAIEnabled', enabled: false });
    run(sim, 1200);
    expect(calls).toBe(0);
  });

  it('does not reveal what characters elsewhere are doing', () => {
    const { sim } = makeSim();
    const walter = byName(sim, 'Walter');
    const june = byName(sim, 'June');
    sim.apply({ type: 'teleport', id: walter.id, roomId: 'cafeteria' });
    sim.apply({ type: 'teleport', id: june.id, roomId: 'memory-lab' });
    const ctx = sim.buildDecisionContext(walter, 'idle');
    const seen = ctx.people.find((p) => p.id === june.id);
    // Known people are remembered but their whereabouts and activity are not revealed.
    expect(seen?.sameRoom ?? false).toBe(false);
    if (seen) expect(seen.activity).toBe('elsewhere');
    const frank = byName(sim, 'Frank');
    sim.apply({ type: 'teleport', id: frank.id, roomId: 'isolation' });
    const ctx2 = sim.buildDecisionContext(walter, 'idle');
    if (!sim.relationship(walter.id, frank.id)) expect(ctx2.people.some((p) => p.id === frank.id)).toBe(false);
  });
});
