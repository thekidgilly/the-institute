/**
 * Character sprite sheets. Each frame is a 40x76 cell at the map's art density (32 px per tile,
 * shown at half size), feet on row 73.
 *
 * Everyone but the Head Doctor is built from the World Build character body (people.ts: layers in
 * the private art atlas): the house outfit of white tee, grey sweatpants and white shoes, or the
 * orange hazmat suit. Builds without the atlas fall back to the painted figures (tall.ts). The
 * Head Doctor wears his hooded robe sheet (doctorRobe.ts).
 *
 * Sheet: rows = facings (down, left, right, up); columns = stand, step A, step B, breathe, sit,
 * lie (the classic six, which custom sprites use too), then walk 0-5 and idle 0-3. "down" is the
 * front, "right" a true profile ("left" mirrors it), "up" the back.
 */
import type { CharacterAppearance, CharacterKind, Facing } from '@institute/shared';
import { robePalette, robeSheetGrid, ROBE_SHEET_H, ROBE_SHEET_W } from '../art/doctorRobe';
import { tallFigure } from './tall';
import { hasPeople, peopleSource, SRC } from './people';
import { sprite } from '../licensed';
import { hexToRgb, shade } from '../art/palette';
import { PixelBuffer, rgb, type RGB } from '../art/pixelBuffer';

export const CW = 40;
export const CH = 76;
/** Feet sit on this row of the cell. */
export const FOOT_Y = 73;
/** Frames are drawn at twice the map's density: show them at half size. */
export const SPRITE_SCALE = 0.5;
export const ISO_FACINGS: Facing[] = ['down', 'left', 'right', 'up'];
export const POSE = { stand: 0, stepA: 1, stepB: 2, breathe: 3, sit: 4, lie: 5 } as const;
/** The walk cycle and the idle breath (six and four frames). */
export const WALK = [6, 7, 8, 9, 10, 11];
export const IDLE = [12, 13, 14, 15];
export const ISO_FRAMES = 16;
/** Sheets in the classic layout (custom sprites, the robe) have only the first six columns. */
export const LEGACY_FRAMES = 6;

const CX = 20;

/** deep, shade, base, light. */
type Ramp = [RGB, RGB, RGB, RGB];
const ramp = (h: string, k = 1): Ramp => [rgb(shade(h, -0.42 * k)), rgb(shade(h, -0.22 * k)), rgb(h), rgb(shade(h, 0.16 * k))];

const lightness = (h: string) => {
  const [r, g, b] = hexToRgb(h);
  return (r * 0.3 + g * 0.55 + b * 0.15) / 255;
};

const FEM_HAIR = new Set(['long', 'bob', 'bun', 'ponytail', 'braids']);
export function bodyFrame(a: CharacterAppearance): 'masculine' | 'feminine' {
  if (a.frame) return a.frame;
  return FEM_HAIR.has(a.hairStyle) && a.facialHair === 'none' ? 'feminine' : 'masculine';
}

interface Kit {
  skin: Ramp;
  hair: Ramp;
  top: Ramp;
  coat: Ramp | null;
  shirt: Ramp;
  pants: Ramp;
  legsBare: boolean;
  shoe: Ramp;
  shoes: NonNullable<CharacterAppearance['shoes']>;
  accent: Ramp;
  belt: Ramp | null;
  glove: Ramp | null;
  sleevesShort: boolean;
}

