/**
 * Special effects at the 32 px detail of the furniture and people. The effects are drawn at 16 px
 * per tile; each one is redrawn here at twice the detail the first time it is used, and shown at
 * half size:
 * - edges are smoothed (Scale2x), so curves and diagonals don't step in chunky pixels;
 * - glowing effects (fire, magic, energy) get a hot white core, a one-pixel gloss along their top
 *   edges and a soft bloom around them;
 * - solid effects (ice, smoke, tendrils) get a selective outline (each edge outlined in a dark
 *   shade of its own colour, as the furniture is), a highlight along the top and shade along the
 *   bottom, so they read as rendered objects rather than flat shapes.
 */
import { fxEffect, fxGlows, fxImage, type FxEffect } from './fx';

/** Padding round each frame at 2x, for the bloom and outline. */
const PAD = 6;

export interface PolishedFx {
  canvas: HTMLCanvasElement;
  /** Canvas size and pivot of the effect at 2x, padding included. */
  size: [number, number];
  pivot: [number, number];
  frames: { x: number; y: number; w: number; h: number; ox: number; oy: number; ms: number }[];
}

const cache = new Map<string, PolishedFx | null>();

const lumOf = (r: number, g: number, b: number) => (r * 0.299 + g * 0.587 + b * 0.114) / 255;

/** Scale2x on RGBA: each pixel becomes four, taking a neighbour's colour where two edges meet. */
function scale2x(s: Uint8ClampedArray, W: number, H: number): Uint8ClampedArray {
  const W2 = W * 2;
  const d = new Uint8ClampedArray(W2 * H * 2 * 4);
  const px = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : (y * W + x) * 4);
  const eq = (i: number, j: number) => {
    if (i < 0 || j < 0) return i === j;
    return s[i] === s[j] && s[i + 1] === s[j + 1] && s[i + 2] === s[j + 2] && s[i + 3] === s[j + 3];
  };
  const put = (o: number, i: number) => {
    if (i < 0) return;
    d[o] = s[i];
    d[o + 1] = s[i + 1];
    d[o + 2] = s[i + 2];
    d[o + 3] = s[i + 3];
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const P = px(x, y);
      const A = px(x, y - 1);
      const B = px(x + 1, y);
      const C = px(x - 1, y);
      const D = px(x, y + 1);
      const o1 = ((y * 2) * W2 + x * 2) * 4;
      const o2 = o1 + 4;
      const o3 = o1 + W2 * 4;
      const o4 = o3 + 4;
      put(o1, eq(C, A) && !eq(C, D) && !eq(A, B) ? A : P);
      put(o2, eq(A, B) && !eq(A, C) && !eq(B, D) ? B : P);
      put(o3, eq(D, C) && !eq(D, B) && !eq(C, A) ? C : P);
      put(o4, eq(B, D) && !eq(B, A) && !eq(D, C) ? D : P);
    }
  return d;
}

/** Box blur of one channel set (premultiplied RGBA as floats), radius r, in place-ish. */
function blur(src: Float32Array, W: number, H: number, r: number): Float32Array {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const n = 2 * r + 1;
  for (let y = 0; y < H; y++)
    for (let c = 0; c < 4; c++) {
      let acc = 0;
      for (let x = -r; x <= r; x++) acc += src[(y * W + Math.min(W - 1, Math.max(0, x))) * 4 + c];
      for (let x = 0; x < W; x++) {
        tmp[(y * W + x) * 4 + c] = acc / n;
        const add = Math.min(W - 1, x + r + 1);
        const sub = Math.max(0, x - r);
        acc += src[(y * W + add) * 4 + c] - src[(y * W + sub) * 4 + c];
      }
    }
  for (let x = 0; x < W; x++)
    for (let c = 0; c < 4; c++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[(Math.min(H - 1, Math.max(0, y)) * W + x) * 4 + c];
      for (let y = 0; y < H; y++) {
        out[(y * W + x) * 4 + c] = acc / n;
        const add = Math.min(H - 1, y + r + 1);
        const sub = Math.max(0, y - r);
        acc += tmp[(add * W + x) * 4 + c] - tmp[(sub * W + x) * 4 + c];
      }
    }
  return out;
}

