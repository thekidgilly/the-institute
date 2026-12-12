/**
 * Pixel-exact isometric drawing on a PixelBuffer: boxes with lit tops, a mid-tone south face and a
 * darker east face (light from the north-west), crisp 2:1 edges, a deep navy outline and a
 * highlight on the near vertical corner. Faces can be textured per pixel for detail.
 *
 * Coordinates: (ox, oy) is where the box's north ground corner lands in the buffer; w and d are
 * the footprint along x and y in tiles (fractions allowed), h the height in pixels.
 */
import { PixelBuffer, rgb, type RGB } from '../art/pixelBuffer';
import { shade } from '../art/palette';
import { HH, HW } from './iso';

export const OUTLINE: RGB = rgb('#141c2c');

export type FaceFn = (u: number, v: number, U: number, V: number) => RGB | null;

export interface BoxStyle {
  top: string;
  /** Side colour; the south face uses it, the east face a darker shade. */
  side: string;
  east?: string;
  outline?: boolean;
  topFn?: FaceFn;
  southFn?: FaceFn;
  eastFn?: FaceFn;
  /** Skip faces (e.g. no top for an open frame). */
  noTop?: boolean;
}

/**
 * Fill a box. Returns nothing; writes into buf. u/v passed to face functions are pixel offsets
 * within the face (u along the face, v down from its top edge); U/V the face size.
 */
export function isoBox(buf: PixelBuffer, ox: number, oy: number, w: number, d: number, h: number, s: BoxStyle): void {
  ox = Math.round(ox);
  oy = Math.round(oy);
  h = Math.round(h);
  const ex = Math.round(w * HW); // east extent in x pixels along +x edge
  const sx = Math.round(d * HW); // west extent along +y edge
  const top = rgb(s.top);
  const side = rgb(s.side);
  const east = rgb(s.east ?? shade(s.side, -0.22));
  const topLit = rgb(shade(s.top, 0.14));
  // Ground corners: N (ox, oy), E (ox+ex, oy+ex/2), S (ox+ex-sx, oy+(ex+sx)/2), W (ox-sx, oy+sx/2).
  const half = (n: number) => n >> 1;
  // South face: from W corner to S corner, x in [ox-sx, ox+ex-sx).
  const x0 = ox - sx;
  const x1 = ox + ex - sx;
  for (let X = x0; X < x1; X++) {
    const u = X - x0;
    const yTop = oy + half(sx) + half(u) - h; // top edge of the face, stepping down 1 every 2px
    for (let v = 0; v < h; v++) {
      const c = s.southFn?.(u, v, x1 - x0, h) ?? side;
      buf.set(X, yTop + v, c);
    }
  }
  // East face: from S corner to E corner, x in [ox+ex-sx, ox+ex).
  const e0 = ox + ex - sx;
  const e1 = ox + ex;
  for (let X = e0; X < e1; X++) {
    const u = X - e0;
    const yTop = oy + half(ex + sx) - half(u) - h;
    for (let v = 0; v < h; v++) {
      const c = s.eastFn?.(u, v, e1 - e0, h) ?? east;
      buf.set(X, yTop + v, c);
    }
  }
  // Top face (diamond) between the upper (N-E, N-W) and lower (W-S, S-E) edges.
  if (!s.noTop) {
    for (let X = x0; X < e1; X++) {
      const up = X < ox ? oy + half(ox - X) : oy + half(X - ox);
      const lo = X < x1 ? oy + half(sx) + half(X - x0) : oy + half(ex + sx) - half(X - e0);
      for (let Y = up; Y < lo; Y++) {
        const c = s.topFn?.(X - x0, Y - oy, e1 - x0, half(ex + sx)) ?? (Y === up ? topLit : top);
        buf.set(X, Y - h, c);
      }
    }
  }
  if (s.outline !== false) {
    // Silhouette: top edges, outer vertical sides and the ground line.
    for (let X = x0; X <= e1; X++) {
      const up = X < ox ? oy + half(ox - X) : oy + half(X - ox);
      buf.set(X, up - h - 1, OUTLINE);
      const lo = X < x1 ? oy + half(sx) + half(X - x0) : oy + half(ex + sx) - half(X - e0);
      buf.set(X, lo, OUTLINE);
    }
    for (let v = -1; v <= h; v++) {
      buf.set(x0 - 1, oy + half(sx) - h + v, OUTLINE);
      buf.set(e1, oy + half(ex) - h + v, OUTLINE);
    }
    // Near vertical corner: a thin highlight reads as a crisp edge.
    const hl = rgb(shade(s.side, 0.18));
    for (let v = 0; v < h; v++) buf.set(x1, oy + half(ex + sx) - h + v, hl);
  }
}

/** A flat diamond patch on the ground (rugs, pads, shadows). */
export function isoQuad(buf: PixelBuffer, ox: number, oy: number, w: number, d: number, c: RGB, a = 1): void {
  ox = Math.round(ox);
  oy = Math.round(oy);
  const ex = Math.round(w * HW);
  const sx = Math.round(d * HW);
  const x0 = ox - sx;
  const x1 = ox + ex - sx;
  const e0 = x1;
  const e1 = ox + ex;
  const half = (n: number) => n >> 1;
  for (let X = x0; X < e1; X++) {
    const up = X < ox ? oy + half(ox - X) : oy + half(X - ox);
    const lo = X < x1 ? oy + half(sx) + half(X - x0) : oy + half(ex + sx) - half(X - e0);
    for (let Y = up; Y < lo; Y++) (a >= 1 ? buf.set(X, Y, c) : buf.blend(X, Y, c, a));
  }
}

/** A soft drop shadow on the ground toward the south-east, like the sun from the north-west. */
export function isoShadow(buf: PixelBuffer, ox: number, oy: number, w: number, d: number, len: number, a = 0.32): void {
  const c: RGB = [6, 10, 12];
  for (let i = 0; i < len; i++) isoQuad(buf, ox + i, oy + i * 0.5, w, d, c, a / Math.max(1, len) * 1.6);
}

/** Make a buffer + canvas pair sized for something whose footprint and height are known. */
export function boxCanvasSize(w: number, d: number, h: number, pad = 2): { W: number; H: number; ox: number; oy: number } {
  const W = Math.ceil((w + d) * HW) + pad * 2;
  const H = Math.ceil((w + d) * HH) + Math.ceil(h) + pad * 2;
  return { W, H, ox: Math.ceil(d * HW) + pad, oy: Math.ceil(h) + pad };
}

export function bufferToCanvas(buf: PixelBuffer): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = buf.w;
  c.height = buf.h;
  const ctx = c.getContext('2d')!;
  buf.flush(ctx);
  return c;
}
