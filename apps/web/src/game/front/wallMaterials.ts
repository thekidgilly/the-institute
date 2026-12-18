import { LIBRARY_WALL_STYLES } from '@institute/shared';
import type { RGB } from '../art/pixelBuffer';
import { T } from './front';

const cells = new Map<string, number>(LIBRARY_WALL_STYLES.map(({ id }, i) => [id, i]));
const CELL = 96;
const BAY = 4 * T;
let atlas: ImageData | null = null;

export async function loadWallMaterials(base: string): Promise<void> {
  try {
    const img = new Image();
    img.src = base + 'wall-materials.webp';
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth;
    cv.height = img.naturalHeight;
    const ctx = cv.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    atlas = ctx.getImageData(0, 0, cv.width, cv.height);
  } catch {
    // Legacy geometry remains usable if the atlas could not be read.
  }
}

export function wallMaterial(id?: string): number | undefined {
  return atlas && id ? cells.get(id) : undefined;
}

function pixel(cell: number, x: number, y: number, light = 1): RGB {
  const a = atlas!;
  const i = (((Math.floor(cell / 5) * CELL + y) * a.width) + (cell % 5) * CELL + x) * 4;
  return [Math.min(255, Math.round(a.data[i] * light)), Math.min(255, Math.round(a.data[i + 1] * light)), Math.min(255, Math.round(a.data[i + 2] * light))];
}

/** Project a panel and its posts onto a face. Depth runs from coping to skirting. */
export function materialFace(cell: number, along: number, depth: number, post: boolean, light = 1): RGB {
  const offset = ((Math.floor(along) % BAY) + BAY) % BAY;
  const inTile = offset % T;
  const column = post && inTile >= 5 && inTile < 11;
  const x = column ? 64 + Math.floor((inTile - 5) * 16 / 6) : offset;
  const y = Math.max(0, Math.min(95, Math.floor(depth * 96)));
  return pixel(cell, x, y, light);
}

/** A 3/4 side elevation, with the same panels, lamp and column texture as the horizontal run. */
export function materialSide(cell: number, along: number, depth: number, post: boolean, right: boolean): RGB {
  return materialFace(cell, along - Math.round(depth * 3), 1 - depth, post, right ? 0.75 : 0.84);
}

/** Diagonal return at the ends of a horizontal run. Skew the texture along the mitre. */
export function materialCorner(cell: number, depth: number, bevel: number, right: boolean, front: boolean): RGB {
  const end = Math.round(Math.max(0, Math.min(1, bevel)) * 11);
  return materialFace(cell, right ? BAY - 1 - end : end, depth, true, front ? 0.72 : 0.82);
}

export function materialCap(cell: number, u: number, v: number, post: boolean): RGB {
  return pixel(cell, 80 + u, (post ? 0 : 16) + v, post ? 1 : 0.79);
}
