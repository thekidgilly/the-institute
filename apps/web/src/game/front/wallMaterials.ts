import { LIBRARY_WALL_STYLES } from '@institute/shared';
import type { RGB } from '../art/pixelBuffer';
import { T } from './front';

const cells = new Map<string, number>(LIBRARY_WALL_STYLES.map(({ id }, i) => [id, i]));
const CELL_W = 120;
const CELL_H = 112;
const PANEL_W = 72;
const POST_W = 20;
const SIDE_W = 28;
const SIDE_BAY = 6 * T;
export const MATERIAL_BAY = 4 * T;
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
    // The walls remain editable if the atlas is unavailable.
  }
}

export function wallMaterial(id?: string): number | undefined {
  return id === undefined ? undefined : cells.get(id);
}

const sample = (fraction: number, count: number): number => Math.max(0, Math.min(count - 1, Math.floor(fraction * count)));

function index(cell: number, x: number, y: number): number {
  return ((Math.floor(cell / 5) * CELL_H + y) * atlas!.width + (cell % 5) * CELL_W + x) * 4;
}

function pixel(cell: number, x: number, y: number, light = 1): RGB {
  if (!atlas) return [72, 62, 57];
  const i = index(cell, x, y);
  return [Math.round(atlas.data[i] * light), Math.round(atlas.data[i + 1] * light), Math.round(atlas.data[i + 2] * light)];
}

/** Square-on panel art from the original front sheet. */
export function materialPanel(cell: number, u: number, depth: number): RGB {
  return pixel(cell, sample(u, PANEL_W), sample(depth, CELL_H));
}

export function materialPost(cell: number, u: number, depth: number): RGB {
  return pixel(cell, PANEL_W + sample(u, POST_W), sample(depth, CELL_H));
}

/** The left elevation from the side sheet. The right wall reflects its horizontal coordinate. */
export function materialSide(cell: number, across: number, along: number, run: number, right: boolean): { rgb: RGB; alpha: number } {
  const bays = Math.max(1, Math.round(run / SIDE_BAY));
  const bayLength = run / bays;
  const inBay = along % bayLength;
  const cap = Math.min(10, bayLength * 0.24);
  const foot = Math.min(10, bayLength * 0.24);
  const finalBay = along >= run - bayLength;
  // At each join the next square cap replaces the previous plinth. The exposed end keeps its foot.
  let row: number;
  if (inBay < cap) row = sample(inBay / cap, 13);
  else if (finalBay && along >= run - foot) row = 99 + sample((along - (run - foot)) / foot, 13);
  else row = 13 + sample((inBay - cap) / (bayLength - cap - (finalBay ? foot : 0)), 86);
  const column = sample(across, SIDE_W);
  const x = PANEL_W + POST_W + (right ? SIDE_W - 1 - column : column);
  const alpha = atlas ? atlas.data[index(cell, x, row) + 3] / 255 : 1;
  return { rgb: pixel(cell, x, row), alpha };
}

/** A return uses the unlit end of the front bay. Its top rail and skirting follow the mitre. */
export function materialCorner(cell: number, along: number, depth: number, right: boolean): RGB {
  const u = sample(along, 16);
  return pixel(cell, right ? u : PANEL_W - 1 - u, sample(depth, CELL_H), right ? 0.72 : 0.84);
}