/** One frame, polished: W x H source pixels in, (2W + 2 PAD) x (2H + 2 PAD) out. */
export function polishFrame(src: Uint8ClampedArray, W: number, H: number, glow: boolean): ImageData {
  const up = scale2x(src, W, H);
  const W2 = W * 2 + PAD * 2;
  const H2 = H * 2 + PAD * 2;
  const d = new Uint8ClampedArray(W2 * H2 * 4);
  for (let y = 0; y < H * 2; y++) d.set(up.subarray(y * W * 2 * 4, (y + 1) * W * 2 * 4), ((y + PAD) * W2 + PAD) * 4);
  const base = d.slice();
  const ab = (x: number, y: number) => (x < 0 || y < 0 || x >= W2 || y >= H2 ? 0 : base[(y * W2 + x) * 4 + 3]);
  if (glow) {
    // Hot core and gloss: the brightest pixels run towards white; the top edge of each shape
    // catches a one-pixel highlight.
    for (let y = 0; y < H2; y++)
      for (let x = 0; x < W2; x++) {
        const i = (y * W2 + x) * 4;
        if (base[i + 3] < 60) continue;
        const l = lumOf(base[i], base[i + 1], base[i + 2]);
        let k = l > 0.72 ? (l - 0.72) / 0.28 * 0.55 : 0;
        if (ab(x, y - 1) < 40 && base[i + 3] > 140) k = Math.max(k, 0.46);
        else if (ab(x, y - 2) < 40 && base[i + 3] > 140) k = Math.max(k, 0.16);
        if (k > 0) {
          d[i] += (255 - d[i]) * k;
          d[i + 1] += (255 - d[i + 1]) * k;
          d[i + 2] += (255 - d[i + 2]) * k;
        }
      }
    // Bloom: the bright parts, blurred, laid under the picture.
    const bright = new Float32Array(W2 * H2 * 4);
    for (let i = 0; i < W2 * H2; i++) {
      const al = base[i * 4 + 3] / 255;
      const l = lumOf(base[i * 4], base[i * 4 + 1], base[i * 4 + 2]);
      const w = al * Math.min(1, Math.max(0, (l - 0.25) / 0.5));
      bright[i * 4] = base[i * 4] * w;
      bright[i * 4 + 1] = base[i * 4 + 1] * w;
      bright[i * 4 + 2] = base[i * 4 + 2] * w;
      bright[i * 4 + 3] = 255 * w;
    }
    const halo = blur(blur(bright, W2, H2, 3), W2, H2, 3);
    for (let i = 0; i < W2 * H2; i++) {
      const ha = (halo[i * 4 + 3] / 255) * 0.65;
      if (ha <= 0.004) continue;
      const o = i * 4;
      const sa = d[o + 3] / 255;
      // Halo colour (un-premultiplied), a touch lighter.
      const hr = Math.min(255, (halo[o] / Math.max(1e-3, halo[o + 3] / 255)) * 1.1);
      const hg = Math.min(255, (halo[o + 1] / Math.max(1e-3, halo[o + 3] / 255)) * 1.1);
      const hb = Math.min(255, (halo[o + 2] / Math.max(1e-3, halo[o + 3] / 255)) * 1.1);
      // Picture over halo.
      const outA = sa + ha * (1 - sa);
      if (outA <= 0) continue;
      d[o] = (d[o] * sa + hr * ha * (1 - sa)) / outA;
      d[o + 1] = (d[o + 1] * sa + hg * ha * (1 - sa)) / outA;
      d[o + 2] = (d[o + 2] * sa + hb * ha * (1 - sa)) / outA;
      d[o + 3] = outA * 255;
    }
  } else {
    // Rendered edges: highlight along the top, shade along the bottom (solid pixels only, so
    // mists stay soft).
    for (let y = 0; y < H2; y++)
      for (let x = 0; x < W2; x++) {
        const i = (y * W2 + x) * 4;
        if (base[i + 3] < 170) continue;
        // Light from above: a bright rim, then a softer second row.
        const lift = ab(x, y - 1) < 60 ? 0.38 : ab(x, y - 2) < 60 ? 0.14 : 0;
        if (lift) {
          d[i] += (255 - d[i]) * lift;
          d[i + 1] += (255 - d[i + 1]) * lift;
          d[i + 2] += (255 - d[i + 2]) * lift;
        } else if (ab(x, y + 1) < 60 || ab(x, y + 2) < 60) {
          d[i] *= 0.72;
          d[i + 1] *= 0.72;
          d[i + 2] *= 0.78;
        }
      }
    // Selective outline: empty pixels beside a solid one take a deep shade of its colour.
    const shade = d.slice();
    for (let y = 0; y < H2; y++)
      for (let x = 0; x < W2; x++) {
        const i = (y * W2 + x) * 4;
        if (ab(x, y) > 40) continue;
        let best = -1;
        for (const [dx, dy] of [
          [0, -1],
          [0, 1],
          [-1, 0],
          [1, 0],
        ]) {
          const xx = x + dx;
          const yy = y + dy;
          if (ab(xx, yy) >= 200) {
            best = (yy * W2 + xx) * 4;
            break;
          }
        }
        if (best < 0) continue;
        shade[i] = base[best] * 0.28;
        shade[i + 1] = base[best + 1] * 0.28;
        shade[i + 2] = base[best + 2] * 0.34 + 6;
        shade[i + 3] = 225;
      }
    d.set(shade);
  }
  return new ImageData(d, W2, H2);
}

