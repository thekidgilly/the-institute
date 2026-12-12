/**
 * The Head Doctor on camera: a front-facing, head-and-shoulders pixel portrait painted from the
 * character's appearance (skin, hair style and colour, facial hair, face, clothing, accessories).
 * It is repainted every frame so it can breathe, blink, glance and move its mouth while speaking.
 *
 * Coordinates are in low-resolution "camera pixels"; the shortest side of the frame is 180.
 */
import type { CharacterAppearance } from '@institute/shared';
import { hash, mix, shade } from '../game/art/palette';
import { PixelBuffer, rgb, type RGB } from '../game/art/pixelBuffer';

/** Mouth shapes: closed, slightly open, open with teeth, rounded. */
export type Viseme = 0 | 1 | 2 | 3;

export interface BustPose {
  /** Head centre in frame pixels. */
  cx: number;
  hy: number;
  /** 0 open .. 1 closed. */
  lid: number;
  /** Iris offset in pixels (-1..1). */
  gaze: number;
  mouth: Viseme;
  /** Brows raised (emphasis) in pixels. */
  brow: number;
  /** Shoulders/torso offset for breathing. */
  breath: number;
  /** One hand lifted while talking (0..1). */
  gesture: number;
  /** Frame height (the desk edge sits at the bottom). */
  H: number;
  W: number;
  /** Rim light colours from the desk LEDs (left and right of frame). */
  rimL: string;
  rimR: string;
  /** Overall light level 0..1 (blackouts dim the face). */
  light: number;
  /** Red alarm wash 0..1. */
  alarm: number;
}

class Px {
  constructor(readonly b: PixelBuffer) {}
  set(x: number, y: number, c: RGB | string) {
    this.b.set(Math.round(x), Math.round(y), typeof c === 'string' ? rgb(c) : c);
  }
  rect(x: number, y: number, w: number, h: number, c: string) {
    this.b.rect(Math.round(x), Math.round(y), Math.round(w), Math.round(h), rgb(c));
  }
  /** Filled ellipse; `fn` may colour per pixel (dx, dy normalised -1..1). */
  ellipse(cx: number, cy: number, rx: number, ry: number, c: string | ((nx: number, ny: number, x: number, y: number) => string | null)) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x + 0.5 - cx) / rx;
        const ny = (y + 0.5 - cy) / ry;
        if (nx * nx + ny * ny > 1) continue;
        const col = typeof c === 'string' ? c : c(nx, ny, x, y);
        if (col) this.b.set(x, y, rgb(col));
      }
  }
  line(x0: number, y0: number, x1: number, y1: number, c: string) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
  }
  /** Outline every painted pixel that borders an empty one, inside a rectangle. */
  outline(x0: number, y0: number, x1: number, y1: number, c: string) {
    const d = this.b.data;
    const W = this.b.w;
    const mark: number[] = [];
    for (let y = Math.max(0, y0); y < Math.min(this.b.h, y1); y++)
      for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) {
        if (d[(y * W + x) * 4 + 3]) continue;
        const n = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].some(([dx, dy]) => {
          const xx = x + dx;
          const yy = y + dy;
          return xx >= 0 && yy >= 0 && xx < W && yy < this.b.h && d[(yy * W + xx) * 4 + 3] > 0;
        });
        if (n) mark.push(x, y);
      }
    for (let i = 0; i < mark.length; i += 2) this.set(mark[i], mark[i + 1], c);
  }
}

