/**
 * Character sprites for the isometric renderer: 22×38 cells, three-quarter views turned to the
 * diagonals the isometric grid moves along, with real proportions (about 31 px from heel to
 * crown, under a 42 px ceiling), three-tone shading lit from the upper left, hue-shifted shadows,
 * a selective dark outline, and per-outfit detail: lab-coat lapels and pockets, jumpsuit zip and
 * belt, security vest with patch and radio, suit lapels, scrubs V-neck, ribbed sweater, uniform
 * buttons and epaulettes. Faces have eyes, brows by expression, nose shading and a mouth; ten hair
 * styles; facial hair; glasses, badge, clipboard, headset, cap, tie, stethoscope, wristband.
 *
 * Sheet: rows = facings (down, left, right, up), columns = stand, step A, step B, breathe, sit,
 * lie. "down" (+y) walks toward the lower left of the screen, so it shows the front turned left;
 * "right" (+x) the front turned right; "up" and "left" show the back.
 */
import type { CharacterAppearance, CharacterKind, Facing } from '@institute/shared';
import { shade } from '../art/palette';
import { PixelBuffer, rgb, type RGB } from '../art/pixelBuffer';

export const CW = 22;
export const CH = 38;
/** Feet sit on this row of the cell. */
export const FOOT_Y = 35;
export const ISO_FACINGS: Facing[] = ['down', 'left', 'right', 'up'];
export const POSE = { stand: 0, stepA: 1, stepB: 2, breathe: 3, sit: 4, lie: 5 } as const;
export const ISO_FRAMES = 6;

interface Look {
  skin: RGB[];
  hair: RGB[];
  top: RGB[];
  legs: RGB[];
  shoes: RGB;
  accent: RGB[];
  outline: RGB;
}

const ramp = (h: string, lo = -0.32, hi = 0.18): RGB[] => [rgb(shade(h, lo)), rgb(h), rgb(shade(h, hi))];

function lookOf(a: CharacterAppearance): Look {
  let top = a.clothingColor;
  let legs = a.clothingColor;
  switch (a.clothing) {
    case 'lab-coat':
      top = '#e8e4d6';
      legs = '#3a3a38';
      break;
    case 'security':
      legs = shade(a.clothingColor, -0.4);
      break;
    case 'suit':
      legs = shade(a.clothingColor, -0.1);
      break;
    case 'uniform':
      legs = shade(a.clothingColor, -0.22);
      break;
    case 'sweater':
      legs = '#4a4238';
      break;
    case 'scrubs':
      legs = a.clothingColor;
      break;
  }
  return {
    skin: ramp(a.skinTone, -0.26, 0.14),
    hair: ramp(a.hairColor, -0.4, 0.3),
    top: ramp(top, -0.3, 0.16),
    legs: ramp(legs, -0.32, 0.12),
    shoes: rgb(a.clothing === 'scrubs' ? '#d8d4c6' : '#1e1c19'),
    accent: ramp(a.accentColor, -0.3, 0.2),
    outline: rgb('#141a24'),
  };
}

type Side = 'front' | 'back';

/**
 * Draw one figure turned to the left (front) or up-right (back) into buf at cell (ox, oy). The
 * right-hand facings are mirrored copies.
 */
