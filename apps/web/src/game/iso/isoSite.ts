/**
 * The campus in isometric pixel art: the ground (terrain, roads, paving, water, markings) is
 * resampled from the top-down site art into 2:1 diamonds; everything that stands up is drawn
 * natively at the isometric angle and depth-sorted: tall layered Minnesota pines and broadleaf
 * trees, bushes and rocks, the perimeter fence with barbed wire and its gate, guard towers with
 * searchlights, the gatehouse, the research annex, the power plant, the glasshouse, the radio mast,
 * the entrance canopy, parked cars, lamp posts and floodlights.
 *
 * The result is cut into chunks (GPU textures have size limits): a back layer under the building,
 * a front layer for whatever stands in front of the building, and a night layer of lamps and lit
 * windows that fades in after dusk.
 */
import { SITE, type Facility, type FacilityFloor, type SitePlan } from '@institute/shared';
import { hash, shade } from '../art/palette';
import { PixelBuffer, rgb } from '../art/pixelBuffer';
import { BROADLEAF, bushes, makeBroadleaf, paintSiteLayers, PINE_PALETTES, rocks, siteFeatures } from '../art/siteArt';
import { T } from '../art/facilityArt';
import { HH, HW, isoBounds, WALL_H } from './iso';
import { bufferToCanvas, isoBox, OUTLINE, type FaceFn } from './isoPaint';

export interface Chunk {
  x: number;
  y: number;
  canvas: HTMLCanvasElement;
}
export interface SiteIsoLayers {
  back: Chunk[];
  front: Chunk[];
  night: Chunk[];
  bounds: { x: number; y: number; w: number; h: number };
}

interface Drawable {
  /** Ground anchor in tiles (south-most point, used for depth). */
  depth: number;
  /** World pixel position of the image's top-left. */
  x: number;
  y: number;
  img: HTMLCanvasElement;
  night?: HTMLCanvasElement;
  /** Soft ground shadow: centre and radii in world pixels. */
  shadow?: { x: number; y: number; rx: number; ry: number; a: number };
  front?: boolean;
}

const CHUNK = 2048;

function cnv(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  const x = c.getContext('2d')!;
  x.imageSmoothingEnabled = false;
  return c;
}

// ---------------------------------------------------------------- trees

/**
 * A tall northern pine: a straight trunk and seven to eleven drooping tiers, each lit on its
 * upper left with a bright rim and shaded to the lower right, outlined in deep teal-navy.
 */
export function makeIsoPine(height: number, pal: string[], seed: number): HTMLCanvasElement {
  const w = Math.round(height * 0.5);
  const W = w + 4;
  const H = height + 4;
  const buf = new PixelBuffer(W, H);
  const cx = W / 2;
  const c = pal.map((p) => rgb(p));
  const trunkH = Math.round(height * 0.14);
  for (let y = H - trunkH - 2; y < H - 1; y++) {
    buf.set(Math.floor(cx) - 1, y, rgb('#3a2418'));
    buf.set(Math.floor(cx), y, rgb('#5a3a24'));
    buf.set(Math.floor(cx) + 1, y, rgb('#2a1a10'));
  }
  const tiers = 7 + (seed % 4);
  const crownTop = 2;
  const crownBot = H - trunkH - 1;
  for (let i = 0; i < tiers; i++) {
    const t0 = i / tiers;
    const yTop = Math.round(crownTop + (crownBot - crownTop) * t0 * 0.92);
    const yBot = Math.round(crownTop + (crownBot - crownTop) * Math.min(1, (i + 1.6) / tiers));
    const halfW = (w / 2) * (0.22 + 0.78 * ((i + 1) / tiers)) * (0.92 + hash(i, seed) * 0.16);
    for (let y = yTop; y <= yBot; y++) {
      const k = (y - yTop) / Math.max(1, yBot - yTop);
      // Drooping scallop: width grows down the tier, the bottom edge is ragged.
      const hw = halfW * Math.pow(k, 0.7);
      for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) {
        const dx = (x - cx) / Math.max(1, hw);
        if (y === yBot && hash(x, y, seed) > 0.55) continue;
        const light = -dx * 0.9 - k * 0.6 + (hash(x >> 1, y, seed + i) - 0.5) * 0.7;
        const idx = light > 0.6 ? 4 : light > 0.15 ? 3 : light > -0.4 ? 2 : 1;
        buf.set(x, y, c[Math.min(c.length - 1, idx)]);
        if (k < 0.18 && dx < 0.1 && light > 0.2) buf.set(x, y, c[Math.min(c.length - 1, 5)]);
      }
    }
  }
  outline(buf, rgb(pal[0]));
  return bufferToCanvas(buf);
}

