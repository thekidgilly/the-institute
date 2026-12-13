/**
 * Landmarks for the grounds, drawn at 32 px per tile (shown at half size, like the art packs):
 * a pond of any size (stone banks, shallows, deep water, ripples, lily pads), the great owl statue
 * (granite, moss, glowing amber eyes; about three times a person's height) and a stone fire pit.
 */
import type { ObjectArt } from './furniture';

export type RGB = [number, number, number];
const D = 32;

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function hash(x: number, y: number, s = 0): number {
  let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in [0, 1]. */
export function noise(x: number, y: number, s: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s);
  const b = hash(xi + 1, yi, s);
  const c = hash(xi, yi + 1, s);
  const d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export class Px {
  readonly img: { data: Uint8ClampedArray };
  constructor(readonly w: number, readonly h: number) {
    this.img = { data: new Uint8ClampedArray(w * h * 4) };
  }
  set(x: number, y: number, c: RGB, a = 255): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.img.data[i] = c[0];
    this.img.data[i + 1] = c[1];
    this.img.data[i + 2] = c[2];
    this.img.data[i + 3] = a;
  }
  alpha(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.img.data[(y * this.w + x) * 4 + 3];
  }
  /** A one-pixel dark outline round everything drawn. */
  outline(c: RGB = [17, 17, 26]): void {
    const solid = new Uint8Array(this.w * this.h);
    for (let i = 0; i < solid.length; i++) solid[i] = this.img.data[i * 4 + 3] > 60 ? 1 : 0;
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (solid[y * this.w + x]) continue;
        const n = (x > 0 && solid[y * this.w + x - 1]) || (x < this.w - 1 && solid[y * this.w + x + 1]) || (y > 0 && solid[(y - 1) * this.w + x]) || (y < this.h - 1 && solid[(y + 1) * this.w + x]);
        if (n) this.set(x, y, c);
      }
  }
  canvas(): HTMLCanvasElement {
    const c = canvas(this.w, this.h);
    const ctx = c.getContext('2d');
    const id = ctx?.createImageData?.(this.w, this.h);
    if (ctx && id) {
      id.data.set(this.img.data);
      ctx.putImageData(id, 0, 0);
    }
    return c;
  }
}

export const mix = (a: RGB, b: RGB, t: number): RGB => [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];

// ------------------------------------------------------------------------------------------ pond
export function pond(wT: number, hT: number): ObjectArt {
  const W = wT * D;
  const H = hT * D;
  const p = new Px(W, H);
  const cx = W / 2;
  const cy = H / 2;
  const rx = W / 2 - 3;
  const ry = H / 2 - 3;
  const STONE: RGB[] = [[86, 92, 98], [118, 124, 128], [150, 154, 156], [176, 178, 176]];
  const MOSS: RGB = [92, 128, 70];
  const SHALLOW: RGB = [74, 150, 160];
  const MID: RGB = [40, 104, 134];
  const DEEP: RGB = [22, 58, 92];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      // An organic outline: a squircle pushed in and out by noise.
      const ang = Math.atan2(dy, dx);
      const wob = 0.07 * (noise(Math.cos(ang) * 2.2 + 5, Math.sin(ang) * 2.2 + 5, 3) - 0.5) * 2;
      const r = Math.pow(Math.pow(Math.abs(dx), 2.6) + Math.pow(Math.abs(dy), 2.6), 1 / 2.6);
      const edge = 1 + wob;
      if (r > edge) continue;
      const bank = 9 / Math.min(rx, ry);
      if (r > edge - bank) {
        // Stone bank: rounded stones with moss in the cracks.
        const s = noise(x / 5, y / 5, 7);
        const k = s > 0.62 ? 3 : s > 0.45 ? 2 : s > 0.3 ? 1 : 0;
        const crack = noise(x / 2.5, y / 2.5, 9) < 0.2;
        p.set(x, y, crack ? (hash(x, y) < 0.5 ? MOSS : STONE[0]) : y < cy && r > edge - bank / 2 ? STONE[Math.min(3, k + 1)] : STONE[k]);
        continue;
      }
      const depth = Math.min(1, (edge - bank - r) / 0.45);
      let c = depth < 0.18 ? SHALLOW : mix(MID, DEEP, Math.min(1, (depth - 0.18) / 0.8));
      // Dithered band between shallow and mid.
      if (depth >= 0.12 && depth < 0.24 && (x + y) % 2) c = MID;
      // Ripples: short light dashes.
      const rip = noise(x / 14, y / 4, 11);
      if (rip > 0.78 && (x + Math.floor(y / 3)) % 7 < 3) c = mix(c, [170, 215, 225], 0.55);
      // Sky reflection along the far (top) bank.
      if (dy < -0.55 && depth < 0.45 && hash(x >> 1, y) < 0.25) c = mix(c, [150, 200, 220], 0.35);
      p.set(x, y, c);
    }
  // Lily pads with a few pink flowers.
  const pads = Math.max(3, Math.round((wT * hT) / 10));
  for (let i = 0; i < pads; i++) {
    const a = hash(i, 3, 5) * Math.PI * 2;
    const rr = 0.35 + hash(i, 4, 5) * 0.4;
    const px = cx + Math.cos(a) * rx * rr;
    const py = cy + Math.sin(a) * ry * rr;
    const s = 3 + Math.floor(hash(i, 6, 5) * 3);
    for (let y = -s; y <= s; y++)
      for (let x = -s - 1; x <= s + 1; x++) {
        if ((x * x) / ((s + 1) * (s + 1)) + (y * y) / (s * s) > 1) continue;
        if (y < 0 && Math.abs(x) <= 0 && x >= 0) continue; // the notch
        p.set(px + x, py + y, y < 0 ? [92, 160, 72] : [66, 128, 56]);
      }
    if (hash(i, 8, 5) < 0.45) {
      p.set(px, py - 1, [246, 168, 196]);
      p.set(px + 1, py - 1, [255, 214, 228]);
      p.set(px, py - 2, [236, 140, 176]);
    }
  }
  p.outline();
  return { base: p.canvas(), emissive: null, ox: 0, oy: 0, scale: 0.5 };
}

