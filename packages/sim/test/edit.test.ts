/**
 * Map editor: placing, moving and removing furniture and walls through Director commands, with
 * the rules that keep the facility usable, and undo.
 */
import { describe, expect, it } from 'vitest';
import { placementProblem, TILE } from '@institute/shared';
import { makeSim, run } from './helpers';

describe('map editing', () => {
  it('places, moves and removes furniture, and undoes each step', () => {
    const { sim } = makeSim();
    const lecture = sim.room('lecture')!;
    const x = lecture.bounds.x + 2;
    const y = lecture.bounds.y + lecture.bounds.h - 4;
    // Find a free 3x2 spot in the lecture hall.
    let spot: { x: number; y: number } | null = null;
    for (let yy = lecture.bounds.y + 2; yy < lecture.bounds.y + lecture.bounds.h - 2 && !spot; yy++)
      for (let xx = lecture.bounds.x + 1; xx < lecture.bounds.x + lecture.bounds.w - 3 && !spot; xx++)
        if (!placementProblem(sim.world.facility, { type: 'altar', x: xx, y: yy, w: 3, h: 2 }) && [0, 1, 2].every((dx) => [0, 1].every((dy) => sim.grid.cost[sim.grid.idx(xx + dx, yy + dy)] > 0)) && ![0, 1, 2].some((dx) => [0, 1].some((dy) => sim.occupancy.has(sim.grid.idx(xx + dx, yy + dy))))) spot = { x: xx, y: yy };
    expect(spot).not.toBeNull();
    void x;
    void y;
    const before = sim.world.facility.objects.length;
    const add = sim.apply({ type: 'editFacility', edit: { op: 'add', object: { type: 'altar', x: spot!.x, y: spot!.y, w: 3, h: 2 } } });
    expect(add.ok).toBe(true);
    const altar = sim.world.facility.objects.find((o) => o.id === add.createdId)!;
    expect(altar.roomId).toBe('lecture');
    expect(altar.spots.length).toBeGreaterThan(0);
    expect(sim.grid.cost[sim.grid.idx(altar.x, altar.y)]).toBe(0);
    expect(sim.world.facility.edited).toBe(true);

    // Pieces may overlap (clusters of trees, a lamp on a desk); undo takes the extra one off again.
    const stacked = sim.apply({ type: 'editFacility', edit: { op: 'add', object: { type: 'lectern', x: altar.x + 1, y: altar.y, w: 1, h: 1 } } });
    expect(stacked.ok).toBe(true);
    expect(sim.apply({ type: 'undo' }).ok).toBe(true);

    const undo = sim.apply({ type: 'undo' });
    expect(undo.ok).toBe(true);
    expect(sim.world.facility.objects.length).toBe(before);
    expect(sim.grid.cost[sim.grid.idx(altar.x, altar.y)]).toBeGreaterThan(0);
  });

  it('refuses furniture in doorways and walls that would cut rooms off', () => {
    const { sim } = makeSim();
    const d = sim.world.facility.doors[0];
    const t = d.tiles[0];
    expect(sim.apply({ type: 'editFacility', edit: { op: 'add', object: { type: 'crate', x: t.x, y: t.y, w: 1, h: 1 } } }).ok).toBe(false);
    expect(sim.apply({ type: 'editFacility', edit: { op: 'setTile', x: t.x, y: t.y, tile: 'wall' } }).ok).toBe(false);
  });

  it('builds a partition wall and opens it again, and the simulation keeps running', () => {
    const { sim } = makeSim();
    const floor = sim.world.facility.floors[0];
    const room = sim.room('cafeteria')!;
    let done = false;
    for (let y = room.bounds.y + 2; y < room.bounds.y + room.bounds.h - 2 && !done; y++)
      for (let x = room.bounds.x + 2; x < room.bounds.x + room.bounds.w - 2 && !done; x++) {
        const r = sim.apply({ type: 'editFacility', edit: { op: 'setTile', x, y, tile: 'wall' } });
        if (r.ok) {
          done = true;
          expect(floor !== sim.world.facility.floors[0]).toBe(true);
          expect(sim.world.facility.floors[0].tiles[y * floor.width + x]).toBe(TILE.WALL);
          run(sim, 200);
          expect(sim.apply({ type: 'editFacility', edit: { op: 'setTile', x, y, tile: 'floor' } }).ok).toBe(true);
        }
      }
    expect(done).toBe(true);
  });
});
