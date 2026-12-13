/**
 * Painting kit for the front-facing (3/4 top-down) art: small sprites drawn with flat colour
 * clusters, a light top face over a darker front face, and a near-black outline traced around
 * everything afterwards so each piece pops off the floor.
 */
import { hexToRgb, shade } from '../art/palette';

/** The outline colour: near-black with a little violet, like the references. */
export const OUT = '#11111a';
const OUT_RGB = hexToRgb(OUT);
/** Dark line work inside a sprite (between top and front, around panels). */
export const INNER = '#232634';

export function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

export const lt = (c: string, k = 0.14) => shade(c, k);
export const dk = (c: string, k = 0.18) => shade(c, -k);

/** A sprite being painted, with an optional emissive (glowing) twin of the same size. */
export class Spr {
  /** While set, outline() does nothing (hires.ts draws the outline after doubling the piece). */
  static deferOutline = false;
  readonly c: HTMLCanvasElement;
  readonly g: CanvasRenderingContext2D;
  private emC: HTMLCanvasElement | null = null;
  private emG: CanvasRenderingContext2D | null = null;

  /** ox, oy: the world pixel at the canvas's top-left (painting only part of a big picture). */
  constructor(
    readonly w: number,
    readonly h: number,
    readonly ox = 0,
    readonly oy = 0,
  ) {
    this.c = canvas(w, h);
    this.g = this.c.getContext('2d', { willReadFrequently: true })!;
    this.g.imageSmoothingEnabled = false;
    if (ox || oy) this.g.translate(-ox, -oy);
  }

  r(x: number, y: number, w: number, h: number, col: string): this {
    if (w <= 0 || h <= 0) return this;
    this.g.fillStyle = col;
    this.g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    return this;
  }
  p(x: number, y: number, col: string): this {
    return this.r(x, y, 1, 1, col);
  }
  hl(x0: number, x1: number, y: number, col: string): this {
    return this.r(x0, y, x1 - x0 + 1, 1, col);
  }
  vl(x: number, y0: number, y1: number, col: string): this {
    return this.r(x, y0, 1, y1 - y0 + 1, col);
  }
  /** Erase pixels (back to transparent). */
  clear(x: number, y: number, w: number, h: number): this {
    this.g.clearRect(x, y, w, h);
    return this;
  }
  /** A filled pixel ellipse (no anti-aliasing). */
  ell(cx: number, cy: number, rx: number, ry: number, col: string): this {
    this.g.fillStyle = col;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      const t = (y + 0.5 - cy) / ry;
      if (Math.abs(t) > 1) continue;
      const half = rx * Math.sqrt(1 - t * t);
      const x0 = Math.round(cx - half);
      const x1 = Math.round(cx + half);
      if (x1 > x0) this.g.fillRect(x0, y, x1 - x0, 1);
    }
    return this;
  }
  /** Pixels that glow (screens, lamps): painted on the sprite and on its emissive twin. */
  glow(x: number, y: number, w: number, h: number, col: string): this {
    this.r(x, y, w, h, col);
    if (!this.emC) {
      this.emC = canvas(this.w, this.h);
      this.emG = this.emC.getContext('2d')!;
      if (this.ox || this.oy) this.emG.translate(-this.ox, -this.oy);
    }
    this.emG!.fillStyle = col;
    this.emG!.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    return this;
  }
  get emissive(): HTMLCanvasElement | null {
    return this.emC;
  }

  /**
   * A box seen from the front and above: a top face `d` pixels deep over a front face `h` pixels
   * tall, both `w` wide, with the top's lit edge and the shadow under the lip.
   */
  box(x: number, y: number, w: number, d: number, h: number, top: string, front: string, opts: { rim?: boolean; base?: boolean } = {}): this {
    if (d > 0) {
      this.r(x, y, w, d, top);
      this.hl(x, x + w - 1, y, lt(top, 0.2));
      if (w > 3) this.vl(x, y, y + d - 1, lt(top, 0.1));
      if (d > 4) this.hl(x, x + w - 1, y + d - 2, dk(top, 0.06));
      if (opts.rim !== false && d > 2) this.hl(x, x + w - 1, y + d - 1, lt(top, 0.24));
    }
    if (h > 0) {
      this.r(x, y + d, w, h, front);
      // A crisp dark line under the lip, then the face lit from the left.
      this.hl(x, x + w - 1, y + d, h > 2 ? INNER : dk(front, 0.2));
      if (h > 3 && w > 3) {
        this.vl(x, y + d + 1, y + d + h - 1, lt(front, 0.12));
        this.vl(x + w - 1, y + d + 1, y + d + h - 1, dk(front, 0.18));
      }
      if (opts.base !== false && h > 3) this.hl(x, x + w - 1, y + d + h - 1, dk(front, 0.3));
    }
    return this;
  }

  /**
   * Trace the outline: every transparent pixel touching a painted one (left, right, above, below)
   * becomes the outline colour. Pass 2 for a thicker line.
   */
  outline(passes = 1, col: string = OUT): this {
    if (Spr.deferOutline) return this;
    const [r, g, b] = col === OUT ? OUT_RGB : hexToRgb(col);
    for (let n = 0; n < passes; n++) {
      const img = this.g.getImageData(0, 0, this.w, this.h);
      const d = img.data;
      const W = this.w;
      const H = this.h;
      const solid = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) solid[i] = d[i * 4 + 3] > 40 ? 1 : 0;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const i = y * W + x;
          if (solid[i]) continue;
          if ((x > 0 && solid[i - 1]) || (x < W - 1 && solid[i + 1]) || (y > 0 && solid[i - W]) || (y < H - 1 && solid[i + W])) {
            d[i * 4] = r;
            d[i * 4 + 1] = g;
            d[i * 4 + 2] = b;
            d[i * 4 + 3] = 255;
          }
        }
      this.g.putImageData(img, 0, 0);
    }
    return this;
  }
}

/**
 * Outline every cell of a sprite sheet separately (so lines never bleed into the next frame).
 * Used to give the character sprites the same heavy outline as the furniture.
 */
export function outlineSheet(src: HTMLCanvasElement, cw: number, ch: number, passes = 1): HTMLCanvasElement {
  const out = canvas(src.width, src.height);
  const g = out.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  const W = out.width;
  for (let n = 0; n < passes; n++) {
    const solid = new Uint8Array(W * out.height);
    for (let i = 0; i < solid.length; i++) solid[i] = d[i * 4 + 3] > 40 ? 1 : 0;
    for (let y = 0; y < out.height; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (solid[i]) continue;
        const cx = x % cw;
        const cy = y % ch;
        if ((cx > 0 && solid[i - 1]) || (cx < cw - 1 && solid[i + 1]) || (cy > 0 && solid[i - W]) || (cy < ch - 1 && solid[i + W])) {
          d[i * 4] = OUT_RGB[0];
          d[i * 4 + 1] = OUT_RGB[1];
          d[i * 4 + 2] = OUT_RGB[2];
          d[i * 4 + 3] = 255;
        }
      }
  }
  g.putImageData(img, 0, 0);
  return out;
}

/** Deterministic 0..1 hash for two integers and a salt. */
export function h2(x: number, y: number, s = 0): number {
  let h = (x * 374761393 + y * 668265263 + s * 2246822519) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function pick<T>(arr: readonly T[], r: number): T {
  return arr[Math.min(arr.length - 1, Math.floor(r * arr.length))];
}
