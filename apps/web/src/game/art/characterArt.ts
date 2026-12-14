/**
 * Procedural pixel art for characters, drawn from their appearance settings. Every appearance
 * change produces a new sprite sheet and portrait. If an appearance has a spriteUrl/portraitUrl
 * (finished art), the renderer uses that instead (see assets/manifest.ts).
 *
 * Style: chibi 3/4 proportions on a 16x24 cell, three-tone shading lit from the upper left,
 * hue-shifted shadows, and a dark selective outline so people read clearly on any floor.
 */
import type { CharacterAppearance, CharacterKind, Facing } from '@institute/shared';
import { mix, shade } from './palette';
import { CW as ISO_CW, drawIsoCharacterSheet, PEOPLE_SHEETS } from '../iso/isoCharacters';
import { sprite } from '../licensed';

export const SPRITE_W = 16;
export const SPRITE_H = 24;
export const FACINGS: Facing[] = ['down', 'left', 'right', 'up'];
export const FRAMES_PER_FACING = 3; // stand, step A, step B

type Ctx = CanvasRenderingContext2D;

interface Look {
  skin: string;
  skinL: string;
  skinD: string;
  hair: string;
  hairL: string;
  hairD: string;
  top: string;
  topL: string;
  topD: string;
  legs: string;
  legsD: string;
  shoes: string;
  coat: boolean;
}

function lookOf(a: CharacterAppearance): Look {
  let top = a.clothingColor;
  let legs = a.clothingColor;
  let coat = false;
  switch (a.clothing) {
    case 'lab-coat':
      top = '#e4dfd0';
      legs = '#3a3a36';
      coat = true;
      break;
    case 'security':
      legs = shade(a.clothingColor, -0.38);
      break;
    case 'suit':
      legs = shade(a.clothingColor, -0.12);
      break;
    case 'uniform':
      legs = shade(a.clothingColor, -0.25);
      break;
    case 'sweater':
      legs = '#46403a';
      break;
  }
  return {
    skin: a.skinTone,
    skinL: shade(a.skinTone, 0.14),
    skinD: shade(a.skinTone, -0.24),
    hair: a.hairColor,
    hairL: shade(a.hairColor, 0.28),
    hairD: shade(a.hairColor, -0.35),
    top,
    topL: shade(top, 0.16),
    topD: shade(top, -0.3),
    legs,
    legsD: shade(legs, -0.3),
    shoes: a.clothing === 'scrubs' ? '#d8d4c6' : '#1e1c19',
    coat,
  };
}