function outline(buf: PixelBuffer, col: [number, number, number]): void {
  const d = buf.data;
  const W = buf.w;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < buf.h && d[(y * W + x) * 4 + 3] > 0;
  const add: [number, number][] = [];
  for (let y = 0; y < buf.h; y++)
    for (let x = 0; x < W; x++) if (!solid(x, y) && (solid(x + 1, y) || solid(x - 1, y) || solid(x, y + 1) || solid(x, y - 1))) add.push([x, y]);
  for (const [x, y] of add) buf.set(x, y, col);
}

// ---------------------------------------------------------------- built things

const CONC = { top: '#8e8c82', side: '#b4b2a4' };

function boxSprite(w: number, d: number, h: number, draw: (buf: PixelBuffer, ox: number, oy: number, night: PixelBuffer) => void, extra = 40) {
  const W = Math.ceil((w + d) * HW) + 12;
  const H = Math.ceil((w + d) * HH) + h + extra + 8;
  const ox = Math.ceil(d * HW) + 6;
  const oy = h + extra + 4;
  const buf = new PixelBuffer(W, H);
  const night = new PixelBuffer(W, H);
  draw(buf, ox, oy, night);
  const nd = night.data;
  let lit = false;
  for (let i = 3; i < nd.length; i += 4) if (nd[i]) {
    lit = true;
    break;
  }
  return { img: bufferToCanvas(buf), night: lit ? bufferToCanvas(night) : undefined, ox, oy };
}

/** Windows on a face: dark glass in bays; lit (night) at random. */
function windowsFn(bays: number, lit: (u: number, v: number) => void, seed: number, glass = '#1c2a34'): FaceFn {
  const g = rgb(glass);
  const hi = rgb('#3e5a6a');
  const frame = rgb('#2a3036');
  return (u, v, U, V) => {
    const bay = U / Math.max(1, bays);
    const k = u % bay;
    if (v > 4 && v < V - 5 && k > 2 && k < bay - 2) {
      if (k < 3.5 || v === 5) return frame;
      if (hash(Math.floor(u / bay), seed, 4) > 0.3) lit(u, v);
      return (u + v) % 9 < 2 ? hi : g;
    }
    return v % 5 === 0 ? rgb('#9a988c') : null;
  };
}

function faceSet(night: PixelBuffer, ox: number, oy: number, w: number, d: number, h: number, face: 's' | 'e', col = '#ffd890') {
  const sx = Math.round(d * HW);
  const ex = Math.round(w * HW);
  return (u: number, v: number) => {
    const X = face === 's' ? ox - sx + u : ox + ex - sx + u;
    const Y = face === 's' ? oy + (sx >> 1) + (u >> 1) - h + v : oy + ((ex + sx) >> 1) - (u >> 1) - h + v;
    night.set(X, Y, rgb(col));
  };
}

