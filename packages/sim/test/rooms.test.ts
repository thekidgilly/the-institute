/**
 * Moving and resizing a room on a map you build: everything in it goes with it (walls, windows,
 * doors to the outside, floors, furniture, lights, camera and the people standing in it), and undo
 * puts it all back. Resizing keeps the contents where they are and moves doors and windows with
 * their own wall.
 */
import { describe, expect, it } from 'vitest';
import { blankFacility, NEW_MAP_H, NEW_MAP_W, OPEN_GROUND, TILE } from '@institute/shared';
import { makeSim } from './helpers';

function setup() {
  const { sim } = makeSim();
  const active = sim.world.characters.filter((c) => c.status === 'active');
  for (const c of active.slice(1)) sim.apply({ type: 'archiveCharacter', id: c.id });
  const edit = (edit: object) => sim.apply({ type: 'editFacility', edit } as never);
  expect(edit({ op: 'replace', facility: blankFacility(NEW_MAP_W, NEW_MAP_H, 'void'), label: 'a new map' }).ok).toBe(true);
  // A room: outer walls 100..107 x 100..105 (floor 101..106 x 101..104), a door in the bottom wall,
  // a window in the left wall, a marble floor, a chair, and someone standing inside.
  expect(edit({ op: 'buildRoom', template: 'empty', x: 100, y: 100, w: 8, h: 6, manualWalls: true, furnish: false }).ok).toBe(true);
  const room = sim.world.facility.rooms.find((r) => r.manualWalls)!;
  expect(edit({ op: 'addDoor', x: 103, y: 105 }).ok).toBe(true);
  expect(edit({ op: 'setWindow', x: 100, y: 102, glazed: true }).ok).toBe(true);
  const cells = [];
  for (let y = 101; y <= 104; y++) for (let x = 101; x <= 106; x++) cells.push({ x, y, finish: 'marble-white' });
  expect(edit({ op: 'paintFloor', cells }).ok).toBe(true);
  expect(edit({ op: 'add', object: { type: 'prop', x: 102, y: 102, w: 1, h: 1, sprite: 'gh_chair_1', label: 'Chair' } }).ok).toBe(true);
  const chair = sim.world.facility.objects.find((o) => o.label === 'Chair')!;
  const person = active[0];
  const rt = (sim as unknown as { runtime: Map<string, { tile: { x: number; y: number }; prev: { x: number; y: number }; path: unknown[] }> }).runtime.get(person.id)!;
  const occ = (sim as unknown as { occupancy: Map<number, string> }).occupancy;
  for (const [k, v] of occ) if (v === person.id) occ.delete(k);
  rt.tile = { x: 105, y: 103 };
  rt.prev = { x: 105, y: 103 };
  rt.path = [];
  person.position = { x: 105, y: 103 };
  occ.set(sim.grid.idx(105, 103), person.id);
  const fl = () => sim.world.facility.floors[0];
  const at = (x: number, y: number) => y * fl().width + x;
  return { sim, edit, room, chair, person, rt, fl, at };
}

