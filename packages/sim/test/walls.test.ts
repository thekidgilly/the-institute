/**
 * Wall types (Library → Walls): a straight wall keeps the type it was drawn with, a room drawn
 * with a type has it on its inside walls, a tap changes a room's or a wall run's type, and undo
 * (including undo of the eraser and of opening a wall) puts the type back.
 */
import { describe, expect, it } from 'vitest';
import { applyFacilityEdit, blankFacility, NEW_MAP_H, NEW_MAP_W, TILE, LIBRARY_WALL_STYLES, WALL_STYLES, type Facility, type FacilityEdit } from '@institute/shared';

function map(): Facility {
  return blankFacility(NEW_MAP_W, NEW_MAP_H, 'void');
}
const apply = (f: Facility, e: FacilityEdit) => applyFacilityEdit(f, e);

describe('wall types', () => {
  it('lists sixteen Library materials and accepts the original seven wall IDs', () => {
    expect(LIBRARY_WALL_STYLES).toHaveLength(16);
    expect(WALL_STYLES).toHaveLength(23);
    expect(WALL_STYLES[0].id).toBe('panel');
    expect(new Set(WALL_STYLES.map((w) => w.id)).size).toBe(23);
  });

  it('a straight wall keeps its type; opening it and undoing builds the same wall back', () => {
    let f = map();
    const W = f.floors[0].width;
    const cells = [100, 101, 102, 103].map((x) => ({ x, y: 50 }));
    const r = apply(f, { op: 'setTiles', cells, tile: 'wall', style: 'brick' });
    f = r.facility;
    for (const c of cells) {
      expect(f.floors[0].tiles[c.y * W + c.x]).toBe(TILE.WALL);
      expect(f.floors[0].walls?.[c.y * W + c.x]).toBe('brick');
    }
    // The standard panel is stored as '' (the default).
    const p = apply(f, { op: 'setTiles', cells: [{ x: 104, y: 50 }], tile: 'wall', style: 'panel' }).facility;
    expect(p.floors[0].walls?.[50 * W + 104]).toBe('');
    // Open one tile, then undo: brick again.
    const open = apply(f, { op: 'setTiles', cells: [{ x: 101, y: 50 }], tile: 'floor' });
    expect(open.facility.floors[0].tiles[50 * W + 101]).not.toBe(TILE.WALL);
    const back = apply(open.facility, open.inverse);
    expect(back.facility.floors[0].tiles[50 * W + 101]).toBe(TILE.WALL);
    expect(back.facility.floors[0].walls?.[50 * W + 101]).toBe('brick');
  });

  it('a new wall where an old one stood does not keep the old type', () => {
    let f = map();
    const W = f.floors[0].width;
    f = apply(f, { op: 'setTiles', cells: [{ x: 90, y: 40 }], tile: 'wall', style: 'concrete' }).facility;
    f = apply(f, { op: 'erase', cells: [{ x: 90, y: 40 }] }).facility;
    f = apply(f, { op: 'setTiles', cells: [{ x: 90, y: 40 }], tile: 'wall' }).facility;
    expect(f.floors[0].walls?.[40 * W + 90]).toBe('');
  });

  it('undo of the eraser puts a wall back with its type', () => {
    let f = map();
    const W = f.floors[0].width;
    f = apply(f, { op: 'setTiles', cells: [{ x: 80, y: 30 }, { x: 81, y: 30 }], tile: 'wall', style: 'walnut' }).facility;
    const er = apply(f, { op: 'erase', cells: [{ x: 80, y: 30 }, { x: 81, y: 30 }] });
    const back = apply(er.facility, er.inverse).facility;
    expect(back.floors[0].walls?.[30 * W + 80]).toBe('walnut');
    expect(back.floors[0].walls?.[30 * W + 81]).toBe('walnut');
  });

  it('a room drawn with a wall type has it; setRoom changes it and undo puts it back', () => {
    let f = map();
    f = apply(f, { op: 'buildRoom', template: 'empty', x: 100, y: 100, w: 8, h: 6, manualWalls: true, furnish: false, wall: 'obsidian' }).facility;
    const room = f.rooms.find((r) => r.manualWalls)!;
    expect(room.wall).toBe('obsidian');
    // No door and no windows come with it.
    expect(f.doors.filter((d) => d.areaA === room.id || d.areaB === room.id)).toEqual([]);
    const W = f.floors[0].width;
    for (let y = 100; y < 106; y++) for (let x = 100; x < 108; x++) expect(f.floors[0].tiles[y * W + x]).not.toBe(TILE.GLASS);
    const ch = apply(f, { op: 'setRoom', id: room.id, patch: { wall: 'tile' } });
    expect(ch.facility.rooms.find((r) => r.id === room.id)!.wall).toBe('tile');
    const std = apply(ch.facility, { op: 'setRoom', id: room.id, patch: { wall: null } });
    expect(std.facility.rooms.find((r) => r.id === room.id)!.wall).toBeUndefined();
    const undo = apply(ch.facility, ch.inverse).facility;
    expect(undo.rooms.find((r) => r.id === room.id)!.wall).toBe('obsidian');
    // Moving the room keeps its walls' type.
    const moved = apply(undo, { op: 'moveRoom', id: room.id, dx: 3, dy: 0 }).facility;
    expect(moved.rooms.find((r) => r.id === room.id)!.wall).toBe('obsidian');
    expect(() => apply(f, { op: 'setRoom', id: room.id, patch: { wall: 'nope' } })).toThrow();
  });

  it('styleWalls changes a run of walls and undoes', () => {
    let f = map();
    const W = f.floors[0].width;
    f = apply(f, { op: 'setTiles', cells: [{ x: 60, y: 60 }, { x: 61, y: 60 }], tile: 'wall' }).facility;
    const r = apply(f, { op: 'styleWalls', cells: [{ x: 60, y: 60, style: 'padded' }, { x: 61, y: 60, style: 'padded' }, { x: 62, y: 60, style: 'padded' }] });
    expect(r.facility.floors[0].walls?.[60 * W + 60]).toBe('padded');
    expect(r.facility.floors[0].walls?.[60 * W + 62] ?? '').toBe(''); // not a wall: left alone
    const back = apply(r.facility, r.inverse).facility;
    expect(back.floors[0].walls?.[60 * W + 60]).toBe('');
    expect(() => apply(r.facility, { op: 'styleWalls', cells: [{ x: 60, y: 60, style: 'padded' }] })).toThrow();
  });
});