/** Draw one frame, facing down, up or right, into a 16x24 context at (0,0). */
function drawBody(ctx: Ctx, a: CharacterAppearance, kind: CharacterKind, facing: 'down' | 'up' | 'right', step: number) {
  const L = lookOf(a);
  const P = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  const side = facing === 'right';
  const back = facing === 'up';
  const stride = step === 1 ? 1 : step === 2 ? -1 : 0;
  const lift = step === 0 ? 0 : 0;

  // ---- Legs and shoes
  if (side) {
    // Front leg and back leg separate on a stride.
    const fx = 7 + stride;
    const bx = 7 - stride;
    P(bx, 16, 3, 5, L.legsD);
    P(bx, 21, 3, 1, L.shoes);
    P(fx, 16, 3, 5, L.legs);
    P(fx, 21, 4, 1, L.shoes);
  } else {
    const l = step === 1 ? -1 : 0;
    const r = step === 2 ? -1 : 0;
    P(5, 16, 3, 5 + l, L.legs);
    P(8, 16, 3, 5 + r, L.legsD);
    P(5, 16, 1, 5 + l, shade(L.legs, 0.12));
    P(5, 21 + l, 3, 1, L.shoes);
    P(8, 21 + r, 3, 1, L.shoes);
    P(7, 16, 1, 3, L.legsD);
  }

  // ---- Torso
  const ty = 9 + lift;
  if (side) {
    P(5, ty + 1, 6, 6, L.top);
    P(5, ty + 1, 2, 6, L.topL);
    P(10, ty + 1, 1, 6, L.topD);
    P(5, ty + 6, 6, 1, L.topD);
    if (L.coat) P(5, ty + 7, 6, 3, L.top), P(10, ty + 7, 1, 3, L.topD), P(5, ty + 9, 6, 1, L.topD);
  } else {
    P(4, ty + 1, 8, 6, L.top);
    P(5, ty, 6, 1, L.top);
    P(4, ty + 1, 2, 6, L.topL);
    P(11, ty + 1, 1, 6, L.topD);
    P(4, ty + 6, 8, 1, L.topD);
    if (L.coat) {
      P(4, ty + 7, 8, 3, L.top);
      P(11, ty + 7, 1, 3, L.topD);
      P(4, ty + 9, 8, 1, L.topD);
      if (!back) {
        // Open coat: shirt and lapels.
        P(7, ty, 2, 4, a.clothingColor === '#ffffff' ? '#c9d3d8' : shade(a.clothingColor, 0.1));
        P(6, ty, 1, 3, L.topD);
        P(9, ty, 1, 3, L.topD);
        P(7, ty + 4, 2, 6, shade(L.top, -0.1));
        P(5, ty + 5, 2, 1, L.topD);
      } else P(7, ty + 2, 1, 8, L.topD);
    }
  }

  // Clothing details on the chest.
  if (!back && !side) {
    switch (a.clothing) {
      case 'jumpsuit':
        P(7, ty, 1, 7, L.topD);
        P(9, ty + 2, 2, 2, a.accentColor);
        break;
      case 'scrubs':
        P(6, ty, 4, 1, L.skinD);
        P(7, ty + 1, 2, 1, L.skinD);
        P(9, ty + 3, 2, 2, L.topD);
        break;
      case 'security':
      case 'uniform':
        P(4, ty + 5, 8, 1, '#24211c');
        P(7, ty + 5, 2, 1, '#c9a23a');
        P(7, ty, 2, 4, L.topD);
        if (a.clothing === 'uniform') P(4, ty + 1, 2, 1, a.accentColor), P(10, ty + 1, 2, 1, a.accentColor);
        else P(5, ty + 2, 1, 2, a.accentColor);
        break;
      case 'suit':
        P(7, ty, 2, 4, '#ece8de');
        P(6, ty, 1, 4, L.topD);
        P(9, ty, 1, 4, L.topD);
        break;
      case 'sweater':
        P(6, ty, 4, 1, L.topD);
        P(4, ty + 6, 8, 1, shade(L.top, -0.18));
        for (let x = 5; x < 11; x += 2) P(x, ty + 6, 1, 1, L.topD);
        break;
    }
    if (a.accessories.includes('tie') || a.clothing === 'suit') P(7, ty + 1, 2, a.clothing === 'suit' ? 3 : 4, a.accentColor), P(7, ty + 1, 1, 1, shade(a.accentColor, 0.3));
    if (a.accessories.includes('badge')) P(10, ty + 2, 1, 2, '#e6c66a');
    if (a.accessories.includes('stethoscope')) P(5, ty, 1, 4, '#262626'), P(10, ty, 1, 4, '#262626'), P(6, ty + 3, 1, 1, '#9aa2a8');
    if (kind === 'director') P(5, ty + 2, 1, 1, '#e6c66a');
  }
  if (back && (a.clothing === 'security' || a.clothing === 'uniform')) P(4, ty + 5, 8, 1, '#24211c');
  if (side && (a.clothing === 'security' || a.clothing === 'uniform')) P(5, ty + 5, 6, 1, '#24211c');

  // ---- Arms
  const sw = stride;
  if (side) {
    P(7 - sw, ty + 1, 2, 5, L.topD);
    P(7 - sw, ty + 1, 1, 5, L.top);
    P(7 - sw, ty + 6, 2, 1, L.skin);
  } else {
    P(3, ty + 1 + (step === 1 ? 1 : 0), 1, 5, L.top);
    P(12, ty + 1 + (step === 2 ? 1 : 0), 1, 5, L.topD);
    P(3, ty + 6 + (step === 1 ? 1 : 0), 1, 1, L.skin);
    P(12, ty + 6 + (step === 2 ? 1 : 0), 1, 1, L.skinD);
  }
  if (a.accessories.includes('wristband') && !side) P(3, ty + 5, 1, 1, '#d84a3a');
  if (a.accessories.includes('clipboard') && !back) {
    const cx = side ? 9 : 11;
    P(cx, ty + 3, 4, 5, '#7a5a34');
    P(cx + 1, ty + 4, 2, 3, '#ece6d4');
    P(cx + 1, ty + 3, 2, 1, '#9aa2a8');
  }

  // ---- Head
  const hx = side ? 5 : 4;
  const hw = side ? 7 : 8;
  P(hx, 2, hw, 7, L.skin);
  P(hx, 2, 2, 6, L.skinL);
  P(hx + hw - 1, 3, 1, 5, L.skinD);
  P(hx + 1, 8, hw - 2, 1, L.skinD);
  P(7, 9, 2, 1, L.skinD); // neck
  if (side) P(hx + hw, 5, 1, 2, L.skin); // nose

  // ---- Face
  if (!back) {
    const eye = '#17130f';
    const ey = 5;
    if (side) {
      P(hx + 5, ey, 1, 2, eye);
      if (a.face === 'stern' || a.face === 'sharp') P(hx + 4, ey - 1, 2, 1, L.hairD);
      if (a.facialHair === 'beard') P(hx + 2, 6, 5, 3, L.hairD);
      else if (a.facialHair === 'mustache' || a.facialHair === 'goatee') P(hx + 5, 7, 2, 1, L.hairD);
      if (a.facialHair === 'goatee') P(hx + 5, 8, 1, 1, L.hairD);
      if (a.facialHair === 'stubble') P(hx + 3, 7, 4, 2, shade(L.skin, -0.28));
    } else {
      P(hx + 2, ey, 1, 2, eye);
      P(hx + 5, ey, 1, 2, eye);
      P(hx + 2, ey, 1, 1, '#3a3430');
      P(hx + 5, ey, 1, 1, '#3a3430');
      if (a.face === 'stern' || a.face === 'sharp') P(hx + 1, ey - 1, 2, 1, L.hairD), P(hx + 5, ey - 1, 2, 1, L.hairD);
      if (a.face === 'tired') P(hx + 2, ey + 2, 1, 1, L.skinD), P(hx + 5, ey + 2, 1, 1, L.skinD);
      if (a.face === 'soft') P(hx + 1, ey + 2, 1, 1, mix(L.skin, '#d8705a', 0.35)), P(hx + 6, ey + 2, 1, 1, mix(L.skin, '#d8705a', 0.35));
      P(hx + 3, 7, 2, 1, a.face === 'stern' ? L.skinD : shade(L.skin, -0.15));
      if (a.facialHair === 'beard') P(hx + 1, 6, 6, 3, L.hairD), P(hx + 3, 7, 2, 1, shade(L.skin, -0.2));
      if (a.facialHair === 'mustache' || a.facialHair === 'goatee') P(hx + 2, 7, 4, 1, L.hairD);
      if (a.facialHair === 'goatee') P(hx + 3, 8, 2, 1, L.hairD);
      if (a.facialHair === 'stubble') P(hx + 1, 7, 6, 2, shade(L.skin, -0.26)), P(hx + 3, 7, 2, 1, L.skinD);
    }
    if (a.accessories.includes('glasses')) {
      const g = '#cfd6d8';
      if (side) P(hx + 4, ey, 3, 1, g), P(hx + 4, ey + 1, 1, 1, '#6d7478');
      else P(hx + 1, ey, 3, 1, g), P(hx + 4, ey, 3, 1, g), P(hx + 1, ey + 1, 1, 1, '#6d7478'), P(hx + 6, ey + 1, 1, 1, '#6d7478');
    }
  }

  // ---- Hair
  const hs = a.hairStyle;
  if (hs !== 'bald') {
    const H = L.hair;
    if (back) {
      P(hx, 1, hw, 7, H);
      P(hx + 1, 1, 3, 1, L.hairL);
      P(hx, 7, hw, 1, L.hairD);
      if (hs === 'long') P(hx, 7, hw, 5, H), P(hx, 11, hw, 1, L.hairD);
      if (hs === 'bob') P(hx, 7, hw, 2, H);
      if (hs === 'ponytail') P(7, 7, 2, 5, H), P(7, 11, 2, 1, L.hairD);
      if (hs === 'bun') P(6, 0, 4, 2, L.hairD), P(6, 0, 2, 1, H);
      if (hs === 'crew') P(hx, 5, hw, 3, mix(H, L.skin, 0.45)), P(hx, 7, hw, 1, mix(L.hairD, L.skinD, 0.5));
    } else if (side) {
      // Hair covers the crown and the back (left) of the head.
      const top = hs === 'crew' ? 2 : hs === 'pompadour' ? 0 : 1;
      P(hx, top, hw, 3 - top, H);
      P(hx, 2, 3, hs === 'crew' ? 3 : 5, H);
      P(hx + 1, top, 4, 1, L.hairL);
      if (hs === 'pompadour') P(hx + 2, 0, hw - 1, 2, H), P(hx + 3, 0, 3, 1, L.hairL);
      if (hs === 'long') P(hx, 4, 3, 8, H), P(hx, 11, 3, 1, L.hairD);
      if (hs === 'bob') P(hx, 4, 4, 5, H), P(hx, 8, 4, 1, L.hairD);
      if (hs === 'ponytail') P(hx - 2, 4, 2, 5, H), P(hx - 2, 8, 2, 1, L.hairD);
      if (hs === 'bun') P(hx - 1, 1, 3, 3, L.hairD), P(hx - 1, 1, 2, 1, H);
      if (hs === 'curly') P(hx - 1, 1, hw, 4, H), P(hx, 0, hw - 2, 1, H), P(hx + 1, 1, 1, 1, L.hairL), P(hx + 4, 2, 1, 1, L.hairD);
      P(hx + 3, 4, 1, 2, L.hairD); // sideburn / ear shadow
    } else {
      const top = hs === 'crew' ? 2 : hs === 'pompadour' ? 0 : 1;
      P(hx, top, hw, 4 - top, H);
      P(hx - (hs === 'crew' ? 0 : 0), 2, 1, 3, H);
      P(hx + hw - 1, 2, 1, 3, H);
      P(hx + 1, top, 3, 1, L.hairL);
      P(hx, 4, hw, 1, L.hairD);
      P(hx + 1, 4, hw - 2, 1, H);
      switch (hs) {
        case 'side-part':
          P(hx + 2, 1, 1, 2, L.hairD);
          P(hx + 3, 4, 3, 1, H);
          break;
        case 'pompadour':
          P(hx + 1, 0, hw - 2, 2, H);
          P(hx + 2, 0, 3, 1, L.hairL);
          break;
        case 'curly':
          P(hx - 1, 1, hw + 2, 3, H);
          P(hx - 1, 4, 1, 3, H);
          P(hx + hw, 4, 1, 3, H);
          for (let i = 0; i < hw; i += 2) P(hx + i, 1, 1, 1, L.hairL), P(hx + i + 1, 3, 1, 1, L.hairD);
          break;
        case 'long':
          P(hx - 1, 2, 1, 9, H);
          P(hx + hw, 2, 1, 9, H);
          P(hx - 1, 10, 1, 1, L.hairD);
          P(hx + hw, 10, 1, 1, L.hairD);
          break;
        case 'bob':
          P(hx - 1, 2, 1, 6, H);
          P(hx + hw, 2, 1, 6, H);
          P(hx - 1, 7, 2, 1, L.hairD);
          P(hx + hw - 1, 7, 2, 1, L.hairD);
          break;
        case 'bun':
          P(6, 0, 4, 1, L.hairD);
          break;
        case 'ponytail':
          P(hx + hw, 3, 1, 3, L.hairD);
          break;
        case 'crew':
          P(hx, 2, hw, 1, H);
          break;
      }
    }
  }
  if (a.accessories.includes('cap')) {
    const c = shade(a.clothingColor, -0.18);
    P(hx, 1, hw, 2, c);
    P(hx + 1, 1, hw - 3, 1, shade(c, 0.2));
    if (facing === 'down') P(hx, 3, hw, 1, shade(c, -0.4));
    if (side) P(hx + hw - 1, 3, 3, 1, shade(c, -0.4));
    P(7, 1, 2, 1, '#c9a23a');
  }
  if (a.accessories.includes('headset')) {
    if (side) P(hx + 2, 4, 2, 3, '#222'), P(hx + 4, 7, 3, 1, '#444');
    else if (!back) P(hx - 1, 4, 1, 3, '#222'), P(hx + hw, 4, 1, 3, '#222'), P(hx + 1, 7, 2, 1, '#444');
    else P(hx - 1, 4, 1, 3, '#222'), P(hx + hw, 4, 1, 3, '#222');
  }
}