describe('moving and resizing rooms', () => {
  it('moves a room with its walls, door, window, floor, furniture and the person in it, and undoes', () => {
    const { sim, edit, room, chair, person, rt, fl, at } = setup();
    const r = edit({ op: 'moveRoom', id: room.id, dx: 10, dy: 4 });
    expect(r.ok).toBe(true);
    const moved = sim.world.facility.rooms.find((x) => x.id === room.id)!;
    expect(moved.bounds).toEqual({ x: 111, y: 105, w: 6, h: 4 });
    // The old place is open ground again; the new one has the walls, door, window and floor.
    expect(fl().tiles[at(100, 100)]).toBe(TILE.FLOOR);
    expect(fl().areas[at(103, 102)]).toBe(OPEN_GROUND);
    expect(fl().tiles[at(110, 104)]).toBe(TILE.WALL);
    expect(fl().tiles[at(113, 109)]).toBe(TILE.DOOR);
    expect(fl().tiles[at(110, 106)]).toBe(TILE.GLASS);
    expect(fl().finish![at(111, 105)]).toBe('marble-white');
    expect(fl().areas[at(112, 106)]).toBe(room.id);
    const door = sim.world.facility.doors.find((d) => d.tiles.some((t) => t.x === 113 && t.y === 109))!;
    expect([door.areaA, door.areaB].sort()).toEqual([OPEN_GROUND, room.id].sort());
    // The chair and the person came along.
    const c2 = sim.world.facility.objects.find((o) => o.id === chair.id)!;
    expect([c2.x, c2.y, c2.roomId]).toEqual([112, 106, room.id]);
    expect(rt.tile).toEqual({ x: 115, y: 107 });
    expect(person.position).toEqual({ x: 115, y: 107 });
    expect(moved.lights[0].x).toBeCloseTo(room.lights[0].x + 10);
    // Undo: back where it was, with the chair and the person.
    expect(sim.apply({ type: 'undo' }).ok).toBe(true);
    expect(sim.world.facility.rooms.find((x) => x.id === room.id)!.bounds).toEqual(room.bounds);
    expect(sim.world.facility.objects.find((o) => o.id === chair.id)!.x).toBe(102);
    expect(rt.tile).toEqual({ x: 105, y: 103 });
    expect(fl().tiles[at(103, 105)]).toBe(TILE.DOOR);
  });

  it('resizes a room: contents stay, the door stays on its wall, new floor matches, too small is refused', () => {
    const { sim, edit, room, chair, fl, at } = setup();
    // Three tiles wider to the right.
    expect(edit({ op: 'resizeRoom', id: room.id, x: 100, y: 100, w: 11, h: 6 }).ok).toBe(true);
    const r1 = sim.world.facility.rooms.find((x) => x.id === room.id)!;
    expect(r1.bounds).toEqual({ x: 101, y: 101, w: 9, h: 4 });
    expect(fl().tiles[at(107, 102)]).toBe(TILE.FLOOR);
    expect(fl().areas[at(108, 102)]).toBe(room.id);
    expect(fl().finish![at(109, 103)]).toBe('marble-white');
    expect(fl().tiles[at(110, 102)]).toBe(TILE.WALL);
    expect(fl().tiles[at(103, 105)]).toBe(TILE.DOOR);
    expect(fl().tiles[at(100, 102)]).toBe(TILE.GLASS);
    expect(sim.world.facility.objects.find((o) => o.id === chair.id)!.x).toBe(102);
    // Down from the top: the bottom wall (and its door) move down with it.
    expect(edit({ op: 'resizeRoom', id: room.id, x: 100, y: 100, w: 11, h: 8 }).ok).toBe(true);
    expect(fl().tiles[at(103, 107)]).toBe(TILE.DOOR);
    expect(fl().tiles[at(103, 105)]).toBe(TILE.FLOOR);
    // Shrinking past the chair is refused, with the reason.
    const no = edit({ op: 'resizeRoom', id: room.id, x: 102, y: 100, w: 9, h: 8 });
    expect(no.ok).toBe(false);
    expect(no.error).toMatch(/outside the walls/);
  });

  it('refuses to land on another room, and may share its wall', () => {
    const { edit, room, sim, fl, at } = setup();
    expect(edit({ op: 'buildRoom', template: 'empty', x: 120, y: 100, w: 6, h: 6, manualWalls: true, furnish: false }).ok).toBe(true);
    const over = edit({ op: 'moveRoom', id: room.id, dx: 16, dy: 0 });
    expect(over.ok).toBe(false);
    expect(over.error).toMatch(/overlaps/);
    // Right wall onto the other room's left wall (x 120): shared.
    expect(edit({ op: 'moveRoom', id: room.id, dx: 13, dy: 0 }).ok).toBe(true);
    expect(fl().tiles[at(120, 102)]).toBe(TILE.WALL);
    expect(sim.world.facility.rooms.find((x) => x.id === room.id)!.bounds.x).toBe(114);
  });
});

it('lays checker flooring under a wall, window and doorway without changing their structure', () => {
  const { edit, fl, at } = setup();
  const cells = [[100, 101], [100, 102], [103, 105]].map(([x, y]) => ({ x, y, finish: 'lodge-checker' }));
  const structure = () => cells.map(({ x, y }) => fl().tiles[at(x, y)]);
  expect(structure()).toEqual([TILE.WALL, TILE.GLASS, TILE.DOOR]);
  expect(edit({ op: 'paintFloor', cells }).ok).toBe(true);
  expect(cells.every(({ x, y }) => fl().finish?.[at(x, y)] === 'lodge-checker')).toBe(true);
  expect(structure()).toEqual([TILE.WALL, TILE.GLASS, TILE.DOOR]);
});