function figure(buf: PixelBuffer, ox: number, oy: number, a: CharacterAppearance, kind: CharacterKind, side: Side, pose: number): void {
  const L = lookOf(a);
  const px = (x: number, y: number, c: RGB) => buf.set(ox + x, oy + y, c);
  const rect = (x: number, y: number, w: number, h: number, c: RGB) => {
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) px(x + xx, y + yy, c);
  };
  const front = side === 'front';
  if (pose === POSE.lie) return lying(buf, ox, oy, a, L, kind);
  const sit = pose === POSE.sit;
  const bob = pose === POSE.stepA || pose === POSE.stepB ? -1 : 0;
  const breathe = pose === POSE.breathe ? -1 : 0;
  const base = sit ? 5 : 0; // the whole upper body drops when seated
  const Y = (y: number) => y + bob + base;

  // ---- legs (front three-quarter: the near leg is the viewer's left)
  const stride = pose === POSE.stepA ? 1 : pose === POSE.stepB ? -1 : 0;
  if (sit) {
    // Thighs forward toward the viewer's left, shins down, shoes forward.
    rect(6, Y(23), 4, 3, L.legs[1]);
    rect(3, Y(24), 4, 3, L.legs[2]);
    rect(10, Y(23), 3, 3, L.legs[0]);
    rect(3, Y(27), 3, 3, L.legs[1]);
    rect(7, Y(26), 3, 3, L.legs[0]);
    rect(2, Y(30), 4, 1, L.shoes);
    rect(6, Y(29), 4, 1, L.shoes);
  } else {
    const nearX = 7 - stride;
    const farX = 11 + stride;
    rect(farX, 24, 3, 10, L.legs[0]);
    rect(farX, 34, 4, 1, L.shoes);
    rect(nearX, 24, 3, 10 + (stride < 0 ? -1 : 0), L.legs[1]);
    px(nearX, 24, L.legs[2]);
    for (let y = 25; y < 33; y++) px(nearX, y, L.legs[2]);
    rect(nearX - (front ? 1 : 0), 34 + (stride < 0 ? -1 : 0), 4, 1, L.shoes);
    // trouser hem and crease
    px(nearX + 1, 30, L.legs[0]);
  }

  // ---- torso
  const ty = Y(14) + breathe;
  const coat = a.clothing === 'lab-coat';
  // shoulders 11 wide, waist 9
  rect(5, ty + 1, 12, 9, L.top[1]);
  rect(6, ty, 10, 1, L.top[1]);
  rect(5, ty + 1, 2, 9, L.top[2]); // lit left
  rect(15, ty + 1, 2, 9, L.top[0]); // shade right
  rect(6, ty + 9, 10, 1, L.top[0]);
  if (coat) {
    // Long coat to mid-thigh, open at the front.
    rect(5, ty + 10, 12, 5, L.top[1]);
    rect(5, ty + 10, 2, 5, L.top[2]);
    rect(15, ty + 10, 2, 5, L.top[0]);
    if (front) {
      for (let y = ty + 2; y < ty + 15; y++) px(9, y, L.top[0]);
      rect(10, ty + 3, 2, 7, rgb(shade(a.clothingColor, 0)));
      px(7, ty + 11, L.top[0]);
      rect(6, ty + 11, 3, 1, L.top[0]); // pocket
      rect(12, ty + 4, 2, 1, L.top[0]); // breast pocket
      px(12, ty + 3, rgb('#3a5a8a')); // pen
    } else for (let y = ty + 9; y < ty + 15; y++) px(11, y, L.top[0]); // vent
  } else if (front) {
    switch (a.clothing) {
      case 'jumpsuit':
        for (let y = ty + 1; y < ty + 9; y++) px(10, y, L.top[0]);
        rect(5, ty + 8, 12, 1, rgb('#2a2622'));
        px(10, ty + 8, rgb('#b8a060'));
        rect(13, ty + 3, 2, 2, L.top[0]);
        break;
      case 'security':
        rect(7, ty + 1, 8, 8, L.accent[0]); // vest
        rect(7, ty + 1, 1, 8, L.accent[1]);
        rect(12, ty + 2, 2, 2, rgb('#c8a24a')); // patch
        rect(7, ty + 3, 2, 3, rgb('#1a1a18')); // radio
        px(7, ty + 2, rgb('#3a3a36'));
        rect(5, ty + 8, 12, 1, rgb('#1a1a18'));
        break;
      case 'suit':
        rect(9, ty + 1, 3, 4, rgb('#e8e6dc')); // shirt
        px(8, ty + 1, L.top[0]);
        px(12, ty + 1, L.top[0]);
        for (let y = ty + 2; y < ty + 9; y++) px(9 + ((y - ty) > 5 ? 1 : 0), y, L.top[0]);
        px(13, ty + 6, rgb('#c8a24a'));
        break;
      case 'scrubs':
        px(9, ty + 1, L.skin[1]);
        px(10, ty + 2, L.skin[1]);
        px(11, ty + 1, L.skin[1]);
        rect(12, ty + 4, 3, 2, L.top[0]);
        break;
      case 'sweater':
        rect(8, ty, 5, 2, L.top[2]); // roll collar
        for (let y = ty + 2; y < ty + 9; y++) if (y % 2) for (let x = 6; x < 15; x += 2) px(x, y, L.top[0]);
        rect(5, ty + 9, 12, 1, L.top[0]);
        break;
      case 'uniform':
        for (let y = ty + 2; y < ty + 9; y += 2) px(10, y, rgb('#c8a24a'));
        rect(5, ty + 1, 3, 1, rgb('#c8a24a'));
        rect(14, ty + 1, 3, 1, rgb('#a8822a'));
        rect(5, ty + 8, 12, 1, rgb('#2a2622'));
        break;
    }
  } else {
    // Back: a seam and the collar.
    for (let y = ty + 2; y < ty + 9; y++) px(11, y, L.top[0]);
    if (a.clothing === 'security') rect(7, ty + 2, 8, 6, L.accent[0]);
  }

  // ---- arms (swing opposite the legs)
  const swing = -stride;
  const armY = ty + 1;
  const armLen = sit ? 7 : 9;
  // far arm (right side of the figure)
  rect(16, armY + 1 + Math.max(0, -swing), 2, armLen, L.top[0]);
  rect(16, armY + 1 + armLen + Math.max(0, -swing), 2, 2, L.skin[0]);
  // near arm
  rect(3, armY + 1 + Math.max(0, swing), 2, armLen, L.top[2]);
  px(4, armY + 1 + Math.max(0, swing), L.top[1]);
  rect(3, armY + 1 + armLen + Math.max(0, swing), 2, 2, L.skin[1]);
  if (a.accessories.includes('wristband')) rect(3, armY + armLen + Math.max(0, swing), 2, 1, L.accent[1]);
  if (a.accessories.includes('clipboard') && front && !sit) {
    rect(1, armY + 6, 4, 6, rgb('#8a6a3c'));
    rect(2, armY + 7, 2, 4, rgb('#e8e4d4'));
    px(2, armY + 6, rgb('#c8c8c0'));
  }

  // ---- neck and head
  const hy = Y(3) + breathe;
  rect(9, hy + 10, 4, 2, L.skin[0]);
  // head 10 wide × 11 tall, rounded
  const head = (x: number, y: number) => {
    const dx = x - 10.5;
    const dy = y - 5.2;
    return (dx * dx) / 26 + (dy * dy) / 33 <= 1;
  };
  for (let y = 0; y < 11; y++)
    for (let x = 5; x < 17; x++) {
      if (!head(x, y)) continue;
      const lit = x < 9 && y < 7;
      const dark = x > 14 || y > 9;
      px(x, hy + y, lit ? L.skin[2] : dark ? L.skin[0] : L.skin[1]);
    }
  if (front) {
    // Face turned to the viewer's left: features sit left of centre.
    const fy = hy + 5;
    const brow = a.face === 'stern' || a.face === 'sharp' ? 1 : 0;
    const eye = rgb('#1c1a1c');
    const white = rgb('#f0ece0');
    px(7, fy, white);
    px(8, fy, eye);
    px(11, fy, white);
    px(12, fy, eye);
    const browC = L.hair[0];
    px(7, fy - 2 + (a.face === 'soft' ? -1 : 0), browC);
    px(8, fy - 2 + brow, browC);
    px(11, fy - 2 + brow, browC);
    px(12, fy - 2 + (a.face === 'soft' ? -1 : 0), browC);
    if (a.face === 'tired') {
      px(7, fy + 1, L.skin[0]);
      px(12, fy + 1, L.skin[0]);
    }
    // nose and mouth
    px(9, fy + 2, L.skin[0]);
    px(8, fy + 2, L.skin[2]);
    const m = a.face === 'stern' ? rgb(shade(a.skinTone, -0.45)) : rgb('#8a4a3e');
    px(9, fy + 4, m);
    px(10, fy + 4, m);
    if (a.face === 'soft') px(11, fy + 3, m);
    // ear on the far side
    px(15, fy, L.skin[0]);
    px(15, fy + 1, L.skin[0]);
    // facial hair
    const fh = L.hair[0];
    if (a.facialHair === 'mustache') rect(8, fy + 3, 4, 1, fh);
    if (a.facialHair === 'beard') {
      rect(7, fy + 3, 7, 3, fh);
      px(9, fy + 4, m);
      px(10, fy + 4, m);
      rect(8, fy + 6, 5, 1, fh);
    }
    if (a.facialHair === 'goatee') rect(9, fy + 5, 2, 2, fh);
    if (a.facialHair === 'stubble') for (let x = 7; x < 14; x += 2) px(x, fy + 4 + (x % 4 ? 1 : 0), rgb(shade(a.skinTone, -0.18)));
    if (a.accessories.includes('glasses')) {
      const g = rgb('#2a2a2a');
      rect(6, fy - 1, 4, 1, g);
      rect(10, fy - 1, 4, 1, g);
      px(6, fy, g);
      px(9, fy, g);
      px(10, fy, g);
      px(13, fy, g);
      px(7, fy, rgb('#c8e0f0'));
      px(11, fy, rgb('#c8e0f0'));
    }
  }
  hair(px, rect, hy, a, L, front);
  if (a.accessories.includes('cap')) {
    rect(5, hy - 1, 12, 3, L.accent[1]);
    rect(5, hy - 1, 3, 3, L.accent[2]);
    if (front) rect(3, hy + 2, 6, 1, L.accent[0]);
  }
  if (a.accessories.includes('headset')) {
    rect(5, hy - 1, 12, 1, rgb('#2a2a2a'));
    rect(15, hy + 4, 2, 3, rgb('#2a2a2a'));
    if (front) rect(11, hy + 8, 4, 1, rgb('#2a2a2a'));
  }

  // ---- details on the chest (drawn last so they sit on top)
  if (front) {
    if (a.accessories.includes('tie') && a.clothing !== 'jumpsuit') {
      rect(10, ty + 1, 1, 6, L.accent[1]);
      px(10, ty + 1, L.accent[2]);
      px(10, ty + 7, L.accent[0]);
    }
    if (a.accessories.includes('badge') || kind === 'staff' || kind === 'director') {
      rect(13, ty + 2, 2, 3, rgb('#e8e4d8'));
      px(13, ty + 2, kind === 'director' ? rgb('#e6c66a') : L.accent[1]);
    }
    if (a.accessories.includes('stethoscope')) {
      px(7, ty + 1, rgb('#2a2a2a'));
      for (let y = ty + 1; y < ty + 6; y++) px(7 + ((y - ty) >> 2), y, rgb('#2a2a2a'));
      px(9, ty + 6, rgb('#c8c8c0'));
    }
  }
  if (kind === 'subject' && front && !coat) {
    // Subject number tag on the chest.
    rect(12, ty + 2, 3, 2, rgb('#e8e4d8'));
    px(13, ty + 2, rgb('#2a2a2a'));
  }
}