/**
 * Add a dark outline around the opaque silhouette of a 16x24 cell, darker at the bottom and lighter
 * along the top-left where the lamp light catches it.
 */
function outline(ctx: Ctx) {
  const img = ctx.getImageData(0, 0, SPRITE_W, SPRITE_H);
  const d = img.data;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < SPRITE_W && y < SPRITE_H && d[(y * SPRITE_W + x) * 4 + 3] > 200;
  const out = new Uint8ClampedArray(d);
  for (let y = 0; y < SPRITE_H; y++)
    for (let x = 0; x < SPRITE_W; x++) {
      if (solid(x, y)) continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) {
        const i = (y * SPRITE_W + x) * 4;
        // Sample a neighbour's colour and push it very dark for a selective (coloured) outline.
        const nx = solid(x - 1, y) ? x - 1 : solid(x + 1, y) ? x + 1 : x;
        const ny = solid(x, y - 1) ? y - 1 : solid(x, y + 1) ? y + 1 : y;
        const j = (ny * SPRITE_W + nx) * 4;
        // Deep navy outline, faintly tinted by what it wraps (the reference style).
        out[i] = d[j] * 0.14 + 12;
        out[i + 1] = d[j + 1] * 0.16 + 20;
        out[i + 2] = d[j + 2] * 0.2 + 38;
        out[i + 3] = 255;
      }
    }
  img.data.set(out);
  ctx.putImageData(img, 0, 0);
}

