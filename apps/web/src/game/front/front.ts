/**
 * The front-facing camera (3/4 top-down, like a classic pixel RPG): the floor is seen from
 * straight above, walls and furniture show their front faces, and things further down the screen
 * stand in front of things above them.
 *
 * World pixels map 1:1 to tiles of T pixels: tile (x, y) has its top-left corner at (x*T, y*T).
 * Everything that stands up (walls, furniture, people) is drawn rising up the screen from where it
 * touches the floor, and sorts by that floor line.
 */
import { TILE, type FacilityFloor } from '@institute/shared';

/** Pixels per tile. */
export const T = 16;
/** Screen pixels per tile for framing shots (shots give their size in tiles across the frame). */
export const SPAN_PX = T;
/**
 * A back wall's face hangs FACE_DROP pixels down over the first row of the room in front of it,
 * so walls stand taller than a tile; people in that row stand right at the foot of the wall.
 */
export const FACE_DROP = 13;
/** Height of a wall's front face (the band you see on back walls), cap included. */
export const FACE_H = 16 + FACE_DROP;
/** How far the roof stands above the floor in the exterior view (the facade height). */
export const ROOF_H = 22;

export function proj(x: number, y: number): { x: number; y: number } {
  return { x: x * T, y: y * T };
}

/** World pixel back to tile coordinates on the floor. */
export function unproj(px: number, py: number): { x: number; y: number } {
  return { x: px / T, y: py / T };
}

/** Draw depth for something standing on the floor at tile row y (further down = nearer). */
export function depthAt(y: number): number {
  return y * T;
}

export function tileBounds(r: { x: number; y: number; w: number; h: number }): { x: number; y: number; w: number; h: number } {
  return { x: r.x * T, y: r.y * T, w: r.w * T, h: r.h * T };
}

export const walkable = (t: number) => t === TILE.FLOOR || t === TILE.HALL || t === TILE.DOOR;

export function tileAtF(floor: FacilityFloor, x: number, y: number): number {
  return x < 0 || y < 0 || x >= floor.width || y >= floor.height ? TILE.ROCK : floor.tiles[y * floor.width + x];
}
