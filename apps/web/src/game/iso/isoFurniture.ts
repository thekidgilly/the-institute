/**
 * Isometric furniture and fittings, each built from shaded boxes and hand-placed pixel detail
 * (screens, books, drawers, bedding, foliage). Every object gets a base canvas and, when it has
 * screens, lamps or LEDs, an emissive canvas drawn additively above the lighting.
 *
 * Long objects show their detail on the face the camera can see: the south face when they run
 * along x, the east face when they run along y.
 */
import type { FacilityObject } from '@institute/shared';
import { hash, shade } from '../art/palette';
import { PixelBuffer, rgb, type RGB } from '../art/pixelBuffer';
import { HH, HW } from './iso';
import { boxCanvasSize, bufferToCanvas, isoBox, isoQuad, OUTLINE, type BoxStyle, type FaceFn } from './isoPaint';

const BOOK = ['#7a3a2e', '#3f5c6e', '#6e6a3a', '#4a6a3f', '#8a6a3c', '#5a4a6e', '#9a8a5a', '#2e4a3a', '#a0522d', '#c9b98c'];
const PHOS = ['#7dffb0', '#6fe3ff', '#ffc56a'];

/** Height in pixels each object needs above its footprint (sizes the canvas). */
const HEIGHT: Partial<Record<FacilityObject['type'], number>> = {
  'crt-bank': 30, bookshelf: 32, locker: 28, vending: 30, elevator: 36, 'reel-computer': 30, screen: 40, fireplace: 28, 'metal-detector': 30,
  'monitor-wall': 46, 'server-rack': 34, 'stream-desk': 44, 'floor-lamp': 36, 'gaming-chair': 24, 'mini-bar': 22, sectional: 16,
  tree: 58, 'lamp-post': 40, bunk: 26, 'medical-bed': 26, plant: 22, globe: 20, 'memory-chair': 24, podium: 20, 'command-dais': 24, 'water-cooler': 22,
};

export interface IsoObjectArt {
  base: HTMLCanvasElement;
  emissive: HTMLCanvasElement | null;
  /** Where the object's north ground corner sits in the canvas. */
  ox: number;
  oy: number;
}

class Painter {
  readonly buf: PixelBuffer;
  readonly em: PixelBuffer;
  emUsed = false;
  constructor(
    W: number,
    H: number,
    readonly ox: number,
    readonly oy: number,
  ) {
    this.buf = new PixelBuffer(W, H);
    this.em = new PixelBuffer(W, H);
  }
  /** A box at (bx, by) tiles inside the footprint, z pixels off the floor. */
  box(bx: number, by: number, w: number, d: number, h: number, z: number, s: BoxStyle) {
    isoBox(this.buf, this.ox + (bx - by) * HW, this.oy + (bx + by) * HH - z, w, d, h, s);
  }
  quad(bx: number, by: number, w: number, d: number, c: string, a = 1, z = 0) {
    isoQuad(this.buf, this.ox + (bx - by) * HW, this.oy + (bx + by) * HH - z, w, d, rgb(c), a);
  }
  /** Screen position of a point (tiles in the footprint, z pixels up). */
  at(bx: number, by: number, z = 0): [number, number] {
    return [Math.round(this.ox + (bx - by) * HW), Math.round(this.oy + (bx + by) * HH - z)];
  }
  px(x: number, y: number, c: string | RGB, glow = false) {
    const col = typeof c === 'string' ? rgb(c) : c;
    this.buf.set(x, y, col);
    if (glow) {
      this.em.set(x, y, col);
      this.emUsed = true;
    }
  }
  /** Mark emissive pixels for an area already painted (copies them). */
  glowRect(x: number, y: number, w: number, h: number) {
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) {
        if (xx < 0 || yy < 0 || xx >= this.buf.w || yy >= this.buf.h) continue;
        const i = (yy * this.buf.w + xx) * 4;
        if (this.buf.data[i + 3]) {
          this.em.set(xx, yy, [this.buf.data[i], this.buf.data[i + 1], this.buf.data[i + 2]]);
          this.emUsed = true;
        }
      }
  }
  /** A rounded foliage clump: lit from the north-west, shadowed to the south-east, with clusters. */
  blob(cx: number, cy: number, rx: number, ry: number, pal: string[], seed: number) {
    const [dark, mid, light, hi] = pal.map((c) => rgb(c));
    for (let y = -ry; y <= ry; y++)
      for (let x = -rx; x <= rx; x++) {
        const n = (x * x) / (rx * rx) + (y * y) / (ry * ry);
        const edge = 1 - (hash(Math.round(cx + x) >> 1, Math.round(cy + y) >> 1, seed) * 0.28);
        if (n > edge) continue;
        const l = -(x / rx) * 0.55 - (y / ry) * 0.75 + (hash(Math.floor((cx + x) / 3), Math.floor((cy + y) / 2), seed + 1) - 0.5) * 0.9;
        const c = l > 0.75 ? hi : l > 0.15 ? light : l > -0.45 ? mid : dark;
        this.buf.set(Math.round(cx + x), Math.round(cy + y), c);
      }
    // outline
    for (let y = -ry - 1; y <= ry + 1; y++)
      for (let x = -rx - 1; x <= rx + 1; x++) {
        const X = Math.round(cx + x);
        const Y = Math.round(cy + y);
        if (X < 0 || Y < 0 || X >= this.buf.w || Y >= this.buf.h) continue;
        const i = (Y * this.buf.w + X) * 4;
        if (this.buf.data[i + 3]) continue;
        const nb = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].some(([dx, dy]) => {
          const xx = X + dx;
          const yy = Y + dy;
          if (xx < 0 || yy < 0 || xx >= this.buf.w || yy >= this.buf.h) return false;
          const n = ((xx - cx) * (xx - cx)) / (rx * rx) + ((yy - cy) * (yy - cy)) / (ry * ry);
          return n <= 1 && this.buf.data[(yy * this.buf.w + xx) * 4 + 3] > 0;
        });
        if (nb) this.buf.set(X, Y, rgb(shade(pal[0], -0.35)));
      }
  }
}

/** Face function: screens in a row on a face, with scanlines and text lines; also emissive. */
function screensFn(p: Painter, color: string, count: number, seed: number, margin = 2, from = 0.18, to = 0.62): FaceFn {
  const c = rgb(color);
  const dimC = rgb(shade(color, -0.45));
  const bez = rgb('#1a1e1c');
  return (u, v, U, V) => {
    const cell = U / count;
    const k = Math.floor(u / cell);
    const cu = u - k * cell;
    const v0 = Math.round(V * from);
    const v1 = Math.round(V * to);
    if (v < v0 || v > v1 || cu < margin || cu > cell - margin) return null;
    if (v === v0 || v === v1 || cu < margin + 1 || cu > cell - margin - 1) return bez;
    const line = (v - v0) % 3 === 0;
    const text = hash(k + seed, v, 3) > 0.45 && cu < cell * 0.7;
    return line ? dimC : text ? c : dimC;
  };
}

function wood(c = '#7a5030') {
  return { top: shade(c, 0.12), side: c };
}
const METAL = { top: '#8a9490', side: '#5e6866' };
const STEEL = { top: '#a8b2b4', side: '#7a8486' };
const DARK = { top: '#3a403e', side: '#262a2a' };
const OLIVE = { top: '#7a8458', side: '#56603f' };
const WHITE = { top: '#e8e6dc', side: '#c4c2b6' };

