/**
 * Procedural pixel art for the facility: per-room floors and wall finishes, 3/4-view walls with
 * caps and rim light, ambient occlusion, one-way glass, detailed furniture and the emissive
 * layers (screens, lamps, indicator LEDs) that glow through the lighting pass.
 *
 * Everything is drawn once into canvases and handed to the renderer as textures. Finished art can
 * replace any of it through assets/manifest.ts.
 */
import { groundLights } from '../front/groundsArt';
import { TILE, YARD_COURT, type Facility, type FacilityFloor, type FacilityObject, type LightDef, type RoomTheme } from '@institute/shared';
import { hash, mix, PAL, px, shade, vnoise, type Ctx } from './palette';
import { PixelBuffer, rgb, type RGB } from './pixelBuffer';

export const T = 16;

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  return c;
}

function ctx2d(c: HTMLCanvasElement): Ctx {
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

const walkable = (t: number) => t === TILE.FLOOR || t === TILE.HALL || t === TILE.DOOR;

// ---------------------------------------------------------------- floors
//
// Style: clean clusters, not noise. Every surface is a small hue-shifted ramp (cool teal shadows,
// warm highlights) with crisp seams, a 1px highlight on lit edges and only sparse, deliberate detail
// (tufts, chips, knots). Value and colour carry the read; per-pixel jitter is avoided.

interface FloorStyle {
  a: string;
  b: string;
  c?: string;
}

const FLOOR: Record<RoomTheme, FloorStyle> = {
  security: { a: '#6e7270', b: '#5e6262', c: '#d8a830' },
  command: { a: '#2c4c4a', b: '#264240', c: '#c89a48' },
  observation: { a: '#283048', b: '#222a40', c: '#38425e' },
  interview: { a: '#767a72', b: '#6a6e68' },
  'memory-lab': { a: '#a8ccc0', b: '#98bcb2', c: '#d8f0e8' },
  'simulation-lab': { a: '#34485a', b: '#2c3e50', c: '#5ad8e8' },
  isolation: { a: '#d0ccb8', b: '#b8b4a2' },
  medical: { a: '#bccac6', b: '#a8b8b4', c: '#5ab09a' },
  residential: { a: '#8a5e38', b: '#7a5030', c: '#9a6a40' },
  cafeteria: { a: '#e6d6a6', b: '#5a7a48' },
  archive: { a: '#5e3a26', b: '#4e301e', c: '#6e4630' },
  hallway: { a: '#7a7c76', b: '#6e706a', c: '#d8b040' },
  courtyard: { a: '#aaa490', b: '#98927e', c: '#5c8a3c' },
  yard: { a: '#6ab04a', b: '#5aa042', c: '#3c7a6a' },
  garden: { a: '#c8b88e', b: '#b4a47c', c: '#6a9a3e' },
  lecture: { a: '#6a2a32', b: '#5c242c', c: '#d8a848' },
  library: { a: '#6a3e28', b: '#5c3422', c: '#7a4a2e' },
  training: { a: '#4a5866', b: '#3e4a58', c: '#e8b030' },
  experiment: { a: '#ccd6da', b: '#b8c4ca', c: '#8aa4b0' },
  quarters: { a: '#245252', b: '#1e4646', c: '#c89a48' },
};

const hex = (h: string): RGB => rgb(h);
const lit = (h: string) => rgb(shade(h, 0.22));
const dim = (h: string) => rgb(shade(h, -0.22));
const seam = (h: string) => rgb(shade(h, -0.45));

/** Grass with clustered tufts and the odd flower: the reference look for lawns. */
function grassPixel(X: number, Y: number, a: string, b: string): RGB {
  // Darker patches with hard edges, then little "^" tufts.
  const patch = vnoise(X, Y, 22, 17) > 0.62;
  const base = patch ? b : a;
  const cx = X % 9;
  const cy = Y % 8;
  const cell = hash(Math.floor(X / 9), Math.floor(Y / 8), 23);
  if (cell > 0.55) {
    const ox = 2 + Math.floor(cell * 4);
    if ((cy === 4 && cx === ox) || (cy === 5 && (cx === ox - 1 || cx === ox + 1))) return lit(base);
    if (cy === 6 && cx >= ox - 1 && cx <= ox + 1) return dim(base);
  }
  if (cell < 0.03 && cx === 4 && cy === 3) return hash(X, Y, 3) > 0.5 ? hex('#f4e6a0') : hex('#f0f0e6');
  return hex(base);
}

/** Paint one floor pixel. X, Y are global pixel coordinates; u, v are within the tile. */
function floorPixel(theme: RoomTheme, X: number, Y: number, u: number, v: number, tx: number, ty: number): RGB {
  const f = FLOOR[theme];
  switch (theme) {
    case 'security':
    case 'hallway': {
      // Big poured slabs with a seam, a lit lip and the occasional hairline crack.
      const S = theme === 'hallway' ? 48 : 32;
      const sx = X % S;
      const sy = Y % S;
      if (sx === 0 || sy === 0) return seam(f.a);
      if (sx === 1 || sy === 1) return lit(f.a);
      const slab = hash(Math.floor(X / S), Math.floor(Y / S), 4);
      const base = slab > 0.5 ? f.a : f.b;
      if (slab > 0.8 && Math.abs(sx - sy - 6) < 1 && sx > 6 && sx < S - 8) return dim(base);
      if (theme === 'hallway' && ((X + Y) % 64) < 4) return lit(base);
      return hex(base);
    }
    case 'interview':
    case 'command': {
      const on = (tx + ty) % 2 === 0;
      const base = on ? f.a : f.b;
      if (u === 0 || v === 0) return seam(f.a);
      if (u === 1 || v === 1) return lit(base);
      if (theme === 'command' && hash(X, Y, 8) > 0.996) return hex(f.c!);
      return hex(base);
    }
    case 'observation': {
      // Navy carpet with a small diamond motif.
      const mx = X % 8;
      const my = Y % 8;
      if (Math.abs(mx - 4) + Math.abs(my - 4) === 2) return hex(f.c!);
      return hex((Math.floor(X / 8) + Math.floor(Y / 8)) % 2 ? f.a : f.b);
    }
    case 'memory-lab':
    case 'medical':
    case 'experiment': {
      const G = theme === 'experiment' ? 16 : 8;
      const gx = X % G;
      const gy = Y % G;
      if (gx === 0 || gy === 0) return hex(f.b);
      if ((gx === 1 || gy === 1) && gx < G - 2 && gy < G - 2) return hex(shade(f.a, 0.35));
      if (theme === 'medical' && ty % 6 === 0 && v >= 6 && v <= 9) return hex(f.c!);
      if (theme === 'experiment' && gx === G - 1 && gy === G - 1) return hex(f.c!);
      return hex(f.a);
    }
    case 'simulation-lab':
    case 'training': {
      // Steel deck plates with rivets; the training hall adds a hazard border per plate.
      const P = theme === 'training' ? 32 : 16;
      const px_ = X % P;
      const py = Y % P;
      if (px_ === 0 || py === 0) return seam(f.a);
      if (px_ === 1 || py === 1) return lit(f.a);
      if ((px_ === 3 || px_ === P - 3) && (py === 3 || py === P - 3)) return lit(f.b);
      if (theme === 'simulation-lab' && px_ >= 5 && px_ <= 11 && py >= 5 && py <= 11 && px_ % 3 === 2 && py % 3 === 2) return seam(f.b);
      return hex((Math.floor(X / P) + Math.floor(Y / P)) % 2 ? f.a : f.b);
    }
    case 'isolation': {
      const cx = (X & 7) - 3.5;
      const cy = (Y & 7) - 3.5;
      if ((X & 7) === 0 && (Y & 7) === 0) return seam(f.b);
      const d = cx * cx + cy * cy;
      return d < 6 ? lit(f.a) : d < 14 ? hex(f.a) : hex(f.b);
    }
    case 'residential':
    case 'library': {
      // Staggered planks: per-plank tone, dark seams, a lit top row and the odd knot.
      const row = Y >> 2;
      const off = Math.floor(hash(row, 7) * 24);
      const plank = Math.floor((X + off) / 24);
      const tone = hash(plank, row, 4);
      const base = tone > 0.66 ? f.c! : tone > 0.33 ? f.a : f.b;
      if ((Y & 3) === 3) return seam(f.b);
      if ((X + off) % 24 === 0) return seam(f.b);
      if ((Y & 3) === 0) return lit(base);
      if (tone > 0.9 && (X + off) % 24 === 11 && (Y & 3) === 1) return seam(base);
      return hex(base);
    }
    case 'archive': {
      const bx = X >> 3;
      const by = Y >> 3;
      const vert = (bx + by) % 2 === 0;
      const strip = vert ? (X & 7) >> 1 : (Y & 7) >> 1;
      const edge = vert ? (X & 1) === 0 : (Y & 1) === 0;
      const base = (strip + bx) % 3 === 0 ? f.c! : strip % 2 ? f.a : f.b;
      return edge && strip === 0 ? seam(base) : hex(base);
    }
    case 'cafeteria': {
      const on = ((X >> 3) + (Y >> 3)) % 2 === 0;
      const base = on ? f.a : f.b;
      if ((X & 7) === 0 || (Y & 7) === 0) return dim(base);
      if (((X & 7) === 1 || (Y & 7) === 1) && on) return lit(base);
      return hex(base);
    }
    case 'courtyard': {
      // Outlined stone pavers: each stone lit on its top-left edge, shaded bottom-right.
      const row = Math.floor(Y / 16);
      const off = row % 2 ? 12 : 0;
      const pu = (X + off) % 24;
      const pv = Y % 16;
      const stone = hash(Math.floor((X + off) / 24), row, 6);
      const base = stone > 0.5 ? f.a : f.b;
      if (pu === 0 || pv === 0) return hash(X, Y, 2) > 0.7 ? hex(f.c!) : seam(f.b);
      if (pu === 1 || pv === 1) return lit(base);
      if (pu === 23 || pv === 15) return dim(base);
      return hex(base);
    }
    case 'yard': {
      const ctx = tx - YARD_COURT.x;
      const cty = ty - YARD_COURT.y;
      if (ctx >= 0 && cty >= 0 && ctx < YARD_COURT.w && cty < YARD_COURT.h) {
        const lx = X - YARD_COURT.x * T;
        const ly = Y - YARD_COURT.y * T;
        const cw = YARD_COURT.w * T;
        const ch = YARD_COURT.h * T;
        const line = lx === 3 || ly === 3 || lx === cw - 4 || ly === ch - 4 || lx === cw / 2;
        const ring = Math.abs(Math.hypot(lx - cw / 2, ly - ch / 2) - 18) < 0.7;
        if (line || ring) return hex('#f0ead6');
        return hex(f.c!);
      }
      return grassPixel(X, Y, f.a, f.b);
    }
    case 'garden': {
      // Raked gravel with clustered pebbles.
      const cell = hash(Math.floor(X / 5), Math.floor(Y / 5), 9);
      if (cell > 0.8 && X % 5 < 2 && Y % 5 < 2) return (X % 5) + (Y % 5) === 0 ? lit(f.b) : dim(f.b);
      return hex((Y + Math.round(Math.sin(X / 9) * 2)) % 6 === 0 ? f.b : f.a);
    }
    case 'lecture': {
      // Burgundy carpet in tiers: a step edge every two rows, gold border dots.
      const ry = (Y - 6 * T) % 32;
      if (Y >= 6 * T && ry === 0) return seam(f.a);
      if (Y >= 6 * T && ry === 1) return lit(f.a);
      if ((X % 8 === 4 && Y % 8 === 4)) return hex(f.b);
      return hex(f.a);
    }
    case 'quarters': {
      const mx = X % 12;
      const my = Y % 12;
      if (Math.abs(mx - 6) + Math.abs(my - 6) === 4) return hex(f.c!);
      if (Math.abs(mx - 6) + Math.abs(my - 6) < 2) return hex(f.b);
      return hex(f.a);
    }
    default:
      return hex(f.a);
  }
}

// ---------------------------------------------------------------- walls

export interface WallStyle {
  upper: string;
  lower: string;
  trim: string;
  kind: 'paint' | 'block' | 'wood' | 'acoustic' | 'tile' | 'steel' | 'padded' | 'paper' | 'shelves';
}

export const WALL: Record<RoomTheme, WallStyle> = {
  hallway: { upper: '#c4bea4', lower: '#56704c', trim: '#2c3a2c', kind: 'paint' },
  security: { upper: '#8a8e88', lower: '#6e7270', trim: '#d8a830', kind: 'block' },
  command: { upper: '#6a4430', lower: '#523222', trim: '#c89a48', kind: 'wood' },
  observation: { upper: '#3a4258', lower: '#2e3448', trim: '#56607a', kind: 'acoustic' },
  interview: { upper: '#869080', lower: '#6a7464', trim: '#3c443a', kind: 'paint' },
  'memory-lab': { upper: '#c8e0d6', lower: '#98bcb0', trim: '#5a8478', kind: 'tile' },
  'simulation-lab': { upper: '#3e5468', lower: '#30445a', trim: '#5ad8e8', kind: 'steel' },
  isolation: { upper: '#dcd8c4', lower: '#c4c0ac', trim: '#9a9682', kind: 'padded' },
  medical: { upper: '#e6ecea', lower: '#a8d4c6', trim: '#5a9a88', kind: 'tile' },
  residential: { upper: '#a08a5a', lower: '#6e4a2c', trim: '#ac7a48', kind: 'paper' },
  cafeteria: { upper: '#cad6a8', lower: '#6e8c5a', trim: '#3e5a36', kind: 'paint' },
  archive: { upper: '#5e3a26', lower: '#4a2c1c', trim: '#c89a48', kind: 'wood' },
  courtyard: { upper: '#aaa69a', lower: '#86827a', trim: '#3a3c3a', kind: 'paint' },
  yard: { upper: '#aaa69a', lower: '#86827a', trim: '#3a3c3a', kind: 'paint' },
  garden: { upper: '#aaa69a', lower: '#86827a', trim: '#3a3c3a', kind: 'paint' },
  lecture: { upper: '#7a3a2c', lower: '#5a2a20', trim: '#d8a848', kind: 'wood' },
  library: { upper: '#5e3a26', lower: '#4a2c1c', trim: '#c89a48', kind: 'shelves' },
  training: { upper: '#56626e', lower: '#46505c', trim: '#e8b030', kind: 'steel' },
  experiment: { upper: '#eef2f2', lower: '#d4dcde', trim: '#9ab4c0', kind: 'tile' },
  quarters: { upper: '#2e6060', lower: '#5a3a26', trim: '#c89a48', kind: 'paper' },
};

const OUTLINE = '#141c2c';

/**
 * The building's outside face, seen above open ground or a courtyard: board-formed concrete fins
 * with dark tinted glass between them and a steel sill. Window glow goes on the night layer.
 */
function facadeFace(buf: PixelBuffer, night: Ctx, tx: number, ty: number) {
  const x0 = tx * T;
  const y0 = ty * T;
  const conc = '#b4b0a4';
  for (let v = 0; v < T; v++)
    for (let u = 0; u < T; u++) {
      const X = x0 + u;
      const Y = y0 + v;
      const fx = X % 16;
      const fin = fx < 4;
      let c: RGB;
      if (v === 0) c = hex(OUTLINE);
      else if (v === 1) c = lit(conc);
      else if (v === 2 || v === 13) c = hex(conc);
      else if (v === 14) c = dim(conc);
      else if (v === 15) c = seam(conc);
      else if (fin) c = fx === 0 ? lit(conc) : fx === 3 ? dim(conc) : hex(conc);
      else {
        // Tinted glass with one clean diagonal reflection.
        const refl = ((X - Y * 2) % 23 + 23) % 23;
        c = refl < 2 ? hex('#7aa4b4') : v === 3 ? hex('#141e28') : hex(v < 8 ? '#22384a' : '#1c2e3e');
      }
      buf.set(X, Y, c);
    }
  if (hash(tx, ty, 9) > 0.35) {
    night.fillStyle = 'rgba(255,196,120,0.6)';
    night.fillRect(x0 + 4, y0 + 4, 12, 8);
    night.fillStyle = 'rgba(255,224,170,0.4)';
    night.fillRect(x0 + 5, y0 + 5, 10, 2);
  }
}

/** Clipped hedge bounding the open-air areas: scalloped leaf clusters, side face if open below. */
function hedgeTile(buf: PixelBuffer, tx: number, ty: number, faceBelow: boolean) {
  const x0 = tx * T;
  const y0 = ty * T;
  const ramp = ['#1c3a34', '#2e6040', '#46884a', '#6ab04e', '#9ad460'];
  for (let v = 0; v < T; v++)
    for (let u = 0; u < T; u++) {
      const X = x0 + u;
      const Y = y0 + v;
      if (faceBelow && v >= 11) {
        buf.set(X, Y, hex(v === 15 ? OUTLINE : v === 11 ? ramp[1] : ramp[0]));
        continue;
      }
      // Leaf clusters: 6px blobs, lit from the top-left.
      const cx = ((X + (Math.floor(Y / 6) % 2) * 3) % 6) - 2.5;
      const cy = (Y % 6) - 2.5;
      const d = cx * cx + cy * cy;
      const idx = d > 7 ? 1 : cx + cy < -2 ? 4 : cx + cy < 1 ? 3 : 2;
      buf.set(X, Y, hex(ramp[idx]));
    }
}

/** Paint the 3/4 front face of a wall tile (the side you see from the room below it). */
function wallFace(buf: PixelBuffer, tx: number, ty: number, theme: RoomTheme) {
  const s = WALL[theme];
  const x0 = tx * T;
  const y0 = ty * T;
  for (let v = 0; v < T; v++)
    for (let u = 0; u < T; u++) {
      const X = x0 + u;
      const Y = y0 + v;
      const upper = v < 9;
      const base = upper ? s.upper : s.lower;
      let c = hex(base);
      switch (s.kind) {
        case 'block':
          if (v % 5 === 3 || ((u + (Math.floor(v / 5) % 2) * 4) % 8 === 0 && v > 3)) c = dim(base);
          else if (v % 5 === 4) c = lit(base);
          break;
        case 'wood':
          if (X % 5 === 0) c = seam(base);
          else if (X % 5 === 1) c = lit(base);
          break;
        case 'shelves':
          if (v >= 3 && v < 13) {
            const shelf = (v - 3) % 5;
            if (shelf === 4) c = seam(base);
            else c = hex(BOOK[Math.floor(hash(Math.floor(X / 2), Math.floor((v - 3) / 5), 5) * BOOK.length)]);
            if (X % 2 === 1 && shelf < 4) c = rgb(shade(BOOK[Math.floor(hash(Math.floor(X / 2), Math.floor((v - 3) / 5), 5) * BOOK.length)], -0.2));
          }
          break;
        case 'acoustic':
          if (u % 3 === 1 && v % 3 === 1 && v > 3 && v < 13) c = dim(base);
          break;
        case 'tile':
          if (X % 4 === 0 || v % 4 === 0) c = dim(base);
          break;
        case 'steel':
          if (X % 16 === 0) c = seam(base);
          else if ((X % 16 === 2 || X % 16 === 13) && (v === 5 || v === 11)) c = lit(base);
          if (theme === 'training' && v >= 12) c = hex((X + v) % 6 < 3 ? '#e8b030' : '#1e2228');
          break;
        case 'padded':
          if (u % 8 === 0) c = dim(base);
          break;
        case 'paper':
          if (upper && X % 6 === 2 && v % 3 === 1) c = lit(base);
          if (!upper && X % 4 === 0) c = dim(base);
          break;
      }
      buf.set(X, Y, c);
    }
  // Cap (top edge seen from above), chair rail and skirting, outlined.
  buf.rect(x0, y0, T, 1, hex(OUTLINE));
  buf.rect(x0, y0 + 1, T, 1, hex(PAL.wallTopHi));
  buf.rect(x0, y0 + 2, T, 1, lit(s.upper));
  buf.rect(x0, y0 + 8, T, 1, hex(s.trim));
  buf.rect(x0, y0 + 9, T, 1, seam(s.lower));
  buf.rect(x0, y0 + 13, T, 2, seam(s.lower));
  buf.rect(x0, y0 + 13, T, 1, dim(s.lower));
  buf.rect(x0, y0 + 15, T, 1, hex(OUTLINE));
}

function wallTop(buf: PixelBuffer, floor: FacilityFloor, tx: number, ty: number, exterior = false) {
  const x0 = tx * T;
  const y0 = ty * T;
  const at = (dx: number, dy: number) => {
    const x = tx + dx;
    const y = ty + dy;
    if (x < 0 || y < 0 || x >= floor.width || y >= floor.height) return TILE.ROCK;
    return floor.tiles[y * floor.width + x];
  };
  // Outer walls get a pale concrete coping, so the building reads as one heavy mass from above.
  const base = exterior ? '#a8a49a' : '#2c3440';
  for (let v = 0; v < T; v++)
    for (let u = 0; u < T; u++) {
      const X = x0 + u;
      const Y = y0 + v;
      let c = hex(base);
      if (exterior && ((X & 31) === 0 || (Y & 31) === 0)) c = dim(base);
      buf.set(X, Y, c);
    }
  const rim = lit(base);
  const outl = hex(OUTLINE);
  const inside = (t: number) => walkable(t) || t === TILE.GLASS;
  if (inside(at(0, -1))) buf.rect(x0, y0, T, 1, rim);
  if (inside(at(-1, 0))) buf.rect(x0, y0, 1, T, rim);
  if (inside(at(1, 0))) buf.rect(x0 + T - 1, y0, 1, T, dim(base));
  if (at(0, -1) === TILE.ROCK) buf.rect(x0, y0, T, 1, outl);
  if (at(-1, 0) === TILE.ROCK) buf.rect(x0, y0, 1, T, outl);
  if (at(1, 0) === TILE.ROCK) buf.rect(x0 + T - 1, y0, 1, T, outl);
  if (at(0, 1) === TILE.ROCK) buf.rect(x0, y0 + T - 1, T, 1, outl);
}

// ---------------------------------------------------------------- fixtures

export interface WallFixture {
  kind: 'sconce' | 'plate' | 'sign' | 'extinguisher' | 'clock' | 'poster' | 'vent';
  tx: number;
  ty: number;
  label?: string;
}

export function themeMap(facility: Facility): Map<string, RoomTheme> {
  const m = new Map<string, RoomTheme>();
  for (const r of facility.rooms) m.set(r.id, r.theme);
  return m;
}

function faceTheme(floor: FacilityFloor, themes: Map<string, RoomTheme>, tx: number, ty: number): RoomTheme {
  const below = floor.areas[(ty + 1) * floor.width + tx];
  return themes.get(below) ?? 'hallway';
}

function isFace(floor: FacilityFloor, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= floor.width || ty + 1 >= floor.height) return false;
  return floor.tiles[ty * floor.width + tx] === TILE.WALL && walkable(floor.tiles[(ty + 1) * floor.width + tx]);
}

