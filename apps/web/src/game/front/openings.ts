/**
 * Openings in walls, doors and windows alike: turning a square-on picture of one (as it stands in a
 * back wall) into the views the other walls show, and filling an opening's look (doorLook in
 * building.ts) with them pixel by pixel.
 *
 * Pictures are 32 px per tile (K = 2 picture pixels per world pixel), shown at half size.
 *   front: the front wall of the room above, seen from above and behind: foreshortened to that
 *          low wall's band, its foot against the floor (the band's top) and its head by the wall top
 *   left:  a room's left wall: turned to the wall's angle, head by the wall top (the band's left
 *          edge), foot on the floor (its right edge), its width running down the wall
 *   right: the mirror image of left
 *   top:   inside the wall's thickness between the faces, seen from above (each kind draws its own)
 */
import { DOOR_GEOM, DOOR_VIEW, type DoorLook } from './building';
import { FACE_DROP } from './front';
import { canvas } from './paint';

/** Picture pixels per world pixel. */
export const K = 2;
const { TH, SF, SI, BF, BI } = DOOR_GEOM;
/** A back wall's face, in picture pixels: the height of every square-on picture. */
export const FACE_PX_H = (TH + FACE_DROP) * K;
/** The front wall's low band and a side wall's band, in picture pixels. */
export const BAND_FRONT = (BI + BF) * K;
export const BAND_SIDE = (SI + SF) * K;

/** Pixels of one picture, RGBA, row by row. */
export interface Px {
  w: number;
  h: number;
  d: Uint8ClampedArray;
}

export const OUT_RGB = [0x11, 0x11, 0x1a] as const;
const SEAM_RGB = [0x59, 0x60, 0x6c] as const;

export function pxOf(c: HTMLCanvasElement): Px {
  return { w: c.width, h: c.height, d: c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data };
}

export function blank(w: number, h: number): Px {
  return { w, h, d: new Uint8ClampedArray(w * h * 4) };
}

export function setPx(p: Px, x: number, y: number, rgb: readonly number[], a = 255): void {
  const i = (y * p.w + x) * 4;
  p.d[i] = rgb[0];
  p.d[i + 1] = rgb[1];
  p.d[i + 2] = rgb[2];
  p.d[i + 3] = a;
}

export function toCanvas(p: Px): HTMLCanvasElement {
  const c = canvas(p.w, p.h);
  const g = c.getContext('2d')!;
  const img = g.createImageData(p.w, p.h);
  img.data.set(p.d);
  g.putImageData(img, 0, 0);
  return c;
}

/** Darken a picture's pixels the way the walls shade a face turned away from the light. */
function shade(p: Px, x0: number, x1: number, y0: number, y1: number, k: number): void {
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = (y * p.w + x) * 4;
      p.d[i] = Math.round(p.d[i] * (1 - k));
      p.d[i + 1] = Math.round(p.d[i + 1] * (1 - k));
      p.d[i + 2] = Math.round(p.d[i + 2] * (1 - k));
    }
}

/** Colour distance between two rows of a picture (transparent counts as its own colour). */
function rowDiff(p: Px, a: number, b: number): number {
  let s = 0;
  for (let x = 0; x < p.w; x++) {
    const i = (a * p.w + x) * 4;
    const j = (b * p.w + x) * 4;
    s += Math.abs(p.d[i] - p.d[j]) + Math.abs(p.d[i + 1] - p.d[j + 1]) + Math.abs(p.d[i + 2] - p.d[j + 2]) + Math.abs(p.d[i + 3] - p.d[j + 3]);
  }
  return s;
}

/**
 * Which rows of the picture (from `first`, `span` rows) to keep when it is seen at a steep angle:
 * n rows, head first. Evenly spaced, each picked from its own stretch: the row that differs most
 * from the one kept before it, so edges and stripes survive the squeeze.
 */
function keepRows(p: Px, n: number, first: number, span: number): number[] {
  const rows: number[] = [];
  let prev = -1;
  for (let k = 0; k < n; k++) {
    const a = first + Math.floor((k * span) / n);
    const b = Math.max(a + 1, first + Math.floor(((k + 1) * span) / n));
    const mid = Math.floor((a + b - 1) / 2);
    let best = mid;
    if (prev >= 0) {
      let bd = rowDiff(p, prev, mid) + 0.5;
      for (let r = a; r < b; r++) {
        const dd = rowDiff(p, prev, r);
        if (dd > bd) {
          bd = dd;
          best = r;
        }
      }
    }
    rows.push(best);
    prev = best;
  }
  return rows;
}

/**
 * The front wall's view of a square-on picture. `edges`: the picture fills the face edge to edge (a
 * door): the band keeps the wall's own lines along its top and bottom and the picture fills between.
 * Without (a window, transparent round it), the whole face is squeezed into the band.
 */
