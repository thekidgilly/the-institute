/**
 * Isometric projection for the renderer (the simulation stays on its square tile grid).
 *
 * A tile is a 2:1 diamond, ISO_W pixels wide and ISO_H tall. Tile (x, y) has its north corner at
 * iso(x, y): +x runs down-right on screen, +y down-left. Lines along either axis are clean 2:1
 * pixel stair steps. Heights are screen pixels straight up.
 *
 *          north
 *    west   /\   east (+x)
 *  (+y)    \/
 *          south (the corner nearest the viewer)
 */
import { TILE, type FacilityFloor } from '@institute/shared';

export const ISO_W = 32;
export const ISO_H = 16;
export const HW = ISO_W / 2;
export const HH = ISO_H / 2;
/** Height of a full wall in pixels (a person is about 31). */
export const WALL_H = 42;
/** Height of a cut-away front wall. */
export const WALL_LOW = 7;
/**
 * Screen pixels per tile for framing shots (a tile's diagonal is about 22.6 px across; shots are
 * given in tiles across the short side of the frame).
 */
export const ISO_SPAN_PX = 22;

export function iso(x: number, y: number): { x: number; y: number } {
  return { x: (x - y) * HW, y: (x + y) * HH };
}
export const isoX = (x: number, y: number) => (x - y) * HW;
export const isoY = (x: number, y: number) => (x + y) * HH;

/** Screen (world pixel) position back to tile coordinates on the ground plane. */
export function fromIso(px: number, py: number): { x: number; y: number } {
  return { x: (px / HW + py / HH) / 2, y: (py / HH - px / HW) / 2 };
}

/** Depth for sorting things standing on the ground at tile (x, y): further south-east is nearer. */
export function isoDepth(x: number, y: number): number {
  return (x + y) * HH;
}

/** World-pixel bounds of a tile rectangle (ground only). */
export function isoBounds(r: { x: number; y: number; w: number; h: number }): { x: number; y: number; w: number; h: number } {
  const left = isoX(r.x, r.y + r.h);
  const right = isoX(r.x + r.w, r.y);
  const top = isoY(r.x, r.y);
  const bottom = isoY(r.x + r.w, r.y + r.h);
  return { x: left, y: top, w: right - left, h: bottom - top };
}

const walkable = (t: number) => t === TILE.FLOOR || t === TILE.HALL || t === TILE.DOOR;

export function tileAtF(floor: FacilityFloor, x: number, y: number): number {
  return x < 0 || y < 0 || x >= floor.width || y >= floor.height ? TILE.ROCK : floor.tiles[y * floor.width + x];
}

/**
 * Walls are cut away where they would hide a floor behind them: a wall with walkable floor to its
 * north, west or north-west stands low; back walls (nothing walkable behind) stand full height.
 */
export function wallIsTall(floor: FacilityFloor, x: number, y: number): boolean {
  return !(walkable(tileAtF(floor, x, y - 1)) || walkable(tileAtF(floor, x - 1, y)) || walkable(tileAtF(floor, x - 1, y - 1)));
}