// ------------------------------------------------------------------------------------- great owl
/** Footprint 4 x 2 tiles (the plinth); the statue rises about six tiles above it. */
export function owl(): ObjectArt {
  const W = 4 * D;
  const H = 8 * D;
  const p = new Px(W, H);
  const em = new Px(W, H);
  const G: RGB[] = [[52, 58, 68], [74, 82, 94], [100, 108, 120], [130, 138, 148], [162, 168, 176]];
  const MOSS: RGB[] = [[58, 92, 52], [82, 120, 64]];
  const cx = W / 2;
  // Plinth: two stone steps.
  const baseY = H - 6;
  for (let y = H - 34; y < baseY; y++)
    for (let x = 4; x < W - 4; x++) {
      const top = y < H - 28;
      const step = y >= H - 16;
      const inset = step ? 0 : 8;
      if (x < 4 + inset || x >= W - 4 - inset) continue;
      const k = top ? 4 : x < W * 0.3 ? 3 : x > W * 0.75 ? 1 : 2;
      const seam = (y - (H - 34)) % 9 === 0 || (x + (y > H - 16 ? 0 : 9)) % 18 === 0;
      p.set(x, y, seam ? G[Math.max(0, k - 2)] : G[k]);
    }
  // Body: a tall egg, broad at the bottom.
  const by = H - 34; // feet line
  const bodyH = 150;
  const top = by - bodyH;
  for (let y = top; y < by; y++) {
    const t = (y - top) / bodyH; // 0 head top .. 1 feet
    const half = t < 0.36 ? 30 + Math.sin((t / 0.36) * Math.PI * 0.5) * 18 : 48 + Math.sin(((t - 0.36) / 0.64) * Math.PI) * 10 - (t > 0.92 ? (t - 0.92) * 120 : 0);
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const u = (x - cx) / half; // -1..1
      // Light from the upper left.
      let k = u < -0.55 ? 3 : u < 0.1 ? 2 : u < 0.6 ? 1 : 0;
      if (t < 0.36) k = Math.min(4, k + 1);
      let c = G[k];
      // Breast feathers: scalloped rows.
      if (t > 0.42 && t < 0.9 && Math.abs(u) < 0.62) {
        const row = Math.floor((y - top) / 7);
        const sx = (x - cx + (row % 2) * 4) % 8;
        const sy = (y - top) % 7;
        if (sy === 6 || (sy > 3 && (sx === 0 || sx === 7 || sx === -1 || sx === -8))) c = G[Math.max(0, k - 1)];
        if (sy === 0 && Math.abs(sx) > 2 && Math.abs(sx) < 6) c = G[Math.min(4, k + 1)];
      }
      // Wings folded on the sides with long primaries.
      if (t > 0.38 && Math.abs(u) > 0.62) {
        c = G[Math.max(0, k - 1)];
        if ((x + Math.floor(y / 3)) % 6 === 0) c = G[0];
      }
      // Moss on the shaded side and low down.
      const m = noise(x / 6, y / 6, 21);
      if ((u > 0.35 && m > 0.62) || (t > 0.82 && m > 0.7)) c = MOSS[m > 0.75 ? 1 : 0];
      p.set(x, y, c);
    }
  }
  // Ear tufts.
  for (const sgn of [-1, 1]) {
    for (let i = 0; i < 18; i++) {
      const x0 = cx + sgn * (22 + i * 0.6);
      const y0 = top + 4 - i;
      for (let w = 0; w < Math.max(1, 7 - i / 3); w++) p.set(x0 + sgn * w * 0.6 - sgn * 3, y0 + w * 0.4, G[sgn < 0 ? 3 : 1]);
    }
  }
  // Facial disc and eyes.
  const ey = top + 34;
  for (const sgn of [-1, 1]) {
    const ex = cx + sgn * 17;
    for (let y = -15; y <= 15; y++)
      for (let x = -15; x <= 15; x++) {
        const d = Math.hypot(x, y);
        if (d > 15) continue;
        if (d > 12) p.set(ex + x, ey + y, G[1]);
        else if (d > 8) p.set(ex + x, ey + y, (Math.round(Math.atan2(y, x) * 4) % 2 ? G[3] : G[4]));
        else if (d > 5.5) {
          p.set(ex + x, ey + y, [214, 140, 30]);
          em.set(ex + x, ey + y, [255, 170, 40], 230);
        } else {
          p.set(ex + x, ey + y, [16, 14, 18]);
          if (x === -2 && y === -2) {
            p.set(ex + x, ey + y, [255, 236, 190]);
            em.set(ex + x, ey + y, [255, 236, 190]);
          }
        }
      }
  }
  // Beak.
  for (let y = 0; y < 16; y++) for (let x = -Math.max(0, 5 - y / 3); x <= Math.max(0, 5 - y / 3); x++) p.set(cx + x, ey + 6 + y, y < 3 ? G[4] : x < 0 ? G[2] : G[1]);
  // Brow ridge between the eyes, giving it a stern look.
  for (let x = -26; x <= 26; x++) p.set(cx + x, ey - 16 + Math.abs(x) * 0.18, G[0]);
  // Talons over the plinth edge.
  for (const sgn of [-1, 1])
    for (let k = 0; k < 3; k++) {
      const tx = cx + sgn * (14 + k * 7);
      for (let y = 0; y < 8; y++) p.set(tx, by - 2 + y, y > 5 ? G[0] : G[2]);
      p.set(tx + 1, by - 2, G[3]);
    }
  p.outline();
  // Contact shadow under the plinth.
  for (let x = 2; x < W - 2; x++) for (let y = baseY; y < H; y++) if (!p.alpha(x, y)) p.set(x, y, [10, 18, 12], 90);
  return { base: p.canvas(), emissive: em.canvas(), ox: 0, oy: H - 2 * D, scale: 0.5 };
}

