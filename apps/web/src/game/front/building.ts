/**
 * The building in the front-facing style: floors, walls, wall fixtures and the exterior (roof and
 * facades), painted once into large canvases.
 *
 * Walls are one tile thick. A wall with floor below it shows its front face (the back wall of the
 * room below, with its windows, screens and posters); every other wall shows only its top. Both
 * carry a dark outline where they meet the floor, and the floor under a back wall is shaded, so the
 * rooms read cleanly at any zoom.
 */
import { TILE, YARD_COURT, type Facility, type FacilityFloor, type RoomTheme } from '@institute/shared';
import { hexToRgb, shade } from '../art/palette';
import { PixelBuffer, type RGB } from '../art/pixelBuffer';
import { FACE_DROP, FACE_H, ROOF_H, T, tileAtF, walkable } from './front';
void FACE_H;
import { canvas, dk, h2, lt, OUT, Spr } from './paint';

const rgbCache = new Map<string, RGB>();
const C = (hex: string): RGB => {
  let c = rgbCache.get(hex);
  if (!c) rgbCache.set(hex, (c = hexToRgb(hex)));
  return c;
};

// ---------------------------------------------------------------- floors

type FloorKind = 'wood' | 'walnut' | 'lab' | 'navy' | 'steel' | 'checker' | 'carpet-red' | 'carpet-teal' | 'concrete' | 'gym' | 'hall' | 'clinic' | 'padded' | 'grass' | 'paving' | 'gravel';

const FLOOR_OF: Record<RoomTheme, FloorKind> = {
  security: 'steel',
  command: 'walnut',
  observation: 'navy',
  interview: 'concrete',
  'memory-lab': 'lab',
  'simulation-lab': 'navy',
  isolation: 'padded',
  medical: 'clinic',
  residential: 'wood',
  cafeteria: 'checker',
  archive: 'walnut',
  hallway: 'hall',
  courtyard: 'paving',
  yard: 'grass',
  garden: 'grass',
  lecture: 'carpet-red',
  library: 'wood',
  training: 'gym',
  experiment: 'lab',
  quarters: 'carpet-teal',
};

/** Colour of a floor pixel at world pixel (X, Y). */
function floorPx(kind: FloorKind, X: number, Y: number): RGB {
  const u = X & 15;
  const v = Y & 15;
  const tx = X >> 4;
  const ty = Y >> 4;
  switch (kind) {
    case 'wood':
    case 'walnut': {
      // Planks 4 px tall, ends staggered per row.
      const [base, seam, hi, alt] = kind === 'wood' ? ['#d1a16a', '#9c6c3e', '#e2b984', '#c5945f'] : ['#9a6440', '#5e3a22', '#b07a50', '#8c5838'];
      const row = Y >> 2;
      const len = 28 + Math.floor(h2(row, 0, 5) * 20);
      const off = Math.floor(h2(row, 1, 5) * len);
      const xi = (X + off) % len;
      const plank = Math.floor((X + off) / len);
      if ((Y & 3) === 3 || xi === 0) return C(seam);
      if ((Y & 3) === 0) return C(hi);
      return C(h2(plank, row, 9) < 0.35 ? alt : base);
    }
    case 'lab':
      // Blue-grey sci-fi tiles: a lit bevel, a dark grout line, a rivet in the middle.
      if (u === 15 || v === 15) return C('#1f3044');
      if (u === 0 || v === 0) return C('#6f8eaa');
      if (u === 14 || v === 14) return C('#3a5470');
      if (u === 7 && v === 7) return C('#36506a');
      return C((tx + ty) % 2 ? '#4a6886' : '#4d6b8a');
    case 'steel':
      if (u === 15 || v === 15) return C('#1f2a38');
      if (u === 0 || v === 0) return C('#6f8396');
      if (u === 14 || v === 14) return C('#3a4858');
      return C(h2(tx, ty, 3) < 0.3 ? '#4f5f72' : '#536477');
    case 'navy':
      if (u === 15 || v === 15) return C('#141d2c');
      if (u === 0 || v === 0) return C('#46607f');
      if (u === 14 || v === 14) return C('#24344c');
      if ((u === 7 || u === 8) && (v === 7 || v === 8)) return C('#3a5272');
      return C('#2f4462');
    case 'checker': {
      const a = ((X >> 3) + (Y >> 3)) % 2 === 0;
      if ((X & 7) === 7 || (Y & 7) === 7) return C(a ? '#d8ccaa' : '#76965f');
      return C(a ? '#f1e6c6' : '#88aa70');
    }
    case 'carpet-red':
    case 'carpet-teal': {
      const [a, b] = kind === 'carpet-red' ? ['#9c3b3e', '#8b3337'] : ['#3e7f7c', '#357270'];
      return C((X + Y * 3) % 5 === 0 || (X * 3 + Y) % 7 === 0 ? b : a);
    }
    case 'concrete':
      if (u === 15 || v === 15) return C('#4f5862');
      if (u === 0 || v === 0) return C('#a9b1b9');
      if (u === 14 || v === 14) return C('#6c7680');
      return C(h2(tx, ty, 3) < 0.3 ? '#87919b' : '#8d97a1');
    case 'gym':
      if ((tx % 6 === 0 && u < 2) || (ty % 5 === 0 && v < 2)) return C('#e8b838');
      return C((X + Y) % 9 === 0 ? '#3f5166' : '#465a70');
    case 'hall':
      if (u === 15 || v === 15) return C('#3a4656');
      if (u === 0 || v === 0) return C('#9aa8b6');
      if (u === 14 || v === 14) return C('#5e6b7a');
      return C('#7b8898');
    case 'clinic':
      if ((X & 7) === 7 || (Y & 7) === 7) return C('#c2d4cf');
      return C((X >> 3) % 3 === 0 && (Y >> 3) % 3 === 0 ? '#d7ebe5' : '#e8f0ee');
    case 'padded': {
      const d = (u + v) % 16 === 0 || (u - v + 16) % 16 === 0;
      return C(d ? '#cfc6ad' : u === 8 && v === 8 ? '#bdb398' : '#e6dfca');
    }
    case 'grass': {
      const r = h2(X, Y, 1);
      if (r < 0.06) return C('#5f9c3f');
      if (r > 0.985) return C('#a6d872');
      if (h2(X >> 2, Y >> 2, 2) < 0.12 && (X + Y) % 3 === 0) return C('#69a646');
      return C('#79b752');
    }
    case 'paving': {
      const row = Y >> 3;
      const xo = (X + (row % 2) * 4) & 7;
      if ((Y & 7) === 7 || xo === 7) return C('#a49b86');
      if ((Y & 7) === 0 || xo === 0) return C('#ddd5bf');
      return C(h2((X + (row % 2) * 4) >> 3, row, 4) < 0.25 ? '#c3baa4' : '#cbc3ad');
    }
    case 'gravel':
      return C(h2(X, Y, 6) < 0.2 ? '#b7a57c' : h2(X, Y, 7) < 0.1 ? '#e2d4ae' : '#cdbd93');
  }
}