/** An effect redrawn at 2x (cached): its frames in one strip, with their place in the effect. */
export function polishedFx(id: string): PolishedFx | null {
  if (cache.has(id)) return cache.get(id)!;
  const e: FxEffect | undefined = fxEffect(id);
  const img = fxImage();
  if (!e || !img) return null;
  const glow = fxGlows(e);
  const read = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const parts: { data: ImageData; ox: number; oy: number; ms: number }[] = [];
  for (const f of e.frames) {
    read.canvas.width = f.w;
    read.canvas.height = f.h;
    read.clearRect(0, 0, f.w, f.h);
    read.drawImage(img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
    parts.push({ data: polishFrame(read.getImageData(0, 0, f.w, f.h).data, f.w, f.h, glow), ox: f.ox * 2, oy: f.oy * 2, ms: f.ms });
  }
  // Pack the frames in rows up to 2048 px wide.
  const MAXW = 2048;
  let x = 0;
  let y = 0;
  let row = 0;
  let width = 0;
  const at: { x: number; y: number }[] = [];
  for (const p of parts) {
    if (x + p.data.width > MAXW) {
      x = 0;
      y += row + 1;
      row = 0;
    }
    at.push({ x, y });
    x += p.data.width + 1;
    width = Math.max(width, x);
    row = Math.max(row, p.data.height);
  }
  const c = document.createElement('canvas');
  c.width = Math.max(1, width);
  c.height = Math.max(1, y + row);
  const g = c.getContext('2d')!;
  parts.forEach((p, i) => g.putImageData(p.data, at[i].x, at[i].y));
  const out: PolishedFx = {
    canvas: c,
    size: [e.size[0] * 2 + PAD * 2, e.size[1] * 2 + PAD * 2],
    pivot: [e.pivot[0] * 2 + PAD, e.pivot[1] * 2 + PAD],
    frames: parts.map((p, i) => ({ x: at[i].x, y: at[i].y, w: p.data.width, h: p.data.height, ox: p.ox, oy: p.oy, ms: p.ms })),
  };
  cache.set(id, out);
  return out;
}

/** The polished effect at its fullest frame, on its full canvas (Library and dock pictures). Only
 * that one frame is polished, so a list of effects stays quick to open. */
const stills = new Map<string, HTMLCanvasElement | null>();
export function polishedStill(id: string): HTMLCanvasElement | null {
  if (stills.has(id)) return stills.get(id)!;
  const e = fxEffect(id);
  const img = fxImage();
  if (!e || !img) return null;
  const read = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  let best: { data: Uint8ClampedArray; f: FxEffect['frames'][number] } | null = null;
  let most = -1;
  for (const f of e.frames) {
    read.canvas.width = f.w;
    read.canvas.height = f.h;
    read.clearRect(0, 0, f.w, f.h);
    read.drawImage(img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
    const d = read.getImageData(0, 0, f.w, f.h).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
    if (n > most) {
      most = n;
      best = { data: d, f };
    }
  }
  if (!best) return null;
  const out = polishFrame(best.data, best.f.w, best.f.h, fxGlows(e));
  const c = document.createElement('canvas');
  c.width = e.size[0] * 2 + PAD * 2;
  c.height = e.size[1] * 2 + PAD * 2;
  c.getContext('2d')!.putImageData(out, best.f.ox * 2, best.f.oy * 2);
  stills.set(id, c);
  return c;
}
