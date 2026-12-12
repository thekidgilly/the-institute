/**
 * Detailed character sprites. Each frame is a 40×68 cell drawn at twice the map's pixel density
 * (shown at half size, so every pixel of detail appears once you zoom in): a full figure about
 * 60 px tall with a dark outline, four-tone shading lit from the upper left, cloth folds and
 * texture, and per-outfit construction: an open lab coat over a dark shirt with lapels, pockets
 * and a belt, jumpsuits with zips, patient gowns, security vests, suits and ties, scrubs, sweaters,
 * hoodies, dresses, overalls, tracksuits and uniforms. Faces have eyes with whites, brows by
 * expression, nose and mouth; thirteen hair styles; facial hair; glasses, cap, headset, badge,
 * clipboard, tie, stethoscope, wristband and gloves; three builds and two body frames; boots,
 * shoes, sneakers or slippers.
 *
 * Sheet: rows = facings (down, left, right, up), columns = stand, step A, step B, breathe, sit,
 * lie. "down" and "right" show the front (turned slightly toward the way they walk); "up" and
 * "left" show the back.
 */
import type { Accessory, CharacterAppearance, CharacterKind, Facing } from '@institute/shared';
import { robePalette, robeSheetGrid, ROBE_SHEET_H, ROBE_SHEET_W } from '../art/doctorRobe';
import { hash, hexToRgb, shade } from '../art/palette';
import { PixelBuffer, rgb, type RGB } from '../art/pixelBuffer';
import { sprite } from '../licensed';

export const CW = 40;
export const CH = 68;
/** Feet sit on this row of the cell. */
export const FOOT_Y = 65;
/** Frames are drawn at twice the map's density: show them at half size. */
export const SPRITE_SCALE = 0.5;
export const ISO_FACINGS: Facing[] = ['down', 'left', 'right', 'up'];
export const POSE = { stand: 0, stepA: 1, stepB: 2, breathe: 3, sit: 4, lie: 5 } as const;
export const ISO_FRAMES = 6;

const OUTLINE = rgb('#17151d');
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

function kitOf(a: CharacterAppearance): Kit {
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

interface Body {
  sh: number; // half shoulder width
  chest: number;
  waist: number;
  hip: number;
  arm: number;
  leg: number;
  fem: boolean;
}

function bodyOf(a: CharacterAppearance): Body {
  const fem = bodyFrame(a) === 'feminine';
  const b = a.build ?? 'average';
  const i = b === 'slim' ? 0 : b === 'average' ? 1 : 2;
  return fem
    ? { sh: [8, 9, 11][i], chest: [8, 9, 10][i], waist: [5, 6, 8][i], hip: [8, 9, 10][i], arm: [3, 3, 4][i], leg: [4, 4, 5][i], fem }
    : { sh: [10, 11, 13][i], chest: [9, 10, 12][i], waist: [7, 8, 10][i], hip: [7, 8, 9][i], arm: [4, 4, 5][i], leg: [4, 5, 6][i], fem };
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
  rect(x: number, y: number, w: number, h: number, c: RGB) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.set(xx, yy, c);
  }
  /** Fill a span shaded across its width (light on the left), with a little cloth texture. */
  span(x0: number, x1: number, y: number, r: Ramp, seed = 0, flat = false) {
    const w = Math.max(1, x1 - x0);
    for (let x = x0; x <= x1; x++) {
      const t = (x - x0) / w;
      let k = flat ? 2 : t < 0.18 ? 3 : t < 0.66 ? 2 : t < 0.9 ? 1 : 0;
      const n = hash(x >> 1, y >> 1, seed);
      if (n > 0.95 && k > 0) k -= 1;
      else if (n < 0.025 && k < 3) k += 1;
      this.set(x, y, r[k]);
    }
  }
  outline() {
    const mark: number[] = [];
    for (let y = 0; y < CH; y++)
      for (let x = 0; x < CW; x++) {
        if (this.has(x, y)) continue;
        if (this.has(x + 1, y) || this.has(x - 1, y) || this.has(x, y + 1) || this.has(x, y - 1)) mark.push(x, y);
      }
    for (let i = 0; i < mark.length; i += 2) this.set(mark[i], mark[i + 1], OUTLINE);
  }
}

type LegMode = 'stand' | 'stepA' | 'stepB' | 'sit';

