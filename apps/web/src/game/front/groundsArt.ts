/**
 * Pieces on the grounds outside the building (type 'grounds', sprite 'g:<kind>[:args]'): guard
 * towers, the gatehouse, outbuildings, helipad, entrance canopy, planters, lamps, signs, parked
 * cars, specimen trees, bushes, rocks and the games court. Each is drawn on its own canvas with
 * the same pixel work the grounds painter used, so the map looks the same but every piece can be
 * tapped, moved, replaced or removed.
 */
import type { FacilityObject } from '@institute/shared';
import { hash, PAL, vnoise } from '../art/palette';
import { BROADLEAF, bushes, licensedCar, makeBroadleaf, makeCar, rocks } from '../art/siteArt';
import { sprite, tinted } from '../licensed';
import type { ObjectArt } from './furniture';
import { firePit, owl, pond } from './landmarks';
import { bonfire, boulder, cauldron, drum, fallenLog, fern, firewood, flamesOnly, ironTorch, logBench, pebbles, rockPile, shrooms, steppingStones, stoneCircle, stump, torch, totem } from './scenery';

const T = 16;

function surface(w: number, h: number) {
  const base = document.createElement('canvas');
  base.width = Math.max(1, Math.ceil(w));
  base.height = Math.max(1, Math.ceil(h));
  const ctx = base.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const em = document.createElement('canvas');
  em.width = base.width;
  em.height = base.height;
  const ectx = em.getContext('2d')!;
  let glow = false;
  const P = (x: number, y: number, ww: number, hh: number, col: string) => {
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(ww), Math.round(hh));
  };
  const N = (x: number, y: number, ww: number, hh: number, col: string) => {
    glow = true;
    ectx.fillStyle = col;
    ectx.fillRect(Math.round(x), Math.round(y), Math.round(ww), Math.round(hh));
  };
  const done = (ox: number, oy: number): ObjectArt => ({ base, emissive: glow ? em : null, ox, oy, scale: 1 });
  return { base, ctx, P, N, done };
}

function fromImage(img: HTMLCanvasElement, ox: number, oy: number): ObjectArt {
  return { base: img, emissive: null, ox, oy, scale: 1 };
}

function tower(): ObjectArt {
  const s = surface(40, 56);
  const x = 4;
  const y = 22;
  const { P, N } = s;
  for (const lx of [x + 4, x + 26]) {
    P(lx, y + 4, 2, 28, '#2e302c');
    P(lx, y + 4, 1, 28, '#5a5e58');
  }
  for (let i = 0; i < 4; i++) P(x + 5, y + 10 + i * 6, 22, 1, '#3a3c38');
  P(x - 1, y - 14, 34, 20, '#4a4c46');
  P(x, y - 13, 32, 18, '#6a6c64');
  P(x + 1, y - 9, 30, 7, '#141a1e');
  P(x + 2, y - 8, 4, 2, '#4a6a78');
  N(x + 2, y - 9, 28, 7, 'rgba(255,200,120,0.5)');
  P(x - 3, y - 18, 38, 5, '#2a2c28');
  P(x - 3, y - 18, 38, 1, '#5a5c56');
  P(x + 13, y - 22, 6, 4, '#1a1a18');
  P(x + 14, y - 21, 4, 2, '#e8e8e0');
  N(x + 13, y - 22, 6, 4, '#ffffff');
  return s.done(x, y);
}

function booth(): ObjectArt {
  const s = surface(38, 32);
  const x = 2;
  const y = 2;
  const { P, N } = s;
  P(x, y, 32, 28, '#5a5a54');
  P(x + 1, y + 1, 30, 26, '#8a8880');
  P(x + 2, y + 10, 28, 8, '#141a1e');
  P(x + 4, y + 11, 6, 2, '#4a6a78');
  N(x + 2, y + 10, 28, 8, 'rgba(255,210,140,0.55)');
  P(x - 2, y - 2, 36, 4, '#2a2c28');
  P(x - 2, y - 2, 36, 1, '#5a5c56');
  P(x + 12, y + 18, 8, 10, '#2a2e2c');
  return s.done(x, y);
}

