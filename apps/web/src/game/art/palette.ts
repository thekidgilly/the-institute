/**
 * Shared colour helpers and the facility palette. Every procedural texture pulls from here so the
 * whole building reads as one lit, coherent place: warm amber lamplight, cold teal shadows,
 * olive institutional paint, brass and worn steel.
 */

export type Ctx = CanvasRenderingContext2D;

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${((c(r) << 16) | (c(g) << 8) | c(b)).toString(16).padStart(6, '0')}`;
}

/**
 * Darken (amt < 0) or lighten (amt > 0). Darkening shifts slightly toward cool blue and lightening
 * toward warm yellow, the hue-shifted ramps that keep pixel art from looking muddy.
 */
export function shade(hex: string, amt: number): string {
  const [r, g, b] = hexToRgb(hex);
  if (amt < 0) {
    // Shadows cool toward deep teal-blue rather than going grey.
    const k = 1 + amt;
    const t = -amt;
    return rgbToHex(r * k * (1 - t * 0.18), g * k + t * 6, b * k + t * 28);
  }
  // Highlights warm toward pale yellow.
  return rgbToHex(r + (255 - r) * amt + amt * 14, g + (255 - g) * amt + amt * 10, b + (255 - b) * amt * 0.7);
}

export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

export function numToHex(n: number): string {
  return `#${(n & 0xffffff).toString(16).padStart(6, '0')}`;
}

/** Deterministic 0..1 noise for a pair of integers. */
export function hash(x: number, y: number, s = 0): number {
  let h = (x * 374761393 + y * 668265263 + s * 2246822519) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise, for large-scale stains and wear. */
export function vnoise(x: number, y: number, scale: number, s = 0): number {
  const fx = x / scale;
  const fy = y / scale;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = hash(ix, iy, s);
  const b = hash(ix + 1, iy, s);
  const c = hash(ix, iy + 1, s);
  const d = hash(ix + 1, iy + 1, s);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export function px(ctx: Ctx, x: number, y: number, w: number, h: number, c: string): void {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w, h);
}

/** 4x4 Bayer matrix, for ordered dithering of gradients. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export function bayer(x: number, y: number): number {
  return (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
}

export const PAL = {
  void: '#07080a',
  rock: '#0c0d0c',
  rockHi: '#131412',
  wallTop: '#1a1b19',
  wallTopHi: '#2c2e29',
  wallRim: '#4a4c42',
  outline: '#0a0a0c',
  brass: '#b88a3e',
  brassHi: '#e2b964',
  brassD: '#6e4f22',
  steel: '#707670',
  steelHi: '#a3a89e',
  steelD: '#43474a',
  olive: '#56603f',
  oliveD: '#3b4230',
  cream: '#ddd4bb',
  paper: '#e9e2cc',
  wood: '#6e4a2c',
  woodHi: '#8c6440',
  woodD: '#47301d',
  leather: '#6b3326',
  red: '#c8392b',
  redHi: '#ff6a52',
  amber: '#e6a93c',
  amberHi: '#ffd27a',
  phosphor: '#7dffb0',
  phosphorD: '#2f8a5a',
  cyan: '#6fe3ff',
  cyanD: '#2a6f86',
} as const;