function drawFrame(target: Ctx, ox: number, oy: number, a: CharacterAppearance, kind: CharacterKind, facing: Facing, step: number) {
  const cell = document.createElement('canvas');
  cell.width = SPRITE_W;
  cell.height = SPRITE_H;
  const c = cell.getContext('2d', { willReadFrequently: true })!;
  const f = facing === 'left' ? 'right' : facing;
  drawBody(c, a, kind, f, step);
  outline(c);
  // Ground shadow under the feet.
  target.fillStyle = 'rgba(0,0,0,0.38)';
  target.fillRect(ox + 4, oy + 22, 8, 2);
  target.fillRect(ox + 3, oy + 22, 10, 1);
  if (facing === 'left') {
    target.save();
    target.translate(ox + SPRITE_W, oy);
    target.scale(-1, 1);
    target.drawImage(cell, 0, 0);
    target.restore();
  } else target.drawImage(cell, ox, oy);
}

/** A sprite sheet: rows = facings (down, left, right, up), columns = frames. */
export function drawCharacterSheet(a: CharacterAppearance, kind: CharacterKind): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = SPRITE_W * FRAMES_PER_FACING;
  c.height = SPRITE_H * FACINGS.length;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  FACINGS.forEach((f, row) => {
    for (let col = 0; col < FRAMES_PER_FACING; col++) drawFrame(ctx, col * SPRITE_W, row * SPRITE_H, a, kind, f, col);
  });
  return c;
}

