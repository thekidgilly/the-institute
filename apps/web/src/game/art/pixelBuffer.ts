import { hexToRgb } from './palette';

export type RGB = [number, number, number];

const cache = new Map<string, RGB>();
export function rgb(hex: string): RGB {
  let c = cache.get(hex);
  if (!c) {
    c = hexToRgb(hex);
    cache.set(hex, c);
  }
  return c;
}

/**
 * A raw RGBA buffer for per-pixel painting. Painting large surfaces (floors, walls) pixel by pixel
 * through fillRect is slow; this writes straight into an ImageData and is flushed once.
 */
export class PixelBuffer {
  readonly data: Uint8ClampedArray;
  /** ox, oy: the world pixel at the buffer's top-left (a buffer covering only part of a picture). */
  constructor(
    readonly w: number,
    readonly h: number,
    readonly ox = 0,
    readonly oy = 0,
  ) {
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  set(x: number, y: number, c: RGB, k = 1): void {
    x -= this.ox;
    y -= this.oy;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const d = this.data;
    d[i] = c[0] * k;
    d[i + 1] = c[1] * k;
    d[i + 2] = c[2] * k;
    d[i + 3] = 255;
  }

  /** Alpha-blend a colour over the current pixel. */
  blend(x: number, y: number, c: RGB, a: number): void {
    x -= this.ox;
    y -= this.oy;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
    const i = (y * this.w + x) * 4;
    const d = this.data;
    const ia = 1 - a;
    d[i] = d[i] * ia + c[0] * a;
    d[i + 1] = d[i + 1] * ia + c[1] * a;
    d[i + 2] = d[i + 2] * ia + c[2] * a;
    d[i + 3] = Math.max(d[i + 3], a * 255);
  }

  /** Multiply the pixel's brightness (k < 1 darkens, > 1 brightens). */
  scale(x: number, y: number, k: number): void {
    x -= this.ox;
    y -= this.oy;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const d = this.data;
    d[i] *= k;
    d[i + 1] *= k;
    d[i + 2] *= k;
  }

  rect(x: number, y: number, w: number, h: number, c: RGB, a = 1): void {
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) {
        if (a >= 1) this.set(xx, yy, c);
        else this.blend(xx, yy, c, a);
      }
  }

  flush(ctx: CanvasRenderingContext2D, x = 0, y = 0): void {
    const img = ctx.createImageData(this.w, this.h);
    if (img.data.length === this.data.length) img.data.set(this.data);
    ctx.putImageData(img, x, y);
  }
}