function hair(px: (x: number, y: number, c: RGB) => void, rect: (x: number, y: number, w: number, h: number, c: RGB) => void, hy: number, a: CharacterAppearance, L: Look, front: boolean): void {
  const [d, m, l] = L.hair;
  const cap = (rows: number, wide = 0) => {
    // Hair over the crown: rounded, lit on the upper left.
    for (let y = -1; y < rows; y++)
      for (let x = 5 - wide; x < 17 + wide; x++) {
        const dx = x - 10.5;
        const dy = y - 4;
        if ((dx * dx) / (30 + wide * 6) + (dy * dy) / 26 > 1) continue;
        px(x, hy + y, x < 9 && y < 2 ? l : x > 14 ? d : m);
      }
  };
  switch (a.hairStyle) {
    case 'bald':
      px(8, hy + 1, rgb('#ffffff'));
      if (!front) rect(6, hy + 6, 10, 2, d);
      return;
    case 'crew':
      cap(2);
      break;
    case 'short':
    case 'side-part':
      cap(3);
      if (front) {
        rect(13, hy + 2, 3, 3, m);
        if (a.hairStyle === 'side-part') {
          px(8, hy, d);
          rect(5, hy + 1, 3, 2, l);
        }
      }
      break;
    case 'pompadour':
      cap(3);
      rect(6, hy - 2, 7, 2, m);
      rect(6, hy - 2, 3, 1, l);
      break;
    case 'curly':
      cap(4, 1);
      for (let i = 0; i < 9; i++) px(5 + ((i * 3) % 12), hy - 1 + ((i * 5) % 4), i % 2 ? l : d);
      break;
    case 'bob':
    case 'long':
    case 'ponytail':
    case 'bun':
      cap(3);
      if (a.hairStyle === 'bob' || a.hairStyle === 'long') {
        const len = a.hairStyle === 'long' ? 12 : 8;
        rect(15, hy + 2, 2, len, d);
        rect(5, hy + 2, 1, len - 2, m);
        if (!front) rect(6, hy + 2, 10, len, m);
      }
      if (a.hairStyle === 'ponytail') {
        rect(16, hy + 3, 2, 7, d);
        px(17, hy + 2, m);
      }
      if (a.hairStyle === 'bun') {
        rect(12, hy - 3, 4, 3, m);
        px(12, hy - 3, l);
      }
      break;
  }
  if (!front) rect(6, hy + 2, 10, 6, m);
}

