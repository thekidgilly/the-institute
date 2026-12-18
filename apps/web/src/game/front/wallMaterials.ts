import { LIBRARY_WALL_STYLES } from '@institute/shared';
import type { RGB } from '../art/pixelBuffer';
import { T } from './front';

const cells = new Map<string, number>(LIBRARY_WALL_STYLES.map(({ id }, i) => [id, i]));
// Each cell keeps the face, column and left elevation near their source dimensions.
const CELL_W = 280;
const CELL_H = 428;
const PANEL_W = 172;
const PANEL_H = 252;
const POST_W = 52;
const POST_H = 258;
const SIDE_W = 56;
const CAP_H = 52;
const SIDE_BAY = 6 * T;
export const MATERIAL_BAY = 4 * T;
export const MAX_CAP_RISE = 4;
let atlas: ImageData | null = null;

export async function loadWallMaterials(base: string): Promise<void> {
  try {
    const img = new Image();
    img.src = base + 'wall-materials-detail.webp';
    await img.decode();
    if (img.naturalWidth !== CELL_W * 5 || img.naturalHeight !== CELL_H * Math.ceil(cells.size / 5)) return;
    const cv = document.createElement('canvas');
    cv.width = img.naturalWidth;
    cv.height = img.naturalHeight;
    const ctx = cv.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    atlas = ctx.getImageData(0, 0, cv.width, cv.height);
  } catch {
    // The walls remain editable if the atlas is unavailable.
  }
}

export function wallArtLoaded(): boolean {
  return atlas !== null;
}

export function wallMaterial(id?: string): number | undefined {
  return id === undefined ? undefined : cells.get(id);
}

const sample = (fraction: number, count: number): number => Math.max(0, Math.min(count - 1, Math.floor(fraction * count)));

function pixel(cell: number, x: number, y: number, light = 1): number {
  if (!atlas) return 0xff393e48;
  const i = ((Math.floor(cell / 5) * CELL_H + y) * atlas.width + (cell % 5) * CELL_W + x) * 4;
  const a = atlas.data;
  return Math.round(a[i] * light) | Math.round(a[i + 1] * light) << 8 | Math.round(a[i + 2] * light) << 16 | a[i + 3] << 24;
}

export const wallRGB = (texel: number): RGB => [texel & 255, texel >>> 8 & 255, texel >>> 16 & 255];

/** Sample the supplied sprite directly at the output position. */
function panelTexel(cell: number, u: number, depth: number): number {
  return pixel(cell, sample(u, PANEL_W), sample(depth, PANEL_H));
}

/** Height above the coping, in world pixels. Short partitions use the same proportion. */
export function columnRise(height: number): number {
  return Math.min(MAX_CAP_RISE, height / 15);
}

/** A straight elevation. The cap projects above the rail while the bases share a floor line. */
export function elevationTexel(cell: number, u: number, y: number, height: number, post: boolean): number {
  if (!post) return y >= 0 ? panelTexel(cell, u, y / height) : 0;
  const rise = columnRise(height);
  if (y < -rise) return 0;
  const column = pixel(cell, PANEL_W + sample(u, POST_W), sample((y + rise) / (height + rise), POST_H));
  const a = column >>> 24;
  if (a === 255 || y < 0) return column;
  // The narrow sides of the column reveal the neighbouring panel beneath the cap.
  const rail = panelTexel(cell, u < 0.5 ? 1 : 0, y / height);
  if (a === 0) return rail;
  const blend = (shift: number) => Math.round(((column >>> shift & 255) * a + (rail >>> shift & 255) * (255 - a)) / 255);
  return blend(0) | blend(8) << 8 | blend(16) << 16 | 0xff000000;
}

function sideTexelAt(cell: number, across: number, row: number, right: boolean): number {
  const column = sample(across, SIDE_W);
  return pixel(cell, PANEL_W + POST_W + (right ? SIDE_W - 1 - column : column), row);
}

/** The right elevation reflects the horizontal coordinate of the supplied left sprite. */
export function sideTexel(cell: number, across: number, along: number, run: number, right: boolean): number {
  const bays = Math.max(1, Math.round(run / SIDE_BAY));
  const bayLength = run / bays;
  const inBay = along % bayLength;
  const cap = Math.min(10, bayLength * 0.24);
  const foot = Math.min(10, bayLength * 0.24);
  const finalBay = along >= run - bayLength;
  let row: number;
  if (inBay < cap) row = sample(inBay / cap, CAP_H);
  else if (finalBay && along >= run - foot) row = CELL_H - CAP_H + sample((along - (run - foot)) / foot, CAP_H);
  else row = CAP_H + sample((inBay - cap) / (bayLength - cap - (finalBay ? foot : 0)), CELL_H - 2 * CAP_H);
  return sideTexelAt(cell, across, row, right);
}

export function capTexel(cell: number, u: number, v: number, right: boolean): number {
  return sideTexelAt(cell, u, sample(v, CAP_H), right);
}

/** Wrap the coping and skirting through the unlit end of the panel. */
export function cornerTexel(cell: number, along: number, depth: number, right: boolean): number {
  const u = sample(along, Math.floor(PANEL_W / 4));
  return pixel(cell, right ? u : PANEL_W - 1 - u, sample(depth, PANEL_H), right ? 0.72 : 0.84);
}