/**
 * Wall-mounted details: lamps over the corridors, brass room plates beside doors, safety signs,
 * extinguishers, clocks and vents. Deterministic, so the same building always looks the same.
 */
export function wallFixtures(facility: Facility, floor: FacilityFloor): WallFixture[] {
  const out: WallFixture[] = [];
  const used = new Set<string>();
  const add = (f: WallFixture) => {
    const k = `${f.tx},${f.ty}`;
    if (used.has(k) || !isFace(floor, f.tx, f.ty) || !isBuildingWall(floor, indoor, f.tx, f.ty)) return false;
    if (f.kind !== 'plate' && !inside(f.tx, f.ty)) return false;
    used.add(k);
    out.push(f);
    return true;
  };
  const indoor = indoorAreas(facility);
  const inside = (tx: number, ty: number) => indoor.has(floor.areas[(ty + 1) * floor.width + tx]);
  // Room plates next to each horizontal door (left side, else right side).
  for (const d of facility.doors) {
    if (d.orientation !== 'horizontal') continue;
    const xs = d.tiles.map((t) => t.x);
    const y = d.tiles[0].y;
    const room = facility.rooms.find((r) => r.id === d.areaA || r.id === d.areaB);
    const label = room?.code ?? '';
    // The plate goes on whichever side of the wall faces a walkable tile.
    for (const ty of [y]) {
      if (!add({ kind: 'plate', tx: Math.min(...xs) - 1, ty, label })) add({ kind: 'plate', tx: Math.max(...xs) + 1, ty, label });
    }
  }
  // Corridor sconces above hallway lamps.
  for (const h of facility.hallways)
    for (const l of h.lights) {
      const tx = Math.round(l.x - 0.5);
      for (let ty = Math.floor(l.y); ty >= Math.floor(l.y) - 3; ty--) {
        if (isFace(floor, tx, ty)) {
          add({ kind: 'sconce', tx, ty });
          break;
        }
      }
    }
  // Scattered details on remaining faces.
  const themes = themeMap(facility);
  for (let ty = 0; ty < floor.height - 1; ty++)
    for (let tx = 0; tx < floor.width; tx++) {
      if (!isFace(floor, tx, ty) || !inside(tx, ty)) continue;
      const theme = faceTheme(floor, themes, tx, ty);
      const r = hash(tx, ty, 77);
      if (theme === 'hallway') {
        if (r > 0.94) add({ kind: 'extinguisher', tx, ty });
        else if (r > 0.88) add({ kind: 'sign', tx, ty });
        else if (r < 0.05) add({ kind: 'vent', tx, ty });
      } else if (theme === 'command' || theme === 'cafeteria' || theme === 'security') {
        if (r > 0.95) add({ kind: 'clock', tx, ty });
        else if (r < 0.05) add({ kind: 'vent', tx, ty });
      } else if (theme === 'residential') {
        if (r > 0.9) add({ kind: 'poster', tx, ty });
      } else if (r < 0.06) add({ kind: 'vent', tx, ty });
    }
  return out;
}

