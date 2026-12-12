import { describe, expect, it } from 'vitest';
import { makeSim, byName, run } from './helpers';

describe('navigation', () => {
  it('every room is reachable from the residential block at full clearance', () => {
    const { sim } = makeSim();
    const start = { x: 9, y: 33 };
    for (const room of sim.world.facility.rooms) {
      const target = sim.freeTileInRoom(room)!;
      expect(target, room.name).toBeTruthy();
      const path = sim.grid.findPath(start, target, { clearance: 3 });
      expect(path, `path to ${room.name}`).not.toBeNull();
    }
  });

  it('clearance limits where a character can path', () => {
    const { sim } = makeSim();
    const archive = sim.room('archive')!;
    const inside = sim.freeTileInRoom(archive)!;
    expect(sim.grid.findPath({ x: 9, y: 33 }, inside, { clearance: 0 })).toBeNull();
    expect(sim.grid.findPath({ x: 9, y: 33 }, inside, { clearance: 3 })).not.toBeNull();
  });

  it('locked doors block paths and unlocking restores them', () => {
    const { sim } = makeSim();
    const caf = sim.room('cafeteria')!;
    const target = sim.freeTileInRoom(caf)!;
    const doors = sim.world.facility.doors.filter((d) => d.areaA === 'cafeteria' || d.areaB === 'cafeteria');
    expect(sim.apply({ type: 'setDoorLocked', doorId: doors[0].id, locked: true }).ok).toBe(true);
    for (const d of doors.slice(1)) sim.apply({ type: 'setDoorLocked', doorId: d.id, locked: true });
    expect(sim.grid.findPath({ x: 9, y: 33 }, target, { clearance: 3 })).toBeNull();
    sim.apply({ type: 'setDoorLocked', doorId: doors[0].id, locked: false });
    expect(sim.grid.findPath({ x: 9, y: 33 }, target, { clearance: 3 })).not.toBeNull();
  });

  it('characters actually travel to the room their activity names', () => {
    const { sim } = makeSim();
    const walter = byName(sim, 'Walter');
    expect(sim.apply({ type: 'overrideActivity', id: walter.id, activity: 'eat', roomId: 'cafeteria' }).ok).toBe(true);
    let arrived = false;
    run(sim, 1500, () => {
      if (walter.activity?.kind === 'eat' && walter.activity.phase === 'perform') arrived = true;
    });
    expect(arrived).toBe(true);
  });
});

describe('collisions', () => {
  it('no two characters ever share a tile over a simulated day', () => {
    const { sim } = makeSim();
    let collisions = 0;
    run(sim, 14400, () => {
      const seen = new Set<string>();
      for (const rt of sim.runtime.values()) {
        const k = `${rt.tile.x},${rt.tile.y}`;
        if (seen.has(k)) collisions++;
        seen.add(k);
      }
    });
    expect(collisions).toBe(0);
  });

  it('two characters can pass each other in a corridor', () => {
    const { sim } = makeSim();
    const a = byName(sim, 'Walter');
    const b = byName(sim, 'June');
    sim.apply({ type: 'setAutonomy', id: a.id, mode: 'controlled' });
    sim.apply({ type: 'setAutonomy', id: b.id, mode: 'controlled' });
    sim.apply({ type: 'teleport', id: a.id, tile: { x: 30, y: 25 } });
    sim.apply({ type: 'teleport', id: b.id, tile: { x: 45, y: 25 } });
    sim.apply({ type: 'moveTo', id: a.id, tile: { x: 45, y: 25 } });
    sim.apply({ type: 'moveTo', id: b.id, tile: { x: 30, y: 25 } });
    run(sim, 600);
    expect(sim.runtime.get(a.id)!.tile).toEqual({ x: 45, y: 25 });
    expect(sim.runtime.get(b.id)!.tile).toEqual({ x: 30, y: 25 });
  });
});