export function paintIsoObject(o: FacilityObject): IsoObjectArt {
  const w = o.w;
  const d = o.h;
  const H = HEIGHT[o.type] ?? 18;
  const { W, H: CH, ox, oy } = boxCanvasSize(w, d, H, 4);
  const p = new Painter(W, CH, ox, oy);
  const seed = Math.round(o.x * 31 + o.y * 17);
  const alongX = w >= d;
  draw(p, o, w, d, seed, alongX);
  // Emissive pixels survive in the base too; the emissive copy only adds glow.
  return { base: bufferToCanvas(p.buf), emissive: p.emUsed ? bufferToCanvas(p.em) : null, ox, oy };
}

function emitFaceGlow(p: Painter, color: string) {
  // Copy every pixel of the given colour family into the emissive layer.
  const c = rgb(color);
  const d = p.buf.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    if (Math.abs(d[i] - c[0]) < 40 && Math.abs(d[i + 1] - c[1]) < 40 && Math.abs(d[i + 2] - c[2]) < 40) {
      const j = i / 4;
      p.em.set(j % p.buf.w, Math.floor(j / p.buf.w), [d[i], d[i + 1], d[i + 2]]);
      p.emUsed = true;
    }
  }
}

/** Copy every bright pixel (screens, LEDs, lamps) inside a canvas rectangle into the emissive layer. */
function emitBright(p: Painter, minLum = 110, x0 = 0, y0 = 0, x1 = p.buf.w, y1 = p.buf.h) {
  const d = p.buf.data;
  for (let y = Math.max(0, y0); y < Math.min(p.buf.h, y1); y++)
    for (let x = Math.max(0, x0); x < Math.min(p.buf.w, x1); x++) {
      const i = (y * p.buf.w + x) * 4;
      if (!d[i + 3]) continue;
      const lum = d[i] * 0.3 + d[i + 1] * 0.55 + d[i + 2] * 0.15;
      const sat = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
      if (lum >= minLum || (sat > 90 && lum > 70)) {
        p.em.set(x, y, [d[i], d[i + 1], d[i + 2]]);
        p.emUsed = true;
      }
    }
}

/** Broadcast-style content for a modern flat screen: game feed, chat, camera preview, graphs, maps. */
export type ScreenKind = 'game' | 'chat' | 'cam' | 'graph' | 'map' | 'feed' | 'seal' | 'alert';
export function screenPixel(kind: ScreenKind, u: number, v: number, U: number, V: number, seed: number): RGB {
  const fx = u / Math.max(1, U - 1);
  const fy = v / Math.max(1, V - 1);
  switch (kind) {
    case 'game': {
      // A dusky game scene: sky gradient, a horizon, silhouettes and a HUD strip.
      if (fy > 0.86) return rgb(u % 6 < 3 ? '#ffcf5a' : '#2a1a3a');
      const hor = 0.58 + Math.sin(fx * 9 + seed) * 0.06;
      if (fy > hor) return rgb(hash(u >> 1, v >> 1, seed) > 0.7 ? '#3a2a5a' : '#24183a');
      return rgb(fy < 0.25 ? '#6a4ad8' : fy < 0.45 ? '#b05ad8' : '#ff8a7a');
    }
    case 'chat': {
      if (v % 3 === 2) return rgb('#14161e');
      const len = 0.35 + hash(v, seed) * 0.6;
      if (fx > len) return rgb('#14161e');
      if (fx < 0.18) return rgb(['#ff6ad5', '#6fe3ff', '#ffd27a', '#7dffb0'][Math.floor(hash(v, seed + 3) * 4)]);
      return rgb('#c8cce0');
    }
    case 'cam': {
      // Preview of the doctor on camera: grey backdrop, head and shoulders, LIVE tag.
      if (fy < 0.18 && fx < 0.3) return rgb('#ff3a4a');
      const dx = (fx - 0.5) * U;
      const headY = V * 0.42;
      if (Math.hypot(dx, (v - headY) * 1.1) < V * 0.2) return rgb(v < headY - V * 0.1 ? '#8f8a80' : '#e0b894');
      if (v > V * 0.62 && Math.abs(dx) < U * 0.32) return rgb(Math.abs(dx) < U * 0.06 ? '#7a2e2e' : '#e9e4d6');
      return rgb(fy > 0.5 ? '#3a3448' : '#4a4460');
    }
    case 'graph': {
      const y = 0.55 + Math.sin(fx * 12 + seed) * 0.18 + Math.sin(fx * 31 + seed * 2) * 0.06;
      if (Math.abs(fy - y) < 0.07) return rgb('#7dffb0');
      if (u % 6 === 0 || v % 5 === 0) return rgb('#123024');
      return rgb('#0a1a14');
    }
    case 'map': {
      const land = hash(u >> 2, v >> 2, seed) > 0.5;
      if ((u + seed) % 17 === 0 && v % 7 === 3) return rgb('#ff5a4a');
      return rgb(land ? '#2e6a7a' : '#12303a');
    }
    case 'feed': {
      // Grainy green CCTV frame of a room.
      const n = hash(u, v, seed) * 0.25;
      const wall = fy < 0.45;
      const base = wall ? 0.42 : 0.28;
      const g = Math.min(1, base + n + (Math.abs(fx - 0.5) < 0.06 && fy > 0.3 && fy < 0.75 ? 0.35 : 0));
      return [Math.round(40 * g), Math.round(255 * g), Math.round(140 * g)];
    }
    case 'seal': {
      // The Institute seal: concentric rings and an eye on deep blue.
      const r = Math.hypot((fx - 0.5) * U, (fy - 0.5) * V) / (Math.min(U, V) / 2);
      if (r > 0.92) return rgb('#14183a');
      if (r > 0.8) return rgb('#c8a24a');
      if (r > 0.7) return rgb('#1e2a6a');
      if (Math.abs((fy - 0.5) * V) < Math.min(U, V) * (0.25 - Math.abs(fx - 0.5) * 0.4) && r < 0.6) return rgb(r < 0.16 ? '#14183a' : r < 0.3 ? '#6fe3ff' : '#e8ecf0');
      return rgb('#1e2a6a');
    }
    case 'alert':
    default:
      if (fy < 0.25) return rgb('#ff3a4a');
      return rgb(v % 3 === 0 && fx < 0.8 ? '#ffd0d0' : '#3a0e14');
  }
}

/** A flat screen face with a thin bezel. */
function flatScreen(kind: ScreenKind, seed: number, bezel = 1): FaceFn {
  const b = rgb('#0c0d12');
  return (u, v, U, V) => (u < bezel || v < bezel || u >= U - bezel || v >= V - bezel ? b : screenPixel(kind, u - bezel, v - bezel, U - bezel * 2, V - bezel * 2, seed));
}

function line(p: Painter, x0: number, y0: number, x1: number, y1: number, c: string) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) p.px(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c);
}

