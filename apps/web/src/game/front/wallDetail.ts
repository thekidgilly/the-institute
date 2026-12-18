import type { Rect } from '@institute/shared';
import { T } from './front';

/** Keep original sprite detail at 64 art pixels per 16 world pixel tile. */
export const WALL_SCALE = 4;
export const WALL_TILE = WALL_SCALE * T;

export interface WallDetailTile {
  x: number;
  y: number;
  rgba: Uint8ClampedArray;
}

const keyOf = (x: number, y: number): string => `${x},${y}`;
const texel = (value: number) => Math.ceil(value * WALL_SCALE - 0.5);

/** Only allocate detailed pixels where a wall is drawn. Floors keep their original textures. */
export class WallDetail {
  readonly tiles = new Map<string, WallDetailTile>();

  constructor(private readonly clip: Rect) {}

  paint(left: number, top: number, right: number, bottom: number, source: (x: number, y: number) => number): void {
    const loX = texel(Math.max(left, this.clip.x));
    const loY = texel(Math.max(top, this.clip.y));
    const hiX = texel(Math.min(right, this.clip.x + this.clip.w));
    const hiY = texel(Math.min(bottom, this.clip.y + this.clip.h));
    if (loX >= hiX || loY >= hiY) return;
    for (let ty = Math.floor(loY / WALL_TILE); ty * WALL_TILE < hiY; ty++) {
      for (let tx = Math.floor(loX / WALL_TILE); tx * WALL_TILE < hiX; tx++) {
        const ox = tx * WALL_TILE;
        const oy = ty * WALL_TILE;
        const key = keyOf(tx, ty);
        let tile = this.tiles.get(key);
        for (let y = Math.max(loY, oy); y < Math.min(hiY, oy + WALL_TILE); y++) {
          for (let x = Math.max(loX, ox); x < Math.min(hiX, ox + WALL_TILE); x++) {
            const color = source((x + 0.5) / WALL_SCALE, (y + 0.5) / WALL_SCALE);
            const a = color >>> 24;
            if (a === 0) continue;
            if (!tile) {
              tile = { x: tx, y: ty, rgba: new Uint8ClampedArray(WALL_TILE * WALL_TILE * 4) };
              this.tiles.set(key, tile);
            }
            const d = tile.rgba;
            const i = ((y - oy) * WALL_TILE + x - ox) * 4;
            if (a === 255) {
              d[i] = color & 255;
              d[i + 1] = color >>> 8 & 255;
              d[i + 2] = color >>> 16 & 255;
              d[i + 3] = a;
              continue;
            }
            const previous = d[i + 3] * (1 - a / 255);
            const alpha = a + previous;
            d[i] = ((color & 255) * a + d[i] * previous) / alpha;
            d[i + 1] = ((color >>> 8 & 255) * a + d[i + 1] * previous) / alpha;
            d[i + 2] = ((color >>> 16 & 255) * a + d[i + 2] * previous) / alpha;
            d[i + 3] = alpha;
          }
        }
      }
    }
  }

  /** An opening or another opaque part of the building replaces this world pixel. */
  clearPixel(x: number, y: number): void {
    if (!this.tiles.size) return;
    const tx = Math.floor(x / T);
    const ty = Math.floor(y / T);
    const tile = this.tiles.get(keyOf(tx, ty));
    if (!tile) return;
    const x0 = (x - tx * T) * WALL_SCALE;
    const y0 = (y - ty * T) * WALL_SCALE;
    for (let subY = y0; subY < y0 + WALL_SCALE; subY++) {
      const i = (subY * WALL_TILE + x0) * 4;
      tile.rgba.fill(0, i, i + 4 * WALL_SCALE);
    }
  }

  /** Partial shell repaints are aligned to world tiles. Swap the affected art in place. */
  replace(rect: Rect, detail?: WallDetail): void {
    for (let y = rect.y / T; y < (rect.y + rect.h) / T; y++)
      for (let x = rect.x / T; x < (rect.x + rect.w) / T; x++)
        this.tiles.delete(keyOf(x, y));
    for (const [key, tile] of detail?.tiles ?? []) this.tiles.set(key, tile);
  }
}
