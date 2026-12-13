/**
 * Floor finishes the Director lays from the Library. Each is a 32 px pattern (two map tiles
 * square) drawn pixel by pixel in the facility's palette: Masonic lodge marble, gold inlay,
 * crimson carpet, and military decking. Neighbouring tiles join seamlessly.
 */
import { hexToRgb } from '../art/palette';
import type { RGB } from '../art/pixelBuffer';
import { h2 } from './paint';

const cache = new Map<string, RGB>();
const C = (hex: string): RGB => {
  let c = cache.get(hex);
  if (!c) cache.set(hex, (c = hexToRgb(hex)));
  return c;
};

const GOLD = '#d6a947';
const GOLD_HI = '#f4d488';
const GOLD_LO = '#8e6a24';

/** Soft diagonal veins for marble (v in 0..1: how close to a vein). */
function vein(X: number, Y: number, s: number): number {
  const a = Math.sin((X * 0.21 + Y * 0.13 + h2(X >> 3, Y >> 3, s) * 2.4) * 1.7);
  const b = Math.sin((X * 0.07 - Y * 0.19 + s) * 2.3);
  return Math.abs(a + b * 0.6);
}

/** One pixel of a finish at world pixel (X, Y), or null for an unknown finish. */
export function finishPx(id: string, X: number, Y: number): RGB | null {
  const u = X & 31;
  const v = Y & 31;
  const u16 = X & 15;
  const v16 = Y & 15;
  switch (id) {
    case 'lodge-checker': {
      // The Masonic pavement: 16 px black and white marble squares with fine veining.
      const black = ((X >> 4) + (Y >> 4)) % 2 === 1;
      if (u16 === 15 || v16 === 15) return C(black ? '#05060a' : '#8f949c');
      if (u16 === 0 || v16 === 0) return C(black ? '#2a2d36' : '#ffffff');
      const vn = vein(X, Y, black ? 3 : 5);
      if (black) return C(vn < 0.08 ? '#3a3e4a' : vn < 0.2 ? '#1a1c24' : '#111319');
      return C(vn < 0.08 ? '#b6bac2' : vn < 0.2 ? '#dfe1e5' : '#eceef1');
    }
    case 'obsidian-gold': {
      // Polished black stone; a thin gold line every 32 px with a stud where lines cross.
      const lineU = u === 0 || u === 31;
      const lineV = v === 0 || v === 31;
      if ((lineU || lineV) && (u <= 1 || u >= 30) && (v <= 1 || v >= 30)) return C(GOLD_HI);
      if (u === 0 || v === 0) return C(GOLD);
      if (u === 31 || v === 31) return C(GOLD_LO);
      if (u === 1 || v === 1) return C('#262833');
      const sheen = (u + v) % 29 === 0 && u > 4 && u < 26 ? '#2b2e3a' : null;
      if (sheen) return C(sheen);
      return C(h2(X >> 1, Y >> 1, 9) < 0.1 ? '#15161d' : '#0d0e13');
    }
    case 'eye-mosaic': {
      // Navy stone with a gold diamond on every 32 px slab and a gold pip at its centre.
      const dx = Math.abs(u - 15.5);
      const dy = Math.abs(v - 15.5);
      const d = dx + dy;
      if (u === 31 || v === 31) return C('#0a1424');
      if (u === 0 || v === 0) return C('#3a5476');
      if (d < 2.2) return C(GOLD_HI);
      if (d > 9.5 && d < 11) return C(GOLD);
      if (d >= 11 && d < 12) return C(GOLD_LO);
      if (d < 9.5) return C(h2(X, Y, 4) < 0.15 ? '#1d3352' : '#182c48');
      return C(h2(X >> 1, Y >> 1, 4) < 0.2 ? '#243d60' : '#203858');
    }
    case 'crimson-carpet': {
      // Deep red pile with a gold key pattern in a 32 px repeat.
      const pile = (X * 3 + Y) % 5 === 0 ? '#5a121a' : (X + Y * 3) % 7 === 0 ? '#7a1f26' : '#6a1820';
      const inBand = (v >= 2 && v <= 5) || (v >= 26 && v <= 29);
      if (inBand) {
        // Greek key band.
        const k = u & 7;
        const row = v <= 5 ? v - 2 : v - 26;
        const key = row === 0 || (row === 3 && k < 6) || k === 0 || (k === 5 && row > 0) || (row === 2 && k >= 2 && k <= 5);
        return C(key ? GOLD : '#3e0b12');
      }
      if (v === 1 || v === 6 || v === 25 || v === 30) return C(GOLD_LO);
      if (u === 15 && v > 12 && v < 19) return C('#8a2a30');
      return C(pile);
    }
    case 'marble-white': {
      // 32 px Carrara slabs, grey veins, a fine joint.
      if (u === 31 || v === 31) return C('#9da3ab');
      if (u === 0 || v === 0) return C('#ffffff');
      const vn = vein(X, Y, 7);
      return C(vn < 0.06 ? '#9aa0aa' : vn < 0.16 ? '#c7cbd2' : h2(X, Y, 2) < 0.05 ? '#e3e6ea' : '#eef0f3');
    }
    case 'terrazzo': {
      if (u === 31 || v === 31) return C('#5a606b');
      const r = h2(X, Y, 12);
      if (r < 0.05) return C('#2d323b');
      if (r < 0.09) return C('#e8e4da');
      if (r < 0.11) return C('#b9874a');
      if (r < 0.14) return C('#8b939f');
      return C(h2(X >> 2, Y >> 2, 3) < 0.3 ? '#a5abb4' : '#aeb3bb');
    }
    case 'herringbone': {
      // Dark walnut blocks 16x4 laid at right angles.
      const flip = ((X >> 2) + (Y >> 2)) % 2 === 0;
      const a = flip ? (X + (Y >> 2) * 4) : (Y + (X >> 2) * 4);
      const along = a & 15;
      const across = (flip ? Y : X) & 3;
      if (along === 15 || across === 3) return C('#1a0f09');
      if (across === 0) return C('#6b4329');
      const grain = h2(flip ? X : Y, a >> 4, 8) < 0.2;
      return C(grain ? '#42281a' : '#4f3220');
    }
    case 'tread-plate': {
      // Diamond tread steel, 32 px plates with rivets.
      if (u === 31 || v === 31) return C('#1a2028');
      if (u === 0 || v === 0) return C('#7e8a97');
      if ((u === 3 || u === 28) && (v === 3 || v === 28)) return C('#c4ccd5');
      const a = (u + v * 2) % 8;
      const b = (u * 2 - v + 64) % 8;
      const raised = (v & 3) === 1 ? a === 0 || a === 1 : (v & 3) === 3 ? b === 0 || b === 1 : false;
      if (raised) return C((v & 3) === 1 ? '#a7b1bc' : '#87929e');
      return C('#5b6673');
    }
    case 'hex-grate': {
      // Dark hex grating with the sub-floor glowing faintly through.
      const row = Math.floor(Y / 6);
      const off = row % 2 ? 4 : 0;
      const hx = (X + off) % 8;
      const hy = Y % 6;
      const edge = hx === 0 || hy === 0 || (hy === 1 && (hx === 1 || hx === 7));
      if (edge) return C('#4a5260');
      if (hx === 1 || hy === 5) return C('#2c323d');
      return C(h2(X >> 3, Y >> 3, 6) < 0.12 ? '#0f2a2e' : '#0b0f15');
    }
    case 'raised-panels': {
      // 32 px raised floor tiles, perforated, with steel pedestal edges.
      if (u === 31 || v === 31) return C('#2a313b');
      if (u === 0 || v === 0) return C('#b8c0c9');
      if (u === 1 || v === 1) return C('#9aa3ad');
      if (u > 4 && u < 27 && v > 4 && v < 27 && u % 3 === 0 && v % 3 === 0) return C('#3e4652');
      return C('#848d98');
    }
    case 'bunker-concrete': {
      // Sealed concrete slabs: expansion joint every 32 px, mottling, the odd crack.
      if (u === 31 || v === 31) return C('#2c3138');
      if (u === 0 || v === 0) return C('#7a818a');
      const r = h2(X >> 2, Y >> 2, 21);
      const crack = h2(X >> 5, Y >> 5, 22) < 0.15 && Math.abs(((u * 0.7 + v) % 32) - 16) < 0.6 && v > 6 && v < 26;
      if (crack) return C('#3b4048');
      return C(r < 0.25 ? '#5f666f' : r > 0.85 ? '#6f767f' : '#666d76');
    }
    case 'hazard-stripe': {
      // Yellow and black diagonal stripes, scuffed.
      const s = ((X + Y) >> 3) % 2 === 0;
      const scuff = h2(X, Y, 31) < 0.04;
      if (s) return C(scuff ? '#9c8424' : '#e6bd2e');
      return C(scuff ? '#34352f' : '#18191c');
    }
    case 'rubber-stud': {
      // Olive drab rubber matting with raised round studs.
      const cx = (X & 7) - 3.5;
      const cy = (Y & 7) - 3.5;
      const d = cx * cx + cy * cy;
      if (u === 31 || v === 31) return C('#232a1c');
      if (d < 2.5) return C(cy < 0 ? '#7d8a5c' : '#5b6741');
      return C('#47512f');
    }
    case 'epoxy-white': {
      // Seamless white epoxy with a faint 32 px guide grid.
      if (u === 0 || v === 0) return C('#cdd6de');
      const r = h2(X >> 1, Y >> 1, 41);
      return C(r < 0.04 ? '#dfe5eb' : '#e9eef2');
    }
    case 'command-navy': {
      if (u16 === 15 || v16 === 15) return C('#070d18');
      if (u16 === 0 || v16 === 0) return C('#34507a');
      if (u16 === 14 || v16 === 14) return C('#16253c');
      const r = h2(X >> 4, Y >> 4, 51);
      return C(r < 0.35 ? '#1b2c46' : '#1e3150');
    }
    case 'oxblood-tile': {
      // Deep red quarry tiles, 16 px, dark grout.
      if (u16 === 15 || v16 === 15) return C('#1c0b0c');
      if (u16 === 0 || v16 === 0) return C('#7a2e2a');
      const r = h2(X >> 4, Y >> 4, 61);
      const m = h2(X >> 1, Y >> 1, 62) < 0.1;
      return C(m ? '#4a1718' : r < 0.4 ? '#5a1d1c' : '#621f1d');
    }
    case 'grass': {
      // Lawn (inside a room; on open ground the 32 px grass layer shows instead).
      const r = h2(X, Y, 111);
      const m = h2(X >> 2, Y >> 2, 112);
      if (r < 0.05) return C('#7fb35a');
      if (r > 0.96) return C('#2f5a2a');
      return C(m < 0.35 ? '#3f7236' : m < 0.7 ? '#477d3b' : '#4f8742');
    }
    case 'packed-earth': {
      // Trodden earth: browns with leaf litter, pebbles and the odd root.
      const r = h2(X, Y, 71);
      const m = h2(X >> 2, Y >> 2, 72);
      if (r < 0.03) return C('#a08a5a');
      if (r < 0.06) return C('#6a8a3a');
      if (r > 0.985) return C('#c8b890');
      if (h2(X >> 1, Y >> 1, 73) < 0.05) return C('#8a4a24');
      return C(m < 0.3 ? '#4e3a26' : m < 0.7 ? '#58422c' : '#614a30');
    }
    case 'dirt': {
      // Bare dry dirt: warm browns in soft patches, clods with a lit top, small stones.
      const m = h2(X >> 3, Y >> 3, 81) * 0.6 + h2(X >> 2, Y >> 2, 82) * 0.4;
      const r = h2(X, Y, 83);
      if (r < 0.025) return C('#b49a6e');
      if (r > 0.988) return C('#9a9488');
      if (h2(X >> 1, Y >> 1, 84) < 0.04) return h2(X, Y + 1, 85) < 0.5 ? C('#a07e54') : C('#5a3e26');
      return C(m < 0.35 ? '#6e5034' : m < 0.7 ? '#7a5a3a' : '#866442');
    }
    case 'forest-floor': {
      // Dark soil under leaf litter (rust, ochre, olive), twigs and moss.
      const r = h2(X, Y, 91);
      const leaf = h2(X >> 1, Y >> 1, 92);
      if (leaf < 0.06) return C('#a2542a');
      if (leaf < 0.1) return C('#b8862e');
      if (leaf < 0.13) return C('#6e7a30');
      if (h2(X >> 2, Y >> 2, 93) < 0.06) return C('#3e6a32');
      if (r < 0.02) return C('#7a5a3a');
      const m = h2(X >> 2, Y >> 2, 94);
      return C(m < 0.4 ? '#2e2218' : m < 0.75 ? '#3a2b1e' : '#463424');
    }
    case 'gravel': {
      // Loose stones: small rounded pebbles, each lit on top, in grey and tan.
      const cx = X >> 1;
      const cy = Y >> 1;
      const t = h2(cx, cy, 101);
      const top = (Y & 1) === 0;
      if (t < 0.12) return C('#4a4a50');
      const base = t < 0.45 ? ['#7a7a80', '#9a9aa0'] : t < 0.8 ? ['#8a8070', '#aaa090'] : ['#666a70', '#888c92'];
      return C(top ? base[1] : base[0]);
    }
    case 'flagstone': {
      // Irregular grey slabs, a 32 px running bond, moss in the joints.
      const row = Y >> 4;
      const off = (row % 2) * 11;
      const cx = (X + off) % 32;
      const joint = (Y & 15) === 15 || cx === 31;
      if (joint) return C(h2(X, Y, 81) < 0.4 ? '#4a6a34' : '#3a4038');
      if ((Y & 15) === 0 || cx === 0) return C('#b8bcb4');
      const slab = h2((X + off) >> 5, row, 82);
      const n = h2(X >> 1, Y >> 1, 83);
      const base = slab < 0.33 ? '#8a8e86' : slab < 0.66 ? '#949890' : '#80847c';
      return C(n < 0.06 ? '#6e726a' : base);
    }
  }
  return null;
}

/** A 64x64 swatch (2x2 tiles at double size) for the Library. */
export function finishSwatch(id: string): string {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const x = c.getContext('2d')!;
  const img = x.createImageData(64, 64);
  for (let y = 0; y < 64; y++)
    for (let xx = 0; xx < 64; xx++) {
      const p = finishPx(id, xx >> 1, y >> 1) ?? ([0, 0, 0] as unknown as RGB);
      const i = (y * 64 + xx) * 4;
      img.data[i] = p[0];
      img.data[i + 1] = p[1];
      img.data[i + 2] = p[2];
      img.data[i + 3] = 255;
    }
  x.putImageData(img, 0, 0);
  return c.toDataURL();
}