function draw(p: Painter, o: FacilityObject, w: number, d: number, seed: number, alongX: boolean): void {
  const v = o.variant ?? 0;
  const face = (fn: FaceFn): Partial<BoxStyle> => (alongX ? { southFn: fn } : { eastFn: fn });
  switch (o.type) {
    case 'desk': {
      const col = v === 1 ? '#3e4a52' : '#6a4428';
      p.box(0.08, 0.1, 0.16, d - 0.2, 9, 0, wood(shade(col, -0.15)));
      p.box(w - 0.24, 0.1, 0.16, d - 0.2, 9, 0, wood(shade(col, -0.15)));
      p.box(0.05, 0.05, w - 0.1, d - 0.1, 3, 9, {
        ...wood(col),
        southFn: (u, vv) => (vv === 0 ? rgb(shade(col, 0.3)) : null),
      });
      // Papers, a typewriter or a terminal, and a brass lamp.
      p.quad(0.25, 0.3, 0.35, 0.3, '#e8e2cc', 1, 12);
      if (w >= 2) {
        p.box(w - 0.7, 0.2, 0.3, 0.3, 8, 12, { top: '#c8d0c8', side: '#9aa49c' });
        const [x, y] = p.at(w - 0.55, 0.5, 16);
        for (let i = 0; i < 3; i++) p.px(x - 1 + i, y, '#7dffb0', true);
        const [lx, ly] = p.at(0.2, 0.2, 20);
        p.px(lx, ly, '#ffd08a', true);
        p.px(lx + 1, ly, '#ffd08a', true);
        p.px(lx, ly + 1, '#b88a3e');
        for (let i = 2; i < 8; i++) p.px(lx, ly + i, '#6a5428');
      }
      return;
    }
    case 'console':
    case 'security-desk':
    case 'map-table': {
      const phos = PHOS[o.type === 'console' && (v === 1 || v === 2) ? 1 : 0];
      const body = o.type === 'map-table' ? OLIVE : { top: '#5a6460', side: '#3e4846' };
      const h = o.type === 'map-table' ? 9 : 12;
      p.box(0.05, 0.15, w - 0.1, d - 0.25, h, 0, {
        ...body,
        ...face((u, vv, U) => (vv === 2 && u % 4 === 1 ? rgb(hash(u, seed) > 0.5 ? '#ff6a52' : '#7dffb0') : vv === 5 ? rgb('#2a302e') : null)),
        topFn:
          o.type === 'map-table'
            ? (u, vv) => (hash(u >> 2, vv >> 1, seed) > 0.55 ? rgb('#4a7a5a') : (u + vv) % 7 === 0 ? rgb('#8ac0a0') : rgb('#2e5a4a'))
            : (u, vv) => (u % 3 === 0 && vv % 2 === 0 && hash(u, vv, seed) > 0.6 ? rgb(hash(u, vv) > 0.5 ? '#e6a93c' : '#7dffb0') : null),
      });
      if (o.type === 'map-table') {
        emitFaceGlow(p, '#8ac0a0');
        return;
      }
      // A row of monitors standing on the back of the desk.
      const n = Math.max(1, Math.round((alongX ? w : d) * 1.1));
      if (alongX) p.box(0.1, 0.12, w - 0.2, 0.18, 12, h, { ...DARK, southFn: screensFn(p, phos, n, seed, 1, 0.12, 0.85) });
      else p.box(0.12, 0.1, 0.18, d - 0.2, 12, h, { ...DARK, eastFn: screensFn(p, phos, n, seed, 1, 0.12, 0.85) });
      emitFaceGlow(p, phos);
      return;
    }
    case 'crt-bank': {
      const phos = PHOS[v === 2 ? 1 : 0];
      const n = Math.max(2, Math.round((alongX ? w : d) * 1.5));
      const fn = (u: number, vv: number, U: number, V: number) => {
        const half = vv < V / 2 ? 0 : 1;
        const local = half ? vv - Math.floor(V / 2) : vv;
        return screensFn(p, phos, n, seed + half * 7, 1, 0.12, 0.88)(u, local, U, Math.floor(V / 2));
      };
      if (alongX) p.box(0, 0.1, w, d - 0.3, 28, 0, { ...DARK, southFn: fn });
      else p.box(0.1, 0, w - 0.3, d, 28, 0, { ...DARK, eastFn: fn });
      emitFaceGlow(p, phos);
      return;
    }
    case 'chair':
    case 'armchair': {
      const c = o.type === 'armchair' ? (v === 1 ? '#6a2a24' : '#5a3a26') : '#4a5248';
      const leg = o.type === 'armchair' ? 3 : 6;
      p.box(0.22, 0.22, 0.56, 0.56, leg, 0, DARK);
      p.box(0.18, 0.18, 0.64, 0.64, 3, leg, { top: shade(c, 0.12), side: c });
      p.box(0.18, 0.18, 0.64, 0.14, 12, leg, { top: shade(c, 0.2), side: shade(c, -0.05) });
      if (o.type === 'armchair') {
        p.box(0.18, 0.3, 0.12, 0.52, 7, leg, { top: shade(c, 0.15), side: c });
        p.box(0.7, 0.3, 0.12, 0.52, 7, leg, { top: shade(c, 0.15), side: c });
      }
      return;
    }
    case 'bed':
    case 'cot':
    case 'medical-bed': {
      const frame = o.type === 'medical-bed' ? STEEL : o.type === 'cot' ? OLIVE : wood('#5a3a22');
      const blanket = o.type === 'medical-bed' ? '#a8c4c8' : o.type === 'cot' ? '#6a7448' : ['#7a2e2a', '#3a4e6a', '#5a6a3a'][seed % 3];
      const fh = o.type === 'cot' ? 5 : 7;
      p.box(0.05, 0.05, w - 0.1, d - 0.1, fh, 0, frame);
      p.box(0.1, 0.1, w - 0.2, d - 0.2, 3, fh, WHITE);
      // Blanket over the foot two thirds, pillow at the head (north or west end).
      if (alongX) {
        p.box(w * 0.36, 0.08, w * 0.6, d - 0.16, 3, fh + 1, { top: shade(blanket, 0.12), side: blanket, topFn: (u, vv) => ((u + vv * 2) % 9 === 0 ? rgb(shade(blanket, -0.2)) : null) });
        p.box(0.15, 0.2, 0.3, d - 0.4, 3, fh + 2, WHITE);
      } else {
        p.box(0.08, d * 0.36, w - 0.16, d * 0.6, 3, fh + 1, { top: shade(blanket, 0.12), side: blanket, topFn: (u, vv) => ((u + vv * 2) % 9 === 0 ? rgb(shade(blanket, -0.2)) : null) });
        p.box(0.2, 0.15, w - 0.4, 0.3, 3, fh + 2, WHITE);
      }
      if (o.type === 'medical-bed') {
        // IV stand and a vital-signs monitor.
        p.box(w - 0.15, 0.02, 0.08, 0.08, 24, 0, STEEL);
        p.box(w - 0.3, 0.0, 0.26, 0.12, 6, 18, { ...DARK, southFn: (u, vv, U, V) => (u > 0 && u < U - 1 && vv > 0 && vv < V - 1 ? rgb((u + vv) % 4 === 0 ? '#7dffb0' : '#173a26') : null) });
        emitFaceGlow(p, '#7dffb0');
      }
      return;
    }
    case 'bunk': {
      const frame = { top: '#7a8478', side: '#5a6458' };
      for (const z of [0, 14]) {
        p.box(0.08, 0.08, w - 0.16, d - 0.16, 4, z + 3, frame);
        p.box(0.12, 0.12, w - 0.24, d - 0.24, 3, z + 7, WHITE);
        const bl = ['#4a5a3a', '#5a4a3a', '#3a4a5a'][(seed + z) % 3];
        if (alongX) p.box(w * 0.4, 0.1, w * 0.55, d - 0.2, 2, z + 8, { top: shade(bl, 0.1), side: bl });
        else p.box(0.1, d * 0.4, w - 0.2, d * 0.55, 2, z + 8, { top: shade(bl, 0.1), side: bl });
      }
      for (const [bx, by] of [
        [0.04, 0.04],
        [w - 0.14, 0.04],
        [0.04, d - 0.14],
        [w - 0.14, d - 0.14],
      ])
        p.box(bx, by, 0.1, 0.1, 25, 0, frame);
      return;
    }
    case 'locker':
    case 'filing-cabinet':
    case 'vending':
    case 'elevator':
    case 'reel-computer':
    case 'bookshelf': {
      const tall = { locker: 26, 'filing-cabinet': 15, vending: 28, elevator: 34, 'reel-computer': 28, bookshelf: 30 }[o.type];
      const depth = o.type === 'elevator' ? 1 : 0.55;
      const style: Record<string, BoxStyle> = {
        locker: { ...{ top: '#8a9a88', side: '#6a7a68' }, ...face((u, vv, U, V) => (u % 8 === 0 ? rgb('#3e4a3e') : vv > 3 && vv < 7 && u % 8 > 2 && u % 8 < 6 && vv % 2 === 0 ? rgb('#3e4a3e') : u % 8 === 6 && vv === Math.floor(V / 2) ? rgb('#c8c8b0') : null)) },
        'filing-cabinet': { ...{ top: '#9aa098', side: '#788078' }, ...face((u, vv, U, V) => (vv % 5 === 0 ? rgb('#4a524a') : vv % 5 === 2 && Math.abs(u - U / 2) < 2 ? rgb('#d8d0b0') : null)) },
        vending: {
          top: '#7a2a24',
          side: '#9a3a30',
          ...face((u, vv, U, V) => (u > 2 && u < U * 0.62 && vv > 3 && vv < V - 8 ? rgb((vv % 5 === 0 ? '#3a1a14' : hash(u >> 1, vv >> 2, seed) > 0.5 ? '#ffd27a' : '#ff9a6a')) : u > U * 0.7 && u < U - 2 && vv > 5 && vv < 12 ? rgb('#1a1a1a') : null)),
        },
        elevator: {
          top: '#5a6260',
          side: '#7a8482',
          ...face((u, vv, U, V) => {
            const mid = Math.floor(U / 2);
            if (vv < 4) return vv === 2 && Math.abs(u - mid) < 3 ? rgb('#ff9a52') : rgb('#3e4644');
            if (u < 3 || u > U - 4) return rgb('#3e4644');
            if (u === mid) return OUTLINE;
            return rgb((u + vv) % 11 === 0 ? '#a8b2b0' : '#8e9896');
          }),
        },
        'reel-computer': {
          top: '#5a5e58',
          side: '#c8c4b0',
          ...face((u, vv, U, V) => {
            const cell = 14;
            const k = u % cell;
            const cx = cell / 2;
            const r = Math.hypot(k - cx, vv - 8);
            const r2 = Math.hypot(k - cx, vv - 17);
            if (r < 5 || r2 < 5) return rgb(r < 1.5 || r2 < 1.5 ? '#2a2a26' : (Math.floor(Math.atan2(vv - 8, k - cx) * 3) % 2 === 0 ? '#3a3a34' : '#8a8a80'));
            if (vv > 23 && vv < 26 && k % 3 === 1) return rgb(hash(u, seed) > 0.5 ? '#ffb35a' : '#ff6a52');
            return k === 0 ? rgb('#8a8670') : null;
          }),
        },
        bookshelf: {
          ...wood('#5a3620'),
          ...face((u, vv, U, V) => {
            const shelf = 7;
            const sv = vv % shelf;
            if (sv === 0 || u < 2 || u > U - 3) return rgb('#4a2c1a');
            if (sv === 1) return rgb('#2a180e');
            const book = Math.floor((u + Math.floor(vv / shelf) * 3) / 2);
            if (hash(book, Math.floor(vv / shelf), seed) > 0.86) return rgb('#2a180e');
            const c = BOOK[Math.floor(hash(book, Math.floor(vv / shelf) + 9, seed) * BOOK.length)];
            return rgb(sv === 2 ? shade(c, 0.2) : c);
          }),
        },
      };
      if (alongX) p.box(0.02, 1 - depth - 0.02 > 0 ? 0.02 : 0, w - 0.04, Math.min(d, depth + 0.4), tall, 0, style[o.type]);
      else p.box(0, 0.02, Math.min(w, depth + 0.4), d - 0.04, tall, 0, style[o.type]);
      if (o.type === 'vending') emitFaceGlow(p, '#ffd27a');
      if (o.type === 'reel-computer') emitFaceGlow(p, '#ffb35a');
      if (o.type === 'elevator') emitFaceGlow(p, '#ff9a52');
      return;
    }
    case 'table':
    case 'cafeteria-table':
    case 'interview-table':
    case 'picnic-table':
    case 'counter': {
      const top = o.type === 'cafeteria-table' ? { top: '#d8d0b4', side: '#8a8470' } : o.type === 'interview-table' ? { top: '#8a8e88', side: '#5a5e58' } : o.type === 'counter' ? { top: '#c8c4b4', side: '#6a7068' } : wood(o.type === 'picnic-table' ? '#8a6a44' : '#6a4a2e');
      if (o.type === 'counter') {
        p.box(0.02, 0.05, w - 0.04, d - 0.1, 12, 0, { ...top, ...face((u, vv) => (vv === 1 ? rgb('#e8e4d4') : u % 12 === 0 ? rgb('#4a504a') : null)) });
        for (let i = 0; i < Math.floor(w); i++) p.box(i + 0.3, 0.3, 0.25, 0.25, 4, 12, { top: '#d8d4c8', side: '#a8a498' });
        return;
      }
      const lh = o.type === 'picnic-table' ? 7 : 9;
      for (const [bx, by] of [
        [0.15, 0.15],
        [w - 0.3, 0.15],
        [0.15, d - 0.3],
        [w - 0.3, d - 0.3],
      ])
        p.box(bx, by, 0.12, 0.12, lh, 0, DARK);
      if (o.type === 'picnic-table') {
        if (alongX) {
          p.box(0.1, -0.15, w - 0.2, 0.25, 2, 4, top);
          p.box(0.1, d - 0.1, w - 0.2, 0.25, 2, 4, top);
        } else {
          p.box(-0.15, 0.1, 0.25, d - 0.2, 2, 4, top);
          p.box(w - 0.1, 0.1, 0.25, d - 0.2, 2, 4, top);
        }
      }
      p.box(0.05, 0.05, w - 0.1, d - 0.1, 2, lh, { ...top, topFn: o.type === 'picnic-table' ? (u) => (u % 5 === 0 ? rgb('#5a4228') : null) : undefined });
      if (o.type === 'cafeteria-table') for (let i = 0; i < Math.floor(w * d); i++) p.quad(0.3 + (i % Math.max(1, Math.floor(w))) * 1, 0.3 + Math.floor(i / Math.max(1, Math.floor(w))), 0.25, 0.25, '#e8e8e0', 1, lh + 2);
      if (o.type === 'interview-table') {
        const [x, y] = p.at(w / 2, d / 2, lh + 3);
        p.px(x, y, '#2a2a26');
        p.px(x + 1, y, '#2a2a26');
        p.px(x, y - 1, '#ff6a52', true);
      }
      return;
    }
    case 'medical-cart':
    case 'water-cooler':
    case 'radio':
    case 'crate': {
      if (o.type === 'crate') {
        p.box(0.08, 0.08, w - 0.16, d - 0.16, 12, 0, { ...wood('#8a6a3a'), southFn: (u, vv) => (vv % 4 === 0 || u % 9 === 0 ? rgb('#5a4224') : null), eastFn: (u, vv) => (vv % 4 === 0 || u % 9 === 0 ? rgb('#4a361c') : null) });
        return;
      }
      if (o.type === 'water-cooler') {
        p.box(0.25, 0.25, 0.5, 0.5, 12, 0, WHITE);
        p.box(0.3, 0.3, 0.4, 0.4, 8, 12, { top: '#9ad0f0', side: '#6aa8d8', outline: true });
        return;
      }
      if (o.type === 'radio') {
        p.box(0.15, 0.2, 0.7, 0.4, 8, 0, { top: '#5a4a32', side: '#7a6442', southFn: (u, vv, U) => (vv > 2 && vv < 6 && u > 2 && u < U / 2 ? rgb(u % 2 ? '#3a2e1e' : '#9a8460') : vv === 4 && u > U * 0.6 && u < U - 2 ? rgb('#ffc56a') : null) });
        emitFaceGlow(p, '#ffc56a');
        return;
      }
      p.box(0.15, 0.15, w - 0.3, d - 0.3, 10, 2, { ...WHITE, southFn: (u, vv) => (vv % 4 === 0 ? rgb('#8a8a80') : null) });
      return;
    }
    case 'memory-chair':
    case 'sim-pod': {
      if (o.type === 'sim-pod') {
        p.box(0.05, 0.05, w - 0.1, d - 0.1, 8, 0, { top: '#c8d0d4', side: '#8a969c' });
        p.box(0.15, 0.15, w - 0.3, d - 0.3, 5, 8, { top: '#6fe3ff', side: '#3a8aa8', topFn: (u, vv, U) => (Math.abs(u - U / 2) < 3 && vv > 2 && vv < 8 ? rgb('#d8b48a') : (u + vv) % 6 === 0 ? rgb('#c8f4ff') : null) });
        emitFaceGlow(p, '#6fe3ff');
        return;
      }
      // Reclined steel chair, padded, with a headset arm and a console of dials.
      p.box(0.3, 0.3, 0.4, 0.4, 6, 0, STEEL);
      p.box(0.15, 0.1, 0.7, 0.8, 3, 6, { top: '#5a3a2a', side: '#3e281c' });
      p.box(0.15, 0.05, 0.7, 0.2, 12, 6, { top: '#5a3a2a', side: '#4a3022' });
      p.box(0.35, 0.0, 0.3, 0.2, 4, 19, { top: '#b8c0c0', side: '#8a9494' });
      const [x, y] = p.at(0.5, 0.1, 22);
      p.px(x, y, '#ffc56a', true);
      p.px(x + 1, y, '#ffc56a', true);
      return;
    }
    case 'plant':
    case 'planter':
    case 'tree': {
      if (o.type === 'tree') {
        const [x, y] = p.at(w / 2, d / 2);
        for (let i = 0; i < 14; i++) {
          p.px(x - 1, y - i, '#4a3020');
          p.px(x, y - i, '#5e3e28');
          p.px(x + 1, y - i, '#3a2416');
        }
        const pal = ['#2a5a32', '#3e7a3c', '#5a9a44', '#8ac25a'];
        p.blob(x - 6, y - 26, 10, 9, pal, seed);
        p.blob(x + 6, y - 28, 9, 8, pal, seed + 1);
        p.blob(x, y - 38, 10, 9, pal, seed + 2);
        return;
      }
      if (o.type === 'planter') {
        p.box(0.05, 0.05, w - 0.1, d - 0.1, 7, 0, { top: '#5a4632', side: '#9a968a', topFn: () => rgb('#3a2e22') });
        const flowers = v === 1;
        for (let i = 0; i < Math.ceil(w * d * 2); i++) {
          const [x, y] = p.at(0.3 + hash(i, seed) * (w - 0.6), 0.3 + hash(i, seed + 1) * (d - 0.6), 10);
          p.blob(x, y, 4, 3, ['#2a5a32', '#3e7a3c', '#5a9a44', '#8ac25a'], seed + i);
          if (flowers) for (let k = 0; k < 3; k++) p.px(x - 2 + k * 2, y - 1 - (k % 2), ['#ff8aa0', '#ffd27a', '#c8a0ff'][k]);
        }
        return;
      }
      p.box(0.32, 0.32, 0.36, 0.36, 7, 0, { top: '#3a2e22', side: '#9a5a3a' });
      const [x, y] = p.at(0.5, 0.5, 13);
      p.blob(x, y, 7, 6, ['#2a5a32', '#3e7a3c', '#5a9a44', '#8ac25a'], seed);
      return;
    }
    case 'drain':
      p.quad(0.25, 0.25, 0.5, 0.5, '#2a2e2c');
      for (let i = 0; i < 4; i++) p.quad(0.3 + i * 0.1, 0.3, 0.04, 0.4, '#6a706c');
      return;
    case 'rug': {
      const c = ['#6a2a24', '#2e4a5a', '#5a4a2a'][v % 3];
      p.quad(0, 0, w, d, shade(c, -0.25));
      p.quad(0.15, 0.15, w - 0.3, d - 0.3, c);
      p.quad(0.35, 0.35, w - 0.7, d - 0.7, shade(c, 0.12));
      p.quad(0.6, 0.6, Math.max(0.1, w - 1.2), Math.max(0.1, d - 1.2), shade(c, -0.1));
      return;
    }
    case 'bench':
    case 'seat-row': {
      const c = o.type === 'seat-row' ? '#6a2430' : '#7a5a38';
      const n = Math.max(1, Math.round(alongX ? w : d));
      for (let i = 0; i < n; i++) {
        const bx = alongX ? i + 0.1 : 0.1;
        const by = alongX ? 0.1 : i + 0.1;
        const sw = alongX ? 0.8 : w - 0.2;
        const sd = alongX ? d - 0.2 : 0.8;
        p.box(bx + 0.1, by + 0.1, sw - 0.2, sd - 0.2, 5, 0, DARK);
        p.box(bx, by, sw, sd, 2, 5, { top: shade(c, 0.12), side: c });
        if (alongX) p.box(bx, by, sw, 0.14, 9, 5, { top: shade(c, 0.2), side: shade(c, -0.08) });
        else p.box(bx, by, 0.14, sd, 9, 5, { top: shade(c, 0.2), side: shade(c, -0.08) });
      }
      return;
    }
    case 'sofa': {
      const c = ['#5a3a2a', '#3a4a5a', '#4a5a3a'][v % 3];
      p.box(0.05, 0.1, w - 0.1, d - 0.2, 6, 0, { top: shade(c, 0.1), side: shade(c, -0.1) });
      if (alongX) p.box(0.05, 0.1, w - 0.1, 0.25, 14, 0, { top: shade(c, 0.2), side: c });
      else p.box(0.1, 0.05, 0.25, d - 0.1, 14, 0, { top: shade(c, 0.2), side: c });
      for (let i = 0; i < Math.round(alongX ? w : d); i++) {
        if (alongX) p.box(i + 0.15, 0.35, 0.7, d - 0.5, 2, 6, { top: shade(c, 0.18), side: c });
        else p.box(0.35, i + 0.15, w - 0.5, 0.7, 2, 6, { top: shade(c, 0.18), side: c });
      }
      return;
    }
    case 'lamp-post': {
      const [x, y] = p.at(w / 2, d / 2);
      for (let i = 0; i < 30; i++) {
        p.px(x, y - i, '#2a2e2c');
        p.px(x + 1, y - i, '#4a504c');
      }
      p.box(w / 2 - 0.18, d / 2 - 0.18, 0.36, 0.36, 4, 30, { top: '#2a2e2c', side: '#ffe0a0', east: '#ffcf8a' });
      p.glowRect(x - 5, y - 35, 12, 6);
      return;
    }
    case 'fountain': {
      p.box(0, 0, w, d, 6, 0, { top: '#a8a49a', side: '#8a867c', topFn: (u, vv, U, V) => (Math.hypot(u - U / 2, (vv - V / 2) * 2) < U / 2 - 4 ? rgb((u + vv) % 5 === 0 ? '#c8f4ff' : '#4a9ab8') : null) });
      p.box(w / 2 - 0.2, d / 2 - 0.2, 0.4, 0.4, 14, 0, { top: '#c8c4b8', side: '#9a968a' });
      const [x, y] = p.at(w / 2, d / 2, 16);
      for (let i = 0; i < 4; i++) p.px(x + (i % 2), y - i, '#d8f4ff');
      return;
    }
    case 'podium':
      p.box(0.15, 0.2, 0.7, 0.6, 16, 0, { ...wood('#4a2c1a'), southFn: (u, vv, U) => (vv > 4 && vv < 9 && Math.abs(u - U / 2) < 3 ? rgb('#b88a3e') : null) });
      p.box(0.4, 0.25, 0.06, 0.06, 6, 16, DARK);
      return;
    case 'stage':
      p.box(0, 0, w, d, 6, 0, { ...wood('#5a3420'), topFn: (u) => (u % 8 === 0 ? rgb('#3e2416') : null) });
      return;
    case 'screen':
      if (alongX) p.box(0, 0.05, w, 0.12, 30, 8, { top: '#3a3e3a', side: '#e8ecf0', southFn: (u, vv, U, V) => (vv < 2 || vv > V - 3 || u < 2 || u > U - 3 ? rgb('#2a2e2a') : rgb('#d8e4ec')) });
      else p.box(0.05, 0, 0.12, d, 30, 8, { top: '#3a3e3a', side: '#e8ecf0', eastFn: (u, vv, U, V) => (vv < 2 || vv > V - 3 || u < 2 || u > U - 3 ? rgb('#2a2e2a') : rgb('#d8e4ec')) });
      emitFaceGlow(p, '#d8e4ec');
      return;
    case 'command-dais': {
      p.box(0, 0, w, d, 6, 0, { top: '#2a3a38', side: '#4a3a28', topFn: (u, vv) => ((u + vv * 2) % 13 === 0 ? rgb('#c89a48') : null) });
      p.box(0.4, 0.4, w - 0.8, d - 0.8, 10, 6, { top: '#3e2a1c', side: '#5a3a22' });
      const n = Math.max(2, Math.round(w));
      p.box(0.6, 0.45, w - 1.2, 0.2, 10, 16, { ...DARK, southFn: screensFn(p, '#7dffb0', n, seed, 1, 0.1, 0.9) });
      emitFaceGlow(p, '#7dffb0');
      return;
    }
    case 'training-rig': {
      if (v === 2) {
        p.quad(0, 0, w, d, '#2a4a6a');
        p.quad(0.1, 0.1, w - 0.2, d - 0.2, '#3a5a7a');
        return;
      }
      if (v === 1) {
        const [x, y] = p.at(0.5, 0.5);
        for (let i = 0; i < 12; i++) p.px(x, y - i, '#4a4e4a');
        for (let yy = -6; yy <= 6; yy++)
          for (let xx = -5; xx <= 5; xx++) {
            const r = Math.hypot(xx, yy * 0.85);
            if (r > 5.2) continue;
            p.px(x + xx, y - 20 + yy, r < 1.5 ? '#c8392b' : r < 3 ? '#e8e4d8' : r < 4.2 ? '#c8392b' : '#e8e4d8');
          }
        return;
      }
      p.box(0.1, 0.1, w - 0.2, d - 0.2, 10, 0, { top: '#e8b030', side: '#3a3e3a', southFn: (u, vv) => (((u + vv) >> 2) % 2 ? rgb('#e8b030') : null), eastFn: (u, vv) => (((u + vv) >> 2) % 2 ? rgb('#c8902a') : null) });
      return;
    }
    case 'fireplace':
      p.box(0, 0, w, Math.min(d, 0.7), 26, 0, {
        top: '#7a746a',
        side: '#8a8478',
        ...face((u, vv, U, V) => {
          if (vv % 5 === 0 || (u + (Math.floor(vv / 5) % 2) * 4) % 8 === 0) return rgb('#5a564e');
          if (vv > V - 11 && vv < V - 2 && u > U * 0.25 && u < U * 0.75) return rgb(hash(u, vv, seed) > 0.5 ? '#ff9a3a' : vv > V - 5 ? '#ffd27a' : '#c84a1e');
          return null;
        }),
      });
      emitFaceGlow(p, '#ff9a3a');
      emitFaceGlow(p, '#ffd27a');
      return;
    case 'globe': {
      p.box(0.35, 0.35, 0.3, 0.3, 8, 0, wood('#4a2c1a'));
      const [x, y] = p.at(0.5, 0.5, 14);
      for (let yy = -5; yy <= 5; yy++)
        for (let xx = -5; xx <= 5; xx++) {
          const r = Math.hypot(xx, yy);
          if (r > 5.2) continue;
          const land = hash((xx + 9) >> 1, (yy + 9) >> 1, seed) > 0.55;
          p.px(x + xx, y + yy, r > 4.4 ? '#b88a3e' : land ? (xx + yy < 0 ? '#c8b07a' : '#9a8458') : xx + yy < 0 ? '#5a8ab0' : '#3a6a8a');
        }
      return;
    }
    case 'metal-detector': {
      const post = { top: '#c8c8c0', side: '#9a9a90' };
      if (alongX) {
        p.box(0, 0.3, 0.2, 0.4, 26, 0, post);
        p.box(w - 0.2, 0.3, 0.2, 0.4, 26, 0, post);
        p.box(0, 0.3, w, 0.4, 4, 26, post);
      } else {
        p.box(0.3, 0, 0.4, 0.2, 26, 0, post);
        p.box(0.3, d - 0.2, 0.4, 0.2, 26, 0, post);
        p.box(0.3, 0, 0.4, d, 4, 26, post);
      }
      const [x, y] = p.at(0.1, 0.5, 28);
      p.px(x, y, '#7dffb0', true);
      return;
    }
    case 'monitor-wall': {
      // A broadcast wall of flat panels on a black frame, three rows with a big centre screen.
      const H = 42;
      const kinds: ScreenKind[] = ['feed', 'map', 'graph', 'chat', 'feed', 'game', 'feed', 'graph', 'map', 'feed'];
      const cols = Math.max(3, Math.round(w * 0.75));
      const fn: FaceFn = (u, vv, U, V) => {
        if (vv < 2 || vv >= V - 1) return rgb('#08090c');
        const cw = U / cols;
        const rows = 3;
        const rh = (V - 3) / rows;
        const c = Math.floor(u / cw);
        const r = Math.min(rows - 1, Math.floor((vv - 2) / rh));
        const mid = Math.floor(cols / 2);
        // Centre: a 2x2 block showing the seal (top) feed.
        const big = c >= mid - 1 && c <= mid && r <= 1 && cols >= 5;
        if (big) {
          const bx0 = (mid - 1) * cw;
          const bu = u - bx0;
          const bv = vv - 2;
          const BU = cw * 2;
          const BV = rh * 2;
          if (bu < 1 || bv < 1 || bu >= BU - 1 || bv >= BV - 1) return rgb('#08090c');
          return screenPixel('seal', Math.floor(bu - 1), Math.floor(bv - 1), Math.floor(BU - 2), Math.floor(BV - 2), seed);
        }
        const cu = u - c * cw;
        const cv = vv - 2 - r * rh;
        if (cu < 1 || cv < 1 || cu >= cw - 1 || cv >= rh - 1) return rgb('#08090c');
        const kind = kinds[(c * 3 + r + seed) % kinds.length];
        return screenPixel(kind, Math.floor(cu - 1), Math.floor(cv - 1), Math.floor(cw - 2), Math.floor(rh - 2), seed + c * 7 + r);
      };
      p.box(0, 0.05, w, 0.3, H, 2, { top: '#1a1c22', side: '#0e0f14', southFn: fn });
      // LED underglow bar.
      p.box(0.2, 0.3, w - 0.4, 0.06, 1, 1, { top: '#b05aff', side: '#b05aff', outline: false });
      emitBright(p, 90);
      return;
    }
    case 'server-rack': {
      const fn: FaceFn = (u, vv, U, V) => {
        if (u < 1 || u >= U - 1 || vv < 1 || vv >= V - 1) return rgb('#2a2e36');
        if (Math.floor(u / (U / 2)) !== Math.floor((u + 1) / (U / 2)) && u < U - 2) return rgb('#08090c');
        const slot = vv % 4;
        if (slot === 0) return rgb('#08090c');
        if (slot === 2 && u % 3 === 1 && hash(u, vv, seed) > 0.45) return rgb(['#7dffb0', '#6fe3ff', '#ffb35a', '#7dffb0'][Math.floor(hash(u, vv + 1, seed) * 4)]);
        return rgb((u + vv) % 2 ? '#16181e' : '#1e2128');
      };
      p.box(0.05, 0.1, w - 0.1, d - 0.25, 32, 0, { top: '#2a2e36', side: '#1a1d24', southFn: fn, eastFn: (u, vv) => (vv % 6 === 0 ? rgb('#262a32') : null) });
      emitBright(p, 120);
      return;
    }
    case 'stream-desk': {
      // A wide black battle-station desk with an RGB edge, a curved ultrawide flanked by monitors,
      // vertical screens at the ends, a ring light around the webcam, a boom mic and peripherals.
      const legs = { top: '#22252c', side: '#15171c' };
      p.box(0.15, 0.25, 1.1, d - 0.5, 10, 0, legs);
      p.box(w - 1.25, 0.25, 1.1, d - 0.5, 10, 0, legs);
      const rgbStrip: FaceFn = (u, vv, U) => (vv === 1 ? rgb(['#ff4ad5', '#b05aff', '#5a8aff', '#4ae0ff'][Math.floor((u / U) * 4) % 4]) : null);
      p.box(0.05, 0.1, w - 0.1, d - 0.2, 3, 10, { top: '#1e2026', side: '#121318', southFn: rgbStrip, eastFn: (u, vv) => (vv === 1 ? rgb('#4ae0ff') : null), topFn: (u, vv) => ((u * 7 + vv * 3) % 41 === 0 ? rgb('#2a2d35') : null) });
      // Desk mat.
      p.quad(2.4, 0.95, w - 4.8, 0.75, '#2a2440', 1, 13);
      // Monitors (screens face south, towards the chair and the room camera).
      const stand = (bx: number, z: number, hgt: number) => p.box(bx - 0.06, 0.38, 0.12, 0.12, hgt, z, { top: '#2a2d35', side: '#1a1c22' });
      const cx = w / 2;
      stand(cx, 13, 6);
      p.box(cx - 1.6, 0.3, 3.2, 0.12, 15, 18, { top: '#1a1c22', side: '#0c0d12', southFn: flatScreen('game', seed) });
      stand(cx - 2.6, 13, 6);
      p.box(cx - 3.45, 0.42, 1.7, 0.12, 12, 19, { top: '#1a1c22', side: '#0c0d12', southFn: flatScreen('chat', seed + 1) });
      stand(cx + 2.6, 13, 6);
      p.box(cx + 1.75, 0.42, 1.7, 0.12, 12, 19, { top: '#1a1c22', side: '#0c0d12', southFn: flatScreen('cam', seed + 2) });
      // Vertical monitors at the ends.
      stand(0.95, 13, 4);
      p.box(0.55, 0.5, 0.8, 0.12, 22, 17, { top: '#1a1c22', side: '#0c0d12', southFn: flatScreen('graph', seed + 3) });
      stand(w - 0.95, 13, 4);
      p.box(w - 1.35, 0.5, 0.8, 0.12, 22, 17, { top: '#1a1c22', side: '#0c0d12', southFn: flatScreen('feed', seed + 4) });
      // Ring light around the webcam, above the ultrawide.
      const [rx, ry] = p.at(cx, 0.34, 40);
      for (let a = 0; a < 64; a++) {
        const t = (a / 64) * Math.PI * 2;
        for (const rr of [6, 7]) p.px(Math.round(rx + Math.cos(t) * rr), Math.round(ry + Math.sin(t) * rr * 0.92), '#fff4e4', true);
      }
      line(p, rx, ry + 7, rx, ry + 10, '#2a2d35');
      // Webcam in the middle of the ring, with its red tally light.
      for (let yy = -1; yy <= 1; yy++) for (let xx = -2; xx <= 2; xx++) p.px(rx + xx, ry + yy, '#0c0d12');
      p.px(rx, ry, '#3a5aa8');
      p.px(rx + 2, ry - 1, '#ff2a3a', true);
      // Boom mic: clamp at the back right, arm reaching in, mic capsule hanging at the front.
      const [ax, ay] = p.at(cx + 2.2, 0.25, 13);
      const [ex2, ey2] = p.at(cx + 1.6, 0.9, 30);
      const [mx, my] = p.at(cx + 0.7, 1.3, 22);
      line(p, ax, ay, ex2, ey2, '#2a2d35');
      line(p, ex2, ey2, mx, my - 3, '#2a2d35');
      for (let yy = -3; yy <= 3; yy++) for (let xx = -1; xx <= 1; xx++) p.px(mx + xx, my + yy, yy === -3 || yy === 3 ? '#1a1c22' : xx === 0 ? '#5a5e68' : '#3a3e48');
      // Keyboard with RGB keys, mouse, headphones on a stand, speakers and a mug.
      p.box(cx - 1.0, 1.15, 1.6, 0.4, 1, 13, { top: '#15161c', side: '#0c0d12', topFn: (u, vv) => ((u + vv) % 2 === 0 ? rgb(['#ff4ad5', '#b05aff', '#5a8aff', '#4ae0ff'][Math.floor(u / 6) % 4]) : null) });
      p.box(cx + 1.0, 1.25, 0.18, 0.26, 1, 13, { top: '#2a2d35', side: '#15161c' });
      p.box(1.7, 0.6, 0.35, 0.35, 8, 13, { top: '#2a2d35', side: '#1a1c22' });
      p.box(w - 2.05, 0.6, 0.35, 0.35, 8, 13, { top: '#2a2d35', side: '#1a1c22' });
      const [hx, hy] = p.at(2.2, 1.35, 13);
      line(p, hx, hy, hx, hy - 8, '#3a3e48');
      for (let a = 0; a <= 12; a++) {
        const t = Math.PI + (a / 12) * Math.PI;
        p.px(Math.round(hx + Math.cos(t) * 3), Math.round(hy - 8 + Math.sin(t) * 3), '#1a1c22');
      }
      p.px(hx - 3, hy - 7, '#ff4ad5', true);
      p.px(hx + 3, hy - 7, '#ff4ad5', true);
      p.box(w - 2.4, 1.3, 0.22, 0.22, 4, 13, { top: '#3a2a1c', side: '#e8e4dc' });
      emitBright(p, 125);
      return;
    }
    case 'gaming-chair': {
      // Racing-style chair facing north: base, seat, a tall backrest on the south side, red trim.
      const red = '#a8242e';
      const [x, y] = p.at(0.5, 0.55);
      for (const [dx, dy] of [[-4, 0], [4, 0], [0, 2], [-2, -2], [2, -2]]) p.px(x + dx, y + dy, '#1a1c22');
      p.box(0.44, 0.44, 0.12, 0.12, 5, 0, { top: '#3a3e48', side: '#2a2d35' });
      p.box(0.18, 0.15, 0.64, 0.6, 3, 5, { top: '#24262e', side: '#16181e', topFn: (u, vv, U) => (Math.abs(u - U / 2) < 2 ? rgb(red) : null) });
      p.box(0.12, 0.18, 0.1, 0.5, 5, 8, { top: '#2a2d35', side: '#1a1c22' });
      p.box(0.78, 0.18, 0.1, 0.5, 5, 8, { top: '#2a2d35', side: '#1a1c22' });
      p.box(0.18, 0.72, 0.64, 0.14, 18, 6, {
        top: '#24262e',
        side: '#16181e',
        southFn: (u, vv, U) => (u < 2 || u >= U - 2 ? rgb(red) : vv < 3 && Math.abs(u - U / 2) < 4 ? rgb('#2e3038') : vv === 5 && Math.abs(u - U / 2) < 3 ? rgb('#c8a24a') : null),
      });
      return;
    }
    case 'sectional': {
      // L-shaped sofa: a long run along the south edge and a return along the west, seats facing north.
      const c = '#3a3f4c';
      const seat = { top: shade(c, 0.14), side: shade(c, -0.1) };
      const back = { top: shade(c, 0.22), side: c };
      p.box(0.05, d - 0.95, w - 0.1, 0.9, 6, 0, seat);
      p.box(0.05, 0.05, 0.95, d - 1, 6, 0, seat);
      p.box(0.05, 0.05, 0.28, d - 0.1, 14, 0, back);
      p.box(0.33, d - 0.33, w - 0.38, 0.28, 14, 0, back);
      p.box(w - 0.3, d - 0.95, 0.25, 0.9, 9, 0, back);
      for (let i = 0; i < Math.floor(w) - 1; i++) p.box(i + 0.4, d - 0.85, 0.85, 0.55, 2, 6, { top: shade(c, 0.24), side: c });
      for (let i = 0; i < Math.floor(d) - 1; i++) p.box(0.35, i + 0.15, 0.55, 0.8, 2, 6, { top: shade(c, 0.24), side: c });
      // Throw pillows and a folded blanket.
      p.box(0.4, d - 0.55, 0.3, 0.22, 6, 8, { top: '#c84a3a', side: '#a8382a' });
      p.box(w - 0.85, d - 0.55, 0.3, 0.22, 6, 8, { top: '#2aa8a8', side: '#1e8080' });
      p.box(0.45, 0.4, 0.3, 0.6, 2, 8, { top: '#d8c8a0', side: '#b8a880' });
      return;
    }
    case 'coffee-table': {
      p.box(0.25, 0.2, 0.15, 0.15, 6, 0, DARK);
      p.box(w - 0.4, 0.2, 0.15, 0.15, 6, 0, DARK);
      p.box(0.25, d - 0.4, 0.15, 0.15, 6, 0, DARK);
      p.box(w - 0.4, d - 0.4, 0.15, 0.15, 6, 0, DARK);
      p.box(0.15, 0.1, w - 0.3, d - 0.2, 2, 6, { top: '#5a3a24', side: '#3e2818', topFn: (u, vv) => ((u * 3 + vv) % 17 === 0 ? rgb('#6a4630') : null) });
      // A closed laptop, a game controller, magazines and a mug.
      p.box(0.5, 0.4, 0.7, 0.5, 1, 8, { top: '#8a8e98', side: '#5a5e68' });
      p.quad(1.5, 0.35, 0.55, 0.4, '#e8e2cc', 1, 8);
      p.quad(1.55, 0.45, 0.5, 0.35, '#c84a3a', 1, 9);
      p.box(w - 1.0, d - 0.9, 0.4, 0.2, 2, 8, { top: '#1a1c22', side: '#0c0d12' });
      const [x, y] = p.at(w - 0.8, d - 0.8, 10);
      p.px(x, y, '#4ae0ff', true);
      p.box(1.3, d - 0.8, 0.2, 0.2, 4, 8, { top: '#3a2a1c', side: '#e8e4dc' });
      return;
    }
    case 'mini-bar': {
      // Walnut bar with bottles on top and a glass-door fridge glowing at the east end.
      const fw = 0.9;
      p.box(0.05, 0.1, w - fw - 0.1, d - 0.25, 14, 0, { top: '#2a2420', side: '#5a3a24', southFn: (u, vv, U, V) => (vv === 1 ? rgb('#c8a24a') : vv === V - 2 ? rgb('#3a261a') : u % 10 === 0 ? rgb('#4a2e1c') : null) });
      for (let i = 0; i < 6; i++) {
        const bx = 0.3 + i * ((w - fw - 0.6) / 6);
        const col = ['#5a8a3a', '#8a5a2a', '#c8c8b0', '#6a2a2a', '#3a6a8a', '#c8a24a'][i];
        p.box(bx, 0.3, 0.12, 0.12, 6 + (i % 3) * 2, 14, { top: shade(col, 0.2), side: col });
      }
      p.box(w - fw - 0.05, 0.1, fw, d - 0.25, 18, 0, {
        top: '#3a3e48',
        side: '#2a2d35',
        southFn: (u, vv, U, V) => (u < 2 || u >= U - 2 || vv < 2 || vv >= V - 2 ? rgb('#1a1c22') : vv % 5 === 0 ? rgb('#7ac8e0') : rgb(hash(u >> 1, vv, seed) > 0.6 ? ['#c84a3a', '#e8e4d4', '#5a8a3a'][Math.floor(hash(u, vv) * 3)] : '#a8e8f8')),
      });
      emitBright(p, 150);
      return;
    }
    case 'floor-lamp': {
      // Arc floor lamp: weighted base, a curved stem and a warm shade.
      const [x, y] = p.at(0.5, 0.5);
      p.box(0.32, 0.32, 0.36, 0.36, 2, 0, { top: '#c8c4b8', side: '#8a867c' });
      for (let i = 0; i < 28; i++) p.px(x + Math.round(Math.sin((i / 28) * 1.4) * 5), y - 2 - i, '#2a2d35');
      const lx = x + 5;
      const ly = y - 30;
      for (let yy = 0; yy < 5; yy++) for (let xx = -3 - yy / 2; xx <= 3 + yy / 2; xx++) p.px(Math.round(lx + xx), ly + yy, yy === 4 ? '#ffe2a8' : '#e8c890');
      p.glowRect(lx - 6, ly, 13, 5);
      return;
    }
    default:
      p.box(0.1, 0.1, w - 0.2, d - 0.2, 10, 0, METAL);
  }
}

