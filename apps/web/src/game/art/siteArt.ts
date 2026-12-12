/**
 * The property around the building: hills and layered pine forest, the winding private road,
 * the outer perimeter with its gatehouse, a second forest belt with a pond and trails, the inner
 * security fence with towers and floodlights, and the cleared lawn with plaza, parking and helipad
 * around the building itself.
 *
 * Painted once into large canvases (base + a night layer for lamps and lit windows). Layout data
 * comes from SITE in @institute/shared; lamp and searchlight positions computed here are shared
 * with the lighting so light always comes from something visible.
 */
import { hasLicensed, sprite, tinted } from '../licensed';
import { crossingX, SITE, TILE, YARD_COURT, type Facility, type FacilityFloor, type LightDef, type Rect, type SitePlan, type Vec2 } from '@institute/shared';
import { indoorAreas, isBuildingWall, outdoorAreas, T } from './facilityArt';
import { hash, PAL, px, shade, vnoise, type Ctx } from './palette';

// ---------------------------------------------------------------- geometry

const enum M {
  FOREST = 0,
  MEADOW,
  LAWN,
  GRAVEL,
  WALK,
  DIRT,
  ASPHALT,
  CONCRETE,
  WATER,
  SHORE,
  PARKING,
  ROADEDGE,
}

/** Smooth a polyline (tile coords) with quadratic curves through segment midpoints; returns dense points. */
export function smoothPath(pts: Vec2[], step = 0.25): Vec2[] {
  if (pts.length < 3) return pts.map((p) => ({ ...p }));
  const out: Vec2[] = [{ ...pts[0] }];
  let prev = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const c = pts[i];
    const end = i === pts.length - 2 ? pts[i + 1] : { x: (c.x + pts[i + 1].x) / 2, y: (c.y + pts[i + 1].y) / 2 };
    const len = Math.hypot(c.x - prev.x, c.y - prev.y) + Math.hypot(end.x - c.x, end.y - c.y);
    const n = Math.max(2, Math.ceil(len / step));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const a = (1 - t) * (1 - t);
      const b = 2 * (1 - t) * t;
      const d = t * t;
      out.push({ x: a * prev.x + b * c.x + d * end.x, y: a * prev.y + b * c.y + d * end.y });
    }
    prev = end;
  }
  return out;
}

/** Points every `spacing` tiles along a dense path, with the unit normal at each. */
function along(path: Vec2[], spacing: number, offset = 0): { p: Vec2; n: Vec2 }[] {
  const out: { p: Vec2; n: Vec2 }[] = [];
  let acc = -offset;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    acc += seg;
    if (acc >= spacing) {
      acc -= spacing;
      const len = seg || 1;
      out.push({ p: { ...b }, n: { x: -(b.y - a.y) / len, y: (b.x - a.x) / len } });
    }
  }
  return out;
}

function inRect(r: Rect, x: number, y: number, pad = 0) {
  return x >= r.x - pad && y >= r.y - pad && x < r.x + r.w + pad && y < r.y + r.h + pad;
}

/** Distance (tiles) from a point to a rectangle's outline. */
function distToOutline(r: Rect, x: number, y: number) {
  const inside = inRect(r, x, y);
  const dx = Math.max(r.x - x, 0, x - (r.x + r.w));
  const dy = Math.max(r.y - y, 0, y - (r.y + r.h));
  if (!inside) return Math.hypot(dx, dy);
  return Math.min(x - r.x, r.x + r.w - x, y - r.y, r.y + r.h - y);
}

export interface SiteLamp {
  x: number;
  y: number;
  kind: 'road' | 'flood' | 'path';
}

export interface SiteFeatures {
  road: Vec2[];
  lamps: SiteLamp[];
  outerGateX: number;
  innerGateX: number;
}

const featureCache = new WeakMap<SitePlan, SiteFeatures>();

/** Positions derived from the site plan (smoothed roads, lamps, gates). Pure: no drawing. */
export function siteFeatures(site: SitePlan = SITE): SiteFeatures {
  const hit = featureCache.get(site);
  if (hit) return hit;
  const road = smoothPath(site.road);
  const lamps: SiteLamp[] = [];
  const iz = site.innerZone;
  along(road, 8, 4).forEach(({ p, n }, i) => {
    const s = i % 2 ? 1 : -1;
    const lx = p.x + n.x * s * (site.roadWidth / 2 + 1.2);
    const ly = p.y + n.y * s * (site.roadWidth / 2 + 1.2);
    if (inRect(iz, lx, ly, -1) || Math.abs(ly - (site.outerFence.y + site.outerFence.h)) < 5) lamps.push({ x: lx, y: ly, kind: 'road' });
  });
  for (let y = site.parking.y + 3; y < site.parking.y + site.parking.h - 2; y += 8) lamps.push({ x: site.parking.x + site.parking.w / 2 - 1.5, y, kind: 'road' });
  // Security floodlights on tall poles at the edge of the cleared grounds, every 20 tiles.
  for (let x = iz.x + 10; x < iz.x + iz.w - 6; x += 20) {
    lamps.push({ x, y: iz.y + 6, kind: 'flood' });
    lamps.push({ x, y: iz.y + iz.h - 6, kind: 'flood' });
  }
  for (let y = iz.y + 14; y < iz.y + iz.h - 6; y += 20) {
    lamps.push({ x: iz.x + 6, y, kind: 'flood' });
    lamps.push({ x: iz.x + iz.w - 6, y, kind: 'flood' });
  }
  const outerGateX = crossingX(road, site.outerFence.y + site.outerFence.h) ?? site.road[0].x;
  const innerGateX = crossingX(road, iz.y + iz.h) ?? site.road[0].x;
  const out = { road, lamps, outerGateX, innerGateX };
  featureCache.set(site, out);
  return out;
}

export type SiteLightKind = 'site-lamp' | 'flood' | 'tower' | 'booth' | 'gate' | 'heli' | 'entrance';

/** Every light on the grounds. All are night lights: the renderer fades them out in daylight. */
export function siteLights(site: SitePlan = SITE, asPieces = false): (LightDef & { siteKind: SiteLightKind })[] {
  const f = siteFeatures(site);
  const L: (LightDef & { siteKind: SiteLightKind })[] = [];
  // Once the grounds are pieces, lamps, towers, the gatehouse, helipad and canopy light themselves.
  for (const l of asPieces ? [] : f.lamps) {
    if (l.kind === 'flood') {
      const iz = site.innerZone;
      // Floodlights aim inward: put the pool a few tiles in from the pole.
      const cx = Math.min(Math.max(l.x, iz.x + 5), iz.x + iz.w - 5);
      const cy = Math.min(Math.max(l.y, iz.y + 5), iz.y + iz.h - 5);
      L.push({ x: cx, y: cy, radius: 6.5, color: 0xdfe8ff, intensity: 0.7, siteKind: 'flood' });
    } else if (l.kind === 'road') L.push({ x: l.x, y: l.y + 0.6, radius: 4.2, color: 0xffb35a, intensity: 0.8, flicker: hash(Math.round(l.x), Math.round(l.y)) > 0.93 ? 0.06 : 0, siteKind: 'site-lamp' });
    else L.push({ x: l.x, y: l.y + 0.3, radius: 2.4, color: 0xffd8a0, intensity: 0.6, siteKind: 'site-lamp' });
  }
  if (!asPieces) for (const t of site.towers) L.push({ x: t.x + 1, y: t.y - 0.5, radius: 2.4, color: 0xffd08a, intensity: 0.6, siteKind: 'tower' });
  if (!asPieces) for (const b of site.booths) L.push({ x: b.x + 1, y: b.y + 1.5, radius: 3.4, color: 0xffd8a0, intensity: 0.75, siteKind: 'booth' });
  const og = site.outerFence.y + site.outerFence.h;
  for (const [x, y] of [[f.outerGateX, og]] as const) {
    L.push({ x: x - site.roadWidth / 2 - 1, y, radius: 1.6, color: 0xff4a3a, intensity: 0.7, siteKind: 'gate' });
    L.push({ x: x + site.roadWidth / 2 + 1, y, radius: 1.6, color: 0xff4a3a, intensity: 0.7, siteKind: 'gate' });
    L.push({ x, y: y - 1.5, radius: 5, color: 0xeef2ff, intensity: 0.75, siteKind: 'flood' });
  }
  if (asPieces) return L;
  const h = site.helipad;
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) L.push({ x: h.x + Math.cos(a) * h.r, y: h.y + Math.sin(a) * h.r, radius: 1.2, color: a % (Math.PI / 2) === 0 ? 0x7dffb0 : 0xffffff, intensity: 0.6, siteKind: 'heli' });
  const e = site.entrance;
  L.push({ x: e.x + e.w / 2 - 1, y: e.y + e.h / 2, radius: 5, color: 0xffe2b0, intensity: 0.85, siteKind: 'entrance' });
  return L;
}

/** Guard-tower searchlights: base position and sweep parameters. */
export function searchlights(site: SitePlan = SITE): { x: number; y: number; phase: number; base: number }[] {
  const iz = site.innerZone;
  const cx = iz.x + iz.w / 2;
  const cy = iz.y + iz.h / 2;
  return site.towers.map((t, i) => ({ x: t.x + 1, y: t.y - 1, phase: i * 1.7, base: Math.atan2(cy - t.y, cx - t.x) + Math.PI }));
}

// ---------------------------------------------------------------- sprites

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

const OUTLINE = '#122030';

export const PINE_PALETTES = [
  [OUTLINE, '#1c4a44', '#2c7a4c', '#4caa4e', '#8cd25a', '#c4ec7a'],
  ['#10202c', '#1a4440', '#26704e', '#3e9a56', '#74c462', '#b0e47e'],
  ['#14202a', '#244a3a', '#3a7a44', '#5ea64a', '#98cc5a', '#d4ec80'],
];

