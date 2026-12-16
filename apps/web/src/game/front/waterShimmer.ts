/**
 * Moving water for a painted map: light glinting on the crests of slow waves where the painting
 * shows open water, and streaks running down a waterfall. Made once from the painting itself
 * (so the glints sit exactly on its water), as a short looping strip of frames laid over it with
 * an additive blend.
 */

export interface ShimmerStrip {
  canvas: HTMLCanvasElement;
  frames: number;
  /** One frame's size in the strip's pixels (16 per tile). */
  fw: number;
  fh: number;
}

const FRAMES = 12;

/** Open water in the painting: bright, blue-green, little red. */
const isWater = (r: number, g: number, b: number) => b > 130 && g > 110 && r < 130 && b - r > 60 && g - r > 40;

/**
 * Glints on a pond. src: the painting (32 px per tile); x, y, w, h: the pond's box in the
 * painting's tiles. The strip is at 16 px per tile.
 */
export function pondShimmer(src: CanvasImageSource, x: number, y: number, w: number, h: number): ShimmerStrip {
  const fw = w * 16;
  const fh = h * 16;
  const read = document.createElement('canvas');
  read.width = fw;
  read.height = fh;
  const rg = read.getContext('2d', { willReadFrequently: true })!;
  rg.imageSmoothingQuality = 'high';
  rg.drawImage(src, x * 32, y * 32, w * 32, h * 32, 0, 0, fw, fh);
  const px = rg.getImageData(0, 0, fw, fh).data;
  const out = document.createElement('canvas');
  out.width = fw * FRAMES;
  out.height = fh;
  const og = out.getContext('2d')!;
  const img = og.createImageData(fw * FRAMES, fh);
  const d = img.data;
  for (let j = 0; j < fh; j++)
    for (let i = 0; i < fw; i++) {
      const k = (j * fw + i) * 4;
      if (!isWater(px[k], px[k + 1], px[k + 2])) continue;
      // How far inside the water (the shore's edge pixels glint less).
      for (let f = 0; f < FRAMES; f++) {
        const t = (f / FRAMES) * Math.PI * 2;
        // Two slow wave trains crossing; glints only on the highest crests.
        const v = Math.sin(i * 0.42 + j * 0.23 + t) + Math.sin(-i * 0.27 + j * 0.51 + 2 * t + 1.3) + 0.6 * Math.sin(i * 0.9 - j * 0.7 - t + 0.4);
        const a = Math.max(0, (v - 1.35) / 1.2);
        if (a <= 0) continue;
        const o = (j * fw * FRAMES + f * fw + i) * 4;
        d[o] = 190;
        d[o + 1] = 240;
        d[o + 2] = 255;
        d[o + 3] = Math.min(255, Math.round(a * 150));
      }
    }
  og.putImageData(img, 0, 0);
  return { canvas: out, frames: FRAMES, fw, fh };
}

/** Streaks running down a waterfall: art is the waterfall's own image (any size), drawn at `scale`. */
export function fallShimmer(art: HTMLCanvasElement, scale: number): ShimmerStrip {
  const fw = Math.max(1, Math.round(art.width * scale));
  const fh = Math.max(1, Math.round(art.height * scale));
  const read = document.createElement('canvas');
  read.width = fw;
  read.height = fh;
  const rg = read.getContext('2d', { willReadFrequently: true })!;
  rg.drawImage(art, 0, 0, fw, fh);
  const px = rg.getImageData(0, 0, fw, fh).data;
  const out = document.createElement('canvas');
  out.width = fw * FRAMES;
  out.height = fh;
  const og = out.getContext('2d')!;
  const img = og.createImageData(fw * FRAMES, fh);
  const d = img.data;
  for (let j = 0; j < fh; j++)
    for (let i = 0; i < fw; i++) {
      const k = (j * fw + i) * 4;
      const r = px[k], g = px[k + 1], b = px[k + 2];
      // The falling water is the bright pale blue of the art.
      if (px[k + 3] < 128 || !(b > 170 && g > 150 && b - r > 30)) continue;
      const lane = Math.sin(i * 1.7) * 0.5 + Math.sin(i * 0.55 + 1) * 0.5;
      for (let f = 0; f < FRAMES; f++) {
        const phase = (j / 9 - (f / FRAMES) * 2 + lane) % 1;
        const p = phase < 0 ? phase + 1 : phase;
        const a = p < 0.22 ? 1 - p / 0.22 : 0;
        if (a <= 0) continue;
        const o = (j * fw * FRAMES + f * fw + i) * 4;
        d[o] = 225;
        d[o + 1] = 250;
        d[o + 2] = 255;
        d[o + 3] = Math.round(a * 170);
      }
    }
  og.putImageData(img, 0, 0);
  return { canvas: out, frames: FRAMES, fw, fh };
}