/** The painted games court in the recreation yard. */
function courtPx(X: number, Y: number): RGB {
  const x0 = YARD_COURT.x * T;
  const y0 = YARD_COURT.y * T;
  const x1 = (YARD_COURT.x + YARD_COURT.w) * T - 1;
  const y1 = (YARD_COURT.y + YARD_COURT.h) * T - 1;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const line = X - x0 === 3 || x1 - X === 3 || Y - y0 === 3 || y1 - Y === 3 || Math.abs(X - cx) < 0.6 || Math.abs(Math.hypot(X - cx, Y - cy) - 18) < 0.7;
  const keyL = X - x0 < 40 && Math.abs(Y - cy) < 16;
  const keyR = x1 - X < 40 && Math.abs(Y - cy) < 16;
  if (X - x0 < 2 || x1 - X < 2 || Y - y0 < 2 || y1 - Y < 2) return C('#3f7a52');
  if (line) return C('#f2f2ea');
  if (keyL || keyR) return C('#c86a3e');
  return C(((X >> 2) + (Y >> 2)) % 7 === 0 ? '#4f8a66' : '#55916b');
}

// ---------------------------------------------------------------- walls

interface FaceStyle {
  face: string;
  seam?: string;
  lower?: string;
  lowerH?: number;
  trim?: string;
  stripe?: string;
  kind: 'panel' | 'plaster' | 'tile' | 'padded' | 'hedge';
}

/** The building's outside wall, seen from a courtyard or yard. */
const EXTERIOR_FACE: FaceStyle = { face: '#cfcabd', seam: '#b3ad9e', lower: '#8a857a', lowerH: 4, kind: 'panel' };

const FACE: Record<RoomTheme, FaceStyle> = {
  security: { face: '#dbe1e6', seam: '#aeb8c2', lower: '#4f5d6d', lowerH: 3, stripe: '#e8b838', kind: 'panel' },
  command: { face: '#e8d9b9', lower: '#8c5a36', lowerH: 5, trim: '#b9844f', kind: 'plaster' },
  observation: { face: '#d3dae1', seam: '#a9b3bd', lower: '#3a4c66', lowerH: 3, stripe: '#5fd6ff', kind: 'panel' },
  interview: { face: '#b8c4ba', lower: '#6f7d72', lowerH: 3, trim: '#8d9a8f', kind: 'plaster' },
  'memory-lab': { face: '#e3eaf0', seam: '#b4c0cb', lower: '#4a5e78', lowerH: 3, stripe: '#5fd6ff', kind: 'panel' },
  'simulation-lab': { face: '#d6dde4', seam: '#aab4be', lower: '#30445e', lowerH: 3, stripe: '#5fd6ff', kind: 'panel' },
  isolation: { face: '#ede6d2', kind: 'padded' },
  medical: { face: '#eef4f3', lower: '#8fcfbd', lowerH: 3, trim: '#bfe3d9', kind: 'tile' },
  residential: { face: '#dccaa3', lower: '#8a5a36', lowerH: 5, trim: '#b5824e', kind: 'plaster' },
  cafeteria: { face: '#f1e7c9', lower: '#7da06a', lowerH: 5, trim: '#5f8450', kind: 'tile' },
  archive: { face: '#cdb68c', lower: '#6e4429', lowerH: 5, trim: '#9a6a40', kind: 'plaster' },
  hallway: { face: '#dde1e4', seam: '#b8bfc6', lower: '#4a5e78', lowerH: 3, stripe: '#5a95c8', kind: 'panel' },
  courtyard: { face: '#6aa84a', kind: 'hedge' },
  yard: { face: '#6aa84a', kind: 'hedge' },
  garden: { face: '#6aa84a', kind: 'hedge' },
  lecture: { face: '#e6d4b0', lower: '#7a3a30', lowerH: 5, trim: '#b0743e', kind: 'plaster' },
  library: { face: '#e4d3ae', lower: '#7c4e2e', lowerH: 5, trim: '#a8743f', kind: 'plaster' },
  training: { face: '#cfd7de', seam: '#a9b4bf', lower: '#4f5f70', lowerH: 3, stripe: '#e8b838', kind: 'panel' },
  experiment: { face: '#e8eef2', seam: '#b9c4ce', lower: '#4a5e78', lowerH: 3, stripe: '#5fd6ff', kind: 'panel' },
  quarters: { face: '#cfe0dc', lower: '#5e3c26', lowerH: 5, trim: '#a8743f', kind: 'plaster' },
};

/** Wall tops: a warm dark grey with a lighter lip. */
const CAP = '#555864';
const CAP_HI = '#8a8d98';
const CAP_LO = '#3f414b';
const CAP_H = 4;

export function themeOfArea(facility: Facility): Map<string, RoomTheme> {
  const m = new Map<string, RoomTheme>();
  for (const r of facility.rooms) m.set(r.id, r.theme);
  for (const h of facility.hallways) m.set(h.id, h.outdoor ? 'garden' : 'hallway');
  for (const d of facility.doors) {
    const a = m.get(d.areaA);
    const b = m.get(d.areaB);
    m.set(d.id, a === 'hallway' ? (b ?? 'hallway') : (a ?? 'hallway'));
  }
  return m;
}

export function indoorAreaSet(facility: Facility): Set<string> {
  return new Set([...facility.rooms.filter((r) => !r.outdoor).map((r) => r.id), ...facility.hallways.filter((h) => !h.outdoor).map((h) => h.id)]);
}

/** A wall tile that belongs to the building (touches an indoor area), as opposed to a garden hedge. */
export function buildingWall(floor: FacilityFloor, indoor: Set<string>, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx;
      const yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= floor.width || yy >= floor.height) continue;
      if (indoor.has(floor.areas[yy * floor.width + xx])) return true;
    }
  return false;
}

const isWall = (t: number) => t === TILE.WALL || t === TILE.GLASS;

export interface WallInfo {
  /** Tiles showing a front face (wall with floor below). */
  face: (x: number, y: number) => boolean;
  /** Face tiles that also rise over open ground above (outer back walls): taller, with windows. */
  tall: (x: number, y: number) => boolean;
}

export function wallInfo(floor: FacilityFloor): WallInfo {
  const t = (x: number, y: number) => tileAtF(floor, x, y);
  return {
    face: (x, y) => (isWall(t(x, y)) || t(x, y) === TILE.DOOR) && walkable(t(x, y + 1)) && t(x, y + 1) !== TILE.DOOR,
    tall: (x, y) => t(x, y - 1) === TILE.ROCK,
  };
}

/** Extra height of a tall back wall above its tile. */
export const TALL_EXTRA = 12;

// ---------------------------------------------------------------- wall fixtures

type FixtureKind = 'window' | 'screen' | 'whiteboard' | 'poster' | 'clock' | 'vent' | 'extinguisher' | 'board' | 'picture' | 'sconce' | 'ac' | 'sign';

interface Fixture {
  kind: FixtureKind;
  x: number;
  y: number;
  /** Width in tiles. */
  w: number;
}