/**
 * A pine in the reference style: stacked tiers of rounded scallops, each tier lit on its upper
 * left with a bright rim, a deep teal-navy outline, and a short dark trunk.
 */
export function makePine(size: number, pal: string[], seed: number): HTMLCanvasElement {
  const w = size;
  const hc = Math.round(size * 1.25);
  const c = canvas(w + 2, hc + 5);
  const ctx = c.getContext('2d')!;
  const solid = new Uint8Array((w + 2) * (hc + 5));
  const col = new Array<string>((w + 2) * (hc + 5));
  const put = (x: number, y: number, k: string) => {
    if (x < 0 || y < 0 || x >= w + 2 || y >= hc + 5) return;
    solid[y * (w + 2) + x] = 1;
    col[y * (w + 2) + x] = k;
  };
  // Trunk.
  for (let y = hc - 2; y < hc + 3; y++) for (let x = Math.floor(w / 2); x < Math.floor(w / 2) + 3; x++) put(x, y, x === Math.floor(w / 2) ? '#5a2e1e' : '#3a1e16');
  const tiers = Math.max(3, Math.round(size / 7));
  const tierH = hc / tiers;
  for (let t = tiers - 1; t >= 0; t--) {
    // Each tier is a row of scallops, wider toward the bottom.
    const top = Math.round(t * tierH * 0.92);
    const bottom = Math.round(top + tierH * 1.35);
    const half = ((w / 2) * (0.3 + (0.7 * (t + 1)) / tiers));
    for (let y = top; y < Math.min(bottom, hc); y++) {
      const ty = (y - top) / (bottom - top);
      let hw = half * (0.35 + 0.65 * ty);
      // Scalloped bottom edge.
      const n = Math.max(2, Math.round(half / 3));
      for (let x = Math.floor(w / 2 + 1 - hw); x <= Math.ceil(w / 2 + 1 + hw); x++) {
        const rel = (x - (w / 2 + 1)) / Math.max(1, hw);
        const sc = Math.abs(Math.sin(((x + seed) / (2 * half / n)) * Math.PI));
        if (ty > 0.82 && sc < (ty - 0.82) * 4) continue;
        let li = 3 - rel * 1.3 - ty * 1.6 + (hash(x, y, seed) > 0.85 ? 0.8 : 0);
        if (ty < 0.18) li += 1;
        const idx = Math.max(1, Math.min(5, Math.round(li)));
        put(x, y, pal[idx]);
      }
      void hw;
    }
  }
  // Outline: any empty pixel touching the tree.
  const W2 = w + 2;
  for (let y = 0; y < hc + 5; y++)
    for (let x = 0; x < W2; x++) {
      const i = y * W2 + x;
      if (solid[i]) {
        ctx.fillStyle = col[i];
        ctx.fillRect(x, y, 1, 1);
      } else if ((x > 0 && solid[i - 1]) || (x < W2 - 1 && solid[i + 1]) || (y > 0 && solid[i - W2]) || (y < hc + 4 && solid[i + W2])) {
        ctx.fillStyle = pal[0];
        ctx.fillRect(x, y, 1, 1);
      }
    }
  return c;
}

/** A broadleaf in the reference style: a crown of overlapping leaf clumps over a red-brown trunk. */
export function makeBroadleaf(size: number, pal: string[], seed: number): HTMLCanvasElement {
  const W2 = size + 2;
  const H2 = size + 8;
  const c = canvas(W2, H2);
  const ctx = c.getContext('2d')!;
  const solid = new Uint8Array(W2 * H2);
  const col = new Array<string>(W2 * H2);
  const put = (x: number, y: number, k: string) => {
    if (x < 0 || y < 0 || x >= W2 || y >= H2) return;
    solid[y * W2 + x] = 1;
    col[y * W2 + x] = k;
  };
  for (let y = size - 6; y < size + 5; y++) for (let x = W2 / 2 - 1; x < W2 / 2 + 2; x++) put(x, y, x === W2 / 2 - 1 ? '#8a3e26' : '#5a2418');
  const R = size / 2;
  const blobs: [number, number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const a = hash(i, seed) * Math.PI * 2;
    const d = hash(seed, i) * R * 0.45;
    blobs.push([W2 / 2 + Math.cos(a) * d, R + 1 + Math.sin(a) * d * 0.8, R * (0.45 + hash(i, seed + 3) * 0.2)]);
  }
  blobs.push([W2 / 2, R + 2, R * 0.6]);
  blobs.sort((a, b) => a[1] - b[1]);
  for (const [bx, by, br] of blobs)
    for (let y = Math.floor(by - br); y <= by + br; y++)
      for (let x = Math.floor(bx - br); x <= bx + br; x++) {
        const dx = (x - bx) / br;
        const dy = (y - by) / br;
        if (dx * dx + dy * dy > 1) continue;
        const li = -dx - dy * 1.2;
        put(x, y, pal[li > 0.9 ? 4 : li > 0.2 ? 3 : li > -0.5 ? 2 : 1]);
      }
  for (let y = 0; y < H2; y++)
    for (let x = 0; x < W2; x++) {
      const i = y * W2 + x;
      if (solid[i]) {
        ctx.fillStyle = col[i];
        ctx.fillRect(x, y, 1, 1);
      } else if ((x > 0 && solid[i - 1]) || (x < W2 - 1 && solid[i + 1]) || (y > 0 && solid[i - W2]) || (y < H2 - 1 && solid[i + W2])) {
        ctx.fillStyle = pal[0];
        ctx.fillRect(x, y, 1, 1);
      }
    }
  return c;
}

export const BROADLEAF = [
  [OUTLINE, '#1e4a38', '#2e7a40', '#52a84a', '#94d05e'],
  ['#2a1414', '#7a3218', '#b85a1e', '#e8902c', '#fcc85a'],
  ['#10202c', '#1e4a40', '#2e7048', '#4a9a52', '#7cc462'],
];

function makeBush(seed: number, flowers: boolean): HTMLCanvasElement {
  const c = canvas(10, 8);
  const ctx = c.getContext('2d')!;
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 10; x++) {
      const d = Math.hypot((x - 4.5) / 4.6, (y - 4) / 3.6);
      if (d > 1) continue;
      const li = (4.5 - x + 4 - y) / 7;
      ctx.fillStyle = d > 0.8 ? OUTLINE : li > 0.6 ? '#8cd25a' : li > 0.1 ? '#4caa4e' : '#2c7a4c';
      if (flowers && d < 0.7 && hash(x, y, seed + 7) > 0.8) ctx.fillStyle = hash(y, x, seed) > 0.5 ? '#f8b850' : '#f4f0e6';
      ctx.fillRect(x, y, 1, 1);
    }
  return c;
}

/** A licensed vehicle (side view, facing right), smoothly scaled to a length in pixels. */
export function licensedCar(name: string, len: number): HTMLCanvasElement | null {
  const s = sprite(name);
  if (!s) return null;
  const k = len / s.width;
  const c = document.createElement('canvas');
  c.width = Math.round(s.width * k);
  c.height = Math.round(s.height * k);
  const x = c.getContext('2d')!;
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = 'high';
  x.drawImage(s, 0, 0, c.width, c.height);
  return c;
}

/** Staff cars in the lot: mostly dark, a few civilian colours. */
const LOT_CARS = ['veh_sedan_black', 'veh_suv_black', 'veh_van_black', 'veh_sedan_white', 'veh_boxtruck_white', 'veh_luxury_black', 'veh_sedan_brown', 'veh_pickup_white', 'veh_police', 'veh_minivan_white', 'veh_ambulance', 'veh_wagon_red'];

export function makeCar(color: string, len: number, seed: number): HTMLCanvasElement {
  // Horizontal car, nose to the right.
  const c = canvas(len, 13);
  const ctx = c.getContext('2d')!;
  const P = (x: number, y: number, w: number, h: number, col: string) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  };
  P(2, 1, len - 4, 11, shade(color, -0.6));
  P(3, 1, len - 6, 11, color);
  P(3, 1, len - 6, 1, shade(color, 0.3));
  P(3, 11, len - 6, 1, shade(color, -0.35));
  // Wheels
  P(4, 0, 4, 1, '#111');
  P(len - 8, 0, 4, 1, '#111');
  P(4, 12, 4, 1, '#111');
  P(len - 8, 12, 4, 1, '#111');
  // Glass
  const gx = Math.round(len * 0.32);
  const gw = Math.round(len * 0.4);
  P(gx, 2, gw, 9, '#1a2428');
  P(gx + 2, 3, gw - 4, 7, shade(color, -0.15));
  P(gx, 2, 1, 9, '#5a7480');
  P(gx + gw - 1, 3, 1, 7, '#3a4a52');
  P(len - 3, 3, 1, 2, '#e8e2c8');
  P(len - 3, 8, 1, 2, '#e8e2c8');
  P(2, 3, 1, 2, '#8a1a14');
  P(2, 8, 1, 2, '#8a1a14');
  if (hash(seed, len) > 0.7) P(gx + 3, 5, 2, 3, '#2a2a28');
  return c;
}

// ---------------------------------------------------------------- painter

export interface SiteLayers {
  base: HTMLCanvasElement;
  /** Lamps, lit windows and beacons: drawn additively, faded out in daylight. */
  night: HTMLCanvasElement;
  /** Top-left of the canvases in tiles (negative: the property extends past the floor grid). */
  x: number;
  y: number;
  /** Standing scenery (trees, bushes, rocks) and parked cars, for renderers that draw them separately. */
  trees: { x: number; y: number; kind: string }[];
  cars: { x: number; y: number; color: string; along: 'x' | 'y' }[];
  /** The grounds' features as editable pieces (used once, to set them up in the facility). */
  pieces: GroundSeed[];
}

