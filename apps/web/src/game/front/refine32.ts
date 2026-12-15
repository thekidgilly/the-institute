/**
 * Floors and walls at 32 px per tile. The building is painted at 16 px per tile (one world pixel
 * each); this redraws it at twice the detail so it matches the 32 px furniture and people:
 * - one-pixel lines (tile grout, panel seams, bevels, trims) stay one art pixel thin instead of
 *   doubling, so tiles read finer;
 * - diagonal edges are smoothed (Scale2x), so steps don't look chunky;
 * - flat surfaces get a faint grain at the new pixel size, the texture 32 px art has.
 * The result is shown at half size, so it lines up with the map exactly.
 */

const same = (d: Uint8ClampedArray, i: number, j: number) => d[i] === d[j] && d[i + 1] === d[j + 1] && d[i + 2] === d[j + 2] && d[i + 3] === d[j + 3];

const lum = (d: Uint8ClampedArray, i: number) => d[i] * 3 + d[i + 1] * 6 + d[i + 2];
/** The outline's near-black (OUT and its kin). */
const INK = 300;
/**
 * A one-pixel line across this axis: darker or lighter than the pixels on both sides. A pixel
 * beside an outline is the edge of an area, not a line: halving it would let the outline bleed
 * into it (dark specks along a bright floor's edge where the walls begin).
 */
function extreme(d: Uint8ClampedArray, p: number, a: number, b: number): boolean {
  if (same(d, p, a) || same(d, p, b)) return false;
  const l = lum(d, p);
  const la = lum(d, a);
  const lb = lum(d, b);
  if (l > INK && (la < INK || lb < INK)) return false;
  return (l < la && l < lb) || (l > la && l > lb);
}

function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function refine32(src: HTMLCanvasElement): HTMLCanvasElement {
  const W = src.width;
  const H = src.height;
  const s = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, W, H).data;
  const out = document.createElement('canvas');
  out.width = W * 2;
  out.height = H * 2;
  refinePixels(s, W, H, 0, 0, out);
  return out;
}

/**
 * Part of a bigger picture (the building cut into blocks): `s` holds W x H pixels whose top-left is
 * at (ox, oy) in the whole picture, drawn into `out` (2W x 2H). The grain follows the whole picture's
 * pixels, and every pixel looks only at its four neighbours, so blocks cut with a one-pixel margin
 * join up seamlessly.
 */
export function refinePixels(s: Uint8ClampedArray, W: number, H: number, ox: number, oy: number, out: HTMLCanvasElement): void {
  const g = out.getContext('2d')!;
  const img = g.createImageData(W * 2, H * 2);
  const d = img.data;
  const W2 = W * 2;
  const idx = (x: number, y: number) => ((y < 0 ? 0 : y >= H ? H - 1 : y) * W + (x < 0 ? 0 : x >= W ? W - 1 : x)) * 4;
  // Sub-pixel sources: which source pixel each of the 2x2 children copies.
  const kids = [0, 0, 0, 0];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const p = idx(x, y);
      const A = idx(x, y - 1);
      const B = idx(x + 1, y);
      const C = idx(x - 1, y);
      const D = idx(x, y + 1);
      kids[0] = kids[1] = kids[2] = kids[3] = p;
      if (s[p + 3] > 0) {
        // Scale2x: round off diagonal steps.
        if (!same(s, C, B) && !same(s, A, D)) {
          if (same(s, A, C) && s[A + 3] > 0) kids[0] = A;
          if (same(s, A, B) && s[A + 3] > 0) kids[1] = A;
          if (same(s, D, C) && s[D + 3] > 0) kids[2] = D;
          if (same(s, D, B) && s[D + 3] > 0) kids[3] = D;
        }
        // Thin lines: a one-pixel vertical line (darker or lighter than both sides) keeps
        // only its left half; a horizontal one keeps only its top half (grout, seams, bevel highlights).
        if (s[B + 3] > 0 && s[C + 3] > 0 && extreme(s, p, C, B)) {
          kids[1] = B;
          kids[3] = B;
        }
        if (s[D + 3] > 0 && s[A + 3] > 0 && extreme(s, p, A, D)) {
          kids[2] = kids[2] === p ? D : kids[2];
          kids[3] = D;
        }
      }
      for (let k = 0; k < 4; k++) {
        const X = x * 2 + (k & 1);
        const Y = y * 2 + (k >> 1);
        const q = kids[k];
        const o = (Y * W2 + X) * 4;
        let r = s[q];
        let gg = s[q + 1];
        let b = s[q + 2];
        // Grain on flat areas only (pixels that match their neighbours), so lines stay crisp.
        if (q === p && same(s, p, A) && same(s, p, B) && same(s, p, C) && same(s, p, D)) {
          const n = hash(X + ox * 2, Y + oy * 2);
          const f = n < 0.1 ? 0.95 : n > 0.93 ? 1.045 : 1;
          if (f !== 1) {
            r = r * f;
            gg = gg * f;
            b = b * f;
          }
        }
        d[o] = r;
        d[o + 1] = gg;
        d[o + 2] = b;
        d[o + 3] = s[q + 3];
      }
    }
  g.putImageData(img, 0, 0);
}
