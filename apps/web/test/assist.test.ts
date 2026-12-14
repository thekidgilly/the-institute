/**
 * Layout assist: rooms snap to walls (shared or lined up) and to equal gaps, floors snap flush to
 * walls, furniture lines up with walls, pieces and the room's middle, and a hallway rings a room.
 */
import { describe, expect, it } from 'vitest';
import { applyFacilityEdit, blankFacility, placementProblem, type Facility } from '@institute/shared';
import { ringAround, roomAtTile, roomRects, snapFloor, snapPiece, snapRoom } from '../src/game/assist';

function map(): Facility {
  let f = blankFacility(80, 60, 'void');
  // A: outer walls x 10..19, y 10..17.  B: x 26..33, y 10..17 (a 6-tile gap after A).
  f = applyFacilityEdit(f, { op: 'buildRoom', template: 'empty', x: 10, y: 10, w: 10, h: 8, manualWalls: true }).facility;
  f = applyFacilityEdit(f, { op: 'buildRoom', template: 'empty', x: 26, y: 10, w: 8, h: 8, manualWalls: true }).facility;
  return f;
}

describe('layout assist', () => {
  it('knows each room by its walls', () => {
    const f = map();
    expect(roomRects(f).map((r) => [r.x0, r.y0, r.x1, r.y1])).toEqual([
      [10, 10, 19, 17],
      [26, 10, 33, 17],
    ]);
    expect(roomAtTile(f, 10, 12)).toBe(roomRects(f)[0].id); // a wall counts as its room
  });

  it('snaps a new room onto a neighbour wall when the finger is on its border (shared wall), with a guide', () => {
    const f = map();
    // Dragging from below room A towards its bottom wall (17), the finger on the border of tile 18.
    const s = snapRoom(f, { x0: 12, y0: 30, x1: 18, y1: 18 }, { at: { x: 18, y: 17.55 } });
    expect(s.rect.y1).toBe(17); // onto A's bottom wall
    expect(s.snapped).toBe(true);
    expect(s.guides.some((g) => g.axis === 'y' && g.at === 17.5)).toBe(true);
    // The finger in the middle of the tile next to the wall: that tile, not the wall.
    expect(snapRoom(f, { x0: 12, y0: 30, x1: 18, y1: 18 }, { at: { x: 18, y: 18 } }).rect.y1).toBe(18);
    // Pressing a corner: the tile pressed, unless the finger is on the border next to a wall.
    expect(snapRoom(f, { x0: 20, y0: 25, x1: 20, y1: 25 }, { anchorOnly: true, at: { x: 20, y: 25 } }).rect.x0).toBe(20);
    expect(snapRoom(f, { x0: 20, y0: 25, x1: 20, y1: 25 }, { anchorOnly: true, at: { x: 19.55, y: 25 } }).rect.x0).toBe(19);
  });

  it('lines walls up and offers the gap already used between rooms', () => {
    const f = map();
    // A room to the right of B: its left edge moving, the finger near a 6-tile gap after B's wall at 33.
    const s = snapRoom(f, { x0: 50, y0: 10, x1: 41, y1: 17 }, { at: { x: 40.45, y: 17 } });
    expect(s.rect.y1).toBe(17);
    expect(s.rect.x1).toBe(40); // like A to B
    expect(s.gaps.find((g) => g.axis === 'x')).toMatchObject({ tiles: 6, equal: true });
    // A finger in the middle of the next tile gets a 7-tile gap: every gap can be made.
    expect(snapRoom(f, { x0: 50, y0: 10, x1: 41, y1: 17 }, { at: { x: 41, y: 17 } }).rect.x1).toBe(41);
  });

  it('snaps floor edges flush outside a wall for a hallway, and lays the tile pressed', () => {
    const f = map();
    const s = snapFloor(f, { x0: 12, y0: 19, x1: 21, y1: 20 }, { at: { x: 20.52, y: 20 } });
    expect(s.rect.x1).toBe(20); // just outside A's right wall (19)
    expect(s.guides.length).toBeGreaterThan(0);
    // A finger in the middle of the tile beyond the flush row lays that tile (the recording of 2026-12-14).
    expect(snapFloor(f, { x0: 12, y0: 19, x1: 21, y1: 20 }, { at: { x: 21, y: 20 } }).rect.x1).toBe(21);
    // The pressed tile never moves, even right next to a flush row.
    const a = snapFloor(f, { x0: 21, y0: 20, x1: 21, y1: 20 }, { anchorOnly: true, at: { x: 20.6, y: 20 } }).rect;
    expect([a.x0, a.y0]).toEqual([21, 20]);
  });

  it('pulls a piece against its room wall, or onto the room middle', () => {
    const f = map();
    // Inside A: inner bounds x 11..18 (w 8), y 11..16.
    // Held close to the wall (a drag between tiles): pulled onto it.
    const wall = snapPiece(f, { x: 11.45, y: 13, w: 2, h: 1 });
    expect(wall.x).toBe(11);
    expect(wall.guides.some((g) => g.kind === 'wall')).toBe(true);
    const mid = snapPiece(f, { x: 14.4, y: 13, w: 2, h: 1 });
    expect(mid.x).toBe(14); // (8 - 2) / 2 + 11
    expect(mid.guides.some((g) => g.kind === 'center')).toBe(true);
    // But the tile right next to the wall can still be reached.
    expect(snapPiece(f, { x: 12, y: 13, w: 2, h: 1 }).x).toBe(12);
  });

  it('never pulls a piece onto another one, and lets it sit right beside it', () => {
    let f = map();
    // A 2-wide chair inside A at x 14..15, y 13.
    f = applyFacilityEdit(f, { op: 'add', object: { type: 'prop', x: 14, y: 13, w: 2, h: 1, sprite: 'gh_chair_a' } }).facility;
    // A 1x1 piece held on the tile just left of the chair (x 13): it stays there, flush beside it,
    // instead of being pulled onto the chair's left edge.
    for (const at of [13, 13.3, 12.7]) {
      const s = snapPiece(f, { x: at, y: 13, w: 1, h: 1 });
      expect(s.x).toBe(13);
    }
    // Right of the chair, likewise.
    expect(snapPiece(f, { x: 16.2, y: 13, w: 1, h: 1 }).x).toBe(16);
  });

  it('rings a room with a hallway of open ground', () => {
    const f = map();
    const id = roomRects(f)[0].id;
    // A's outer rect is 10 x 8: a ring 2 wide is 14 x 12 minus 10 x 8.
    expect(ringAround(f, id, 2)).toHaveLength(14 * 12 - 10 * 8);
    // B is 6 tiles away, so a 2-wide ring never reaches it; and it never paints inside a room.
    expect(ringAround(f, id, 2).every((c) => c.x < 22)).toBe(true);
  });

  it('lets furniture into a room with no door yet, but never splits a room in two', () => {
    const f = map();
    // Room A has no door: placing a desk in it is fine.
    expect(placementProblem(f, { type: 'desk', x: 12, y: 12, w: 2, h: 1 })).toBeNull();
    // A shelf right across A's floor (inner x 11..18) would cut it in two.
    expect(placementProblem(f, { type: 'shelf', x: 11, y: 13, w: 8, h: 1 })).toMatch(/cut part of the facility off/);
  });
});
