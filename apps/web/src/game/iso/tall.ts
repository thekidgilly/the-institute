/**
 * Characters at full map detail: 32 art pixels per tile, one tile wide and two tiles tall (about
 * 32 x 64 art pixels), drawn straight at that size (no doubled pixels) and shown at half size like
 * every pack piece. Same look as before (big dark eyes, a shaded hair mass, chunky shoes, a dark
 * outline tinted by what it surrounds), with adult proportions: a head about a quarter of the height.
 *
 * Views: front, true profile (facing right; left is mirrored) and back. Poses: stand, two walk
 * steps, breathe, sit (thighs toward us), and lie (built from the standing figure by the sheet).
 */
import type { CharacterAppearance, CharacterKind } from '@institute/shared';
import { hash } from '../art/palette';
import { PixelBuffer, rgb, type RGB } from '../art/pixelBuffer';

export type Ramp = [RGB, RGB, RGB, RGB];
export type View = 'front' | 'side' | 'back';

/** What a figure is made of (from the character's clothing), supplied by the sheet painter. */
export interface TallKit {
  skin: Ramp;
  hair: Ramp;
  top: Ramp;
  coat: Ramp | null;
  shirt: Ramp;
  pants: Ramp;
  legsBare: boolean;
  shoe: Ramp;
  shoes: 'boots' | 'shoes' | 'sneakers' | 'slippers';
  accent: Ramp;
  belt: Ramp | null;
  glove: Ramp | null;
  sleevesShort: boolean;
}

// Grid: x 0..31 across the tile, y 0..63 from the top of the head to the soles; a margin above for
// buns and hoods. The sheet places grid (0, 63) on the cell's feet row.
const GW = 32;
const GH = 64;
const TOP = 8; // rows above the head in the cell

const LINE = rgb('#1c1922');
const EYE_DARK = rgb('#231916');
const IRIS = rgb('#4a3226');
const IRIS_LO = rgb('#6c4a32');
const SHINE = rgb('#ffffff');
const MOUTH = rgb('#8c4a44');
const WHITE = rgb('#efe8df');
const GOLD = rgb('#d8b44a');
const GOLD_HI = rgb('#f6e08a');
const MASK_WHITE: Ramp = [rgb('#8c8a86'), rgb('#c9c5bc'), rgb('#ece8de'), rgb('#ffffff')];
const LEATHER: Ramp = [rgb('#1a1412'), rgb('#2e2420'), rgb('#463830'), rgb('#62503e')];
const GASMASK: Ramp = [rgb('#16181c'), rgb('#2a2e34'), rgb('#40464e'), rgb('#5c646e')];
const HAZ_GLOVE: Ramp = [rgb('#3a1416'), rgb('#5a1e22'), rgb('#7a2a2e'), rgb('#9a3a3c')];
const VISOR: Ramp = [rgb('#3a5866'), rgb('#6e98a8'), rgb('#a8d0dc'), rgb('#e8f8ff')];

function mix(a: RGB, b: RGB, t: number): RGB {
  return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
}

class Grid {
  readonly w: number;
  readonly h: number;
  readonly px: (RGB | null)[];
  constructor(
    readonly cw: number,
    readonly ch: number,
    readonly ox: number,
    readonly oy: number,
  ) {
    this.w = cw;
    this.h = ch;
    this.px = new Array(cw * ch).fill(null);
  }
  set(x: number, y: number, c: RGB): void {
    const cx = Math.round(x) + this.ox;
    const cy = Math.round(y) + this.oy;
    if (cx < 0 || cy < 0 || cx >= this.w || cy >= this.h) return;
    this.px[cy * this.w + cx] = c;
  }
  get(x: number, y: number): RGB | null {
    const cx = Math.round(x) + this.ox;
    const cy = Math.round(y) + this.oy;
    return cx < 0 || cy < 0 || cx >= this.w || cy >= this.h ? null : this.px[cy * this.w + cx];
  }
  row(x0: number, x1: number, y: number, c: RGB): void {
    for (let x = x0; x <= x1; x++) this.set(x, y, c);
  }
  rect(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
    for (let y = y0; y <= y1; y++) this.row(x0, x1, y, c);
  }
  /** A shaded span: lit on the left, a shadow on the right, a faint cloth grain. */
  span(x0: number, x1: number, y: number, r: Ramp, seed = 0): void {
    const w = Math.max(1, x1 - x0);
    for (let x = x0; x <= x1; x++) {
      const t = (x - x0) / w;
      let k = t < 0.16 ? 3 : t < 0.68 ? 2 : t < 0.9 ? 1 : 0;
      if (w < 3) k = x === x1 ? 1 : 2;
      const n = hash(x >> 1, y >> 1, seed);
      if (n > 0.96 && k > 0) k -= 1;
      this.set(x, y, r[k]);
    }
  }
  outline(): void {
    const mark: [number, RGB][] = [];
    const { w, h, px } = this;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (px[y * w + x]) continue;
        const n = (x + 1 < w && px[y * w + x + 1]) || (x > 0 && px[y * w + x - 1]) || (y + 1 < h && px[(y + 1) * w + x]) || (y > 0 && px[(y - 1) * w + x]);
        if (n) mark.push([y * w + x, mix(n, LINE, 0.84)]);
      }
    for (const [i, c] of mark) px[i] = c;
  }
  toBuffer(): PixelBuffer {
    const b = new PixelBuffer(this.w, this.h);
    for (let i = 0; i < this.px.length; i++) {
      const c = this.px[i];
      if (c) b.set(i % this.w, Math.floor(i / this.w), c);
    }
    return b;
  }
}