/** A grounds feature as a map piece (see game/front/groundsArt.ts). */
export interface GroundSeed {
  type: 'grounds';
  x: number;
  y: number;
  w: number;
  h: number;
  sprite: string;
  label: string;
  flip?: boolean;
}

const siteCache = new WeakMap<FacilityFloor, SiteLayers>();
const groundCache = new WeakMap<FacilityFloor, SiteLayers>();
/** The same, once the grounds' features are separate pieces (not baked into the picture). */
const siteCacheP = new WeakMap<FacilityFloor, SiteLayers>();
const groundCacheP = new WeakMap<FacilityFloor, SiteLayers>();

/**
 * groundOnly: paint just the ground (terrain, roads, paving, markings, water) and report standing
 * scenery as data, for the isometric renderer which draws everything that stands up itself.
 */
export function paintSiteLayers(facility: Facility, floor: FacilityFloor, site: SitePlan = SITE, groundOnly = false): SiteLayers {
  if (facility.site === 'open') return paintOpenSite(floor, site, groundOnly);
  // Once the grounds are pieces, their features are drawn by the pieces, not baked in here.
  const asPieces = !!facility.groundsInit;
  const cache = asPieces ? (groundOnly ? groundCacheP : siteCacheP) : groundOnly ? groundCache : siteCache;
  const pieces: GroundSeed[] = [];
  const piece = (sprite: string, label: string, x: number, y: number, w: number, h: number, flip = false) => pieces.push({ type: 'grounds', sprite, label, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, w, h, ...(flip ? { flip } : {}) });
  const hit = cache.get(floor);
  if (hit) return hit;
  const B = site.bounds;
  const W = B.w * T;
  const H = B.h * T;
  const OX = B.x * T;
  const OY = B.y * T;
  const feats = siteFeatures(site);
  const indoor = indoorAreas(facility);
  const outdoor = outdoorAreas(facility);
  const gridTile = (x: number, y: number) => (x < 0 || y < 0 || x >= floor.width || y >= floor.height ? TILE.ROCK : floor.tiles[y * floor.width + x]);
  const isBuilding = (x: number, y: number) => {
    const t = gridTile(x, y);
    if (t === TILE.ROCK) return false;
    if (t === TILE.WALL || t === TILE.GLASS) return isBuildingWall(floor, indoor, x, y);
    return !outdoor.has(floor.areas[y * floor.width + x]);
  };

  // ---- 1. Material map (2px cells), drawn as vector shapes and thresholded.
  const MR = 2;
  const MW = W / MR;
  const MH = H / MR;
  const mat = new Uint8Array(MW * MH);
  const iz = site.innerZone;
  for (let cy = 0; cy < MH; cy++)
    for (let cx = 0; cx < MW; cx++) {
      const tx = (cx * MR + OX) / T;
      const ty = (cy * MR + OY) / T;
      // The cleared grounds end in a soft, irregular forest edge rather than a ruled line.
      const sd = (inRect(iz, tx, ty) ? 1 : -1) * distToOutline(iz, tx, ty) + (vnoise(tx, ty, 9, 51) - 0.5) * 7;
      if (sd > 0) mat[cy * MW + cx] = M.LAWN;
      else mat[cy * MW + cx] = vnoise(tx, ty, 11, 21) > 0.78 ? M.MEADOW : M.FOREST;
    }
  const scratch = canvas(MW, MH);
  const sc = scratch.getContext('2d', { willReadFrequently: true })!;
  const stamp = (id: M, draw: (c: Ctx) => void, over?: M[]) => {
    sc.setTransform(1, 0, 0, 1, 0, 0);
    sc.clearRect(0, 0, MW, MH);
    sc.setTransform(T / MR, 0, 0, T / MR, -OX / MR, -OY / MR); // draw in tile units
    sc.fillStyle = '#fff';
    sc.strokeStyle = '#fff';
    sc.lineCap = 'round';
    sc.lineJoin = 'round';
    draw(sc);
    const d = sc.getImageData(0, 0, MW, MH).data;
    for (let i = 0; i < MW * MH; i++) if (d[i * 4 + 3] > 127 && (!over || over.includes(mat[i] as M))) mat[i] = id;
  };
  const poly = (c: Ctx, pts: Vec2[]) => {
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p.x + 0.5, p.y + 0.5) : c.moveTo(p.x + 0.5, p.y + 0.5)));
  };
  const rectStroke = (c: Ctx, r: Rect, w: number) => {
    c.lineWidth = w;
    c.strokeRect(r.x, r.y, r.w, r.h);
  };
  const of = site.outerFence;
  stamp(M.GRAVEL, (c) => {
    // A narrow cleared strip along the single perimeter fence, and a thin gravel verge on the roads.
    rectStroke(c, of, 1.8);
    poly(c, feats.road);
    c.lineWidth = site.roadWidth + 0.9;
    c.stroke();
  });
  stamp(M.DIRT, (c) => {
    c.lineWidth = 1.1;
    for (const t of site.trails) {
      poly(c, smoothPath(t));
      c.stroke();
    }
  }, [M.FOREST, M.MEADOW]);
  stamp(M.SHORE, (c) => {
    c.beginPath();
    c.ellipse(site.pond.x, site.pond.y, site.pond.rx + 1.3, site.pond.ry + 1.2, 0, 0, Math.PI * 2);
    c.fill();
  });
  stamp(M.WATER, (c) => {
    c.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.15) {
      const r = 1 + (vnoise(Math.cos(a) * 3 + 10, Math.sin(a) * 3 + 10, 1.2, 5) - 0.5) * 0.22;
      const x = site.pond.x + Math.cos(a) * site.pond.rx * r;
      const y = site.pond.y + Math.sin(a) * site.pond.ry * r;
      if (a === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.fill();
  });
  stamp(M.WALK, (c) => {
    for (const p of site.paving) if (p.kind === 'walk') c.fillRect(p.rect.x, p.rect.y, p.rect.w, p.rect.h);
  });
  stamp(M.CONCRETE, (c) => {
    // Apron around the building and its open-air areas.
    for (let y = 0; y < floor.height; y++)
      for (let x = 0; x < floor.width; x++) if (gridTile(x, y) !== TILE.ROCK) c.fillRect(x - 1, y - 1, 3, 3);
    const p = site.plaza;
    c.fillRect(p.x, p.y, p.w, p.h);
    c.beginPath();
    c.arc(site.helipad.x, site.helipad.y, site.helipad.r + 1.5, 0, Math.PI * 2);
    c.fill();
    for (const b of site.booths) c.fillRect(b.x - 1, b.y - 1, 4, 4);
    for (const t of site.towers) c.fillRect(t.x - 0.5, t.y - 0.5, 3, 3);
    for (const b of site.outbuildings) c.fillRect(b.rect.x - 1, b.rect.y - 1, b.rect.w + 2, b.rect.h + 2);
  });
  // Worn, crumbling edge first, then the sound asphalt core inside it.
  stamp(M.ROADEDGE, (c) => {
    poly(c, feats.road);
    c.lineWidth = site.roadWidth;
    c.stroke();
  });
  stamp(M.ASPHALT, (c) => {
    poly(c, feats.road);
    c.lineWidth = site.roadWidth - 0.6;
    c.stroke();
    for (const p of site.paving) if (p.kind === 'asphalt') c.fillRect(p.rect.x, p.rect.y, p.rect.w, p.rect.h);
  });
  stamp(M.PARKING, (c) => c.fillRect(site.parking.x, site.parking.y, site.parking.w, site.parking.h));
  // The drive ends at the entrance plaza (paving over the road end, no turning circle).
  stamp(M.CONCRETE, (c) => c.fillRect(site.plaza.x, site.plaza.y, site.plaza.w, site.plaza.h));
  const matAt = (tx: number, ty: number): M => {
    const cx = Math.floor((tx * T - OX) / MR);
    const cy = Math.floor((ty * T - OY) / MR);
    if (cx < 0 || cy < 0 || cx >= MW || cy >= MH) return M.FOREST;
    return mat[cy * MW + cx] as M;
  };

  // ---- 2. Terrain relief: rolling hills outside the perimeter, flattened toward the compound.
  const HW = B.w + 2;
  const HH = B.h + 2;
  const height = new Float32Array(HW * HH);
  for (let j = 0; j < HH; j++)
    for (let i = 0; i < HW; i++) {
      const tx = B.x + i - 1;
      const ty = B.y + j - 1;
      const inOuter = inRect(of, tx, ty);
      const dOuter = distToOutline(of, tx, ty);
      // Flat on the cleared grounds, rising smoothly into the forest (no ruled edge).
      const dInz = inRect(iz, tx, ty) ? 0 : distToOutline(iz, tx, ty);
      const ramp = Math.min(1, dInz / 8);
      const amp = inOuter ? (0.25 + Math.min(0.15, dOuter * 0.01)) * ramp : Math.min(1, 0.35 + dOuter / 10);
      const h = vnoise(tx, ty, 22, 1) * 0.6 + vnoise(tx, ty, 9, 2) * 0.3 + vnoise(tx, ty, 4, 3) * 0.1;
      height[j * HW + i] = h * amp * 9;
    }
  const shadeT = new Float32Array(HW * HH);
  for (let j = 1; j < HH - 1; j++)
    for (let i = 1; i < HW - 1; i++) {
      const gx = height[j * HW + i + 1] - height[j * HW + i - 1];
      const gy = height[(j + 1) * HW + i] - height[(j - 1) * HW + i];
      // Light from the north-west.
      shadeT[j * HW + i] = 1 - (gx + gy) * 0.16 + height[j * HW + i] * 0.012;
    }
  const mottle = new Float32Array((W >> 3) * (H >> 3));
  for (let j = 0; j < H >> 3; j++) for (let i = 0; i < W >> 3; i++) mottle[j * (W >> 3) + i] = vnoise((i * 8 + OX) / T, (j * 8 + OY) / T, 2.5, 33);

  // ---- 3. Ground, pixel by pixel.
  const base = canvas(W, H);
  const ctx = base.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const img = ctx.createImageData(W, H);
  const data = img.data;
  const C = (h: string) => {
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const forestA = C('#1e4632');
  const forestB = C('#1a3e2e');
  const moss = C('#1e4430');
  const meadowA = C('#5a9c44');
  const meadowB = C('#4e8e3e');
  const lawnA = C('#5e9e46');
  const lawnB = C('#549240');
  const gravel = C('#8a8474');
  const walk = C('#d2c6a6');
  const dirt = C('#c8a46a');
  const asphalt = C('#4a4a47');
  const parking = C('#4e4d49');
  const concrete = C('#b4b0a4');
  const shore = C('#46546a');
  const deep = C('#1e6e9a');
  const shallow = C('#4ac8e0');
  const haze = C('#6e8088');
  const pond = site.pond;
  for (let sy = 0; sy < H; sy++) {
    const Y = sy + OY;
    const fy = sy / T + 1;
    const j0 = Math.floor(fy);
    const ty = fy - j0;
    const mrow = (sy >> 1) * MW;
    const edgeY = Math.min(sy, H - 1 - sy);
    for (let sx = 0; sx < W; sx++) {
      const X = sx + OX;
      const m = mat[mrow + (sx >> 1)];
      const n = hash(X, Y, 71);
      let c: number[];
      let k = 1;
      // Bilinear mottle so patch edges are smooth curves, not 8px blocks.
      const mxf = Math.min((W >> 3) - 1.001, sx / 8);
      const myf = Math.min((H >> 3) - 1.001, sy / 8);
      const mi = Math.floor(mxf);
      const mj = Math.floor(myf);
      const mtx = mxf - mi;
      const mty = myf - mj;
      const MW8 = W >> 3;
      const m00 = mottle[mj * MW8 + mi];
      const m10 = mottle[mj * MW8 + mi + 1];
      const m01 = mottle[(mj + 1) * MW8 + mi];
      const m11 = mottle[(mj + 1) * MW8 + mi + 1];
      const mo = (m00 + (m10 - m00) * mtx) * (1 - mty) + (m01 + (m11 - m01) * mtx) * mty;
      // Clean clustered texture: tufts on grass, pebbles on gravel, seams on paving.
      const cell = hash(Math.floor(X / 9), Math.floor(Y / 8), 23);
      const cx9 = X % 9;
      const cy8 = Y % 8;
      const ox = 2 + Math.floor(cell * 4);
      const tuft = cell > 0.5 ? ((cy8 === 4 && cx9 === ox) || (cy8 === 5 && (cx9 === ox - 1 || cx9 === ox + 1)) ? 1 : cy8 === 6 && cx9 >= ox - 1 && cx9 <= ox + 1 ? -1 : 0) : 0;
      const pebble = hash(Math.floor(X / 5), Math.floor(Y / 5), 9) > 0.78 && X % 5 < 2 && Y % 5 < 2 ? ((X % 5) + (Y % 5) === 0 ? 1 : -1) : 0;
      switch (m) {
        case M.FOREST:
          c = mo > 0.55 ? forestB : forestA;
          if (n > 0.996) c = moss;
          k = tuft ? (tuft > 0 ? 1.18 : 0.8) : 1;
          break;
        case M.MEADOW:
        case M.LAWN: {
          const patch = mo > 0.6;
          c = m === M.MEADOW ? (patch ? meadowB : meadowA) : patch ? lawnB : lawnA;
          if (m === M.LAWN && (Math.floor((X + Y * 0.4) / 48) & 1)) k = 1.04;
          if (tuft) k *= tuft > 0 ? 1.16 : 0.84;
          if (cell < 0.02 && cx9 === 4 && cy8 === 3) c = n > 0.5 ? [246, 228, 150] : [244, 242, 232];
          break;
        }
        case M.GRAVEL:
          c = gravel;
          k = pebble ? (pebble > 0 ? 1.12 : 0.78) : 1;
          break;
        case M.WALK:
          c = walk;
          if ((X & 15) === 0 || (Y & 15) === 0) k = 0.74;
          else if ((X & 15) === 1 || (Y & 15) === 1) k = 1.08;
          break;
        case M.DIRT:
          c = dirt;
          k = pebble ? (pebble > 0 ? 1.1 : 0.8) : 1;
          break;
        case M.ASPHALT:
        case M.PARKING:
          // Weathered asphalt: two close tones from wear, fine aggregate, the odd darker patch.
          c = m === M.ASPHALT ? asphalt : parking;
          k = mo > 0.58 ? 0.95 : 1;
          if (n > 0.965) k *= 1.12;
          else if (n < 0.035) k *= 0.88;
          if (vnoise(X, Y, 10, 61) > 0.82) k *= 0.9;
          break;
        case M.ROADEDGE:
          // Broken edge: asphalt crumbling into gravel and needles.
          c = n > 0.55 ? asphalt : n > 0.2 ? gravel : [74, 66, 50];
          k = n > 0.55 ? 0.92 : 1;
          break;
        case M.CONCRETE:
          c = concrete;
          if ((X & 31) === 0 || (Y & 31) === 0) k = 0.72;
          else if ((X & 31) === 1 || (Y & 31) === 1) k = 1.08;
          break;
        case M.SHORE: {
          // A bank of outlined stones, like the references' river walls.
          const sr = Math.floor(Y / 6);
          const so = sr % 2 ? 4 : 0;
          const su = (X + so) % 8;
          const sv = Y % 6;
          c = shore;
          k = su === 0 || sv === 0 ? 0.55 : su === 1 || sv === 1 ? 1.45 : su === 7 || sv === 5 ? 0.8 : 1.05;
          break;
        }
        default: {
          // Water: bright turquoise shallows, deeper blue middle, a foam line and ripple dashes.
          const dx = (X / T - pond.x) / pond.rx;
          const dy = (Y / T - pond.y) / pond.ry;
          const dd = Math.sqrt(dx * dx + dy * dy);
          c = dd > 0.72 ? shallow : deep;
          k = 1;
          if (dd > 0.97 && dd < 1.01) c = [214, 244, 246];
          else if ((Y + Math.round(Math.sin(X / 7) * 2)) % 9 === 0 && (X % 14) < 5) k = 1.3;
        }
      }
      // Hill shade (bilinear at tile resolution).
      if (m !== M.WATER) {
        const fx = sx / T + 1;
        const i0 = Math.floor(fx);
        const tx = fx - i0;
        const a = shadeT[j0 * HW + i0];
        const b = shadeT[j0 * HW + i0 + 1];
        const cc = shadeT[(j0 + 1) * HW + i0];
        const d = shadeT[(j0 + 1) * HW + i0 + 1];
        const sh = (a + (b - a) * tx) * (1 - ty) + (cc + (d - cc) * tx) * ty;
        // Banded relief: shade in clean steps rather than a smooth gradient.
        k *= Math.round((sh || 1) / 0.07) * 0.07;
      }
      let r = c[0] * k;
      let g = c[1] * k;
      let bl = c[2] * k;
      // Atmospheric haze toward the property edge: the forest runs on past what we can see.
      const edge = Math.min(sx, W - 1 - sx, edgeY);
      if (edge < 640) {
        const hz = (1 - edge / 640) * (1 - edge / 640) * 0.5;
        r += (haze[0] - r) * hz;
        g += (haze[1] - g) * hz;
        bl += (haze[2] - bl) * hz;
      }
      const o = (sy * W + sx) * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = bl;
      data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const bushSprites = bushes();
  const rockSprites = rocks();
  const nightC = canvas(W, H);
  const nctx = nightC.getContext('2d')!;
  nctx.imageSmoothingEnabled = false;
  // Draw helpers in tile coordinates, snapped to whole pixels.
  const X = (tx: number) => Math.round(tx * T - OX);
  const Y = (ty: number) => Math.round(ty * T - OY);
  const P = (c: Ctx, x: number, y: number, w: number, h: number, col: string) => px(c, Math.round(x), Math.round(y), Math.round(w), Math.round(h), col);
  const shadow = (x: number, y: number, w: number, h: number, a = 0.3) => {
    ctx.fillStyle = `rgba(4,8,6,${a})`;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  // ---- 4. Road wear: lighter wheel paths, an oil-dark centre and a faded, broken centre line.
  const offsetPath = (path: Vec2[], off: number) =>
    path.map((p, i) => {
      const a = path[Math.max(0, i - 1)];
      const b = path[Math.min(path.length - 1, i + 1)];
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      return { x: p.x + (-(b.y - a.y) / len) * off, y: p.y + ((b.x - a.x) / len) * off };
    });
  const stroke = (path: Vec2[], width: number, style: string) => {
    ctx.beginPath();
    path.forEach((p, i) => (i ? ctx.lineTo(X(p.x + 0.5), Y(p.y + 0.5)) : ctx.moveTo(X(p.x + 0.5), Y(p.y + 0.5))));
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = style;
    ctx.stroke();
  };
  for (const off of [-1.05, -0.55, 0.55, 1.05]) stroke(offsetPath(feats.road, off), 4, 'rgba(255,248,230,0.045)');
  stroke(feats.road, 5, 'rgba(10,8,6,0.07)');
  let dist = 0;
  for (let i = 1; i < feats.road.length; i++) {
    const a = feats.road[i - 1];
    const b = feats.road[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    for (let st = 0; st < seg; st += 1 / T) {
      const d = dist + st;
      const dashIdx = Math.floor(d / 3);
      // Dashes 1.5 tiles long, a quarter of them worn away, the rest patchy.
      if (d % 3 > 1.5 || hash(dashIdx, 7) < 0.25 || hash(Math.floor(d * T), 3) < 0.3) continue;
      const x = a.x + ((b.x - a.x) * st) / (seg || 1) + 0.5;
      const y = a.y + ((b.y - a.y) * st) / (seg || 1) + 0.5;
      P(ctx, X(x), Y(y), 1, 1, 'rgba(214,186,110,0.42)');
    }
    dist += seg;
  }

  // ---- 5. Parking: stalls and cars.
  const pk = site.parking;
  const stallH = 1.5;
  const carCols = ['#141618', '#2e3a26', '#3a3e40', '#1e2e24', '#8a7a5a', '#1c2430', '#4a4e48', '#5a1e18'];
  const cars: { x: number; y: number; flip: boolean; c: HTMLCanvasElement; color: string }[] = [];
  for (const [col, flip] of [
    [pk.x, false],
    [pk.x + pk.w - 3.6, true],
    [pk.x + 7, true],
    [pk.x + 10.4, false],
  ] as const) {
    for (let y = pk.y + 0.5; y + stallH <= pk.y + pk.h - 0.5; y += stallH) {
      P(ctx, X(col), Y(y), 3.5 * T, 1, 'rgba(226,222,206,0.32)');
      const r = hash(Math.round(col * 10), Math.round(y * 10), 5);
      if (r < 0.62) {
        const seed = Math.round(y * 7 + col * 13);
        const color = carCols[Math.floor(hash(seed, 3) * carCols.length)];
        const len = hash(seed, 9) > 0.85 ? 34 : 26;
        const licName = LOT_CARS[Math.floor(hash(seed, 11) * LOT_CARS.length)];
        const lic = licensedCar(licName, 50);
        piece(`g:car:${lic ? licName : color}`, 'Parked car', col + 0.2, y, 3, 1, flip);
        // Licensed cars are taller; lift them so the wheels sit in the stall.
        cars.push({ x: col + 0.2, y: lic ? y + 0.9 - lic.height / T : y + 0.2, flip, c: lic ?? makeCar(color, len, seed), color });
      }
    }
  }
  piece('g:court', 'Games court', YARD_COURT.x, YARD_COURT.y, YARD_COURT.w, YARD_COURT.h);
  piece('g:limo', 'Black limousine', site.road[site.road.length - 1].x, site.road[site.road.length - 1].y, 2, 2);
  if (!groundOnly && !asPieces) {
  for (const car of cars) {
    shadow(X(car.x) + car.c.width / 2 + 3, Y(car.y) + 11, car.c.width / 2, 4, 0.35);
    if (car.flip) {
      ctx.save();
      ctx.translate(X(car.x + 3.4), Y(car.y));
      ctx.scale(-1, 1);
      ctx.drawImage(car.c, 0, 0);
      ctx.restore();
    } else ctx.drawImage(car.c, X(car.x), Y(car.y));
  }
  // A black sedan waiting at the entrance.
  const endP = site.road[site.road.length - 1];
  const limo = sprite('veh_limo_black_front');
  if (limo) {
    // The Director's black limousine, facing down the drive.
    const k = 34 / limo.width;
    shadow(X(endP.x + 1.2), Y(endP.y + 2.6) + 8, 16, 5, 0.4);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(limo, X(endP.x + 1.2) - 17, Y(endP.y + 1.8) - 20, 34, Math.round(limo.height * k));
    ctx.restore();
  } else {
  const sedan = makeCar('#101214', 30, 99);
  shadow(X(endP.x) + 18, Y(endP.y + 2.6) + 10, 15, 4, 0.4);
  ctx.save();
  ctx.translate(X(endP.x + 1.2), Y(endP.y + 1.8));
  ctx.rotate(-Math.PI / 2);
  ctx.drawImage(sedan, -15, -6);
  ctx.restore();
  }

  }

  // ---- 6. Helipad.
  const hp = site.helipad;
  piece('g:helipad', 'Helipad', hp.x - hp.r, hp.y - hp.r, hp.r * 2, hp.r * 2);
  if (!asPieces) {
  ctx.strokeStyle = 'rgba(230,226,210,0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(X(hp.x), Y(hp.y), hp.r * T - 3, 0, Math.PI * 2);
  ctx.stroke();
  const hx = X(hp.x);
  const hy = Y(hp.y);
  P(ctx, hx - 12, hy - 14, 5, 28, '#e6e2d4');
  P(ctx, hx + 7, hy - 14, 5, 28, '#e6e2d4');
  P(ctx, hx - 7, hy - 2, 14, 5, '#e6e2d4');
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
    const lx = X(hp.x + Math.cos(a) * hp.r);
    const ly = Y(hp.y + Math.sin(a) * hp.r);
    P(ctx, lx - 1, ly - 1, 3, 3, '#2a2c2a');
    const col = a % (Math.PI / 2) === 0 ? PAL.phosphor : '#ffffff';
    P(ctx, lx, ly, 1, 1, col);
    P(nctx, lx - 1, ly - 1, 3, 3, col);
  }
  }

  if (!groundOnly) {
  // ---- 7. Building shadow (sun and moon from the north-west) and hedge shadows.
  const bmask = canvas(floor.width * T, floor.height * T);
  const bm = bmask.getContext('2d')!;
  const hmask = canvas(floor.width * T, floor.height * T);
  const hm = hmask.getContext('2d')!;
  for (let y = 0; y < floor.height; y++)
    for (let x = 0; x < floor.width; x++) {
      if (isBuilding(x, y)) bm.fillRect(x * T, y * T, T, T);
      else if (gridTile(x, y) === TILE.WALL) hm.fillRect(x * T, y * T, T, T);
    }
  ctx.globalAlpha = 0.5;
  ctx.drawImage(bmask, X(0) + 10, Y(0) + 14);
  ctx.globalAlpha = 0.22;
  ctx.drawImage(bmask, X(0) + 18, Y(0) + 24);
  ctx.globalAlpha = 0.35;
  ctx.drawImage(hmask, X(0) + 3, Y(0) + 4);
  ctx.globalAlpha = 1;

  // ---- 8. Plaza: entrance canopy, planters, bollards and a dark granite marker.
  const pl = site.plaza;
  const en = site.entrance;
  piece('g:canopy', 'Entrance canopy', en.x, en.y, en.w, en.h);
  piece('g:marker', 'Granite marker', pl.x - 6, pl.y + 6, 4, 1);
  piece('g:planter', 'Planter bed', pl.x + 1, pl.y + 1, 2, 2);
  piece('g:planter', 'Planter bed', pl.x + pl.w - 3, pl.y + 1, 2, 2);
  for (const ob of site.outbuildings) piece(`g:${ob.kind}`, ob.name, ob.rect.x, ob.rect.y, ob.rect.w, ob.rect.h);
  if (!asPieces) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(X(en.x) + 6, Y(en.y) + 8, en.w * T, en.h * T);
  P(ctx, X(en.x), Y(en.y), en.w * T, en.h * T, '#1a2226');
  for (let i = 0; i < en.h * T; i += 6) P(ctx, X(en.x), Y(en.y) + i, en.w * T, 1, '#4a5458');
  P(ctx, X(en.x), Y(en.y), 1, en.h * T, '#6a7478');
  P(ctx, X(en.x), Y(en.y), en.w * T, 1, '#8a9498');
  P(nctx, X(en.x) + 2, Y(en.y) + 2, en.w * T - 4, en.h * T - 4, 'rgba(255,214,150,0.18)');
  }
  for (let y = pl.y + 1; y < pl.y + pl.h - 1; y += 2) {
    P(ctx, X(pl.x + 0.4), Y(y), 3, 3, '#3a3c3a');
    P(ctx, X(pl.x + 0.4), Y(y), 3, 1, '#7a7c78');
  }
  if (!asPieces) {
  const mk = { x: pl.x - 6, y: pl.y + 6 };
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fillRect(X(mk.x) + 4, Y(mk.y) + 6, 4 * T, 12);
  P(ctx, X(mk.x), Y(mk.y), 4 * T, 12, '#141516');
  P(ctx, X(mk.x), Y(mk.y), 4 * T, 1, '#3a3c3e');
  P(ctx, X(mk.x) + 6, Y(mk.y) + 5, 4 * T - 12, 1, PAL.brass);
  for (const [x, y] of [
    [pl.x + 1, pl.y + 1],
    [pl.x + pl.w - 3, pl.y + 1],
  ]) {
    P(ctx, X(x), Y(y), 32, 20, '#6a6862');
    P(ctx, X(x) + 1, Y(y) + 1, 30, 14, '#3a2e22');
    for (let i = 0; i < 26; i++) ctx.drawImage(bushSprites[i % bushSprites.length], X(x) + 2 + ((i * 7) % 24), Y(y) + 1 + ((i * 3) % 8));
  }
  }

  // ---- 9b. Outbuildings, seen as roofs: parapets, gravel, plant, skylights.
  for (const ob of asPieces ? [] : site.outbuildings) {
    const x = X(ob.rect.x);
    const y = Y(ob.rect.y);
    const w = ob.rect.w * T;
    const h = ob.rect.h * T;
    ctx.fillStyle = 'rgba(4,8,6,0.5)';
    ctx.fillRect(x + 10, y + 14, w, h);
    ctx.fillStyle = 'rgba(4,8,6,0.22)';
    ctx.fillRect(x + 18, y + 24, w, h);
    if (ob.kind === 'mast') {
      // Lattice mast with a dish, guy wires to the corners.
      ctx.strokeStyle = 'rgba(150,154,150,0.6)';
      ctx.lineWidth = 1;
      for (const [gx, gy] of [[0, 0], [w, 0], [0, h], [w, h]]) {
        ctx.beginPath();
        ctx.moveTo(x + w / 2, y + h / 2);
        ctx.lineTo(x + gx, y + gy);
        ctx.stroke();
      }
      P(ctx, x + w / 2 - 5, y + h / 2 - 5, 10, 10, '#4a4c48');
      for (let i = 0; i < 10; i += 2) P(ctx, x + w / 2 - 5 + i, y + h / 2 - 5, 1, 10, '#8a8e88');
      ctx.fillStyle = '#c8cac4';
      ctx.beginPath();
      ctx.ellipse(x + w / 2 + 8, y + h / 2 - 8, 9, 7, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9a9c96';
      ctx.beginPath();
      ctx.ellipse(x + w / 2 + 9, y + h / 2 - 7, 6, 4, -0.5, 0, Math.PI * 2);
      ctx.fill();
      P(ctx, x + w / 2, y + h / 2 - 1, 2, 2, PAL.redHi);
      P(nctx, x + w / 2 - 1, y + h / 2 - 2, 4, 4, PAL.redHi);
      continue;
    }
    if (ob.kind === 'greenhouse') {
      P(ctx, x, y, w, h, '#5a6a64');
      for (let yy = 1; yy < h - 1; yy++)
        for (let xx = 1; xx < w - 1; xx++) {
          const pane = (xx % 12 === 0) || (yy % 8 === 0);
          const plant = vnoise(xx, yy, 4, 3) > 0.45;
          const refl = ((xx - yy * 2) % 31 + 31) % 31 < 3;
          P(ctx, x + xx, y + yy, 1, 1, pane ? '#9aa8a2' : refl ? '#c4dcd8' : plant ? '#4a7a4a' : '#6a8c7c');
        }
      P(ctx, x, y + h / 2 - 1, w, 2, '#c8d4d0');
      P(nctx, x + 2, y + 2, w - 4, h - 4, 'rgba(200,255,220,0.12)');
      continue;
    }
    // Flat concrete roof with parapet.
    P(ctx, x, y, w, h, '#4c4c48');
    P(ctx, x + 1, y + 1, w - 2, h - 2, '#8a8882');
    for (let yy = 3; yy < h - 3; yy++)
      for (let xx = 3; xx < w - 3; xx++) {
        const n = hash(x + xx, y + yy, 61);
        P(ctx, x + xx, y + yy, 1, 1, n > 0.7 ? '#5e5e58' : n > 0.3 ? '#55554f' : '#4c4c46');
      }
    P(ctx, x + 3, y + 3, w - 6, 1, '#3a3a36');
    if (ob.kind === 'annex') {
      // Long skylight bands over the laboratories below.
      for (let yy = 12; yy < h - 14; yy += 22) {
        P(ctx, x + 10, y + yy, w - 20, 8, '#1a242a');
        for (let xx = x + 10; xx < x + w - 10; xx += 6) P(ctx, xx, y + yy, 1, 8, '#4a5a60');
        P(ctx, x + 10, y + yy, w - 20, 1, '#7a8a90');
        P(nctx, x + 10, y + yy + 1, w - 20, 7, 'rgba(160,220,255,0.35)');
      }
      for (let i = 0; i < 3; i++) {
        P(ctx, x + w - 26, y + h - 30 + i * 9, 16, 7, '#6a6a64');
        P(ctx, x + w - 25, y + h - 29 + i * 9, 6, 5, '#2a2a28');
        P(ctx, x + w - 17, y + h - 29 + i * 9, 6, 5, '#2a2a28');
      }
    } else {
      // Utility plant: generator stacks and cooling fans.
      for (const [cx, cy] of [[22, 20], [46, 20]]) {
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
        P(ctx, fx, y + h - 34, 12, 12, '#5a5a54');
        ctx.strokeStyle = '#2a2a28';
        ctx.beginPath();
        ctx.arc(fx + 6, y + h - 28, 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      P(ctx, x + 6, y + h - 14, w - 12, 4, '#c9a23a');
      for (let i = 0; i < w - 12; i += 6) P(ctx, x + 6 + i, y + h - 14, 3, 4, '#1a1a17');
      P(nctx, x + w - 8, y + 4, 3, 3, PAL.redHi);
    }
  }

  }

  // ---- 10. Forest, ornamental trees, bushes and rocks (sorted by depth).
  type Sprite = { x: number; y: number; img: HTMLCanvasElement; shadowW: number };
  const sprites: Sprite[] = [];
  const pines: HTMLCanvasElement[] = [];
  for (let p = 0; p < PINE_PALETTES.length; p++) for (const sz of [16, 20, 24, 28, 34]) pines.push(makePine(sz, PINE_PALETTES[p], p * 31 + sz));
  const broad = [0, 1, 2].flatMap((p) => [20, 26].map((sz) => makeBroadleaf(sz, BROADLEAF[p], p * 7 + sz)));
  const kindOf = new Map<HTMLCanvasElement, string>();
  pines.forEach((c, i) => kindOf.set(c, `pine:${i % 5}:${Math.floor(i / 5)}`));
  broad.forEach((c, i) => kindOf.set(c, `broad:${i}`));
  bushSprites.forEach((c) => kindOf.set(c, 'bush'));
  rockSprites.forEach((c) => kindOf.set(c, 'rock'));
  // Dense, mixed forest: tight spacing so the canopy closes over the forest floor. With the
  // licensed tree art (big, detailed crowns) the trees stand further apart.
  const lic = hasLicensed();
  const step = lic ? 1.75 : 0.92;
  /** A licensed tree, darkened by a random amount so the forest has depth (null without the atlas). */
  const licTree = (kind: 'pine' | 'leaf' | 'moss', r: number, size: 'l' | 'm' | 's'): HTMLCanvasElement | null => {
    // Always a little darker than the source art, to sit in the facility's night-leaning palette.
    const shade = r < 0.3 ? 0.14 : r < 0.65 ? 0.26 : 0.38;
    return tinted(`tree_${kind}_${size}`, '#0a1a14', shade);
  };
  const gridRect: Rect = { x: -2, y: -2, w: floor.width + 4, h: floor.height + 4 };
  for (let gy = B.y; gy < B.y + B.h; gy += step)
    for (let gx = B.x; gx < B.x + B.w; gx += step) {
      const r1 = hash(Math.round(gx * 10), Math.round(gy * 10), 1);
      const r2 = hash(Math.round(gx * 10), Math.round(gy * 10), 2);
      const r3 = hash(Math.round(gx * 10), Math.round(gy * 10), 3);
      const x = gx + (r1 - 0.5) * step * 0.9;
      const y = gy + (r2 - 0.5) * step * 0.9;
      const m = matAt(x, y);
      const insideOuter = inRect(of, x, y);
      if (m === M.LAWN || (inRect(iz, x, y) && m !== M.FOREST && m !== M.MEADOW)) {
        // Landscaped lawn: sparse specimen trees in loose groups, clear of everything built.
        if (m !== M.LAWN || inRect(gridRect, x, y, 2) || distToOutline(iz, x, y) < 3) continue;
        if (inRect(site.parking, x, y, 3) || inRect(site.plaza, x, y, 3) || Math.hypot(x - hp.x, y - hp.y) < hp.r + 4) continue;
        if (site.outbuildings.some((b) => inRect(b.rect, x, y, 3))) continue;
        if (vnoise(x, y, 7, 44) > 0.6 && r3 < (lic ? 0.25 : 0.42)) {
          const kind = r2 < 0.85 ? 'leaf' : 'moss';
          const size = r1 < 0.3 ? 's' : 'm';
          const bi = [0, 1, 4, 5, 0, 5][Math.floor(r1 * 6)];
          piece(lic ? `g:tree:${kind}:${size}:${r1 < 0.3 ? 0 : r1 < 0.65 ? 1 : 2}` : `g:broad:${bi}`, 'Tree', x - 1, y, 2, 1);
          if (asPieces) continue;
          const t = lic ? licTree(kind, r1, size) : null;
          sprites.push(t ? { x, y, img: t, shadowW: 0 } : { x, y, img: broad[bi], shadowW: 10 });
        }
        continue;
      }
      if (m !== M.FOREST && m !== M.MEADOW) continue;
      const dOuter = distToOutline(of, x, y);
      const dInner = distToOutline(iz, x, y);
      if (dOuter < 1.8) continue;
      void dInner;
      const dens = insideOuter ? 0.72 + vnoise(x, y, 6, 8) * 0.26 : 0.9 + vnoise(x, y, 8, 9) * 0.1;
      const p = m === M.MEADOW ? 0.1 : dens;
      if (r3 > p) {
        // Undergrowth fills the gaps: shrubs and ferns under the canopy.
        if (lic && r3 > 0.97) {
          const dw = sprite(`deadwood_${1 + Math.floor(r1 * 7)}`);
          if (dw) sprites.push({ x, y, img: dw, shadowW: 0 });
        } else if (r3 < p + 0.22) sprites.push({ x, y, img: bushSprites[[1, 2, 4, 5][Math.floor(r1 * 4)]], shadowW: 4 });
        else if (r3 > 0.985) sprites.push({ x, y, img: rockSprites[Math.floor(r2 * rockSprites.length)], shadowW: 4 });
        continue;
      }
      const big = insideOuter ? 0.15 + r1 * 0.85 : 0.35 + r1 * 0.65;
      if (lic) {
        // Licensed art: pines with stands of broadleaf and mossy old trees, big ones further out.
        const v = vnoise(x, y, 11, 31);
        const kind = v > 0.62 ? (r2 < 0.6 ? 'leaf' : 'moss') : v > 0.5 && r2 < 0.3 ? 'moss' : 'pine';
        const size = big > 0.7 ? 'l' : big > 0.35 ? 'm' : 's';
        const t = licTree(kind, hash(Math.round(x * 7), Math.round(y * 7), 5), size);
        if (t) {
          sprites.push({ x, y, img: t, shadowW: 0 });
          continue;
        }
      }
      // Stands of broadleaf trees break up the pines, so the forest reads lush rather than planted.
      if (vnoise(x, y, 11, 31) > 0.58 && r2 < 0.75) {
        sprites.push({ x, y, img: broad[[0, 1, 4, 5, 1, 5, 0, 4, 1, 5][Math.floor(r1 * 10)]], shadowW: 12 });
        continue;
      }
      const sizeIdx = Math.min(4, Math.floor(big * 5));
      const pal = Math.floor(vnoise(x, y, 14, 12) * 2.99);
      sprites.push({ x, y, img: pines[pal * 5 + sizeIdx], shadowW: [6, 8, 10, 12, 15][sizeIdx] });
    }
  // An allée of broadleaf trees lines the drive across the cleared grounds.
  along(feats.road, 3.4).forEach(({ p, n }, i) => {
    for (const side of [-1, 1]) {
      const x = p.x + 0.5 + n.x * side * (site.roadWidth / 2 + 2.4);
      const y = p.y + 0.5 + n.y * side * (site.roadWidth / 2 + 2.4);
      if (!inRect(iz, x, y, -5) || inRect(gridRect, x, y, 1) || inRect(site.parking, x, y, 2) || inRect(site.plaza, x, y, 2) || matAt(x, y) !== M.LAWN) continue;
      const hr = hash(i, 3);
      piece(lic ? `g:tree:leaf:m:${hr < 0.3 ? 0 : hr < 0.65 ? 1 : 2}` : `g:broad:${4 + (i % 2)}`, 'Tree', x - 1, y, 2, 1);
      if (asPieces) continue;
      const t = lic ? licTree('leaf', hr, 'm') : null;
      sprites.push(t ? { x, y, img: t, shadowW: 0 } : { x, y, img: broad[4 + (i % 2)], shadowW: 10 });
    }
  });

  // Reeds and lily pads at the pond edge.
  for (let a = 0; a < Math.PI * 2; a += 0.09) {
    const r = 1.02 + hash(Math.round(a * 100), 4) * 0.18;
    const x = pond.x + Math.cos(a) * pond.rx * r;
    const y = pond.y + Math.sin(a) * pond.ry * r;
    if (hash(Math.round(a * 100), 5) > 0.45) for (let i = 0; i < 4; i++) P(ctx, X(x) + i * 2 - 3, Y(y) - 5 + (i % 2), 1, 5 + (i % 2), i % 2 ? '#3a5a2a' : '#4c6e34');
  }
  for (let i = 0; i < 14; i++) {
    const a = hash(i, 8) * Math.PI * 2;
    const rr = 0.5 + hash(i, 9) * 0.4;
    const x = X(pond.x + Math.cos(a) * pond.rx * rr);
    const y = Y(pond.y + Math.sin(a) * pond.ry * rr);
    P(ctx, x, y, 4, 3, '#3e6a34');
    P(ctx, x + 1, y, 1, 1, '#5a8a44');
  }
  // A small timber jetty on the west shore.
  piece('g:jetty', 'Timber jetty', pond.x - pond.rx - 1, pond.y - 0.4, 2, 1);
  if (!asPieces) for (let i = 0; i < 4; i++) P(ctx, X(pond.x - pond.rx - 1) + i * 6, Y(pond.y) - 6, 5, 12, i % 2 ? '#6a4a2e' : '#5a3e26');

  sprites.sort((a, b) => a.y - b.y);
  if (!groundOnly) for (const s of sprites) if (s.shadowW > 0) shadow(X(s.x) + s.shadowW * 0.6, Y(s.y) + 2, s.shadowW, s.shadowW * 0.42, 0.34);
  if (!groundOnly) for (const s of sprites) ctx.drawImage(s.img, X(s.x) - (s.img.width >> 1), Y(s.y) - s.img.height + 3);

  if (!groundOnly) {
  // ---- 11. Fences, gates and signs.
  const gateHalf = site.roadWidth / 2 + 0.9;
  const fenceH = (x0: number, x1: number, y: number, barbed: boolean, gates: number[]) => {
    const py = Y(y);
    for (let x = X(x0); x <= X(x1); x++) {
      const tx = (x + OX) / T;
      if (gates.some((g) => Math.abs(tx - g) < gateHalf)) continue;
      // Shadow, chain-link mesh, top rail.
      P(ctx, x + 2, py + 1, 1, 2, 'rgba(0,0,0,0.3)');
      for (let yy = py - 8; yy < py; yy++) if ((x + yy) % 3 === 0 || (x - yy) % 3 === 0) P(ctx, x, yy, 1, 1, 'rgba(150,156,152,0.55)');
      P(ctx, x, py - 9, 1, 1, '#a8aca4');
      if (barbed && x % 3 === 0) P(ctx, x, py - 11 + (x % 2), 1, 1, '#8a8e88');
      if (x % 10 === 0) {
        P(ctx, x, py - 10, 2, 11, '#3a3c3a');
        P(ctx, x, py - 10, 1, 11, '#6a6e68');
      }
    }
  };
  const fenceV = (x: number, y0: number, y1: number, barbed: boolean) => {
    const pxx = X(x);
    for (let y = Y(y0); y <= Y(y1); y++) {
      P(ctx, pxx + 1, y + 2, 1, 1, 'rgba(0,0,0,0.3)');
      P(ctx, pxx, y, 1, 1, (y & 1) ? '#8a8e88' : '#6a6e68');
      if (barbed && y % 3 === 0) P(ctx, pxx - 1, y, 1, 1, '#7a7e78');
      if (y % 10 === 0) P(ctx, pxx - 1, y - 1, 3, 3, '#3a3c3a');
    }
  };
  const fenceRect = (r: Rect, barbed: boolean, bottomGate: number) => {
    fenceH(r.x, r.x + r.w, r.y, barbed, []);
    fenceV(r.x, r.y, r.y + r.h, barbed);
    fenceV(r.x + r.w, r.y, r.y + r.h, barbed);
    fenceH(r.x, r.x + r.w, r.y + r.h, barbed, [bottomGate]);
  };
  fenceRect(of, true, feats.outerGateX);
  const gate = (gx: number, gy: number) => {
    const x0 = X(gx - gateHalf);
    const x1 = X(gx + gateHalf);
    const y = Y(gy);
    for (const x of [x0, x1]) {
      P(ctx, x - 2, y - 16, 5, 18, '#2a2c2a');
      P(ctx, x - 2, y - 16, 2, 18, '#5a5e58');
      P(ctx, x - 1, y - 18, 3, 2, '#1a1a18');
      P(ctx, x, y - 17, 1, 1, PAL.redHi);
      P(nctx, x - 1, y - 18, 3, 3, PAL.redHi);
    }
    // Boom barrier, down, in red and white bands.
    for (let x = x0 + 3; x < x0 + (x1 - x0) * 0.8; x++) P(ctx, x, y - 6, 1, 2, Math.floor((x - x0) / 5) % 2 ? '#e8e2d0' : '#b8281c');
    P(ctx, x0 + 3, y - 4, (x1 - x0) * 0.8 - 3, 1, 'rgba(0,0,0,0.35)');
    // Stop line.
    P(ctx, x0 + 4, y + 6, x1 - x0 - 8, 2, 'rgba(230,226,210,0.6)');
  };
  gate(feats.outerGateX, of.y + of.h);
  const sign = (tx: number, ty: number) => {
    piece('g:sign', 'Warning sign', tx, ty - 0.4, 1, 1);
    if (asPieces) return;
    const x = X(tx);
    const y = Y(ty);
    P(ctx, x + 3, y, 1, 8, '#2a2a28');
    P(ctx, x, y - 6, 9, 7, '#e8e2d0');
    P(ctx, x, y - 6, 9, 2, '#b8281c');
    P(ctx, x + 1, y - 3, 7, 1, '#3a3a34');
    P(ctx, x + 1, y - 1, 5, 1, '#6a6a5e');
    P(ctx, x + 4, y + 1, 4, 1, 'rgba(0,0,0,0.3)');
  };
  for (let x = of.x + 10; x < of.x + of.w - 4; x += 26) sign(x, of.y + of.h + 1.2);
  for (let x = of.x + 14; x < of.x + of.w - 4; x += 30) sign(x, of.y - 0.6);
  sign(feats.outerGateX - gateHalf - 2.5, of.y + of.h + 2.2);
  sign(feats.outerGateX + gateHalf + 1.5, of.y + of.h + 2.2);

  // ---- 12. Guard towers, gatehouse and checkpoint booth.
  for (const t of site.towers) piece('g:tower', 'Guard tower', t.x, t.y, 2, 2);
  for (const b of site.booths) piece('g:booth', 'Gatehouse', b.x, b.y, 2, 2);
  for (const t of asPieces ? [] : site.towers) {
    const x = X(t.x);
    const y = Y(t.y);
    ctx.fillStyle = 'rgba(4,8,6,0.35)';
    ctx.beginPath();
    ctx.moveTo(x + 4, y + 30);
    ctx.lineTo(x + 28, y + 30);
    ctx.lineTo(x + 52, y + 58);
    ctx.lineTo(x + 30, y + 60);
    ctx.fill();
    for (const lx of [x + 4, x + 26]) {
      P(ctx, lx, y + 4, 2, 28, '#2e302c');
      P(ctx, lx, y + 4, 1, 28, '#5a5e58');
    }
    for (let i = 0; i < 4; i++) P(ctx, x + 5, y + 10 + i * 6, 22, 1, '#3a3c38');
    P(ctx, x - 1, y - 14, 34, 20, '#4a4c46');
    P(ctx, x, y - 13, 32, 18, '#6a6c64');
    P(ctx, x + 1, y - 9, 30, 7, '#141a1e');
    P(ctx, x + 2, y - 8, 4, 2, '#4a6a78');
    P(nctx, x + 2, y - 9, 28, 7, 'rgba(255,200,120,0.5)');
    P(ctx, x - 3, y - 18, 38, 5, '#2a2c28');
    P(ctx, x - 3, y - 18, 38, 1, '#5a5c56');
    P(ctx, x + 13, y - 22, 6, 4, '#1a1a18');
    P(ctx, x + 14, y - 21, 4, 2, '#e8e8e0');
    P(nctx, x + 13, y - 22, 6, 4, '#ffffff');
  }
  for (const b of asPieces ? [] : site.booths) {
    const x = X(b.x);
    const y = Y(b.y);
    ctx.fillStyle = 'rgba(4,8,6,0.4)';
    ctx.fillRect(x + 6, y + 8, 32, 26);
    P(ctx, x, y, 32, 28, '#5a5a54');
    P(ctx, x + 1, y + 1, 30, 26, '#8a8880');
    P(ctx, x + 2, y + 10, 28, 8, '#141a1e');
    P(ctx, x + 4, y + 11, 6, 2, '#4a6a78');
    P(nctx, x + 2, y + 10, 28, 8, 'rgba(255,210,140,0.55)');
    P(ctx, x - 2, y - 2, 36, 4, '#2a2c28');
    P(ctx, x - 2, y - 2, 36, 1, '#5a5c56');
    P(ctx, x + 12, y + 18, 8, 10, '#2a2e2c');
  }

  // ---- 13. Lamps (poles drawn here; the light itself comes from the lighting pass).
  for (const l of feats.lamps) piece(`g:lamp:${l.kind}`, l.kind === 'flood' ? 'Floodlight' : l.kind === 'road' ? 'Road lamp' : 'Path lamp', l.x - 0.5, l.y - 0.5, 1, 1);
  for (const l of asPieces ? [] : feats.lamps) {
    const x = X(l.x);
    const y = Y(l.y);
    const tall = l.kind === 'flood' ? 22 : l.kind === 'road' ? 18 : 5;
    ctx.fillStyle = 'rgba(4,8,6,0.3)';
    ctx.fillRect(x + 2, y + 1, Math.round(tall * 0.7), 2);
    P(ctx, x - 1, y - 1, 3, 3, '#1e1e1c');
    P(ctx, x, y - tall, 1, tall, '#3a3c38');
    if (l.kind === 'flood') {
      P(ctx, x - 3, y - tall - 2, 7, 3, '#1e1e1c');
      P(ctx, x - 2, y - tall - 1, 5, 1, '#e8ecf0');
      P(nctx, x - 3, y - tall - 2, 7, 3, '#f0f4ff');
    } else if (l.kind === 'road') {
      P(ctx, x - 1, y - tall - 1, 5, 2, '#1e1e1c');
      P(ctx, x, y - tall, 3, 1, PAL.amberHi);
      P(nctx, x - 1, y - tall - 1, 5, 2, PAL.amberHi);
    } else {
      P(ctx, x - 1, y - tall - 1, 3, 2, '#2a2a28');
      P(nctx, x - 1, y - tall - 1, 3, 2, PAL.amberHi);
    }
  }

  }

  const out: SiteLayers = {
    base,
    night: nightC,
    x: B.x,
    y: B.y,
    trees: sprites.map((sp) => ({ x: sp.x, y: sp.y, kind: kindOf.get(sp.img) ?? 'bush' })),
    cars: cars.map((c) => ({ x: c.x, y: c.y, color: c.color, along: 'x' as const })),
    pieces,
  };
  cache.set(floor, out);
  return out;
}

let bushCache: HTMLCanvasElement[] | null = null;
let rockCache: HTMLCanvasElement[] | null = null;

/** Small sprites are made on first use, so importing this module never touches the DOM. */
export function bushes(): HTMLCanvasElement[] {
  return (bushCache ??= Array.from({ length: 6 }, (_, i) => makeBush(i * 17, i % 3 === 0)));
}

export function rocks(): HTMLCanvasElement[] {
  return (rockCache ??= Array.from({ length: 3 }, (_, i) => {
    const c = canvas(10, 8);
    const ctx = c.getContext('2d')!;
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 10; x++) {
        const d = Math.hypot((x - 4.5) / 4.8, (y - 4) / 3.8) + (hash(x, y, i) - 0.5) * 0.15;
        if (d > 1) continue;
        ctx.fillStyle = d > 0.8 ? OUTLINE : x + y < 6 ? '#a8b4c0' : x + y < 10 ? '#6a7a8e' : '#46546a';
        ctx.fillRect(x, y, 1, 1);
      }
    return c;
  }));
}

// ---------------------------------------------------------------- open ground (maps built from scratch)

const openCache = new WeakMap<FacilityFloor, SiteLayers>();

/** Open grass to the edge of the map, then a lush forest ring. Everything else is built by the Director. */
function paintOpenSite(floor: FacilityFloor, site: SitePlan, groundOnly: boolean): SiteLayers {
  const hit = openCache.get(floor);
  if (hit && !groundOnly) return hit;
  // The scene fills open maps with the 32 px grass tile; nothing is painted around them.
  if (!groundOnly) {
    const out: SiteLayers = { base: canvas(1, 1), night: canvas(1, 1), x: site.bounds.x, y: site.bounds.y, trees: [], cars: [], pieces: [] };
    openCache.set(floor, out);
    return out;
  }
  const B = site.bounds;
  const W = B.w * T;
  const H = B.h * T;
  const OX = B.x * T;
  const OY = B.y * T;
  const base = canvas(W, H);
  const ctx = base.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const set = (i: number, hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    d[i] = n >> 16;
    d[i + 1] = (n >> 8) & 255;
    d[i + 2] = n & 255;
    d[i + 3] = 255;
  };
  const gw = floor.width;
  const gh = floor.height;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const X = x + OX;
      const Y = y + OY;
      const tx = X / T;
      const ty = Y / T;
      // Forest floor beyond the cleared ground, lawn inside (same greens as the building's grass).
      const out = Math.max(-tx, tx - gw, -ty, ty - gh);
      const r = hash(X, Y, 1);
      const i = (y * W + x) * 4;
      if (out > 2 + vnoise(tx, ty, 6, 3) * 4) set(i, r < 0.1 ? '#2c4a24' : r > 0.96 ? '#456c34' : vnoise(X >> 2, Y >> 2, 3, 5) < 0.3 ? '#2f5226' : '#34582a');
      else set(i, r < 0.06 ? '#5f9c3f' : r > 0.985 ? '#a6d872' : hash(X >> 2, Y >> 2, 2) < 0.12 && (X + Y) % 3 === 0 ? '#69a646' : '#79b752');
    }
  ctx.putImageData(img, 0, 0);
  // The forest: licensed trees (or painted pines) packed beyond the clearing, back to front.
  const lic = hasLicensed();
  const step = lic ? 1.75 : 0.92;
  const trees: { x: number; y: number; img: HTMLCanvasElement }[] = [];
  const pines: HTMLCanvasElement[] = [];
  for (let p = 0; p < PINE_PALETTES.length; p++) for (const sz of [20, 24, 28, 34]) pines.push(makePine(sz, PINE_PALETTES[p], p * 31 + sz));
  for (let gy = B.y; gy < B.y + B.h; gy += step)
    for (let gx = B.x; gx < B.x + B.w; gx += step) {
      const r1 = hash(Math.round(gx * 10), Math.round(gy * 10), 1);
      const r2 = hash(Math.round(gx * 10), Math.round(gy * 10), 2);
      const x = gx + (r1 - 0.5) * step * 0.9;
      const y = gy + (r2 - 0.5) * step * 0.9;
      const out = Math.max(-x, x - gw, -y, y - gh);
      if (out < 3 + vnoise(x, y, 6, 3) * 4) continue;
      if (hash(Math.round(x * 7), Math.round(y * 7), 9) > 0.86) continue;
      const v = vnoise(x, y, 11, 31);
      const kind = v > 0.62 ? (r2 < 0.6 ? 'leaf' : 'moss') : 'pine';
      const size = r1 > 0.7 ? 'l' : r1 > 0.35 ? 'm' : 's';
      const t = lic ? tinted(`tree_${kind}_${size}`, '#0a1a14', r2 < 0.3 ? 0.14 : r2 < 0.65 ? 0.26 : 0.38) : null;
      trees.push({ x, y, img: t ?? pines[Math.floor(r1 * pines.length) % pines.length] });
    }
  if (!groundOnly) {
    trees.sort((a, b) => a.y - b.y);
    for (const t of trees) ctx.drawImage(t.img, Math.round(t.x * T - OX) - (t.img.width >> 1), Math.round(t.y * T - OY) - t.img.height + 3);
  }
  const out: SiteLayers = { base, night: canvas(W, H), x: B.x, y: B.y, trees: [], cars: [], pieces: [] };
  if (!groundOnly) openCache.set(floor, out);
  return out;
}