// -------------------------------------------------------------------------------------- fire pit
/** A ring of stones with charred logs; the flames are a campfire effect placed on top. */
export function firePit(): ObjectArt {
  const W = 2 * D;
  const H = 2 * D;
  const p = new Px(W, H);
  const cx = W / 2;
  const cy = H / 2 + 2;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const d = Math.hypot((x - cx) / 1.0, (y - cy) / 0.72);
      if (d < 13) p.set(x, y, d < 9 ? [44, 30, 24] : [70, 52, 40]);
    }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const sx = cx + Math.cos(a) * 19;
    const sy = cy + Math.sin(a) * 13.5;
    const s = 4.5;
    for (let y = -s; y <= s; y++)
      for (let x = -s - 1; x <= s + 1; x++) {
        if ((x * x) / ((s + 1) ** 2) + (y * y) / (s * s) > 1) continue;
        p.set(sx + x, sy + y, y < -1 ? [168, 164, 156] : x > 1 ? [96, 94, 92] : [132, 128, 122]);
      }
  }
  for (const [a, b] of [[-10, 6], [10, -6], [-6, -9]])
    for (let t = 0; t <= 1; t += 0.05) {
      const x = cx + a * (1 - 2 * t);
      const y = cy + b * (1 - 2 * t) * 0.4;
      p.set(x, y, [58, 38, 26]);
      p.set(x, y + 1, [36, 24, 18]);
    }
  p.outline();
  return { base: p.canvas(), emissive: null, ox: 0, oy: 0, scale: 0.5 };
}