function outbuilding(kind: string, wT: number, hT: number): ObjectArt {
  const w = wT * T;
  const h = hT * T;
  const s = surface(w + 20, h + 26);
  const { ctx, P, N } = s;
  const x = 0;
  const y = 0;
  ctx.fillStyle = 'rgba(4,8,6,0.5)';
  ctx.fillRect(x + 10, y + 14, w, h);
  ctx.fillStyle = 'rgba(4,8,6,0.22)';
  ctx.fillRect(x + 18, y + 24, w, h);
  if (kind === 'mast') {
    ctx.clearRect(0, 0, w + 20, h + 26);
    ctx.strokeStyle = 'rgba(150,154,150,0.6)';
    ctx.lineWidth = 1;
    for (const [gx, gy] of [
      [0, 0],
      [w, 0],
      [0, h],
      [w, h],
    ]) {
      ctx.beginPath();
      ctx.moveTo(x + w / 2, y + h / 2);
      ctx.lineTo(x + gx, y + gy);
      ctx.stroke();
    }
    P(x + w / 2 - 5, y + h / 2 - 5, 10, 10, '#4a4c48');
    for (let i = 0; i < 10; i += 2) P(x + w / 2 - 5 + i, y + h / 2 - 5, 1, 10, '#8a8e88');
    ctx.fillStyle = '#c8cac4';
    ctx.beginPath();
    ctx.ellipse(x + w / 2 + 8, y + h / 2 - 8, 9, 7, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9a9c96';
    ctx.beginPath();
    ctx.ellipse(x + w / 2 + 9, y + h / 2 - 7, 6, 4, -0.5, 0, Math.PI * 2);
    ctx.fill();
    P(x + w / 2, y + h / 2 - 1, 2, 2, PAL.redHi);
    N(x + w / 2 - 1, y + h / 2 - 2, 4, 4, PAL.redHi);
    return s.done(0, 0);
  }
  if (kind === 'greenhouse') {
    P(x, y, w, h, '#5a6a64');
    for (let yy = 1; yy < h - 1; yy++)
      for (let xx = 1; xx < w - 1; xx++) {
        const pane = xx % 12 === 0 || yy % 8 === 0;
        const plant = vnoise(xx, yy, 4, 3) > 0.45;
        const refl = (((xx - yy * 2) % 31) + 31) % 31 < 3;
        P(x + xx, y + yy, 1, 1, pane ? '#9aa8a2' : refl ? '#c4dcd8' : plant ? '#4a7a4a' : '#6a8c7c');
      }
    P(x, y + h / 2 - 1, w, 2, '#c8d4d0');
    N(x + 2, y + 2, w - 4, h - 4, 'rgba(200,255,220,0.12)');
    return s.done(0, 0);
  }
  P(x, y, w, h, '#4c4c48');
  P(x + 1, y + 1, w - 2, h - 2, '#8a8882');
  for (let yy = 3; yy < h - 3; yy++)
    for (let xx = 3; xx < w - 3; xx++) {
      const n = hash(xx, yy, 61);
      P(x + xx, y + yy, 1, 1, n > 0.7 ? '#5e5e58' : n > 0.3 ? '#55554f' : '#4c4c46');
    }
  P(x + 3, y + 3, w - 6, 1, '#3a3a36');
  if (kind === 'annex') {
    for (let yy = 12; yy < h - 14; yy += 22) {
      P(x + 10, y + yy, w - 20, 8, '#1a242a');
      for (let xx = x + 10; xx < x + w - 10; xx += 6) P(xx, y + yy, 1, 8, '#4a5a60');
      P(x + 10, y + yy, w - 20, 1, '#7a8a90');
      N(x + 10, y + yy + 1, w - 20, 7, 'rgba(160,220,255,0.35)');
    }
    for (let i = 0; i < 3; i++) {
      P(x + w - 26, y + h - 30 + i * 9, 16, 7, '#6a6a64');
      P(x + w - 25, y + h - 29 + i * 9, 6, 5, '#2a2a28');
      P(x + w - 17, y + h - 29 + i * 9, 6, 5, '#2a2a28');
    }
  } else {
    for (const [cx, cy] of [
      [22, 20],
      [46, 20],
    ]) {
      ctx.fillStyle = '#2a2a28';
      ctx.beginPath();
      ctx.arc(x + cx, y + cy, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7a7a74';
      ctx.beginPath();
      ctx.arc(x + cx - 1, y + cy - 1, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#141412';
      ctx.beginPath();
      ctx.arc(x + cx, y + cy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 4; i++) {
      const fx = x + 10 + i * 14;
      P(fx, y + h - 34, 12, 12, '#5a5a54');
      ctx.strokeStyle = '#2a2a28';
      ctx.beginPath();
      ctx.arc(fx + 6, y + h - 28, 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    P(x + 6, y + h - 14, w - 12, 4, '#c9a23a');
    for (let i = 0; i < w - 12; i += 6) P(x + 6 + i, y + h - 14, 3, 4, '#1a1a17');
    N(x + w - 8, y + 4, 3, 3, PAL.redHi);
  }
  return s.done(0, 0);
}

function helipad(wT: number): ObjectArt {
  const r = (wT / 2) * T;
  const s = surface(r * 2 + 4, r * 2 + 4);
  const { ctx, P, N } = s;
  const hx = r + 2;
  const hy = r + 2;
  ctx.strokeStyle = 'rgba(230,226,210,0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(hx, hy, r - 3, 0, Math.PI * 2);
  ctx.stroke();
  P(hx - 12, hy - 14, 5, 28, '#e6e2d4');
  P(hx + 7, hy - 14, 5, 28, '#e6e2d4');
  P(hx - 7, hy - 2, 14, 5, '#e6e2d4');
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
    const lx = hx + Math.cos(a) * r;
    const ly = hy + Math.sin(a) * r;
    P(lx - 1, ly - 1, 3, 3, '#2a2c2a');
    const col = a % (Math.PI / 2) === 0 ? PAL.phosphor : '#ffffff';
    P(lx, ly, 1, 1, col);
    N(lx - 1, ly - 1, 3, 3, col);
  }
  return s.done(2, 2);
}

function canopy(wT: number, hT: number): ObjectArt {
  const w = wT * T;
  const h = hT * T;
  const s = surface(w + 6, h + 8);
  const { ctx, P, N } = s;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(6, 8, w, h);
  P(0, 0, w, h, '#1a2226');
  for (let i = 0; i < h; i += 6) P(0, i, w, 1, '#4a5458');
  P(0, 0, 1, h, '#6a7478');
  P(0, 0, w, 1, '#8a9498');
  N(2, 2, w - 4, h - 4, 'rgba(255,214,150,0.18)');
  return s.done(0, 0);
}

function planter(): ObjectArt {
  const s = surface(32, 20);
  const { ctx, P } = s;
  P(0, 0, 32, 20, '#6a6862');
  P(1, 1, 30, 14, '#3a2e22');
  const b = bushes();
  for (let i = 0; i < 26; i++) ctx.drawImage(b[i % b.length], 2 + ((i * 7) % 24), 1 + ((i * 3) % 8));
  return s.done(0, 0);
}

function marker(): ObjectArt {
  const s = surface(4 * T + 4, 18);
  const { ctx, P } = s;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fillRect(4, 6, 4 * T, 12);
  P(0, 0, 4 * T, 12, '#141516');
  P(0, 0, 4 * T, 1, '#3a3c3e');
  P(6, 5, 4 * T - 12, 1, PAL.brass);
  return s.done(0, 0);
}

function lamp(kind: string): ObjectArt {
  const s = surface(20, 36);
  const { ctx, P, N } = s;
  const x = 8;
  const y = 32;
  const tall = kind === 'flood' ? 22 : kind === 'road' ? 18 : 5;
  ctx.fillStyle = 'rgba(4,8,6,0.3)';
  ctx.fillRect(x + 2, y + 1, Math.min(10, Math.round(tall * 0.7)), 2);
  P(x - 1, y - 1, 3, 3, '#1e1e1c');
  P(x, y - tall, 1, tall, '#3a3c38');
  if (kind === 'flood') {
    P(x - 3, y - tall - 2, 7, 3, '#1e1e1c');
    P(x - 2, y - tall - 1, 5, 1, '#e8ecf0');
    N(x - 3, y - tall - 2, 7, 3, '#f0f4ff');
  } else if (kind === 'road') {
    P(x - 1, y - tall - 1, 5, 2, '#1e1e1c');
    P(x, y - tall, 3, 1, PAL.amberHi);
    N(x - 1, y - tall - 1, 5, 2, PAL.amberHi);
  } else {
    P(x - 1, y - tall - 1, 3, 2, '#2a2a28');
    N(x - 1, y - tall - 1, 3, 2, PAL.amberHi);
  }
  // The pole stands at the middle of its tile.
  return s.done(0, y - 8);
}

function sign(): ObjectArt {
  const s = surface(12, 16);
  const { P } = s;
  const x = 2;
  const y = 7;
  P(x + 3, y, 1, 8, '#2a2a28');
  P(x, y - 6, 9, 7, '#e8e2d0');
  P(x, y - 6, 9, 2, '#b8281c');
  P(x + 1, y - 3, 7, 1, '#3a3a34');
  P(x + 1, y - 1, 5, 1, '#6a6a5e');
  P(x + 4, y + 1, 4, 1, 'rgba(0,0,0,0.3)');
  return s.done(0, 0);
}

function jetty(): ObjectArt {
  const s = surface(24, 12);
  for (let i = 0; i < 4; i++) s.P(i * 6, 0, 5, 12, i % 2 ? '#6a4a2e' : '#5a3e26');
  return s.done(0, 0);
}

function court(wT: number, hT: number): ObjectArt {
  const s = surface(wT * T, hT * T);
  const { P } = s;
  const x1 = wT * T - 1;
  const y1 = hT * T - 1;
  const cx = x1 / 2;
  const cy = y1 / 2;
  for (let Y = 0; Y <= y1; Y++)
    for (let X = 0; X <= x1; X++) {
      const line = X === 3 || x1 - X === 3 || Y === 3 || y1 - Y === 3 || Math.abs(X - cx) < 0.6 || Math.abs(Math.hypot(X - cx, Y - cy) - 18) < 0.7;
      const key = (X < 40 || x1 - X < 40) && Math.abs(Y - cy) < 16;
      const edge = X < 2 || x1 - X < 2 || Y < 2 || y1 - Y < 2;
      P(X, Y, 1, 1, edge ? '#3f7a52' : line ? '#f2f2ea' : key ? '#c86a3e' : ((X >> 2) + (Y >> 2)) % 7 === 0 ? '#4f8a66' : '#55916b');
    }
  return s.done(0, 0);
}

/** A tree standing on the middle of a 2x1 footprint. */
function tree(img: HTMLCanvasElement): ObjectArt {
  return fromImage(img, Math.round(img.width / 2 - 16), img.height - 3 - 8);
}

const broadCache = new Map<number, HTMLCanvasElement>();
function broad(i: number): HTMLCanvasElement {
  let c = broadCache.get(i);
  if (!c) {
    const p = Math.floor(i / 2) % 3;
    const sz = [20, 26][i % 2];
    broadCache.set(i, (c = makeBroadleaf(sz, BROADLEAF[p], p * 7 + sz)));
  }
  return c;
}

/** A car parked side-on on a 3x1 footprint, nose to the right (flip turns it round). */
/** Cars drawn at a three-quarter angle, swapped for straight side-on ones. */
const SLANTED: Record<string, string> = { veh_jeep_green: 'veh_suv_black', veh_jeep_black: 'veh_suv_black', veh_civic_blue: 'veh_sedan_white', veh_hatch_green: 'veh_wagon_red', veh_wreck_jeep: 'veh_van_black', veh_wreck_suv: 'veh_suv_black' };

function car(name: string): ObjectArt {
  const arg = SLANTED[name] ?? name;
  const lic = arg.startsWith('veh_') ? licensedCar(arg, 50) : null;
  const img = lic ?? makeCar(arg.startsWith('#') ? arg : '#141618', 26, arg.length * 7);
  return fromImage(img, -3, img.height - 14);
}

function limo(): ObjectArt {
  const s = surface(36, 44);
  const l = sprite('veh_limo_black_front');
  if (l) {
    const k = 34 / l.width;
    s.ctx.imageSmoothingEnabled = true;
    s.ctx.drawImage(l, 1, 0, 34, Math.round(l.height * k));
  } else {
    const c = makeCar('#101214', 30, 99);
    s.ctx.save();
    s.ctx.translate(18, 30);
    s.ctx.rotate(-Math.PI / 2);
    s.ctx.drawImage(c, -15, -6);
    s.ctx.restore();
  }
  return s.done(2, 12);
}

export function paintGroundPiece(o: FacilityObject): ObjectArt {
  const [, kind, a = '', b = '', c = ''] = (o.sprite ?? 'g:rock:0').split(':');
  switch (kind) {
    case 'tower':
      return tower();
    case 'booth':
      return booth();
    case 'annex':
    case 'utility':
    case 'greenhouse':
    case 'mast':
      return outbuilding(kind, o.w, o.h);
    case 'helipad':
      return helipad(o.w);
    case 'canopy':
      return canopy(o.w, o.h);
    case 'planter':
      return planter();
    case 'marker':
      return marker();
    case 'lamp':
      return lamp(a || 'road');
    case 'sign':
      return sign();
    case 'jetty':
      return jetty();
    case 'court':
      return court(o.w, o.h);
    case 'pond':
      return pond(o.w, o.h);
    case 'owl':
      return owl();
    case 'firepit':
      return firePit();
    case 'logbench':
      return logBench();
    case 'torch':
      return torch();
    case 'shrooms':
      return shrooms();
    case 'fern':
      return fern(Number(a) || 0);
    case 'deadlog':
      return fallenLog();
    case 'totem':
      return totem();
    case 'drum':
      return drum();
    case 'cauldron':
      return cauldron();
    case 'stones':
      return steppingStones();
    case 'bonfire':
      return bonfire();
    case 'stonering':
      return stoneCircle(o.w, o.h);
    case 'boulder':
      return boulder();
    case 'rockpile':
      return rockPile();
    case 'pebbles':
      return pebbles();
    case 'stump':
      return stump();
    case 'firewood':
      return firewood();
    case 'irontorch':
      return ironTorch();
    case 'flames':
      return flamesOnly();
    case 'limo':
      return limo();
    case 'car':
      return car(o.sprite!.slice('g:car:'.length));
    case 'tree': {
      // g:tree:<leaf|moss|pine>:<s|m|l>:<shade 0..2>
      const shade = [0.14, 0.26, 0.38][Number(c) || 0];
      const img = tinted(`tree_${a}_${b}`, '#0a1a14', shade);
      return tree(img ?? broad(4));
    }
    case 'broad':
      return tree(broad(Number(a) || 0));
    case 'bush': {
      const img = bushes()[(Number(a) || 0) % 6];
      return fromImage(img, Math.round(img.width / 2 - 8), img.height - 10);
    }
    case 'rock':
    default: {
      const img = rocks()[(Number(a) || 0) % 3];
      return fromImage(img, Math.round(img.width / 2 - 8), img.height - 10);
    }
  }
}

/** Animated effects a grounds piece carries with it (the bonfire's flames), in tiles from its centre. */
export function groundFx(o: FacilityObject): { effect: string; dx: number; dy: number; scale: number }[] {
  const kind = (o.sprite ?? '').split(':')[1];
  if (kind === 'bonfire' || kind === 'flames')
    return [
      { effect: 'campfire', dx: -0.55, dy: 0.05, scale: 1.7 },
      { effect: 'campfire', dx: 0.55, dy: 0.1, scale: 1.7 },
      { effect: 'campfire', dx: 0, dy: -0.15, scale: 2.7 },
      { effect: 'rising-embers', dx: 0, dy: -1.4, scale: 1.8 },
    ];
  return [];
}

/** Night lights on grounds pieces (tile coordinates). */
export function groundLights(o: FacilityObject): { x: number; y: number; radius: number; color: number; intensity: number; flicker?: number }[] {
  const [, kind, a = ''] = (o.sprite ?? '').split(':');
  const cx = o.x + o.w / 2;
  switch (kind) {
    case 'lamp':
      if (a === 'flood') return [{ x: cx, y: o.y + 0.5, radius: 6.5, color: 0xdfe8ff, intensity: 0.7 }];
      if (a === 'road') return [{ x: cx, y: o.y + 1.1, radius: 4.2, color: 0xffb35a, intensity: 0.8, flicker: hash(o.x, o.y) > 0.93 ? 0.06 : 0 }];
      return [{ x: cx, y: o.y + 0.8, radius: 2.4, color: 0xffd8a0, intensity: 0.6 }];
    case 'tower':
      return [{ x: o.x + 1, y: o.y - 0.5, radius: 2.4, color: 0xffd08a, intensity: 0.6 }];
    case 'owl':
      return [{ x: o.x + 2, y: o.y - 4.5, radius: 3.2, color: 0xffa838, intensity: 0.55 }];
    case 'firepit':
      return [{ x: o.x + 1, y: o.y + 1, radius: 7, color: 0xff8a2a, intensity: 1, flicker: 0.18 }];
    case 'bonfire':
      return [{ x: o.x + 1.5, y: o.y + 1.2, radius: 10, color: 0xff8424, intensity: 1.15, flicker: 0.22 }];
    case 'flames':
      return [{ x: o.x + 1.5, y: o.y + 1.5, radius: 9, color: 0xff8424, intensity: 1.1, flicker: 0.22 }];
    case 'irontorch':
      return [{ x: o.x + 0.5, y: o.y - 1, radius: 4.2, color: 0xffa040, intensity: 0.9, flicker: 0.14 }];
    case 'torch':
      return [{ x: o.x + 0.5, y: o.y - 1, radius: 4.2, color: 0xffa040, intensity: 0.9, flicker: 0.14 }];
    case 'shrooms':
      return [{ x: o.x + 0.5, y: o.y + 0.5, radius: 2.2, color: 0x5ff0e0, intensity: 0.55 }];
    case 'totem':
      return [{ x: o.x + 0.5, y: o.y - 2.5, radius: 2, color: 0xffb040, intensity: 0.45 }];
    case 'cauldron':
      return [{ x: o.x + 0.5, y: o.y + 0.3, radius: 3, color: 0x7dff7a, intensity: 0.6, flicker: 0.08 }];
    case 'booth':
      return [{ x: o.x + 1, y: o.y + 1.5, radius: 3.4, color: 0xffd8a0, intensity: 0.75 }];
    case 'canopy':
      return [{ x: o.x + o.w / 2 - 1, y: o.y + o.h / 2, radius: 5, color: 0xffe2b0, intensity: 0.85 }];
    case 'helipad': {
      const r = o.w / 2;
      const out = [];
      for (let k = 0; k < Math.PI * 2; k += Math.PI / 4) out.push({ x: o.x + r + Math.cos(k) * r, y: o.y + r + Math.sin(k) * r, radius: 1.2, color: k % (Math.PI / 2) === 0 ? 0x7dffb0 : 0xffffff, intensity: 0.6 });
      return out;
    }
  }
  return [];
}
