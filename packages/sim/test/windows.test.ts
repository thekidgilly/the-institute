/**
 * Windows on a map you build: the 25 styles, set into a wall one to three tiles wide (glass tiles),
 * taken out, moved to another wall and restyled as single undoable edits, and kept true to their
 * walls when the eraser, a room move or a resize changes them.
 */
import { describe, expect, it } from 'vitest';
import { applyFacilityEdit, blankFacility, NEW_MAP_H, NEW_MAP_W, TILE, WINDOW_STYLES, type Facility, type FacilityEdit } from '@institute/shared';

const apply = (f: Facility, e: FacilityEdit) => applyFacilityEdit(f, e);
const tile = (f: Facility, x: number, y: number) => f.floors[0].tiles[y * f.floors[0].width + x];

/** A room: outer walls 100..109 x 100..107 (floor 101..108 x 101..106) on open ground. */
function room(): Facility {
  return apply(blankFacility(NEW_MAP_W, NEW_MAP_H, 'void'), { op: 'buildRoom', template: 'empty', x: 100, y: 100, w: 10, h: 8, manualWalls: true, furnish: false }).facility;
}

describe('window styles', () => {
  it('25 styles, one to three tiles wide', () => {
    expect(WINDOW_STYLES.length).toBe(25);
    expect(new Set(WINDOW_STYLES.map((w) => w.id)).size).toBe(25);
    for (const w of WINDOW_STYLES) expect([1, 2, 3]).toContain(w.w);
  });

  it('goes into a wall as wide as its style, its tiles turned to glass, on every side of a room', () => {
    const f = room();
    const one = apply(f, { op: 'addWindow', x: 104, y: 100, kind: 'porthole', id: 'w1' }).facility;
    const w1 = one.windows!.find((w) => w.id === 'w1')!;
    expect(w1).toMatchObject({ orientation: 'horizontal', kind: 'porthole', tiles: [{ x: 104, y: 100 }] });
    expect(tile(one, 104, 100)).toBe(TILE.GLASS);
    // Three wide, centred on the tile.
    const three = apply(f, { op: 'addWindow', x: 104, y: 107, kind: 'observation', id: 'w3' }).facility.windows![0];
    expect(three.tiles.map((t) => t.x)).toEqual([103, 104, 105]);
    // Side walls: down the wall.
    const side = apply(f, { op: 'addWindow', x: 100, y: 103, kind: 'control', id: 's' }).facility.windows![0];
    expect(side.orientation).toBe('vertical');
    expect(side.tiles.map((t) => t.y)).toEqual([103, 104]);
    // Against the corner, a wide window shifts along the wall to fit.
    const end = apply(f, { op: 'addWindow', x: 108, y: 100, kind: 'clerestory', id: 'c' }).facility.windows![0];
    expect(end.tiles.map((t) => t.x)).toEqual([106, 107, 108]);
  });

  it('refuses corners, floors, glass already there and unknown styles', () => {
    const f = room();
    expect(() => apply(f, { op: 'addWindow', x: 100, y: 100, kind: 'sash' })).toThrow(/corner/);
    expect(() => apply(f, { op: 'addWindow', x: 104, y: 103, kind: 'sash' })).toThrow(/walls/);
    const g = apply(f, { op: 'addWindow', x: 104, y: 100, kind: 'sash', id: 'a' }).facility;
    expect(() => apply(g, { op: 'addWindow', x: 104, y: 100, kind: 'sash' })).toThrow(/already/);
    expect(() => apply(f, { op: 'addWindow', x: 104, y: 100, kind: 'nope' as never })).toThrow();
  });

  it('comes out, moves and changes style as one undoable edit each', () => {
    const f = apply(room(), { op: 'addWindow', x: 104, y: 100, kind: 'picture', id: 'p' }).facility;
    const before = f.windows![0];
    // Out: the wall closes.
    const out = apply(f, { op: 'removeWindow', id: 'p' });
    expect(out.facility.windows).toEqual([]);
    expect(before.tiles.every((t) => tile(out.facility, t.x, t.y) === TILE.WALL)).toBe(true);
    const back = apply(out.facility, out.inverse);
    expect(back.facility.windows).toEqual([before]);
    // Moved to the left wall: turned to run down it, style and id kept; undo puts it back exactly.
    const moved = apply(f, { op: 'moveWindow', id: 'p', x: 100, y: 104 });
    const m = moved.facility.windows![0];
    expect(m).toMatchObject({ id: 'p', kind: 'picture', orientation: 'vertical' });
    expect(before.tiles.every((t) => tile(moved.facility, t.x, t.y) === TILE.WALL)).toBe(true);
    const undone = apply(moved.facility, moved.inverse).facility;
    expect(undone.windows).toEqual([before]);
    expect(m.tiles.every((t) => tile(undone, t.x, t.y) === TILE.WALL)).toBe(true);
    // Restyled.
    const re = apply(f, { op: 'setWindowKind', id: 'p', kind: 'stained' });
    expect(re.facility.windows![0].kind).toBe('stained');
    expect(apply(re.facility, re.inverse).facility.windows![0].kind).toBe('picture');
  });

  it('the eraser takes a window out whole, and its undo puts it back', () => {
    const f = apply(room(), { op: 'addWindow', x: 104, y: 107, kind: 'observation', id: 'o' }).facility;
    const er = apply(f, { op: 'erase', cells: [{ x: 104, y: 107 }] });
    expect(er.facility.windows).toEqual([]);
    expect(tile(er.facility, 103, 107)).toBe(TILE.WALL);
    expect(tile(er.facility, 105, 107)).toBe(TILE.WALL);
    const back = apply(er.facility, er.inverse).facility;
    expect(back.windows).toEqual(f.windows);
    expect([103, 104, 105].every((x) => tile(back, x, 107) === TILE.GLASS)).toBe(true);
  });

  it('travels with its wall when the room is moved or resized', () => {
    const f = apply(room(), { op: 'addWindow', x: 104, y: 100, kind: 'control', id: 'c' }).facility;
    const was = f.windows![0].tiles;
    const id = f.rooms.find((r) => r.id !== 'open-ground')!.id;
    const moved = apply(f, { op: 'moveRoom', id, dx: 3, dy: 2 }).facility;
    expect(moved.windows![0].tiles).toEqual(was.map((t) => ({ x: t.x + 3, y: t.y + 2 })));
    expect(moved.windows![0].tiles.every((t) => tile(moved, t.x, t.y) === TILE.GLASS)).toBe(true);
    // Resized from the right: the top wall's window stays where it is along the wall.
    const wider = apply(f, { op: 'resizeRoom', id, x: 100, y: 100, w: 13, h: 8 }).facility;
    expect(wider.windows![0].tiles).toEqual(was);
  });

  it('plain glass from before styles still toggles, and a styled window taken off that way goes whole', () => {
    const f = apply(room(), { op: 'addWindow', x: 104, y: 100, kind: 'picture', id: 'p' }).facility;
    const off = apply(f, { op: 'setWindow', x: 105, y: 100, glazed: false }).facility;
    expect(off.windows).toEqual([]);
    expect([104, 105].every((x) => tile(off, x, 100) === TILE.WALL)).toBe(true);
    const glass = apply(room(), { op: 'setWindow', x: 102, y: 100, glazed: true }).facility;
    expect(tile(glass, 102, 100)).toBe(TILE.GLASS);
    expect(glass.windows ?? []).toEqual([]);
  });
});