function outbuilding(kind: string, w: number, d: number) {
  switch (kind) {
    case 'annex':
      return boxSprite(w, d, 30, (b, ox, oy, n) => {
        isoBox(b, ox, oy, w, d, 30, { ...CONC, southFn: windowsFn(Math.round(w), faceSet(n, ox, oy, w, d, 30, 's'), 1), eastFn: windowsFn(Math.round(d), faceSet(n, ox, oy, w, d, 30, 'e'), 2) });
        isoBox(b, ox + (2 - 2) * HW, oy + 4 * HH - 30, 3, 3, 9, { top: '#9aa09c', side: '#7e8682' });
        isoBox(b, ox + (w - 3 - 4) * HW, oy + (w - 3 + 4) * HH - 30, 2, 2, 7, { top: '#8a8e8a', side: '#6a6e6a' });
      });
    case 'utility':
      return boxSprite(w, d, 26, (b, ox, oy, n) => {
        isoBox(b, ox, oy, w, d, 22, { top: '#6a6e6a', side: '#8a8a7e', southFn: (u, v) => (v % 6 === 0 ? rgb('#6a6a60') : u % 14 < 2 ? rgb('#5a5a52') : null), eastFn: (u, v) => (v > 8 && v < 18 && u % 10 > 3 && u % 10 < 8 ? rgb('#3a3e3a') : null) });
        // Two stacks and a transformer.
        for (const [sx, sy] of [
          [1.5, 1.5],
          [3.2, 1.5],
        ])
          isoBox(b, ox + (sx - sy) * HW, oy + (sx + sy) * HH - 22, 0.6, 0.6, 34, { top: '#2a2a26', side: '#9a9a90', southFn: (u, v) => (v < 4 ? rgb('#c8392b') : v < 7 ? rgb('#e8e4d8') : null) });
        isoBox(b, ox + (w - 3 - 1) * HW, oy + (w - 3 + 1) * HH - 22, 2, 2, 10, { top: '#5a6a5a', side: '#4a5a4a' });
        n.set(ox + Math.round((1.8 - 1.8) * HW), oy - 22 - 34 + Math.round(3.6 * HH) - 2, rgb('#ff4a3a'));
      });
    case 'greenhouse':
      return boxSprite(w, d, 20, (b, ox, oy, n) => {
        const glass: FaceFn = (u, v, U, V) => (u % 8 === 0 || v % 7 === 0 ? rgb('#e8ece8') : hash(u >> 2, v >> 2, 3) > 0.6 ? rgb('#5a9a54') : rgb('#9ac8c0'));
        isoBox(b, ox, oy, w, d, 18, { top: '#b8dcd8', side: '#9ac8c0', southFn: glass, eastFn: glass, topFn: (u, v) => (u % 10 === 0 ? rgb('#e8ece8') : (u + v) % 13 < 2 ? rgb('#e8f8f8') : null) });
        void n;
      });
    case 'mast':
      return boxSprite(w, d, 96, (b, ox, oy, n) => {
        isoBox(b, ox, oy, w, d, 4, CONC);
        const cx = ox + Math.round((w / 2 - d / 2) * HW);
        const cy = oy + Math.round((w / 2 + d / 2) * HH) - 4;
        for (let i = 0; i < 92; i++) {
          const spread = Math.round((92 - i) / 16);
          b.set(cx - spread, cy - i, OUTLINE);
          b.set(cx + spread, cy - i, rgb('#8a8e8a'));
          if (i % 6 === 0) for (let x = -spread; x <= spread; x++) b.set(cx + x, cy - i, rgb('#6a6e6a'));
        }
        for (let y = -4; y <= 4; y++) for (let x = -2; x <= 3; x++) if (x * x + y * y < 14) b.set(cx + 5 + x, cy - 60 + y, rgb(x < 1 ? '#e8e8e0' : '#b8b8b0'));
        n.set(cx, cy - 93, rgb('#ff4a3a'));
        b.set(cx, cy - 93, rgb('#ff4a3a'));
      }, 10);
  }
  return boxSprite(w, d, 20, (b, ox, oy) => isoBox(b, ox, oy, w, d, 20, CONC));
}

function tower() {
  return boxSprite(2, 2, 56, (b, ox, oy, n) => {
    const leg = { top: '#3a3c38', side: '#5a5e58' };
    for (const [x, y] of [
      [0.1, 0.1],
      [1.6, 0.1],
      [0.1, 1.6],
      [1.6, 1.6],
    ])
      isoBox(b, ox + (x - y) * HW, oy + (x + y) * HH, 0.3, 0.3, 40, leg);
    // Cross bracing on the visible sides.
    for (let i = 0; i < 4; i++) isoBox(b, ox + (0.1 - 1.6) * HW, oy + (0.1 + 1.6) * HH - 8 - i * 9, 1.8, 0.12, 1, leg);
    isoBox(b, ox, oy - 40, 2, 2, 12, {
      top: '#4a4c46',
      side: '#6a6c64',
      southFn: (u, v, U) => (v > 2 && v < 8 && u > 2 && u < U - 2 ? (n.set(ox - 32 + u, oy - 40 + 16 + (u >> 1) - 12 + v, rgb('#ffc880')), rgb('#141a1e')) : null),
      eastFn: (u, v, U) => (v > 2 && v < 8 && u > 2 && u < U - 2 ? rgb('#141a1e') : null),
    });
    isoBox(b, ox, oy - 52 - 0, 2.2, 2.2, 2, { top: '#2a2c28', side: '#3a3c38' });
    const [sx, sy] = [ox, oy - 54 + 16];
    b.rect(sx - 2, sy - 4, 5, 3, rgb('#1a1a18'));
    b.rect(sx - 1, sy - 3, 3, 1, rgb('#e8e8e0'));
    n.rect(sx - 2, sy - 4, 5, 3, rgb('#ffffff'));
  }, 4);
}