const FIXTURES: Partial<Record<RoomTheme, FixtureKind[]>> = {
  security: ['screen', 'board', 'clock', 'vent', 'sign', 'extinguisher', 'screen'],
  command: ['screen', 'picture', 'sconce', 'picture', 'clock'],
  observation: ['screen', 'vent', 'screen'],
  interview: ['clock', 'vent', 'picture'],
  'memory-lab': ['screen', 'whiteboard', 'vent', 'sign', 'screen'],
  'simulation-lab': ['screen', 'vent', 'screen', 'sign'],
  experiment: ['whiteboard', 'screen', 'vent', 'sign'],
  medical: ['sign', 'board', 'clock', 'vent', 'picture'],
  residential: ['poster', 'picture', 'sconce', 'poster', 'clock'],
  quarters: ['picture', 'sconce', 'picture'],
  cafeteria: ['board', 'clock', 'poster', 'sign', 'picture'],
  archive: ['sconce', 'board'],
  library: ['picture', 'sconce', 'clock', 'picture'],
  lecture: ['sconce', 'picture', 'clock'],
  training: ['board', 'clock', 'vent', 'sign', 'ac'],
  hallway: ['sign', 'extinguisher', 'vent', 'board', 'clock', 'sconce'],
};

function fixtures(facility: Facility, floor: FacilityFloor, themes: Map<string, RoomTheme>, walls: WallInfo, indoor: Set<string>): Fixture[] {
  const out: Fixture[] = [];
  const W = floor.width;
  const areaBelow = (x: number, y: number) => floor.areas[(y + 1) * W + x];
  const used = new Set<number>();
  // Face runs per row, split where the area below changes or a door interrupts.
  for (let y = 0; y < floor.height - 1; y++) {
    let x = 0;
    while (x < W) {
      if (!walls.face(x, y) || floor.tiles[y * W + x] === TILE.DOOR || floor.tiles[y * W + x] === TILE.GLASS || !indoor.has(areaBelow(x, y))) {
        x++;
        continue;
      }
      const area = areaBelow(x, y);
      const x0 = x;
      while (x < W && walls.face(x, y) && floor.tiles[y * W + x] === TILE.WALL && areaBelow(x, y) === area) x++;
      const x1 = x; // exclusive
      const theme = themes.get(area) ?? 'hallway';
      const tall = walls.tall(x0, y);
      // Windows along outer back walls (they look out over the grounds).
      if (tall) {
        for (let wx = x0 + 1; wx + 2 <= x1 - 1; wx += 4) {
          out.push({ kind: 'window', x: wx, y, w: 2 });
          used.add(y * W + wx).add(y * W + wx + 1);
        }
        continue;
      }
      const kinds = FIXTURES[theme];
      if (!kinds) continue;
      let k = Math.floor(h2(x0, y, 21) * kinds.length);
      for (let fx = x0 + 1; fx < x1 - 1; fx++) {
        if (used.has(y * W + fx)) continue;
        const r = h2(fx, y, 31);
        if (r > 0.42) continue;
        const kind = kinds[k++ % kinds.length];
        const w = kind === 'whiteboard' || kind === 'board' || (kind === 'screen' && r < 0.2) ? 2 : 1;
        if (fx + w > x1 - 1) continue;
        out.push({ kind, x: fx, y, w });
        for (let i = 0; i < w; i++) used.add(y * W + fx + i);
        fx += w;
      }
    }
  }
  void facility;
  return out;
}

function drawFixture(s: Spr, f: Fixture, dark: boolean): void {
  const X = f.x * T;
  const top = f.y * T + (T - TH) + 3; // a little below the top of the back wall
  const W = f.w * T;
  switch (f.kind) {
    case 'window': {
      // Over the tall part of the wall: sky and clouds behind a white frame.
      const y0 = top - 3 - TALL_EXTRA + 2;
      const h = TH + DROP + TALL_EXTRA - 7;
      s.r(X + 1, y0, W - 2, h, OUT);
      s.r(X + 2, y0 + 1, W - 4, h - 2, '#f2f4f2');
      s.r(X + 3, y0 + 2, W - 6, h - 4, '#8fd0ec');
      s.r(X + 3, y0 + 2, W - 6, 3, '#b8e4f4');
      s.r(X + 6, y0 + h - 8, 7, 2, '#f4fbff').r(X + 8, y0 + h - 9, 4, 1, '#f4fbff');
      s.r(X + W / 2 - 1, y0 + 2, 1, h - 4, '#f2f4f2');
      s.r(X + 2, y0 + h - 2, W - 4, 1, '#c9ccc8');
      // Diagonal glint.
      for (let i = 0; i < 4; i++) s.p(X + 5 + i, y0 + 7 - i, '#dff4fc');
      break;
    }
    case 'screen': {
      s.r(X + 2, top + 1, W - 4, 9, OUT);
      s.r(X + 3, top + 2, W - 6, 7, '#20324a');
      s.glow(X + 4, top + 3, W - 8, 5, '#3fb6ff');
      for (let i = 0; i < W - 9; i += 3) s.glow(X + 5 + i, top + 4 + ((i * 7) % 3), 2, 1, '#b8f0ff');
      s.glow(X + 4, top + 7, Math.max(2, (W - 8) / 2), 1, '#7dffb0');
      break;
    }
    case 'whiteboard':
      s.r(X + 2, top + 1, W - 4, 9, OUT);
      s.r(X + 3, top + 2, W - 6, 7, '#f6f8f8');
      s.r(X + 3, top + 8, W - 6, 1, '#c8cfd2');
      s.r(X + 5, top + 3, 8, 1, '#3a6cc8').r(X + 5, top + 5, 12, 1, '#c84a3a').r(X + 18, top + 3, 6, 3, '#4aa86a');
      break;
    case 'board':
      s.r(X + 2, top + 1, W - 4, 9, OUT);
      s.r(X + 3, top + 2, W - 6, 7, '#b98a56');
      for (let i = 0; i < 5; i++) s.r(X + 4 + i * 5 + (i % 2), top + 3 + (i % 2) * 2, 4, 3, ['#f4f0e4', '#f6e27a', '#9fd3f0', '#f4f0e4', '#f2a8a0'][i]);
      break;
    case 'poster':
      s.r(X + 4, top, 8, 10, OUT);
      s.r(X + 5, top + 1, 6, 8, '#f0e6cc');
      s.r(X + 5, top + 1, 6, 5, h2(f.x, f.y) < 0.5 ? '#d8604a' : '#4a8ac8');
      s.r(X + 6, top + 7, 4, 1, '#6a6052');
      break;
    case 'picture':
      s.r(X + 3, top + 1, 10, 8, OUT);
      s.r(X + 4, top + 2, 8, 6, '#c8a050');
      s.r(X + 5, top + 3, 6, 4, h2(f.x, f.y, 2) < 0.5 ? '#6aa8c8' : '#7aa860');
      s.r(X + 5, top + 5, 6, 2, h2(f.x, f.y, 3) < 0.5 ? '#4a7a3a' : '#d8b860');
      break;
    case 'clock':
      s.ell(X + 8, top + 5, 4, 4, OUT);
      s.ell(X + 8, top + 5, 3, 3, '#f4f2ea');
      s.r(X + 8, top + 3, 1, 3, '#202020').r(X + 8, top + 5, 2, 1, '#202020');
      break;
    case 'vent':
      s.r(X + 4, top + 2, 8, 6, OUT);
      s.r(X + 5, top + 3, 6, 4, dark ? '#4a5a70' : '#a9b2ba');
      for (let i = 0; i < 2; i++) s.r(X + 5, top + 4 + i * 2, 6, 1, dark ? '#2a3446' : '#6f7a84');
      break;
    case 'extinguisher':
      s.r(X + 6, top + 1, 4, 10, OUT);
      s.r(X + 7, top + 3, 2, 7, '#d23a2c');
      s.r(X + 7, top + 3, 1, 7, '#f06a52');
      s.r(X + 7, top + 2, 2, 1, '#303030');
      break;
    case 'sign':
      s.r(X + 3, top + 1, 10, 6, OUT);
      s.r(X + 4, top + 2, 8, 4, '#2f9a5a');
      s.r(X + 5, top + 3, 3, 2, '#f4f8f4').r(X + 9, top + 3, 2, 2, '#f4f8f4');
      break;
    case 'sconce':
      s.r(X + 6, top + 2, 4, 5, OUT);
      s.r(X + 7, top + 3, 2, 1, '#8a6a3a');
      s.glow(X + 7, top + 4, 2, 2, '#ffd68a');
      break;
    case 'ac':
      s.r(X + 2, top, 12, 6, OUT);
      s.r(X + 3, top + 1, 10, 4, '#eef0f0');
      s.r(X + 4, top + 3, 8, 1, '#9aa2a8');
      s.glow(X + 11, top + 1, 1, 1, '#7dffb0');
      break;
  }
}


