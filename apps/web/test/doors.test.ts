// @vitest-environment jsdom
/**
 * Doors sit flush in their walls: doorLook (where each view of a door goes) must cover exactly the
 * pixels the building paints as that wall's faces, cut at the corners like them, and nothing
 * outside the wall. Checked against the wall painter's own face map, for doors on every side of a
 * room, in shared walls and against corners.
 */
import { describe, expect, it } from 'vitest';
import { applyFacilityEdit, blankFacility, TILE, type Door, type Facility, type FacilityEdit } from '@institute/shared';

// jsdom cannot draw: a 2D context that does nothing (the face map is all this test reads).
const fakeCtx: object = new Proxy(
  {},
  {
    get: (_t, k) => {
      if (k === 'canvas') return document.createElement('canvas');
      if (k === 'getImageData' || k === 'createImageData') return (w = 1, h = 1) => ({ data: new Uint8ClampedArray(4 * (w || 1) * (h || 1)), width: w, height: h });
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => ({ addColorStop: () => {} });
      if (k === 'measureText') return () => ({ width: 10 });
      return () => {};
    },
    set: () => true,
  },
);
HTMLCanvasElement.prototype.getContext = function (type: string) {
  return type === '2d' ? fakeCtx : null;
} as never;

const { doorLook, DOOR_VIEW, materialRoomAt, paintBuildingFront } = await import('../src/game/front/building');
const { MATERIAL_FRONT_IN, MATERIAL_FRONT_OUT } = await import('../src/game/front/wallShell');
const T = 16;

function build(edits: FacilityEdit[]): Facility {
  let f = blankFacility(60, 50, 'void');
  for (const e of edits) f = applyFacilityEdit(f, e).facility;
  return f;
}

/** The painter's face map: box index * 4 + face (0 back, 1 left, 2 right, 3 front), 0 = none. */
function faces(f: Facility): { label: Int32Array; width: number } {
  let out: { label: Int32Array; width: number } | null = null;
  paintBuildingFront(f, f.floors[0], undefined, { roof: false, faces: (label, width) => (out = { label: label.slice(), width }) });
  return out!;
}

function boxes(f: Facility): { x: number; y: number; w: number; h: number }[] {
  return [...f.rooms.map((r) => r.bounds), ...f.hallways.filter((h) => !h.outdoor).flatMap((h) => h.rects)];
}

/** Every pixel of every door's look agrees with the painter, and no face of the door is missed. */
function check(f: Facility): { views: string[] } {
  const { label, width } = faces(f);
  const bx = boxes(f);
  const views: string[] = [];
  for (const d of f.doors) {
    const look = doorLook(f, d);
    const horizontal = d.orientation === 'horizontal';
    const own = (L: number): number => {
      if (!L) return 0;
      const r = bx[(L >> 2) - 1];
      const kind = L & 3;
      if (horizontal && kind === 0 && r.y - 1 === look.ty) return DOOR_VIEW.back;
      if (horizontal && kind === 3 && r.y + r.h === look.ty) return DOOR_VIEW.front;
      if (!horizontal && kind === 1 && r.x - 1 === look.tx) return DOOR_VIEW.left;
      if (!horizontal && kind === 2 && r.x + r.w === look.tx) return DOOR_VIEW.right;
      return DOOR_VIEW.other;
    };
    const inDoor = (X: number, Y: number) => d.tiles.some((t) => X >= t.x * T && X < (t.x + 1) * T && Y >= t.y * T && Y < (t.y + 1) * T);
    for (let j = 0; j < look.h; j++)
      for (let i = 0; i < look.w; i++) {
        const X = look.x + i;
        const Y = look.y + j;
        const v = look.px[j * look.w + i];
        const L = label[Y * width + X];
        if (v === DOOR_VIEW.top) {
          expect(L, `${d.id} top at ${X},${Y}`).toBe(0);
          expect(inDoor(X, Y)).toBe(true);
        } else if (v === DOOR_VIEW.none) expect(L, `${d.id} none at ${X},${Y}`).toBe(0);
        else expect(own(L), `${d.id} view at ${X},${Y}`).toBe(v);
      }
    // Nothing of the door's own faces left out of its picture.
    const len = d.tiles.length;
    const R = horizontal ? { x: look.tx * T, y: look.ty * T - T - MATERIAL_FRONT_IN, w: len * T, h: 2 * T + MATERIAL_FRONT_IN + 13 } : { x: look.tx * T - 4, y: look.ty * T, w: T + 8, h: len * T };
    for (let Y = R.y; Y < R.y + R.h; Y++)
      for (let X = R.x; X < R.x + R.w; X++) {
        const v = own(label[Y * width + X]);
        if (v === 0 || v === DOOR_VIEW.other) continue;
        const i = X - look.x;
        const j = Y - look.y;
        expect(i >= 0 && j >= 0 && i < look.w && j < look.h && look.px[j * look.w + i] === v, `${d.id} missed ${X},${Y}`).toBe(true);
      }
    views.push([look.back && 'back', look.front && 'front', look.left && 'left', look.right && 'right'].filter(Boolean).join('+'));
  }
  return { views };
}