function gatehouse() {
  return boxSprite(3, 3, 22, (b, ox, oy, n) => {
    isoBox(b, ox, oy, 3, 3, 18, { ...CONC, southFn: windowsFn(2, faceSet(n, ox, oy, 3, 3, 18, 's'), 7), eastFn: windowsFn(2, faceSet(n, ox, oy, 3, 3, 18, 'e'), 8) });
    isoBox(b, ox + HW * 0, oy - 18 - 2, 3.4, 3.4, 3, { top: '#2a2c28', side: '#3a3c38' });
  });
}

function canopy(w: number, d: number) {
  return boxSprite(w, d, 30, (b, ox, oy, n) => {
    for (const [x, y] of [
      [w - 0.4, 0.2],
      [w - 0.4, d - 0.4],
    ])
      isoBox(b, ox + (x - y) * HW, oy + (x + y) * HH, 0.2, 0.2, 26, { top: '#2a2e2c', side: '#4a504c' });
    isoBox(b, ox, oy - 26, w, d, 4, { top: '#2a3236', side: '#1a2226', southFn: (u, v) => (v === 1 ? rgb('#8a9498') : null), eastFn: (u, v) => (v === 1 ? rgb('#6a7478') : null) });
    for (let i = 0; i < 6; i++) n.set(ox - Math.round(d * HW) + 6 + i * 6, oy + Math.round(d * HH) - 24, rgb('#ffd8a0'));
  });
}

function car(color: string, along: 'x' | 'y') {
  const w = along === 'x' ? 2.4 : 1.1;
  const d = along === 'x' ? 1.1 : 2.4;
  return boxSprite(w, d, 12, (b, ox, oy) => {
    const glass: FaceFn = (u, v) => (v < 4 ? rgb('#2a3a44') : null);
    isoBox(b, ox, oy, w, d, 5, { top: shade(color, 0.15), side: color });
    const cw = along === 'x' ? 1.3 : 0.9;
    const cd = along === 'x' ? 0.9 : 1.3;
    const cx = along === 'x' ? 0.5 : 0.1;
    const cy = along === 'x' ? 0.1 : 0.5;
    isoBox(b, ox + (cx - cy) * HW, oy + (cx + cy) * HH - 5, cw, cd, 5, { top: shade(color, 0.08), side: '#2a3a44', southFn: glass, eastFn: glass });
  }, 2);
}

function lampPole(kind: 'road' | 'flood' | 'path') {
  const tall = kind === 'flood' ? 44 : kind === 'road' ? 34 : 10;
  const W = 12;
  const H = tall + 8;
  const b = new PixelBuffer(W, H);
  const n = new PixelBuffer(W, H);
  const x = 5;
  for (let i = 0; i < tall; i++) {
    b.set(x, H - 2 - i, rgb('#2a2c2a'));
    b.set(x + 1, H - 2 - i, rgb('#5a5e58'));
  }
  const top = H - 2 - tall;
  if (kind === 'flood') {
    b.rect(x - 3, top - 2, 8, 3, rgb('#1e1e1c'));
    b.rect(x - 2, top - 1, 6, 1, rgb('#e8ecf0'));
    n.rect(x - 3, top - 2, 8, 3, rgb('#f0f4ff'));
  } else {
    b.rect(x - 1, top - 1, 5, 2, rgb('#1e1e1c'));
    b.rect(x, top, 3, 1, rgb('#ffcf8a'));
    n.rect(x - 1, top - 1, 5, 2, rgb('#ffcf8a'));
  }
  return { img: bufferToCanvas(b), night: bufferToCanvas(n), ax: x, ay: H - 2 };
}

// ---------------------------------------------------------------- assembly