// ---------------------------------------------------------------- box walls

/** Side wall width, front wall height and the back wall's height inside its tile (pixels). */
const SF = 5;
const BF = 4;
const TH = 7;
const DROP = FACE_DROP;
/** How far the side and front walls lean in over the edge of the floor. */
const SI = 4;
const BI = 4;

interface Box {
  id: string;
  theme: RoomTheme;
  outdoor: boolean;
  r: { x: number; y: number; w: number; h: number };
}

/** A pixel of a back wall: hp pixels above the floor line, of a wall `total` tall. */
function backPx(st: FaceStyle, X: number, hp: number, total: number, straight: boolean): RGB {
  const lowerH = st.lowerH ?? 0;
  if (hp < lowerH) {
    if (hp === lowerH - 1) return C(lt(st.lower!, 0.16));
    if (st.kind === 'plaster' && straight && X % 8 === 3) return C(dk(st.lower!, 0.14));
    return C(st.lower!);
  }
  if (hp >= total - 2) return C(dk(st.face, 0.16));
  if (hp === total - 3) return C(dk(st.face, 0.07));
  if (st.kind === 'panel') {
    if (straight && X % 16 === 0) return C(st.seam ?? dk(st.face, 0.12));
    if (hp === lowerH + Math.floor((total - lowerH) * 0.48)) return C(st.seam ?? dk(st.face, 0.12));
    if (straight && X % 16 === 1) return C(lt(st.face, 0.08));
  } else if (st.kind === 'tile') {
    if ((hp - lowerH) % 4 === 3) return C(dk(st.face, 0.06));
  } else if (st.kind === 'plaster') {
    if (hp === lowerH && st.trim) return C(st.trim);
  } else if (st.kind === 'padded') {
    if ((X + hp * 3) % 8 === 0) return C(dk(st.face, 0.1));
  }
  return C(st.face);
}

/** A pixel of a side wall, u from the floor edge (0) out to the rim (1). */
function sidePx(st: FaceStyle, Y: number, u: number): RGB {
  const face = dk(st.face, 0.26);
  if (st.lower && u <= 0.34) return C(dk(st.lower, 0.2));
  if (u > 0.84) return C(dk(face, 0.12));
  if (st.kind === 'panel' && Y % 16 === 0) return C(dk(face, 0.14));
  return C(face);
}

/** A pixel of a front wall's inner face, w from the floor edge (0) up to the rim (1). */
function frontPx(st: FaceStyle, X: number, w: number, straight: boolean): RGB {
  const face = dk(st.face, 0.16);
  if (st.lower && w <= 0.4) return C(dk(st.lower, 0.08));
  if (w >= 0.99) return C(dk(face, 0.12));
  if (st.kind === 'panel' && straight && X % 16 === 0) return C(dk(face, 0.12));
  return C(face);
}

function glassPx(X: number, Y: number, kind: number): RGB {
  const base = kind === 0 ? '#7cc4e4' : kind === 1 ? '#69b2d6' : '#74bade';
  return C(((X - Y * 2) % 19 + 19) % 19 < 2 ? '#d8f2fc' : base);
}

// ---------------------------------------------------------------- the building

export interface BuildingArt {
  /** Floors, walls and fixtures: W*T x H*T, rock left transparent. */
  base: HTMLCanvasElement;
  /** Glowing pixels of the fixtures, same size. */
  emissive: HTMLCanvasElement;
  /** Exterior: roof (raised ROOF_H) and facades. Drawn at (0, -ROOF_H). */
  roof: HTMLCanvasElement;
  /** Exterior lights after dark (windows, skylights), same size as the roof. */
  roofNight: HTMLCanvasElement;
  /** Lights on the roof that always glow (beacons, panel LEDs), same size as the roof. */
  roofGlow: HTMLCanvasElement;
  /** World rectangle of the building's footprint in pixels (for framing). */
  rect: { x: number; y: number; w: number; h: number };
}