describe('doors in walls', () => {
  it('shows a door on the one face of a single wall, on each side of a room', () => {
    const f = build([
      { op: 'buildRoom', x: 10, y: 10, w: 10, h: 8, manualWalls: true },
      { op: 'addDoor', x: 14, y: 10, kind: 'standard' },
      { op: 'addDoor', x: 14, y: 17, kind: 'oak' },
      { op: 'addDoor', x: 10, y: 13, kind: 'vault' },
      { op: 'addDoor', x: 19, y: 13, kind: 'barn' },
    ]);
    expect(f.doors).toHaveLength(4);
    expect(check(f).views).toEqual(['back', 'front', 'left', 'right']);
  });

  it('nothing hangs outside the wall: a back door stays within its tile and the face below it', () => {
    const f = build([
      { op: 'buildRoom', x: 10, y: 10, w: 10, h: 8, manualWalls: true },
      { op: 'addDoor', x: 14, y: 10, kind: 'standard' },
      { op: 'addDoor', x: 14, y: 17, kind: 'standard' },
      { op: 'addDoor', x: 10, y: 13, kind: 'standard' },
    ]);
    const [back, front, left] = f.doors.map((d) => doorLook(f, d));
    // The back wall's door: from the wall tile's top down to the face's foot (13 px into the room).
    expect([back.y, back.y + back.h]).toEqual([10 * T - 3, 11 * T + 13]);
    // The front wall's door: from its raised face (8 px over the floor) to the wall tile's foot.
    expect([front.y, front.y + front.h]).toEqual([17 * T - 8, 18 * T]);
    // The left wall's door: from the wall tile's outer edge to its face's foot (4 px over the floor).
    expect([left.x, left.x + left.w]).toEqual([10 * T, 11 * T + 4]);
  });

  it('fills the taller exterior face of a Library material and keeps the doorway open to the grid', () => {
    const f = build([
      { op: 'buildRoom', template: 'empty', x: 10, y: 10, w: 10, h: 8, manualWalls: true, wall: 'material-gold-marble' },
      { op: 'addDoor', x: 14, y: 17, kind: 'gilded' },
    ]);
    const look = doorLook(f, f.doors[0]);
    expect(check(f).views).toEqual(['front']);
    expect(look.elevations?.front[0]?.upright).toBe(true);
    expect(look.y + look.h).toBe(17 * T + MATERIAL_FRONT_OUT);
  });

  it('projects each outside corner at full face height and follows the angle when a door meets it', () => {
    const f = build([
      { op: 'buildRoom', template: 'empty', x: 10, y: 10, w: 16, h: 14, manualWalls: true, wall: 'material-dark-oak' },
      { op: 'addDoor', x: 11, y: 23, kind: 'oak' },
      { op: 'addDoor', x: 24, y: 10, kind: 'oak' },
      { op: 'addDoor', x: 10, y: 15, kind: 'standard' },
    ]);
    expect(check(f).views).toEqual(['front', 'back', 'left']);
    const face = doorLook(f, f.doors[0]).elevations!.front.filter((e) => e !== undefined);
    expect(face[0].top).toBeLessThan(face.at(-1)!.top);
    expect(face[0].bottom - face[0].top).toBe(face.at(-1)!.bottom - face.at(-1)!.top);
  });

  it('picks projected front and back wall pixels outside the room grid', () => {
    const f = build([
      { op: 'buildRoom', template: 'empty', x: 10, y: 10, w: 16, h: 14, manualWalls: true, wall: 'material-black-obsidian' },
    ]);
    const room = f.rooms.find((r) => r.wall === 'material-black-obsidian')!;
    const x = 16.5 * T;
    expect(materialRoomAt(f, x, 23 * T + T + 4)?.id).toBe(room.id);
    expect(materialRoomAt(f, x, 10 * T - 3)?.id).toBe(room.id);
    // The first straight column starts just after the diagonal return.
    const columnX = room.bounds.x * T + 24.5;
    const frontRail = 23 * T - MATERIAL_FRONT_IN;
    const backRail = room.bounds.y * T - 28;
    for (const rail of [frontRail, backRail]) {
      expect(materialRoomAt(f, columnX, rail - 1)?.id).toBe(room.id);
      expect(materialRoomAt(f, columnX + 22, rail - 1)).toBeUndefined();
    }
    expect(materialRoomAt(f, x, 23 * T + MATERIAL_FRONT_OUT + 1)).toBeUndefined();
    expect(materialRoomAt(f, x, 16 * T)).toBeUndefined();
  });

  it('adds a cap at each outside side junction at the height of its diagonal rail', async () => {
    const { materialWallShell, MATERIAL_FRONT_IN } = await import('../src/game/front/wallShell');
    const bounds = { x: 9, y: 9, w: 15, h: 16 };
    const solid = () => true;
    const shell = materialWallShell(bounds, solid, () => true, () => 28);
    expect(shell.caps).toHaveLength(4);
    const south = shell.caps.slice(2);
    expect(south.map((cap) => cap.y)).toEqual([0, 0].map(() => (bounds.y + bounds.h) * T - MATERIAL_FRONT_IN - T - 2));
    expect(south.map((cap) => cap.mirror)).toEqual([false, true]);
    expect(materialWallShell({ ...bounds, w: 1 }, solid, () => true, () => 28).caps).toHaveLength(4);
    expect(materialWallShell(bounds, solid, () => false, () => 28).caps).toHaveLength(0);
  });

  it('shows both faces of a door in a shared wall, the doorway between them', () => {
    const f = build([
      { op: 'buildRoom', x: 10, y: 10, w: 8, h: 7, manualWalls: true },
      { op: 'buildRoom', x: 17, y: 10, w: 7, h: 7, manualWalls: true },
      { op: 'buildRoom', x: 10, y: 16, w: 8, h: 6, manualWalls: true },
      { op: 'addDoor', x: 17, y: 12, kind: 'standard' },
      { op: 'addDoor', x: 13, y: 16, kind: 'gilded' },
    ]);
    expect(check(f).views).toEqual(['left+right', 'back+front']);
    const [side, wall] = f.doors.map((d) => doorLook(f, d));
    expect(side.top).toEqual({ a: 7, b: 9 });
    // (The doorway between the faces: what the taller back wall leaves of the wall's thickness.)
    expect(wall.top).toEqual({ a: 8, b: 9 });
  });

  it('is cut at the corners exactly like the walls', () => {
    const f = build([
      { op: 'buildRoom', x: 10, y: 10, w: 8, h: 7, manualWalls: true },
      { op: 'buildRoom', x: 17, y: 10, w: 6, h: 7, manualWalls: true },
      { op: 'buildRoom', x: 10, y: 16, w: 8, h: 5, manualWalls: true },
      { op: 'addDoor', x: 11, y: 10, kind: 'standard' },
      { op: 'addDoor', x: 15, y: 16, kind: 'standard' },
      { op: 'addDoor', x: 10, y: 11, kind: 'standard' },
      { op: 'addDoor', x: 17, y: 14, kind: 'standard' },
      { op: 'addDoor', x: 22, y: 11, kind: 'oak' },
      { op: 'addDoor', x: 20, y: 16, kind: 'oak' },
    ]);
    expect(f.doors).toHaveLength(6);
    check(f);
    // The corner door in the back wall gives way to the side wall's face at the mitre.
    const corner = doorLook(f, f.doors[0]);
    expect([...corner.px].includes(DOOR_VIEW.other)).toBe(true);
  });

  it('tells a door in a wall with no room on either side apart (the doorway only)', () => {
    const f = build([{ op: 'buildRoom', x: 10, y: 10, w: 8, h: 7, manualWalls: true }]);
    const fl = f.floors[0];
    // A wall tile on the map with the room's door edit rules aside: the look is the tile itself.
    const d: Door = { id: 'd', floorId: fl.id, tiles: [{ x: 30, y: 30 }], orientation: 'horizontal', areaA: '', areaB: '', locked: false, accessLevel: 0, kind: 'standard' };
    const g = { ...f, floors: [{ ...fl, tiles: fl.tiles.map((t, i) => (i === 30 * fl.width + 30 ? TILE.DOOR : t)) }] };
    const look = doorLook(g, d);
    expect([look.back, look.front, look.left, look.right]).toEqual([false, false, false, false]);
    expect([look.x, look.y, look.w, look.h]).toEqual([30 * T, 30 * T, T, T]);
  });
});
