import { describe, expect, it } from 'vitest';
import { makeSim, byName, run } from './helpers';

describe('autonomy modes', () => {
  it('a frozen character neither moves nor changes', () => {
    const { sim } = makeSim();
    const t = byName(sim, 'Theodora');
    expect(t.autonomy).toBe('frozen');
    const before = { ...sim.runtime.get(t.id)!.tile };
    const needs = { ...t.needs };
    run(sim, 3000);
    expect(sim.runtime.get(t.id)!.tile).toEqual(before);
    expect(t.needs).toEqual(needs);
  });

  it('a controlled character only moves when ordered', () => {
    const { sim } = makeSim();
    const w = byName(sim, 'Walter');
    sim.apply({ type: 'setAutonomy', id: w.id, mode: 'controlled' });
    const start = { ...sim.runtime.get(w.id)!.tile };
    run(sim, 2000);
    expect(sim.runtime.get(w.id)!.tile).toEqual(start);
    const target = sim.freeTileInRoom(sim.room('cafeteria')!)!;
    expect(sim.apply({ type: 'moveTo', id: w.id, tile: target }).ok).toBe(true);
    run(sim, 1500);
    expect(sim.runtime.get(w.id)!.tile).toEqual(target);
  });

  it('a directed character carries out its objective, then returns to autonomy', () => {
    const { sim } = makeSim();
    const w = byName(sim, 'Walter');
    const r = sim.apply({ type: 'issueObjective', id: w.id, objective: { description: 'Read in the archive of the cafeteria', activity: 'eat', targetRoomId: 'cafeteria' } });
    expect(r.ok).toBe(true);
    expect(w.autonomy).toBe('directed');
    run(sim, 6000);
    expect(w.objective).toBeNull();
    expect(w.autonomy).toBe('autonomous');
    expect(sim.world.incidents.some((i) => i.summary.includes('completed the objective'))).toBe(true);
  });

  it('freezing the facility freezes everyone and unfreezing restores their modes', () => {
    const { sim } = makeSim();
    const modes = Object.fromEntries(sim.world.characters.map((c) => [c.id, c.autonomy]));
    sim.apply({ type: 'setFacilityFrozen', frozen: true });
    expect(sim.world.characters.every((c) => c.autonomy === 'frozen')).toBe(true);
    sim.apply({ type: 'setFacilityFrozen', frozen: false });
    for (const c of sim.world.characters) expect(c.autonomy).toBe(modes[c.id]);
  });
});
