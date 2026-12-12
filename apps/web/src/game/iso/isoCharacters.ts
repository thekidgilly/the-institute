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
import type { CharacterAppearance, CharacterKind, Facing } from '@institute/shared';
import { hash, hexToRgb, shade } from '../art/palette';
import { PixelBuffer, rgb, type RGB } from '../art/pixelBuffer';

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

/** A whole sheet: 6 poses × 4 facings. */
export function drawIsoCharacterSheet(a: CharacterAppearance, kind: CharacterKind): HTMLCanvasElement {
  const key = JSON.stringify([a.skinTone, a.hairStyle, a.hairColor, a.face, a.facialHair, a.clothing, a.clothingColor, a.accentColor, a.accessories, a.build, a.frame, a.shirtColor, a.pantsColor, a.shoes, kind]);
  const hit = sheetCache.get(key);
  if (hit) return hit;
  const buf = new PixelBuffer(CW * ISO_FRAMES, CH * ISO_FACINGS.length);
  const row = (f: Facing) => ISO_FACINGS.indexOf(f) * CH;
  for (let p = 0; p < ISO_FRAMES; p++) {
    const front = p === POSE.lie ? lying(figure(a, kind, false, POSE.stand)) : figure(a, kind, false, p);
    const back = p === POSE.lie ? lying(figure(a, kind, true, POSE.stand)) : figure(a, kind, true, p);
    blit(buf, front, p * CW, row('down'), false);
    blit(buf, front, p * CW, row('right'), true);
    blit(buf, back, p * CW, row('up'), false);
    blit(buf, back, p * CW, row('left'), true);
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
