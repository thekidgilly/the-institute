import { describe, it, expect } from 'vitest';
import { applyFacilityEdit, blankFacility, cropLayout, findLayoutSpot, layoutAt, layoutBounds, layoutOfRoom, OPEN_GROUND, TILE, type Facility } from '@institute/shared';
import { makeSim, byName } from '../../../packages/sim/test/helpers';
import { NavGrid } from '../../../packages/sim/src/grid';

/** A small ready-made layout drawn on an open site of its own: a room with a door and a desk. */
function layout(): Facility {
  let f = blankFacility(40, 40, 'void');
  f = applyFacilityEdit(f, { op: 'buildRoom', template: 'empty', x: 12, y: 14, w: 9, h: 7, name: 'Study', furnish: false, finish: 'lodge-checker' }).facility;
  const room = f.rooms.find((r) => !r.outdoor)!;
  f = applyFacilityEdit(f, { op: 'add', object: { id: 'desk-1', type: 'desk', x: 14, y: 16, w: 2, h: 1 } }).facility;
  expect(f.objects.find((o) => o.id === 'desk-1')?.roomId).toBe(room.id);
  return f;
}

/** The map being built: a big empty black site. */
const site = () => blankFacility(96, 80, 'void');

const place = (f: Facility, x: number, y: number, id = 'lay-1') => applyFacilityEdit(f, { op: 'placeLayout', layout: layout(), x, y, id, name: 'Study block' });

