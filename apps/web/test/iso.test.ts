/**
 * Isometric projection: tiles map to 2:1 diamonds and back, depth grows toward the viewer, and the
 * cut-away rule keeps every room's floor visible.
 */
import { createSeedWorld, TILE } from '@institute/shared';
import { describe, expect, it } from 'vitest';
import { fromIso, HH, HW, iso, isoBounds, isoDepth, wallIsTall } from '../src/game/iso/iso';

const world = createSeedWorld();
const floor = world.facility.floors[0];

describe('isometric projection', () => {
  it('maps tiles to 2:1 diamonds and back', () => {
    expect(iso(1, 0)).toEqual({ x: HW, y: HH });
    expect(iso(0, 1)).toEqual({ x: -HW, y: HH });
    for (const [x, y] of [
      [0, 0],
      [12.5, 3.25],
      [-40, 90],
      [123, 63],
    ]) {
      const p = iso(x, y);
      const t = fromIso(p.x, p.y);
      expect(t.x).toBeCloseTo(x, 9);
      expect(t.y).toBeCloseTo(y, 9);
    }
  });
  it('sorts things nearer the viewer (south-east) in front', () => {
    expect(isoDepth(5, 5)).toBeGreaterThan(isoDepth(4, 5));
    expect(isoDepth(5, 5)).toBeGreaterThan(isoDepth(5, 4));
  });
  it('bounds a rectangle of tiles', () => {
    const b = isoBounds({ x: 0, y: 0, w: floor.width, h: floor.height });
    expect(b.w).toBe((floor.width + floor.height) * HW);
    expect(b.h).toBe((floor.width + floor.height) * HH);
  });
  it('cuts away every wall that stands in front of a floor', () => {
    const walk = (t: number) => t === TILE.FLOOR || t === TILE.HALL || t === TILE.DOOR;
    let tall = 0;
    let low = 0;
    for (let y = 1; y < floor.height; y++)
      for (let x = 1; x < floor.width; x++) {
        if (floor.tiles[y * floor.width + x] !== TILE.WALL) continue;
        const behind = [floor.tiles[(y - 1) * floor.width + x], floor.tiles[y * floor.width + x - 1], floor.tiles[(y - 1) * floor.width + x - 1]];
        if (wallIsTall(floor, x, y)) {
          tall++;
          expect(behind.some(walk)).toBe(false);
        } else low++;
      }
    expect(tall).toBeGreaterThan(50);
    expect(low).toBeGreaterThan(50);
  });
});