/** Paint the gaming chair behind the doctor (drawn first, into the same buffer). */
function chair(p: Px, cx: number, hy: number, H: number) {
  const top = hy - 58;
  const body = '#1d1f26';
  const red = '#a8242e';
  for (let y = top; y < H; y++) {
    const t = Math.min(1, (y - top) / 22);
    const half = Math.round(30 + 18 * Math.sqrt(t));
    for (let x = cx - half; x <= cx + half; x++) {
      const edge = Math.abs(x - cx) > half - 4;
      const seam = Math.abs(x - cx) === Math.round(half * 0.45);
      p.set(x, y, edge ? (Math.abs(x - cx) > half - 2 ? shade(red, -0.25) : red) : seam ? '#15171c' : (x + y) % 7 === 0 ? '#22242c' : body);
    }
  }
  // Headrest pad and the stitched logo.
  p.ellipse(cx, top + 12, 20, 8, (nx, ny) => (ny < -0.5 ? '#2a2d36' : '#23252d'));
  p.ellipse(cx, top + 12, 4, 4, (nx, ny) => (nx * nx + ny * ny > 0.5 ? '#c8a24a' : '#7a2e2e'));
}


export function paintBust(buf: PixelBuffer, a: CharacterAppearance, pose: BustPose, age = 50): void {
  const p = new Px(buf);
  const { cx, H } = pose;
  const hy = Math.round(pose.hy + pose.breath * 0.6);
  const by = Math.round(pose.breath);
  const skin = a.skinTone;
  const sk = { base: skin, hi: shade(skin, 0.1), sh: shade(skin, -0.16), deep: shade(skin, -0.32) };
  const hair = a.hairColor;
  const coat = a.clothing === 'lab-coat' ? a.clothingColor : a.clothingColor;
  const coatSh = shade(coat, -0.18);
  const coatDeep = shade(coat, -0.34);
  // The shirt under the coat: what the sprite wears (dark under a lab coat by default).
  const SHIRT = a.shirtColor ?? (a.clothing === 'lab-coat' ? '#3a3d44' : '#b9c9d8');
  const collarC = shade(SHIRT, 0.25);

  chair(p, cx, pose.hy, H);

  // ---------------------------------------------------------------- torso
  const neckY = hy + 24;
  const shoulderY = hy + 38 + by;
  for (let y = neckY + 8; y < H; y++) {
    const t = (y - (neckY + 8)) / 14;
    const half = t < 1 ? Math.round(16 + 44 * Math.sqrt(Math.max(0, t))) : Math.round(60 + (y - shoulderY) * 0.16);
    for (let x = cx - half; x <= cx + half; x++) {
      const dx = x - cx;
      const ax = Math.abs(dx);
      // Rim light from the desk LEDs on the outer edges.
      if (ax > half - 2) {
        p.set(x, y, mix(coatSh, dx < 0 ? pose.rimL : pose.rimR, 0.55));
        continue;
      }
      // Arms hang at the sides: a crease where sleeve meets body, folds on the sleeves.
      const arm = y > shoulderY + 6 && ax > half - 17;
      const crease = y > shoulderY + 6 && ax === half - 17;
      const fold = arm && (y + Math.round(ax * 0.5)) % 13 === 0;
      p.set(x, y, crease ? coatDeep : fold ? coatSh : arm ? shade(coat, -0.07) : ax > half - 6 ? coatSh : coat);
    }
  }
  // Shirt and tie in the V of the coat, lapels with a notch.
  const vTop = neckY + 8;
  const vBot = Math.min(H - 2, hy + 104);
  for (let y = vTop; y < vBot; y++) {
    const t = (y - vTop) / (vBot - vTop);
    const half = Math.round(15 - 11 * t);
    for (let x = cx - half; x <= cx + half; x++) p.set(x, y, Math.abs(x - cx) === half ? coatDeep : SHIRT);
    // Lapel edge shadows.
    p.set(cx - half - 1, y, coatDeep);
    p.set(cx + half + 1, y, coatDeep);
    if (y > vTop + 20 && y < vTop + 24) {
      p.set(cx - half - 4 + (y - vTop - 20), y, coatDeep);
      p.set(cx + half + 4 - (y - vTop - 20), y, coatDeep);
    }
  }
  // Collar points.
  for (let i = 0; i < 6; i++) {
    p.set(cx - 9 + i, vTop + i, collarC);
    p.set(cx + 9 - i, vTop + i, collarC);
    p.set(cx - 10 + i, vTop + i, collarC);
    p.set(cx + 10 - i, vTop + i, collarC);
  }
  const wearsTie = a.accessories.includes('tie') || a.clothing === 'suit';
  if (wearsTie) {
    const tie = a.accentColor;
    p.rect(cx - 3, vTop + 3, 7, 5, shade(tie, 0.08));
    for (let y = vTop + 8; y < vBot; y++) {
      const half = Math.min(5, 2 + Math.floor((y - vTop - 8) / 9));
      for (let x = cx - half; x <= cx + half; x++) p.set(x, y, (x + y) % 6 === 0 ? shade(tie, -0.25) : Math.abs(x - cx) === half ? shade(tie, -0.15) : tie);
    }
  }
  // Breast pocket with pens (camera right = his left).
  const py = hy + 66 + by;
  p.rect(cx + 28, py, 20, 1, coatDeep);
  p.rect(cx + 31, py - 5, 2, 5, '#2a4a8a');
  p.rect(cx + 35, py - 4, 2, 4, '#a8242e');
  p.set(cx + 31, py - 6, '#c8c8c0');
  // Badge on his right chest.
  if (a.accessories.includes('badge')) {
    p.rect(cx - 46, py - 6, 16, 20, '#e8e4d6');
    p.rect(cx - 46, py - 6, 16, 4, '#7a2e2e');
    p.rect(cx - 43, py, 6, 7, '#8a96a0');
    p.rect(cx - 35, py + 1, 4, 1, '#4a4e50');
    p.rect(cx - 35, py + 4, 3, 1, '#4a4e50');
    p.rect(cx - 39, py - 9, 2, 4, '#a8b2b4');
  }
  if (a.accessories.includes('stethoscope')) {
    for (let i = -14; i <= 14; i++) p.set(cx + i, neckY + 12 + Math.round((i * i) / 18), '#2a2d35');
    p.line(cx + 14, neckY + 23, cx + 22, hy + 80, '#2a2d35');
    p.ellipse(cx + 22, hy + 82, 3, 3, '#c8ccd0');
  }

  // ---------------------------------------------------------------- neck and head
  for (let y = hy + 14; y < neckY + 12; y++) for (let x = cx - 11; x <= cx + 11; x++) p.set(x, y, y < hy + 26 ? sk.deep : Math.abs(x - cx) > 8 ? sk.deep : sk.sh);
  // Ears.
  for (const s of [-1, 1]) p.ellipse(cx + s * 23, hy + 1, 3.5, 6.5, (nx) => (nx * s > 0.3 ? sk.sh : sk.base));

  // Long hair falls behind the head and shoulders.
  if (a.hairStyle === 'long' || a.hairStyle === 'bob') {
    const end = a.hairStyle === 'long' ? hy + 44 : hy + 18;
    for (let y = hy - 20; y < end; y++) for (let x = cx - 27; x <= cx + 27; x++) if (Math.abs(x - cx) > 17) p.set(x, y, (x + y) % 5 === 0 ? shade(hair, -0.2) : hair);
  }

  // Head: a rounded skull with a narrower jaw.
  const rx = 22;
  const ry = 27;
  for (let y = hy - ry; y <= hy + ry; y++) {
    const ny = (y - hy) / ry;
    const jaw = ny > 0.15 ? 1 - (ny - 0.15) * 0.42 : 1;
    const half = rx * Math.sqrt(Math.max(0, 1 - ny * ny)) * jaw;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const dx = (x - cx) / Math.max(1, half);
      let c = sk.base;
      if (Math.abs(dx) > 0.82) c = sk.sh;
      else if (dx < -0.25 && dx > -0.6 && ny < -0.15 && ny > -0.6) c = sk.hi;
      if (ny > 0.78) c = sk.sh;
      p.set(x, y, c);
    }
  }
  // Ageing lines and cheek shadow.
  if (age >= 45) {
    p.line(cx - 7, hy + 7, cx - 10, hy + 14, sk.sh);
    p.line(cx + 7, hy + 7, cx + 10, hy + 14, sk.sh);
    p.line(cx - 6, hy - 14, cx + 6, hy - 14, sk.sh);
  }
  if (a.face === 'tired') {
    p.line(cx - 13, hy + 1, cx - 6, hy + 1, sk.sh);
    p.line(cx + 6, hy + 1, cx + 13, hy + 1, sk.sh);
  }

  // Facial hair under the mouth layer.
  const fh = shade(hair, -0.12);
  const fhd = shade(hair, -0.3);
  if (a.facialHair === 'beard') {
    for (let y = hy + 4; y <= hy + 27; y++) {
      const ny = (y - hy) / ry;
      const half = rx * Math.sqrt(Math.max(0, 1 - ny * ny)) * (1 - Math.max(0, ny - 0.15) * 0.42);
      for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) if (y > hy + 9 || Math.abs(x - cx) > half - 5) p.set(x, y, (x * 3 + y) % 5 === 0 ? fhd : fh);
    }
  } else if (a.facialHair === 'goatee') {
    p.ellipse(cx, hy + 22, 7.5, 6, (nx, ny) => ((Math.round(nx * 8) + Math.round(ny * 6)) % 3 === 0 ? fhd : fh));
  } else if (a.facialHair === 'stubble') {
    for (let y = hy + 6; y <= hy + 26; y++) for (let x = cx - 18; x <= cx + 18; x++) if (hash(x, y, 7) > 0.62) p.set(x, y, mix(skin, hair, 0.45));
  }
  if (a.facialHair === 'mustache' || a.facialHair === 'goatee' || a.facialHair === 'beard') {
    for (let x = cx - 8; x <= cx + 8; x++) {
      const droop = Math.abs(x - cx) > 5 ? 1 : 0;
      p.set(x, hy + 10 + droop, fh);
      p.set(x, hy + 11 + droop, Math.abs(x - cx) < 2 ? fh : fhd);
    }
  }

  // Mouth.
  const my = hy + 14;
  const lip = mix(skin, '#9a3a34', 0.45);
  const inside = '#3a1414';
  if (pose.mouth === 0) {
    p.rect(cx - 6, my, 13, 1, shade(lip, -0.25));
    p.rect(cx - 4, my + 1, 9, 1, shade(skin, 0.06));
  } else if (pose.mouth === 1) {
    p.rect(cx - 5, my, 11, 2, inside);
    p.rect(cx - 5, my - 1, 11, 1, lip);
    p.rect(cx - 4, my + 2, 9, 1, lip);
  } else if (pose.mouth === 2) {
    p.rect(cx - 6, my - 1, 13, 4, inside);
    p.rect(cx - 5, my - 1, 11, 1, '#e8e4dc');
    p.rect(cx - 6, my - 2, 13, 1, lip);
    p.rect(cx - 5, my + 3, 11, 1, lip);
  } else {
    p.ellipse(cx + 0.5, my + 1, 4, 3.5, (nx, ny) => (nx * nx + ny * ny > 0.55 ? lip : inside));
  }

  // Nose: shadow on the right side, nostrils, highlight on the bridge.
  for (let y = hy - 3; y <= hy + 6; y++) p.set(cx + 2, y, sk.sh);
  p.set(cx - 1, hy - 1, sk.hi);
  p.set(cx - 1, hy, sk.hi);
  p.rect(cx - 3, hy + 7, 7, 1, sk.sh);
  p.set(cx - 2, hy + 7, sk.deep);
  p.set(cx + 2, hy + 7, sk.deep);

  // Eyes with a ring-light catchlight, blinking lids and a glance.
  const browC = shade(hair, -0.2);
  for (const s of [-1, 1]) {
    const ex = cx + s * 9.5;
    const ey = hy - 3;
    if (pose.lid > 0.75) {
      p.rect(ex - 3.5, ey, 8, 1, sk.deep);
    } else {
      p.rect(ex - 3.5, ey - 1, 8, 3, '#f0ece4');
      const ix = Math.round(ex + pose.gaze) - 1;
      p.rect(ix, ey - 1, 3, 3, '#4a3424');
      p.set(ix + 1, ey, '#100a08');
      p.set(ix + 2, ey - 1, '#ffffff');
      p.rect(ex - 3.5, ey - 2, 8, 1, sk.deep);
      if (pose.lid > 0.3) p.rect(ex - 3.5, ey - 1, 8, 1, sk.sh);
    }
    // Brows by face style.
    const br = ey - 6 - pose.brow;
    for (let i = 0; i < 9; i++) {
      const xx = ex - 4 + i;
      const inner = s < 0 ? i : 8 - i;
      let dy = 0;
      if (a.face === 'stern') dy = inner > 5 ? 1 : 0;
      else if (a.face === 'soft') dy = i === 0 || i === 8 ? 1 : 0;
      else if (a.face === 'tired') dy = inner < 3 ? 1 : 0;
      p.set(xx, br + dy, browC);
      if (a.face !== 'sharp') p.set(xx, br + dy - 1, inner > 2 ? browC : shade(browC, 0.2));
    }
  }

  // Hair on top.
  paintHair(p, a, cx, hy, rx, ry);

  if (a.accessories.includes('glasses')) {
    const frame = '#2a2420';
    for (const s of [-1, 1]) {
      const ex = Math.round(cx + s * 9.5);
      const x0 = ex - 6;
      const y0 = hy - 8;
      for (let x = x0; x <= x0 + 12; x++) {
        p.set(x, y0, frame);
        p.set(x, y0 + 9, frame);
      }
      for (let y = y0; y <= y0 + 9; y++) {
        p.set(x0, y, frame);
        p.set(x0 + 12, y, frame);
      }
      // Lens glare from the ring light.
      buf.blend(x0 + 9, y0 + 2, rgb('#dff4ff'), 0.7);
      buf.blend(x0 + 10, y0 + 3, rgb('#dff4ff'), 0.5);
    }
    p.rect(cx - 3, hy - 6, 7, 1, frame);
    p.set(cx - 23, hy - 6, frame);
    p.set(cx + 23, hy - 6, frame);
  }
  if (a.accessories.includes('headset')) {
    for (let i = -22; i <= 22; i++) p.set(cx + i, hy - 28 - Math.round(Math.sqrt(Math.max(0, 484 - i * i)) / 4), '#2a2d35');
    p.rect(cx - 27, hy - 4, 5, 10, '#2a2d35');
    p.rect(cx + 23, hy - 4, 5, 10, '#2a2d35');
    p.line(cx - 24, hy + 6, cx - 10, hy + 16, '#2a2d35');
  }

  // A hand comes up into frame when he makes a point.
  if (pose.gesture > 0.15) {
    const hx = cx + 40;
    const top = Math.round(H - 6 - pose.gesture * 34);
    p.rect(hx - 9, top + 7, 19, H - top, coatSh);
    p.rect(hx - 8, top + 6, 17, 2, SHIRT);
    const gl = a.accessories.includes('gloves');
    const hb = gl ? '#2a2a30' : sk.base;
    const hs = gl ? '#1a1a20' : sk.sh;
    const hh = gl ? '#44444c' : sk.hi;
    p.ellipse(hx, top + 1, 8, 7, (nx, ny) => (ny < -0.45 ? hh : nx > 0.5 ? hs : hb));
    for (let k = 0; k < 4; k++) {
      p.rect(hx - 6 + k * 3, top - 9, 2, 6, k === 3 ? hs : hb);
    }
    p.rect(hx - 9, top - 2, 3, 5, hb);
  }

  p.outline(cx - 80, pose.hy - 62, cx + 81, H, '#0e1016');

  // Lighting: blackout dims everything, the alarm washes it red.
  if (pose.light < 0.999 || pose.alarm > 0.001) {
    const d = buf.data;
    const k = pose.light;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      d[i] = Math.min(255, d[i] * k + pose.alarm * 90);
      d[i + 1] = d[i + 1] * k * (1 - pose.alarm * 0.45);
      d[i + 2] = d[i + 2] * k * (1 - pose.alarm * 0.45);
    }
  }
}