/** Point lights cast by wall fixtures (corridor sconces). */
export function fixtureLights(fixtures: WallFixture[]): LightDef[] {
  return fixtures
    .filter((f) => f.kind === 'sconce')
    .map((f) => ({ x: f.tx + 0.5, y: f.ty + 0.9, radius: 2.6, color: 0xffcf8a, intensity: 0.55 }));
}

function drawFixture(ctx: Ctx, em: Ctx, f: WallFixture) {
  const x = f.tx * T;
  const y = f.ty * T;
  switch (f.kind) {
    case 'sconce':
      px(ctx, x + 5, y + 3, 6, 1, PAL.brassD);
      px(ctx, x + 6, y + 4, 4, 4, '#2a2620');
      px(ctx, x + 6, y + 4, 4, 3, PAL.amberHi);
      px(em, x + 6, y + 4, 4, 3, PAL.amberHi);
      px(em, x + 7, y + 5, 2, 1, '#fff6dc');
      px(ctx, x + 5, y + 7, 6, 1, PAL.brass);
      break;
    case 'plate':
      px(ctx, x + 2, y + 4, 12, 6, PAL.brassD);
      px(ctx, x + 3, y + 4, 10, 5, PAL.brass);
      px(ctx, x + 3, y + 4, 10, 1, PAL.brassHi);
      for (let i = 0; i < 8; i++) if (hash(i, f.label?.length ?? 0, f.tx) > 0.35) px(ctx, x + 4 + i, y + 6, 1, 1, '#3a2a12');
      px(ctx, x + 3, y + 8, 10, 1, '#4e3818');
      break;
    case 'sign':
      px(ctx, x + 3, y + 3, 10, 6, '#e8e0c4');
      px(ctx, x + 3, y + 3, 10, 2, PAL.red);
      px(ctx, x + 4, y + 6, 8, 1, '#3a3a34');
      px(ctx, x + 4, y + 8, 5, 1, '#6a6a5e');
      break;
    case 'extinguisher':
      px(ctx, x + 6, y + 5, 4, 8, '#8f1f18');
      px(ctx, x + 6, y + 5, 1, 8, PAL.red);
      px(ctx, x + 7, y + 3, 2, 2, '#2a2620');
      px(ctx, x + 6, y + 8, 4, 1, '#e8e0c4');
      break;
    case 'clock':
      px(ctx, x + 5, y + 3, 6, 6, '#2a2620');
      px(ctx, x + 6, y + 4, 4, 4, '#e8e0c4');
      px(ctx, x + 8, y + 5, 1, 2, '#1a1612');
      px(ctx, x + 8, y + 6, 2, 1, '#1a1612');
      break;
    case 'poster':
      px(ctx, x + 4, y + 2, 8, 9, '#c9b98c');
      px(ctx, x + 5, y + 3, 6, 4, hash(f.tx, f.ty) > 0.5 ? '#7a3a2e' : '#3f5c6e');
      px(ctx, x + 5, y + 8, 6, 1, '#4a4234');
      break;
    case 'vent':
      px(ctx, x + 4, y + 3, 8, 4, '#2a2c28');
      for (let i = 0; i < 4; i++) px(ctx, x + 4, y + 3 + i, 8, 1, i % 2 ? '#1a1b18' : '#4a4c46');
      break;
  }
}

// ---------------------------------------------------------------- floor painter

/** Paint every static tile of a floor (floors, walls, glass, rock) plus wall fixtures and shading. */
export function paintFloor(facility: Facility, floor: FacilityFloor): HTMLCanvasElement {
  return paintFloorLayers(facility, floor).base;
}

const layerCache = new WeakMap<FacilityFloor, FloorLayers>();

/** The glowing parts of the floor layer (lamps, LED strips), drawn additively over the lighting. */
export function paintFloorEmissive(facility: Facility, floor: FacilityFloor): HTMLCanvasElement {
  return paintFloorLayers(facility, floor).emissive;
}

export interface FloorLayers {
  base: HTMLCanvasElement;
  /** Always glowing (screens, sconces, LED strips). */
  emissive: HTMLCanvasElement;
  /** Glowing only after dark (lit windows in the facade). */
  night: HTMLCanvasElement;
}

/** Areas open to the sky: outdoor rooms and outdoor paths. */
export function outdoorAreas(facility: Facility): Set<string> {
  return new Set([...facility.rooms.filter((r) => r.outdoor).map((r) => r.id), ...facility.hallways.filter((h) => h.outdoor).map((h) => h.id)]);
}

/** Areas under the roof: indoor rooms and corridors. */
export function indoorAreas(facility: Facility): Set<string> {
  return new Set([...facility.rooms.filter((r) => !r.outdoor).map((r) => r.id), ...facility.hallways.filter((h) => !h.outdoor).map((h) => h.id)]);
}

/** True if a wall tile belongs to the building (touches an indoor area) rather than a garden hedge. */
export function isBuildingWall(floor: FacilityFloor, indoor: Set<string>, tx: number, ty: number): boolean {
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      const x = tx + dx;
      const y = ty + dy;
      if (x < 0 || y < 0 || x >= floor.width || y >= floor.height) continue;
      if (indoor.has(floor.areas[y * floor.width + x])) return true;
    }
  return false;
}