export function kitOf(a: CharacterAppearance): Kit {
  const c = a.clothingColor;
  const dark = (h: string, k: number) => shade(h, k);
  let top = c;
  let coat: string | null = null;
  let shirt = a.shirtColor ?? '#e8e6e0';
  let pants = a.pantsColor ?? dark(c, -0.25);
  let legsBare = false;
  let shoes: Kit['shoes'] = a.shoes ?? 'shoes';
  let shoe = '#26221e';
  let belt: string | null = null;
  let sleevesShort = false;
  switch (a.clothing) {
    case 'sweats':
      // The house outfit: white tee, grey sweatpants, white shoes.
      top = '#ecebe6';
      pants = '#8a8d93';
      shoes = 'sneakers';
      sleevesShort = true;
      break;
    case 'lab-coat':
      coat = lightness(c) > 0.62 ? c : '#e6e2d4';
      shirt = a.shirtColor ?? '#3a3d44';
      top = shirt;
      pants = a.pantsColor ?? '#2f3034';
      shoes = a.shoes ?? 'boots';
      belt = '#6a4a30';
      break;
    case 'jumpsuit':
      pants = c;
      shoes = a.shoes ?? 'boots';
      belt = dark(c, -0.45);
      break;
    case 'gown':
      top = c;
      legsBare = true;
      shoes = a.shoes ?? 'slippers';
      sleevesShort = true;
      break;
    case 'security':
      top = a.shirtColor ?? '#9aa8b4';
      coat = dark(c, -0.1);
      pants = a.pantsColor ?? '#23262c';
      shoes = a.shoes ?? 'boots';
      belt = '#1a1a1a';
      break;
    case 'suit':
      coat = c;
      shirt = a.shirtColor ?? '#ecebe6';
      top = shirt;
      pants = a.pantsColor ?? c;
      shoe = '#141212';
      break;
    case 'scrubs':
      pants = c;
      shoes = a.shoes ?? 'sneakers';
      sleevesShort = true;
      break;
    case 'sweater':
      pants = a.pantsColor ?? '#4a4238';
      break;
    case 'uniform':
      pants = a.pantsColor ?? dark(c, -0.2);
      shoes = a.shoes ?? 'boots';
      belt = '#3a2a1a';
      break;
    case 'hoodie':
      pants = a.pantsColor ?? '#3a4a6a';
      shoes = a.shoes ?? 'sneakers';
      break;
    case 'dress':
      legsBare = true;
      shoe = '#2a1a1a';
      break;
    case 'overalls':
      top = a.shirtColor ?? '#c8b89a';
      pants = c;
      shoes = a.shoes ?? 'boots';
      break;
    case 'tracksuit':
      pants = c;
      shoes = a.shoes ?? 'sneakers';
      break;
    case 'casual':
      // T-shirt and jeans.
      pants = a.pantsColor ?? '#3d5178';
      shoes = a.shoes ?? 'sneakers';
      sleevesShort = true;
      break;
    case 'jacket':
      coat = c;
      shirt = a.shirtColor ?? '#d8d4ca';
      top = shirt;
      pants = a.pantsColor ?? '#3d5178';
      shoes = a.shoes ?? 'boots';
      break;
    case 'hazmat':
      // Orange hazmat suit (the licensed staff sprite replaces this when available).
      pants = c;
      shoes = a.shoes ?? 'boots';
      coat = null;
      break;
    case 'robe':
      // The Head Doctor's ceremonial robe: long, hooded, gold trim.
      coat = c;
      top = c;
      pants = a.pantsColor ?? dark(c, -0.3);
      shoes = a.shoes ?? 'boots';
      break;
  }
  if (shoes === 'boots') shoe = a.clothing === 'lab-coat' ? '#4a3426' : '#2a2420';
  if (shoes === 'sneakers') shoe = '#e4e2dc';
  if (shoes === 'slippers') shoe = '#cfcabd';
  return {
    skin: ramp(a.skinTone, 0.75),
    hair: ramp(a.hairColor, 1.1),
    top: ramp(top),
    coat: coat ? ramp(coat, 0.8) : null,
    shirt: ramp(shirt),
    pants: ramp(pants),
    legsBare,
    shoe: ramp(shoe),
    shoes,
    accent: ramp(a.accentColor),
    belt: belt ? ramp(belt) : null,
    glove: a.accessories.includes('gloves') ? ramp('#2a2a30') : null,
    sleevesShort,
  };
}

/** Painter for one cell (its own buffer, so the outline pass sees only this figure). */
class Cell {
  readonly b = new PixelBuffer(CW, CH);
  set(x: number, y: number, c: RGB) {
    this.b.set(Math.round(x), Math.round(y), c);
  }
  has(x: number, y: number) {
    if (x < 0 || y < 0 || x >= CW || y >= CH) return false;
    return this.b.data[(y * CW + x) * 4 + 3] > 0;
  }
}

function toCell(b: PixelBuffer): Cell {
  const c = new Cell();
  c.b.data.set(b.data);
  return c;
}

/** Lying down: the standing figure turned on its side, scaled to fit the cell. */
function lying(stand: Cell): Cell {
  const out = new Cell();
  // The figure's top row (heads differ in height).
  let top = 0;
  while (top < CH && ![...Array(CW).keys()].some((x) => stand.has(x, top))) top++;
  // Rotate 90° (head on the left), then squeeze it to fit the cell.
  const sx = Math.min(0.62, (CW - 3) / Math.max(1, FOOT_Y - top));
  for (let y = 0; y < CH; y++)
    for (let x = 0; x < CW; x++) {
      if (!stand.has(x, y)) continue;
      const i = (y * CW + x) * 4;
      const d = stand.b.data;
      const nx = Math.round(2 + (y - top) * sx);
      const ny = Math.round(FOOT_Y - 9 - (x - CX) * 0.8);
      if (nx >= 0 && nx < CW && ny >= 0 && ny < CH) out.b.set(nx, ny, [d[i], d[i + 1], d[i + 2]]);
    }
  return out;
}