export function paintBuildingFront(facility: Facility, floor: FacilityFloor): BuildingArt {
  const W = floor.width;
  const H = floor.height;
  const PW = W * T;
  const PH = H * T;
  const themes = themeOfArea(facility);
  const indoor = indoorAreaSet(facility);
  const walls = wallInfo(floor);
  const tile = (x: number, y: number) => tileAtF(floor, x, y);
  const area = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? '' : floor.areas[y * W + x]);
  const kindAt = (x: number, y: number): FloorKind => FLOOR_OF[themes.get(area(x, y)) ?? 'hallway'];

  // Floors, pixel by pixel.
  const buf = new PixelBuffer(PW, PH);
  for (let ty = 0; ty < H; ty++)
    for (let tx = 0; tx < W; tx++) {
      const t = tile(tx, ty);
      if (!walkable(t)) continue;
      let kind = kindAt(tx, ty);
      if (t === TILE.DOOR) kind = 'hall';
      const court = area(tx, ty) === 'yard' && tx >= YARD_COURT.x && ty >= YARD_COURT.y && tx < YARD_COURT.x + YARD_COURT.w && ty < YARD_COURT.y + YARD_COURT.h;
      for (let v = 0; v < T; v++)
        for (let u = 0; u < T; u++) {
          const X = tx * T + u;
          const Y = ty * T + v;
          buf.set(X, Y, court ? courtPx(X, Y) : floorPx(kind, X, Y));
        }
    }
  // Door thresholds: a steel plate.
  for (const d of facility.doors)
    for (const p of d.tiles) {
      const X = p.x * T;
      const Y = p.y * T;
      if (d.orientation === 'horizontal') {
        for (let u = 0; u < T; u++) for (let v = 0; v < T; v++) if (v < 3 || v > 12) buf.set(X + u, Y + v, C(v === 0 || v === 15 ? '#6a717a' : '#9aa1a9'));
      } else {
        for (let v = 0; v < T; v++) for (let u = 0; u < T; u++) if (u < 3 || u > 12) buf.set(X + u, Y + v, C(u === 0 || u === 15 ? '#6a717a' : '#9aa1a9'));
      }
    }

  // ---- Walls. Every room is a box seen from above with its four walls leaning outward, so all
  // their inner faces show: a tall back wall, narrow side walls, a low front wall and mitred
  // corners. A thin light rim runs along the wall tops between rooms; everything is outlined.
  const label = new Int32Array(PW * PH);
  const RIM = C('#b4bcc5');
  const RIM_GLASS = C('#bfe6f6');
  const RIM_SEAM = C('#98a1ab');
  const buildingAt = (tx: number, ty: number) => {
    const t = tile(tx, ty);
    return (t === TILE.WALL || t === TILE.GLASS) && buildingWall(floor, indoor, tx, ty);
  };
  for (let ty = 0; ty < H; ty++)
    for (let tx = 0; tx < W; tx++) {
      if (!buildingAt(tx, ty)) continue;
      const glass = tile(tx, ty) === TILE.GLASS;
      for (let v = 0; v < T; v++) for (let u = 0; u < T; u++) buf.set(tx * T + u, ty * T + v, glass ? RIM_GLASS : u === 0 || v === 0 ? RIM_SEAM : RIM);
    }
  const solid = (tx: number, ty: number) => {
    const t = tile(tx, ty);
    return (t === TILE.WALL || t === TILE.GLASS || t === TILE.DOOR) && buildingWall(floor, indoor, tx, ty);
  };
  const boxes: Box[] = [];
  for (const r of facility.rooms) boxes.push({ id: r.id, theme: r.theme, outdoor: !!r.outdoor, r: r.bounds });
  for (const h of facility.hallways) if (!h.outdoor) for (const rc of h.rects) boxes.push({ id: h.id, theme: 'hallway', outdoor: false, r: rc });
  boxes.forEach((bx, bi) => paintBox(bx, bi + 1));

  function paintBox(bx: Box, id: number): void {
    const r = bx.r;
    const st = bx.outdoor ? EXTERIOR_FACE : FACE[bx.theme];
    const x0 = r.x * T;
    const x1 = (r.x + r.w) * T;
    const y0 = r.y * T;
    const y1 = (r.y + r.h) * T;
    const colOf = (X: number) => Math.min(r.x + r.w - 1, Math.max(r.x, Math.floor(X / T)));
    const rowOf = (Y: number) => Math.min(r.y + r.h - 1, Math.max(r.y, Math.floor(Y / T)));
    const top = (tx: number) => solid(tx, r.y - 1);
    const bottom = (tx: number) => solid(tx, r.y + r.h);
    const left = (ty: number) => solid(r.x - 1, ty);
    const right = (ty: number) => solid(r.x + r.w, ty);
    const th = (tx: number) => (tile(tx, r.y - 2) === TILE.ROCK ? TH + TALL_EXTRA : TH);
    const glassAt = (X: number, Y: number) => tile(Math.floor(X / T), Math.floor(Y / T)) === TILE.GLASS;
    const put = (X: number, Y: number, kind: number, c: RGB) => {
      if (X < 0 || Y < 0 || X >= PW || Y >= PH) return;
      label[Y * PW + X] = id * 4 + kind;
      buf.set(X, Y, c);
    };
    const side = !bx.outdoor;
    const sw = SF + SI;
    const ix0 = x0 + (side && left(r.y) ? SI : 0);
    const ix1 = x1 - (side && right(r.y) ? SI : 0);
    // Back wall.
    for (let X = x0 - (side ? SF : 0); X < x1 + (side ? SF : 0); X++) {
      const tx = colOf(X);
      if (!top(tx)) continue;
      if (X < x0 && !left(r.y)) continue;
      if (X >= x1 && !right(r.y)) continue;
      const h = th(tx);
      const u = X < ix0 ? (ix0 - X) / sw : X >= ix1 ? (X - ix1 + 1) / sw : 0;
      for (let Y = y0 - h; Y < y0 + DROP; Y++) {
        const v = (y0 + DROP - Y) / (h + DROP);
        if (v < u) continue;
        const hp = y0 + DROP - 1 - Y;
        put(X, Y, 0, glassAt(X, Y - (Y >= y0 ? T : 0)) ? glassPx(X, Y, 0) : backPx(st, X, hp, h + DROP, X >= ix0 && X < ix1));
      }
      // Soft shadow on the floor at the foot of the wall.
      if (X >= ix0 && X < ix1) for (let k = 0; k < 3; k++) if (!label[(y0 + DROP + k) * PW + X]) buf.scale(X, y0 + DROP + k, 0.74 + k * 0.08);
    }
    if (!side) return;
    // Side walls.
    for (const [dir, edge] of [
      [-1, x0],
      [1, x1],
    ] as const) {
      const has = dir < 0 ? left : right;
      const ctx = dir < 0 ? r.x : r.x + r.w - 1;
      const iy1 = y1 - (bottom(ctx) ? BI : 0);
      for (let i = -SI; i < SF; i++) {
        const X = dir < 0 ? edge - 1 - i : edge + i;
        const u = (i + SI + 1) / sw;
        const h = th(ctx);
        for (let Y = y0 - h; Y < y1 + BF; Y++) {
          const ty = rowOf(Y);
          if (!has(ty)) continue;
          if (Y < y0 + DROP) {
            if (top(ctx)) {
              if (!(u > (y0 + DROP - Y) / (h + DROP))) continue;
            } else if (Y < y0) continue;
          }
          if (Y >= iy1) {
            if (!bottom(ctx)) {
              if (Y >= y1) continue;
            } else if (!(u > (Y - iy1 + 1) / (BF + BI))) continue;
          }
          put(X, Y, dir < 0 ? 1 : 2, glassAt(X, Y) ? glassPx(X, Y, 1) : sidePx(st, Y, u));
        }
        if (i === -SI)
          for (let Y = y0 + DROP; Y < iy1; Y++) {
            if (!has(rowOf(Y))) continue;
            const fxp = dir < 0 ? X + 1 : X - 1;
            if (!label[Y * PW + fxp]) buf.scale(fxp, Y, 0.8);
          }
      }
    }
    // Front wall (seen from behind, low).
    const bx0 = x0 + (left(r.y + r.h - 1) ? SI : 0);
    const bx1 = x1 - (right(r.y + r.h - 1) ? SI : 0);
    for (let X = x0 - SF; X < x1 + SF; X++) {
      const tx = colOf(X);
      if (!bottom(tx)) continue;
      if (X < x0 && !left(r.y + r.h - 1)) continue;
      if (X >= x1 && !right(r.y + r.h - 1)) continue;
      const u = X < bx0 ? (bx0 - X) / sw : X >= bx1 ? (X - bx1 + 1) / sw : 0;
      for (let Y = y1 - BI; Y < y1 + BF; Y++) {
        const w = (Y - (y1 - BI) + 1) / (BF + BI);
        if (w < u) continue;
        put(X, Y, 3, glassAt(X, Y) ? glassPx(X, Y, 2) : frontPx(st, X, w, X >= bx0 && X < bx1));
      }
    }
  }

  // Lines: near-black where a face meets the floor, the rim or another room; a dark seam where
  // two walls of the same room meet in a corner.
  const lines: [number, RGB][] = [];
  for (let Y = 0; Y < PH; Y++)
    for (let X = 0; X < PW; X++) {
      const l = label[Y * PW + X];
      if (!l) continue;
      let edge = false;
      let seam = false;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const xx = X + dx;
        const yy = Y + dy;
        if (xx < 0 || yy < 0 || xx >= PW || yy >= PH) continue;
        const n = label[yy * PW + xx];
        if (n === l) continue;
        if (!n || n >> 2 !== l >> 2) edge = true;
        else seam = true;
      }
      if (edge) lines.push([Y * PW + X, C(OUT)]);
      else if (seam) lines.push([Y * PW + X, C('#59606c')]);
    }
  for (const [i, c] of lines) buf.set(i % PW, Math.floor(i / PW), c);
  // The rim's outer edge.
  for (let ty = 0; ty < H; ty++)
    for (let tx = 0; tx < W; tx++) {
      if (!buildingAt(tx, ty)) continue;
      for (let v = 0; v < T; v++)
        for (let u = 0; u < T; u++) {
          const X = tx * T + u;
          const Y = ty * T + v;
          if (label[Y * PW + X]) continue;
          const out = (xx: number, yy: number) => {
            if (xx < 0 || yy < 0 || xx >= PW || yy >= PH) return true;
            const ntx = Math.floor(xx / T);
            const nty = Math.floor(yy / T);
            return !buildingAt(ntx, nty) && !label[yy * PW + xx] && !(tile(ntx, nty) === TILE.DOOR);
          };
          if (out(X - 1, Y) || out(X + 1, Y) || out(X, Y - 1) || out(X, Y + 1)) buf.set(X, Y, C(OUT));
        }
    }
  // Doorways: openings through the faces on both sides of each door.
  for (const d of facility.doors) {
    const xs = d.tiles.map((t) => t.x);
    const ys = d.tiles.map((t) => t.y);
    const tx0 = Math.min(...xs);
    const ty0 = Math.min(...ys);
    const len = d.tiles.length;
    const dark = C('#262c38');
    const frame = C('#7d8692');
    if (d.orientation === 'horizontal') {
      const X0 = tx0 * T;
      const X1 = (tx0 + len) * T;
      for (let X = X0; X < X1; X++) {
        // The low face of the room above, then the opening behind the door of the room below.
        for (let Y = ty0 * T - BI; Y < ty0 * T + BF; Y++) buf.set(X, Y, X === X0 || X === X1 - 1 ? frame : dark);
        for (let Y = (ty0 + 1) * T - TH; Y < (ty0 + 1) * T + DROP; Y++) buf.set(X, Y, X === X0 || X === X1 - 1 ? C(OUT) : Y >= (ty0 + 1) * T + DROP - 3 ? C('#9aa1a9') : dark);
      }
    } else {
      const Y0 = ty0 * T;
      const Y1 = (ty0 + len) * T;
      for (let Y = Y0; Y < Y1; Y++) {
        for (let X = tx0 * T - SI; X < tx0 * T + SF; X++) buf.set(X, Y, Y === Y0 || Y === Y1 - 1 ? frame : dark);
        for (let X = (tx0 + 1) * T - SF; X < (tx0 + 1) * T + SI; X++) buf.set(X, Y, Y === Y0 || Y === Y1 - 1 ? frame : dark);
      }
    }
  }

  const base = canvas(PW, PH);
  const g = base.getContext('2d')!;
  buf.flush(g);
  const s = new Spr(PW, PH);
  s.g.drawImage(base, 0, 0);

  // Garden hedges (walls that do not belong to the building).
  for (let ty = 0; ty < H; ty++)
    for (let tx = 0; tx < W; tx++) {
      const t = tile(tx, ty);
      if (isWall(t) && !buildingWall(floor, indoor, tx, ty)) paintHedge(s, tx, ty, walls.face(tx, ty));
    }

  // Light strips along the top of sci-fi back walls, screens set into side and front walls.
  for (const bx of boxes) {
    if (bx.outdoor) continue;
    const st = FACE[bx.theme];
    const r = bx.r;
    const sci = st.kind === 'panel';
    for (let tx = r.x; tx < r.x + r.w; tx++) {
      if (!solid(tx, r.y - 1) || tile(tx, r.y - 1) === TILE.DOOR || tile(tx, r.y - 1) === TILE.GLASS) continue;
      const h = tile(tx, r.y - 2) === TILE.ROCK ? TH + TALL_EXTRA : TH;
      if (sci && st.stripe) s.glow(tx * T, r.y * T - h + 2, T, 1, st.stripe);
    }
    if (!sci) continue;
    for (let ty = r.y + 1; ty < r.y + r.h - 1; ty += 3) {
      if (h2(r.x, ty, 61) < 0.5 && tile(r.x - 1, ty) === TILE.WALL) s.r(r.x * T - 3, ty * T + 2, 5, 12, OUT).r(r.x * T - 2, ty * T + 3, 3, 10, '#1f2a3a').glow(r.x * T - 2, ty * T + 4, 2, 8, '#5fd6ff');
      if (h2(r.x + r.w, ty, 62) < 0.5 && tile(r.x + r.w, ty) === TILE.WALL) s.r((r.x + r.w) * T - 2, ty * T + 2, 5, 12, OUT).r((r.x + r.w) * T - 1, ty * T + 3, 3, 10, '#1f2a3a').glow((r.x + r.w) * T, ty * T + 4, 2, 8, '#5fd6ff');
    }
    for (let tx = r.x + 1; tx < r.x + r.w - 1; tx += 3) {
      if (h2(tx, r.y + r.h, 63) < 0.45 && tile(tx, r.y + r.h) === TILE.WALL) s.r(tx * T + 1, (r.y + r.h) * T - 2, 14, 6, OUT).r(tx * T + 2, (r.y + r.h) * T - 1, 12, 4, '#1f2a3a').glow(tx * T + 3, (r.y + r.h) * T, 10, 2, h2(tx, 3) < 0.5 ? '#5fd6ff' : '#7dffb0');
    }
  }

  // Fixtures on the back walls.
  const fx = fixtures(facility, floor, themes, walls, indoor);
  for (const f of fx) {
    const th = themes.get(area(f.x, f.y + 1)) ?? 'hallway';
    drawFixture(s, f, th === 'observation' || th === 'simulation-lab');
  }

  const roof = paintRoof(facility, floor, indoor, themes);
  return {
    base: s.c,
    emissive: s.emissive ?? canvas(PW, PH),
    ...roof,
    rect: { x: 0, y: -TALL_EXTRA, w: PW, h: PH + TALL_EXTRA },
  };
}