export function paintFloorLayers(facility: Facility, floor: FacilityFloor): FloorLayers {
  const hit = layerCache.get(floor);
  if (hit) return hit;
  const W = floor.width * T;
  const H = floor.height * T;
  const base = canvas(W, H);
  const emissive = canvas(W, H);
  const nightC = canvas(W, H);
  const ctx = ctx2d(base);
  const em = ctx2d(emissive);
  const nightCtx = ctx2d(nightC);
  const themes = themeMap(facility);
  const indoor = indoorAreas(facility);
  const outdoor = outdoorAreas(facility);
  const buf = new PixelBuffer(W, H);
  const tileAt = (x: number, y: number) => (x < 0 || y < 0 || x >= floor.width || y >= floor.height ? TILE.ROCK : floor.tiles[y * floor.width + x]);
  const areaOf = (x: number, y: number) => (x < 0 || y < 0 || x >= floor.width || y >= floor.height ? '' : floor.areas[y * floor.width + x]);

  for (let ty = 0; ty < floor.height; ty++)
    for (let tx = 0; tx < floor.width; tx++) {
      const t = tileAt(tx, ty);
      const area = areaOf(tx, ty);
      if (t === TILE.FLOOR || t === TILE.HALL || t === TILE.DOOR) {
        const theme: RoomTheme = t === TILE.FLOOR ? themes.get(area) ?? 'interview' : outdoor.has(area) ? 'courtyard' : 'hallway';
        for (let v = 0; v < T; v++)
          for (let u = 0; u < T; u++) buf.set(tx * T + u, ty * T + v, floorPixel(theme, tx * T + u, ty * T + v, u, v, tx, ty));
      } else if (t === TILE.WALL) {
        const below = tileAt(tx, ty + 1);
        if (!isBuildingWall(floor, indoor, tx, ty)) {
          hedgeTile(buf, tx, ty, below !== TILE.WALL);
        } else if (walkable(below) && indoor.has(areaOf(tx, ty + 1))) {
          wallFace(buf, tx, ty, faceTheme(floor, themes, tx, ty));
        } else if (walkable(below) || below === TILE.ROCK) {
          facadeFace(buf, nightCtx, tx, ty);
        } else {
          const exterior = [[0, -1], [-1, 0], [1, 0], [0, 1]].some(([dx, dy]) => tileAt(tx + dx, ty + dy) === TILE.ROCK || outdoor.has(areaOf(tx + dx, ty + dy)));
          wallTop(buf, floor, tx, ty, exterior);
        }
      } else if (t === TILE.GLASS) {
        wallTop(buf, floor, tx, ty);
      }
      // Rock (outside the building) is left transparent: the property is painted beneath it.
    }

  // Corridor lane markings and door thresholds.
  const lane = rgb(FLOOR.hallway.c!);
  for (let ty = 0; ty < floor.height; ty++)
    for (let tx = 0; tx < floor.width; tx++) {
      const t = tileAt(tx, ty);
      const x0 = tx * T;
      const y0 = ty * T;
      if (t === TILE.HALL && !outdoor.has(areaOf(tx, ty))) {
        if (tileAt(tx, ty - 1) === TILE.WALL) for (let u = 0; u < T; u++) buf.blend(x0 + u, y0 + 3, lane, 0.55);
        if (tileAt(tx, ty + 1) === TILE.WALL) for (let u = 0; u < T; u++) buf.blend(x0 + u, y0 + T - 3, lane, 0.55);
        if (tileAt(tx - 1, ty) === TILE.WALL) for (let v = 0; v < T; v++) buf.blend(x0 + 2, y0 + v, lane, 0.55);
        if (tileAt(tx + 1, ty) === TILE.WALL) for (let v = 0; v < T; v++) buf.blend(x0 + T - 3, y0 + v, lane, 0.55);
      } else if (t === TILE.DOOR) {
        // Steel threshold plate with diamond tread.
        const st = rgb(PAL.steel);
        for (let v = 1; v < T - 1; v++)
          for (let u = 1; u < T - 1; u++) buf.set(x0 + u, y0 + v, st, (u + v) % 4 === 0 || (u - v + 16) % 4 === 0 ? 1.15 : 0.82);
        buf.rect(x0, y0, T, 1, rgb('#2a2c28'));
        buf.rect(x0, y0 + T - 1, T, 1, rgb('#2a2c28'));
      }
    }

  // Contact shadows where floors meet walls: solid two-step shapes (no gradients), deeper in corners.
  for (let ty = 0; ty < floor.height; ty++)
    for (let tx = 0; tx < floor.width; tx++) {
      if (!walkable(tileAt(tx, ty))) continue;
      const open = outdoor.has(areaOf(tx, ty));
      const x0 = tx * T;
      const y0 = ty * T;
      const solid = (t: number) => t === TILE.WALL || t === TILE.GLASS || t === TILE.ROCK;
      const n = solid(tileAt(tx, ty - 1));
      const w = solid(tileAt(tx - 1, ty));
      const e = solid(tileAt(tx + 1, ty));
      const k1 = open ? 0.82 : 0.66;
      const k2 = open ? 0.92 : 0.84;
      for (let v = 0; v < T; v++)
        for (let u = 0; u < T; u++) {
          let k = 1;
          if (n) k = Math.min(k, v < 3 ? k1 : v < 5 ? k2 : 1);
          if (w) k = Math.min(k, u < 2 ? k1 + 0.08 : u < 3 ? k2 : 1);
          if (e) k = Math.min(k, u > T - 3 ? k2 : 1);
          if (k < 1) buf.scale(x0 + u, y0 + v, k);
        }
    }
  buf.flush(ctx);

  // One-way glass between Observation and Interview.
  for (let ty = 0; ty < floor.height; ty++)
    for (let tx = 0; tx < floor.width; tx++) if (tileAt(tx, ty) === TILE.GLASS) drawGlass(ctx, em, tx, ty, tileAt);

  // Wall fixtures (lamps, plates, signs).
  for (const f of wallFixtures(facility, floor)) drawFixture(ctx, em, f);

  // Training Hall: a faint glowing grid along the deck-plate seams.
  for (const r of facility.rooms) {
    if (r.theme !== 'training') continue;
    em.fillStyle = 'rgba(90,216,232,0.35)';
    for (let x = Math.ceil((r.bounds.x * T) / 32) * 32; x < (r.bounds.x + r.bounds.w) * T; x += 32) em.fillRect(x, r.bounds.y * T, 1, r.bounds.h * T);
    for (let y = Math.ceil((r.bounds.y * T) / 32) * 32; y < (r.bounds.y + r.bounds.h) * T; y += 32) em.fillRect(r.bounds.x * T, y, r.bounds.w * T, 1);
  }

  // Simulation lab: cyan strip lights along its wall faces.
  for (let ty = 0; ty < floor.height - 1; ty++)
    for (let tx = 0; tx < floor.width; tx++)
      if (isFace(floor, tx, ty) && faceTheme(floor, themes, tx, ty) === 'simulation-lab') {
        px(ctx, tx * T, ty * T + 8, T, 1, PAL.cyan);
        px(em, tx * T, ty * T + 8, T, 1, PAL.cyan);
      }

  const out = { base, emissive, night: nightC };
  layerCache.set(floor, out);
  return out;
}

function drawGlass(ctx: Ctx, em: Ctx, tx: number, ty: number, tileAt: (x: number, y: number) => number) {
  const x = tx * T;
  const y = ty * T;
  const vertical = !walkable(tileAt(tx, ty + 1)) || walkable(tileAt(tx - 1, ty));
  if (vertical) {
    // Seen from above: a thin pane with steel mullions, reflections sliding across it.
    px(ctx, x + 5, y, 6, T, '#1c2a2e');
    px(ctx, x + 6, y, 4, T, '#2f4c52');
    for (let v = 0; v < T; v++) if ((v + ty * 5) % 11 < 2) px(ctx, x + 7, y + v, 2, 1, '#9fd2d6');
    px(ctx, x + 5, y, 1, T, '#5f6a68');
    px(ctx, x + 10, y, 1, T, '#3a4342');
    px(em, x + 7, y + ((ty * 7) % 12), 1, 2, 'rgba(120,200,210,0.35)');
  } else {
    px(ctx, x, y + 2, T, 11, '#1c2a2e');
    for (let i = 0; i < T; i++) px(ctx, x + i, y + 2 + ((i + ty) % 11), 1, 1, '#567f86');
    px(ctx, x, y + 2, T, 1, '#7a8682');
  }
}

// ---------------------------------------------------------------- furniture

interface Painter {
  ctx: Ctx;
  em: Ctx;
  /** Draw on the base layer. */
  P(x: number, y: number, w: number, h: number, c: string): void;
  /** Draw a glowing pixel run (base and emissive layers). */
  E(x: number, y: number, w: number, h: number, c: string, glow?: number): void;
}

/**
 * A 3/4-view block: lit top face, darker front face, hue-shifted outline. (x, y) is the top-left
 * of the top face, h is the full silhouette height and front is the height of the front face.
 */
function block(p: Painter, x: number, y: number, w: number, h: number, top: string, front: number, frontColor?: string) {
  const fc = frontColor ?? shade(top, -0.3);
  const ol = mix(shade(top, -0.75), OUTLINE, 0.55);
  p.P(x, y, w, h, ol);
  p.P(x + 1, y + 1, w - 2, h - front - 1, top);
  p.P(x + 1, y + h - front, w - 2, front - 1, fc);
  p.P(x + 1, y + 1, w - 2, 1, shade(top, 0.22));
  p.P(x + 1, y + h - front, w - 2, 1, shade(fc, 0.12));
  p.P(x + 1, y + h - 2, w - 2, 1, shade(fc, -0.25));
}

function crt(p: Painter, x: number, y: number, w: number, h: number, phosphor: string, seed: number) {
  p.P(x, y, w, h, '#16181a');
  p.P(x, y, w, 1, '#3a3d40');
  const ix = x + 1;
  const iy = y + 1;
  const iw = w - 2;
  const ih = h - 2;
  p.E(ix, iy, iw, ih, mix(phosphor, '#000000', 0.45));
  // Text lines / waveforms on the phosphor.
  for (let r = 0; r < ih; r++) {
    if (r % 2 === 1) continue;
    const len = Math.max(1, Math.floor(hash(seed, r) * iw));
    p.E(ix, iy + r, len, 1, phosphor);
  }
  p.E(ix, iy, 1, 1, shade(phosphor, 0.5));
}

function led(p: Painter, x: number, y: number, c: string) {
  p.E(x, y, 1, 1, c);
}

function seedOf(s: string): number {
  let h = 7;
  for (let k = 0; k < s.length; k++) h = (h * 31 + s.charCodeAt(k)) >>> 0;
  return h;
}

const objectCache = new Map<string, { base: HTMLCanvasElement; emissive: HTMLCanvasElement | null }>();

/** Object canvases are W x (H + 8): 8px of headroom above the footprint for tall pieces. */
export const OBJECT_HEADROOM = 8;

function objectKey(o: FacilityObject) {
  return `${o.type}-${o.w}x${o.h}-${o.variant ?? 0}`;
}

/** Draw a furniture piece into its own canvas (w*h tiles plus 8px of headroom for tall items). */
export function paintObject(o: FacilityObject): HTMLCanvasElement {
  return paintObjectLayers(o).base;
}

/** The glowing pixels of a furniture piece (screens, LEDs), or null if nothing on it glows. */
export function paintObjectEmissive(o: FacilityObject): HTMLCanvasElement | null {
  return paintObjectLayers(o).emissive;
}

export function paintObjectLayers(o: FacilityObject): { base: HTMLCanvasElement; emissive: HTMLCanvasElement | null } {
  const key = objectKey(o);
  const hit = objectCache.get(key);
  if (hit) return hit;
  const W = o.w * T;
  const H = o.h * T + OBJECT_HEADROOM;
  const base = canvas(W, H);
  const emc = canvas(W, H);
  const ctx = ctx2d(base);
  const em = ctx2d(emc);
  let glowed = false;
  const p: Painter = {
    ctx,
    em,
    P: (x, y, w, h, c) => px(ctx, x, y, w, h, c),
    E: (x, y, w, h, c) => {
      px(ctx, x, y, w, h, c);
      px(em, x, y, w, h, c);
      glowed = true;
    },
  };
  drawObject(p, o, W);
  const out = { base, emissive: glowed ? emc : null };
  objectCache.set(key, out);
  return out;
}

