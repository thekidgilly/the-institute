/**
 * The building in the front-facing style: floors, walls, wall fixtures and the exterior (roof and
 * facades), painted once into large canvases.
 *
 * Walls are one tile thick. A wall with floor below it shows its front face (the back wall of the
 * room below, with its windows, screens and posters); every other wall shows only its top. Both
 * carry a dark outline where they meet the floor, and the floor under a back wall is shaded, so the
 * rooms read cleanly at any zoom.
 */
import { operationsFloor, biodomeFloor } from '../licensed';
import { OPEN_GROUND, TILE, YARD_COURT, type Door, type Facility, type FacilityFloor, type Room, type RoomTheme } from '@institute/shared';
import { hexToRgb, shade } from '../art/palette';
import { PixelBuffer, type RGB } from '../art/pixelBuffer';
import { FACE_DROP, FACE_H, ROOF_H, T, tileAtF, walkable } from './front';
void FACE_H;
import { canvas, dk, h2, lt, OUT, Spr } from './paint';
import { finishPx } from './finishes';
import { MATERIAL_BAY, MAX_CAP_RISE, capTexel, columnRise, cornerTexel, elevationTexel, sideTexel, wallArtLoaded, wallMaterial, wallRGB } from './wallMaterials';
import { WALL_SCALE, WallDetail } from './wallDetail';
import { MATERIAL_BACK_RISE, MATERIAL_FRONT_IN, MATERIAL_FRONT_OUT, materialWallShell, WALL_FRONT_IN, WALL_PARTITION_OUT, WALL_SIDE_IN, WALL_SIDE_OUT, type MaterialWallShell, type WallElevation } from './wallShell';
const rgbHex = (c: RGB): string => '#' + [c[0], c[1], c[2]].map((n) => n.toString(16).padStart(2, '0')).join('');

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

/**
 * The reference look (Mike's sci-fi room): square slate-blue floor tiles with a dark navy grout
 * line, a lit top-left bevel, a shadowed bottom-right edge, faint per-tile variation and the odd
 * hairline scuff. Each room keeps its own tint inside that family.
 */
interface TilePal {
  body: string;
  alt: string;
  hi: string;
  lo: string;
  grout: string;
}
const TILE_PAL: Record<string, TilePal> = {
  lab: { body: '#3f6081', alt: '#3b5b7b', hi: '#6688a8', lo: '#2c4764', grout: '#16243a' },
  steel: { body: '#46617c', alt: '#425d77', hi: '#6c86a0', lo: '#314a62', grout: '#18253a' },
  navy: { body: '#2f4868', alt: '#2c4463', hi: '#4c6890', lo: '#213650', grout: '#111b2e' },
  deep: { body: '#28405e', alt: '#253c59', hi: '#44608a', lo: '#1c2f48', grout: '#0e1828' },
  hall: { body: '#7f91a3', alt: '#7a8c9e', hi: '#a9b8c6', lo: '#5d6f82', grout: '#2b3a4e' },
  concrete: { body: '#566c82', alt: '#52687d', hi: '#7c92a6', lo: '#3f5468', grout: '#1d2a3c' },
  light: { body: '#a9b8c5', alt: '#a2b2c0', hi: '#d0dae2', lo: '#8395a6', grout: '#3a4b60' },
  clinic: { body: '#c3d0da', alt: '#bccbd6', hi: '#e6edf2', lo: '#9aaebd', grout: '#53667c' },
};

function refTile(pal: TilePal, X: number, Y: number): RGB {
  const u = X & 15;
  const v = Y & 15;
  const tx = X >> 4;
  const ty = Y >> 4;
  if (u === 15 || v === 15) return C(pal.grout);
  if (u === 0 || v === 0) return C(pal.hi);
  if (u === 14 || v === 14) return C(pal.lo);
  if (u === 1 && v === 1) return C(lt(pal.hi, 0.12));
  const r = h2(tx, ty, 11);
  // Rare hairline scuffs, so big floors are not dead flat.
  if (r < 0.12 && v === 4 + Math.floor(r * 50) % 8 && u > 3 && u < 11) return C(dk(pal.body, 0.08));
  return C(r < 0.4 ? pal.alt : pal.body);
}