/** Draw one figure: front (turned slightly by `turn`: -1 left, 1 right) or back. */
function figure(a: CharacterAppearance, kind: CharacterKind, back: boolean, pose: number): Cell {
  const c = new Cell();
  const K = kitOf(a);
  const B = bodyOf(a);
  const legMode: LegMode = pose === POSE.stepA ? 'stepA' : pose === POSE.stepB ? 'stepB' : pose === POSE.sit ? 'sit' : 'stand';
  // Upper body offset: a bob when stepping, a breath, lower when seated.
  const du = pose === POSE.sit ? 9 : pose === POSE.stepA || pose === POSE.stepB ? -1 : pose === POSE.breathe ? 1 : 0;
  const turn = back ? 0 : -1;
  const shoulderY = 24 + du;
  const waistY = 39 + du;
  const hipY = 43 + du;
  const seed = a.clothingColor.length * 7 + (back ? 3 : 0);

  // ---------------------------------------------------------------- long hair behind the body
  if (!back && (a.hairStyle === 'long' || a.hairStyle === 'braids')) {
    for (let y = 12 + du; y < 33 + du; y++) {
      c.span(CX - 8, CX - 6, y, K.hair, 5);
      c.span(CX + 5, CX + 7, y, K.hair, 6);
    }
  }

  // ---------------------------------------------------------------- legs and feet
  const shoeTop = K.shoes === 'boots' ? 57 : K.shoes === 'slippers' ? 63 : K.shoes === 'sneakers' ? 61 : 62;
  const legR = K.legsBare ? K.skin : K.pants;
  const legs: [number, number][] = [
    [CX - B.leg, CX - 1],
    [CX + 1, CX + B.leg],
  ];
  if (legMode === 'sit') {
    // Seated, facing out: thighs come toward us (short and wide), shins hang down to the floor.
    for (let y = hipY; y < hipY + 4; y++) c.span(CX - B.hip, CX + B.hip, y, legR, seed + 1);
    for (const [x0, x1] of legs) {
      for (let y = hipY + 4; y < shoeTop; y++) c.span(x0, x1, y, legR, seed + 2);
      c.rect(x0, hipY + 3, x1 - x0 + 1, 1, legR[3]);
    }
  } else {
    // Pelvis, tapering from the hips into two legs.
    for (let y = hipY - 2; y < hipY + 2; y++) {
      const half = Math.round(B.hip - (y - (hipY - 2)) * 0.5);
      c.span(CX - half, CX + half, y, legR, seed + 1);
    }
    legs.forEach(([x0, x1], i) => {
      const lifted = (legMode === 'stepA' && i === 0) || (legMode === 'stepB' && i === 1);
      const lift = lifted ? 2 : 0;
      for (let y = hipY + 2; y < shoeTop - lift; y++) c.span(x0, x1, y, legR, seed + 2 + i);
      if (!K.legsBare) {
        // Knee crease and a seam down the inside of the leg.
        const kneeY = Math.round((hipY + shoeTop) / 2) - lift;
        c.set(i === 0 ? x0 + 1 : x1 - 1, kneeY, legR[1]);
        c.set(i === 0 ? x0 + 2 : x1 - 2, kneeY + 1, legR[1]);
        for (let y = hipY + 3; y < shoeTop - lift - 1; y += 1) c.set(i === 0 ? x1 : x0, y, legR[i === 0 ? 1 : 2]);
      }
    });
  }
  // Footwear.
  legs.forEach(([x0, x1], i) => {
    const lifted = legMode !== 'sit' && ((legMode === 'stepA' && i === 0) || (legMode === 'stepB' && i === 1));
    const lift = lifted ? 2 : 0;
    const outward = i === 0 ? -1 : 1;
    const top = shoeTop - lift;
    for (let y = top; y <= FOOT_Y - lift; y++) {
      const toe = y >= FOOT_Y - lift - 2 ? 1 : 0;
      const a0 = i === 0 ? x0 - toe : x0;
      const a1 = i === 1 ? x1 + toe : x1;
      c.span(a0, a1, y, K.shoe, seed + 9 + i);
    }
    // Sole, a toe highlight and, for boots, the cuff.
    c.rect(i === 0 ? x0 - 1 : x0, FOOT_Y - lift, x1 - x0 + 2, 1, K.shoes === 'sneakers' ? rgb('#9a968c') : K.shoe[0]);
    c.set(i === 0 ? x0 : x1, FOOT_Y - lift - 2, K.shoe[3]);
    if (K.shoes === 'boots') c.rect(x0, top, x1 - x0 + 1, 1, K.shoe[1]);
    if (K.shoes === 'sneakers') c.rect(x0, FOOT_Y - lift - 2, x1 - x0 + 1, 1, K.accent[2]);
    void outward;
  });

  // ---------------------------------------------------------------- torso and arms
  const halfAt = (y: number) => {
    // Torso core (between the arms).
    const t = y - shoulderY;
    const top = B.chest - B.arm + 1;
    if (t < 2) return top - 1;
    if (y <= waistY) return Math.round(top + ((B.waist - top) * (y - shoulderY - 2)) / Math.max(1, waistY - shoulderY - 2));
    return Math.round(B.waist + ((B.hip - B.waist) * (y - waistY)) / Math.max(1, hipY - 2 - waistY));
  };
  const dress = a.clothing === 'dress';
  const gown = a.clothing === 'gown';
  const torsoEnd = dress ? Math.min(shoeTop - 9, hipY + 9) : gown ? hipY + 8 : hipY - 2;
  for (let y = shoulderY; y < torsoEnd; y++) {
    let half = halfAt(Math.min(y, hipY - 2));
    if ((dress || gown) && y > waistY) half = Math.round(B.hip + (y - waistY) * (dress ? 0.45 : 0.2));
    c.span(CX - half, CX + half, y, K.top, seed + 20);
  }
  // Arms: sleeves from the shoulders, hands below.
  const sleeve = a.clothing === 'lab-coat' || a.clothing === 'suit' ? K.coat! : K.top;
  const armLen = 18;
  for (const side of [-1, 1]) {
    const outer = side < 0 ? CX - B.sh : CX + B.sh;
    const x0 = side < 0 ? outer : outer - B.arm + 1;
    const x1 = side < 0 ? outer + B.arm - 1 : outer;
    const swing = legMode === 'stepA' ? side : legMode === 'stepB' ? -side : 0;
    const handLift = legMode === 'sit' ? 0 : swing;
    for (let y = shoulderY + (side < 0 ? 0 : 0); y < shoulderY + armLen - handLift; y++) {
      const round = y === shoulderY ? 1 : 0;
      const short = K.sleevesShort && y > shoulderY + 6;
      c.span(x0 + (side < 0 ? round : 0), x1 - (side > 0 ? round : 0), y, short ? K.skin : sleeve, seed + 30 + side);
    }
    // A rounded, lit shoulder.
    c.rect(x0 + (side < 0 ? 1 : 0), shoulderY, B.arm - 1, 1, sleeve[3]);
    // Cuff and hand.
    const hy = shoulderY + armLen - handLift;
    if (!K.sleevesShort) c.rect(x0, hy - 1, x1 - x0 + 1, 1, sleeve[1]);
    const hand = K.glove ?? K.skin;
    const hx0 = side < 0 ? x0 - 1 : x0;
    const hx1 = side < 0 ? x1 : x1 + 1;
    const hh = K.glove ? 6 : 5;
    for (let y = hy; y < hy + hh; y++) c.span(hx0 + (y >= hy + hh - 1 ? 1 : 0), hx1 - (y >= hy + hh - 1 ? 1 : 0), y, hand, seed + 40);
    if (K.glove) for (let y = hy + 2; y < hy + hh - 1; y++) c.set(side < 0 ? hx1 - 1 : hx0 + 1, y, K.glove[1]);
    if (K.glove) c.rect(x0, hy, x1 - x0 + 1, 1, K.glove[1]);
    else c.set(side < 0 ? x1 : x0, hy + 2, K.skin[1]);
    // Armpit line where the sleeve meets the body.
    for (let y = shoulderY + 6; y < shoulderY + armLen - 3; y++) c.set(side < 0 ? x1 + 1 : x0 - 1, y, sleeve[0]);
  }

  // ---------------------------------------------------------------- outfit details
  const coatHem = Math.min(shoeTop - 3, hipY + 12);
  const collar = shoulderY;
  if (a.clothing === 'lab-coat' || a.clothing === 'suit' || a.clothing === 'security') {
    const C = K.coat!;
    const long = a.clothing === 'lab-coat';
    const hem = long ? coatHem : a.clothing === 'suit' ? hipY + 1 : waistY + 1;
    for (let y = shoulderY; y < hem; y++) {
      const core = halfAt(Math.min(y, hipY - 2));
      const edge = y > hipY - 2 ? Math.max(core, B.hip) + (long ? 1 + Math.floor((y - hipY) / 4) : 0) : core;
      // The opening in front: a V at the collar, a narrow gap down the chest, wider below the belt.
      const open = back ? -1 : y < shoulderY + 8 ? 1 + Math.floor((y - shoulderY) / 2) : y < waistY + 1 ? 4 : long ? 4 + Math.floor((y - waistY) / 3) : 3;
      for (const side of [-1, 1]) {
        const a0 = side < 0 ? CX - edge : CX + Math.max(0, open);
        const a1 = side < 0 ? CX - Math.max(0, open) : CX + edge;
        if (a1 < a0) continue;
        c.span(a0, a1, y, C, seed + 50 + side);
      }
      if (!back && open >= 0) {
        // Lapel: a light fold edge and a dark line under it.
        if (y < waistY - 2) {
          c.set(CX - open - 1, y, C[3]);
          c.set(CX + open + 1, y, C[1]);
          c.set(CX - open - 2, y, C[0]);
          c.set(CX + open + 2, y, C[0]);
        } else {
          c.set(CX - open, y, C[0]);
          c.set(CX + open, y, C[0]);
        }
      }
    }
    if (back) for (let y = shoulderY + 2; y < hem; y++) c.set(CX, y, C[1]);
    // Collar points.
    if (!back) {
      c.rect(CX - 4, collar - 1, 3, 1, C[3]);
      c.rect(CX + 2, collar - 1, 3, 1, C[2]);
    }
    // Folds and pockets on a long coat.
    if (long) {
      for (const fx of [CX - B.chest + 2, CX + B.chest - 3]) for (let y = waistY + 2; y < hem - 1; y++) if (hash(fx, y, 3) > 0.25) c.set(fx, y, C[1]);
      if (!back) {
        c.rect(CX - B.hip, hipY + 3, 4, 1, C[0]);
        c.rect(CX + B.hip - 3, hipY + 3, 4, 1, C[0]);
        c.rect(CX + 5, shoulderY + 7, 3, 1, C[0]);
        c.set(CX + 6, shoulderY + 6, rgb('#3a5aa8'));
        c.set(CX + 7, shoulderY + 6, rgb('#a8242e'));
      }
    }
    if (a.clothing === 'security' && !back) {
      // Patch and radio.
      c.rect(CX - B.chest + 3, shoulderY + 6, 3, 3, K.accent[2]);
      c.rect(CX + B.chest - 4, shoulderY + 5, 2, 4, rgb('#1a1a1a'));
      c.set(CX + B.chest - 4, shoulderY + 4, rgb('#1a1a1a'));
    }
  }
  if (!back && (a.clothing === 'lab-coat' || a.clothing === 'suit')) {
    // Shirt buttons down the opening.
    for (let y = shoulderY + 3; y < waistY; y += 3) c.set(CX + turn * 0, y, K.shirt[a.clothing === 'suit' ? 1 : 3]);
  }
  if (a.clothing === 'jumpsuit' || a.clothing === 'tracksuit') {
    if (!back) for (let y = shoulderY + 1; y < hipY; y++) c.set(CX, y, K.top[a.clothing === 'jumpsuit' ? 0 : 3]);
    if (!back && a.clothing === 'jumpsuit') c.rect(CX + 3, shoulderY + 4, 3, 3, K.top[1]);
    if (a.clothing === 'tracksuit') {
      for (const side of [-1, 1]) {
        const x = side < 0 ? CX - B.sh + 1 : CX + B.sh - 1;
        for (let y = shoulderY + 1; y < shoulderY + armLen - 1; y++) c.set(x, y, K.accent[3]);
        const lx = side < 0 ? CX - B.leg : CX + B.leg;
        for (let y = hipY + 2; y < shoeTop - 1; y++) c.set(lx, y, K.accent[3]);
      }
    }
  }
  if (a.clothing === 'scrubs' && !back) {
    for (let i = 0; i < 4; i++) {
      c.set(CX - 3 + i, shoulderY + i, K.skin[2]);
      c.set(CX + 3 - i, shoulderY + i, K.skin[2]);
    }
    c.rect(CX - 1, shoulderY, 3, 4, K.skin[2]);
    c.rect(CX - B.chest + 3, shoulderY + 7, 3, 1, K.top[0]);
  }
  if (a.clothing === 'sweater') {
    for (let y = shoulderY + 2; y < hipY - 2; y++) for (let x = CX - halfAt(y); x <= CX + halfAt(y); x += 2) if (hash(x, y, 4) > 0.55) c.set(x, y, K.top[1]);
    c.rect(CX - 3, shoulderY, 7, 1, K.top[0]);
    c.rect(CX - halfAt(hipY - 3), hipY - 3, 2 * halfAt(hipY - 3) + 1, 1, K.top[1]);
  }
  if (a.clothing === 'hoodie') {
    // Hood behind the neck, a front pocket and drawstrings.
    c.rect(CX - 5, shoulderY - 2, 11, 3, K.top[1]);
    if (!back) {
      c.set(CX - 2, shoulderY + 1, K.top[3]);
      c.set(CX + 2, shoulderY + 1, K.top[3]);
      c.rect(CX - 2, shoulderY + 2, 1, 4, rgb('#e8e4dc'));
      c.rect(CX + 2, shoulderY + 2, 1, 4, rgb('#e8e4dc'));
      c.rect(CX - 5, waistY - 2, 11, 1, K.top[0]);
      c.rect(CX - 5, waistY - 1, 1, 3, K.top[0]);
      c.rect(CX + 5, waistY - 1, 1, 3, K.top[0]);
    }
  }
  if (a.clothing === 'overalls') {
    // Bib and straps over the shirt, the trousers part of the same cloth.
    const O = K.pants;
    for (let y = shoulderY + 7; y < hipY - 1; y++) c.span(CX - 5, CX + 5, y, O, seed + 60);
    for (const sx of [CX - 5, CX + 4]) for (let y = shoulderY; y < shoulderY + 7; y++) c.rect(sx, y, 2, 1, O[1]);
    if (!back) {
      c.set(CX - 4, shoulderY + 7, rgb('#d8c070'));
      c.set(CX + 4, shoulderY + 7, rgb('#d8c070'));
      c.rect(CX - 3, shoulderY + 10, 7, 4, O[1]);
    }
  }
  if (a.clothing === 'uniform' && !back) {
    for (let y = shoulderY + 3; y < waistY; y += 3) {
      c.set(CX - 2, y, rgb('#d8c070'));
      c.set(CX + 2, y, rgb('#d8c070'));
    }
    c.rect(CX - B.sh, shoulderY, B.arm, 1, rgb('#d8c070'));
    c.rect(CX + B.sh - B.arm + 1, shoulderY, B.arm, 1, rgb('#d8c070'));
    c.rect(CX - B.chest + 3, shoulderY + 5, 3, 2, K.accent[2]);
  }
  if (gown && !back) {
    // Ties at the neck and a faint pattern.
    for (let y = shoulderY + 2; y < torsoEnd; y += 3) for (let x = CX - halfAt(Math.min(y, hipY - 2)) + 1; x < CX + B.hip; x += 4) c.set(x + (y % 2), y, K.top[1]);
    c.rect(CX - 2, shoulderY, 5, 1, K.top[0]);
  }
  if (dress && !back) {
    c.rect(CX - B.waist, waistY, 2 * B.waist + 1, 1, K.accent[2]);
    for (let y = waistY + 2; y < torsoEnd; y++) if (y % 3 === 0) c.set(CX - 2, y, K.top[1]);
  }
  // Belt with a buckle.
  if (K.belt && !dress && !gown) {
    const half = halfAt(waistY);
    if (a.clothing === 'lab-coat' && !back) c.rect(CX - 3, waistY, 7, 2, K.belt[2]);
    else if (a.clothing !== 'lab-coat') c.rect(CX - half, waistY, 2 * half + 1, 2, K.belt[2]);
    if (!back) {
      c.rect(CX - 1, waistY, 3, 2, rgb('#c8b070'));
      c.set(CX, waistY, K.belt[0]);
    }
  }
  if (kind === 'subject' && !back && (a.clothing === 'jumpsuit' || gown)) {
    // Subject number tag.
    c.rect(CX - B.chest + 3, shoulderY + 5, 4, 3, rgb('#e8e4d8'));
    c.rect(CX - B.chest + 4, shoulderY + 6, 2, 1, rgb('#2a2a2a'));
  }

  // ---------------------------------------------------------------- neck, head and face
  const hy = 7 + du; // top of the skull
  for (let y = hy + 13; y < shoulderY + 1; y++) c.span(CX - 2, CX + 2, y, K.skin, seed + 70);
  c.rect(CX - 2, hy + 14, 5, 1, K.skin[1]);
  const headRows: [number, number][] = [
    [-4, 3],
    [-5, 4],
    [-6, 5],
    [-6, 5],
    [-6, 5],
    [-6, 5],
    [-6, 5],
    [-6, 5],
    [-6, 5],
    [-6, 5],
    [-5, 4],
    [-5, 4],
    [-4, 3],
    [-3, 2],
  ];
  headRows.forEach(([l, r], i) => {
    const y = hy + 1 + i;
    for (let x = CX + l; x <= CX + r; x++) {
      const t = (x - (CX + l)) / (r - l);
      let k = t < 0.22 ? 3 : t < 0.72 ? 2 : 1;
      if (i >= 12) k = Math.min(k, 1);
      c.set(x, y, K.skin[k]);
    }
  });
  // Ears.
  c.rect(CX - 7, hy + 6, 1, 3, K.skin[2]);
  c.rect(CX + 6, hy + 6, 1, 3, K.skin[1]);
  if (!back) {
    const fx = CX + turn; // face centre, turned slightly
    const ey = hy + 7;
    // Eyes: white, iris, and a lid line.
    const eye = (x: number) => {
      c.set(x, ey, rgb('#f2efe6'));
      c.set(x + 1, ey, rgb('#2a1c16'));
      c.set(x + 1, ey + 1, rgb('#1a1210'));
      c.set(x, ey + 1, K.skin[1]);
      c.rect(x, ey - 1, 2, 1, K.skin[0]);
    };
    eye(fx - 4);
    eye(fx + 2);
    // Brows by face.
    const brow = (x: number, inner: number) => {
      const tilt = a.face === 'stern' ? [1, 0] : a.face === 'tired' ? [0, 1] : a.face === 'soft' ? [0, 0] : [0, 0];
      const by = ey - 3;
      const col = K.hair[0];
      c.set(x, by + (inner < 0 ? tilt[0] : tilt[1]), col);
      c.set(x + 1, by, col);
      c.set(x + 2, by + (inner > 0 ? tilt[0] : tilt[1]), col);
      if (a.face !== 'sharp') c.set(x + 1, by - (a.face === 'soft' ? 1 : 0), col);
    };
    brow(fx - 5, 1);
    brow(fx + 2, -1);
    // Nose and mouth.
    c.set(fx + 1, ey + 2, K.skin[1]);
    c.set(fx + 1, ey + 3, K.skin[1]);
    c.rect(fx - 1, ey + 4, 3, 1, K.skin[1]);
    c.set(fx, ey + 4, K.skin[0]);
    const lip = rgb(shade(a.skinTone, -0.38));
    c.rect(fx - 2, ey + 6, 5, 1, lip);
    if (a.face === 'soft') {
      c.set(fx - 3, ey + 5, lip);
      c.set(fx + 3, ey + 5, lip);
    }
    if (a.face === 'tired') c.rect(fx - 4, ey + 2, 2, 1, K.skin[1]);
    if (B.fem) {
      c.rect(fx - 4, ey - 1, 2, 1, K.hair[0]);
      c.rect(fx + 2, ey - 1, 2, 1, K.hair[0]);
    }
    // Facial hair.
    const fh = K.hair;
    if (a.facialHair === 'stubble' || a.facialHair === 'beard') for (let y = ey + 4; y < hy + 14; y++) for (let x = CX - 5; x <= CX + 4; x++) if (hash(x, y, 8) > (a.facialHair === 'beard' ? 0.05 : 0.55) && !(y === ey + 6 && Math.abs(x - fx) < 3)) c.set(x, y, a.facialHair === 'beard' ? fh[(x + y) % 3 === 0 ? 1 : 2] : fh[1]);
    if (a.facialHair === 'mustache' || a.facialHair === 'goatee' || a.facialHair === 'beard') c.rect(fx - 3, ey + 5, 7, 1, fh[1]);
    if (a.facialHair === 'goatee') {
      c.rect(fx - 1, ey + 7, 3, 3, fh[2]);
      c.set(fx - 1, ey + 9, fh[1]);
    }
  }
  paintHair(c, a, K, hy, back);

  // ---------------------------------------------------------------- accessories
  const acc = new Set(a.accessories);
  if (!back && acc.has('glasses')) {
    const fx = CX + turn;
    const ey = hy + 7;
    for (const x0 of [fx - 5, fx + 1]) {
      c.rect(x0, ey - 1, 4, 1, OUTLINE);
      c.rect(x0, ey + 2, 4, 1, OUTLINE);
      c.rect(x0, ey, 1, 2, OUTLINE);
      c.rect(x0 + 3, ey, 1, 2, OUTLINE);
      c.set(x0 + 1, ey, rgb('#9fd8e0'));
      c.set(x0 + 2, ey + 1, rgb('#4a8a98'));
    }
    c.set(fx - 1, ey, OUTLINE);
    c.set(fx, ey, OUTLINE);
  }
  if (acc.has('cap')) {
    for (let y = hy - 2; y < hy + 3; y++) c.span(CX - 6 + (y === hy - 2 ? 2 : 0), CX + 5 - (y === hy - 2 ? 2 : 0), y, K.accent, 12);
    if (!back) c.rect(CX - 7 + turn, hy + 3, 10, 1, K.accent[0]);
    c.set(CX, hy - 2, K.accent[3]);
  }
  if (acc.has('headset')) {
    for (let x = CX - 6; x <= CX + 5; x++) c.set(x, hy - 1 + (Math.abs(x - CX) > 4 ? 1 : 0), rgb('#2a2a2a'));
    c.rect(CX - 8, hy + 5, 2, 4, rgb('#2a2a2a'));
    c.rect(CX + 6, hy + 5, 2, 4, rgb('#2a2a2a'));
    if (!back) for (let i = 0; i < 4; i++) c.set(CX - 7 + i, hy + 9 + Math.floor(i / 2), rgb('#2a2a2a'));
  }
  if (!back && acc.has('tie') && !['scrubs', 'gown', 'hoodie', 'dress', 'overalls'].includes(a.clothing)) {
    c.rect(CX - 1, shoulderY, 3, 2, K.accent[2]);
    for (let y = shoulderY + 2; y < waistY - 1; y++) c.rect(CX - 1 + (y > waistY - 4 ? 0 : 0), y, 3, 1, K.accent[(y % 3) === 0 ? 1 : 2]);
    c.set(CX, waistY - 1, K.accent[1]);
  }
  if (!back && acc.has('badge')) {
    const bx = CX + B.chest - 5;
    c.rect(bx, shoulderY + 7, 3, 4, rgb('#ece8dc'));
    c.rect(bx, shoulderY + 7, 3, 1, K.accent[2]);
    c.set(bx + 1, shoulderY + 9, rgb('#7a8a98'));
  }
  if (acc.has('stethoscope')) {
    for (let i = -4; i <= 4; i++) c.set(CX + i, shoulderY + 1 + Math.round((i * i) / 6), rgb('#3a3e48'));
    if (!back) {
      for (let y = shoulderY + 4; y < shoulderY + 10; y++) c.set(CX + 4, y, rgb('#3a3e48'));
      c.rect(CX + 3, shoulderY + 10, 3, 2, rgb('#c8ccd0'));
    }
  }
  if (acc.has('wristband')) c.rect(CX - B.sh, shoulderY + armLen - 2, B.arm, 1, K.accent[3]);
  if (!back && acc.has('clipboard') && legMode !== 'sit') {
    const x0 = CX + B.sh - 1;
    c.rect(x0, shoulderY + 10, 6, 9, rgb('#7a5a3a'));
    c.rect(x0 + 1, shoulderY + 11, 4, 7, rgb('#ece8dc'));
    for (let y = shoulderY + 13; y < shoulderY + 17; y += 2) c.rect(x0 + 1, y, 3, 1, rgb('#8a8a80'));
    c.rect(x0 + 2, shoulderY + 10, 2, 1, rgb('#c8ccd0'));
  }
  c.outline();
  return c;
}