/**
 * A head-and-shoulders portrait: the sprite's head and chest framed on a lit, scanlined backdrop
 * like a security-file photo, scaled up with nearest-neighbour.
 */
/** Security-file portrait: head and shoulders from the character sprite, on a lit backdrop. */
export function drawPortrait(a: CharacterAppearance, kind: CharacterKind, scale = 2): HTMLCanvasElement {
  const S = 40;
  const base = document.createElement('canvas');
  base.width = S;
  base.height = S;
  const b = base.getContext('2d')!;
  const bg = kind === 'director' ? '#2b2416' : kind === 'staff' ? '#1c2420' : '#1d1f1a';
  b.fillStyle = bg;
  b.fillRect(0, 0, S, S);
  b.fillStyle = shade(bg, 0.12);
  b.fillRect(7, 2, 26, 34);
  b.fillStyle = shade(bg, 0.2);
  b.fillRect(12, 3, 16, 20);
  b.fillStyle = 'rgba(255,240,200,0.06)';
  for (let y = 1; y < S; y += 3) b.fillRect(0, y, S, 1);
  // A ready-made character brings its own face (head and shoulders, 40 x 40).
  const face = a.look ? sprite(`look_${a.look}_face`) : null;
  const sheet = drawIsoCharacterSheet(a, kind);
  const people = !face && PEOPLE_SHEETS.has(sheet);
  b.imageSmoothingEnabled = false;
  if (face) b.drawImage(face, 0, 0, S, S);
  // Front stand frame: the head and collar, doubled (the figure is drawn at map detail).
  else if (!people) b.drawImage(sheet, ISO_CW / 2 - 10, 6, 20, 19, 0, 2, 40, 38);
  const bar = kind === 'director' ? '#c9a23a' : kind === 'staff' ? '#5d6a3f' : '#7a2e24';
  const out = document.createElement('canvas');
  out.width = S * scale;
  out.height = S * scale;
  const o = out.getContext('2d')!;
  o.imageSmoothingEnabled = false;
  o.drawImage(base, 0, 0, S, S, 0, 0, out.width, out.height);
  if (people) {
    // World Build heads are bigger: hair, face and collar (26 x 25 art pixels), at a whole number
    // of screen pixels per art pixel so every pixel stays square.
    const k = Math.max(1, Math.floor((S * scale) / 26));
    const w = 26 * k;
    o.drawImage(sheet, ISO_CW / 2 - 13, 10, 26, 25, Math.round((out.width - w) / 2), out.height - 25 * k - Math.round(3 * scale), w, 25 * k);
  }
  o.fillStyle = bar;
  o.fillRect(0, out.height - 3 * scale, out.width, 3 * scale);
  o.fillStyle = 'rgba(0,0,0,0.12)';
  for (let y = 0; y < out.height; y += 3) o.fillRect(0, y, out.width, 1);
  return out;
}

const portraitCache = new Map<string, string>();
export function portraitDataUrl(a: CharacterAppearance, kind: CharacterKind, key: string): string {
  if (a.portraitUrl) return a.portraitUrl;
  let url = portraitCache.get(key);
  if (!url) {
    url = drawPortrait(a, kind).toDataURL();
    portraitCache.set(key, url);
    if (portraitCache.size > 200) portraitCache.delete(portraitCache.keys().next().value!);
  }
  return url;
}