/** Lying on the back, head to the viewer's left, under a blanket (for sleep). */
function lying(buf: PixelBuffer, ox: number, oy: number, a: CharacterAppearance, L: Look, kind: CharacterKind): void {
  void kind;
  const px = (x: number, y: number, c: RGB) => buf.set(ox + x, oy + y, c);
  const y0 = 26;
  // head
  for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if ((x - 2.5) ** 2 / 7 + (y - 2.5) ** 2 / 7 <= 1) px(1 + x, y0 + y, y < 2 ? L.hair[1] : L.skin[1]);
  px(4, y0 + 3, rgb('#1c1a1c'));
  // blanket over the body
  const bl = ramp(a.accentColor, -0.35, 0.15);
  for (let x = 6; x < 21; x++)
    for (let y = 0; y < 6; y++) {
      if (y === 0 && (x === 6 || x === 20)) continue;
      px(x, y0 + y, y === 0 ? bl[2] : y > 4 ? bl[0] : (x + y) % 6 === 0 ? bl[0] : bl[1]);
    }
  for (let x = 6; x < 10; x++) px(x, y0 + 1, L.top[2]);
}

/** Selective outline: dark navy where a pixel borders empty space below or to the side. */
function outlineCell(buf: PixelBuffer, ox: number, oy: number, col: RGB): void {
  const d = buf.data;
  const W = buf.w;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < CW && y < CH && d[((oy + y) * W + ox + x) * 4 + 3] > 0;
  const add: [number, number][] = [];
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) if (!solid(x, y) && (solid(x + 1, y) || solid(x - 1, y) || solid(x, y + 1) || solid(x, y - 1))) add.push([x, y]);
  for (const [x, y] of add) buf.set(ox + x, oy + y, col);
}