function paintHair(c: Cell, a: CharacterAppearance, K: Kit, hy: number, back: boolean): void {
  const [d, s, m, l] = K.hair;
  const style = a.hairStyle;
  // A cap of hair over the skull: rows from `top` down to `line` (the hairline in front).
  const cap = (top: number, line: number, wide: number, sideTo: number) => {
    const last = hy + (back ? 13 : line);
    for (let y = hy + top; y <= last; y++) {
      const r = y - (hy + top);
      let half = Math.min(6 + wide, 3 + wide + r * 2);
      // From behind, the skull rounds off into the nape.
      if (back) half -= Math.max(0, y - (last - 3));
      for (let x = CX - half - 1; x <= CX + half; x++) {
        const t = (x - (CX - half - 1)) / (2 * half + 1);
        const tex = hash(x, y, 21);
        let k = t < 0.25 ? 3 : t < 0.7 ? 2 : 1;
        if (tex > 0.82) k = Math.max(0, k - 1);
        if ((x + y * 2) % 5 === 0 && k > 1) k = 1;
        c.set(x, y, K.hair[k]);
      }
    }
    if (!back)
      for (let y = hy + line; y <= hy + sideTo; y++) {
        c.set(CX - 6 - wide, y, s);
        c.set(CX - 5 - wide, y, m);
        c.set(CX + 5 + wide, y, d);
        c.set(CX + 4 + wide, y, s);
      }
  };
  switch (style) {
    case 'bald':
      c.set(CX - 3, hy + 2, rgb(shade(a.skinTone, 0.3)));
      c.set(CX - 2, hy + 2, rgb(shade(a.skinTone, 0.22)));
      for (const x of [CX - 7, CX + 6]) c.rect(x, hy + 4, 1, 3, s);
      if (back) c.rect(CX - 5, hy + 9, 10, 2, s);
      return;
    case 'crew':
      cap(0, 2, 0, 5);
      return;
    case 'short':
      cap(-1, 3, 0, 6);
      return;
    case 'side-part':
      cap(-1, 3, 0, 6);
      if (!back) {
        for (let i = 0; i < 6; i++) c.set(CX - 2 + i, hy + 3 + Math.floor(i / 3), m);
        for (let y = hy - 1; y < hy + 3; y++) c.set(CX - 3, y, s);
      }
      return;
    case 'messy':
      cap(-1, 3, 1, 6);
      // Spikes and tufts sticking out.
      for (const [x, y] of [
        [-6, -2], [-3, -3], [0, -3], [3, -2], [6, -1], [-8, 1], [7, 1], [-4, 4], [2, 4],
      ] as [number, number][]) {
        c.set(CX + x, hy + y, x < 0 ? l : s);
        c.set(CX + x, hy + y + 1, m);
      }
      return;
    case 'pompadour':
      cap(-1, 3, 0, 6);
      for (let y = hy - 4; y < hy + 1; y++) for (let x = CX - 5; x <= CX + 3; x++) if ((x - CX + 1) ** 2 / 25 + (y - hy + 1) ** 2 / 10 < 1) c.set(x, y, x < CX - 2 ? l : m);
      return;
    case 'curly':
    case 'afro': {
      const big = style === 'afro';
      const rx = big ? 10 : 8;
      const ry = big ? 9 : 7;
      const cy = hy + (big ? 3 : 3);
      for (let y = cy - ry; y <= cy + ry; y++)
        for (let x = CX - rx; x <= CX + rx; x++) {
          const n = ((x - CX + 0.5) / rx) ** 2 + ((y - cy) / ry) ** 2;
          const bumpy = n < 1 - hash(x >> 1, y >> 1, 9) * 0.18;
          if (!bumpy) continue;
          if (!back && y > hy + 3 && Math.abs(x - CX) < 6) continue; // leave the face
          const k = hash(x >> 1, y >> 1, 11) > 0.6 ? 3 : x < CX ? 2 : 1;
          c.set(x, y, K.hair[(x + y) % 4 === 0 ? 0 : k]);
        }
      return;
    }
    case 'long':
    case 'bob':
    case 'braids': {
      cap(-1, 3, 1, style === 'bob' ? 13 : 15);
      if (style === 'bob') for (const x of [CX - 7, CX + 6]) c.rect(x, hy + 3, 1, 11, x < CX ? m : s);
      if (back)
        for (let y = hy + 13; y < hy + (style === 'bob' ? 15 : 27); y++) for (let x = CX - 6; x <= CX + 5; x++) c.set(x, y, K.hair[x < CX - 2 ? 3 : x > CX + 2 ? 1 : 2]);
      if (style === 'braids')
        for (const x of back ? [CX - 3, CX + 2] : [CX - 7, CX + 6])
          for (let y = hy + 12; y < hy + 30; y++) {
            c.set(x, y, (y % 3 === 0 ? d : y % 3 === 1 ? m : l));
            c.set(x + 1, y, (y % 3 === 0 ? s : y % 3 === 1 ? d : m));
          }
      return;
    }
    case 'bun':
      cap(-1, 3, 0, 6);
      for (let y = hy - 5; y < hy; y++) for (let x = CX - 3; x <= CX + 2; x++) if ((x - CX + 0.5) ** 2 / 9 + (y - hy + 2.5) ** 2 / 6 < 1) c.set(x, y, x < CX - 1 ? l : m);
      return;
    case 'ponytail':
      cap(-1, 3, 0, 6);
      if (back) for (let y = hy + 6; y < hy + 22; y++) c.rect(CX - 1, y, 3, 1, K.hair[y % 3 === 0 ? 1 : 2]);
      else c.rect(CX + 6, hy + 5, 2, 6, s);
      c.rect(CX - 1, hy + 5, 3, 1, K.accent[2]);
      return;
  }
}

