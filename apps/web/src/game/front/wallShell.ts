import type { Rect } from '@institute/shared';
import { FACE_DROP, T } from './front';

// The original door/wall strips share these pixel dimensions.
export const WALL_SIDE_OUT = 7;
export const WALL_SIDE_IN = 4;
export const WALL_FRONT_IN = 8;
export const WALL_PARTITION_OUT = 8;
// The south elevation on open ground, including the base that projects in front of the wall tile.
export const MATERIAL_FRONT_OUT = T + 12;
export const MATERIAL_FRONT_IN = 18;
export const MATERIAL_BACK_RISE = 9;
const SIDE_JOIN = 3;

export interface WallElevation {
  top: number;
  bottom: number;
  /** A south wall facing the camera, rather than the interior of a shared partition. */
  upright: boolean;
}

interface HorizontalFace extends WallElevation {
  tx: number;
  /** Fraction along the diagonal from the inside column toward the side cap. */
  mitre: number;
  right: boolean;
}

interface CornerCap extends Rect {
  tx: number;
  ty: number;
  mirror: boolean;
}

interface SideFace {
  left: boolean;
  tx: number;
  x: number;
  top: number;
  bottom: number;
}

export interface MaterialWallShell {
  sides: SideFace[];
  caps: CornerCap[];
  horizontal(front: boolean, x: number, precise?: boolean): HorizontalFace | undefined;
  sideTile(side: SideFace, y: number): number | undefined;
  faceAt(x: number, y: number): number;
}

/** The geometry is shared by the room painter and the openings cut through the walls. */
export function materialWallShell(
  r: Rect,
  solid: (x: number, y: number) => boolean,
  outdoors: (x: number, y: number) => boolean,
  backHeight: (x: number) => number,
): MaterialWallShell {
  const x0 = r.x * T;
  const x1 = (r.x + r.w) * T;
  const y0 = r.y * T;
  const y1 = (r.y + r.h) * T;
  const lastX = r.x + r.w - 1;
  const lastY = r.y + r.h - 1;
  const width = WALL_SIDE_OUT + WALL_SIDE_IN;
  const bend = Math.min(T, Math.max(0, Math.floor((r.w * T - 2 * WALL_SIDE_IN - 10) / 2)), Math.floor((y1 - y0) / 3));
  const fall = bend;
  const columns = Array.from({ length: r.w }, (_, i) => r.x + i);
  const southOutside = columns.every((x) => outdoors(x, lastY + 2));
  const frontHeight = southOutside ? MATERIAL_FRONT_OUT : WALL_PARTITION_OUT;
  const frontLift = southOutside ? Math.min(MATERIAL_FRONT_IN, Math.max(WALL_FRONT_IN, Math.floor((y1 - y0) / 4))) : WALL_FRONT_IN;

  // Only close an actual outside corner. An erased tile, an open end or a shared
  // partition keeps its straight edge, including at the minimum room size.
  const joins = (side: boolean, front: boolean) => {
    if (front && !southOutside) return false;
    const tx = side ? r.x : lastX;
    const ty = front ? lastY : r.y;
    const nx = tx + (side ? -1 : 1);
    const ny = ty + (front ? 1 : -1);
    return solid(nx, ny) && solid(nx, ty) && solid(tx, ny) &&
      outdoors(nx + (side ? -1 : 1), ty) && outdoors(tx, ny + (front ? 1 : -1));
  };
  const joints = [[joins(true, false), joins(false, false)], [joins(true, true), joins(false, true)]];
  const corners = joints.map((end) => end.map((joined) => joined && bend > 0));
  const sides = [true, false].map((left, i): SideFace => ({
    left,
    tx: left ? r.x - 1 : lastX + 1,
    x: left ? x0 - WALL_SIDE_OUT : x1 - WALL_SIDE_IN,
    top: joints[0][i] ? y0 - backHeight(left ? r.x : lastX) + fall : y0,
    bottom: joints[1][i] ? y1 + frontHeight - fall : y1,
  }));

  // A cap belongs at the actual side-to-diagonal joint, above the side sprite's plinth.
  const caps: CornerCap[] = [];
  for (const front of [false, true]) for (const [i, side] of sides.entries()) {
    if (!joints[front ? 1 : 0][i]) continue;
    const railY = front ? y1 - frontLift - fall : side.top;
    caps.push({ x: side.x - 2, y: railY - 2, w: width + 4, h: 11, tx: side.tx, ty: front ? lastY : r.y, mirror: !side.left });
  }

  function horizontal(front: boolean, x: number, precise = false): HorizontalFace | undefined {
    const [left, right] = corners[front ? 1 : 0];
    // The return tucks into the opaque side rail beneath its lamp and cap.
    const start = x0 + (left ? WALL_SIDE_IN - SIDE_JOIN : 0);
    const end = x1 - (right ? WALL_SIDE_IN - SIDE_JOIN : 0);
    if (x < start || x >= end) return undefined;
    const tx = Math.floor(x / T);
    if (!solid(tx, front ? lastY + 1 : r.y - 1)) return undefined;
    const blend = bend + SIDE_JOIN;
    const flatLeft = start + (left ? blend : 0);
    const flatRight = end - (right ? blend : 0);
    const atRight = x >= flatRight;
    const along = precise ? x : x + 0.5;
    const mitre = x < flatLeft ? (flatLeft - along) / blend : atRight ? (along - flatRight) / blend : 0;
    // Both rails are displaced by the same amount. This is an upright diagonal
    // elevation, so it has a base as well as a coping all the way into the side.
    const rise = mitre * fall;
    const shift = (precise ? rise : Math.round(rise)) * (front ? -1 : 1);
    const top = (front ? y1 - frontLift : y0 - backHeight(tx)) + shift;
    const bottom = (front ? y1 + frontHeight : y0 + FACE_DROP) + shift;
    return { tx, top, bottom, upright: front && southOutside, mitre, right: atRight };
  }

  function sideTile(side: SideFace, y: number): number | undefined {
    if (y < side.top || y >= side.bottom) return undefined;
    const ty = Math.max(r.y, Math.min(lastY, Math.floor(y / T)));
    return solid(side.tx, ty) ? ty : undefined;
  }

  function faceAt(x: number, y: number): number {
    const front = horizontal(true, x);
    if (front && y >= front.top && y < front.bottom) return 4;
    const back = horizontal(false, x);
    if (back && y >= back.top && y < back.bottom) return 1;
    for (const side of sides) {
      if (x >= side.x && x < side.x + width && sideTile(side, y) !== undefined) return side.left ? 2 : 3;
    }
    return 0;
  }
  return { sides, caps, horizontal, sideTile, faceAt };
}
