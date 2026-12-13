/**
 * People on the map, built on the World Build character body (scripts/licensed/characters.py puts
 * the layers in the private art atlas). A character's sheet is put together from layers:
 *
 *   chr_body_<m|f>_<skin>   the body in the house outfit: white tee, grey sweatpants, white shoes
 *   chr_fh_<style>          facial hair (men), in marker greys
 *   chr_hair_<style>        hair and eyebrows, in marker greys
 *   chr_hazmat              the Head Doctor's orange hazmat staff
 *
 * The marker greys (60, 110, 170, 230) are swapped for the character's hair colour here.
 * Source sheets: rows = front, profile (facing right), back; columns = idle 0-3, walk 0-5, sit.
 */
import type { CharacterAppearance, CharacterKind, HairStyle } from '@institute/shared';
import { FEMALE_HAIR, MALE_HAIR, SKIN_TONES } from '@institute/shared';
import { sprite } from '../licensed';
import { hexToRgb } from '../art/palette';

export const SRC = { idle: [0, 1, 2, 3], walk: [4, 5, 6, 7, 8, 9], sit: 10, cols: 11 } as const;
const MARKS = [60, 110, 170, 230];

/** True when this build's art atlas has the people layers. */
export function hasPeople(): boolean {
  return !!sprite('chr_body_m_0');
}

/** Which of the three skin tones a colour is closest to. */
export function skinIndex(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  let best = 0;
  let bd = Infinity;
  SKIN_TONES.forEach((t, i) => {
    const [tr, tg, tb] = hexToRgb(t);
    const d = (r - tr) ** 2 * 0.3 + (g - tg) ** 2 * 0.55 + (b - tb) ** 2 * 0.15;
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

/** One of the five hairstyles for this body (older characters' styles map to the nearest). */
export function houseHair(style: HairStyle, feminine: boolean): HairStyle {
  if (feminine) {
    if ((FEMALE_HAIR as string[]).includes(style)) return style;
    return ({ braids: 'curly', afro: 'curly', bald: 'bun' } as Record<string, HairStyle>)[style] ?? 'bob';
  }
  if ((MALE_HAIR as string[]).includes(style)) return style;
  return ({ bald: 'crew', pompadour: 'side-part', afro: 'curly', braids: 'curly', long: 'messy', bob: 'messy', bun: 'short', ponytail: 'short' } as Record<string, HairStyle>)[style] ?? 'short';
}

function hairLayer(style: HairStyle, feminine: boolean): string {
  if (feminine && style === 'curly') return 'chr_hair_curly-long';
  return `chr_hair_${style}`;
}

/** Four tones from a hair colour (deep, shade, base, light), shadows cooler and lights warmer. */
export function hairRamp(hex: string, k = 1.1): [number, number, number][] {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const [h, l, s] = rgbToHls(r, g, b);
  return ([[-0.26 * k, 0.03, 0.08], [-0.13 * k, 0.015, 0.04], [0, 0, 0], [0.12 * k, -0.02, -0.04]] as const).map(([dl, dh, ds]) => {
    const [rr, gg, bb] = hlsToRgb((h + dh + 1) % 1, Math.max(0.03, Math.min(0.97, l + dl)), Math.max(0, Math.min(1, s + ds)));
    return [Math.round(rr * 255), Math.round(gg * 255), Math.round(bb * 255)] as [number, number, number];
  });
}

function rgbToHls(r: number, g: number, b: number): [number, number, number] {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  if (mx === mn) return [0, l, 0];
  const d = mx - mn;
  const s = l <= 0.5 ? d / (mx + mn) : d / (2 - mx - mn);
  const rc = (mx - r) / d;
  const gc = (mx - g) / d;
  const bc = (mx - b) / d;
  let h = r === mx ? bc - gc : g === mx ? 2 + rc - bc : 4 + gc - rc;
  h = (h / 6) % 1;
  if (h < 0) h += 1;
  return [h, l, s];
}

function hlsToRgb(h: number, l: number, s: number): [number, number, number] {
  if (s === 0) return [l, l, l];
  const m2 = l <= 0.5 ? l * (1 + s) : l + s - l * s;
  const m1 = 2 * l - m2;
  const v = (hue: number) => {
    hue = ((hue % 1) + 1) % 1;
    if (hue < 1 / 6) return m1 + (m2 - m1) * hue * 6;
    if (hue < 0.5) return m2;
    if (hue < 2 / 3) return m1 + (m2 - m1) * (2 / 3 - hue) * 6;
    return m1;
  };
  return [v(h + 1 / 3), v(h), v(h - 1 / 3)];
}

const recolored = new Map<string, HTMLCanvasElement>();

/** A marker-grey layer in the given hair colour. */
function inColour(name: string, hex: string): HTMLCanvasElement | null {
  const key = `${name}|${hex}`;
  const hit = recolored.get(key);
  if (hit) return hit;
  const src = sprite(name);
  if (!src) return null;
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const R = hairRamp(hex);
  for (let i = 0; i < d.length; i += 4) {
    // (translucent pixels, like stubble, come back from the canvas a step or two off their grey)
    if (!d[i + 3] || Math.abs(d[i] - d[i + 1]) > 3 || Math.abs(d[i] - d[i + 2]) > 3) continue;
    const k = MARKS.findIndex((m) => Math.abs(d[i] - m) <= 4);
    if (k < 0) continue;
    d[i] = R[k][0];
    d[i + 1] = R[k][1];
    d[i + 2] = R[k][2];
  }
  ctx.putImageData(img, 0, 0);
  recolored.set(key, c);
  if (recolored.size > 80) recolored.delete(recolored.keys().next().value!);
  return c;
}

/**
 * The source sheet (11 columns x 3 views) for a character, or null when this build has no
 * people layers (the painted figures stand in then).
 */
export function peopleSource(a: CharacterAppearance, kind: CharacterKind, feminine: boolean): HTMLCanvasElement | null {
  if (kind === 'director' || !hasPeople()) return null;
  const layers: HTMLCanvasElement[] = [];
  if (a.clothing === 'hazmat') {
    const h = sprite('chr_hazmat');
    if (!h) return null;
    layers.push(h);
  } else {
    const body = sprite(`chr_body_${feminine ? 'f' : 'm'}_${skinIndex(a.skinTone)}`);
    if (!body) return null;
    layers.push(body);
    if (!feminine && a.facialHair && a.facialHair !== 'none') {
      const fh = inColour(`chr_fh_${a.facialHair}`, a.hairColor);
      if (fh) layers.push(fh);
    }
    const hair = inColour(hairLayer(houseHair(a.hairStyle, feminine), feminine), a.hairColor);
    if (hair) layers.push(hair);
  }
  const c = document.createElement('canvas');
  c.width = layers[0].width;
  c.height = layers[0].height;
  const ctx = c.getContext('2d')!;
  for (const l of layers) ctx.drawImage(l, 0, 0);
  return c;
}
