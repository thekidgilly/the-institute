/**
 * The eraser: walls, floors and doors back to bare black ground in one undo step; a room with
 * nothing left of it goes too, and undo puts everything back.
 */
import { describe, expect, it } from 'vitest';
import { blankFacility, NEW_MAP_H, NEW_MAP_W, OPEN_GROUND, TILE, isVoidTile } from '@institute/shared';
import { makeSim } from './helpers';

describe('eraser', () => {
  it('erases walls and floor to black, removes an emptied room, and undoes', () => {
    const { sim } = makeSim();
    for (const c of sim.world.characters.filter((c) => c.status === 'active')) sim.apply({ type: 'archiveCharacter', id: c.id });
    expect(sim.apply({ type: 'editFacility', edit: { op: 'replace', facility: blankFacility(NEW_MAP_W, NEW_MAP_H, 'void'), label: 'a new map' } }).ok).toBe(true);
    expect(sim.apply({ type: 'editFacility', edit: { op: 'buildRoom', template: 'empty', x: 100, y: 100, w: 8, h: 6, manualWalls: true } }).ok).toBe(true);
    const room = sim.world.facility.rooms.find((r) => r.manualWalls)!;
    const fl = () => sim.world.facility.floors[0];
    const at = (x: number, y: number) => y * fl().width + x;
    expect(fl().tiles[at(100, 100)]).toBe(TILE.WALL);
    // A stroke over part of the top wall and a bit of floor.
    const cells = [{ x: 100, y: 100 }, { x: 101, y: 100 }, { x: 102, y: 102 }];
    const r = sim.apply({ type: 'editFacility', edit: { op: 'erase', cells } });
    expect(r.ok).toBe(true);
    for (const c of cells) {
      expect(fl().areas[at(c.x, c.y)]).toBe(OPEN_GROUND);
      expect(isVoidTile(sim.world.facility, fl(), at(c.x, c.y))).toBe(true);
    }
    expect(sim.world.facility.rooms.some((x) => x.id === room.id)).toBe(true);
    // Erasing the whole thing removes the room.
    const all: { x: number; y: number }[] = [];
    for (let y = 100; y < 106; y++) for (let x = 100; x < 108; x++) all.push({ x, y });
    expect(sim.apply({ type: 'editFacility', edit: { op: 'erase', cells: all } }).ok).toBe(true);
    expect(sim.world.facility.rooms.some((x) => x.id === room.id)).toBe(false);
    // Nothing left to erase there.
    expect(sim.apply({ type: 'editFacility', edit: { op: 'erase', cells: all } }).ok).toBe(false);
    // Two undos bring the room back exactly.
    expect(sim.apply({ type: 'undo' }).ok).toBe(true);
    expect(sim.world.facility.rooms.some((x) => x.id === room.id)).toBe(true);
    expect(sim.apply({ type: 'undo' }).ok).toBe(true);
    expect(fl().tiles[at(100, 100)]).toBe(TILE.WALL);
    expect(fl().areas[at(102, 102)]).toBe(room.id);
  });
});