export function frontBand(f: Px, edges: boolean): Px {
  const e = edges ? K : 0;
  const n = BAND_FRONT - 2 * e;
  const rows = keepRows(f, n, e, f.h - 2 * e);
  const p = blank(f.w, BAND_FRONT);
  for (let y = 0; y < BAND_FRONT; y++)
    for (let x = 0; x < f.w; x++) {
      if (y < e || y >= BAND_FRONT - e) {
        setPx(p, x, y, OUT_RGB);
        continue;
      }
      // Band row e is the foot (the last kept row), the last one the head.
      const i = (rows[n - 1 - (y - e)] * f.w + x) * 4;
      setPx(p, x, y, [f.d[i], f.d[i + 1], f.d[i + 2]], f.d[i + 3]);
    }
  shade(p, 0, p.w, e, BAND_FRONT - e, 0.16);
  return p;
}

/**
 * A side wall's view (left, or its mirror for right): the face turned to run down the wall, its
 * height squeezed across the band. Down the wall, the face's left edge is at the south end, so an
 * opening reads the same from either room.
 */
export function sideBand(f: Px, right: boolean, edges: boolean): Px {
  const e = edges ? K : 0;
  const n = BAND_SIDE - 2 * e;
  const rows = keepRows(f, n, e, f.h - 2 * e);
  const H = f.w;
  const p = blank(BAND_SIDE, H);
  for (let y = 0; y < H; y++)
    for (let c = 0; c < BAND_SIDE; c++) {
      const x = right ? BAND_SIDE - 1 - c : c;
      if (c < e || c >= BAND_SIDE - e) {
        setPx(p, x, y, OUT_RGB);
        continue;
      }
      const i = (rows[c - e] * f.w + (f.w - 1 - y)) * 4;
      setPx(p, x, y, [f.d[i], f.d[i + 1], f.d[i + 2]], f.d[i + 3]);
    }
  shade(p, e, BAND_SIDE - e, 0, H, 0.26);
  // The strip by the wall top a shade darker still, as on the side walls.
  if (right) shade(p, BAND_SIDE - e - K, BAND_SIDE - e, 0, H, 0.12);
  else shade(p, e, e + K, 0, H, 0.12);
  return p;
}

/**
 * Fill an opening's look with its views: each world pixel from the view that shows there, at the
 * picture's detail. `top` is the wall-top view, drawn running left to right across the doorway's
 * thickness (turned here for side walls). Where another face takes over at a corner, the opening's
 * own pixels there get the wall's seam line, as between a wall's own faces.
 */
export function compose(look: DoorLook, v: { back: Px | null; front: Px | null; left: Px | null; right: Px | null; top: Px; upright?: Px }): HTMLCanvasElement {
  const { tx, ty, horizontal: hz } = look;
  const W = look.w * K;
  const H = look.h * K;
  const out = blank(W, H);
  const at = (i: number, j: number) => (i < 0 || j < 0 || i >= look.w || j >= look.h ? DOOR_VIEW.none : look.px[j * look.w + i]);
  const T16 = 16;
  for (let j = 0; j < look.h; j++)
    for (let i = 0; i < look.w; i++) {
      const view = look.px[j * look.w + i];
      if (view === DOOR_VIEW.none || view === DOOR_VIEW.other) continue;
      const X = look.x + i;
      const Y = look.y + j;
      const seam = view !== DOOR_VIEW.top && [at(i - 1, j), at(i + 1, j), at(i, j - 1), at(i, j + 1)].includes(DOOR_VIEW.other);
      for (let sj = 0; sj < K; sj++)
        for (let si = 0; si < K; si++) {
          let src: Px | null = null;
          let sx = 0;
          let sy = 0;
          if (view === DOOR_VIEW.back || view === DOOR_VIEW.front) {
            const back = view === DOOR_VIEW.back;
            const column = X - tx * T16;
            const elevation = (back ? look.elevations?.back : look.elevations?.front)?.[column];
            src = back ? v.back : elevation?.upright ? v.upright ?? v.front : v.front;
            sx = column * K + si;
            if (elevation && src) {
              const row = (Y - elevation.top) * K + sj;
              sy = Math.floor(row * src.h / ((elevation.bottom - elevation.top) * K));
            } else {
              sy = (Y - (back ? (ty + 1) * T16 - TH : ty * T16 - BI)) * K + sj;
            }
          }
          else if (view === DOOR_VIEW.left) [src, sx, sy] = [v.left, (X - ((tx + 1) * T16 - SF)) * K + si, (Y - ty * T16) * K + sj];
          else if (view === DOOR_VIEW.right) [src, sx, sy] = [v.right, (X - (tx * T16 - SI)) * K + si, (Y - ty * T16) * K + sj];
          else if (view === DOOR_VIEW.top) {
            // Running along the opening: across the wall is down for a back or front wall, to the right for a side wall.
            src = v.top;
            sx = hz ? (X - tx * T16) * K + si : (Y - ty * T16) * K + sj;
            sy = (hz ? Y - ty * T16 : X - tx * T16) * K + (hz ? sj : si) - look.top.a * K;
          }
          if (!src || sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) continue;
          const q = (sy * src.w + sx) * 4;
          if (!src.d[q + 3]) continue;
          const x = i * K + si;
          const y = j * K + sj;
          if (seam) setPx(out, x, y, SEAM_RGB);
          else setPx(out, x, y, [src.d[q], src.d[q + 1], src.d[q + 2]], src.d[q + 3]);
        }
    }
  return toCanvas(out);
}