/** A door leaf (or pair) set into a wall: along 'x' for doors in walls running east-west. */
export function paintIsoDoor(kind: 'standard' | 'security' | 'blast', along: 'x' | 'y', len: number, h: number): IsoObjectArt {
  const w = along === 'x' ? len : 0.2;
  const d = along === 'x' ? 0.2 : len;
  const { W, H: CH, ox, oy } = boxCanvasSize(w, d, h, 3);
  const p = new Painter(W, CH, ox, oy);
  const col = kind === 'blast' ? '#4a4e50' : kind === 'security' ? '#5a6870' : '#7a8a78';
  const fn: FaceFn = (u, v, U, V) => {
    if (u === Math.floor(U / 2)) return OUTLINE;
    if (kind !== 'standard' && v > V - 6 && ((u + v) >> 2) % 2 === 0) return rgb('#e8b030');
    if (kind === 'standard' && v > 4 && v < V * 0.45 && Math.abs(u - U / 4) < 2) return rgb('#9ac8d8');
    if (kind === 'standard' && v > 4 && v < V * 0.45 && Math.abs(u - (3 * U) / 4) < 2) return rgb('#9ac8d8');
    return v === 0 ? rgb(shade(col, 0.25)) : null;
  };
  p.box(along === 'x' ? 0 : 0.4, along === 'x' ? 0.4 : 0, w, d, h, 0, { top: shade(col, 0.1), side: col, southFn: along === 'x' ? fn : undefined, eastFn: along === 'y' ? fn : undefined });
  return { base: bufferToCanvas(p.buf), emissive: null, ox, oy };
}