function paintHair(p: Px, a: CharacterAppearance, cx: number, hy: number, rx: number, ry: number) {
  const h = a.hairColor;
  const hi = shade(h, 0.18);
  const dk = shade(h, -0.22);
  const style = a.hairStyle;
  if (style === 'bald') {
    p.set(cx - 9, hy - 22, shade(a.skinTone, 0.2));
    p.set(cx - 8, hy - 22, shade(a.skinTone, 0.2));
    // A ring of short hair above the ears.
    for (const s of [-1, 1]) for (let y = hy - 9; y < hy - 1; y++) for (let x = 0; x < 3; x++) p.set(cx + s * (rx - x), y, dk);
    return;
  }
  const thick = style === 'crew' ? 4 : style === 'pompadour' ? 9 : 7;
  const hairline = style === 'crew' ? hy - 17 : hy - 14;
  const part = style === 'side-part' ? cx - 8 : style === 'bob' || style === 'long' ? cx : Number.NaN;
  // Cap following the skull, with strand texture.
  for (let y = hy - ry - thick + 4; y <= hairline + 2; y++) {
    const ny = (y - hy) / (ry + 3);
    const half = (rx + 2) * Math.sqrt(Math.max(0, 1 - ny * ny));
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      // A gently curved hairline above the forehead.
      const fx = (x - cx) / rx;
      const line = hairline - Math.round(fx * fx * 4);
      if (y > line && Math.abs(fx) < 0.78) continue;
      let c = (x + Math.floor(y / 2)) % 4 === 0 ? dk : h;
      if (x - cx < -4 && y < hy - 18 && (x + y) % 3 === 0) c = hi;
      if (!Number.isNaN(part) && Math.abs(x - part) < 1 && y < hy - 16) c = shade(a.skinTone, -0.1);
      if (style === 'curly' && hash(x >> 1, y >> 1, 3) > 0.7) c = hi;
      p.set(x, y, c);
    }
  }
  // Sides down to the ears.
  for (const s of [-1, 1]) for (let y = hairline; y < hy - 1; y++) for (let k = 0; k < 4; k++) p.set(cx + s * (rx + 1 - k), y, k === 3 ? dk : h);
  if (style === 'side-part') {
    // A swept fringe from the part across the forehead.
    for (let i = 0; i < 14; i++) p.set(cx - 6 + i, hairline + 1 + Math.floor(i / 5), i % 4 === 0 ? dk : h);
  }
  if (style === 'pompadour') p.ellipse(cx - 2, hy - ry - 4, 15, 6, (nx, ny) => (ny < -0.3 ? hi : (Math.round(nx * 10) % 3 === 0 ? dk : h)));
  if (style === 'bun') p.ellipse(cx, hy - ry - 7, 8, 6, (nx, ny) => (ny < -0.3 ? hi : (Math.round(nx * 8) + Math.round(ny * 6)) % 3 === 0 ? dk : h));
  if (style === 'curly') for (let i = 0; i < 14; i++) p.ellipse(cx - 20 + i * 3, hy - ry - 1 + (i % 2) * 2, 3, 3, i % 3 === 0 ? hi : h);
  if (style === 'bob' || style === 'long') {
    for (const s of [-1, 1]) for (let y = hy - 12; y < hy + (style === 'long' ? 40 : 16); y++) for (let k = 0; k < 6; k++) p.set(cx + s * (rx + 3 - k), y, k > 3 ? dk : (y + k) % 5 === 0 ? hi : h);
  }
}