function blit(dst: PixelBuffer, src: Cell, dx: number, dy: number, mirror: boolean): void {
  const s = src.b.data;
  for (let y = 0; y < CH; y++)
    for (let x = 0; x < CW; x++) {
      const i = (y * CW + x) * 4;
      if (!s[i + 3]) continue;
      dst.set(dx + (mirror ? CW - 1 - x : x), dy + y, [s[i], s[i + 1], s[i + 2]]);
    }
}

const sheetCache = new Map<string, HTMLCanvasElement>();

/** The Head Doctor's robe sheet, recoloured to his robe colour. */
function robeSheetCanvas(color: string | undefined): HTMLCanvasElement {
  const pal = robePalette(color);
  const grid = robeSheetGrid();
  const buf = new PixelBuffer(ROBE_SHEET_W, ROBE_SHEET_H);
  for (let y = 0; y < grid.length; y++)
    for (let x = 0; x < grid[y].length; x++) {
      const k = grid[y][x];
      if (k !== '.') buf.set(x, y, pal[k]);
    }
  const c = document.createElement('canvas');
  c.width = buf.w;
  c.height = buf.h;
  buf.flush(c.getContext('2d')!);
  return c;
}

function newSheet(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = CW * ISO_FRAMES;
  c.height = CH * ISO_FACINGS.length;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

/**
 * A sheet in the classic six-column layout (custom sprites, the robe), widened to the full layout:
 * the walk cycle steps A, A, stand, B, B, stand and the idle breath stand, stand, breathe, breathe.
 */
export function expandLegacy(src: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const [c, ctx] = newSheet();
  const cols = Math.round(w / (h / ISO_FACINGS.length) / (CW / CH)) >= ISO_FRAMES - 1 ? ISO_FRAMES : LEGACY_FRAMES;
  if (cols === ISO_FRAMES) {
    ctx.drawImage(src, 0, 0, w, h, 0, 0, c.width, c.height);
    return c;
  }
  ctx.drawImage(src, 0, 0, w, h, 0, 0, CW * LEGACY_FRAMES, c.height);
  const copy = (from: number, to: number) => ctx.drawImage(c, from * CW, 0, CW, c.height, to * CW, 0, CW, c.height);
  [POSE.stepA, POSE.stepA, POSE.stand, POSE.stepB, POSE.stepB, POSE.stand].forEach((p, i) => copy(p, WALK[i]));
  [POSE.stand, POSE.stand, POSE.breathe, POSE.breathe].forEach((p, i) => copy(p, IDLE[i]));
  return c;
}

/** Sheets built from the World Build body (the portrait frames their heads differently). */
export const PEOPLE_SHEETS = new WeakSet<HTMLCanvasElement>();

/** The full sheet from a people source sheet (11 columns: idle 0-3, walk 0-5, sit; 3 views). */
function peopleSheet(src: HTMLCanvasElement): HTMLCanvasElement {
  const [c, ctx] = newSheet();
  const map: Record<number, number> = { [POSE.stand]: SRC.idle[0], [POSE.stepA]: SRC.walk[1], [POSE.stepB]: SRC.walk[4], [POSE.breathe]: SRC.idle[2], [POSE.sit]: SRC.sit };
  WALK.forEach((col, i) => (map[col] = SRC.walk[i]));
  IDLE.forEach((col, i) => (map[col] = SRC.idle[i]));
  const views: Record<Facing, [number, boolean]> = { down: [0, false], right: [1, false], left: [1, true], up: [2, false] };
  ISO_FACINGS.forEach((f, row) => {
    const [vr, mirror] = views[f];
    for (let col = 0; col < ISO_FRAMES; col++) {
      if (col === POSE.lie) continue;
      const sc = map[col];
      ctx.save();
      if (mirror) {
        ctx.translate(col * CW * 2 + CW, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(src, sc * CW, vr * CH, CW, CH, col * CW, row * CH, CW, CH);
      ctx.restore();
    }
  });
  // Lying down, from the front standing frame (the back one for "up").
  const cellOf = (vr: number) => {
    const t = document.createElement('canvas');
    t.width = CW;
    t.height = CH;
    const tx = t.getContext('2d', { willReadFrequently: true })!;
    tx.drawImage(src, SRC.idle[0] * CW, vr * CH, CW, CH, 0, 0, CW, CH);
    const cell = new Cell();
    cell.b.data.set(tx.getImageData(0, 0, CW, CH).data);
    return cell;
  };
  const lieFront = lying(cellOf(0));
  const lieBack = lying(cellOf(2));
  const buf = new PixelBuffer(CW * ISO_FRAMES, CH * ISO_FACINGS.length);
  blit(buf, lieFront, POSE.lie * CW, ISO_FACINGS.indexOf('down') * CH, false);
  blit(buf, lieFront, POSE.lie * CW, ISO_FACINGS.indexOf('right') * CH, false);
  blit(buf, lieFront, POSE.lie * CW, ISO_FACINGS.indexOf('left') * CH, true);
  blit(buf, lieBack, POSE.lie * CW, ISO_FACINGS.indexOf('up') * CH, false);
  const lc = document.createElement('canvas');
  lc.width = buf.w;
  lc.height = buf.h;
  buf.flush(lc.getContext('2d')!);
  ctx.drawImage(lc, POSE.lie * CW, 0, CW, c.height, POSE.lie * CW, 0, CW, c.height);
  PEOPLE_SHEETS.add(c);
  return c;
}

/** A whole sheet: 16 poses × 4 facings. */
export function drawIsoCharacterSheet(a: CharacterAppearance, kind: CharacterKind): HTMLCanvasElement {
  const key = JSON.stringify([a.skinTone, a.hairStyle, a.hairColor, a.face, a.facialHair, a.clothing, a.clothingColor, a.accentColor, a.accessories, a.build, a.frame, a.shirtColor, a.pantsColor, a.shoes, a.mask, kind, hasPeople()]);
  const hit = sheetCache.get(key);
  if (hit) return hit;
  const keep = (c: HTMLCanvasElement) => {
    sheetCache.set(key, c);
    if (sheetCache.size > 120) sheetCache.delete(sheetCache.keys().next().value!);
    return c;
  };
  if (kind === 'director') {
    // The Head Doctor: lab coat, 3D glasses, on his hoverboard (chr_doctor in the art atlas).
    const doc = sprite('chr_doctor');
    if (doc) return keep(peopleSheet(doc));
    // Builds without the art: the hooded robe (only its colour changes).
    const r = robeSheetCanvas(a.clothingColor);
    return keep(expandLegacy(r, r.width, r.height));
  }
  const fem = bodyFrame(a) === 'feminine';
  const people = peopleSource(a, kind, fem);
  if (people) return keep(peopleSheet(people));
  const buf = new PixelBuffer(CW * LEGACY_FRAMES, CH * ISO_FACINGS.length);
  const row = (f: Facing) => ISO_FACINGS.indexOf(f) * CH;
  // No people art in this build: the painted figures (tall.ts).
  const K = kitOf(a);
  const fig = (view: 'front' | 'side' | 'back', pose: number) => toCell(tallFigure(a, kind, K, fem, view, pose, CW, CH, FOOT_Y));
  for (let p = 0; p < LEGACY_FRAMES; p++) {
    const front = p === POSE.lie ? lying(fig('front', POSE.stand)) : fig('front', p);
    const back = p === POSE.lie ? lying(fig('back', POSE.stand)) : fig('back', p);
    const prof = p === POSE.lie ? front : fig('side', p);
    blit(buf, front, p * CW, row('down'), false);
    blit(buf, prof, p * CW, row('right'), false);
    blit(buf, back, p * CW, row('up'), false);
    blit(buf, prof, p * CW, row('left'), true);
  }
  const c = document.createElement('canvas');
  c.width = buf.w;
  c.height = buf.h;
  buf.flush(c.getContext('2d')!);
  return keep(expandLegacy(c, c.width, c.height));
}

/** One frame scaled up, for previews (the character creator and the gallery). */
export function characterPreview(a: CharacterAppearance, kind: CharacterKind, facing: Facing = 'down', pose = 0, scale = 3): string {
  const sheet = drawIsoCharacterSheet(a, kind);
  const c = document.createElement('canvas');
  c.width = CW * scale;
  c.height = CH * scale;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sheet, pose * CW, ISO_FACINGS.indexOf(facing) * CH, CW, CH, 0, 0, c.width, c.height);
  return c.toDataURL();
}

