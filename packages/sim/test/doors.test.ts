/**
 * Doors on a map you build: the 25 styles, single doors one tile wide and pairs two, moving a door
 * to another wall as one edit (its style and lock go with it) and undoing that.
 */
import { describe, expect, it } from 'vitest';
import { applyFacilityEdit, blankFacility, DOOR_STYLES, NEW_MAP_H, NEW_MAP_W, TILE, WALL_STYLES, type Facility, type FacilityEdit } from '@institute/shared';

const apply = (f: Facility, e: FacilityEdit) => applyFacilityEdit(f, e);

/** A room: outer walls 100..109 x 100..107 (floor 101..108 x 101..106) on open ground. */
function room(): Facility {
  return apply(blankFacility(NEW_MAP_W, NEW_MAP_H, 'void'), { op: 'buildRoom', template: 'empty', x: 100, y: 100, w: 10, h: 8, manualWalls: true, furnish: false }).facility;
}

describe('door styles', () => {
  it('25 styles, each made for one of the wall types', () => {
    expect(DOOR_STYLES.length).toBe(25);
    expect(new Set(DOOR_STYLES.map((d) => d.id)).size).toBe(25);
    const walls = new Set<string>(WALL_STYLES.map((w) => w.id));
    for (const d of DOOR_STYLES) expect(walls.has(d.wall)).toBe(true);
    for (const w of WALL_STYLES) expect(DOOR_STYLES.some((d) => d.wall === w.id)).toBe(true);
  });

  it('a single door is one tile wide, a pair two; an unknown style is refused', () => {
    const f = room();
    const one = apply(f, { op: 'addDoor', x: 103, y: 100, kind: 'oak', id: 'd1' }).facility.doors.find((d) => d.id === 'd1')!;
    expect(one.kind).toBe('oak');
    expect(one.tiles.length).toBe(1);
    const two = apply(f, { op: 'addDoor', x: 103, y: 100, kind: 'gilded', id: 'd2' }).facility.doors.find((d) => d.id === 'd2')!;
    expect(two.tiles.length).toBe(2);
    expect(() => apply(f, { op: 'addDoor', x: 103, y: 100, kind: 'nope' as never })).toThrow();
  });

  it('a pair at the end of a wall takes the tile before it', () => {
    const f = room();
    // x 108 is the last wall tile before the corner (109): the pair is 107..108.
    const d = apply(f, { op: 'addDoor', x: 108, y: 100, kind: 'vault', id: 'v' }).facility.doors.find((x) => x.id === 'v')!;
    expect(d.tiles.map((t) => t.x).sort()).toEqual([107, 108]);
  });

  it('moving a door: one edit, style and lock kept, old place a wall again; undo puts it back', () => {
    let f = room();
    f = apply(f, { op: 'addDoor', x: 103, y: 100, kind: 'cell', id: 'c' }).facility;
    f = { ...f, doors: f.doors.map((d) => (d.id === 'c' ? { ...d, locked: true } : d)) };
    const W = f.floors[0].width;
    // To the left wall (vertical).
    const r = apply(f, { op: 'moveDoor', id: 'c', x: 100, y: 103 });
    const d = r.facility.doors.find((x) => x.id === 'c')!;
    expect(d.orientation).toBe('vertical');
    expect(d.kind).toBe('cell');
    expect(d.locked).toBe(true);
    expect(d.tiles).toEqual([{ x: 100, y: 103 }]);
    expect(r.facility.floors[0].tiles[100 * W + 103]).toBe(TILE.WALL);
    expect(r.facility.floors[0].tiles[103 * W + 100]).toBe(TILE.DOOR);
    expect(r.facility.doors.filter((x) => x.id === 'c').length).toBe(1);
    const back = apply(r.facility, r.inverse).facility;
    expect(back.doors.find((x) => x.id === 'c')!.tiles).toEqual([{ x: 103, y: 100 }]);
    expect(back.floors[0].tiles[103 * W + 100]).toBe(TILE.WALL);
  });

  it('a door cannot move into a corner, onto open floor or onto itself', () => {
    let f = room();
    f = apply(f, { op: 'addDoor', x: 103, y: 100, kind: 'oak', id: 'o' }).facility;
    expect(() => apply(f, { op: 'moveDoor', id: 'o', x: 100, y: 100 })).toThrow();
    expect(() => apply(f, { op: 'moveDoor', id: 'o', x: 104, y: 104 })).toThrow();
    expect(() => apply(f, { op: 'moveDoor', id: 'o', x: 103, y: 100 })).toThrow();
  });

  it('changing a door style', () => {
    let f = room();
    f = apply(f, { op: 'addDoor', x: 103, y: 100, kind: 'oak', id: 'o' }).facility;
    const r = apply(f, { op: 'setDoorKind', id: 'o', kind: 'crypt' });
    expect(r.facility.doors[0].kind).toBe('crypt');
    expect(apply(r.facility, r.inverse).facility.doors[0].kind).toBe('oak');
    expect(() => apply(f, { op: 'setDoorKind', id: 'o', kind: 'nope' as never })).toThrow();
  });
});