/** Colour of a floor pixel at world pixel (X, Y). */
function floorPx(kind: FloorKind, X: number, Y: number): RGB {
  const u = X & 15;
  const v = Y & 15;
  void u;
  void v;
  switch (kind) {
    case 'lab':
      return refTile(TILE_PAL.lab, X, Y);
    case 'steel':
      return refTile(TILE_PAL.steel, X, Y);
    case 'navy':
    case 'wood':
      return refTile(TILE_PAL.navy, X, Y);
    case 'walnut':
      return refTile(TILE_PAL.deep, X, Y);
    case 'concrete':
      return refTile(TILE_PAL.concrete, X, Y);
    case 'hall':
      return refTile(TILE_PAL.hall, X, Y);
    case 'clinic':
      return refTile(TILE_PAL.clinic, X, Y);
    case 'checker': {
      // Cafeteria: light tiles with every other tile a shade darker.
      const t = refTile(TILE_PAL.light, X, Y);
      return ((X >> 4) + (Y >> 4)) % 2 ? t : C(dk(rgbHex(t), 0.06));
    }
    case 'carpet-red':
    case 'carpet-teal': {
      // Lecture hall and the Director's quarters: a deep navy carpet with a fine woven grid.
      const [a, b, c] = kind === 'carpet-red' ? ['#263b5a', '#21344f', '#30496b'] : ['#2b4561', '#253d56', '#355373'];
      if ((X & 3) === 0 && (Y & 3) === 0) return C(c);
      return C((X + Y * 3) % 5 === 0 || (X * 3 + Y) % 7 === 0 ? b : a);
    }
    case 'gym': {
      const t = refTile(TILE_PAL.navy, X, Y);
      const tx = X >> 4;
      const ty = Y >> 4;
      if ((tx % 6 === 0 && (X & 15) < 2) || (ty % 5 === 0 && (Y & 15) < 2)) return C('#e8b838');
      return t;
    }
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
  kind: 'panel' | 'plaster' | 'tile' | 'padded' | 'hedge' | 'wood' | 'brick' | 'concrete';
}

/** The building's outside wall, seen from a courtyard or yard. */
const EXTERIOR_FACE: FaceStyle = { face: '#c3c9cf', seam: '#949ca6', lower: '#5d6774', lowerH: 4, kind: 'panel' };

/** One wall style for every room and for walls built on open ground (Mike: a single standard wall). */
const STD_FACE: FaceStyle = { face: '#c8cfd6', seam: '#8e98a4', lower: '#2f405a', lowerH: 4, stripe: '#5fd6ff', kind: 'panel' };

/** The Library's wall types (WALL_STYLES): a room's inside walls, or a wall standing on its own. */
const WALL_FACE: Record<string, FaceStyle> = {
  panel: STD_FACE,
  walnut: { face: '#6e4a31', seam: '#3f2818', lower: '#33200f', lowerH: 3, trim: '#9a6c45', kind: 'wood' },
  brick: { face: '#9a4a37', seam: '#cdbca6', lower: '#6f6b66', lowerH: 2, kind: 'brick' },
  tile: { face: '#e6edef', seam: '#b9c6cb', lower: '#9cc7b6', lowerH: 5, kind: 'tile' },
  padded: { face: '#ebe5d4', seam: '#c9c0a8', lower: '#d4ccb6', lowerH: 2, kind: 'padded' },
  concrete: { face: '#8f9295', seam: '#6f7276', lower: '#6c6f73', lowerH: 2, kind: 'concrete' },
  obsidian: { face: '#2b2831', seam: '#b8933c', lower: '#16141a', lowerH: 4, trim: '#d8b45a', stripe: '#e0c070', kind: 'panel' },
};
/** One pixel of a wall type's back-wall face (hp pixels above the floor line, of a face `total` tall). */
export function wallFacePx(id: string, X: number, hp: number, total: number): RGB {
  return backPx(wallFace(id), X, hp, total, true);
}
/** The light strip along the top of a wall type's back wall, if it has one. */
export function wallStripe(id: string): string | undefined {
  const st = wallFace(id);
  return st.kind === 'panel' ? st.stripe : undefined;
}
/** A wall type's face ('' or unknown = the standard panel). */
export function wallFace(id: string | undefined): FaceStyle {
  return (id && WALL_FACE[id]) || STD_FACE;
}
const FACE: Record<RoomTheme, FaceStyle> = {
  security: STD_FACE,
  command: STD_FACE,
  observation: STD_FACE,
  interview: STD_FACE,
  'memory-lab': STD_FACE,
  'simulation-lab': STD_FACE,
  isolation: STD_FACE,
  medical: STD_FACE,
  residential: STD_FACE,
  cafeteria: STD_FACE,
  archive: STD_FACE,
  hallway: STD_FACE,
  courtyard: STD_FACE,
  yard: STD_FACE,
  garden: STD_FACE,
  lecture: STD_FACE,
  library: STD_FACE,
  training: STD_FACE,
  experiment: STD_FACE,
  quarters: STD_FACE,
};

/** Wall tops: light grey panel coping, as in the reference room. */
const CAP = '#c9cfd6';
const CAP_HI = '#eef1f4';
const CAP_LO = '#98a1ac';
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
  const manual = new Set(facility.rooms.filter(r => r.manualWalls).map(r => r.id));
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
      if (manual.has(area)) continue;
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
const SF = WALL_SIDE_OUT;
const BF = WALL_PARTITION_OUT;
const TH = 7;
const DROP = FACE_DROP;
/** How far the side and front walls lean in over the edge of the floor. */
const SI = WALL_SIDE_IN;
const BI = WALL_FRONT_IN;

interface Box {
  id: string;
  theme: RoomTheme;
  outdoor: boolean;
  r: { x: number; y: number; w: number; h: number };
  /** The room's wall type (WALL_STYLES id). */
  wall?: string;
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
  const up = hp - lowerH;
  if (st.kind === 'panel') {
    if (hp === lowerH && st.trim) return C(st.trim);
    if (straight && X % 16 === 0) return C(st.seam ?? dk(st.face, 0.12));
    if (hp === lowerH + Math.floor((total - lowerH) * 0.48)) return C(st.seam ?? dk(st.face, 0.12));
    if (straight && X % 16 === 1) return C(lt(st.face, 0.08));
  } else if (st.kind === 'tile') {
    // Small square glazed tiles: grout every 4 pixels both ways, a soft shine on each.
    if (up % 4 === 3 || (straight && X % 4 === 3)) return C(st.seam ?? dk(st.face, 0.08));
    if (up % 4 === 2 && X % 4 === 0) return C(lt(st.face, 0.05));
  } else if (st.kind === 'wood') {
    // Upright boards 4 px wide (a groove, a lit edge, grain), with a rail across the middle.
    if (hp === lowerH && st.trim) return C(st.trim);
    const rail = lowerH + Math.floor((total - lowerH) * 0.5);
    if (hp === rail) return C(st.trim ?? lt(st.face, 0.1));
    if (hp === rail - 1) return C(dk(st.face, 0.2));
    if (straight && X % 4 === 0) return C(st.seam ?? dk(st.face, 0.22));
    if (straight && X % 4 === 1) return C(lt(st.face, 0.06));
    const g = h2(X, hp >> 2, 71);
    if (g < 0.18) return C(dk(st.face, 0.08));
    if (g > 0.9) return C(lt(st.face, 0.05));
  } else if (st.kind === 'brick') {
    // Running bond: courses 4 px tall (3 brick + 1 mortar), bricks 8 px long, every other course offset.
    const row = Math.floor(up / 4);
    if (up % 4 === 3) return C(st.seam!);
    const bx = X + (row % 2) * 4;
    if (bx % 8 === 0) return C(st.seam!);
    const v = h2(Math.floor(bx / 8), row, 72);
    const base = v < 0.3 ? dk(st.face, 0.1) : v > 0.8 ? lt(st.face, 0.07) : st.face;
    return C(up % 4 === 0 ? lt(base, 0.05) : base);
  } else if (st.kind === 'concrete') {
    // Poured in 16 px forms: a faint joint, two tie holes per form, a mottled surface.
    if (straight && X % 16 === 0) return C(st.seam!);
    const mid = Math.floor((total - lowerH) / 2);
    if ((X % 16 === 4 || X % 16 === 12) && (up === mid - 3 || up === mid + 4)) return C(dk(st.face, 0.32));
    const g = h2(X >> 1, hp >> 1, 73);
    if (g < 0.22) return C(dk(st.face, 0.05));
    if (g > 0.86) return C(lt(st.face, 0.04));
  } else if (st.kind === 'plaster') {
    if (hp === lowerH && st.trim) return C(st.trim);
  } else if (st.kind === 'padded') {
    // Quilted diamonds with a button where the seams cross.
    const a = (((X + up) % 6) + 6) % 6;
    const b = (((X - up) % 6) + 6) % 6;
    if (a === 0 && b === 0) return C(dk(st.face, 0.24));
    if (a === 0 || b === 0) return C(st.seam ?? dk(st.face, 0.1));
    if (a === 1 || b === 1) return C(lt(st.face, 0.04));
  }
  return C(st.face);
}

/** A pixel of a side wall, u from the floor edge (0) out to the rim (1). */
function sidePx(st: FaceStyle, Y: number, u: number): RGB {
  const face = dk(st.face, 0.26);
  if (st.lower && u <= 0.34) return C(dk(st.lower, 0.2));
  if (u > 0.84) return C(dk(face, 0.12));
  if (st.kind === 'panel' && Y % 16 === 0) return C(dk(face, 0.14));
  if (st.kind === 'brick' && (Y % 4 === 3 || (Y % 8 < 4 ? u > 0.6 && u < 0.7 : false))) return C(dk(st.seam!, 0.2));
  if (st.kind === 'tile' && Y % 4 === 3) return C(dk(st.seam!, 0.2));
  if (st.kind === 'wood' && Y % 4 === 0) return C(dk(face, 0.16));
  if (st.kind === 'padded' && Y % 6 === 0) return C(dk(face, 0.08));
  if (st.kind === 'concrete' && h2(Y >> 1, Math.round(u * 4), 74) < 0.2) return C(dk(face, 0.05));
  return C(face);
}

/** A pixel of a front wall's inner face, w from the floor edge (0) up to the rim (1). */
function frontPx(st: FaceStyle, X: number, w: number, straight: boolean, post: boolean): RGB {
  const height = BF + BI;
  const hp = Math.min(height - 1, Math.round((1 - w) * height));
  if (hp === height - 1) return C(lt(st.trim ?? st.face, 0.24));
  if (hp === height - 3 || hp === 0) return C(dk(st.face, 0.45));
  return pilaster(st, X, hp, height, post) ?? backPx(st, X, hp, height, straight);
}

/** Scale a colour's brightness. */
function shadeRGB(c: RGB, k: number): RGB {
  return [Math.min(255, Math.round(c[0] * k)), Math.min(255, Math.round(c[1] * k)), Math.min(255, Math.round(c[2] * k))];
}

/** Square post caps and coping shared by the placed wall and its Library sample. */
function wallCapPixel(u: number, v: number, pillar: boolean, top: string, edge: string, cap: string): RGB {
  if (pillar && u >= 1 && u <= 14 && v >= 1 && v <= 14) {
  const ring = u === 1 || v === 1 ? lt(cap, 0.28) : u === 14 || v === 14 ? dk(cap, 0.42) : u === 2 || v === 2 ? lt(cap, 0.12) : null;
  const inner = u >= 5 && u <= 10 && v >= 5 && v <= 10 ? (u === 5 || v === 5 ? dk(cap, 0.3) : u === 10 || v === 10 ? lt(cap, 0.2) : dk(cap, 0.08)) : null;
  return C(ring ?? inner ?? cap);
}
  return C(u === 0 || v === 0 ? dk(top, 0.3) : u === 1 || v === 1 ? edge : (u + v) % 7 === 0 && !pillar ? dk(top, 0.08) : top);
}

/**
 * A pilaster on a back wall under a pillar's cap (the square-capped pillars of the lab's and hall's
 * walls): a raised band 8 px wide in the wall's own stone, lit on its left, shaded on its right,
 * with a capital at the top and a plinth at the foot. Null off the pilaster.
 */
function pilaster(st: FaceStyle, X: number, hp: number, total: number, on: boolean): RGB | null {
  if (!on) return null;
  const i = X % T;
  if (i < 4 || i > 11) return null;
  const base = lt(st.face, 0.1);
  const cap = st.trim ?? lt(st.face, 0.22);
  if (hp >= total - 4) return C(hp === total - 1 ? dk(cap, 0.3) : hp === total - 4 ? dk(cap, 0.2) : i === 4 ? lt(cap, 0.2) : cap);
  if (hp <= 2) return C(hp === 2 ? lt(st.lower ?? base, 0.18) : dk(st.lower ?? base, 0.1));
  if (i === 4) return C(lt(base, 0.18));
  if (i === 11) return C(dk(base, 0.35));
  if (i === 10) return C(dk(base, 0.12));
  return C(st.kind === 'brick' || st.kind === 'wood' || st.kind === 'tile' ? base : base);
}

// ---------------------------------------------------------------- doors in the walls

/**
 * What a door shows at each pixel of its picture. A door sits flush in the wall it is in and shows
 * on every inner face that wall has: the back wall of the room below it (the door seen whole), the
 * front wall of the room above it (seen from above and behind, foreshortened), the left or right
 * wall of the rooms beside it (turned to the wall's angle). Between the faces, inside the wall's
 * thickness, is the doorway seen from above. `other`: a neighbouring face (a corner), left as it is.
 */
export const DOOR_VIEW = { none: 0, back: 1, left: 2, right: 3, front: 4, top: 5, other: 6 } as const;

export interface DoorLook {
  /** The picture's rectangle, in world pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** DOOR_VIEW for each world pixel of the rectangle, row by row. */
  px: Uint8Array;
  /** Which faces it shows on. */
  back: boolean;
  front: boolean;
  left: boolean;
  right: boolean;
  horizontal: boolean;
  /** Its first tile and how many tiles wide. */
  tx: number;
  ty: number;
  len: number;
  /** The doorway seen from above: its extent across the wall (world px from the door tile's edge). */
  top: { a: number; b: number };
  /** For the new material elevations, each door column follows the wall's actual rails. */
  elevations?: { back: (WallElevation | undefined)[]; front: (WallElevation | undefined)[] };
  /** Its status light: centre and size (world pixels). */
  light: { x: number; y: number; w: number; h: number };
  /** Draw order: in front of what stands behind the wall, behind what stands in front of it. */
  depth: number;
  /** The shape (faces and cut corners), for caching its picture. */
  key: string;
}

/** The walls' inner faces (pixels): back wall height in its tile, side and front bands. */
export const DOOR_GEOM = { TH, SF, SI, BF, BI, DROP } as const;

/** The geometry of the room boxes' walls, as paintBox draws them (see there). */
const SW = SF + SI;
function wallRuns(start: number, end: number, joined: (at: number) => boolean): { start: number; end: number }[] {
  const runs: { start: number; end: number }[] = [];
  for (let at = start; at < end;) {
    if (!joined(at)) {
      at++;
      continue;
    }
    const first = at++;
    while (at < end && joined(at)) at++;
    runs.push({ start: first, end: at });
  }
  return runs;
}

/** Keep the lamp centred between the posts even at a corner, jamb or short last bay. */
function materialBay(x: number, start: number, end: number): { u: number; post: boolean } {
  const width = end - start;
  const cap = Math.min(10, width / 4);
  const bays = Math.max(1, Math.round(width / MATERIAL_BAY));
  const pitch = (width - cap) / bays;
  const local = x - start;
  const offset = (local - cap) % pitch;
  if (local < cap) return { post: true, u: local / cap };
  if (offset >= pitch - cap) return { post: true, u: (offset - (pitch - cap)) / cap };
  return { post: false, u: offset / (pitch - cap) };
}

/** Straight runs have columns at their ends and between panels. Doors break the run. */
function materialBays(
  x0: number,
  x1: number,
  spanAt: (x: number) => ReturnType<MaterialWallShell['horizontal']>,
  closed: (tx: number) => boolean,
): ReturnType<typeof wallRuns> {
  return wallRuns(x0, x1, (x) => {
    const span = spanAt(x);
    return !!span && span.mitre === 0 && closed(span.tx);
  });
}

function backHeight(floor: FacilityFloor, x: number, y: number): number {
  return tileAtF(floor, x, y) === TILE.ROCK || floor.areas[y * floor.width + x] === OPEN_GROUND
    ? TH + TALL_EXTRA : TH;
}

interface FaceEnv {
  floor: FacilityFloor;
  solid(x: number, y: number): boolean;
  outdoors(x: number, y: number): boolean;
}

function boxMaterialShell(bx: Pick<Box, 'r' | 'outdoor' | 'wall'>, env: FaceEnv): MaterialWallShell | undefined {
  if (bx.outdoor || wallMaterial(bx.wall) === undefined) return undefined;
  return materialWallShell(bx.r, env.solid, env.outdoors, (tx) => {
    const height = backHeight(env.floor, tx, bx.r.y - 2);
    return height === TH ? height : height + MATERIAL_BACK_RISE;
  });
}

/** Select the wall the player sees, including the faces that project past their grid tile. */
export function materialRoomAt(facility: Facility, wx: number, wy: number): Room | undefined {
  const x = Math.floor(wx);
  const y = Math.floor(wy);
  const floor = facility.floors[0];
  const indoor = indoorAreaSet(facility);
  const env: FaceEnv = {
    floor,
    outdoors: (tx, ty) => !indoor.has(floor.areas[ty * floor.width + tx]),
    solid: (tx, ty) => {
      const tile = tileAtF(floor, tx, ty);
      return (isWall(tile) || tile === TILE.DOOR) && buildingWall(floor, indoor, tx, ty);
    },
  };
  // Later rooms paint above earlier rooms where a wall overlaps visually.
  for (let i = facility.rooms.length - 1; i >= 0; i--) {
    const room = facility.rooms[i];
    const { bounds: r, outdoor, wall } = room;
    if (x < r.x * T - SF - 2 || x >= (r.x + r.w) * T + SF + 2 ||
      y < r.y * T - TH - TALL_EXTRA - MATERIAL_BACK_RISE - MAX_CAP_RISE || y >= (r.y + r.h) * T + MATERIAL_FRONT_OUT) continue;
    const shell = boxMaterialShell({ r, outdoor: !!outdoor, wall }, env);
    if (!shell) continue;
    if (shell.faceAt(x, y) || shell.caps.some((c) => tileAtF(floor, c.tx, c.ty) === TILE.WALL && x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h)) return room;
    for (const front of [false, true]) {
      const span = shell.horizontal(front, x);
      if (!span || span.mitre || wy >= span.top || wy < span.top - columnRise(span.bottom - span.top)) continue;
      const ty = front ? r.y + r.h : r.y - 1;
      if (tileAtF(floor, span.tx, ty) === TILE.DOOR) continue;
      const bays = materialBays(r.x * T, (r.x + r.w) * T, (xx) => shell.horizontal(front, xx), (tx) => tileAtF(floor, tx, ty) !== TILE.DOOR);
      const bay = bays.find(({ start, end }) => wx >= start && wx < end);
      if (!bay) continue;
      const { post, u } = materialBay(wx, bay.start, bay.end);
      const cell = wallMaterial(floor.walls?.[ty * floor.width + span.tx]) ?? wallMaterial(wall)!;
      if (post && (elevationTexel(cell, u, wy - span.top, span.bottom - span.top, true) >>> 24) > 0) return room;
    }
  }
  return undefined;
}

/**
 * Which inner face of a room box paintBox draws at a pixel: 0 none, 1 back, 2 left, 3 right,
 * 4 front. Within one box the faces are drawn back, left, right, front (the last one wins).
 */
function boxFaceAt(bx: Box, X: number, Y: number, env: FaceEnv): number {
  const r = bx.r;
  const x0 = r.x * T;
  const x1 = (r.x + r.w) * T;
  const y0 = r.y * T;
  const y1 = (r.y + r.h) * T;
  const side = !bx.outdoor;
  const colOf = (x: number) => Math.min(r.x + r.w - 1, Math.max(r.x, Math.floor(x / T)));
  const rowOf = (y: number) => Math.min(r.y + r.h - 1, Math.max(r.y, Math.floor(y / T)));
  const top = (tx: number) => env.solid(tx, r.y - 1);
  const bottom = (tx: number) => env.solid(tx, r.y + r.h);
  const left = (ty: number) => env.solid(r.x - 1, ty);
  const right = (ty: number) => env.solid(r.x + r.w, ty);
  const th = (tx: number) => backHeight(env.floor, tx, r.y - 2);
  if (side) {
    // Front wall.
    if (Y >= y1 - BI && Y < y1 + BF && X >= x0 - SF && X < x1 + SF) {
      const last = r.y + r.h - 1;
      const bx0 = x0 + (left(last) ? SI : 0);
      const bx1 = x1 - (right(last) ? SI : 0);
      if (bottom(colOf(X)) && !(X < x0 && !left(last)) && !(X >= x1 && !right(last))) {
        const u = X < bx0 ? (bx0 - X) / SW : X >= bx1 ? (X - bx1 + 1) / SW : 0;
        if ((Y - (y1 - BI) + 1) / (BF + BI) >= u) return 4;
      }
    }
    // Side walls: right, then left.
    for (const dir of [1, -1] as const) {
      const i = dir < 0 ? x0 - 1 - X : X - x1;
      if (i < -SI || i >= SF) continue;
      const ctx = dir < 0 ? r.x : r.x + r.w - 1;
      const h = th(ctx);
      if (Y < y0 - h || Y >= y1 + BF) continue;
      if (!(dir < 0 ? left : right)(rowOf(Y))) continue;
      const u = (i + SI + 1) / SW;
      if (Y < y0 + DROP) {
        if (top(ctx)) {
          if (!(u > (y0 + DROP - Y) / (h + DROP))) continue;
        } else if (Y < y0) continue;
      }
      const iy1 = y1 - (bottom(ctx) ? BI : 0);
      if (Y >= iy1) {
        if (!bottom(ctx)) {
          if (Y >= y1) continue;
        } else if (!(u > (Y - iy1 + 1) / (BF + BI))) continue;
      }
      return dir < 0 ? 2 : 3;
    }
  }
  // Back wall.
  if (X >= x0 - (side ? SF : 0) && X < x1 + (side ? SF : 0)) {
    const tx = colOf(X);
    if (!top(tx) || (X < x0 && !left(r.y)) || (X >= x1 && !right(r.y))) return 0;
    const h = th(tx);
    if (Y < y0 - h || Y >= y0 + DROP) return 0;
    const ix0 = x0 + (side && left(r.y) ? SI : 0);
    const ix1 = x1 - (side && right(r.y) ? SI : 0);
    const u = X < ix0 ? (ix0 - X) / SW : X >= ix1 ? (X - ix1 + 1) / SW : 0;
    if ((y0 + DROP - Y) / (h + DROP) >= u) return 1;
  }
  return 0;
}

/** The room boxes whose walls paintBox draws, in its order. */
function boxesOf(facility: Facility): Box[] {
  const boxes: Box[] = [];
  for (const r of facility.rooms) boxes.push({ id: r.id, theme: r.theme, outdoor: !!r.outdoor, r: r.bounds, wall: r.wall });
  for (const h of facility.hallways) if (!h.outdoor) for (const rc of h.rects) boxes.push({ id: h.id, theme: 'hallway', outdoor: false, r: rc });
  return boxes;
}

/**
 * Where a door shows and how: its picture's rectangle and, pixel by pixel, which of its views goes
 * there (DOOR_VIEW). Worked out from the same walls the building paints, so the door fills exactly
 * the faces round it, cut at the corners like them, and nothing hangs outside the wall.
 */
export function doorLook(facility: Facility, d: Pick<Door, 'tiles' | 'orientation' | 'floorId'>): DoorLook {
  const floor = facility.floors.find((f) => f.id === d.floorId) ?? facility.floors[0];
  const indoor = indoorAreaSet(facility);
  const env: FaceEnv = {
    floor,
    outdoors: (x, y) => !indoor.has(floor.areas[y * floor.width + x]),
    solid: (x, y) => {
      const t = tileAtF(floor, x, y);
      return (t === TILE.WALL || t === TILE.GLASS || t === TILE.DOOR) && buildingWall(floor, indoor, x, y);
    },
  };
  const horizontal = d.orientation === 'horizontal';
  const tx = Math.min(...d.tiles.map((p) => p.x));
  const ty = Math.min(...d.tiles.map((p) => p.y));
  const len = d.tiles.length;
  // The most it can cover: its tiles, the faces on either side of them.
  const boxes = boxesOf(facility).filter((b) => b.r.x - 2 <= tx + len && tx <= b.r.x + b.r.w + 1 && b.r.y - 2 <= ty + len && ty <= b.r.y + b.r.h + 1);
  const shells = boxes.map((box) => boxMaterialShell(box, env));
  // A door beside a bevel can finish higher than the usual raised front edge.
  const rise = shells.some(Boolean) ? MATERIAL_FRONT_IN + T - BI : 0;
  const R = horizontal
    ? { x: tx * T, y: ty * T - BI - rise, w: len * T, h: T + BI + DROP + rise }
    : { x: tx * T - SI, y: ty * T, w: T + 2 * SI, h: len * T };
  const inDoor = (X: number, Y: number) => (horizontal ? Y >= ty * T && Y < (ty + 1) * T && X >= tx * T && X < (tx + len) * T : X >= tx * T && X < (tx + 1) * T && Y >= ty * T && Y < (ty + len) * T);
  const full = new Uint8Array(R.w * R.h);
  const elevations: DoorLook['elevations'] = horizontal && shells.some(Boolean) ? { front: [], back: [] } : undefined;
  const has = { back: false, front: false, left: false, right: false };
  for (let j = 0; j < R.h; j++)
    for (let i = 0; i < R.w; i++) {
      const X = R.x + i;
      const Y = R.y + j;
      let v: number = DOOR_VIEW.none;
      for (let k = boxes.length - 1; k >= 0; k--) {
        const shell = shells[k];
        const f = shell ? shell.faceAt(X, Y) : boxFaceAt(boxes[k], X, Y, env);
        if (!f) continue;
        const r = boxes[k].r;
        if (horizontal && f === 1 && r.y - 1 === ty) {
          v = DOOR_VIEW.back;
          if (shell && elevations) elevations.back[i] ??= shell.horizontal(false, X);
        } else if (horizontal && f === 4 && r.y + r.h === ty) {
          v = DOOR_VIEW.front;
          if (shell && elevations) elevations.front[i] ??= shell.horizontal(true, X);
        } else if (!horizontal && f === 2 && r.x - 1 === tx) v = DOOR_VIEW.left;
        else if (!horizontal && f === 3 && r.x + r.w === tx) v = DOOR_VIEW.right;
        else v = DOOR_VIEW.other;
        break;
      }
      if (v === DOOR_VIEW.none && inDoor(X, Y)) v = DOOR_VIEW.top;
      if (v === DOOR_VIEW.back) has.back = true;
      else if (v === DOOR_VIEW.front) has.front = true;
      else if (v === DOOR_VIEW.left) has.left = true;
      else if (v === DOOR_VIEW.right) has.right = true;
      full[j * R.w + i] = v;
    }
  // Trim to what it covers (a corner it does not reach stays out).
  let i0 = R.w;
  let i1 = -1;
  let j0 = R.h;
  let j1 = -1;
  for (let j = 0; j < R.h; j++)
    for (let i = 0; i < R.w; i++) {
      const v = full[j * R.w + i];
      if (v === DOOR_VIEW.none || v === DOOR_VIEW.other) continue;
      if (i < i0) i0 = i;
      if (i > i1) i1 = i;
      if (j < j0) j0 = j;
      if (j > j1) j1 = j;
    }
  const w = i1 - i0 + 1;
  const h = j1 - j0 + 1;
  const px = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px[j * w + i] = full[(j + j0) * R.w + i + i0];
  // The doorway seen from above: what is left of the wall's thickness between its faces.
  const a = horizontal ? (has.front ? BF : 0) : has.right ? SF : 0;
  const b = horizontal ? (has.back ? T - TH : T) : has.left ? T - SF : T;
  const mid = (a + b) / 2;
  // The light: just above the door's face where it has one, else on the doorway.
  const along = horizontal ? (has.back ? b - 1.5 : has.front ? a + 1.5 : mid) : has.left ? b - 1.5 : has.right ? a + 1.5 : mid;
  const light = horizontal ? { x: (tx + len / 2) * T, y: ty * T + (has.back && has.front ? mid : along), w: 4, h: 2 } : { x: tx * T + (has.left && has.right ? mid : along), y: (ty + len / 2) * T, w: 2, h: 4 };
  let hash = 2166136261;
  for (let k = 0; k < px.length; k++) hash = Math.imul(hash ^ px[k], 16777619);
  for (const span of [...(elevations?.back ?? []), ...(elevations?.front ?? [])]) {
    if (!span) continue;
    hash = Math.imul(hash ^ (span.top - ty * T), 16777619);
    hash = Math.imul(hash ^ (span.bottom - span.top), 16777619);
    hash = Math.imul(hash ^ Number(span.upright), 16777619);
  }
  return {
    x: R.x + i0,
    y: R.y + j0,
    w,
    h,
    px,
    ...has,
    horizontal,
    tx,
    ty,
    len,
    top: { a, b },
    elevations,
    light,
    // A door in a back or front wall: in front of what stands beyond it, behind the room below. In
    // a side wall it is part of the wall, so anyone beside it or walking through stands in front.
    depth: 10 + (horizontal ? (ty + 1) * T - 0.5 : ty * T - 0.5),
    key: `${horizontal ? 'h' : 'v'}${len}-${R.x + i0 - tx * T}.${R.y + j0 - ty * T}.${w}x${h}-${(hash >>> 0).toString(36)}`,
  };
}

/**
 * A wall type's picture for the Library, with the material's panel and a column at each end.
 */
export function wallSwatch(id: string): string {
  const cell = wallMaterial(id);
  if (cell !== undefined && wallArtLoaded()) {
    const width = 46 * WALL_SCALE;
    const faceHeight = 42;
    const rise = Math.ceil(columnRise(faceHeight) * WALL_SCALE);
    const height = faceHeight * WALL_SCALE + rise;
    const post = 9 * WALL_SCALE;
    const swatch = canvas(width, height);
    const ctx = swatch.getContext('2d')!;
    const img = ctx.createImageData(width, height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const depth = (y + 0.5 - rise) / WALL_SCALE;
      const c = x < post ? elevationTexel(cell, (x + 0.5) / post, depth, faceHeight, true)
        : x >= width - post ? elevationTexel(cell, (x + 0.5 - (width - post)) / post, depth, faceHeight, true)
          : elevationTexel(cell, (x + 0.5 - post) / (width - 2 * post), depth, faceHeight, false);
      const i = (y * width + x) * 4;
      img.data[i] = c & 255;
      img.data[i + 1] = c >>> 8 & 255;
      img.data[i + 2] = c >>> 16 & 255;
      img.data[i + 3] = c >>> 24;
    }
    ctx.putImageData(img, 0, 0);
    return swatch.toDataURL();
  }
  const st = wallFace(id);
  const W = 3 * T;
  const capH = 7;
  const top = dk(st.face, 0.5);
  const edge = lt(top, 0.16);
  const cap = st.trim ?? lt(st.face, 0.06);
  const faceH = TH + TALL_EXTRA + DROP;
  const floorH = 6;
  const H = capH + faceH + floorH;
  const px: RGB[] = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let c: RGB;
      if (y === 0 || y === capH - 1) c = C(OUT);
      else if (y < capH) c = wallCapPixel(x % T, Math.round(y * (T - 1) / (capH - 1)), x < T || x >= W - T, top, edge, cap);
      else if (y < capH + faceH) {
        const hp = capH + faceH - 1 - y;
        c = st.kind === 'panel' && st.stripe && y === capH + 2 ? C(st.stripe) : pilaster(st, x, hp, faceH, x < T || x >= W - T) ?? backPx(st, x, hp, faceH, true);
      } else if (y === capH + faceH) c = C(OUT);
      else {
        // Floor at the wall's foot, in the wall's shadow.
        const k = y - capH - faceH;
        c = C(k < 3 ? dk('#3a4a62', 0.24 - k * 0.07) : '#3a4a62');
      }
      px.push(c);
    }
  const S = 4;
  const cv = canvas(W * S, H * S);
  const g = cv.getContext('2d')!;
  const img = g.createImageData(W * S, H * S);
  for (let y = 0; y < H * S; y++)
    for (let x = 0; x < W * S; x++) {
      const c = px[Math.floor(y / S) * W + Math.floor(x / S)];
      const i = (y * W * S + x) * 4;
      img.data[i] = c[0];
      img.data[i + 1] = c[1];
      img.data[i + 2] = c[2];
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return cv.toDataURL();
}

function glassPx(X: number, Y: number, kind: number): RGB {
  const base = kind === 0 ? '#7cc4e4' : kind === 1 ? '#69b2d6' : '#74bade';
  return C(((X - Y * 2) % 19 + 19) % 19 < 2 ? '#d8f2fc' : base);
}

// ---------------------------------------------------------------- the building

export interface BuildingArt {
  /** Floors, walls and fixtures: W*T x H*T, rock left transparent. */
  base: HTMLCanvasElement;
  wallDetail?: WallDetail;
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

/**
 * clip: paint only this part of the picture (world pixels), for big open maps that are mostly
 * grass. The canvases then cover just the clip; the caller places them at (clip.x, clip.y).
 */
export function paintBuildingFront(facility: Facility, floor: FacilityFloor, clip?: { x: number; y: number; w: number; h: number }, opts: { roof?: boolean; detailedWalls?: boolean; faces?: (label: Int32Array, width: number) => void } = {}): BuildingArt {
  const W = floor.width;
  const H = floor.height;
  const PW = W * T;
  const PH = H * T;
  const cx = clip?.x ?? 0;
  const cy = clip?.y ?? 0;
  const cw = clip?.w ?? PW;
  const ch = clip?.h ?? PH;
  const themes = themeOfArea(facility);
  const indoor = indoorAreaSet(facility);
  const walls = wallInfo(floor);
  const tile = (x: number, y: number) => tileAtF(floor, x, y);
  const area = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? '' : floor.areas[y * W + x]);
  const kindAt = (x: number, y: number): FloorKind => FLOOR_OF[themes.get(area(x, y)) ?? 'hallway'];
  // A clipped paint (a part of the picture, after an edit) skips the work it can't show: every
  // pass below only reads what lies within a few pixels of what it paints, so the clipped picture
  // is pixel for pixel the same part of the whole one.
  // The tiles that can reach the part being painted (walls rise above theirs, faces lean past).
  const TX0 = Math.max(0, Math.floor(cx / T) - 2);
  const TY0 = Math.max(0, Math.floor(cy / T) - 2);
  const TX1 = Math.min(W, Math.ceil((cx + cw) / T) + 2);
  const TY1 = Math.min(H, Math.ceil((cy + ch) / T) + 3);
  const clipX = cx;
  const clipY = cy;
  const hit = (x: number, y: number, w: number, h: number, m = 0) => !clip || (x < cx + cw + m && x + w > cx - m && y < cy + ch + m && y + h > cy - m);

  // Floors, pixel by pixel.
  const buf = new PixelBuffer(cw, ch, cx, cy);
  const detail = opts.detailedWalls && wallArtLoaded() ? new WallDetail({ x: cx, y: cy, w: cw, h: ch }) : undefined;
  for (let ty = TY0; ty < TY1; ty++)
    for (let tx = TX0; tx < TX1; tx++) {
      if (!hit(tx * T, ty * T, T, T)) continue;
      const t = tile(tx, ty);
      if (floor.finish?.[ty * W + tx]?.startsWith('ops-floor-') && operationsFloor()) continue;
      const painted = floor.finish?.[ty * W + tx]?.startsWith('bd-floor-');
      // The biodome's tiles show its floor painting, laid in under the building at its own detail
      // (FacilityScene.paintedFloor): leave them clear here.
      if (painted && biodomeFloor()) continue;
      // (Floor laid in under a wall piece on rock is drawn too: the wall stands on it.)
      const finish = floor.finish?.[ty * W + tx] ?? '';
      if (!walkable(t) && (!finish || finish === 'void')) continue;
      let kind = kindAt(tx, ty);
      if (t === TILE.DOOR) kind = 'hall';
      const fin = finish;
      // Open ground that is grass or empty is drawn by the scene (the grass layer, or black).
      if (facility.site === 'open' && kind === 'grass' && (fin === 'grass' || fin === 'void' || !fin)) continue;
      if (fin) {
        for (let v = 0; v < T; v++)
          for (let u = 0; u < T; u++) {
            const X = tx * T + u;
            const Y = ty * T + v;
            buf.set(X, Y, finishPx(fin, X, Y) ?? floorPx(kind, X, Y));
          }
        continue;
      }
      if (facility.site === 'open' && kind === 'grass') continue;
      const court = !facility.groundsInit && area(tx, ty) === 'yard' && tx >= YARD_COURT.x && ty >= YARD_COURT.y && tx < YARD_COURT.x + YARD_COURT.w && ty < YARD_COURT.y + YARD_COURT.h;
      for (let v = 0; v < T; v++)
        for (let u = 0; u < T; u++) {
          const X = tx * T + u;
          const Y = ty * T + v;
          buf.set(X, Y, court ? courtPx(X, Y) : floorPx(kind, X, Y));
        }
    }
  // Door thresholds: a steel plate. (Not in the painted doorways of ready-made layouts, set in rock:
  // their own art draws the door.)
  const inRock = (d: Door) => {
    const a = d.tiles[0];
    const b = d.tiles[d.tiles.length - 1];
    return d.orientation === 'horizontal' ? tile(a.x - 1, a.y) === TILE.ROCK && tile(b.x + 1, b.y) === TILE.ROCK : tile(a.x, a.y - 1) === TILE.ROCK && tile(b.x, b.y + 1) === TILE.ROCK;
  };
  for (const d of facility.doors)
    if (!inRock(d)) for (const p of d.tiles) {
      const X = p.x * T;
      const Y = p.y * T;
      if (d.orientation === 'horizontal') {
        for (let u = 0; u < T; u++) for (let v = 0; v < T; v++) if (v < 3 || v > 12) buf.set(X + u, Y + v, C(v === 0 || v === 15 ? '#6a717a' : '#9aa1a9'));
      } else {
        for (let v = 0; v < T; v++) for (let u = 0; u < T; u++) if (u < 3 || u > 12) buf.set(X + u, Y + v, C(u === 0 || u === 15 ? '#6a717a' : '#9aa1a9'));
      }
    }

  // Light spilling in through each doorway: a widening path of brighter tiles into the room, the
  // signature of the reference room. Banded in three steps with a dithered edge, so it stays pixel art.
  const BEAM = C('#e6e9dc');
  const beamDoor = new Map<string, string>();
  for (const room of facility.rooms) {
    const ds = facility.doors.filter((d) => d.areaA === room.id || d.areaB === room.id);
    // Prefer a door in the top wall, then the widest door.
    const score = (d: (typeof ds)[number]) => (d.orientation === 'horizontal' && d.tiles[0].y < room.bounds.y + 1 ? 10 : 0) + d.tiles.length;
    const best = ds.sort((a, b) => score(b) - score(a))[0];
    if (best) beamDoor.set(room.id, best.id);
  }
  for (const d of facility.doors) {
    const xs = d.tiles.map((p) => p.x);
    const ys = d.tiles.map((p) => p.y);
    const cx = (Math.min(...xs) + Math.max(...xs) + 1) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys) + 1) / 2;
    const half = d.tiles.length / 2;
    const dirs = d.orientation === 'horizontal' ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]];
    for (const [dx, dy] of dirs) {
      const probe = d.tiles[0];
      const id = area(probe.x + dx, probe.y + dy);
      const th = themes.get(id);
      if (!id || !indoor.has(id) || !th || th === 'hallway' || th === 'isolation') continue;
      // One beam per room: from its main door (the reference's light comes from the back wall).
      if (beamDoor.get(id) !== d.id) continue;
      const room = facility.rooms.find((r) => r.id === id);
      if (!room) continue;
      const depth = dx ? room.bounds.w : room.bounds.h;
      const L = Math.min(depth * 0.9, 11);
      const x0 = room.bounds.x * T;
      const y0 = room.bounds.y * T;
      const x1 = (room.bounds.x + room.bounds.w) * T;
      const y1 = (room.bounds.y + room.bounds.h) * T;
      for (let Y = Math.max(y0, clipY), Ye = Math.min(y1, clipY + ch); Y < Ye; Y++)
        for (let X = Math.max(x0, clipX), Xe = Math.min(x1, clipX + cw); X < Xe; X++) {
          const along = dx ? (dx > 0 ? X / T - (cx + 0.5) : cx - 0.5 - X / T) : dy > 0 ? Y / T - (cy + 0.5) : cy - 0.5 - Y / T;
          if (along < 0 || along > L) continue;
          const across = Math.abs(dx ? Y / T - cy : X / T - cx);
          const w = half + 0.2 + along * 0.32;
          if (across > w + 0.5) continue;
          if (!walkable(tile(X >> 4, Y >> 4))) continue;
          let a = 0.5 * Math.pow(1 - along / L, 0.7);
          // Soft dithered edge on the sides of the cone.
          const edge = across - w;
          if (edge > 0) a *= (X + Y) % 2 === 0 ? 0.5 : 0;
          const band = Math.round(a * 3) / 3;
          if (band > 0) buf.blend(X, Y, BEAM, band * 0.85);
        }
    }
  }

  // ---- Walls. Every room is a box seen from above with its four walls leaning outward, so all
  // their inner faces show: a tall back wall, narrow side walls, a low front wall and mitred
  // corners. A thin light rim runs along the wall tops between rooms; everything is outlined.
  // Which room box face covers each pixel, kept for the part being painted and a few pixels round
  // it (all any pass reads); a whole paint keeps it for the whole map.
  const LX = Math.max(0, cx - 8);
  const LY = Math.max(0, cy - 8);
  const LW = Math.min(PW, cx + cw + 8) - LX;
  const LH = Math.min(PH, cy + ch + 8) - LY;
  const label = new Int32Array(LW * LH);
  const lab = (X: number, Y: number) => (X < LX || Y < LY || X >= LX + LW || Y >= LY + LH ? 0 : label[(Y - LY) * LW + X - LX]);
  // Windows from the Library are drawn over their walls (windows.ts): their glass tiles are painted
  // as the wall they sit in, so the wall shows round each pane. Glass from before styles stays glass.
  const styled = new Set<number>();
  for (const w of facility.windows ?? []) for (const t of w.tiles) styled.add(t.y * W + t.x);
  const plainGlass = (tx: number, ty: number) => tile(tx, ty) === TILE.GLASS && !styled.has(ty * W + tx);
  let pillarAt: (tx: number, ty: number) => boolean = () => false;
  const RIM_GLASS = C('#bfe6f6');
  const openSite = facility.site === 'open';
  const buildingAt = (tx: number, ty: number) => {
    const t = tile(tx, ty);
    return isWall(t) && (openSite || buildingWall(floor, indoor, tx, ty));
  };
  // Each wall tile's type: its own (walls built from the Library), else the type of a room it bounds.
  const styleOfTile = new Map<number, string>();
  for (const r of facility.rooms) {
    if (!r.wall) continue;
    const b = r.bounds;
    for (let x = b.x - 1; x <= b.x + b.w; x++) for (const y of [b.y - 1, b.y + b.h]) styleOfTile.set(y * W + x, r.wall);
    for (let y = b.y; y < b.y + b.h; y++) for (const x of [b.x - 1, b.x + b.w]) styleOfTile.set(y * W + x, r.wall);
  }
  const tileStyle = (tx: number, ty: number) => floor.walls?.[ty * W + tx] || styleOfTile.get(ty * W + tx);
  const wallish = (tx: number, ty: number) => buildingAt(tx, ty) || (tile(tx, ty) === TILE.DOOR && buildingWall(floor, indoor, tx, ty));
  const doorBeside = (tx: number, ty: number) => tile(tx - 1, ty) === TILE.DOOR || tile(tx + 1, ty) === TILE.DOOR || tile(tx, ty - 1) === TILE.DOOR || tile(tx, ty + 1) === TILE.DOOR;
  /**
   * The walls built like the computer lab's and the speech hall's (Mike, 17 Dec): solid pillars with
   * square caps at every corner, junction, run end and door jamb, and every four tiles along a run.
   */
  pillarAt = (tx: number, ty: number) => {
    if (!buildingAt(tx, ty)) return false;
    const l = wallish(tx - 1, ty), r = wallish(tx + 1, ty), u = wallish(tx, ty - 1), d = wallish(tx, ty + 1);
    const h = l || r;
    const v = u || d;
    if ((h && v) || (!h && !v) || doorBeside(tx, ty)) return true;
    if (h) return !(l && r) || tx % 4 === 0;
    return !(u && d) || ty % 4 === 0;
  };
  for (let ty = TY0; ty < TY1; ty++)
    for (let tx = TX0; tx < TX1; tx++) {
      if (!hit(tx * T, ty * T - MAX_CAP_RISE, T, T + MAX_CAP_RISE) || !buildingAt(tx, ty)) continue;
      const glass = plainGlass(tx, ty);
      // A standalone wall has no room box to draw its face. Show a metal cap
      // and an exposed front panel on the southern edge of each connected run.
      const freestanding = openSite && !buildingWall(floor, indoor, tx, ty);
      const front = freestanding && !buildingAt(tx, ty + 1);
      const vertical = !wallish(tx - 1, ty) && !wallish(tx + 1, ty) && (wallish(tx, ty - 1) || wallish(tx, ty + 1));
      const style = tileStyle(tx, ty);
      const st = wallFace(style);
      const material = wallMaterial(style);
      // The new elevations already include the cap, rails and corner silhouettes.
      if (!freestanding && wallMaterial(styleOfTile.get(ty * W + tx)) !== undefined) continue;
      const top = dk(st.face, 0.5);
      const edge = lt(top, 0.16);
      const pillar = pillarAt(tx, ty);
      const cap = st.trim ?? lt(st.face, 0.06);
      if (!glass && material !== undefined) {
        const x = tx * T;
        const y = ty * T;
        const rise = pillar && !vertical ? columnRise(T) : 0;
        const art = (X: number, Y: number) => {
          if (vertical) return sideTexel(material, (X - x) / T, Y % (6 * T), 6 * T, false);
          const u = X - x;
          const post = pillar && u >= 4 && u < 12;
          return elevationTexel(material, post ? (u - 4) / 8 : (X % MATERIAL_BAY) / MATERIAL_BAY, Y - y, T, post);
        };
        if (detail) detail.paint(x, y - rise, x + T, y + T, art);
        else for (let v = -Math.round(rise); v < T; v++) for (let u = 0; u < T; u++) {
          const c = art(x + u + 0.5, y + v + 0.5);
          buf.blend(x + u, y + v, wallRGB(c), (c >>> 24) / 255);
        }
        continue;
      }
      for (let v = 0; v < T; v++) for (let u = 0; u < T; u++) {
        const X = tx * T + u;
        const Y = ty * T + v;
        let rim: RGB;
        if (glass) rim = RIM_GLASS;
        else rim = wallCapPixel(u, v, pillar, top, edge, cap);
        if (freestanding && vertical && u < SI && !(pillar && (v < 3 || v >= T - 3))) {
          rim = glass ? glassPx(X, Y, 1) : sidePx(st, Y, (u + 1) / SI);
        }
        const face = front && v >= 5;
        buf.set(X, Y, face ? (glass ? glassPx(X, Y, 0) : pilaster(st, X, T - 1 - v, T - 5, pillar) ?? backPx(st, X, T - 1 - v, T - 5, true)) : rim);
      }
    }
  const solid = (tx: number, ty: number) => {
    const t = tile(tx, ty);
    return (t === TILE.WALL || t === TILE.GLASS || t === TILE.DOOR) && buildingWall(floor, indoor, tx, ty);
  };
  const env: FaceEnv = { floor, solid, outdoors: (x, y) => !indoor.has(area(x, y)) };
  const boxes = boxesOf(facility);
  // A box paints from its raised wall caps to its front band and floor shadow;
  // the lines pass reads labels two pixels beyond the clip.
  const above = TH + TALL_EXTRA + MATERIAL_BACK_RISE + MAX_CAP_RISE;
  boxes.forEach((bx, bi) => {
    const r = bx.r;
    if (hit(r.x * T - SF - 2, r.y * T - above - 2, r.w * T + 2 * SF + 4, r.h * T + above + DROP + MATERIAL_FRONT_OUT + 6, 3)) paintBox(bx, bi + 1);
  });
  // (Tests: which room box's face covers each pixel, box * 4 + face.)
  opts.faces?.(label, LW);

  function paintBox(bx: Box, id: number): void {
    const r = bx.r;
    const st = bx.outdoor ? EXTERIOR_FACE : bx.wall ? wallFace(bx.wall) : FACE[bx.theme];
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
    const th = (tx: number) => backHeight(floor, tx, r.y - 2);
    const glassAt = (X: number, Y: number) => plainGlass(Math.floor(X / T), Math.floor(Y / T));
    const put = (X: number, Y: number, kind: number, c?: RGB, alpha = 1) => {
      if (X < 0 || Y < 0 || X >= PW || Y >= PH) return;
      if (X >= LX && Y >= LY && X < LX + LW && Y < LY + LH) label[(Y - LY) * LW + X - LX] = id * 4 + kind;
      if (!c) return;
      detail?.clearPixel(X, Y);
      if (alpha === 1) buf.set(X, Y, c);
      else buf.blend(X, Y, c, alpha);
    };
    const side = !bx.outdoor;
    const sw = SF + SI;
    const shell = boxMaterialShell(bx, env);
    if (shell) {
      paintMaterialBox(bx, shell, put);
      return;
    }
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
        put(X, Y, 0, glassAt(X, Y - (Y >= y0 ? T : 0)) ? glassPx(X, Y, 0) : pilaster(st, X, hp, h + DROP, X >= ix0 && X < ix1 && pillarAt(tx, r.y - 1)) ?? backPx(st, X, hp, h + DROP, X >= ix0 && X < ix1));
      }
      // Soft shadow on the floor at the foot of the wall.
      if (X >= ix0 && X < ix1) for (let k = 0; k < 3; k++) if (!lab(X, y0 + DROP + k)) buf.scale(X, y0 + DROP + k, 0.74 + k * 0.08);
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
          // (A pillar along the side wall stands out a shade, with its cap's line across it.)
          const ptx = dir < 0 ? r.x - 1 : r.x + r.w;
          const pty = Math.floor(Y / T);
          const pil = pillarAt(ptx, pty) && Y % T >= 2 && Y % T <= 13;
          const sc = sidePx(st, Y, u);
          put(X, Y, dir < 0 ? 1 : 2, glassAt(X, Y) ? glassPx(X, Y, 1) : pil ? (Y % T === 2 ? shadeRGB(sc, 1.35) : Y % T === 13 ? shadeRGB(sc, 0.6) : shadeRGB(sc, 1.14)) : sc);
        }
        if (i === -SI)
          for (let Y = y0 + DROP; Y < iy1; Y++) {
            if (!has(rowOf(Y))) continue;
            const fxp = dir < 0 ? X + 1 : X - 1;
            if (!lab(fxp, Y)) buf.scale(fxp, Y, 0.8);
          }
      }
    }
    // Front wall: the exterior fascia faces the camera, shared partitions show their inner face.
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
        put(X, Y, 3, glassAt(X, Y) ? glassPx(X, Y, 2) : frontPx(st, X, w, X >= bx0 && X < bx1, pillarAt(tx, r.y + r.h)));
      }
    }
  }

  function paintMaterialBox(bx: Box, shell: MaterialWallShell, put: (x: number, y: number, kind: number, c?: RGB, alpha?: number) => void): void {
    const r = bx.r;
    const material = wallMaterial(bx.wall)!;
    const at = (x: number, y: number) => wallMaterial(floor.walls?.[y * W + x]) ?? material;

    for (const side of shell.sides) {
      const kind = side.left ? 1 : 2;
      const runs = wallRuns(side.top, side.bottom, (y) => shell.sideTile(side, y) !== undefined);
      for (const { start, end } of runs) {
        for (let Y = Math.max(LY, start); Y < Math.min(LY + LH, end); Y++) {
          const ty = shell.sideTile(side, Y)!;
          const glass = plainGlass(side.tx, ty);
          const cell = at(side.tx, ty);
          const art = (X: number, y: number) => sideTexel(cell, (X - side.x) / SW, y - start, end - start, !side.left);
          if (detail && !glass && tile(side.tx, ty) !== TILE.DOOR) detail.paint(side.x, Y, side.x + SW, Y + 1, art);
          for (let X = side.x; X < side.x + SW; X++) {
            if (glass) put(X, Y, kind, glassPx(X, Y, 1));
            else if (detail) put(X, Y, kind);
            else {
              const c = art(X + 0.5, Y + 0.5);
              put(X, Y, kind, wallRGB(c), (c >>> 24) / 255);
            }
          }

        }
      }
    }

    for (const front of [false, true]) {
      const ty = front ? r.y + r.h : r.y - 1;
      const x0 = r.x * T;
      const x1 = (r.x + r.w) * T;
      const spans = Array.from({ length: x1 - x0 }, (_, i) => shell.horizontal(front, x0 + i));
      const bays = materialBays(x0, x1, (x) => spans[x - x0], (tx) => tile(tx, ty) !== TILE.DOOR);
      let bayIndex = 0;
      for (let X = Math.max(LX, x0); X < Math.min(LX + LW, x1); X++) {
        const profile = spans[X - x0];
        if (!profile) continue;
        const { tx, top, bottom } = profile;
        const cell = at(tx, ty);
        const glass = plainGlass(tx, ty);
        const kind = front ? 3 : 0;
        while (bayIndex < bays.length && X >= bays[bayIndex].end) bayIndex++;
        const bay = bays[bayIndex];
        const artAt = (x: number, span: NonNullable<typeof profile>) => {
          const panel = bay && x >= bay.start ? materialBay(x, bay.start, bay.end) : { u: 0.5, post: false };
          const height = span.bottom - span.top;
          const rise = panel.post && !span.mitre ? columnRise(height) : 0;
          return {
            rise,
            texel: (y: number) => span.mitre ? cornerTexel(cell, span.mitre, (y - span.top) / height, span.right)
              : elevationTexel(cell, panel.u, y - span.top, height, panel.post),
          };
        };
        if (detail && !glass && tile(tx, ty) !== TILE.DOOR) {
          for (let sx = 0; sx < WALL_SCALE; sx++) {
            const left = X + sx / WALL_SCALE;
            const centre = left + 0.5 / WALL_SCALE;
            const span = shell.horizontal(front, centre, true)!;
            const art = artAt(centre, span);
            detail.paint(left, span.top - art.rise, left + 1 / WALL_SCALE, span.bottom, (_x, y) => art.texel(y));
          }
        }
        const art = detail ? null : artAt(X + 0.5, profile);
        if (art && !glass) for (let Y = Math.max(LY, top - Math.round(art.rise)); Y < Math.min(LY + LH, top); Y++) {
          const c = art.texel(Y + 0.5);
          buf.blend(X, Y, wallRGB(c), (c >>> 24) / 255);
        }
        for (let Y = Math.max(LY, top); Y < Math.min(LY + LH, bottom); Y++) {
          const c = glass ? glassPx(X, Y, front ? 2 : 0) : art ? wallRGB(art.texel(Y + 0.5)) : undefined;
          put(X, Y, kind, c);
        }
        if (!front) for (let k = 0; k < 3; k++) if (!lab(X, bottom + k)) buf.scale(X, bottom + k, 0.74 + k * 0.08);
      }
    }
    for (const cap of shell.caps) {
      if (tile(cap.tx, cap.ty) !== TILE.WALL || !hit(cap.x, cap.y, cap.w, cap.h)) continue;
      const cell = at(cap.tx, cap.ty);
      const art = (x: number, y: number) => capTexel(cell, (x - cap.x) / cap.w, (y - cap.y) / cap.h, cap.mirror);
      if (detail) detail.paint(cap.x, cap.y, cap.x + cap.w, cap.y + cap.h, art);
      else for (let y = cap.y; y < cap.y + cap.h; y++) for (let x = cap.x; x < cap.x + cap.w; x++) {
        const c = art(x + 0.5, y + 0.5);
        buf.blend(x, y, wallRGB(c), (c >>> 24) / 255);
      }
    }
  }

  // Lines: near-black where a face meets the floor, the rim or another room; a dark seam where
  // two walls of the same room meet in a corner.
  const lines: [number, RGB][] = [];
  for (let Y = Math.max(0, cy - 1); Y < Math.min(PH, cy + ch + 1); Y++)
    for (let X = Math.max(0, cx - 1); X < Math.min(PW, cx + cw + 1); X++) {
      const l = lab(X, Y);
      if (!l || wallMaterial(boxes[(l >> 2) - 1]?.wall) !== undefined) continue;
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
        const n = lab(xx, yy);
        if (n === l) continue;
        if (!n || n >> 2 !== l >> 2) edge = true;
        else seam = true;
      }
      if (edge) lines.push([Y * PW + X, C(OUT)]);
      else if (seam) lines.push([Y * PW + X, C('#59606c')]);
    }
  for (const [i, c] of lines) {
    const x = i % PW;
    const y = Math.floor(i / PW);
    detail?.clearPixel(x, y);
    buf.set(x, y, c);
  }
  // The rim's outer edge (across doorways too, so the building's outline stays whole when a door
  // stands open).
  for (let ty = TY0; ty < TY1; ty++)
    for (let tx = TX0; tx < TX1; tx++) {
      if (!hit(tx * T, ty * T, T, T, 1)) continue;
      if (!buildingAt(tx, ty) && !(tile(tx, ty) === TILE.DOOR && buildingWall(floor, indoor, tx, ty))) continue;
      if (wallMaterial(styleOfTile.get(ty * W + tx)) !== undefined) continue;
      for (let v = 0; v < T; v++)
        for (let u = 0; u < T; u++) {
          const X = tx * T + u;
          const Y = ty * T + v;
          if (lab(X, Y)) continue;
          const out = (xx: number, yy: number) => {
            if (xx < 0 || yy < 0 || xx >= PW || yy >= PH) return true;
            const ntx = Math.floor(xx / T);
            const nty = Math.floor(yy / T);
            return !buildingAt(ntx, nty) && !lab(xx, yy) && !(tile(ntx, nty) === TILE.DOOR);
          };
          if (out(X - 1, Y) || out(X + 1, Y) || out(X, Y - 1) || out(X, Y + 1)) buf.set(X, Y, C(OUT));
        }
    }
  // Doorways: the opening behind each door, only in the faces the door shows on (what you see when
  // it stands open). The door's picture (doors.ts) covers exactly these pixels when it is shut.
  {
    const dark = C('#262c38');
    const sill = C('#9aa1a9');
    for (const d of facility.doors) {
      const dx0 = Math.min(...d.tiles.map((p) => p.x)) * T;
      const dy0 = Math.min(...d.tiles.map((p) => p.y)) * T;
      if (!hit(dx0 - T, dy0 - 3 * T, (d.tiles.length + 2) * T, (d.tiles.length + 4) * T)) continue;
      const look = doorLook(facility, d);
      const footY = (look.ty + 1) * T + DROP - 3;
      for (let j = 0; j < look.h; j++)
        for (let i = 0; i < look.w; i++) {
          const v = look.px[j * look.w + i];
          if (v !== DOOR_VIEW.back && v !== DOOR_VIEW.front && v !== DOOR_VIEW.left && v !== DOOR_VIEW.right) continue;
          const Y = look.y + j;
          detail?.clearPixel(look.x + i, Y);
          buf.set(look.x + i, Y, v === DOOR_VIEW.back && Y >= footY ? sill : dark);
        }
    }
  }

  const base = canvas(cw, ch);
  const g = base.getContext('2d')!;
  buf.flush(g);
  const s = new Spr(cw, ch, cx, cy);
  s.g.drawImage(base, cx, cy);

  // Garden hedges (walls that do not belong to the building).
  for (let ty = TY0; ty < TY1; ty++)
    for (let tx = TX0; tx < TX1; tx++) {
      const t = tile(tx, ty);
      if (isWall(t) && hit(tx * T, ty * T, T, T, T) && !buildingAt(tx, ty)) paintHedge(s, tx, ty, walls.face(tx, ty));
    }

  // A strip along the top of the back wall (the light strip of the standard panel, gold trim on
  // obsidian). No screens or windows come with a wall: glass is added from Doors & windows.
  for (const bx of boxes) {
    if (bx.outdoor) continue;
    const st = bx.wall ? wallFace(bx.wall) : FACE[bx.theme];
    const r = bx.r;
    if (wallMaterial(bx.wall) !== undefined || st.kind !== 'panel' || !st.stripe) continue;
    for (let tx = r.x; tx < r.x + r.w; tx++) {
      if (!solid(tx, r.y - 1) || tile(tx, r.y - 1) === TILE.DOOR || plainGlass(tx, r.y - 1)) continue;
      const h = backHeight(floor, tx, r.y - 2);
      // Painted into the wall itself (not the glow layer), so furniture in front of the wall covers it.
      s.r(tx * T, r.y * T - h + 2, T, 1, st.stripe);
    }
  }

  // Fixtures on the back walls.
  const fx = fixtures(facility, floor, themes, walls, indoor);
  for (const f of fx) {
    const th = themes.get(area(f.x, f.y + 1)) ?? 'hallway';
    const dark = th === 'observation' || th === 'simulation-lab';
    if (detail?.tiles.size) {
      const x = f.x * T;
      const y = f.y * T - T;
      const fixture = new Spr(f.w * T, 3 * T, x, y);
      drawFixture(fixture, f, dark);
      const data = fixture.g.getImageData(0, 0, fixture.c.width, fixture.c.height).data;
      for (let row = 0; row < fixture.c.height; row++) for (let col = 0; col < fixture.c.width; col++) {
        if (data[(row * fixture.c.width + col) * 4 + 3] === 255) detail.clearPixel(x + col, y + row);
      }
    }
    drawFixture(s, f, dark);
  }

  // The exterior for far views; left out when the scene paints it later (paintBuildingRoof).
  const roof = opts.roof === false ? { roof: canvas(1, 1), roofNight: canvas(1, 1), roofGlow: canvas(1, 1) } : paintRoof(facility, floor, indoor, themes, clip);
  return {
    base: s.c,
    wallDetail: detail,
    emissive: s.emissive ?? canvas(cw, ch),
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

/** Just the exterior (roof, facades and their lights) for far views, as paintBuildingFront paints it. */
export function paintBuildingRoof(facility: Facility, floor: FacilityFloor, clip?: { x: number; y: number; w: number; h: number }): Pick<BuildingArt, 'roof' | 'roofNight' | 'roofGlow'> {
  return paintRoof(facility, floor, indoorAreaSet(facility), themeOfArea(facility), clip);
}

function paintRoof(facility: Facility, floor: FacilityFloor, indoor: Set<string>, themes: Map<string, RoomTheme>, clip?: { x: number; y: number; w: number; h: number }): Pick<BuildingArt, 'roof' | 'roofNight' | 'roofGlow'> {
  const W = floor.width;
  const H = floor.height;
  // Canvas rows run ROOF_H further down than the floor's (see the note at the end).
  const cx = clip?.x ?? 0;
  const cy = clip?.y ?? 0;
  const PW = clip?.w ?? W * T;
  const PH = (clip?.h ?? H * T) + ROOF_H;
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

  const buf = new PixelBuffer(PW, PH, cx, cy);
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
  const night = new Spr(PW, PH, cx, cy);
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
  const s = new Spr(PW, PH, cx, cy);
  s.g.drawImage(roofC, cx, cy);
  const glow = new Spr(PW, PH, cx, cy);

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

export { CAP_H };