interface Shape {
  fem: boolean;
  sh: number; // shoulders: x from 16-sh to 15+sh
  waist: number;
  hip: number;
  leg: number; // leg width
  arm: number; // arm width
}

function shapeOf(a: CharacterAppearance, fem: boolean): Shape {
  const b = a.build ?? 'average';
  const i = b === 'slim' ? 0 : b === 'average' ? 1 : 2;
  return fem
    ? { fem, sh: [8, 9, 10][i], waist: [6, 7, 9][i], hip: [9, 10, 11][i], leg: [5, 5, 6][i], arm: [3, 3, 4][i] }
    : { fem, sh: [9, 10, 12][i], waist: [8, 9, 11][i], hip: [8, 9, 10][i], leg: [5, 6, 7][i], arm: [3, 4, 4][i] };
}

const POSE_STEP_A = 1;
const POSE_STEP_B = 2;
const POSE_BREATHE = 3;
const POSE_SIT = 4;

/**
 * One frame. `cw`/`ch` are the sheet cell size and `footY` the cell row the soles stand on.
 */
export function tallFigure(a: CharacterAppearance, kind: CharacterKind, K: TallKit, fem: boolean, view: View, pose: number, cw: number, ch: number, footY: number): PixelBuffer {
  void kind;
  const g = new Grid(cw, ch, Math.round(cw / 2 - GW / 2), footY - (GH - 1));
  const S = shapeOf(a, fem);
  const side = view === 'side';
  const back = view === 'back';
  const walkA = pose === POSE_STEP_A;
  const walkB = pose === POSE_STEP_B;
  const sit = pose === POSE_SIT;
  const up = (walkA || walkB ? -1 : 0) + (pose === POSE_BREATHE ? 1 : 0) + (sit ? 10 : 0); // upper body offset
  const has = (x: string) => (a.accessories as string[]).includes(x);
  const robe = a.clothing === 'robe';
  const hazmat = a.clothing === 'hazmat';
  const longCoat = a.clothing === 'lab-coat' || robe;
  const skirt = a.clothing === 'dress' || a.clothing === 'gown';
  const mask = a.mask && a.mask !== 'none' ? a.mask : null;
  const legR = K.legsBare ? K.skin : K.pants;
  const outer = K.coat ?? K.top;
  const seed = a.clothingColor.length * 7;
  const C = 16; // centre line: x 15 | 16

  // Body rows (before the upper-body offset).
  const headTop = 0;
  const neckY = 17;
  const shY = 19; // top of the shoulders
  const waistY = 35;
  const hipY = 39;
  const kneeY = 50;
  const shoeTop = K.shoes === 'boots' ? 55 : K.shoes === 'slippers' ? 60 : 58;

  // ---------------------------------------------------------------- long hair behind the body
  if (!back && !side && !robe && !hazmat && (a.hairStyle === 'long' || a.hairStyle === 'braids')) {
    for (let y = 8; y <= 30; y++) {
      g.span(C - 10, C - 7, y + up, K.hair, 5);
      g.span(C + 6, C + 9, y + up, K.hair, 6);
    }
  }

  // ---------------------------------------------------------------- legs and shoes
  if (!side) {
    const gap = 1;
    const legs: [number, number][] = [
      [C - gap - S.leg, C - gap - 1],
      [C + gap, C + gap + S.leg - 1],
    ];
    if (sit) {
      // Thighs come toward us (a short wide band), shins hang down to the floor.
      g.rect(C - S.hip, hipY + up - 1, C + S.hip - 1, hipY + up + 2, legR[2]);
      for (let y = hipY + up - 1; y <= hipY + up + 2; y++) g.span(C - S.hip, C + S.hip - 1, y, legR, seed + 1);
      for (const [x0, x1] of legs) for (let y = hipY + up + 3; y < shoeTop; y++) g.span(x0, x1, y, legR, seed + 2);
      g.row(C - S.hip, C + S.hip - 1, hipY + up + 2, legR[3]); // knees catch the light
    } else {
      for (let y = hipY - 1; y <= hipY + 2; y++) g.span(C - S.hip + (y - hipY + 1 > 1 ? 1 : 0), C + S.hip - 1 - (y - hipY + 1 > 1 ? 1 : 0), y + Math.min(0, up), legR, seed + 1);
      legs.forEach(([x0, x1], i) => {
        const lift = (walkA && i === 0) || (walkB && i === 1) ? 2 : 0;
        for (let y = hipY + 2; y < shoeTop - lift; y++) g.span(x0, x1, y, legR, seed + 2 + i);
        if (!K.legsBare) {
          g.set(i === 0 ? x0 + 1 : x1 - 1, kneeY - lift, legR[1]);
          g.set(i === 0 ? x0 + 2 : x1 - 2, kneeY + 1 - lift, legR[1]);
          for (let y = hipY + 3; y < shoeTop - lift - 1; y++) g.set(i === 0 ? x1 : x0, y, legR[i === 0 ? 1 : 2]);
        }
      });
    }
    legs.forEach(([x0, x1], i) => {
      const lift = !sit && ((walkA && i === 0) || (walkB && i === 1)) ? 2 : 0;
      const xs = x0 - (i === 0 ? 1 : 0);
      const xe = x1 + (i === 1 ? 1 : 0);
      for (let y = shoeTop - lift; y <= 63 - lift; y++) {
        for (let x = xs; x <= xe; x++) {
          const sole = y === 63 - lift;
          g.set(x, y, sole ? (K.shoes === 'sneakers' ? rgb('#9a968c') : K.shoe[0]) : x === xe ? K.shoe[1] : x === xs ? K.shoe[3] : K.shoe[2]);
        }
      }
      if (K.shoes === 'sneakers') g.row(xs, xe, 61 - lift, K.accent[2]);
      if (K.shoes === 'boots') g.row(xs, xe, shoeTop - lift, K.shoe[3]);
      if (!back) g.set(i === 0 ? xs + 1 : xe - 1, shoeTop - lift + 1, K.shoe[3]); // toe shine
    });
  } else {
    // Profile: the far leg darker, legs scissor while walking.
    const stride = walkA ? 4 : walkB ? -4 : 0;
    for (const [off, far] of [
      [-stride, true],
      [stride, false],
    ] as const) {
      if (sit) {
        // Thigh forward, shin down.
        for (let y = hipY + up - 1; y <= hipY + up + 2; y++) for (let x = C - 4; x <= C + 6; x++) g.set(x, y, far ? legR[1] : y === hipY + up - 1 ? legR[3] : legR[2]);
        for (let y = hipY + up + 3; y < shoeTop; y++) for (let x = C + 2; x <= C + 6; x++) g.set(x, y, far ? legR[1] : x === C + 6 ? legR[1] : legR[2]);
        for (let y = shoeTop; y <= 63; y++) for (let x = C + 2; x <= C + 9; x++) g.set(x, y, y === 63 ? K.shoe[0] : far ? K.shoe[1] : K.shoe[2]);
        continue;
      }
      for (let y = hipY; y < shoeTop; y++) {
        const t = (y - hipY) / (shoeTop - hipY);
        const x0 = C - 3 + Math.round(off * t);
        for (let x = x0; x <= x0 + S.leg - 1; x++) g.set(x, y, far ? legR[1] : x === x0 + S.leg - 1 ? legR[1] : x === x0 ? legR[3] : legR[2]);
      }
      const fx = C - 3 + off;
      for (let y = shoeTop; y <= 63; y++) for (let x = fx - 1; x <= fx + S.leg + 2; x++) g.set(x, y, y === 63 ? K.shoe[0] : far ? K.shoe[1] : y === shoeTop ? K.shoe[3] : K.shoe[2]);
    }
  }

  // ---------------------------------------------------------------- body
  const hem = robe ? 58 : longCoat ? 52 : skirt ? (a.clothing === 'gown' ? 52 : 50) : hipY + 1;
  const bodyRows = (y: number): [number, number] => {
    // Shoulders round off, the chest narrows to the waist, hips widen again.
    if (side) {
      const w = y < shY + 2 ? 5 : 6;
      return [C - w, C + w - 1];
    }
    let half: number;
    if (y < shY + 2) half = S.sh - (shY + 2 - y);
    else if (y < waistY) half = Math.round(S.sh - ((y - shY - 2) / (waistY - shY - 2)) * (S.sh - S.waist));
    else if (y <= hipY + 1) half = Math.round(S.waist + ((y - waistY) / (hipY + 1 - waistY)) * (S.hip - S.waist));
    else half = S.hip + Math.min(4, Math.floor((y - hipY - 1) / 3)); // coats and skirts flare
    return [C - half, C + half - 1];
  };
  for (let y = shY; y <= hem; y++) {
    const below = y > hipY + 1;
    const r = below && longCoat ? outer : below && skirt ? K.top : y > waistY + 1 && !longCoat && !hazmat && !skirt ? (K.belt && y === waistY + 2 ? K.belt : K.top) : K.coat && !side && !back && a.clothing !== 'robe' ? K.top : outer;
    const [x0, x1] = bodyRows(y);
    const yy = below && (longCoat || skirt) ? y : y + up;
    g.span(x0, x1, yy, r, seed);
  }
  // Coats and jackets: the outer layer down both sides, open down the front.
  if (K.coat && !side && !hazmat) {
    const openTo = a.clothing === 'lab-coat' ? 44 : robe ? 0 : a.clothing === 'suit' ? 30 : 40;
    for (let y = shY; y <= Math.max(hem, waistY + 4); y++) {
      if (!longCoat && y > hipY + 1) break;
      const [x0, x1] = bodyRows(y);
      const yy = y > hipY + 1 ? y : y + up;
      for (let x = x0; x <= x1; x++) {
        const front = !back && Math.abs(x - C + 0.5) < (a.clothing === 'suit' ? 2.5 - Math.max(0, y - shY - 6) * 0 : 2) && y < openTo + (y > hipY ? 0 : 0) && openTo > 0;
        if (front) continue;
        g.set(x, yy, x === x1 ? K.coat[0] : x === x1 - 1 ? K.coat[1] : x <= x0 + 1 ? K.coat[3] : K.coat[2]);
      }
    }
    if (!back && openTo > 0) {
      // Lapels.
      for (let i = 0; i < 5; i++) {
        g.set(C - 3 + Math.floor(i / 2), shY + 1 + i + up, K.coat[1]);
        g.set(C + 2 - Math.floor(i / 2), shY + 1 + i + up, K.coat[0]);
      }
    }
  } else if (K.coat && side && !hazmat) {
    for (let y = shY; y <= hem; y++) {
      const [x0, x1] = bodyRows(y);
      const flare = y > hipY + 1 ? Math.min(3, Math.floor((y - hipY) / 3)) : 0;
      const yy = y > hipY + 1 ? y : y + up;
      for (let x = x0 - flare; x <= x1 + flare; x++) g.set(x, yy, x >= x1 + flare - 1 ? K.coat[1] : x <= x0 - flare + 1 ? K.coat[3] : K.coat[2]);
    }
  }

  // Clothing details on the front.
  if (!back && !side) {
    const Y = (y: number) => y + up;
    switch (a.clothing) {
      case 'casual':
      case 'scrubs':
        g.rect(C - 2, Y(shY), C + 1, Y(shY + 1), K.skin[2]); // V neck
        g.set(C - 1, Y(shY + 2), K.skin[1]);
        g.set(C, Y(shY + 2), K.skin[1]);
        if (a.clothing === 'scrubs') g.rect(C + 3, Y(shY + 6), C + 6, Y(shY + 8), K.top[1]); // chest pocket
        break;
      case 'hoodie':
        g.row(C - 6, C + 5, Y(shY), K.top[1]);
        g.row(C - 5, C + 4, Y(shY + 1), K.top[0]);
        g.set(C - 3, Y(shY + 2), WHITE), g.set(C - 3, Y(shY + 4), WHITE);
        g.set(C + 2, Y(shY + 2), WHITE), g.set(C + 2, Y(shY + 4), WHITE);
        g.rect(C - 5, Y(waistY - 3), C + 4, Y(waistY), K.top[1]); // front pocket
        break;
      case 'suit':
        for (let y = shY; y <= shY + 9; y++) {
          g.set(C - 1, Y(y), y < shY + 2 ? K.shirt[3] : K.accent[2]);
          g.set(C, Y(y), y < shY + 2 ? K.shirt[2] : K.accent[1]);
        }
        g.set(C + 4, Y(shY + 5), K.shirt[3]); // pocket square
        break;
      case 'lab-coat':
        g.rect(C - 7, Y(waistY + 2), C - 4, Y(waistY + 4), K.coat![1]); // pockets
        g.rect(C + 3, Y(waistY + 2), C + 6, Y(waistY + 4), K.coat![1]);
        g.set(C + 4, Y(shY + 5), rgb('#3a66c8')); // pen
        g.set(C + 4, Y(shY + 6), rgb('#3a66c8'));
        break;
      case 'sweater':
        g.row(bodyRows(hipY)[0], bodyRows(hipY)[1], Y(hipY), K.top[1]);
        g.row(C - 2, C + 1, Y(shY), K.shirt[2]);
        for (let y = shY + 3; y < hipY; y += 3) g.set(C - 4 + (y % 2), Y(y), K.top[1]);
        break;
      case 'tracksuit':
      case 'jumpsuit':
        for (let y = shY + 1; y <= hipY; y++) g.set(C, Y(y), K.top[0]);
        g.row(C - 1, C + 1, Y(shY + 1), K.top[3]);
        if (a.clothing === 'tracksuit') for (let y = shY + 2; y <= waistY; y++) g.set(bodyRows(y)[0] + 1, Y(y), K.accent[2]);
        break;
      case 'overalls':
        g.rect(C - 5, Y(shY + 6), C + 4, Y(hipY), K.pants[2]);
        g.rect(C - 2, Y(shY + 8), C + 1, Y(shY + 10), K.pants[1]);
        for (let y = shY; y < shY + 6; y++) g.set(C - 5, Y(y), K.pants[1]), g.set(C + 4, Y(y), K.pants[1]);
        g.set(C - 5, Y(shY + 6), rgb('#c8b060'));
        g.set(C + 4, Y(shY + 6), rgb('#c8b060'));
        break;
      case 'security':
        g.rect(C + 3, Y(shY + 5), C + 5, Y(shY + 7), GOLD); // badge
        g.set(C + 4, Y(shY + 6), GOLD_HI);
        for (let y = shY; y <= shY + 2; y++) g.set(bodyRows(y)[0], Y(y), K.top[0]), g.set(bodyRows(y)[1], Y(y), K.top[0]);
        break;
      case 'uniform':
        for (let y = shY + 2; y <= waistY; y += 4) g.set(C, Y(y), K.accent[3]);
        g.row(C - 7, C - 4, Y(shY + 5), K.accent[2]);
        break;
      case 'dress':
      case 'gown':
        g.row(C - 3, C + 2, Y(shY), K.skin[2]);
        g.row(bodyRows(waistY)[0], bodyRows(waistY)[1], Y(waistY), K.accent[2]);
        break;
      case 'jacket':
        g.set(C - 3, Y(waistY - 2), K.coat![0]);
        g.set(C + 2, Y(waistY - 2), K.coat![0]);
        break;
      case 'robe':
        // Gold trim down the front and the all-seeing eye on the chest.
        for (let y = shY + 6; y <= hem; y++) g.set(C - 1, y > hipY + 1 ? y : Y(y), GOLD), g.set(C, y > hipY + 1 ? y : Y(y), GOLD);
        g.row(C - 2, C + 1, Y(shY + 2), GOLD_HI);
        g.row(C - 3, C + 2, Y(shY + 3), GOLD);
        g.set(C - 1, Y(shY + 3), WHITE);
        g.set(C, Y(shY + 3), LINE);
        break;
      case 'hazmat':
        for (let y = shY + 1; y <= hipY; y++) g.set(C, Y(y), K.top[0]); // zip
        g.rect(C - 7, Y(shY + 4), C - 3, Y(shY + 6), rgb('#e8e4da')); // name tag
        g.row(bodyRows(waistY)[0], bodyRows(waistY)[1], Y(waistY + 1), K.top[0]);
        break;
    }
    if (K.belt && !longCoat && !hazmat && a.clothing !== 'overalls') {
      const [x0, x1] = bodyRows(waistY + 2);
      g.row(x0, x1, Y(waistY + 2), K.belt[2]);
      g.set(C - 1, Y(waistY + 2), rgb('#c8b060'));
    }
    if (has('badge') && a.clothing !== 'security') g.rect(C + 4, Y(shY + 5), C + 6, Y(shY + 8), WHITE), g.set(C + 5, Y(shY + 5), K.accent[2]);
    if (has('tie') && a.clothing !== 'suit') for (let y = shY + 1; y <= shY + 9; y++) g.set(C - 1, Y(y), K.accent[2]), g.set(C, Y(y), K.accent[1]);
    if (has('stethoscope')) {
      for (let i = 0; i < 7; i++) g.set(C - 4 + (i < 3 ? 0 : i - 3), Y(shY + i), rgb('#2c2e36')), g.set(C + 3 - (i < 3 ? 0 : i - 3), Y(shY + i), rgb('#2c2e36'));
      g.set(C, Y(shY + 7), rgb('#b8bcc4'));
    }
  }
  if (back && (robe || a.clothing === 'lab-coat')) for (let y = shY + 4; y <= hem; y++) g.set(C - (y % 2), y > hipY + 1 ? y : y + up, outer[1]); // back seam
  if (back && a.clothing === 'hoodie') for (let y = shY - 1; y <= shY + 5; y++) g.row(C - 5 + Math.max(0, y - shY - 2), C + 4 - Math.max(0, y - shY - 2), y + up, K.top[1]);

  // ---------------------------------------------------------------- arms and hands
  const hand = K.glove ?? (hazmat ? HAZ_GLOVE : K.skin);
  const sleeve = K.coat && a.clothing !== 'security' ? K.coat : K.top;
  const shortTo = shY + 6;
  if (!side) {
    for (const s of [-1, 1] as const) {
      const swing = walkA ? s * 2 : walkB ? -s * 2 : 0;
      const bodyEdge = s < 0 ? bodyRows(shY + 3)[0] : bodyRows(shY + 3)[1];
      const xa = s < 0 ? bodyEdge - S.arm : bodyEdge + 1;
      const end = waistY + 3 - (back ? -swing : swing);
      for (let y = shY + 1; y <= end; y++) {
        const r = K.sleevesShort && y > shortTo ? K.skin : sleeve;
        for (let x = xa; x < xa + S.arm; x++) g.set(x, y + up, x === xa ? r[s < 0 ? 3 : 2] : x === xa + S.arm - 1 ? r[s < 0 ? 1 : 0] : r[s < 0 ? 2 : 1]);
        if (K.sleevesShort && y === shortTo) g.row(xa, xa + S.arm - 1, y + up, sleeve[1]);
      }
      if (sit) {
        // Hands rest on the knees.
        g.rect(xa + (s < 0 ? 2 : -2), hipY + up, xa + S.arm - 1 + (s < 0 ? 2 : -2), hipY + up + 2, hand[2]);
      } else {
        for (let y = end + 1; y <= end + 3; y++) for (let x = xa; x < xa + S.arm; x++) g.set(x, y + up, y === end + 3 ? hand[1] : x === xa ? hand[3] : hand[2]);
      }
    }
    if (has('clipboard') && !back) {
      const x0 = bodyRows(shY + 3)[0] - S.arm - 3;
      g.rect(x0, waistY - 4 + up, x0 + 5, waistY + 4 + up, rgb('#efebe0'));
      g.row(x0, x0 + 5, waistY - 4 + up, rgb('#7a5434'));
      g.row(x0 + 1, x0 + 4, waistY - 1 + up, rgb('#a8a49a'));
      g.row(x0 + 1, x0 + 3, waistY + 1 + up, rgb('#a8a49a'));
    }
  } else {
    // Profile: one arm in front of the body, swinging.
    const swing = walkA ? 3 : walkB ? -3 : 0;
    for (let y = shY + 1; y <= waistY + 3; y++) {
      const t = (y - shY - 1) / (waistY + 2 - shY);
      const x0 = C - 2 + Math.round(swing * t);
      const r = K.sleevesShort && y > shortTo ? K.skin : sleeve;
      for (let x = x0; x < x0 + S.arm; x++) g.set(x, y + up, x === x0 ? r[3] : x === x0 + S.arm - 1 ? r[1] : r[2]);
    }
    const hx = C - 2 + swing;
    if (sit) g.rect(C + 1, hipY + up - 2, C + 1 + S.arm, hipY + up, hand[2]);
    else g.rect(hx, waistY + 4 + up, hx + S.arm - 1, waistY + 6 + up, hand[2]);
  }

  // ---------------------------------------------------------------- neck and head
  const hy = up;
  g.rect(side ? C - 2 : C - 3, neckY + hy, side ? C + 2 : C + 2, shY + hy, K.skin[1]);
  // Head: 16 wide, rounded, a little narrower at the chin.
  const headRows: [number, number][] = [];
  for (let i = 0; i <= 16; i++) {
    const inset = i === 0 ? 4 : i === 1 ? 2 : i === 2 ? 1 : i >= 15 ? (i === 16 ? 4 : 2) : i >= 13 ? 1 : 0;
    headRows.push(side ? [C - 7 + inset, C + 7 - inset + (i >= 7 && i <= 10 ? 1 : 0)] : [C - 8 + inset, C + 7 - inset]);
  }
  headRows.forEach(([x0, x1], i) => {
    for (let x = x0; x <= x1; x++) g.set(x, headTop + i + hy, x >= x1 - 1 || i >= 15 ? K.skin[1] : x <= x0 + 1 && i < 12 ? K.skin[3] : K.skin[2]);
  });
  if (!side) {
    g.rect(C - 9, 7 + hy, C - 9, 10 + hy, K.skin[1]); // ears
    g.rect(C + 8, 7 + hy, C + 8, 10 + hy, K.skin[1]);
  } else g.rect(C - 2, 7 + hy, C - 1, 10 + hy, K.skin[1]);

  const eyes: number[] = side ? [C + 3] : [C - 5, C + 2];
  const glassGlints: [number, number][] = [];
  const catchLights: [number, number][] = [];
  if (!back && !hazmat) {
    for (const ex of eyes) {
      // Big dark eyes: 3 wide, 3 tall, a warm iris low, a white catch-light.
      g.rect(ex, 8 + hy, ex + 2, 10 + hy, EYE_DARK);
      g.row(ex, ex + 2, 10 + hy, IRIS);
      g.set(ex + 1, 10 + hy, IRIS_LO);
      catchLights.push([ex, 8 + hy]);
      const brow = a.face === 'stern' || a.face === 'sharp' ? 6 : 6;
      const bx0 = a.face === 'stern' && ex > C - 1 ? ex - 1 : ex;
      g.row(bx0, bx0 + (a.face === 'stern' ? 3 : 2), brow + hy, K.hair[0]);
      if (a.face === 'tired') g.row(ex, ex + 2, 11 + hy, K.skin[1]);
    }
    if (side) {
      g.set(C + 8, 11 + hy, K.skin[2]); // nose
      g.set(C + 8, 12 + hy, K.skin[1]);
      g.row(C + 5, C + 6, 14 + hy, MOUTH);
    } else {
      g.set(C - 1, 12 + hy, K.skin[1]);
      g.set(C, 12 + hy, K.skin[1]);
      g.row(C - 1, C, 14 + hy, a.face === 'soft' ? MOUTH : mix(K.skin[0], MOUTH, 0.6));
      if (a.face === 'soft' || fem) {
        const blush = mix(K.skin[2], rgb('#e08a80'), 0.35);
        g.row(C - 6, C - 5, 12 + hy, blush);
        g.row(C + 4, C + 5, 12 + hy, blush);
      }
    }
    const fh = a.facialHair;
    const fx0 = side ? C + 1 : C - 6;
    const fx1 = side ? C + 7 : C + 5;
    if (fh === 'beard')
      for (let y = 12; y <= 16; y++)
        for (let x = fx0 + (y > 14 ? 1 : 0); x <= fx1 - (y > 14 ? 1 : 0); x++) if (side || !(y === 14 && (x === C - 1 || x === C))) g.set(x, y + hy, y === 16 ? K.hair[0] : K.hair[(x + y) % 3 === 0 ? 2 : 1]);
    if (fh === 'mustache' || fh === 'goatee') g.row(side ? C + 4 : C - 3, side ? C + 7 : C + 2, 13 + hy, K.hair[1]);
    if (fh === 'goatee') g.rect(side ? C + 5 : C - 1, 15 + hy, side ? C + 6 : C, 16 + hy, K.hair[1]);
    if (fh === 'stubble') for (let x = fx0; x <= fx1; x++) for (let y = 13; y <= 15; y++) if ((x + y) % 2) g.set(x, y + hy, mix(K.skin[1], K.hair[1], 0.45));
    if (has('glasses') && !mask) {
      const fr = rgb('#22222c');
      for (const ex of eyes) {
        g.row(ex - 1, ex + 3, 7 + hy, fr);
        g.row(ex - 1, ex + 3, 11 + hy, fr);
        g.set(ex - 1, 8 + hy, fr), g.set(ex - 1, 9 + hy, fr), g.set(ex - 1, 10 + hy, fr);
        g.set(ex + 3, 8 + hy, fr), g.set(ex + 3, 9 + hy, fr), g.set(ex + 3, 10 + hy, fr);
      }
      if (!side) g.row(C - 1, C, 8 + hy, fr);
      for (const ex of eyes) glassGlints.push([ex + 2, 8 + hy]);
    }
  }

  // ---------------------------------------------------------------- hair, hood or hazmat hood
  const st = a.hairStyle;
  if (hazmat) {
    // A sealed hood with a wide clear face shield (the front: you can see the shield).
    const H = K.top;
    for (let y = -2; y <= 18; y++) {
      const [x0, x1] = headRows[Math.max(0, Math.min(16, y))];
      const a0 = x0 - (y < 0 ? 0 : 1);
      const a1 = x1 + (y < 0 ? 0 : 1);
      for (let x = a0; x <= a1; x++) g.set(x, y + hy, x >= a1 - 1 ? H[1] : x <= a0 + 1 ? H[3] : H[2]);
    }
    if (!back) {
      const v0 = side ? C + 1 : C - 6;
      const v1 = side ? C + 8 : C + 5;
      for (let y = 5; y <= 14; y++)
        for (let x = v0; x <= v1; x++) {
          const edge = y === 5 || y === 14 || x === v0 || x === v1;
          g.set(x, y + hy, edge ? rgb('#2a2e34') : y < 8 && x < v0 + 4 ? VISOR[3] : (x + y) % 7 === 0 ? VISOR[2] : VISOR[1]);
        }
      // The face behind the shield, faintly.
      for (const ex of eyes) g.row(ex, ex + 1, 10 + hy, mix(VISOR[1], EYE_DARK, 0.6));
    } else g.rect(C - 3, 6 + hy, C + 2, 9 + hy, rgb('#d8d4ca')); // air filter on the back
  } else if (robe) {
    const H = K.coat!;
    for (let y = -4; y <= 18; y++) {
      const base = headRows[Math.max(0, Math.min(16, y))];
      const peak = y < 0 ? 4 + y * 1 : 0;
      const x0 = (y < 1 ? C - 6 - y - 2 + -peak : base[0] - 2) as number;
      const x1 = (y < 1 ? C + 5 + y + 2 + peak : base[1] + 2) as number;
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
        const inside = !back && y >= 4 && y <= 16 && (side ? x >= C + 1 : x >= C - 6 && x <= C + 5);
        if (inside) continue;
        g.set(x, y + hy, x >= Math.max(x0, x1) - 1 ? H[1] : x <= Math.min(x0, x1) + 1 ? H[3] : H[2]);
      }
    }
    if (!back) g.row(side ? C + 1 : C - 6, side ? C + 8 : C + 5, 4 + hy, H[0]); // shadow under the hood's brow
  } else if (st !== 'bald') {
    const R = K.hair;
    const big = st === 'afro' ? 2 : st === 'curly' || st === 'messy' ? 1 : 0;
    const capTo = st === 'crew' ? 3 : 5;
    for (let y = -big - 1; y <= capTo; y++) {
      const [x0, x1] = headRows[Math.max(0, y)];
      const a0 = x0 - big - (y >= 0 ? 0 : -1);
      const a1 = x1 + big + (y >= 0 ? 0 : -1);
      for (let x = a0; x <= a1; x++) {
        const curl = (st === 'curly' || st === 'afro' || st === 'messy') && hash(x, y, 9) > 0.8;
        g.set(x, y + hy, curl ? R[3] : x >= a1 - 1 ? R[1] : y <= 1 && x < C ? R[3] : R[2]);
      }
    }
    if (back) {
      const to = st === 'long' || st === 'braids' ? 26 : st === 'bob' || st === 'afro' ? 14 : st === 'curly' ? 12 : 11;
      for (let y = capTo + 1; y <= to; y++) {
        const [x0, x1] = headRows[Math.min(16, y)];
        const w = y > 16 ? 2 : 0;
        for (let x = x0 - big - w; x <= x1 + big + w; x++) g.set(x, y + hy, x >= x1 + big + w - 1 ? R[1] : (x + y) % 5 === 0 ? R[1] : R[2]);
      }
      if (st === 'ponytail') for (let y = 8; y <= 22; y++) g.row(C - 1, C, y + hy, y % 3 ? R[2] : R[1]);
      if (st === 'braids')
        for (let y = 18; y <= 30; y++) {
          g.set(C - 5, y + hy, y % 2 ? R[1] : R[2]);
          g.set(C + 4, y + hy, y % 2 ? R[2] : R[1]);
        }
    } else if (side) {
      const to = st === 'long' || st === 'braids' ? 24 : st === 'bob' ? 13 : 10;
      for (let y = capTo + 1; y <= to; y++) for (let x = C - 7; x <= (y < 9 ? C - 1 : C - 4); x++) g.set(x, y + hy, (x + y) % 4 === 0 ? R[1] : R[2]);
      g.row(C, C + 6, capTo + hy, R[1]);
      if (st === 'ponytail') for (let y = 7; y <= 20; y++) g.row(C - 10, C - 8, y + hy, R[2]);
    } else {
      // Fringe with a parting, and side locks by style.
      for (let x = C - 7; x <= C + 6; x++) {
        if (st === 'side-part' && x === C - 3) continue;
        if (st === 'crew') continue;
        const drop = st === 'messy' || st === 'curly' ? (hash(x, 3, 4) > 0.5 ? 1 : 0) : 0;
        g.set(x, capTo + 1 + hy, (x + st.length) % 3 === 0 ? R[1] : R[2]);
        if (drop) g.set(x, capTo + 2 + hy, R[1]);
      }
      const lock = st === 'long' || st === 'braids' ? 26 : st === 'bob' ? 14 : st === 'afro' || st === 'curly' ? 11 : 8;
      for (let y = capTo; y <= lock; y++) {
        const w = lock > 12 ? 2 : 1;
        for (let k = 0; k < w; k++) {
          g.set(C - 9 - big - k, y + hy, R[k ? 3 : 2]);
          g.set(C + 8 + big + k, y + hy, R[k ? 0 : 1]);
        }
      }
    }
    if (st === 'bun') g.rect(C - 3, -4 + hy, C + 2, -2 + hy, R[2]), g.row(C - 2, C + 1, -5 + hy, R[3]);
    if (st === 'pompadour') g.rect(C - 6, -3 + hy, C + 5, -1 + hy, R[3]), g.row(C - 5, C + 4, -4 + hy, R[2]);
  }
  if (has('cap') && !robe && !hazmat) {
    for (let y = -2; y <= 4; y++) {
      const [x0, x1] = headRows[Math.max(0, y)];
      for (let x = x0 - (y >= 0 ? 1 : 0); x <= x1 + (y >= 0 ? 1 : 0); x++) g.set(x, y + hy, x >= x1 ? K.accent[1] : K.accent[2]);
    }
    if (!back) g.row(side ? C + 1 : C - 8, side ? C + 10 : C + 7, 5 + hy, K.accent[0]); // brim
  }
  if (has('headset') && !robe && !hazmat) {
    g.row(C - 6, C + 5, -1 + hy, rgb('#2c2e36'));
    if (!side) {
      g.rect(C - 10, 7 + hy, C - 9, 10 + hy, rgb('#2c2e36'));
      g.rect(C + 8, 7 + hy, C + 9, 10 + hy, rgb('#2c2e36'));
      if (!back) g.row(C - 9, C - 5, 13 + hy, rgb('#2c2e36'));
    }
  }

  // ---------------------------------------------------------------- masks
  const glints: [number, number, RGB][] = [];
  if (mask && !back && !hazmat) {
    const fx0 = side ? C + 1 : C - 7;
    const fx1 = side ? C + 8 : C + 6;
    if (mask === 'eye' || mask === 'porcelain') {
      const to = mask === 'porcelain' ? 12 : 15;
      for (let y = 6; y <= to; y++) for (let x = fx0 + (y >= to - 1 ? 1 : 0); x <= fx1 - (y >= to - 1 ? 1 : 0); x++) g.set(x, y + hy, x >= fx1 - 1 ? MASK_WHITE[1] : MASK_WHITE[2]);
      if (mask === 'eye') {
        const cx = side ? C + 4 : C - 1;
        g.row(cx, cx + 1, 7 + hy, GOLD);
        g.row(cx - 1, cx + 2, 8 + hy, GOLD);
        g.row(cx - 2, cx + 3, 11 + hy, GOLD);
        g.rect(cx - 1, 9 + hy, cx + 2, 10 + hy, LINE);
        glints.push([cx, 9 + hy, GOLD_HI]);
      } else for (const ex of eyes) g.rect(ex, 9 + hy, ex + 2, 10 + hy, LINE);
    } else if (mask === 'plague') {
      for (let y = 5; y <= 15; y++) for (let x = fx0; x <= fx1; x++) g.set(x, y + hy, x >= fx1 - 1 ? LEATHER[1] : LEATHER[2]);
      for (const ex of eyes) {
        g.rect(ex, 8 + hy, ex + 2, 10 + hy, rgb('#9ab8c8'));
        glints.push([ex, 8 + hy, SHINE]);
      }
      if (side) for (let i = 0; i < 6; i++) g.row(C + 9, C + 9 + i, 11 + i * 0 + hy + Math.floor(i / 3), i < 3 ? LEATHER[3] : LEATHER[1]);
      else for (let y = 11; y <= 20; y++) g.row(C - 1 - (y < 15 ? 1 : 0), C + (y < 15 ? 1 : 0), y + hy, y > 16 ? LEATHER[1] : LEATHER[3]);
    } else if (mask === 'gas') {
      for (let y = 6; y <= 15; y++) for (let x = fx0; x <= fx1; x++) g.set(x, y + hy, x >= fx1 - 1 ? GASMASK[1] : GASMASK[2]);
      for (const ex of eyes) {
        g.rect(ex, 8 + hy, ex + 2, 10 + hy, rgb('#5fd6ff'));
        glints.push([ex, 8 + hy, rgb('#d8f6ff')]);
      }
      if (side) g.rect(C + 7, 12 + hy, C + 9, 15 + hy, GASMASK[0]);
      else g.rect(C - 2, 12 + hy, C + 1, 16 + hy, GASMASK[0]), g.row(C - 1, C, 14 + hy, GASMASK[3]);
    } else if (mask === 'surgical') {
      for (let y = 11; y <= 16; y++) for (let x = fx0; x <= fx1; x++) g.set(x, y + hy, x >= fx1 - 1 ? rgb('#8ab4c8') : y % 2 ? rgb('#b4d8e8') : rgb('#c4e4f0'));
    }
  }

  g.outline();
  if (!mask && !hazmat) for (const [x, y] of catchLights) g.set(x, y, SHINE);
  for (const [x, y, c] of glints) g.set(x, y, c);
  for (const [x, y] of glassGlints) g.set(x, y, rgb('#cfe4f0'));
  return g.toBuffer();
}

export { TOP as TALL_HEADROOM };