export function paintSiteIso(facility: Facility, floor: FacilityFloor, site: SitePlan = SITE): SiteIsoLayers {
  const ground = paintSiteLayers(facility, floor, site, true);
  const B = site.bounds;
  const bounds = isoBounds(B);
  const top = bounds.y - 110; // room for the tallest things along the north edge
  const full = { x: bounds.x, y: top, w: bounds.w, h: bounds.h + (bounds.y - top) };
  const feats = siteFeatures(site);
  const items: Drawable[] = [];
  const P = (tx: number, ty: number) => ({ x: (tx - ty) * HW, y: (tx + ty) * HH });

  // Building screen footprint (with its roof), to decide what stands in front of it.
  const FW = floor.width;
  const FH = floor.height;
  const bb = isoBounds({ x: 0, y: 0, w: FW, h: FH });
  const bldg = { x: bb.x, y: bb.y - WALL_H - 30, w: bb.w, h: bb.h + WALL_H + 30 };
  const frontOf = (tx: number, ty: number, x: number, y: number, w: number, h: number) =>
    (tx > FW || ty > FH) && x < bldg.x + bldg.w && x + w > bldg.x && y < bldg.y + bldg.h && y + h > bldg.y;
  const add = (tx: number, ty: number, img: HTMLCanvasElement, ax: number, ay: number, extra: Partial<Drawable> = {}) => {
    const p = P(tx, ty);
    const x = Math.round(p.x - ax);
    const y = Math.round(p.y - ay);
    items.push({ depth: tx + ty, x, y, img, front: frontOf(tx, ty, x, y, img.width, img.height), ...extra });
  };

  // Trees, bushes, rocks.
  const pines = new Map<string, HTMLCanvasElement>();
  const pine = (size: number, pal: number) => {
    const k = `${size}:${pal}`;
    if (!pines.has(k)) pines.set(k, makeIsoPine(size, PINE_PALETTES[pal], size * 7 + pal));
    return pines.get(k)!;
  };
  const broad = [0, 1, 2].flatMap((p) => [30, 38].map((sz) => makeBroadleaf(sz, BROADLEAF[p], p * 7 + sz)));
  const bush = bushes();
  const rock = rocks();
  for (const t of ground.trees) {
    const [kind, a, b] = t.kind.split(':');
    let img: HTMLCanvasElement;
    if (kind === 'pine') img = pine(40 + Number(a) * 9 + (hash(Math.round(t.x * 10), Math.round(t.y * 10), 3) > 0.5 ? 4 : 0), Number(b));
    else if (kind === 'broad') {
      // Mostly summer green; the odd maple already turning.
      let i = Number(a) % broad.length;
      if (i >= 2 && i <= 3 && hash(Math.round(t.x * 13), Math.round(t.y * 13), 5) > 0.22) i -= 2;
      img = broad[i];
    }
    else if (kind === 'rock') img = rock[Math.floor(hash(Math.round(t.x * 7), 1) * rock.length)];
    else img = bush[Math.floor(hash(Math.round(t.x * 7), 2) * bush.length)];
    const r = kind === 'pine' || kind === 'broad' ? img.width * 0.42 : img.width * 0.35;
    const p = P(t.x, t.y);
    add(t.x, t.y, img, img.width / 2, img.height - 3, { shadow: { x: p.x + r * 0.5, y: p.y + 2, rx: r, ry: r * 0.5, a: 0.3 } });
  }

  // Parked cars.
  const carCache = new Map<string, ReturnType<typeof car>>();
  for (const c of ground.cars) {
    const k = c.color;
    if (!carCache.has(k)) carCache.set(k, car(c.color, 'x'));
    const s = carCache.get(k)!;
    add(c.x, c.y + 0.4, s.img, s.ox, s.oy);
  }

  // Lamps and floodlights.
  const poles = { road: lampPole('road'), flood: lampPole('flood'), path: lampPole('path') };
  for (const l of feats.lamps) {
    const s = poles[l.kind];
    add(l.x, l.y, s.img, s.ax, s.ay, { night: s.night });
  }

  // Outbuildings, towers, the gatehouse, the entrance canopy.
  for (const ob of site.outbuildings) {
    const s = outbuilding(ob.kind, ob.rect.w, ob.rect.h);
    const p = P(ob.rect.x, ob.rect.y);
    const south = P(ob.rect.x + ob.rect.w, ob.rect.y + ob.rect.h);
    items.push({
      depth: ob.rect.x + ob.rect.w + ob.rect.y + ob.rect.h - 1,
      x: Math.round(p.x - s.ox),
      y: Math.round(p.y - s.oy),
      img: s.img,
      night: s.night,
      shadow: { x: south.x + 30, y: south.y - 10, rx: (ob.rect.w + ob.rect.h) * 8, ry: (ob.rect.w + ob.rect.h) * 3, a: 0.28 },
    });
  }
  const tw = tower();
  for (const t of site.towers) {
    const p = P(t.x, t.y);
    items.push({ depth: t.x + t.y + 4, x: Math.round(p.x - tw.ox), y: Math.round(p.y - tw.oy), img: tw.img, night: tw.night, shadow: { x: p.x + 30, y: p.y + 30, rx: 26, ry: 10, a: 0.25 } });
  }
  const gh = gatehouse();
  for (const b of site.booths) {
    const p = P(b.x, b.y);
    items.push({ depth: b.x + b.y + 6, x: Math.round(p.x - gh.ox), y: Math.round(p.y - gh.oy), img: gh.img, night: gh.night });
  }
  const en = site.entrance;
  const cn = canopy(en.w, en.h);
  {
    const p = P(en.x, en.y);
    items.push({ depth: en.x + en.w + en.y + en.h, x: Math.round(p.x - cn.ox), y: Math.round(p.y - cn.oy), img: cn.img, night: cn.night });
  }

  // Perimeter fence: posts every tile with chain-link mesh and barbed wire, a boom gate at the road.
  const of = site.outerFence;
  const fenceSeg = (along: 'x' | 'y') => {
    const W = HW + 4;
    const H = HH + 24;
    const b = new PixelBuffer(W + 2, H);
    const ox = along === 'x' ? 1 : W - 1;
    for (let i = 0; i <= HW; i++) {
      const X = along === 'x' ? ox + i : ox - i;
      const base = H - 2 - HH + (i >> 1);
      for (let v = 2; v < 16; v++) if ((i + v) % 3 === 0 || (i - v + 30) % 3 === 0) b.blend(X, base - v, rgb('#9aa2a0'), 0.55);
      b.set(X, base - 16, rgb('#c8ccc8'));
      if (i % 3 === 0) b.set(X, base - 18 - (i % 2), rgb('#7a7e7a'));
    }
    for (let v = 0; v < 19; v++) {
      b.set(ox, H - 2 - HH - v, rgb('#4a4e4a'));
      b.set(ox + (along === 'x' ? 1 : -1), H - 2 - HH - v, rgb('#7a7e7a'));
    }
    return { img: bufferToCanvas(b), ax: ox, ay: H - 2 - HH };
  };
  const fx = fenceSeg('x');
  const fy = fenceSeg('y');
  const gateX = feats.outerGateX;
  const gateHalf = site.roadWidth / 2 + 0.9;
  for (let x = of.x; x < of.x + of.w; x++) {
    add(x, of.y, fx.img, fx.ax, fx.ay);
    if (Math.abs(x + 0.5 - gateX) > gateHalf) add(x, of.y + of.h, fx.img, fx.ax, fx.ay);
  }
  for (let y = of.y; y < of.y + of.h; y++) {
    add(of.x, y, fy.img, fy.ax, fy.ay);
    add(of.x + of.w, y, fy.img, fy.ax, fy.ay);
  }
  // Boom barrier across the gate.
  {
    const b = new PixelBuffer(Math.ceil(gateHalf * 2 * HW) + 8, Math.ceil(gateHalf * 2 * HH) + 20);
    const len = Math.ceil(gateHalf * 2 * HW);
    for (let i = 0; i < len; i++) {
      const y = 12 + (i >> 1);
      b.set(i + 2, y, rgb(Math.floor(i / 6) % 2 ? '#c8392b' : '#e8e4d8'));
      b.set(i + 2, y + 1, rgb('#3a3a36'));
    }
    b.rect(1, 10, 3, 14, rgb('#3a3e3a'));
    add(gateX - gateHalf, of.y + of.h, bufferToCanvas(b), 2, 10);
  }

  // Granite marker by the plaza.
  {
    const mk = { x: site.plaza.x - 6, y: site.plaza.y + 6 };
    const s = boxSprite(4, 0.8, 10, (b, ox, oy) => isoBox(b, ox, oy, 4, 0.8, 10, { top: '#2a2c2e', side: '#141516', southFn: (u, v) => (v === 5 && u > 4 && u < 60 ? rgb('#b88a3e') : null) }));
    add(mk.x, mk.y, s.img, s.ox, s.oy);
  }

  items.sort((a, b) => a.depth - b.depth);

  // The building casts a long soft shadow toward the south-east onto the grounds.
  const shadowPoly = [P(0, FH), P(FW, FH), P(FW, 0)];

  // ---- paint chunks
  const gctx = ground.base.getContext('2d', { willReadFrequently: true })!;
  const gW = ground.base.width;
  const gH = ground.base.height;
  const gdata = gctx.getImageData(0, 0, gW, gH).data;
  const forest = [24, 58, 40];
  const back: Chunk[] = [];
  const front: Chunk[] = [];
  const night: Chunk[] = [];
  for (let cy = full.y; cy < full.y + full.h; cy += CHUNK)
    for (let cx = full.x; cx < full.x + full.w; cx += CHUNK) {
      const w = Math.min(CHUNK, full.x + full.w - cx);
      const h = Math.min(CHUNK, full.y + full.h - cy);
      const canvas = cnv(w, h);
      const ctx = canvas.getContext('2d')!;
      const img = ctx.createImageData(w, h);
      const d = img.data;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const px = cx + x;
          const py = cy + y;
          const fx = (px / HW + py / HH) / 2;
          const fy = (py / HH - px / HW) / 2;
          const sx = Math.floor((fx - B.x) * T);
          const sy = Math.floor((fy - B.y) * T);
          const o = (y * w + x) * 4;
          if (sx < 0 || sy < 0 || sx >= gW || sy >= gH) {
            // Beyond the property: the forest carries on.
            const n = hash(px >> 2, py >> 1, 11) * 14 - 7;
            d[o] = forest[0] + n;
            d[o + 1] = forest[1] + n;
            d[o + 2] = forest[2] + n;
            d[o + 3] = 255;
            continue;
          }
          const i = (sy * gW + sx) * 4;
          d[o] = gdata[i];
          d[o + 1] = gdata[i + 1];
          d[o + 2] = gdata[i + 2];
          d[o + 3] = 255;
        }
      ctx.putImageData(img, 0, 0);
      ctx.save();
      ctx.translate(-cx, -cy);
      ctx.fillStyle = 'rgba(4,8,10,0.28)';
      ctx.beginPath();
      ctx.moveTo(shadowPoly[0].x, shadowPoly[0].y);
      ctx.lineTo(shadowPoly[1].x, shadowPoly[1].y);
      ctx.lineTo(shadowPoly[2].x, shadowPoly[2].y);
      ctx.lineTo(shadowPoly[2].x + 70, shadowPoly[2].y + 35);
      ctx.lineTo(shadowPoly[1].x + 70, shadowPoly[1].y + 35);
      ctx.lineTo(shadowPoly[0].x + 70, shadowPoly[0].y + 35);
      ctx.fill();
      for (const it of items) {
        const s = it.shadow;
        if (!s || s.x + s.rx < cx || s.x - s.rx > cx + w || s.y + s.ry < cy || s.y - s.ry > cy + h) continue;
        ctx.fillStyle = `rgba(4,8,10,${s.a})`;
        ctx.beginPath();
        ctx.ellipse(Math.round(s.x), Math.round(s.y), s.rx, s.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      const overlaps = (it: Drawable) => it.x < cx + w && it.x + it.img.width > cx && it.y < cy + h && it.y + it.img.height > cy;
      for (const it of items) if (!it.front && overlaps(it)) ctx.drawImage(it.img, it.x, it.y);
      ctx.restore();
      back.push({ x: cx, y: cy, canvas });

      const fr = items.filter((it) => it.front && overlaps(it));
      if (fr.length) {
        const fc = cnv(w, h);
        const fctx = fc.getContext('2d')!;
        fctx.translate(-cx, -cy);
        for (const it of fr) fctx.drawImage(it.img, it.x, it.y);
        front.push({ x: cx, y: cy, canvas: fc });
      }
      const ni = items.filter((it) => it.night && overlaps(it));
      if (ni.length) {
        const nc = cnv(w, h);
        const nctx = nc.getContext('2d')!;
        nctx.translate(-cx, -cy);
        for (const it of ni) nctx.drawImage(it.night!, it.x, it.y);
        night.push({ x: cx, y: cy, canvas: nc });
      }
    }
  return { back, front, night, bounds: full };
}
