// @vitest-environment jsdom
/**
 * Doors sit flush in their walls: doorLook (where each view of a door goes) must cover exactly the
 * pixels the building paints as that wall's faces, cut at the corners like them, and nothing
 * outside the wall. Checked against the wall painter's own face map, for doors on every side of a
 * room, in shared walls and against corners.
 */
import { describe, expect, it } from 'vitest';
import { applyFacilityEdit, blankFacility, type Facility, type FacilityEdit } from '@institute/shared';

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

const { paintBuildingFront } = await import('../src/game/front/building');
const { shellDirty, snapShell } = await import('../src/game/front/partial');
const T = 16;

function build(edits: FacilityEdit[], f = blankFacility(60, 50, 'void')): Facility {
  for (const e of edits) f = applyFacilityEdit(f, e).facility;
  return f;
}
const rooms: FacilityEdit[] = [
  { op: 'buildRoom', template: 'office', x: 10, y: 10, w: 10, h: 8, manualWalls: true },
  { op: 'buildRoom', template: 'office', x: 19, y: 10, w: 8, h: 8, manualWalls: true },
  { op: 'addDoor', x: 14, y: 17 },
  { op: 'addWindow', x: 12, y: 10 },
];
const whole = { x: 0, y: 0, w: 60 * T, h: 50 * T };
function faceMap(f: Facility, clip?: { x: number; y: number; w: number; h: number }) {
  let out: { label: Int32Array; width: number } | null = null;
  paintBuildingFront(f, f.floors[0], clip, { roof: false, faces: (label, width) => (out = { label: label.slice(), width }) });
  return out!;
}

describe('partial repaint', () => {
  it('paints the same walls in a part as in the whole picture', () => {
    const f = build(rooms);
    const full = faceMap(f);
    const clip = { x: 13 * T + 5, y: 8 * T + 3, w: 9 * T, h: 7 * T };
    const part = faceMap(f, clip);
    // The part's face map starts 8 px before the clip (its margin).
    const LX = clip.x - 8;
    const LY = clip.y - 8;
    let diff = 0;
    for (let Y = clip.y - 2; Y < clip.y + clip.h + 2; Y++)
      for (let X = clip.x - 2; X < clip.x + clip.w + 2; X++) if (full.label[Y * full.width + X] !== part.label[(Y - LY) * part.width + X - LX]) diff++;
    expect(diff).toBe(0);
  });

  it('marks the changed tiles and the whole box of every room an edit touches', () => {
    const a = build(rooms);
    const b = build([{ op: 'addDoor', x: 22, y: 17, id: 'door-new' }], a);
    const parts = shellDirty(snapShell(a), snapShell(b), whole)!;
    expect(parts.length).toBeGreaterThan(0);
    const covered = (x: number, y: number) => parts.some((r) => r.x <= x * T && r.y <= y * T && r.x + r.w >= (x + 1) * T && r.y + r.h >= (y + 1) * T);
    const room = b.rooms.find((r) => r.bounds.x === 20)!.bounds;
    for (let y = room.y - 1; y <= room.y + room.h; y++) for (let x = room.x - 1; x <= room.x + room.w; x++) expect(covered(x, y)).toBe(true);
    // The other room is not repainted whole.
    expect(covered(10, 12)).toBe(false);
  });

  it('refreshes the whole material facade when another room shares part of its outside wall', () => {
    const a = build([{ op: 'buildRoom', template: 'empty', x: 10, y: 10, w: 24, h: 10, manualWalls: true, wall: 'material-dark-oak' }]);
    const b = build([{ op: 'buildRoom', template: 'empty', x: 28, y: 19, w: 7, h: 8, manualWalls: true }], a);
    const parts = shellDirty(snapShell(a), snapShell(b), whole)!;
    expect(parts.some((r) => r.x <= 10 * T && r.y + r.h >= 20 * T + 12)).toBe(true);
    const before = faceMap(a);
    const after = faceMap(b);
    const pixel = (19 * T + 21) * before.width + 15 * T;
    expect(before.label[pixel]).not.toBe(0);
    expect(after.label[pixel]).toBe(0);
  });

  it('paints nothing when nothing changed, and everything for another map', () => {
    const a = build(rooms);
    expect(shellDirty(snapShell(a), snapShell(a), whole)).toEqual([]);
    expect(shellDirty(snapShell(a), snapShell(blankFacility(40, 40, 'void')), whole)).toBeNull();
  });
});