describe('placing a ready-made layout on the map you are building', () => {
  it('sets it down as one block where you put it, keeping its rooms, door and pieces', () => {
    const src = layout();
    const b = layoutBounds(src)!;
    expect([b.w, b.h]).toEqual([9, 7]);
    const r = place(site(), 30, 20);
    const f = r.facility;
    expect(f.layouts).toEqual([{ id: 'lay-1', name: 'Study block', x: 30, y: 20, w: 9, h: 7 }]);
    const room = f.rooms.find((x) => x.name === 'Study')!;
    expect(room.bounds).toEqual({ x: 31, y: 21, w: 7, h: 5 });
    expect(f.objects.find((o) => o.id === 'desk-1')).toMatchObject({ x: 32, y: 22, roomId: room.id });
    const fl = f.floors[0];
    const at = (x: number, y: number) => y * fl.width + x;
    expect(fl.tiles[at(30, 20)]).toBe(TILE.WALL);
    expect(fl.tiles[at(32, 22)]).toBe(TILE.FLOOR);
    expect(fl.finish?.[at(32, 22)]).toBe('lodge-checker');
    expect(fl.areas[at(32, 22)]).toBe(room.id);
    // People can walk in through its door.
    const door = f.doors.find((d) => d.areaA === room.id || d.areaB === room.id)!;
    expect(door.tiles.every((t) => t.x >= 30 && t.x < 39 && t.y >= 20 && t.y < 27)).toBe(true);
    const grid = new NavGrid(fl, f);
    expect(grid.isWalkable(36, 24)).toBe(true);
    expect(grid.reachableFrom({ x: 33, y: 26 }, 0).has(24 * fl.width + 36)).toBe(true);
    // Picked by any of its tiles; its room stands for it.
    expect(layoutAt(f, 38, 26)?.id).toBe('lay-1');
    expect(layoutOfRoom(f, room.id)?.id).toBe('lay-1');
    // Undo takes it up again, leaving the ground as it was.
    const back = applyFacilityEdit(f, r.inverse).facility;
    expect(back.floors[0].tiles).toEqual(site().floors[0].tiles);
    expect(back.rooms.length).toBe(1);
    expect(back.objects).toEqual([]);
    expect(back.layouts).toEqual([]);
  });

  it('only on empty ground, on maps you build; a second copy gets names of its own', () => {
    const f = place(site(), 30, 20).facility;
    expect(() => place(f, 34, 22, 'lay-2')).toThrow(/empty ground/);
    expect(() => place(site(), 90, 75)).toThrow(/room/);
    const camp = { ...site(), site: 'campus' as const };
    expect(() => place(camp, 30, 20)).toThrow(/maps you build/);
    const two = place(f, 50, 20, 'lay-2').facility;
    expect(two.rooms.filter((r) => r.name === 'Study').length).toBe(2);
    expect(new Set(two.objects.map((o) => o.id)).size).toBe(2);
    expect(two.objects.some((o) => o.id === 'lay-2-desk-1')).toBe(true);
    // The nearest empty ground to where you are looking.
    expect(findLayoutSpot(f, layout(), 32, 22)).not.toEqual({ x: 32, y: 22 });
    const spot = findLayoutSpot(f, layout(), 32, 22)!;
    expect(() => place(f, spot.x, spot.y, 'lay-3')).not.toThrow();
  });

  it('carries a small cut-down map, the same as the whole one', () => {
    const src = layout();
    const small = cropLayout(src);
    expect([small.floors[0].width, small.floors[0].height]).toEqual([11, 9]);
    const a = applyFacilityEdit(site(), { op: 'placeLayout', layout: small, x: 30, y: 20, id: 'lay-1', name: 'Study block' }).facility;
    const b = applyFacilityEdit(site(), { op: 'placeLayout', layout: src, x: 30, y: 20, id: 'lay-1', name: 'Study block' }).facility;
    expect(a.floors[0]).toEqual(b.floors[0]);
    expect(a.objects).toEqual(b.objects);
  });

  it('moves as one block, and comes away whole', () => {
    const f = place(site(), 30, 20).facility;
    const r = applyFacilityEdit(f, { op: 'moveLayout', id: 'lay-1', dx: -10, dy: 15 });
    const m = r.facility;
    expect(m.layouts?.[0]).toMatchObject({ x: 20, y: 35 });
    expect(m.objects.find((o) => o.id === 'desk-1')).toMatchObject({ x: 22, y: 37 });
    expect(m.rooms.find((x) => x.name === 'Study')!.bounds).toMatchObject({ x: 21, y: 36 });
    const fl = m.floors[0];
    // Bare black ground where it stood.
    expect(fl.tiles[20 * fl.width + 30]).toBe(TILE.FLOOR);
    expect(fl.areas[20 * fl.width + 30]).toBe(OPEN_GROUND);
    expect(fl.tiles[35 * fl.width + 20]).toBe(TILE.WALL);
    // Overlapping its own old place is fine; another layout is not.
    expect(() => applyFacilityEdit(m, { op: 'moveLayout', id: 'lay-1', dx: 2, dy: 0 })).not.toThrow();
    const both = place(m, 50, 20, 'lay-2').facility;
    expect(() => applyFacilityEdit(both, { op: 'moveLayout', id: 'lay-1', dx: 26, dy: -14 })).toThrow();
    // Undo puts it back.
    expect(applyFacilityEdit(m, r.inverse).facility.floors[0].tiles).toEqual(f.floors[0].tiles);
    // Taken up: all of it, and Undo puts it all back.
    const gone = applyFacilityEdit(m, { op: 'removeLayout', id: 'lay-1' });
    expect(gone.facility.rooms.length).toBe(1);
    expect(gone.facility.objects).toEqual([]);
    expect(applyFacilityEdit(gone.facility, gone.inverse).facility.objects.length).toBe(1);
  });

  it('takes the people inside along when it moves', () => {
    const { sim } = makeSim();
    expect(sim.apply({ type: 'editFacility', edit: { op: 'replace', facility: site() } }).ok).toBe(true);
    expect(sim.apply({ type: 'editFacility', edit: { op: 'placeLayout', layout: layout(), x: 30, y: 20, id: 'lay-1', name: 'Study block' } }).ok).toBe(true);
    const c = byName(sim, 'Walter');
    sim.apply({ type: 'setAutonomy', id: c.id, mode: 'frozen' });
    expect(sim.apply({ type: 'teleport', id: c.id, tile: { x: 35, y: 24 } }).ok).toBe(true);
    expect(sim.apply({ type: 'editFacility', edit: { op: 'moveLayout', id: 'lay-1', dx: 12, dy: 8 } }).ok).toBe(true);
    expect(sim.runtime.get(c.id)!.tile).toEqual({ x: 47, y: 32 });
  });
});
