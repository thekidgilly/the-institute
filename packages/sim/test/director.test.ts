import { describe, expect, it } from 'vitest';
import { makeSim, byName, run } from './helpers';

describe('director commands', () => {
  it('teleport can be undone and leaves a memory', () => {
    const { sim } = makeSim();
    const w = byName(sim, 'Walter');
    const start = { ...sim.runtime.get(w.id)!.tile };
    expect(sim.apply({ type: 'teleport', id: w.id, roomId: 'isolation' }).ok).toBe(true);
    expect(sim.room('isolation')!.bounds.x).toBeLessThanOrEqual(sim.runtime.get(w.id)!.tile.x);
    expect(sim.world.memories.some((m) => m.characterId === w.id && m.content.includes('Suddenly found myself'))).toBe(true);
    expect(sim.apply({ type: 'undo' }).ok).toBe(true);
    expect(sim.runtime.get(w.id)!.tile).toEqual(start);
  });

  it('deleting a character and undoing restores memories and relationships', () => {
    const { sim } = makeSim();
    const j = byName(sim, 'June');
    const mems = sim.world.memories.filter((m) => m.characterId === j.id).length;
    const rels = sim.world.relationships.filter((r) => r.fromId === j.id || r.toId === j.id).length;
    expect(sim.apply({ type: 'deleteCharacter', id: j.id }).ok).toBe(true);
    expect(sim.character(j.id)).toBeUndefined();
    expect(sim.runtime.has(j.id)).toBe(false);
    expect(sim.apply({ type: 'undo' }).ok).toBe(true);
    expect(sim.character(j.id)).toBeDefined();
    expect(sim.world.memories.filter((m) => m.characterId === j.id).length).toBe(mems);
    expect(sim.world.relationships.filter((r) => r.fromId === j.id || r.toId === j.id).length).toBe(rels);
  });

  it('rejects invalid commands with a reason', () => {
    const { sim } = makeSim();
    expect(sim.apply({ type: 'teleport', id: 'nobody', roomId: 'cafeteria' })).toMatchObject({ ok: false });
    const hd = sim.world.characters.find((c) => c.kind === 'director')!;
    expect(sim.apply({ type: 'deleteCharacter', id: hd.id }).error).toMatch(/Head Doctor/);
    expect(sim.apply({ type: 'advanceTime', minutes: 5000 }).ok).toBe(false);
  });

  it('creates, duplicates and archives characters', () => {
    const { sim } = makeSim();
    const r = sim.apply({ type: 'createCharacter', draft: { firstName: 'Ada', lastName: 'Voss', age: 40 }, roomId: 'cafeteria' });
    expect(r.ok).toBe(true);
    const ada = sim.character(r.createdId)!;
    expect(ada.ai.providerId).toBe('local');
    const d = sim.apply({ type: 'duplicateCharacter', id: ada.id });
    expect(d.ok).toBe(true);
    expect(sim.character(d.createdId)!.subjectNumber).toMatch(/-D2$/);
    expect(sim.apply({ type: 'archiveCharacter', id: ada.id }).ok).toBe(true);
    expect(sim.runtime.has(ada.id)).toBe(false);
    expect(sim.apply({ type: 'restoreCharacter', id: ada.id }).ok).toBe(true);
    expect(sim.runtime.has(ada.id)).toBe(true);
  });

  it('a lockdown locks doors and restores them afterwards', () => {
    const { sim } = makeSim();
    const pre = sim.world.facility.doors.filter((d) => d.locked).map((d) => d.id);
    sim.apply({ type: 'triggerEvent', kind: 'lockdown', durationMin: 5 });
    expect(sim.world.facility.doors.filter((d) => d.locked).length).toBeGreaterThan(pre.length);
    run(sim, 60);
    expect(sim.world.facility.doors.filter((d) => d.locked).map((d) => d.id)).toEqual(pre);
  });

  it('reset restores the demonstration state', () => {
    const { sim } = makeSim();
    run(sim, 500);
    sim.apply({ type: 'resetSimulation', confirm: true });
    expect(sim.world.clock.step).toBe(0);
    expect(sim.world.incidents.length).toBeLessThanOrEqual(1);
  });
});