function drawObject(p: Painter, o: FacilityObject, W: number) {
  const { P, E } = p;
  const y0 = OBJECT_HEADROOM;
  const FH = o.h * T; // footprint height in px
  const v = o.variant ?? 0;
  const vertical = o.h > o.w;
  const seed = seedOf(objectKey(o));
  const ctx = p.ctx;

  // Soft contact shadow: offset down-right, as if lit from the ceiling lamps above-left.
  if (o.type !== 'rug' && o.type !== 'drain' && o.type !== 'tree' && o.type !== 'lamp-post' && o.type !== 'fountain' && o.type !== 'stage' && o.type !== 'screen' && o.type !== 'training-rig') {
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.fillRect(2, y0 + FH - 3, W - 2, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(3, y0 + FH - 1, W - 3, 1);
  }

  switch (o.type) {
    case 'desk': {
      block(p, 0, y0 + 1, W, FH - 2, PAL.wood, 6, PAL.woodD);
      // Leather blotter, papers, lamp.
      P(3, y0 + 3, Math.min(10, W - 6), 5, '#2f3a2c');
      P(4, y0 + 4, 5, 3, PAL.paper);
      P(5, y0 + 5, 3, 1, '#9a9278');
      if (W >= 32) {
        P(W - 9, y0 + 1, 2, 5, PAL.brassD);
        E(W - 11, y0 - 1, 6, 2, PAL.amberHi);
        P(W - 15, y0 + 4, 3, 2, '#c8392b');
      }
      for (let i = 4; i < W - 4; i += 7) P(i, y0 + FH - 6, 3, 1, PAL.brass);
      break;
    }
    case 'security-desk': {
      block(p, 0, y0 - 2, W, FH + 1, '#4c4f45', 7, '#34372f');
      P(2, y0, W - 4, 2, '#2a2c26');
      for (let i = 0; i < Math.floor((W - 6) / 9); i++) crt(p, 3 + i * 9, y0 - 6, 8, 6, PAL.phosphor, seed + i);
      for (let i = 3; i < W - 3; i += 3) led(p, i, y0 + FH - 7, i % 6 ? PAL.phosphor : PAL.red);
      P(4, y0 + 3, 6, 4, PAL.paper);
      break;
    }
    case 'console': {
      if (vertical) {
        block(p, 0, y0 - 4, W, FH + 3, '#474c44', 4, '#30332d');
        for (let r = 0; r < o.h; r++) {
          crt(p, 3, y0 - 2 + r * T, 10, 7, v === 1 ? PAL.cyan : PAL.phosphor, seed + r);
          for (let i = 3; i < 13; i += 3) led(p, i, y0 + 7 + r * T, (i + r) % 2 ? PAL.amber : PAL.phosphor);
        }
      } else {
        block(p, 0, y0 - 4, W, FH + 3, '#474c44', 8, '#30332d');
        const tone = v === 2 ? PAL.cyan : v === 3 ? '#a6ffbf' : PAL.phosphor;
        for (let i = 0; i < Math.floor((W - 2) / 12); i++) crt(p, 2 + i * 12, y0 - 7, 10, 7, tone, seed + i);
        for (let i = 2; i < W - 2; i += 2) led(p, i, y0 + 2, hash(i, seed) > 0.7 ? PAL.red : hash(i, seed + 1) > 0.5 ? PAL.amber : tone);
        for (let i = 3; i < W - 4; i += 5) P(i, y0 + 4, 3, 2, '#22241f');
      }
      break;
    }
    case 'crt-bank': {
      block(p, 0, y0 - 7, W, FH + 6, '#3b3e38', 4, '#262824');
      const tones = v === 2 ? [PAL.cyan, '#a6ffbf', PAL.cyan] : [PAL.phosphor, '#b5ffcf', '#63d68f'];
      const n = Math.floor(W / 8);
      for (let i = 0; i < n; i++) {
        crt(p, i * 8 + 1, y0 - 7, 7, 6, tones[i % 3], seed + i);
        crt(p, i * 8 + 1, y0, 7, 5, tones[(i + 1) % 3], seed + i * 7);
      }
      for (let i = 2; i < W - 2; i += 4) led(p, i, y0 + 6, i % 8 ? PAL.amber : PAL.red);
      break;
    }
    case 'reel-computer': {
      const body = '#cbc3aa';
      if (vertical) {
        block(p, 0, y0 - 8, W, FH + 7, body, 4, '#8f897a');
        for (let r = 0; r < o.h; r++) {
          const cy = y0 - 4 + r * T;
          P(3, cy, 10, 10, '#2a2a26');
          P(4, cy + 1, 4, 4, '#55554c');
          P(8, cy + 5, 4, 4, '#55554c');
          P(5, cy + 2, 2, 2, '#1a1a17');
          P(9, cy + 6, 2, 2, '#1a1a17');
          led(p, 13, cy + 2, r % 2 ? PAL.red : PAL.amber);
        }
      } else {
        block(p, 0, y0 - 8, W, FH + 7, body, 5, '#8f897a');
        for (let i = 0; i < Math.max(1, Math.floor(W / 11)); i++) {
          const cx = 6 + i * 11;
          P(cx - 4, y0 - 6, 9, 9, '#2a2a26');
          P(cx - 3, y0 - 5, 7, 7, '#5a5a50');
          P(cx - 2, y0 - 4, 5, 5, '#3a3a34');
          P(cx - 1, y0 - 3, 3, 3, '#6a6a60');
          P(cx, y0 - 2, 1, 1, '#1a1a17');
        }
        for (let i = 2; i < W - 2; i += 2) led(p, i, y0 + 5, hash(i, seed) > 0.6 ? PAL.red : PAL.amberHi);
        P(2, y0 + 7, W - 4, 1, '#7a7466');
      }
      break;
    }
    case 'chair': {
      const c = v ? '#5a3a2a' : PAL.olive;
      P(4, y0 + 10, 1, 4, PAL.steelD);
      P(11, y0 + 10, 1, 4, PAL.steelD);
      block(p, 3, y0 + 4, 10, 8, c, 3);
      P(3, y0 - 1, 10, 6, shade(c, -0.55));
      P(4, y0, 8, 4, shade(c, -0.1));
      P(4, y0, 8, 1, shade(c, 0.2));
      break;
    }
    case 'bed':
    case 'bunk':
    case 'cot':
    case 'medical-bed': {
      const frame = o.type === 'medical-bed' ? PAL.steelHi : o.type === 'cot' ? '#7c7a6e' : PAL.steel;
      const sheet = o.type === 'medical-bed' ? '#ecebe2' : o.type === 'cot' ? '#bdb9a8' : '#a6ab90';
      const blanket = o.type === 'medical-bed' ? '#9fc2d4' : o.type === 'cot' ? '#8c8878' : '#5f6a48';
      block(p, 0, y0, W, FH - 1, frame, 3);
      if (vertical) {
        P(2, y0 + 2, W - 4, FH - 7, sheet);
        P(3, y0 + 3, W - 6, 5, '#f4f1e6');
        P(3, y0 + 7, W - 6, 1, '#cfcbbd');
        P(2, y0 + 11, W - 4, FH - 16, blanket);
        P(2, y0 + 11, W - 4, 1, shade(blanket, 0.25));
        for (let yy = y0 + 14; yy < y0 + FH - 6; yy += 4) P(3, yy, W - 6, 1, shade(blanket, -0.15));
      } else {
        P(2, y0 + 2, W - 4, FH - 7, sheet);
        P(3, y0 + 3, 6, FH - 9, '#f4f1e6');
        P(11, y0 + 2, W - 13, FH - 7, blanket);
        P(11, y0 + 2, 1, FH - 7, shade(blanket, 0.25));
      }
      if (o.type === 'bunk') {
        P(0, y0 - 7, W, 3, PAL.steelD);
        P(0, y0 - 7, 2, 9, PAL.steelD);
        P(W - 2, y0 - 7, 2, 9, PAL.steelD);
        P(1, y0 - 7, W - 2, 1, PAL.steelHi);
      }
      if (o.type === 'medical-bed') {
        P(W - 3, y0 - 6, 1, 8, PAL.steelD);
        P(W - 5, y0 - 7, 4, 3, '#cfe6ee');
        led(p, W - 3, y0 - 6, PAL.phosphor);
      }
      break;
    }
    case 'locker': {
      if (vertical) {
        for (let i = 0; i < o.h; i++) {
          block(p, 1, y0 - 6 + i * T, W - 2, T + 5, '#5c6650', 3, '#434b3a');
          P(3, y0 - 4 + i * T, W - 6, 1, '#3a4033');
          P(3, y0 - 2 + i * T, W - 6, 1, '#3a4033');
          P(W - 4, y0 + 2 + i * T, 1, 3, PAL.steelHi);
        }
      } else {
        for (let i = 0; i < o.w; i++) {
          block(p, i * T + 1, y0 - 8, T - 2, FH + 7, '#5c6650', 4, '#434b3a');
          P(i * T + 4, y0 - 5, 8, 1, '#3a4033');
          P(i * T + 4, y0 - 3, 8, 1, '#3a4033');
          P(i * T + 11, y0 + 2, 1, 3, PAL.steelHi);
        }
      }
      break;
    }
    case 'table':
    case 'cafeteria-table':
    case 'interview-table':
    case 'map-table': {
      const top = o.type === 'cafeteria-table' ? '#a19e88' : o.type === 'map-table' ? '#3d4836' : o.type === 'interview-table' ? '#5a5a52' : PAL.wood;
      const front = o.type === 'cafeteria-table' ? '#6c6a5c' : o.type === 'map-table' ? '#28301f' : o.type === 'interview-table' ? '#3a3a34' : PAL.woodD;
      P(2, y0 + FH - 6, 2, 5, shade(front, -0.3));
      P(W - 4, y0 + FH - 6, 2, 5, shade(front, -0.3));
      block(p, 0, y0, W, FH - 4, top, 4, front);
      if (o.type === 'map-table') {
        P(3, y0 + 3, W - 6, FH - 13, '#a2956e');
        for (let gx = 3 + 6; gx < W - 3; gx += 6) P(gx, y0 + 3, 1, FH - 13, '#8e835f');
        for (let gy = y0 + 3 + 6; gy < y0 + FH - 10; gy += 6) P(3, gy, W - 6, 1, '#8e835f');
        for (let i = 0; i < 9; i++) P(4 + Math.floor(hash(i, seed) * (W - 10)), y0 + 4 + Math.floor(hash(seed, i) * (FH - 16)), 2, 1, '#6a7a5a');
        for (let i = 0; i < 5; i++) P(5 + Math.floor(hash(i + 9, seed) * (W - 12)), y0 + 5 + Math.floor(hash(seed, i + 9) * (FH - 18)), 2, 2, PAL.red);
        P(3, y0 + 3, W - 6, 1, '#e0d4a8');
      } else if (o.type === 'cafeteria-table') {
        for (let i = 4; i < W - 8; i += 12) {
          P(i, y0 + 3, 7, 4, '#c9c4b2');
          P(i + 1, y0 + 4, 5, 2, i % 24 ? '#b05a2a' : '#7a8a4a');
          P(i + 8, y0 + 3, 2, 3, '#e2dccb');
        }
      } else if (o.type === 'interview-table') {
        P(W / 2 - 4, y0 + 3, 8, 4, '#262622');
        P(W / 2 - 3, y0 + 4, 3, 2, '#55554c');
        P(W / 2 + 1, y0 + 4, 2, 2, '#55554c');
        led(p, W / 2 + 3, y0 + 3, PAL.red);
        P(4, y0 + 4, 5, 3, PAL.paper);
        P(W - 10, y0 + 3, 3, 3, '#e2dccb');
      } else {
        P(4, y0 + 3, 5, 3, PAL.paper);
        if (W > 32) P(W - 10, y0 + 3, 3, 3, '#e2dccb'), P(W - 9, y0 + 4, 1, 1, '#5a3a22');
      }
      break;
    }
    case 'counter': {
      block(p, 0, y0 - 3, W, FH + 2, '#bdb8a2', 8, '#6c6a5a');
      for (let i = 3; i < W - 8; i += 13) {
        P(i, y0 - 1, 9, 5, '#8a8775');
        P(i + 1, y0, 7, 3, i % 26 ? '#b8532a' : '#d8b04a');
        P(i + 1, y0, 7, 1, shade(i % 26 ? '#b8532a' : '#d8b04a', 0.3));
      }
      for (let i = 6; i < W - 4; i += 16) P(i, y0 + 8, 6, 1, PAL.steelHi);
      E(W - 6, y0 + 6, 2, 1, PAL.red);
      break;
    }
    case 'bookshelf': {
      block(p, 0, y0 - 8, W, FH + 7, PAL.woodD, 2, '#2e1f14');
      for (let row = 0; row < 3; row++) {
        let x = 2;
        while (x < W - 2) {
          const bw = 1 + Math.floor(hash(x, row, seed) * 2);
          const bh = 4 + Math.floor(hash(row, x, seed) * 2);
          const col = BOOK[Math.floor(hash(x * 3, row * 5, seed) * BOOK.length)];
          P(x, y0 - 7 + row * 6 + (6 - bh), bw, bh, col);
          P(x, y0 - 7 + row * 6 + (6 - bh), bw, 1, shade(col, 0.25));
          x += bw;
        }
        P(1, y0 - 2 + row * 6, W - 2, 1, '#2a1c12');
      }
      break;
    }
    case 'filing-cabinet': {
      if (vertical) {
        block(p, 1, y0 - 6, W - 2, FH + 5, '#7c7f6e', 3, '#5a5c4e');
        for (let i = 0; i < o.h; i++) {
          P(3, y0 - 3 + i * T, W - 6, 1, '#4a4c40');
          P(6, y0 + 2 + i * T, 4, 1, PAL.steelHi);
          P(5, y0 + 5 + i * T, 6, 2, PAL.paper);
        }
      } else {
        block(p, 0, y0 - 6, W, FH + 5, '#7c7f6e', 9, '#5a5c4e');
        for (let i = 0; i < o.w; i++) {
          P(i * T, y0 - 5, 1, FH + 3, '#4a4c40');
          P(i * T + 4, y0 + 2, 8, 2, '#4a4c40');
          P(i * T + 6, y0 + 3, 4, 1, PAL.brassHi);
          P(i * T + 5, y0 + 6, 6, 1, '#4a4c40');
        }
      }
      break;
    }
    case 'medical-cart': {
      block(p, 1, y0 + 1, W - 2, FH - 3, PAL.steelHi, 5, PAL.steel);
      P(3, y0 + 3, 3, 3, '#e8e6dc');
      P(4, y0 + 4, 1, 1, PAL.red);
      P(8, y0 + 3, 4, 2, '#9fc2d4');
      P(3, y0 + FH - 1, 2, 1, '#1a1a17');
      P(W - 5, y0 + FH - 1, 2, 1, '#1a1a17');
      break;
    }
    case 'memory-chair': {
      block(p, 1, y0 + 2, W - 2, FH - 3, PAL.leather, 6, '#4a2018');
      P(3, y0 + 4, W - 6, FH - 14, shade(PAL.leather, 0.12));
      // Electrode crown on a steel arm.
      P(W / 2 - 1, y0 - 4, 2, 7, PAL.steelD);
      block(p, 2, y0 - 8, W - 4, 6, PAL.steelHi, 2);
      E(4, y0 - 6, W - 8, 1, PAL.amberHi);
      led(p, 3, y0 - 7, PAL.red);
      led(p, W - 4, y0 - 7, PAL.phosphor);
      P(2, y0 + 12, 2, 4, '#2a1a12');
      P(W - 4, y0 + 12, 2, 4, '#2a1a12');
      break;
    }
    case 'sim-pod': {
      block(p, 0, y0 - 7, W, FH + 6, '#3f4b56', 6, '#28303a');
      // Glass canopy over a lit cradle.
      P(3, y0 - 4, W - 6, FH - 6, '#0e1418');
      P(5, y0 - 2, W - 10, FH - 10, '#173a44');
      // A reclining figure inside the pod.
      P(W / 2 - 2, y0, 4, 3, '#5a6a6e');
      P(W / 2 - 3, y0 + 3, 6, FH - 16, '#3a4a50');
      E(4, y0 - 3, W - 8, 1, PAL.cyan);
      E(4, y0 + FH - 11, W - 8, 1, '#4fbfd8');
      E(4, y0 - 3, 1, FH - 8, '#2f8aa0');
      E(W - 5, y0 - 3, 1, FH - 8, '#2f8aa0');
      P(6, y0 - 1, W - 12, 1, 'rgba(160,240,255,0.25)');
      for (let i = 4; i < W - 4; i += 4) led(p, i, y0 + FH - 5, i % 8 ? PAL.cyan : PAL.amber);
      break;
    }
    case 'plant': {
      P(4, y0 + 8, 8, 7, '#2a1a12');
      P(5, y0 + 8, 6, 6, '#7a4a2e');
      P(5, y0 + 8, 6, 1, '#9a6a44');
      const leaf = ['#2f4a2a', '#3f6034', '#567a44', '#6f9254'];
      for (let i = 0; i < 26; i++) {
        const a = hash(i, seed) * Math.PI * 2;
        const r = hash(seed, i) * 6;
        const lx = 8 + Math.round(Math.cos(a) * r);
        const ly = y0 + 3 + Math.round(Math.sin(a) * r * 0.8) - (i % 3);
        P(lx, ly, 2, 1, leaf[Math.min(3, Math.floor((7 - (ly - y0)) / 3) + (i % 2))] ?? leaf[1]);
      }
      break;
    }
    case 'water-cooler': {
      block(p, 3, y0 + 3, 10, 12, PAL.cream, 6);
      P(5, y0 - 5, 6, 9, '#4e8aa8');
      P(5, y0 - 5, 6, 9, 'rgba(160,220,240,0.75)');
      P(6, y0 - 4, 1, 7, '#e0f6ff');
      P(5, y0 - 6, 6, 1, '#2f5a72');
      E(6, y0 + 8, 1, 1, '#4ab0ff');
      E(9, y0 + 8, 1, 1, PAL.red);
      break;
    }
    case 'metal-detector': {
      P(0, y0 - 8, 3, FH + 7, PAL.steelD);
      P(W - 3, y0 - 8, 3, FH + 7, PAL.steelD);
      P(1, y0 - 8, 1, FH + 7, PAL.steelHi);
      P(W - 2, y0 - 8, 1, FH + 7, PAL.steelHi);
      block(p, 0, y0 - 10, W, 4, PAL.steel, 2);
      E(W / 2 - 2, y0 - 9, 4, 1, PAL.phosphor);
      for (let i = 0; i < 4; i++) led(p, 1, y0 - 4 + i * 3, PAL.amber);
      break;
    }
    case 'crate': {
      block(p, 0, y0 - 3, W, FH + 1, '#806240', 5, '#5a4428');
      P(2, y0 - 1, W - 4, 1, '#5a4428');
      P(2, y0 + (FH - 6) / 2, W - 4, 1, '#5a4428');
      P(W / 2, y0 - 2, 1, FH - 4, '#5a4428');
      P(3, y0 + FH - 6, 6, 3, '#2a2a22');
      P(4, y0 + FH - 5, 4, 1, '#c9a23a');
      break;
    }
    case 'vending': {
      block(p, 0, y0 - 9, W, FH + 8, '#8e2a20', 4, '#5e1a14');
      P(2, y0 - 7, W - 8, 14, '#121214');
      E(3, y0 - 6, W - 10, 12, '#3a2a1a');
      for (let r = 0; r < 4; r++)
        for (let i = 0; i < Math.floor((W - 10) / 3); i++) E(3 + i * 3, y0 - 6 + r * 3, 2, 2, BOOK[(i + r * 3 + seed) % BOOK.length]);
      E(3, y0 - 6, W - 10, 1, '#ffe2b0');
      E(W - 5, y0 - 5, 2, 3, PAL.amberHi);
      P(W - 5, y0, 2, 4, '#2a1a12');
      E(4, y0 - 9, W - 8, 1, '#ff8a6a');
      break;
    }
    case 'sofa': {
      const c = '#6e4636';
      if (vertical) {
        block(p, 0, y0, W, FH - 1, c, 4);
      } else {
        block(p, 0, y0 - 5, W, 7, shade(c, -0.15), 2);
        block(p, 0, y0, W, FH - 1, c, 6);
        const n = Math.max(1, Math.round(W / 16));
        for (let i = 0; i < n; i++) {
          const cx = 2 + (i * (W - 4)) / n;
          P(cx, y0 + 2, (W - 4) / n - 1, 5, shade(c, 0.12));
          P(cx, y0 + 2, (W - 4) / n - 1, 1, shade(c, 0.3));
        }
        P(0, y0 - 2, 3, FH - 2, shade(c, -0.25));
        P(W - 3, y0 - 2, 3, FH - 2, shade(c, -0.25));
      }
      break;
    }
    case 'radio': {
      block(p, 2, y0 + 3, W - 4, FH - 5, '#5e4830', 5, '#3e3020');
      P(4, y0 + 5, 5, 4, '#2a2018');
      for (let i = 0; i < 2; i++) P(4, y0 + 6 + i * 2, 5, 1, '#4a3a28');
      E(W - 7, y0 + 5, 3, 2, PAL.amberHi);
      P(W - 6, y0 + 8, 2, 2, PAL.brass);
      P(W - 5, y0 - 1, 1, 5, '#2a2620');
      break;
    }
    case 'elevator': {
      P(0, y0 - 8, W, FH + 8, '#1c1d1a');
      block(p, 0, y0 - 8, W, 5, '#3a3c36', 2);
      const door = PAL.steel;
      P(3, y0 - 3, W / 2 - 4, FH + 2, door);
      P(W / 2 + 1, y0 - 3, W / 2 - 4, FH + 2, door);
      P(3, y0 - 3, W / 2 - 4, 1, PAL.steelHi);
      P(W / 2 + 1, y0 - 3, W / 2 - 4, 1, PAL.steelHi);
      P(W / 2 - 1, y0 - 3, 2, FH + 2, '#1c1d1a');
      for (let i = 0; i < 5; i++) E(W / 2 - 5 + i * 2, y0 - 7, 1, 1, i === 2 ? PAL.amberHi : '#6a5a3a');
      // Hazard chevrons at the threshold.
      for (let i = 0; i < W; i += 4) P(i, y0 + FH - 2, 2, 2, '#c9a23a'), P(i + 2, y0 + FH - 2, 2, 2, '#1a1a17');
      break;
    }
    case 'drain': {
      P(3, y0 + 4, 10, 8, '#1c1d1a');
      for (let i = 4; i < 12; i += 2) P(i, y0 + 5, 1, 6, '#5a5c54');
      P(3, y0 + 4, 10, 1, '#0e0f0d');
      break;
    }
    case 'rug': {
      const a = v ? '#2f4256' : '#5e2b24';
      const b = shade(a, 0.18);
      P(0, y0, W, FH, shade(a, -0.3));
      P(1, y0 + 1, W - 2, FH - 2, a);
      P(3, y0 + 3, W - 6, FH - 6, b);
      P(5, y0 + 5, W - 10, FH - 10, a);
      for (let x = 6; x < W - 6; x += 4) P(x, y0 + FH / 2, 2, 1, PAL.amber);
      for (let x = 1; x < W - 1; x += 2) P(x, y0 - 1, 1, 1, '#c9b98c'), P(x, y0 + FH, 1, 1, '#c9b98c');
      break;
    }
    case 'bench': {
      // Slatted timber on cast-iron ends.
      P(1, y0 + 9, 2, 6, '#1e1e1c');
      P(W - 3, y0 + 9, 2, 6, '#1e1e1c');
      P(0, y0 + 2, W, 3, '#3a2a1a');
      for (let i = 0; i < 2; i++) {
        P(1, y0 + 2 + i * 1, W - 2, 1, i ? PAL.wood : PAL.woodHi);
      }
      block(p, 0, y0 + 6, W, 6, PAL.wood, 2, PAL.woodD);
      for (let x = 2; x < W - 2; x += 3) P(x, y0 + 7, 1, 3, PAL.woodD);
      break;
    }
    case 'planter': {
      // Concrete planter box; variant 1 holds flowers, otherwise clipped boxwood.
      block(p, 0, y0 + 3, W, FH - 3, '#8d8b84', 5, '#66645e');
      const green = ['#2f4a26', '#3f6030', '#4f7238'];
      for (let x = 2; x < W - 2; x++)
        for (let yy = y0 + 2; yy < y0 + FH - 6; yy++) {
          const r = hash(x, yy, seed);
          P(x, yy, 1, 1, green[Math.floor(r * 3)]);
          if (v === 1 && r > 0.82) P(x, yy, 1, 1, ['#d8b04a', '#c8392b', '#e8e2d0', '#b05a8a'][Math.floor(hash(yy, x, seed) * 4)]);
        }
      break;
    }
    case 'tree': {
      // Specimen tree: a clumped crown built from lit leaf clusters, dark outline, red-brown trunk.
      const crown = v === 2 ? ['#12302c', '#1e4a3a', '#2e6a44', '#4a8c4a', '#78b45a'] : v === 1 ? ['#16302a', '#2a5a36', '#468a3e', '#6ab04a', '#a0d460'] : ['#3a1c14', '#7a3418', '#b4561e', '#e08a2c', '#f8c25a'];
      ctx.fillStyle = 'rgba(10,20,30,0.35)';
      ctx.beginPath();
      ctx.ellipse(W / 2 + 3, y0 + FH - 5, W / 2 - 2, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      P(W / 2 - 2, y0 + FH - 12, 4, 9, OUTLINE);
      P(W / 2 - 1, y0 + FH - 12, 2, 8, '#6a2a1c');
      P(W / 2 - 1, y0 + FH - 12, 1, 8, '#8a3e26');
      const R = W / 2 - 1;
      const cx = W / 2;
      const cy = y0 + 8;
      const blobs = [[0, 2, 0.75], [-0.42, -0.1, 0.55], [0.42, 0, 0.55], [-0.15, -0.45, 0.5], [0.25, -0.42, 0.45]];
      const inBlob = (x: number, y: number) => {
        let best = -1;
        for (let i = 0; i < blobs.length; i++) {
          const [bx, by, br] = blobs[i];
          const dx = x - (cx + bx * R);
          const dy = y - (cy + by * R);
          if (dx * dx + dy * dy <= br * R * br * R) best = i;
        }
        return best;
      };
      for (let yy = Math.floor(cy - R); yy <= cy + R; yy++)
        for (let xx = 0; xx < W; xx++) {
          const b = inBlob(xx, yy);
          if (b < 0) continue;
          const [bx, by, br] = blobs[b];
          const lx = (xx - (cx + bx * R)) / (br * R);
          const ly = (yy - (cy + by * R)) / (br * R);
          const edge = inBlob(xx - 1, yy) < 0 || inBlob(xx + 1, yy) < 0 || inBlob(xx, yy - 1) < 0 || inBlob(xx, yy + 1) < 0;
          const li = -lx - ly;
          const idx = edge ? 0 : li > 0.75 ? 4 : li > 0.1 ? 3 : li > -0.6 ? 2 : 1;
          P(xx, yy, 1, 1, crown[idx]);
        }
      break;
    }
    case 'picnic-table': {
      P(1, y0 + 2, W - 2, 3, '#4a3420');
      P(1, y0 + FH - 6, W - 2, 3, '#4a3420');
      P(1, y0 + 2, W - 2, 1, PAL.woodHi);
      P(1, y0 + FH - 6, W - 2, 1, PAL.woodHi);
      block(p, 0, y0 + 6, W, FH - 13, PAL.wood, 3, PAL.woodD);
      for (let x = 3; x < W - 3; x += 4) P(x, y0 + 7, 1, FH - 17, PAL.woodD);
      P(W / 2 - 3, y0 + 9, 4, 3, '#c9c4b2');
      P(W / 2 + 3, y0 + 9, 2, 3, '#7a3a2e');
      break;
    }
    case 'lamp-post': {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(9, y0 + 12, 6, 2);
      P(6, y0 + 11, 4, 3, '#1e1e1c');
      P(7, y0 - 6, 2, 17, '#2a2a28');
      P(7, y0 - 6, 1, 17, '#4a4a46');
      P(5, y0 - 8, 6, 2, '#1e1e1c');
      E(6, y0 - 6, 4, 2, PAL.amberHi);
      break;
    }
    case 'fountain': {
      // Octagonal stone basin, still water, a single jet.
      const c = W / 2;
      const yy0 = y0 + 1;
      for (let yy = 0; yy < FH - 2; yy++)
        for (let xx = 0; xx < W; xx++) {
          const dx = Math.abs(xx - c + 0.5);
          const dy = Math.abs(yy - (FH - 2) / 2 + 0.5);
          const oct = Math.max(dx, dy, (dx + dy) * 0.72);
          if (oct > W / 2) continue;
          let col = '#8d8b84';
          if (oct > W / 2 - 1) col = '#5a5852';
          else if (oct > W / 2 - 3) col = oct > W / 2 - 2 ? '#a8a69c' : '#8d8b84';
          else col = hash(xx, yy, seed) > 0.9 ? '#6aa0b0' : (xx + yy) % 7 === 0 ? '#3e6e7e' : '#2c5462';
          P(xx, yy0 + yy, 1, 1, col);
        }
      P(c - 1, yy0 + FH / 2 - 6, 2, 6, '#c8e8f0');
      P(c - 2, yy0 + FH / 2 - 7, 4, 1, '#e8f6fa');
      P(c - 3, yy0 + FH / 2 - 1, 6, 2, '#9fd2de');
      break;
    }
    case 'screen': {
      // Projection screen on the wall above the stage.
      P(0, y0 - 6, W, 2, '#2a2a28');
      P(2, y0 - 4, W - 4, 9, '#e8e6dc');
      P(2, y0 - 4, W - 4, 1, '#ffffff');
      P(2, y0 + 4, W - 4, 1, '#b8b6aa');
      E(4, y0 - 2, W - 8, 5, 'rgba(210,230,255,0.35)');
      break;
    }
    case 'stage': {
      // Raised timber stage with a lit front edge and footlights.
      P(0, y0, W, FH, '#6a4428');
      for (let yy = 0; yy < FH - 4; yy += 4) P(0, y0 + yy, W, 1, '#58381f');
      P(0, y0, W, 1, '#8a5e38');
      P(0, y0 + FH - 4, W, 4, '#3a2416');
      P(0, y0 + FH - 4, W, 1, '#c89a48');
      for (let x = 4; x < W - 2; x += 10) E(x, y0 + FH - 3, 2, 1, PAL.amberHi);
      break;
    }
    case 'podium': {
      block(p, 2, y0 - 2, W - 4, FH + 1, '#7a4a2a', 9, '#5a361e');
      P(W / 2 - 4, y0 + 3, 8, 3, '#c89a48');
      P(W / 2 - 1, y0 - 6, 1, 5, '#2a2a28');
      P(W / 2 - 2, y0 - 7, 3, 2, '#3a3a38');
      E(W / 2 - 6, y0 - 2, 3, 1, PAL.amberHi);
      break;
    }
    case 'seat-row': {
      // A row of upholstered auditorium seats with armrests.
      for (let x = 0; x < W; x += 8) {
        P(x, y0 - 2, 8, 5, '#3a1a1c');
        P(x + 1, y0 - 1, 6, 3, '#9a3236');
        P(x + 1, y0 - 1, 6, 1, '#c25a54');
        P(x + 1, y0 + 4, 6, 6, '#7a262a');
        P(x + 1, y0 + 4, 6, 1, '#a84044');
        P(x, y0 + 2, 1, 9, '#2a1a14');
        P(x + 7, y0 + 2, 1, 9, '#2a1a14');
      }
      P(0, y0 + 11, W, 2, 'rgba(0,0,0,0.3)');
      break;
    }
    case 'command-dais': {
      // The Director's command station: a curved walnut console wrapped around a leather chair.
      block(p, 0, y0 - 2, W, FH + 1, '#3a2a22', 8, '#241a14');
      P(2, y0, W - 4, 3, '#1a1416');
      for (let i = 0; i < Math.floor((W - 6) / 10); i++) crt(p, 3 + i * 10, y0 - 6, 9, 6, i % 2 ? PAL.cyan : PAL.phosphor, seed + i);
      for (let x = 3; x < W - 3; x += 2) led(p, x, y0 + 4, hash(x, seed) > 0.75 ? PAL.red : hash(x, seed + 2) > 0.5 ? PAL.amber : PAL.phosphor);
      P(1, y0 + 6, W - 2, 1, '#c89a48');
      P(W / 2 - 4, y0 + FH - 4, 8, 6, '#4a1e18');
      P(W / 2 - 3, y0 + FH - 3, 6, 3, '#7a3226');
      break;
    }
    case 'training-rig': {
      if (v === 2) {
        // Blue training mat.
        P(0, y0 + 1, W, FH - 2, '#1c3a5a');
        P(1, y0 + 2, W - 2, FH - 4, '#2e5a8a');
        P(1, y0 + 2, W - 2, 1, '#4a7ab0');
        P(W / 2, y0 + 2, 1, FH - 4, '#1c3a5a');
      } else if (v === 1) {
        // Target post.
        P(7, y0 + 4, 2, 11, '#2a2a28');
        P(3, y0 - 6, 10, 10, '#e8e2d0');
        P(4, y0 - 5, 8, 8, '#c8392b');
        P(6, y0 - 3, 4, 4, '#e8e2d0');
        P(7, y0 - 2, 2, 2, '#c8392b');
      } else {
        // Steel obstacle block with hazard stripes.
        block(p, 0, y0 - 4, W, FH + 3, '#56626e', 7, '#3e4852');
        for (let x = 1; x < W - 1; x++) P(x, y0 + FH - 6, 1, 2, (x % 6) < 3 ? '#e8b030' : '#1e2228');
      }
      break;
    }
    case 'armchair': {
      const c = '#2e5a4a';
      P(2, y0 + 2, 12, 12, mix(shade(c, -0.75), OUTLINE, 0.5));
      P(3, y0 + 3, 10, 4, shade(c, -0.2));
      P(3, y0 + 3, 10, 1, shade(c, 0.2));
      P(3, y0 + 7, 10, 6, c);
      P(4, y0 + 7, 8, 1, shade(c, 0.3));
      P(2, y0 + 6, 2, 7, shade(c, -0.3));
      P(12, y0 + 6, 2, 7, shade(c, -0.3));
      break;
    }
    case 'fireplace': {
      // Stone hearth with a live fire.
      block(p, 0, y0 - 8, W, FH + 7, '#8a8478', 10, '#6a6458');
      P(6, y0 - 2, W - 12, 9, '#1a1210');
      E(8, y0 + 3, W - 16, 3, '#ff8a2a');
      E(10, y0 + 1, W - 20, 2, '#ffc04a');
      E(W / 2 - 1, y0, 2, 1, '#fff0a0');
      P(2, y0 - 8, W - 4, 2, '#a8a294');
      break;
    }
    case 'globe': {
      P(6, y0 + 10, 4, 4, '#3a2a1c');
      P(7, y0 + 6, 2, 5, '#5a4230');
      P(3, y0 - 2, 10, 10, OUTLINE);
      P(4, y0 - 1, 8, 8, '#3a7aa0');
      P(5, y0, 3, 3, '#6ab04a');
      P(8, y0 + 3, 3, 2, '#5aa042');
      P(5, y0, 1, 1, '#b8e0f0');
      break;
    }
    default:
      block(p, 0, y0, W, FH - 1, PAL.steel, 4);
  }
}

const BOOK = ['#7a3a2e', '#3f5c6e', '#6e6a3a', '#4a6a3f', '#8a6a3c', '#5a4a6e', '#9a8a5a', '#2e4a3a', '#a0522d', '#c9b98c'];

/** Small point lights that furniture casts (screens, pods, vending machines). */
export function objectLights(o: FacilityObject): LightDef[] {
  const cx = o.x + o.w / 2;
  const cy = o.y + o.h / 2;
  const r = Math.max(o.w, o.h);
  if (o.type === 'grounds') return groundLights(o);
  switch (o.type) {
    // Map editor library: candles and fire flicker warm, stage and ceiling lights are bright.
    case 'candelabra':
      return [{ x: cx, y: cy - 0.6, radius: 2.4, color: 0xffb35a, intensity: 0.55, flicker: 0.08 }];
    case 'altar':
      return [{ x: cx, y: o.y + 0.2, radius: 2.2 + r * 0.3, color: 0xffa04a, intensity: 0.45, flicker: 0.07 }];
    case 'brazier':
      return [{ x: cx, y: cy - 0.4, radius: 3.2, color: 0xff7a2a, intensity: 0.7, flicker: 0.12 }];
    case 'obelisk':
      return [{ x: cx, y: cy - 1.5, radius: 1.8, color: 0xffd870, intensity: 0.3, flicker: 0.02 }];
    case 'ritual-circle':
      return [{ x: cx, y: cy, radius: 1.5 + r * 0.25, color: 0xff6a3a, intensity: 0.25, flicker: 0.04 }];
    case 'spotlight':
      return [{ x: cx, y: cy + 1.2, radius: 4, color: 0xfff4d0, intensity: 0.75 }];
    case 'light-panel':
      return [{ x: cx, y: cy, radius: 4.5, color: 0xe8f4ff, intensity: 0.7 }];
    case 'radar-console':
      return [{ x: cx, y: o.y + 0.4, radius: 2.2, color: 0x7dffb0, intensity: 0.4, flicker: 0.02 }];
    case 'monitor-desk':
    case 'fume-hood':
      return [{ x: cx, y: o.y + 0.6, radius: 2, color: 0x6fe3ff, intensity: 0.3 }];
    case 'crt-bank':
      return [{ x: cx, y: o.y + 1.2, radius: 1.6 + r * 0.5, color: o.variant === 2 ? 0x6fe3ff : 0x7dffb0, intensity: 0.4, flicker: 0.02 }];
    case 'console':
      return [{ x: cx, y: cy + (o.h > o.w ? 0 : 0.6), radius: 1.5 + r * 0.45, color: o.variant === 1 || o.variant === 2 ? 0x6fe3ff : 0x7dffb0, intensity: 0.32 }];
    case 'security-desk':
      return [{ x: cx, y: o.y + 0.6, radius: 3, color: 0x7dffb0, intensity: 0.3 }];
    case 'sim-pod':
      return [{ x: cx, y: cy, radius: 2.6, color: 0x6fe3ff, intensity: 0.5, flicker: 0.01 }];
    case 'vending':
      return [{ x: cx, y: o.y + 1.2, radius: 2.6, color: 0xff9a6a, intensity: 0.45 }];
    case 'memory-chair':
      return [{ x: cx, y: o.y + 0.4, radius: 1.8, color: 0xffc56a, intensity: 0.4, flicker: 0.03 }];
    case 'reel-computer':
      return [{ x: cx, y: cy, radius: 1.5 + r * 0.3, color: 0xffb35a, intensity: 0.22 }];
    case 'desk':
      return o.w >= 2 ? [{ x: o.x + o.w - 0.5, y: o.y + 0.2, radius: 2, color: 0xffd08a, intensity: 0.35 }] : [];
    case 'radio':
      return [{ x: cx, y: cy, radius: 1.1, color: 0xffc56a, intensity: 0.25 }];
    case 'lamp-post':
      return [{ x: cx, y: cy - 0.2, radius: 3.4, color: 0xffcf8a, intensity: 0.75 }];
    case 'monitor-wall':
      return [{ x: cx, y: o.y + 1.6, radius: 2 + r * 0.4, color: 0x8a8cff, intensity: 0.42, flicker: 0.015 }];
    case 'stream-desk':
      return [{ x: cx, y: o.y + o.h + 0.2, radius: 2.6, color: 0xd45aff, intensity: 0.3 }];
    case 'server-rack':
      return [{ x: cx, y: o.y + 1, radius: 1.6, color: 0x6fe3ff, intensity: 0.3, flicker: 0.03 }];
    case 'floor-lamp':
      return [{ x: cx + 0.3, y: cy - 0.3, radius: 2.8, color: 0xffcf8a, intensity: 0.55 }];
    case 'mini-bar':
      return [{ x: o.x + o.w - 0.5, y: o.y - 0.2, radius: 1.8, color: 0x8ae0ff, intensity: 0.35 }];
    default:
      return [];
  }
}

// ---------------------------------------------------------------- light brushes & doors

/** A soft radial gradient with a hot core, used for the lightmap and the additive glows. */
export function paintLight(size = 128): HTMLCanvasElement {
  const c = canvas(size, size);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  // Approximates an inverse-square falloff that reaches zero at the edge.
  const stops = 12;
  for (let i = 0; i <= stops; i++) {
    const t = i / stops;
    const a = Math.pow(1 - t, 2.2) * (1 / (1 + t * t * 3));
    g.addColorStop(t, `rgba(255,255,255,${a.toFixed(4)})`);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

/** A tiny soft dot for dust motes drifting through lamp light. */
export function paintMote(): HTMLCanvasElement {
  const c = canvas(4, 4);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(255,240,210,0.35)';
  ctx.fillRect(0, 1, 4, 2);
  ctx.fillRect(1, 0, 2, 4);
  ctx.fillStyle = 'rgba(255,248,230,1)';
  ctx.fillRect(1, 1, 2, 2);
  return c;
}

/** One door panel (half of a sliding door), drawn for horizontal or vertical doors. */
export function paintDoorPanel(kind: 'standard' | 'security' | 'blast', vertical: boolean): HTMLCanvasElement {
  const c = canvas(vertical ? 6 : T, vertical ? T : T + 4);
  const ctx = ctx2d(c);
  const base = kind === 'blast' ? '#6e5e2c' : kind === 'security' ? '#5c6352' : '#71746a';
  const dark = shade(base, -0.45);
  const hi = shade(base, 0.25);
  if (vertical) {
    px(ctx, 0, 0, 6, T, dark);
    px(ctx, 1, 0, 4, T, base);
    px(ctx, 1, 0, 1, T, hi);
    if (kind === 'blast') for (let i = 0; i < T; i += 4) px(ctx, 2, i, 3, 2, '#1e1a0e');
    if (kind === 'security') px(ctx, 2, 6, 2, 4, '#2a2e26');
  } else {
    px(ctx, 0, 0, T, T + 4, dark);
    px(ctx, 0, 1, T, T + 1, base);
    px(ctx, 0, 1, T, 1, hi);
    px(ctx, 0, T + 2, T, 2, shade(base, -0.6));
    if (kind === 'standard') {
      px(ctx, 3, 4, T - 6, 5, '#1c2a2e');
      px(ctx, 4, 5, 2, 3, '#567f86');
    } else if (kind === 'security') {
      px(ctx, 3, 4, T - 6, 2, '#2a2e26');
      px(ctx, 3, 9, T - 6, 1, dark);
      px(ctx, 3, 11, T - 6, 1, dark);
    } else {
      for (let i = -4; i < T; i += 4) for (let y = 0; y < 4; y++) px(ctx, i + y, 10 + y, 2, 1, (Math.floor(i / 4) & 1) ? '#1e1a0e' : '#c9a23a');
      px(ctx, 2, 3, T - 4, 2, dark);
    }
  }
  return c;
}