function paintHedge(s: Spr, tx: number, ty: number, face: boolean): void {
  const X = tx * T;
  const Y = ty * T;
  const leaf = '#5f9e3e';
  const hi = '#86c25a';
  const lo = '#447a2e';
  if (face) {
    s.r(X, Y, T, 6, hi);
    s.r(X, Y + 6, T, T - 7, leaf);
    s.hl(X, X + T - 1, Y + 6, lo);
    for (let i = 0; i < 6; i++) s.p(X + ((i * 5 + tx * 3) % T), Y + 8 + ((i * 3) % 6), lo).p(X + ((i * 7 + 2) % T), Y + 2 + (i % 3), '#a2d872');
    s.hl(X, X + T - 1, Y + T - 1, OUT);
  } else {
    s.r(X, Y, T, T, leaf);
    for (let i = 0; i < 10; i++) s.p(X + ((i * 5 + tx * 7) % T), Y + ((i * 7 + ty * 3) % T), i % 2 ? hi : lo);
  }
}

// ---------------------------------------------------------------- exterior

function paintRoof(facility: Facility, floor: FacilityFloor, indoor: Set<string>, themes: Map<string, RoomTheme>): Pick<BuildingArt, 'roof' | 'roofNight' | 'roofGlow'> {
  const W = floor.width;
  const H = floor.height;
  const PW = W * T;
  const PH = H * T + ROOF_H;
  // Which roof section each tile belongs to: its own area, or for a wall the area beside it.
  const owner = new Array<string>(W * H).fill('');
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const t = floor.tiles[y * W + x];
      if (t === TILE.ROCK) continue;
      const a = floor.areas[y * W + x];
      if (walkable(t) && t !== TILE.DOOR) {
        if (indoor.has(a)) owner[y * W + x] = a;
      } else if (buildingWall(floor, indoor, x, y)) {
        for (const [dx, dy] of [
          [0, 1],
          [1, 0],
          [0, -1],
          [-1, 0],
          [1, 1],
          [-1, 1],
          [1, -1],
          [-1, -1],
        ]) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const n = floor.areas[yy * W + xx];
          if (indoor.has(n) && walkable(floor.tiles[yy * W + xx])) {
            owner[y * W + x] = n;
            break;
          }
        }
      }
    }
  const roofAt = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && owner[y * W + x] !== '';
  const own = (x: number, y: number) => (x >= 0 && y >= 0 && x < W && y < H ? owner[y * W + x] : '');
  const hall = new Set(facility.hallways.map((h) => h.id));
  const TONES = ['#d3d6d8', '#c6cacd', '#dad6cc', '#c2c7cc'];
  const toneOf = new Map<string, string>();
  facility.rooms.forEach((r, i) => toneOf.set(r.id, TONES[(i * 7 + r.id.length) % TONES.length]));

  const buf = new PixelBuffer(PW, PH);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const o = own(x, y);
      if (!o) continue;
      const corridor = hall.has(o);
      const base = corridor ? '#a3a9b0' : toneOf.get(o) ?? TONES[0];
      const seamC = dk(base, 0.1);
      for (let v = 0; v < T; v++)
        for (let u = 0; u < T; u++) {
          const X = x * T + u;
          const Y = y * T + v;
          let c = C(base);
          if (corridor) {
            if ((X & 15) === 0 || (Y & 15) === 0) c = C(seamC);
          } else if (X % 48 === 0 || Y % 32 === 0) c = C(seamC);
          else if (h2(X >> 2, Y >> 2, 12) < 0.08) c = C(dk(base, 0.04));
          // Parapets: along the outside edge and between sections.
          const nN = own(x, y - 1) !== o;
          const nS = own(x, y + 1) !== o;
          const nW = own(x - 1, y) !== o;
          const nE = own(x + 1, y) !== o;
          const outN = !roofAt(x, y - 1);
          const outS = !roofAt(x, y + 1);
          const outW = !roofAt(x - 1, y);
          const outE = !roofAt(x + 1, y);
          if ((outN && v < 4) || (outS && v > 11) || (outW && u < 4) || (outE && u > 11)) {
            const lit = (outN && v === 1) || (outW && u === 1);
            const edge = (outN && v === 0) || (outS && v === 15) || (outW && u === 0) || (outE && u === 15);
            c = C(edge ? OUT : lit ? '#f0f1f2' : (outS && v === 12) || (outE && u === 12) ? '#7d838a' : '#b5bac0');
          } else if ((nN && v === 0) || (nW && u === 0)) c = C('#eef0f1');
          else if ((nS && v === 15) || (nE && u === 15)) c = C('#7d838a');
          buf.set(X, Y, c);
        }
    }

  // Facades: under every south roof edge, down to the ground.
  const night = new Spr(PW, PH);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!roofAt(x, y) || roofAt(x, y + 1)) continue;
      const Y0 = (y + 1) * T;
      for (let v = 0; v < ROOF_H; v++)
        for (let u = 0; u < T; u++) {
          const X = x * T + u;
          const Y = Y0 + v;
          const mull = X % 12 < 2;
          let c: RGB;
          if (v === 0) c = C('#5e636a');
          else if (v < 3) c = C('#d9dcde');
          else if (v >= ROOF_H - 4) c = C(v === ROOF_H - 1 ? OUT : v === ROOF_H - 4 ? '#9aa0a6' : '#80868d');
          else if (v >= 5 && v <= ROOF_H - 7 && !mull) c = v === 5 ? C('#243446') : (X + v * 2) % 17 < 2 ? C('#6f98b8') : C('#3b5874');
          else c = C(mull ? '#b9bec3' : '#c9cdd1');
          buf.set(X, Y, c);
        }
      for (let u = 2; u < T; u += 12) if (h2(x * 3 + u, y, 41) < 0.6) night.r(x * T + u + 1, Y0 + 6, 9, ROOF_H - 13, '#ffd48a');
    }

  const roofC = canvas(PW, PH);
  buf.flush(roofC.getContext('2d')!);
  const s = new Spr(PW, PH);
  s.g.drawImage(roofC, 0, 0);
  const glow = new Spr(PW, PH);

  /** A boxy unit standing on the roof, outlined by hand (the roof underneath is opaque). */
  const unit = (X: number, Y: number, w: number, d: number, h: number, top: string, front: string) => {
    s.r(X - 1, Y - 1, w + 2, d + h + 2, OUT);
    s.box(X, Y, w, d, h, top, front);
    // Shadow to the lower right.
    s.g.globalAlpha = 0.25;
    s.r(X + w + 1, Y + 3, 3, d + h, '#2a2440').r(X + 3, Y + d + h + 1, w, 2, '#2a2440');
    s.g.globalAlpha = 1;
  };
  const fan = (cx: number, cy: number, r: number) => {
    s.ell(cx, cy, r + 1, r, OUT).ell(cx, cy, r, r - 1, '#5a6068').ell(cx, cy, r - 2, r - 3, '#3a3f46');
    s.hl(cx - r + 2, cx + r - 2, cy, '#7a8088').vl(cx, cy - r + 2, cy + r - 2, '#7a8088');
  };

  // Rooftop equipment per room: skylights, solar arrays, air handlers, tanks, vents and hatches.
  for (const r of facility.rooms) {
    if (r.outdoor) continue;
    const b = r.bounds;
    const theme = themes.get(r.id)!;
    const cx = b.x + Math.floor(b.w / 2);
    const cy = b.y + Math.floor(b.h / 2);
    const skylight = ['library', 'cafeteria', 'lecture', 'memory-lab', 'experiment', 'training', 'medical'].includes(theme);
    if (skylight && b.w >= 8 && b.h >= 6) {
      const sw = Math.min(b.w - 6, 10);
      const sh = Math.min(b.h - 5, 3);
      const X = (cx - Math.floor(sw / 2)) * T;
      const Y = (cy - Math.floor(sh / 2)) * T;
      s.r(X - 2, Y - 2, sw * T + 4, sh * T + 4, OUT);
      s.r(X - 1, Y - 1, sw * T + 2, sh * T + 2, '#e9ecee');
      for (let i = 0; i < sw; i++)
        for (let j = 0; j < sh; j++) {
          s.r(X + i * T + 1, Y + j * T + 1, T - 2, T - 2, '#5ea6d0');
          s.r(X + i * T + 1, Y + j * T + 1, T - 2, 3, '#94cfec');
          s.p(X + i * T + 4, Y + j * T + 9, '#e4f6fd').p(X + i * T + 5, Y + j * T + 8, '#e4f6fd').p(X + i * T + 6, Y + j * T + 7, '#e4f6fd');
          night.r(X + i * T + 1, Y + j * T + 1, T - 2, T - 2, theme === 'memory-lab' || theme === 'experiment' ? '#8fe8ff' : '#ffd48a');
        }
    } else if (b.w * b.h >= 120) {
      for (let j = 0; j < Math.min(3, Math.floor((b.h - 3) / 3)); j++)
        for (let i = 0; i < Math.floor((b.w - 4) / 3); i++) {
          const X = (b.x + 1 + i * 3) * T + 2;
          const Y = (b.y + 1 + j * 3) * T + 4;
          s.r(X - 1, Y - 1, 3 * T - 2, 2 * T, OUT);
          s.r(X, Y, 3 * T - 4, 2 * T - 2, '#2c4a7a');
          for (let k = 1; k < 4; k++) s.vl(X + k * 11, Y, Y + 2 * T - 3, '#4a72aa');
          s.hl(X, X + 3 * T - 5, Y + T - 1, '#4a72aa');
          s.hl(X, X + 3 * T - 5, Y, '#8ab2e8');
          s.r(X + 2 * T - 4, Y + 2 * T - 2, 3, 2, '#6a7078');
        }
    }
    // Air handler with two fans in a corner of most rooms.
    if (b.w >= 6 && b.h >= 5) {
      const X = (b.x + b.w - 4) * T;
      const Y = (b.y + b.h - 3) * T - 4;
      unit(X, Y, 3 * T - 4, 18, 10, '#dfe2e5', '#a2a8ae');
      fan(X + 10, Y + 9, 6);
      fan(X + 30, Y + 9, 6);
      glow.r(X + 3 * T - 9, Y + 22, 2, 2, '#7dffb0');
      // A duct running from it.
      s.r(X - 3 * T, Y + 12, 3 * T, 6, OUT).r(X - 3 * T, Y + 13, 3 * T, 4, '#b9bec3').r(X - 3 * T, Y + 13, 3 * T, 1, '#dfe2e5');
    }
    // Water tank on the kitchens and clinics.
    if ((theme === 'cafeteria' || theme === 'medical' || theme === 'residential') && b.w >= 8) {
      const X = (b.x + 2) * T;
      const Y = (b.y + b.h - 3) * T;
      s.ell(X + 12, Y + 14, 13, 9, OUT).ell(X + 12, Y + 14, 12, 8, '#9aa2aa').ell(X + 12, Y + 10, 12, 8, OUT).ell(X + 12, Y + 10, 11, 7, '#e4e7ea').ell(X + 10, Y + 9, 5, 3, '#f6f7f8');
    }
    // Satellite dish over the command room.
    if (theme === 'command') {
      const X = (b.x + 3) * T;
      const Y = (b.y + 2) * T;
      s.r(X + 9, Y + 12, 3, 8, OUT).r(X + 10, Y + 12, 1, 7, '#7a8088');
      s.ell(X + 10, Y + 8, 10, 8, OUT).ell(X + 10, Y + 8, 9, 7, '#eef0f2').ell(X + 12, Y + 7, 5, 4, '#cfd4d8').p(X + 10, Y + 8, '#3a3f46');
      glow.r(X + 10, Y + 1, 2, 2, '#ff4a3a');
    }
    // Vents and a roof hatch.
    for (let i = 0; i < 4; i++) {
      const vx = b.x + 1 + Math.floor(h2(b.x, i, 50) * Math.max(1, b.w - 2));
      const vy = b.y + 1 + Math.floor(h2(b.y, i, 51) * Math.max(1, b.h - 2));
      const X = vx * T + 4;
      const Y = vy * T + 4;
      if (i === 0) {
        unit(X, Y, 10, 8, 3, '#8a9098', '#6a7078');
        s.r(X + 2, Y + 2, 6, 4, '#5a6068');
      } else {
        s.r(X - 1, Y - 1, 8, 8, OUT).r(X, Y, 6, 6, '#a0a6ac').r(X + 1, Y + 1, 4, 1, '#d0d4d8').r(X + 1, Y + 3, 4, 1, '#5d636a');
      }
    }
  }
  // Walkway down the middle of each corridor roof, with lamps.
  for (const h of facility.hallways) {
    if (h.outdoor) continue;
    for (const rc of h.rects) {
      const horiz = rc.w >= rc.h;
      if (horiz) {
        const Y = (rc.y + rc.h / 2) * T - 3;
        for (let X = rc.x * T + 4; X < (rc.x + rc.w) * T - 4; X += 6) s.r(X, Y, 4, 6, '#c9ced3').r(X, Y, 4, 1, '#e8ebed');
      } else {
        const X = (rc.x + rc.w / 2) * T - 3;
        for (let Y = rc.y * T + 4; Y < (rc.y + rc.h) * T - 4; Y += 6) s.r(X, Y, 6, 4, '#c9ced3').r(X, Y, 1, 4, '#e8ebed');
      }
    }
  }
  // Hazard beacons at the building's corners.
  for (const [x, y] of [
    [1, 1],
    [W - 2, 1],
  ] as const)
    if (roofAt(x, y)) glow.r(x * T + 6, y * T + 6, 4, 4, '#ff4a3a');

  // Canvas row r is world row r - ROOF_H: roof tiles were painted at their tile rows (so they
  // stand ROOF_H above their floor) and each facade fills the ROOF_H rows below its roof edge.
  return { roof: s.c, roofNight: night.c, roofGlow: glow.c };
}

/** Where a back wall's door leaf starts inside the wall tile. */
export const DOOR_TOP = T - TH;
export { CAP_H };