function mirrorCell(buf: PixelBuffer, sx: number, sy: number, dx: number, dy: number): void {
  const d = buf.data;
  const W = buf.w;
  for (let y = 0; y < CH; y++)
    for (let x = 0; x < CW; x++) {
      const i = ((sy + y) * W + sx + x) * 4;
      const j = ((dy + y) * W + dx + (CW - 1 - x)) * 4;
      d[j] = d[i];
      d[j + 1] = d[i + 1];
      d[j + 2] = d[i + 2];
      d[j + 3] = d[i + 3];
    }
}

/** A whole sheet: 6 poses × 4 facings. */
export function drawIsoCharacterSheet(a: CharacterAppearance, kind: CharacterKind): HTMLCanvasElement {
  const buf = new PixelBuffer(CW * ISO_FRAMES, CH * ISO_FACINGS.length);
  const outline = rgb('#141a24');
  const rowOf = (f: Facing) => ISO_FACINGS.indexOf(f) * CH;
  for (let p = 0; p < ISO_FRAMES; p++) {
    // down: front turned left; up: back turned right (drawn as back, then mirrored for left).
    figure(buf, p * CW, rowOf('down'), a, kind, 'front', p);
    outlineCell(buf, p * CW, rowOf('down'), outline);
    figure(buf, p * CW, rowOf('left'), a, kind, 'back', p);
    outlineCell(buf, p * CW, rowOf('left'), outline);
    mirrorCell(buf, p * CW, rowOf('down'), p * CW, rowOf('right'));
    mirrorCell(buf, p * CW, rowOf('left'), p * CW, rowOf('up'));
  }
  const c = document.createElement('canvas');
  c.width = buf.w;
  c.height = buf.h;
  buf.flush(c.getContext('2d')!);
  return c;
}

/** One frame scaled up, for previews (the character creator). */
export function characterPreview(a: CharacterAppearance, kind: CharacterKind, facing: Facing = 'down', pose = 0, scale = 4): string {
  const sheet = drawIsoCharacterSheet(a, kind);
  const c = document.createElement('canvas');
  c.width = CW * scale;
  c.height = CH * scale;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sheet, pose * CW, ISO_FACINGS.indexOf(facing) * CH, CW, CH, 0, 0, c.width, c.height);
  return c.toDataURL();
}