/** Lying down: the standing figure turned on its side, scaled to fit the cell. */
function lying(stand: Cell): Cell {
  const out = new Cell();
  // Rotate 90° clockwise into a 60-wide figure, then squeeze to fit 38 px.
  const sx = 0.62;
  for (let y = 0; y < CH; y++)
    for (let x = 0; x < CW; x++) {
      if (!stand.has(x, y)) continue;
      const i = (y * CW + x) * 4;
      const d = stand.b.data;
      // Head (top of the cell) ends up on the left.
      const nx = Math.round(1 + (y - 2) * sx);
      const ny = Math.round(FOOT_Y - 6 - (x - CX) * 0.55);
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

/** A whole sheet: 6 poses × 4 facings. */
export function drawIsoCharacterSheet(a: CharacterAppearance, kind: CharacterKind): HTMLCanvasElement {
  const key = JSON.stringify([a.skinTone, a.hairStyle, a.hairColor, a.face, a.facialHair, a.clothing, a.clothingColor, a.accentColor, a.accessories, a.build, a.frame, a.shirtColor, a.pantsColor, a.shoes, a.mask, kind]);
  const hit = sheetCache.get(key);
  if (hit) return hit;
  if (kind === 'director') {
    // The Head Doctor always wears his hooded robe (only its colour changes).
    const c = robeSheetCanvas(a.clothingColor);
    sheetCache.set(key, c);
    return c;
  }
  if (a.clothing === 'hazmat') {
    const hz = hazmatSheet();
    if (hz) {
      sheetCache.set(key, hz);
      return hz;
    }
  }
  const buf = new PixelBuffer(CW * ISO_FRAMES, CH * ISO_FACINGS.length);
  const row = (f: Facing) => ISO_FACINGS.indexOf(f) * CH;
  for (let p = 0; p < ISO_FRAMES; p++) {
    // Chibi figures (reference sprite sheet): front, true profile and back views.
    // Mini figures in the style of the reference video: front, true profile and back views.
    const front = p === POSE.lie ? lying(mini(a, kind, 'front', POSE.stand)) : mini(a, kind, 'front', p);
    const back = p === POSE.lie ? lying(mini(a, kind, 'back', POSE.stand)) : mini(a, kind, 'back', p);
    const prof = p === POSE.lie ? front : mini(a, kind, 'side', p);
    blit(buf, front, p * CW, row('down'), false);
    blit(buf, prof, p * CW, row('right'), false);
    blit(buf, back, p * CW, row('up'), false);
    blit(buf, prof, p * CW, row('left'), true);
  }
  const c = document.createElement('canvas');
  c.width = buf.w;
  c.height = buf.h;
  buf.flush(c.getContext('2d')!);
  sheetCache.set(key, c);
  if (sheetCache.size > 120) sheetCache.delete(sheetCache.keys().next().value!);
  return c;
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

// =====================================================================================
// Chibi figures in the style of Mike's reference sprite sheet: a big head (about 40% of the
// height) with large dark eyes and a shaded hair mass, a compact padded body, short legs and
// chunky shoes; three to four tones per material, folds and seams, and a soft dark outline
// tinted by whatever it surrounds. Real side views (profile, walking stride) and back views.
// =====================================================================================

type View = 'front' | 'side' | 'back';

const EYE_DARK = rgb('#2a1c18');
const IRIS = rgb('#4a3226');
const IRIS_LO = rgb('#6a4630');
const SCLERA = rgb('#efe8df');
const SHINE = rgb('#ffffff');
const MOUTH = rgb('#8c4a44');
const LINE = rgb('#1c1922');

const mixRgb = (a: RGB, b: RGB, t: number): RGB => [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];

/** Ramp tone for a pixel of a rounded mass lit from the upper left. u, v in 0..1 across it. */
function lit(r: Ramp, u: number, v: number, n = 0): RGB {
  const d = u * 0.65 + v * 0.55 + n;
  return r[d < 0.32 ? 3 : d < 0.72 ? 2 : d < 0.98 ? 1 : 0];
}

function chibi(a: CharacterAppearance, kind: CharacterKind, view: View, pose: number): Cell {
  void kind;
  const c = new Cell();
  const K = kitOf(a);
  const B = bodyOf(a);
  const walkA = pose === POSE.stepA;
  const walkB = pose === POSE.stepB;
  const sit = pose === POSE.sit;
  const bob = walkA || walkB ? -1 : pose === POSE.breathe ? 1 : 0;
  const drop = sit ? 6 : 0;
  const has = (x: Accessory) => a.accessories.includes(x);

  const HT = 7 + bob + drop; // head top
  const HB = 30 + bob + drop; // head bottom (chin)
  const HW = 12; // head half width
  const TT = HB - 2; // torso top (under the chin)
  const TB = 47 + drop; // torso bottom (hips)
  const SHOE = 59; // shoe top
  const th = B.fem ? [7, 8, 9][['slim', 'average', 'broad'].indexOf(a.build ?? 'average')] : [8, 9, 10][['slim', 'average', 'broad'].indexOf(a.build ?? 'average')];
  const side = view === 'side';
  const back = view === 'back';
  const ey = HT + 13;
  const seed = a.clothingColor.length * 13;

  const sleeve = K.coat && a.clothing !== 'security' ? K.coat : K.top;
  const legR = K.legsBare ? K.skin : K.pants;
  const long = a.hairStyle === 'long' || a.hairStyle === 'braids';

  // ------------------------------------------------ hair behind the body (long styles)
  if (long && !side) {
    const x0 = CX - HW + (back ? 0 : -1);
    const x1 = CX + HW - (back ? 0 : -1);
    for (let y = HT + 10; y < TT + 12; y++) {
      const v = (y - HT) / 30;
      for (let x = x0; x <= x1; x++) {
        if (!back && x > CX - HW + 3 && x < CX + HW - 3) continue;
        c.set(x, y, lit(K.hair, (x - x0) / (x1 - x0), v, a.hairStyle === 'braids' && (y - HT) % 4 === 0 ? 0.3 : 0));
      }
    }
  }
  if (long && side) {
    for (let y = HT + 8; y < TT + 11; y++) for (let x = CX - HW; x < CX - 2; x++) c.set(x, y, lit(K.hair, (x - CX + HW) / 10, (y - HT) / 30));
  }

  // ------------------------------------------------ legs and shoes
  const shoeR = K.shoe;
  const drawShoe = (x0: number, w: number, top: number, dir: number) => {
    // dir: 0 front, 1 pointing right (side), -1 heel (back)
    for (let y = top; y <= FOOT_Y; y++) {
      const t = (y - top) / Math.max(1, FOOT_Y - top);
      const ext = dir === 1 ? (y >= top + 2 ? 3 : 1) : 0;
      for (let x = x0 - (dir === 0 && t > 0.4 ? 1 : 0); x <= x0 + w - 1 + ext + (dir === 0 && t > 0.4 ? 0 : 0); x++) {
        const u = (x - x0) / (w + ext);
        let col = lit(shoeR, u, t * 0.8);
        if (y === FOOT_Y) col = K.shoes === 'sneakers' ? rgb('#9e9a90') : shoeR[0];
        else if (y === top && K.shoes === 'boots') col = shoeR[1];
        c.set(x, y, col);
      }
    }
    if (K.shoes === 'sneakers') for (let x = x0; x < x0 + w; x++) c.set(x, FOOT_Y - 2, K.accent[2]);
    if (K.shoes === 'boots' && dir !== -1) for (let y = top + 1; y < FOOT_Y - 2; y += 2) c.set(x0 + Math.floor(w / 2), y, shoeR[3]);
    if (dir === 0) c.set(x0 + 1, FOOT_Y - 3, shoeR[3]);
  };
  const shoeTop = K.shoes === 'boots' ? 58 : K.shoes === 'slippers' ? 62 : SHOE + 1;

  if (!side) {
    const legs: [number, number][] = [
      [CX - 6, CX - 1],
      [CX + 1, CX + 6],
    ];
    if (sit) {
      for (let y = TB; y < TB + 3; y++) for (let x = CX - 7; x <= CX + 7; x++) c.set(x, y, lit(legR, (x - CX + 7) / 14, 0.1));
      legs.forEach(([x0, x1]) => {
        for (let y = TB + 3; y < shoeTop; y++) for (let x = x0; x <= x1; x++) c.set(x, y, lit(legR, (x - x0) / 6, 0.5));
        drawShoe(x0, x1 - x0 + 1, shoeTop, back ? -1 : 0);
      });
    } else {
      legs.forEach(([x0, x1], i) => {
        const lift = (walkA && i === 0) || (walkB && i === 1) ? 2 : 0;
        for (let y = TB - 1; y < shoeTop - lift; y++)
          for (let x = x0; x <= x1; x++) {
            let col = lit(legR, (x - x0) / 6, (y - TB) / 14);
            // Inside seam and a knee crease.
            if ((i === 0 && x === x1) || (i === 1 && x === x0)) col = legR[1];
            if (!K.legsBare && y === TB + 6 - lift && (x === x0 + 2 || x === x0 + 3)) col = legR[1];
            c.set(x, y, col);
          }
        // Hem of the trousers.
        if (!K.legsBare) for (let x = x0; x <= x1; x++) c.set(x, shoeTop - lift - 1, legR[1]);
        drawShoe(x0, x1 - x0 + 1, shoeTop - lift, back ? -1 : 0);
      });
      // Crotch shadow.
      for (let y = TB - 1; y < TB + 3; y++) c.set(CX, y, legR[0]);
    }
  } else {
    // Profile: legs in stride, the far leg darker.
    const stride = walkA ? 4 : walkB ? -4 : 0;
    const legPair: [number, boolean][] = sit
      ? []
      : [
          [-stride, true],
          [stride, false],
        ];
    if (sit) {
      for (let y = TB - 2; y < TB + 2; y++) for (let x = CX - 4; x <= CX + 6; x++) c.set(x, y, lit(legR, 0.3, (y - TB + 2) / 4));
      for (let y = TB + 2; y < shoeTop; y++) for (let x = CX + 2; x <= CX + 6; x++) c.set(x, y, lit(legR, (x - CX - 2) / 5, 0.5));
      drawShoe(CX + 2, 5, shoeTop, 1);
    }
    for (const [dx, far] of legPair) {
      for (let y = TB - 1; y < shoeTop; y++) {
        const t = (y - TB + 1) / (shoeTop - TB + 1);
        const off = Math.round(dx * t);
        for (let x = CX - 3 + off; x <= CX + 2 + off; x++) {
          let col = lit(legR, (x - CX + 3 - off) / 6, t);
          if (far) col = mixRgb(col, legR[0], 0.45);
          c.set(x, y, col);
        }
      }
      if (!K.legsBare) for (let x = CX - 3 + dx; x <= CX + 2 + dx; x++) c.set(x, shoeTop - 1, far ? legR[0] : legR[1]);
      drawShoe(CX - 3 + dx, 6, shoeTop, 1);
      if (far) for (let y = shoeTop; y <= FOOT_Y; y++) for (let x = CX - 3 + dx; x <= CX + 5 + dx; x++) if (c.has(x, y)) c.set(x, y, mixRgb(shoeR[1], shoeR[0], 0.5));
    }
  }

  // ------------------------------------------------ skirts and long coat tails (behind the arms, over the legs)
  const tail = a.clothing === 'lab-coat' ? 8 : a.clothing === 'dress' ? 7 : a.clothing === 'gown' ? 6 : 0;
  if (tail) {
    const R = a.clothing === 'lab-coat' ? K.coat! : K.top;
    for (let y = TB - 2; y < TB + tail; y++) {
      const flare = Math.floor((y - TB + 2) / 3);
      const x0 = side ? CX - 6 - flare : CX - th - flare;
      const x1 = side ? CX + 5 + (a.clothing === 'lab-coat' ? 0 : flare) : CX + th + flare;
      for (let x = x0; x <= x1; x++) {
        // The lab coat hangs open at the front.
        if (a.clothing === 'lab-coat' && view === 'front' && Math.abs(x - CX) < 2 + flare) continue;
        let col = lit(R, (x - x0) / Math.max(1, x1 - x0), 0.3 + (y - TB) / 20);
        if (y === TB + tail - 1) col = R[1];
        if (a.clothing === 'lab-coat' && back && x === CX && y > TB + 1) col = R[0]; // back vent
        if ((x - x0) % 5 === 4 && y > TB) col = mixRgb(col, R[1], 0.6); // folds
        c.set(x, y, col);
      }
    }
  }

  // ------------------------------------------------ torso
  const tw = side ? 6 : th;
  for (let y = TT; y < TB; y++) {
    const round = y === TT ? 3 : y === TT + 1 ? 1 : 0;
    const half = tw - round + (B.fem && y > TB - 6 && !side ? 1 : 0);
    const x0 = side ? CX - half : CX - half;
    const x1 = side ? CX + half - 1 : CX + half;
    for (let x = x0; x <= x1; x++) {
      let col = lit(K.top, (x - x0) / Math.max(1, x1 - x0), (y - TT) / (TB - TT) * 0.8, hash(x >> 1, y >> 1, seed) > 0.93 ? 0.25 : 0);
      // Padded jackets and hoodies: quilted rows, like the reference.
      if ((a.clothing === 'hoodie' || a.clothing === 'uniform') && (y - TT) % 4 === 3) col = K.top[1];
      c.set(x, y, col);
    }
  }
  // Coat or vest over the top.
  if (K.coat) {
    for (let y = TT; y < TB; y++) {
      const round = y === TT ? 3 : y === TT + 1 ? 1 : 0;
      const half = tw - round;
      const open = back || side ? -1 : y < TT + 6 ? 4 - Math.floor((y - TT) / 2) : a.clothing === 'security' ? 3 : 1;
      for (let x = CX - half; x <= CX + half - (side ? 1 : 0); x++) {
        if (open >= 0 && Math.abs(x - CX) <= open) continue;
        let col = lit(K.coat, (x - CX + half) / (2 * half), (y - TT) / 24);
        if (open >= 0 && Math.abs(x - CX) === open + 1) col = K.coat[3]; // lapel edge
        if (open >= 0 && Math.abs(x - CX) === open + 2 && y < TT + 7) col = K.coat[1]; // lapel fold
        c.set(x, y, col);
      }
    }
    if (!back && !side) {
      // Pockets, and a pen in the chest pocket of a lab coat.
      if (a.clothing === 'lab-coat') {
        for (const s of [-1, 1]) {
          const px = CX + s * 6 - (s < 0 ? 3 : 0);
          for (let x = px; x < px + 4; x++) c.set(x, TB - 5, K.coat[1]);
          c.set(px, TB - 4, K.coat[1]);
          c.set(px + 3, TB - 4, K.coat[1]);
        }
        c.set(CX - 6, TT + 7, K.accent[2]);
        c.set(CX - 6, TT + 8, K.accent[1]);
      }
      if (a.clothing === 'suit' || has('tie')) for (let y = TT + 1; y < TT + 11; y++) for (let x = CX - (y > TT + 3 ? 1 : 0); x <= CX + (y > TT + 3 ? 1 : 0); x++) c.set(x, y, y === TT + 1 ? K.accent[1] : lit(K.accent, (x - CX + 1) / 2, 0.4));
      if (a.clothing === 'security') {
        for (let y = TT + 5; y < TT + 8; y++) for (let x = CX - 6; x < CX - 3; x++) c.set(x, y, rgb('#e0b84a'));
        c.set(CX - 5, TT + 6, rgb('#fff2b8'));
      }
    }
  } else if (!back && !side) {
    switch (a.clothing) {
      case 'jumpsuit':
      case 'tracksuit':
        for (let y = TT + 1; y < TB; y++) c.set(CX, y, K.top[0]);
        c.set(CX, TT + 4, rgb('#c8ccd2'));
        for (let x = CX - 3; x <= CX + 3; x++) c.set(x, TT, K.top[3]);
        break;
      case 'hoodie':
        for (const s of [-2, 2]) for (let y = TT + 1; y < TT + 6; y++) c.set(CX + s, y, rgb('#e8e4da'));
        for (let x = CX - 5; x <= CX + 5; x++) c.set(x, TB - 7, K.top[1]);
        c.set(CX - 5, TB - 6, K.top[1]);
        c.set(CX + 5, TB - 6, K.top[1]);
        break;
      case 'scrubs':
        for (let y = TT; y < TT + 4; y++) for (let x = CX - (3 - (y - TT)); x <= CX + (3 - (y - TT)); x++) c.set(x, y, K.skin[2]);
        c.set(CX + 5, TT + 5, K.top[1]);
        break;
      case 'sweater':
        for (let x = CX - th; x <= CX + th; x++) c.set(x, TB - 2, (x & 1) ? K.top[1] : K.top[2]);
        for (let x = CX - 3; x <= CX + 3; x++) c.set(x, TT, K.shirt[2]);
        break;
      case 'uniform':
        for (let y = TT + 2; y < TB - 2; y += 3) c.set(CX, y, K.accent[3]);
        for (const s of [-5, 3]) for (let x = CX + s; x < CX + s + 3; x++) c.set(x, TT + 5, K.top[0]);
        break;
      case 'overalls':
        for (let y = TT + 5; y < TB; y++) for (let x = CX - 5; x <= CX + 5; x++) c.set(x, y, lit(K.pants, (x - CX + 5) / 10, (y - TT) / 20));
        for (const s of [-4, 4]) for (let y = TT; y < TT + 5; y++) c.set(CX + s, y, K.pants[1]);
        c.set(CX - 4, TT + 5, rgb('#d8c070'));
        c.set(CX + 4, TT + 5, rgb('#d8c070'));
        break;
      case 'gown':
        for (let y = TT + 2; y < TB; y += 3) for (let x = CX - th + 2; x < CX + th; x += 4) c.set(x + ((y / 3) & 1) * 2, y, K.top[3]);
        break;
    }
  }
  if (back && a.clothing === 'hoodie') {
    // The hood, bunched between the shoulders.
    for (let y = TT; y < TT + 6; y++) for (let x = CX - 6 + (y - TT) / 2; x <= CX + 6 - (y - TT) / 2; x++) c.set(x, y, lit(K.top, (x - CX + 6) / 12, 0.2 + (y - TT) / 10));
  }
  if (K.belt && a.clothing !== 'lab-coat') for (let x = CX - tw; x <= CX + tw - (side ? 1 : 0); x++) c.set(x, TB - 2, x === CX && !back ? rgb('#d8c070') : K.belt[2]);
  if (has('badge') && !back && !side) {
    for (let y = TT + 5; y < TT + 8; y++) for (let x = CX + 3; x < CX + 6; x++) c.set(x, y, rgb('#f2f0ea'));
    c.set(CX + 4, TT + 6, K.accent[1]);
  }
  if (has('stethoscope') && !back) {
    for (let y = TT; y < TT + 7; y++) c.set(CX - 3 + (side ? 2 : 0), y, rgb('#3a3c44'));
    if (!side) for (let y = TT; y < TT + 5; y++) c.set(CX + 3, y, rgb('#3a3c44'));
    c.set(CX - 3 + (side ? 2 : 0), TT + 7, rgb('#c8ccd4'));
  }

  // ------------------------------------------------ arms
  const hand = K.glove ?? K.skin;
  const armRows = 12;
  const drawArm = (x0: number, w: number, swing: number, far: boolean) => {
    for (let i = 0; i < armRows; i++) {
      const y = TT + 1 + i;
      const off = side ? Math.round((swing * i) / armRows) : 0;
      const short = K.sleevesShort && i > 4;
      for (let x = x0 + off; x < x0 + off + w; x++) {
        let col = lit(short ? K.skin : sleeve, (x - x0 - off) / w, i / armRows);
        if (i === armRows - 1 && !short && !K.glove) col = sleeve[1]; // cuff
        if (far) col = mixRgb(col, (short ? K.skin : sleeve)[0], 0.4);
        c.set(x, y, col);
      }
    }
    const hy = TT + 1 + armRows - (side ? 0 : swing);
    const hx = x0 + (side ? swing : 0);
    for (let y = hy; y < hy + 3; y++) for (let x = hx; x < hx + w; x++) c.set(x, y, lit(hand, (x - hx) / w, (y - hy) / 3 + 0.2));
    if (has('wristband') && !far) for (let x = hx; x < hx + w; x++) c.set(x, hy - 1, K.accent[2]);
  };
  if (side) {
    const sw = walkA ? 3 : walkB ? -3 : 0;
    drawArm(CX - 2, 4, sw, false);
  } else {
    const swing = walkA ? 1 : walkB ? -1 : 0;
    drawArm(CX - tw - 4, 4, back ? -swing : swing, false);
    drawArm(CX + tw + 1, 4, back ? swing : -swing, false);
    // A dark line where each arm meets the body, so the arms read as separate shapes.
    for (let y = TT + 3; y < TT + 1 + armRows; y++) {
      for (const x of [CX - tw - 1, CX + tw + 1]) {
        const i = (y * CW + x) * 4;
        const d = c.b.data;
        c.set(x, y, mixRgb([d[i], d[i + 1], d[i + 2]], LINE, 0.55));
      }
    }
    if (has('clipboard') && !back) {
      const bx = CX - tw - 6;
      for (let y = TT + 7; y < TT + 15; y++) for (let x = bx; x < bx + 5; x++) c.set(x, y, x === bx || y === TT + 7 ? rgb('#7a5434') : rgb('#efebe0'));
      c.set(bx + 2, TT + 6, rgb('#b8bcc4'));
      for (let y = TT + 9; y < TT + 14; y += 2) c.set(bx + 2, y, rgb('#8a8e96'));
    }
  }

  // ------------------------------------------------ head
  // A round head: a superellipse, a little fuller at the cheeks and narrowing to the chin.
  const headRow = (y: number): [number, number] => {
    const cy = (HT + HB) / 2 - 1;
    const ry = (HB - HT) / 2 + 0.6;
    const dy = Math.min(1, Math.abs(y + 0.5 - cy) / ry);
    let half = HW * Math.pow(1 - Math.pow(dy, 2.3), 1 / 2.3);
    if (y > cy + ry * 0.35) half -= (y - (cy + ry * 0.35)) * 0.35; // jaw
    const h = Math.max(2, Math.round(half));
    return [CX - h, CX + h - 1];
  };
  // Chin shadow on the collar.
  for (let x = CX - 5; x <= CX + 4; x++) if (c.has(x, HB + 1)) c.set(x, HB + 1, mixRgb(c.has(x, HB + 1) ? K.top[0] : K.top[0], LINE, 0.25));
  for (let y = HT; y <= HB; y++) {
    const [x0, x1] = headRow(y);
    for (let x = x0; x <= x1; x++) c.set(x, y, lit(K.skin, (x - x0) / (x1 - x0 + 1), ((y - HT) / (HB - HT)) * 0.7));
  }
  // Ears.
  if (!side) {
    for (let y = ey - 1; y < ey + 3; y++) {
      c.set(CX - HW - 1, y, K.skin[1]);
      c.set(CX + HW, y, K.skin[1]);
    }
    if (!back) {
      c.set(CX - HW, ey, K.skin[0]);
      c.set(CX + HW - 1, ey, K.skin[0]);
    }
  } else {
    for (let y = ey; y < ey + 4; y++) for (let x = CX - 1; x <= CX + 1; x++) c.set(x, y, y === ey + 1 && x === CX ? K.skin[0] : K.skin[1]);
  }

  // ------------------------------------------------ face
  if (!back) {
    // Eyes like the reference: dark and glossy, a lash line on top, one bright catch-light and a
    // sliver of white on the outer side.
    const eye = (x: number, w: number, outerRight: boolean) => {
      for (let i = 0; i < w; i++) c.set(x + i, ey, EYE_DARK);
      for (let r = 1; r <= 3; r++)
        for (let i = 0; i < w; i++) {
          const outer = outerRight ? i === w - 1 : i === 0;
          c.set(x + i, ey + r, r === 3 ? (outer ? K.skin[1] : IRIS_LO) : outer && r === 2 ? SCLERA : IRIS);
        }
      c.set(x + (outerRight ? 0 : w - 2), ey + 1, SHINE);
    };
    const brow = (x: number, w: number, inner: number) => {
      for (let i = 0; i < w; i++) {
        let dy = 0;
        if (a.face === 'stern' && i === inner) dy = 1;
        if (a.face === 'tired' && i === w - 1 - inner) dy = 1;
        if (a.face === 'soft' && i > 0 && i < w - 1) dy = -1;
        c.set(x + i, ey - 2 + dy, K.hair[0]);
      }
    };
    if (side) {
      const ex = headRow(ey + 1)[1] - 4;
      eye(ex, 3, true);
      brow(ex, 3, 0);
      // Nose bump just past the cheek line, and a small mouth inside the jaw.
      const nx = headRow(ey + 4)[1] + 1;
      c.set(nx, ey + 3, K.skin[2]);
      c.set(nx, ey + 4, K.skin[1]);
      const mx = headRow(ey + 7)[1] - 2;
      c.set(mx, ey + 7, MOUTH);
      c.set(mx + 1, ey + 7, MOUTH);
    } else {
      eye(CX - 7, 4, false);
      eye(CX + 3, 4, true);
      brow(CX - 7, 4, 3);
      brow(CX + 3, 4, 0);
      c.set(CX, ey + 4, K.skin[1]);
      c.set(CX - 1, ey + 5, K.skin[1]);
      for (let x = CX - 1; x <= CX + 1; x++) c.set(x, ey + 7, MOUTH);
      if (a.face === 'soft' || B.fem) {
        c.set(CX - 2, ey + 6, MOUTH);
        c.set(CX + 2, ey + 6, MOUTH);
        const blush = mixRgb(K.skin[2], rgb('#e08a80'), 0.35);
        for (const bx of [CX - 9, CX - 8, CX + 7, CX + 8]) c.set(bx, ey + 5, blush);
      }
      if (a.face === 'tired') for (const bx of [CX - 6, CX - 5, CX + 4, CX + 5]) c.set(bx, ey + 4, K.skin[1]);
    }
    // Facial hair.
    const fh = a.facialHair;
    const fx0 = side ? CX + 2 : CX - 8;
    const fx1 = side ? CX + HW - 1 : CX + 7;
    if (fh === 'mustache' || fh === 'beard' || fh === 'goatee') for (let x = side ? CX + 7 : CX - 3; x <= (side ? CX + 10 : CX + 3); x++) c.set(x, ey + 6, K.hair[1]);
    if (fh === 'beard')
      for (let y = ey + 6; y <= HB; y++) {
        const [x0, x1] = headRow(y);
        for (let x = Math.max(x0, fx0); x <= Math.min(x1, fx1); x++) {
          if (!side && y === ey + 7 && Math.abs(x - CX) <= 1) continue;
          if (y < ey + 8 && Math.abs(x - CX) > 6 - (y - ey - 6)) continue;
          c.set(x, y, lit(K.hair, (x - x0) / 20, (y - ey) / 10));
        }
      }
    if (fh === 'goatee') for (let y = ey + 8; y <= HB; y++) for (let x = side ? CX + 7 : CX - 2; x <= (side ? CX + 10 : CX + 2); x++) c.set(x, y, K.hair[1]);
    if (fh === 'stubble')
      for (let y = ey + 6; y <= HB; y++) {
        const [x0, x1] = headRow(y);
        for (let x = Math.max(x0, fx0); x <= Math.min(x1, fx1); x++) if ((x + y) % 2 === 0) c.set(x, y, mixRgb(K.skin[1], K.hair[1], 0.5));
      }
    if (has('glasses')) {
      const frame = rgb('#22222c');
      const lens = (x: number, w: number) => {
        for (let i = -1; i <= w; i++) {
          c.set(x + i, ey - 1, frame);
          c.set(x + i, ey + 4, frame);
        }
        for (let r = 0; r < 4; r++) {
          c.set(x - 1, ey + r, frame);
          c.set(x + w, ey + r, frame);
        }
      };
      if (side) {
        const ex = headRow(ey + 1)[1] - 4;
        lens(ex, 3);
        for (let x = CX + 2; x < ex - 1; x++) c.set(x, ey, frame);
      } else {
        lens(CX - 7, 4);
        lens(CX + 3, 4);
        c.set(CX - 2, ey + 1, frame);
        c.set(CX - 1, ey + 1, frame);
        c.set(CX, ey + 1, frame);
        c.set(CX + 1, ey + 1, frame);
      }
    }
  }

  // ------------------------------------------------ hair
  paintChibiHair(c, a, K, HT, HB, HW, view, headRow);

  // ------------------------------------------------ headwear
  if (has('cap')) {
    for (let y = HT - 1; y < HT + 7; y++) {
      const [x0, x1] = headRow(Math.max(HT, y));
      for (let x = x0 - 1; x <= x1 + 1; x++) c.set(x, y, lit(K.accent, (x - x0) / (x1 - x0 + 2), (y - HT + 1) / 9));
    }
    if (view === 'front') for (let x = CX - HW + 1; x <= CX + HW - 2; x++) for (let y = HT + 7; y < HT + 9; y++) c.set(x, y, y === HT + 7 ? K.accent[1] : K.accent[0]);
    if (side) for (let x = CX + 2; x <= CX + HW + 4; x++) for (let y = HT + 6; y < HT + 8; y++) c.set(x, y, y === HT + 6 ? K.accent[2] : K.accent[0]);
    if (back) for (let x = CX - 3; x <= CX + 3; x++) c.set(x, HT + 6, K.accent[0]);
  }
  if (has('headset')) {
    const band = rgb('#2c2e36');
    if (!side) {
      for (let x = CX - HW + 1; x <= CX + HW - 2; x++) c.set(x, HT, band);
      for (const ex of [CX - HW - 2, CX + HW - 1]) for (let y = ey - 2; y < ey + 4; y++) for (let x = ex; x < ex + 3; x++) c.set(x, y, x === ex + 1 && y === ey ? rgb('#5fd6ff') : band);
      if (!back) for (let i = 0; i < 6; i++) c.set(CX - HW + 1 + i, ey + 4 + Math.floor(i / 2), band);
    } else {
      for (let y = ey - 1; y < ey + 5; y++) for (let x = CX - 2; x <= CX + 1; x++) c.set(x, y, band);
      for (let i = 0; i < 7; i++) c.set(CX + 2 + i, ey + 5 + Math.floor(i / 3), band);
    }
  }

  chibiOutline(c);
  return c;
}

function paintChibiHair(c: Cell, a: CharacterAppearance, K: Kit, HT: number, HB: number, HW: number, view: View, headRow: (y: number) => [number, number]): void {
  const st = a.hairStyle;
  if (st === 'bald') {
    // A shine on the scalp.
    if (view !== 'back') c.set(CX - 5, HT + 2, K.skin[3]);
    c.set(CX - 4, HT + 2, K.skin[3]);
    return;
  }
  const back = view === 'back';
  const side = view === 'side';
  const big = st === 'afro' ? 4 : st === 'curly' ? 2 : 1;
  const capBottom = st === 'crew' ? HT + 5 : HT + 7;
  const R = K.hair;
  const put = (x: number, y: number, extra = 0) => {
    const u = (x - (CX - HW - big)) / (2 * (HW + big));
    const v = (y - HT + big) / (HB - HT + big);
    // Clumps of hair: each lock a slightly different tone, with a dark parting between locks in
    // the lower half, and a soft highlight band across the crown.
    const lock = Math.floor((x + (y - HT) * 0.6) / 5);
    const tone = (hash(lock, 1, 77) - 0.5) * 0.16;
    const edge = y > HT + 7 && (x + Math.round((y - HT) * 0.6)) % 5 === 0 ? 0.22 : 0;
    const band = y >= HT && y <= HT + 2 && x > CX - HW + 2 && x < CX + 2 ? -0.35 : 0;
    c.set(x, y, lit(R, u, v, tone + edge + band + extra));
  };
  // Volume above and around the skull.
  for (let y = HT - big; y <= (back ? HB - 3 : capBottom); y++) {
    const [x0, x1] = headRow(Math.max(HT, Math.min(HB, y)));
    let a0 = x0 - (y > HT + 2 ? 1 : 0) - (big > 1 ? big - 1 : 0);
    let a1 = x1 + (y > HT + 2 ? 1 : 0) + (big > 1 ? big - 1 : 0);
    if (y < HT) {
      const k = HT - y;
      a0 = CX - HW + 3 + k * 2;
      a1 = CX + HW - 4 - k * 2;
    }
    for (let x = a0; x <= a1; x++) {
      if ((st === 'curly' || st === 'afro') && (y === HT - big || x === a0 || x === a1) && hash(x, y, 7) < 0.4) continue;
      put(x, y);
    }
  }
  if (back) {
    // Nape: skin shows under short hair.
    if (!['long', 'braids', 'bob', 'afro', 'curly', 'ponytail'].includes(st)) for (let x = CX - 4; x <= CX + 3; x++) c.set(x, HB - 2, K.skin[1]);
    if (st === 'ponytail' || st === 'bun') {
      const by = st === 'bun' ? HT + 2 : HT + 9;
      for (let y = by - 3; y <= by + (st === 'ponytail' ? 10 : 3); y++) for (let x = CX - 3; x <= CX + 2; x++) put(x, y, 0.1);
      for (let x = CX - 2; x <= CX + 1; x++) c.set(x, by - 3 + (st === 'bun' ? 0 : 2), K.accent[2]);
    }
    return;
  }
  if (side) {
    // Back of the head covered down to the nape, fringe at the front.
    for (let y = HT; y < HB - 2; y++) {
      const [x0] = headRow(y);
      const end = y < HT + 8 ? CX + HW - 2 : st === 'bob' || st === 'long' || st === 'braids' ? CX - 1 : CX - 3;
      for (let x = x0 - 1; x <= end; x++) if (y < HT + 8 || x < CX - 2 || st === 'bob' || st === 'long' || st === 'braids') put(x, y);
    }
    for (let x = CX + 3; x <= CX + HW - 1; x++) for (let y = capBottom; y < capBottom + 2 + ((x * 7) % 3 === 0 ? 1 : 0); y++) put(x, y);
    if (st === 'ponytail') for (let y = HT + 6; y < HT + 20; y++) for (let x = CX - HW - 3 + Math.floor((y - HT) / 6); x < CX - HW + 1 + Math.floor((y - HT) / 6); x++) put(x, y, 0.1);
    if (st === 'bun') for (let y = HT - 3; y < HT + 3; y++) for (let x = CX - HW - 1; x < CX - HW + 5; x++) put(x, y);
    if (st === 'pompadour') for (let y = HT - 3; y < HT + 1; y++) for (let x = CX + 2; x < CX + HW; x++) put(x, y, -0.1);
    return;
  }
  // Front: a fringe of tufts, side locks by style.
  for (let x = CX - HW + 1; x <= CX + HW - 2; x++) {
    let len = 1 + Math.floor(hash(x, 3, st.length) * 3);
    if (st === 'side-part') len = x < CX - 3 ? 1 : 3 + Math.floor((x - CX) / 4);
    if (st === 'crew') len = 0;
    if (st === 'messy') len = 1 + Math.floor(hash(x, 5, 9) * 4);
    if (['long', 'bob', 'braids', 'bun', 'ponytail'].includes(st)) len = Math.abs(x - CX) < 2 ? 0 : 2 + Math.floor(Math.abs(x - CX) / 4);
    for (let y = capBottom + 1; y <= capBottom + len; y++) put(x, y);
  }
  if (st === 'side-part') for (let y = HT; y < HT + 5; y++) c.set(CX - 4, y, R[0]);
  // Side locks framing the face.
  const lock = st === 'bob' ? HB - 3 : st === 'long' || st === 'braids' ? HB + 2 : st === 'curly' || st === 'afro' ? HT + 16 : HT + 12;
  for (let y = capBottom; y <= lock; y++) {
    const w = st === 'bob' || st === 'long' || st === 'braids' ? 3 : st === 'afro' ? 4 : 2;
    for (let i = 0; i < w; i++) {
      put(CX - HW - 1 + i - (big > 1 ? 1 : 0), y);
      put(CX + HW - w + i + (big > 1 ? 1 : 0), y);
    }
  }
  if (st === 'bun') for (let y = HT - 5; y < HT; y++) for (let x = CX - 3; x <= CX + 2; x++) if (!(y === HT - 5 && (x === CX - 3 || x === CX + 2))) put(x, y, -0.1);
  if (st === 'pompadour') for (let y = HT - 3; y < HT + 1; y++) for (let x = CX - 7 + (HT - y); x <= CX + 5 - (HT - y); x++) put(x, y, -0.15);
}

/**
 * Soft outline: every empty pixel touching the figure takes a dark shade of what it touches, as in
 * the reference (dark navy round the hat, dark brown round the boots), not one flat black.
 */
function chibiOutline(c: Cell): void {
  const d = c.b.data;
  const marks: [number, number, RGB][] = [];
  for (let y = 0; y < CH; y++)
    for (let x = 0; x < CW; x++) {
      if (c.has(x, y)) continue;
      let src: RGB | null = null;
      for (const [dx, dy] of [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ]) {
        if (c.has(x + dx, y + dy)) {
          const i = ((y + dy) * CW + x + dx) * 4;
          src = [d[i], d[i + 1], d[i + 2]];
          break;
        }
      }
      if (src) marks.push([x, y, mixRgb(src, LINE, 0.78)]);
    }
  for (const [x, y, col] of marks) c.set(x, y, col);
}

// =====================================================================================
// "Mini" figures in the style of Mike's reference video: tiny chibi characters about 16 by 22 map
// pixels (one tile wide), a head half their height, a compact body and stubby legs, three tones
// per material, a dark outline one pixel thick, and simple bouncy walk frames. Painted on a
// logical 16 x 22 grid and blown up 2x into the sheet's cell (shown at half size), with a few
// half-size details (catch-lights in the eyes, mask glints).
// =====================================================================================

type LPx = RGB | null;
const LW = 18; // logical grid with a one-pixel border for the outline
const LH = 27; // three rows above the head for buns and hoods
const LOX = 1;
const LOY = 3;

class Mini {
  g: LPx[] = new Array(LW * LH).fill(null);
  set(x: number, y: number, c: RGB): void {
    const gx = x + LOX;
    const gy = y + LOY;
    if (gx < 0 || gy < 0 || gx >= LW || gy >= LH) return;
    this.g[gy * LW + gx] = c;
  }
  get(x: number, y: number): LPx {
    const gx = x + LOX;
    const gy = y + LOY;
    return gx < 0 || gy < 0 || gx >= LW || gy >= LH ? null : this.g[gy * LW + gx];
  }
  row(x0: number, x1: number, y: number, c: RGB): void {
    for (let x = x0; x <= x1; x++) this.set(x, y, c);
  }
  /** A shaded span: lit on the left, base in the middle, shadow on the right. */
  span(x0: number, x1: number, y: number, r: Ramp, lightRows = false): void {
    for (let x = x0; x <= x1; x++) this.set(x, y, x === x1 ? r[1] : x === x0 && x1 - x0 > 2 ? r[3] : lightRows ? r[3] : r[2]);
  }
  outline(): void {
    const mark: [number, number, RGB][] = [];
    for (let gy = 0; gy < LH; gy++)
      for (let gx = 0; gx < LW; gx++) {
        if (this.g[gy * LW + gx]) continue;
        for (const [dx, dy] of [
          [0, 1],
          [0, -1],
          [1, 0],
          [-1, 0],
        ]) {
          const nx = gx + dx;
          const ny = gy + dy;
          if (nx < 0 || ny < 0 || nx >= LW || ny >= LH) continue;
          const n = this.g[ny * LW + nx];
          if (n) {
            mark.push([gx, gy, mixRgb(n, LINE, 0.82)]);
            break;
          }
        }
      }
    for (const [gx, gy, c] of mark) this.g[gy * LW + gx] = c;
  }
  /** Blow up into a sheet cell: logical (0, 21) lands on the cell's feet row. */
  toCell(): Cell {
    const c = new Cell();
    const x0 = CX - 16 - LOX * 2;
    const y0 = FOOT_Y + 1 - 44 - LOY * 2;
    for (let gy = 0; gy < LH; gy++)
      for (let gx = 0; gx < LW; gx++) {
        const p = this.g[gy * LW + gx];
        if (!p) continue;
        c.rect(x0 + gx * 2, y0 + gy * 2, 2, 2, p);
      }
    return c;
  }
}

/** Cell position of the top-left of a logical pixel (for half-size details). */
const cellOf = (x: number, y: number): [number, number] => [CX - 16 + x * 2, FOOT_Y + 1 - 44 + y * 2];

const GOLD = rgb('#d8b44a');
const GOLD_HI = rgb('#f6e08a');
const MASK_WHITE: Ramp = [rgb('#8c8a86'), rgb('#c9c5bc'), rgb('#ece8de'), rgb('#ffffff')];
const LEATHER: Ramp = [rgb('#1a1412'), rgb('#2e2420'), rgb('#463830'), rgb('#62503e')];
const GASMASK: Ramp = [rgb('#16181c'), rgb('#2a2e34'), rgb('#40464e'), rgb('#5c646e')];

function mini(a: CharacterAppearance, kind: CharacterKind, view: View, pose: number): Cell {
  void kind;
  const m = new Mini();
  const K = kitOf(a);
  const walkA = pose === POSE.stepA;
  const walkB = pose === POSE.stepB;
  const sit = pose === POSE.sit;
  const bob = walkA || walkB ? -1 : 0;
  const breathe = pose === POSE.breathe ? 1 : 0;
  const drop = sit ? 2 : 0;
  const up = bob + drop; // upper body offset
  const side = view === 'side';
  const back = view === 'back';
  const has = (x: Accessory) => a.accessories.includes(x);
  const robe = a.clothing === 'robe';
  const longCoat = a.clothing === 'lab-coat' || robe;
  const dress = a.clothing === 'dress' || a.clothing === 'gown';
  const mask = a.mask && a.mask !== 'none' ? a.mask : null;
  const legR = K.legsBare ? K.skin : K.pants;
  const outer = K.coat ?? K.top;

  // ---------------------------------------------------------------- legs and shoes
  if (!side) {
    for (const [i, x0] of [
      [0, 5],
      [1, 8],
    ] as const) {
      const lift = (walkA && i === 0) || (walkB && i === 1) ? 1 : 0;
      const top = sit ? 18 : 17;
      for (let y = top; y <= 19 - lift; y++) m.span(x0, x0 + 2, y, legR);
      // Shoes, two pixels tall, a little wider than the leg.
      for (let y = 20 - lift; y <= 21 - lift; y++) {
        const x1 = i === 0 ? x0 + 2 : x0 + 3;
        const xs = i === 0 ? x0 - 1 : x0;
        for (let x = xs; x <= x1; x++) m.set(x, y, y === 21 - lift ? K.shoe[0] : x === xs ? K.shoe[3] : K.shoe[2]);
      }
    }
  } else {
    const stride = walkA ? 2 : walkB ? -2 : 0;
    for (const [off, far] of [
      [-stride, true],
      [stride, false],
    ] as const) {
      for (let y = sit ? 18 : 17; y <= 19; y++) {
        const t = (y - 17) / 3;
        const x0 = 6 + Math.round(off * t);
        for (let x = x0; x <= x0 + 2; x++) m.set(x, y, far ? legR[1] : x === x0 + 2 ? legR[1] : legR[2]);
      }
      const fx = 6 + off;
      for (let y = 20; y <= 21; y++) for (let x = fx; x <= fx + 3; x++) m.set(x, y, y === 21 ? K.shoe[0] : far ? K.shoe[1] : K.shoe[2]);
    }
  }

  // ---------------------------------------------------------------- body
  const tx0 = side ? 4 : 3;
  const tx1 = side ? 11 : 12;
  const hem = robe ? 19 : longCoat ? 18 : dress ? 18 : 16;
  for (let y = 11 + up; y <= hem + (robe || dress || longCoat ? 0 : up) + breathe * 0; y++) {
    const flare = y > 16 + up ? Math.min(2, y - 15 - up) : 0;
    const bodyR = y > 16 + up && longCoat ? outer : K.top;
    m.span(tx0 - (dress || robe ? flare : 0), tx1 + (dress || robe ? flare : 0), y, y === 11 + up ? bodyR : bodyR);
  }
  // Coats and jackets: the outer layer on both sides, open down the front.
  if (K.coat && !side) {
    for (let y = 11 + up; y <= hem; y++) {
      const open = back ? -1 : robe ? (y < 14 + up ? 0 : -1) : 1;
      const flare = robe && y > 16 + up ? Math.min(2, y - 15 - up) : 0;
      for (let x = tx0 - flare; x <= tx1 + flare; x++) {
        if (open >= 0 && (x === 7 || x === 8) && y < (a.clothing === 'lab-coat' ? 17 : 16) + up) continue;
        m.set(x, y, x === tx1 + flare ? K.coat[1] : x === tx0 - flare ? K.coat[3] : K.coat[2]);
      }
    }
  } else if (K.coat && side) {
    for (let y = 11 + up; y <= hem; y++) for (let x = tx0; x <= tx1; x++) m.set(x, y, x === tx1 ? K.coat[1] : K.coat[2]);
  }
  if (!back && !side) {
    switch (a.clothing) {
      case 'casual':
        m.set(7, 11 + up, K.skin[2]);
        m.set(8, 11 + up, K.skin[2]);
        break;
      case 'hoodie':
        m.row(5, 10, 11 + up, K.top[1]);
        m.set(6, 12 + up, rgb('#e8e4da'));
        m.set(9, 12 + up, rgb('#e8e4da'));
        m.row(6, 9, 15 + up, K.top[1]);
        break;
      case 'jacket':
        m.set(7, 14 + up, K.coat![0]);
        break;
      case 'suit':
        for (let y = 11 + up; y <= 14 + up; y++) m.set(7, y, y === 11 + up ? K.shirt[3] : K.accent[2]), m.set(8, y, y === 11 + up ? K.shirt[3] : K.accent[1]);
        break;
      case 'sweater':
        m.row(tx0, tx1, 16 + up, K.top[1]);
        m.set(7, 11 + up, K.shirt[2]);
        m.set(8, 11 + up, K.shirt[2]);
        break;
      case 'tracksuit':
      case 'jumpsuit':
        for (let y = 12 + up; y <= 16 + up; y++) m.set(8, y, K.top[0]);
        break;
      case 'overalls':
        for (let y = 13 + up; y <= 16 + up; y++) m.row(6, 9, y, K.pants[2]);
        m.set(5, 12 + up, K.pants[1]);
        m.set(10, 12 + up, K.pants[1]);
        break;
      case 'robe': {
        // Gold trim down the front and the all-seeing eye on the chest.
        for (let y = 14 + up; y <= hem; y++) m.set(7, y, GOLD), m.set(8, y, GOLD);
        m.row(7, 8, 12 + up, GOLD_HI);
        m.row(6, 9, 13 + up, GOLD);
        m.set(7, 13 + up, rgb('#f4f0e6'));
        m.set(8, 13 + up, LINE);
        break;
      }
    }
    if (K.belt && !longCoat) m.row(tx0, tx1, 16 + up, K.belt[2]);
    if (has('badge')) m.set(10, 13 + up, rgb('#f2f0ea'));
    if (has('tie') && a.clothing !== 'suit') for (let y = 12 + up; y <= 14 + up; y++) m.set(8, y, K.accent[2]);
  }
  if (back && robe) for (let y = 12 + up; y <= hem; y++) m.set(7 + (y % 2), y, K.coat![1]); // back seam

  // Arms and hands.
  const hand = K.glove ?? K.skin;
  const sleeve = K.coat && a.clothing !== 'security' ? K.coat : K.top;
  if (!side) {
    for (const [s, x] of [
      [-1, 2],
      [1, 13],
    ] as const) {
      const swing = walkA ? s : walkB ? -s : 0;
      const end = 15 + up - (back ? -swing : swing);
      for (let y = 11 + up; y <= end; y++) m.set(x, y, K.sleevesShort && y > 12 + up ? K.skin[s < 0 ? 3 : 1] : sleeve[s < 0 ? 3 : 1]);
      m.set(x, end + 1, hand[s < 0 ? 2 : 1]);
    }
    if (has('clipboard') && !back) {
      for (let y = 13 + up; y <= 16 + up; y++) m.row(1, 2, y, y === 13 + up ? rgb('#7a5434') : rgb('#efebe0'));
    }
  } else {
    const swing = walkA ? 1 : walkB ? -1 : 0;
    for (let y = 11 + up; y <= 15 + up; y++) m.set(7 + (y > 13 + up ? swing : 0), y, sleeve[1]);
    m.set(7 + swing, 16 + up, hand[2]);
  }

  // ---------------------------------------------------------------- head
  const hy = up + 1;
  const headRows: [number, number][] = [
    [4, 11],
    [3, 12],
    [2, 13],
    [2, 13],
    [2, 13],
    [2, 13],
    [2, 13],
    [2, 13],
    [3, 12],
    [4, 11],
  ];
  headRows.forEach(([x0, x1], i) => {
    for (let x = x0; x <= x1; x++) m.set(x, i + hy, x === x1 || i === 9 ? K.skin[1] : x === x0 && i < 6 ? K.skin[3] : K.skin[2]);
  });
  // Ears.
  if (!side) {
    m.set(1, 6 + hy, K.skin[1]);
    m.set(14, 6 + hy, K.skin[1]);
  } else m.set(6, 6 + hy, K.skin[1]);

  const eyesAt: [number, number][] = [];
  if (!back) {
    // Face: two-pixel-tall dark eyes, brows, a small mouth.
    const eyes = side ? [10] : [5, 10];
    for (const ex of eyes) {
      m.set(ex, 6 + hy, EYE_DARK);
      m.set(ex, 7 + hy, IRIS);
      eyesAt.push([ex, 6 + hy]);
      const browY = 5 + hy + (a.face === 'tired' ? 0 : 0);
      m.set(ex, browY, K.hair[0]);
      if (a.face === 'stern') m.set(ex + (ex < 8 ? 1 : -1), browY, K.hair[0]);
    }
    if (side) {
      m.set(14, 7 + hy, K.skin[2]); // nose
      m.set(11, 8 + hy, K.skin[0]);
    } else {
      m.set(7, 8 + hy, K.skin[0]);
      m.set(8, 8 + hy, K.skin[0]);
      if (a.face === 'soft' || bodyFrame(a) === 'feminine') {
        m.set(4, 7 + hy, mixRgb(K.skin[2], rgb('#e08a80'), 0.35));
        m.set(11, 7 + hy, mixRgb(K.skin[2], rgb('#e08a80'), 0.35));
      }
    }
    const fh = a.facialHair;
    const fx0 = side ? 9 : 4;
    const fx1 = side ? 12 : 11;
    if (fh === 'beard') for (let y = 8; y <= 9; y++) for (let x = fx0 + (y === 9 ? 1 : 0); x <= fx1 - (y === 9 ? 1 : 0); x++) if (side || !(y === 8 && (x === 7 || x === 8))) m.set(x, y + hy, K.hair[1]);
    if (fh === 'mustache' || fh === 'goatee') m.row(side ? 10 : 6, side ? 12 : 9, 8 + hy, K.hair[1]);
    if (fh === 'goatee') m.row(side ? 11 : 7, side ? 12 : 8, 9 + hy, K.hair[1]);
    if (fh === 'stubble') for (let x = fx0; x <= fx1; x++) if (x % 2) m.set(x, 9 + hy, mixRgb(K.skin[1], K.hair[1], 0.5));
    if (has('glasses') && !mask) {
      const fr = rgb('#22222c');
      for (const ex of eyes) {
        m.set(ex - 1, 6 + hy, fr);
        m.set(ex + 1, 6 + hy, fr);
      }
      if (!side) m.row(6, 9, 6 + hy, fr);
      else m.row(7, 8, 6 + hy, fr);
    }
  }

  // ---------------------------------------------------------------- hair (or hood)
  const st = a.hairStyle;
  const hood = robe;
  if (hood) {
    // A deep hood framing the face, peaked at the top.
    const H = K.coat!;
    for (let y = -1; y <= 9; y++) {
      const x0 = y < 1 ? 4 - y : 1;
      const x1 = y < 1 ? 11 + y : 14;
      for (let x = x0; x <= x1; x++) {
        const inside = !back && y >= 3 && y <= 9 && x >= (side ? 8 : 3) && x <= (side ? 13 : 12);
        if (inside) continue;
        if (side && y >= 3 && x > 13) continue;
        m.set(x, y + hy, x === x1 ? H[1] : x === x0 ? H[3] : y < 1 ? H[3] : H[2]);
      }
    }
    if (!back) for (let x = side ? 8 : 3; x <= (side ? 13 : 12); x++) m.set(x, 3 + hy, H[0]); // hood shadow on the brow
    m.set(7, -2 + hy, H[2]);
    m.set(8, -2 + hy, H[1]);
  } else if (st !== 'bald') {
    const R = K.hair;
    const big = st === 'afro' ? 1 : 0;
    const capTo = st === 'crew' ? 2 : 3;
    for (let y = -big; y <= capTo; y++) {
      const [x0, x1] = headRows[Math.max(0, y)];
      for (let x = x0 - big - (y > 1 ? 0 : 0); x <= x1 + big; x++) m.set(x, y + hy, x === x1 + big ? R[1] : y <= 0 && x < 8 ? R[3] : R[2]);
    }
    if (back) {
      const to = st === 'long' || st === 'braids' ? 12 : st === 'bob' || st === 'afro' || st === 'curly' ? 9 : 7;
      for (let y = capTo + 1; y <= to; y++) {
        const [x0, x1] = headRows[Math.min(9, y)];
        for (let x = x0 - big; x <= x1 + big; x++) m.set(x, y + hy, x === x1 + big ? R[1] : R[2]);
      }
      if (st === 'ponytail') for (let y = 7; y <= 11; y++) m.set(7, y + hy, R[2]), m.set(8, y + hy, R[1]);
    } else if (side) {
      for (let y = capTo + 1; y <= (st === 'long' || st === 'braids' ? 12 : st === 'bob' ? 9 : 7); y++) for (let x = 3; x <= (y < 5 ? 7 : 5); x++) m.set(x, y + hy, R[2]);
      m.row(8, 12, 4 + hy, R[1]);
      if (st === 'ponytail') for (let y = 4; y <= 9; y++) m.set(2, y + hy, R[2]);
    } else {
      // Fringe with a parting, and side locks by style.
      for (let x = 3; x <= 12; x++) if (!(st === 'side-part' && x === 6) && !(st === 'crew')) m.set(x, 4 + hy, (x + (st.length % 2)) % 3 === 0 ? R[1] : R[2]);
      const lock = st === 'long' || st === 'braids' ? 12 : st === 'bob' ? 9 : st === 'afro' || st === 'curly' ? 7 : 5;
      for (let y = 4; y <= lock; y++) {
        m.set(2 - big, y + hy, R[2]);
        m.set(13 + big, y + hy, R[1]);
        if (lock > 8) {
          m.set(1, y + hy, R[2]);
          m.set(14, y + hy, R[1]);
        }
      }
    }
    if (st === 'bun') for (let y = -2; y <= -1; y++) m.row(6, 9, y + hy, R[y === -2 ? 2 : 1]);
    if (st === 'pompadour') m.row(5, 10, -1 + hy, R[3]);
  }
  if (has('cap') && !hood) {
    for (let y = -1; y <= 2; y++) {
      const [x0, x1] = headRows[Math.max(0, y)];
      for (let x = x0; x <= x1; x++) m.set(x, y + hy, x === x1 ? K.accent[1] : K.accent[2]);
    }
    if (!back) m.row(side ? 8 : 3, side ? 14 : 12, 3 + hy, K.accent[0]);
  }
  if (has('headset') && !hood) {
    m.row(4, 11, -1 + hy, rgb('#2c2e36'));
    if (!side) {
      m.set(2, 6 + hy, rgb('#2c2e36'));
      m.set(13, 6 + hy, rgb('#2c2e36'));
    }
  }

  // ---------------------------------------------------------------- masks
  const glints: [number, number, RGB][] = [];
  if (mask && !back) {
    const fx0 = side ? 8 : 3;
    const fx1 = side ? 13 : 12;
    if (mask === 'eye' || mask === 'porcelain') {
      // A white mask; the eye mask carries the gold triangle and a single eye.
      const to = mask === 'porcelain' ? 7 : 9;
      for (let y = 4; y <= to; y++) for (let x = fx0 + (y === 9 ? 1 : 0); x <= fx1 - (y === 9 ? 1 : 0); x++) m.set(x, y + hy, x === fx1 ? MASK_WHITE[1] : MASK_WHITE[2]);
      if (mask === 'eye') {
        const cx = side ? 10 : 7;
        m.set(cx, 5 + hy, GOLD);
        m.set(cx + 1, 5 + hy, GOLD);
        m.row(cx - 1, cx + 2, 7 + hy, GOLD);
        m.set(cx, 6 + hy, LINE);
        m.set(cx + 1, 6 + hy, LINE);
        glints.push([cx, 6 + hy, GOLD_HI]);
      } else {
        for (const ex of side ? [10] : [5, 10]) m.set(ex, 6 + hy, LINE);
      }
    } else if (mask === 'plague') {
      for (let y = 4; y <= 9; y++) for (let x = fx0; x <= fx1; x++) m.set(x, y + hy, x === fx1 ? LEATHER[1] : LEATHER[2]);
      for (const ex of side ? [10] : [5, 10]) {
        m.set(ex, 6 + hy, rgb('#9ab8c8'));
        glints.push([ex, 6 + hy, rgb('#ffffff')]);
      }
      // The beak.
      if (side) {
        m.row(14, 16, 7 + hy, LEATHER[3]);
        m.row(14, 15, 8 + hy, LEATHER[1]);
      } else {
        for (let y = 7; y <= 11; y++) m.row(7, 8, y + hy, y > 9 ? LEATHER[1] : LEATHER[3]);
      }
    } else if (mask === 'gas') {
      for (let y = 4; y <= 9; y++) for (let x = fx0; x <= fx1; x++) m.set(x, y + hy, GASMASK[2]);
      for (const ex of side ? [10] : [5, 10]) {
        m.set(ex, 6 + hy, rgb('#5fd6ff'));
        glints.push([ex, 6 + hy, rgb('#d8f6ff')]);
      }
      if (side) m.row(12, 13, 8 + hy, GASMASK[0]);
      else {
        m.row(7, 8, 8 + hy, GASMASK[0]);
        m.row(6, 9, 9 + hy, GASMASK[1]);
      }
    } else if (mask === 'surgical') {
      for (let y = 7; y <= 9; y++) for (let x = fx0; x <= fx1; x++) m.set(x, y + hy, x === fx1 ? rgb('#8ab4c8') : rgb('#b4d8e8'));
    }
  }

  m.outline();
  const cell = m.toCell();
  // Half-size details: a catch-light in each eye, glints on masks.
  if (!mask) for (const [ex, ey] of eyesAt) {
    const [cx, cy] = cellOf(ex, ey);
    cell.set(cx, cy, SHINE);
  }
  for (const [gx, gy, c] of glints) {
    const [cx, cy] = cellOf(gx, gy);
    cell.set(cx, cy, c);
  }
  return cell;
}


/**
 * The Head Doctor's staff in orange hazmat suits, from the licensed LabNPCs sheet (4 facings x 3
 * walk frames, 24x36). Drawn at 1.5x into the sheet's cells, so they stand a little taller than
 * the subjects. Null when this build has no licensed atlas (then the painted figure is used).
 */
function hazmatSheet(): HTMLCanvasElement | null {
  if (!sprite('hazmat_0_0')) return null;
  const c = document.createElement('canvas');
  c.width = CW * ISO_FRAMES;
  c.height = CH * ISO_FACINGS.length;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const S = 1.5;
  const frameFor = [1, 0, 2, 1, 1, 1]; // stand, step A, step B, breathe, sit, lie
  // The source sheet's rows, checked against the art: 0 the front (clear face shield, walking
  // toward the camera), 1 facing right, 2 facing left, 3 the back (hood vents, walking away).
  const SOURCE_ROW: Record<string, number> = { down: 0, right: 1, left: 2, up: 3 };
  ISO_FACINGS.forEach((facing, row) => {
    const src = SOURCE_ROW[facing];
    for (let p = 0; p < ISO_FRAMES; p++) {
      const f = sprite(`hazmat_${src}_${frameFor[p]}`)!;
      const w = Math.round(f.width * S);
      const h = Math.round(f.height * S);
      const x = p * CW + Math.round((CW - w) / 2);
      const y = row * CH + FOOT_Y + 2 - h + (p === POSE.breathe ? 1 : p === POSE.sit ? 4 : 0);
      if (p === POSE.lie) {
        ctx.save();
        ctx.translate(p * CW + CW / 2, row * CH + FOOT_Y - 6);
        ctx.rotate(-Math.PI / 2);
        ctx.drawImage(sprite(`hazmat_${SOURCE_ROW.down}_1`)!, -h * 0.4, -w / 2, w * 0.62, h * 0.62);
        ctx.restore();
      } else ctx.drawImage(f, x, y, w, h);
    }
  });
  return c;
}
