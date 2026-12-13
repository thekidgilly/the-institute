/**
 * Scene pieces drawn at 32 px per tile (shown at half size), with four-tone shading lit from the
 * upper left and the shared dark outline: log bench, standing torch, glowing mushrooms, fern,
 * fallen log, carved owl totem, ritual drum, cauldron and stepping stones. Built for the scenes
 * (bonfire rite, cave, garden) and in the Library for any map.
 */
import type { ObjectArt } from './furniture';
import { hash, mix, noise, Px, type RGB } from './landmarks';

const D = 32;
const WOOD: RGB[] = [[52, 33, 22], [78, 51, 33], [106, 72, 45], [138, 96, 60]];
const BARK: RGB[] = [[46, 32, 24], [70, 48, 34], [96, 68, 46], [124, 90, 60]];
const MOSS: RGB[] = [[46, 84, 44], [68, 112, 56], [98, 146, 70]];
const IRON: RGB[] = [[20, 20, 26], [38, 38, 46], [62, 62, 72], [104, 104, 116]];
const FLAME: RGB[] = [[214, 70, 24], [246, 128, 32], [255, 196, 72], [255, 244, 190]];

const art = (p: Px, em: Px | null, ox: number, oy: number): ObjectArt => {
  p.outline();
  return { base: p.canvas(), emissive: em ? em.canvas() : null, ox, oy, scale: 0.5 };
};

/** Shade index for a round surface: light upper left, dark lower right. */
const shade = (u: number, v: number): number => {
  const l = -u * 0.55 - v * 0.75;
  return l > 0.45 ? 3 : l > 0 ? 2 : l > -0.5 ? 1 : 0;
};

function flame(p: Px, em: Px, cx: number, by: number, h: number, w: number, seed = 0): void {
  for (let y = 0; y < h; y++) {
    const t = y / h; // 0 bottom .. 1 tip
    const half = w * (1 - t) * (0.75 + 0.25 * Math.sin(t * 6 + seed));
    for (let x = -Math.ceil(half); x <= Math.ceil(half); x++) {
      const d = Math.abs(x) / Math.max(0.5, half);
      if (d > 1) continue;
      const k = d > 0.75 ? 0 : d > 0.45 ? 1 : t < 0.55 && d < 0.25 ? 3 : 2;
      p.set(cx + x, by - y, FLAME[k]);
      em.set(cx + x, by - y, FLAME[Math.min(3, k + 1)], 235);
    }
  }
}

// ------------------------------------------------------------------------------------- log bench
export function logBench(): ObjectArt {
  const W = 3 * D;
  const H = 44;
  const p = new Px(W, H);
  const top = 12;
  const bot = 36;
  for (let y = top; y < bot; y++)
    for (let x = 6; x < W - 6; x++) {
      const v = (y - top) / (bot - top) * 2 - 1;
      let k = shade(0, v);
      if (y < top + 4) k = 3;
      let c = y < top + 4 ? ([176, 136, 90] as RGB) : BARK[k];
      // Bark grooves running along the log.
      if (y >= top + 4 && (y + Math.floor(noise(x / 9, y, 4) * 3)) % 5 === 0) c = BARK[Math.max(0, k - 1)];
      if (y >= top + 4 && v > 0.2 && noise(x / 5, y / 4, 9) > 0.68) c = MOSS[noise(x / 3, y / 3, 2) > 0.6 ? 1 : 0];
      p.set(x, y, c);
    }
  // Sawn seat edge highlight.
  for (let x = 6; x < W - 6; x++) p.set(x, top + 4, [118, 84, 54]);
  // End grain on the left end; the right end is round in shadow.
  for (let y = -12; y <= 12; y++)
    for (let x = -5; x <= 5; x++) {
      const r = Math.hypot(x / 5, y / 12);
      if (r > 1) continue;
      const ring = Math.floor(r * 4);
      p.set(8 + x, 24 + y, r > 0.85 ? BARK[1] : ring % 2 ? [182, 142, 92] : [156, 116, 74]);
    }
  p.set(8, 24, [96, 66, 40]);
  for (let y = 14; y < 36; y++) p.set(W - 7, y, BARK[0]);
  return art(p, null, 0, H - D);
}

// -------------------------------------------------------------------------------- standing torch
export function torch(): ObjectArt {
  const W = D;
  const H = 84;
  const p = new Px(W, H);
  const em = new Px(W, H);
  const cx = 16;
  // Pole with two cloth wraps, on a stone footing.
  for (let y = 24; y < 78; y++)
    for (let x = cx - 2; x <= cx + 1; x++) {
      const k = x === cx - 2 ? 3 : x === cx + 1 ? 0 : x === cx - 1 ? 2 : 1;
      const wrap = (y > 40 && y < 45) || (y > 60 && y < 64);
      p.set(x, y, wrap ? ([132, 52, 40] as RGB) : WOOD[k]);
    }
  for (let y = 74; y < 82; y++) for (let x = cx - 6; x <= cx + 5; x++) if (Math.hypot((x - cx) / 6, (y - 78) / 4) <= 1) p.set(x, y, y < 77 ? [150, 150, 148] : [104, 104, 106]);
  // Iron basket.
  for (let y = 16; y < 26; y++) {
    const half = 6 - (y - 16) * 0.35;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) {
      const bar = (x - cx + 8) % 3 === 0 || y === 16 || y === 25;
      p.set(x, y, bar ? IRON[(x < cx ? 3 : 1)] : ([96, 40, 20] as RGB));
      if (!bar) em.set(x, y, [255, 120, 40], 160);
    }
  }
  flame(p, em, cx, 17, 17, 6.5, 1.3);
  flame(p, em, cx + 2, 15, 9, 2.5, 3.1);
  return art(p, em, 0, H - D);
}

// ------------------------------------------------------------------------------ glowing mushrooms
export function shrooms(): ObjectArt {
  const W = 40;
  const H = 40;
  const p = new Px(W, H);
  const em = new Px(W, H);
  const CAP: RGB[] = [[22, 110, 128], [40, 168, 182], [90, 226, 222], [196, 255, 244]];
  const caps: [number, number, number][] = [[14, 26, 8], [26, 30, 6], [8, 34, 4], [22, 36, 4], [31, 35, 3.5]];
  for (const [cx, by, r] of caps) {
    // Stem.
    for (let y = by - r * 0.6; y < by + 2; y++) for (let x = cx - 1; x <= cx + (r > 5 ? 1 : 0); x++) p.set(x, y, x === cx - 1 ? [226, 220, 204] : [186, 178, 160]);
    // Cap: a half dome.
    for (let y = -r; y <= 0; y++)
      for (let x = -r - 1; x <= r + 1; x++) {
        if ((x * x) / ((r + 1) * (r + 1)) + (y * y) / (r * r) > 1) continue;
        const k = shade(x / (r + 1), (y + r / 2) / r);
        const spot = r > 4 && hash(cx + x, by + y, 7) > 0.88;
        const c = spot ? CAP[3] : CAP[k];
        p.set(cx + x, by - r * 0.6 + y, c);
        em.set(cx + x, by - r * 0.6 + y, mix(c, [120, 255, 240], 0.4), k >= 2 ? 200 : 120);
      }
  }
  // Moss at the foot.
  for (let x = 4; x < 36; x++) for (let y = 36; y < 39; y++) if (noise(x / 3, y, 5) > 0.35) p.set(x, y, MOSS[y === 36 ? 2 : 1]);
  return art(p, em, 4, H - D);
}

// -------------------------------------------------------------------------------------------- fern
export function fern(variant = 0): ObjectArt {
  const W = 44;
  const H = 40;
  const p = new Px(W, H);
  const G: RGB[] = [[30, 66, 36], [44, 92, 46], [66, 124, 58], [104, 160, 76]];
  const base = { x: 22, y: 36 };
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (0.08 + (0.84 * i) / (n - 1)) + (hash(i, variant, 3) - 0.5) * 0.18;
    const len = 15 + hash(i, variant, 4) * 7;
    for (let t = 0; t < len; t += 0.5) {
      const bend = t * t * 0.012;
      const x = base.x - Math.cos(a) * t;
      const y = base.y - Math.sin(a) * t + bend;
      const k = i < n / 2 ? (t > len * 0.6 ? 3 : 2) : t > len * 0.6 ? 2 : 1;
      p.set(x, y, G[k]);
      // Leaflets either side of the stem.
      if (Math.floor(t) % 2 === 0 && t > 2 && t < len - 1) {
        const lw = (1 - t / len) * 3.4;
        for (let s = 1; s <= lw; s++) {
          p.set(x - Math.sin(a) * s, y + Math.cos(a) * s * 0.6 + s * 0.4, G[Math.max(0, k - 1)]);
          p.set(x + Math.sin(a) * s, y - Math.cos(a) * s * 0.6 + s * 0.4, G[k]);
        }
      }
    }
  }
  return art(p, null, 6, H - D);
}

// -------------------------------------------------------------------------------------- dead log
export function fallenLog(): ObjectArt {
  const W = 3 * D;
  const H = 40;
  const p = new Px(W, H);
  for (let y = 14; y < 34; y++)
    for (let x = 4; x < W - 8 + Math.round((noise(y / 3, 1, 8) - 0.5) * 8); x++) {
      const v = ((y - 14) / 20) * 2 - 1;
      const k = shade(0, v);
      let c = BARK[k];
      if ((y * 3 + Math.floor(noise(x / 7, y / 2, 3) * 4)) % 7 === 0) c = BARK[Math.max(0, k - 1)];
      if (v < -0.2 && noise(x / 6, y / 3, 11) > 0.45) c = MOSS[v < -0.6 ? 2 : 1];
      p.set(x, y, c);
    }
  // Broken end and a stub branch.
  for (let y = 16; y < 32; y++) p.set(W - 9 + Math.round((noise(y / 2, 2, 8) - 0.5) * 8), y, [168, 128, 84]);
  for (let i = 0; i < 9; i++) p.set(30 + i, 13 - i * 0.7, BARK[2]), p.set(30 + i, 14 - i * 0.7, BARK[1]);
  // A few small mushrooms on the log.
  for (const mx of [22, 26, 58]) {
    p.set(mx, 13, [196, 92, 60]);
    p.set(mx + 1, 13, [226, 128, 84]);
    p.set(mx, 12, [226, 128, 84]);
  }
  return art(p, null, 0, H - D);
}

// ------------------------------------------------------------------------------------ owl totem
export function totem(): ObjectArt {
  const W = 64;
  const H = 120;
  const p = new Px(W, H);
  const em = new Px(W, H);
  const cx = 32;
  const PAINT: RGB[] = [[150, 46, 38], [36, 120, 120], [220, 176, 84]];
  // Pole.
  for (let y = 30; y < 116; y++)
    for (let x = cx - 9; x <= cx + 8; x++) {
      const u = (x - cx) / 9;
      let c = WOOD[shade(u, 0)];
      const seg = Math.floor((y - 30) / 22);
      const sy = (y - 30) % 22;
      if (sy === 0) c = WOOD[0];
      // Carved faces on each segment: eyes and a mouth, painted.
      if (sy > 5 && sy < 9 && (Math.abs(x - cx + 4) < 2 || Math.abs(x - cx - 4) < 2)) c = sy === 7 ? ([18, 14, 12] as RGB) : PAINT[seg % 3];
      if (sy > 12 && sy < 16 && Math.abs(x - cx) < 4) c = sy === 14 ? ([18, 14, 12] as RGB) : PAINT[(seg + 1) % 3];
      p.set(x, y, c);
    }
  // Wings spread from the top segment.
  for (const sgn of [-1, 1])
    for (let i = 0; i < 22; i++)
      for (let j = 0; j < 8 - i * 0.25; j++) {
        const x = cx + sgn * (9 + i);
        const y = 34 + i * 0.35 + j;
        p.set(x, y, (i + j) % 5 === 0 ? PAINT[1] : WOOD[sgn < 0 ? 2 : 1]);
      }
  // The owl head on top.
  for (let y = 4; y < 32; y++)
    for (let x = cx - 12; x <= cx + 12; x++) {
      const u = (x - cx) / 12;
      const v = (y - 18) / 14;
      if (u * u + v * v > 1) continue;
      p.set(x, y, WOOD[Math.min(3, shade(u, v) + 0)]);
    }
  for (const sgn of [-1, 1]) {
    for (let i = 0; i < 7; i++) for (let w = 0; w < 4 - i * 0.5; w++) p.set(cx + sgn * (8 + i * 0.6 + w * 0.4), 6 - i + w, WOOD[sgn < 0 ? 3 : 1]);
    const ex = cx + sgn * 5;
    for (let y = -4; y <= 4; y++)
      for (let x = -4; x <= 4; x++) {
        const d = Math.hypot(x, y);
        if (d > 4.3) continue;
        if (d > 3) p.set(ex + x, 17 + y, PAINT[2]);
        else {
          p.set(ex + x, 17 + y, d < 1.2 ? ([20, 14, 10] as RGB) : ([255, 178, 50] as RGB));
          if (d >= 1.2) em.set(ex + x, 17 + y, [255, 190, 70], 230);
        }
      }
  }
  for (let y = 0; y < 6; y++) for (let x = -Math.max(0, 2 - y / 3); x <= Math.max(0, 2 - y / 3); x++) p.set(cx + x, 22 + y, PAINT[2]);
  // Footing stones.
  for (let y = 112; y < 118; y++) for (let x = cx - 13; x <= cx + 13; x++) if (Math.hypot((x - cx) / 13, (y - 115) / 3) <= 1) p.set(x, y, y < 114 ? [146, 146, 144] : [100, 100, 104]);
  return art(p, em, 16, H - D);
}

// ------------------------------------------------------------------------------------------- drum
export function drum(): ObjectArt {
  const W = D;
  const H = 42;
  const p = new Px(W, H);
  const cx = 16;
  for (let y = 12; y < 38; y++)
    for (let x = cx - 11; x <= cx + 10; x++) {
      const u = (x - cx) / 11;
      const waist = 1 - Math.sin(((y - 12) / 26) * Math.PI) * 0.08;
      if (Math.abs(u) > waist) continue;
      let c = WOOD[shade(u, 0)];
      if (y === 18 || y === 32) c = [150, 46, 38];
      if (y > 18 && y < 32 && (x + y) % 6 === 0) c = [214, 196, 160];
      p.set(x, y, c);
    }
  for (let y = -4; y <= 4; y++) for (let x = -11; x <= 10; x++) if ((x * x) / 121 + (y * y) / 16 <= 1) p.set(cx + x, 12 + y, y < 0 ? [232, 214, 176] : [206, 186, 146]);
  return art(p, null, 0, H - D);
}

// ---------------------------------------------------------------------------------------- cauldron
export function cauldron(): ObjectArt {
  const W = 40;
  const H = 44;
  const p = new Px(W, H);
  const em = new Px(W, H);
  const cx = 20;
  // A small fire under it.
  flame(p, em, cx - 5, 40, 7, 3, 0.4);
  flame(p, em, cx + 5, 40, 6, 3, 2.2);
  flame(p, em, cx, 41, 8, 3.5, 1.1);
  for (const lx of [cx - 11, cx + 10]) for (let y = 30; y < 41; y++) p.set(lx, y, IRON[1]);
  // The pot.
  for (let y = 14; y < 36; y++)
    for (let x = cx - 14; x <= cx + 14; x++) {
      const u = (x - cx) / 14;
      const v = (y - 22) / 14;
      if (u * u + v * v > 1) continue;
      p.set(x, y, IRON[shade(u, v)]);
    }
  // Rim and the glowing brew.
  for (let y = -4; y <= 4; y++)
    for (let x = -14; x <= 14; x++) {
      const r = (x * x) / 196 + (y * y) / 16;
      if (r > 1) continue;
      const brew = r < 0.7;
      const c: RGB = brew ? (hash(x, y, 2) > 0.8 ? [190, 255, 140] : [90, 214, 90]) : y < 0 ? IRON[3] : IRON[2];
      p.set(cx + x, 14 + y, c);
      if (brew) em.set(cx + x, 14 + y, [130, 255, 120], 210);
    }
  return art(p, em, 4, H - D);
}

// ---------------------------------------------------------------------------------- stepping stones
export function steppingStones(): ObjectArt {
  const W = 2 * D;
  const H = 2 * D;
  const p = new Px(W, H);
  const STONE: RGB[] = [[96, 98, 102], [126, 128, 130], [156, 158, 156], [184, 184, 178]];
  const stones: [number, number, number, number][] = [[16, 14, 10, 7], [44, 20, 9, 6], [22, 42, 11, 7], [48, 48, 8, 6]];
  for (const [cx, cy, rx, ry] of stones)
    for (let y = -ry; y <= ry; y++)
      for (let x = -rx; x <= rx; x++) {
        const r = (x * x) / (rx * rx) + (y * y) / (ry * ry) + (noise((cx + x) / 4, (cy + y) / 4, 3) - 0.5) * 0.4;
        if (r > 1) continue;
        p.set(cx + x, cy + y, STONE[r > 0.75 ? (y < 0 ? 3 : 0) : noise((cx + x) / 3, (cy + y) / 3, 7) > 0.6 ? 2 : 1]);
      }
  return art(p, null, 0, 0);
}

// ------------------------------------------------------------------------------------- bonfire
/** A big bonfire, 3 x 3 tiles: a stone ring, a teepee of logs and glowing coals. The flames are
 * animated on top by the scene (see groundFx). */
export function bonfire(): ObjectArt {
  const W = 3 * D;
  const H = 3 * D + 24;
  const p = new Px(W, H);
  const em = new Px(W, H);
  const cx = W / 2;
  const cy = H - 3 * D / 2;
  const STONE: RGB[] = [[84, 84, 88], [118, 116, 114], [150, 146, 140], [182, 178, 170]];
  // Ash bed and coals.
  for (let y = -30; y <= 30; y++)
    for (let x = -36; x <= 36; x++) {
      const r = Math.hypot(x / 36, y / 28);
      if (r > 1) continue;
      const hot = r < 0.55 && noise((cx + x) / 4, (cy + y) / 4, 5) > 0.45;
      const c: RGB = hot ? (r < 0.3 ? [255, 190, 80] : [232, 104, 40]) : r < 0.75 ? [58, 40, 34] : [86, 74, 68];
      p.set(cx + x, cy + y, c);
      if (hot) em.set(cx + x, cy + y, [255, 140, 50], 220);
    }
  // A ring of stones.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const sx = cx + Math.cos(a) * 40;
    const sy = cy + Math.sin(a) * 31;
    const rx = 7;
    const ry = 5.5;
    for (let y = -ry; y <= ry; y++)
      for (let x = -rx; x <= rx; x++) {
        if ((x * x) / (rx * rx) + (y * y) / (ry * ry) > 1) continue;
        p.set(sx + x, sy + y, STONE[shade(x / rx, y / ry)]);
      }
  }
  // Logs leaning in to a point (a teepee), the back ones first.
  const logs = [-150, -110, -70, -30, 210, 250, 290, 330].map((d) => (d * Math.PI) / 180);
  logs.sort((a, b) => Math.sin(a) - Math.sin(b));
  for (const a of logs) {
    const fx = cx + Math.cos(a) * 30;
    const fy = cy + Math.sin(a) * 22;
    const tx = cx + Math.cos(a) * 4;
    const ty = cy - 26;
    for (let t = 0; t <= 1; t += 0.02) {
      const x = fx + (tx - fx) * t;
      const y = fy + (ty - fy) * t;
      for (let w = -2; w <= 2; w++) {
        const k = w < -1 ? 3 : w < 1 ? 2 : w < 2 ? 1 : 0;
        const charred = t > 0.45;
        p.set(x + w, y, charred ? ([44 + k * 10, 30 + k * 6, 24 + k * 4] as RGB) : WOOD[k]);
        if (charred && hash(Math.round(x + w), Math.round(y), 3) > 0.86) {
          p.set(x + w, y, [255, 150, 60]);
          em.set(x + w, y, [255, 160, 70], 230);
        }
      }
    }
  }
  return art(p, em, 0, H - 3 * D);
}

// ---------------------------------------------------------------------------------- stone circle
/** A round flagstone floor of any size (flat): rings of cut stones and a raised curb. */
export function stoneCircle(wT: number, hT: number): ObjectArt {
  const W = wT * D;
  const H = hT * D;
  const p = new Px(W, H);
  const cx = W / 2;
  const cy = H / 2;
  const R = Math.min(W, H) / 2 - 1;
  const STONE: RGB[] = [[92, 94, 100], [122, 124, 128], [146, 148, 150], [170, 170, 168]];
  const CURB: RGB[] = [[70, 70, 76], [104, 104, 110], [140, 140, 144], [178, 178, 180]];
  const ringW = 15;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const r = Math.hypot(dx, dy);
      if (r > R) continue;
      if (r > R - 7) {
        // The curb: lit from the upper left.
        const l = (-dx - dy) / (r || 1);
        p.set(x, y, CURB[r > R - 2 ? 0 : l > 0.5 ? 3 : l > -0.2 ? 2 : 1]);
        if (Math.floor(((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2)) * Math.round((R * 2 * Math.PI) / 22)) !== Math.floor(((Math.atan2(dy, dx) + Math.PI + 0.012) / (Math.PI * 2)) * Math.round((R * 2 * Math.PI) / 22))) p.set(x, y, CURB[0]);
        continue;
      }
      const ring = Math.floor(r / ringW);
      const inRing = r - ring * ringW;
      const blocks = Math.max(1, Math.round(((ring + 0.5) * ringW * 2 * Math.PI) / 20));
      const ang = (Math.atan2(dy, dx) + Math.PI + ring * 0.37) / (Math.PI * 2);
      const bi = Math.floor(ang * blocks);
      const along = ang * blocks - bi;
      if (inRing < 1 || (ring > 0 && (along < 0.02 * (8 / (ring + 1)) + 0.015))) {
        p.set(x, y, [58, 58, 64]);
        continue;
      }
      const tone = hash(bi, ring, 9);
      let k = tone > 0.66 ? 2 : tone > 0.3 ? 1 : 0;
      if (inRing < 3) k = Math.min(3, k + 1);
      if (noise(x / 5, y / 5, 13) > 0.78) k = Math.max(0, k - 1);
      p.set(x, y, STONE[k]);
    }
  return { base: p.canvas(), emissive: null, ox: 0, oy: 0, scale: 0.5 };
}

// ------------------------------------------------------------------------------------- rocks etc.
const ROCK: RGB[] = [[74, 76, 82], [104, 106, 110], [136, 136, 138], [170, 168, 164]];

function rockBlob(p: Px, cx: number, cy: number, rx: number, ry: number, seed: number, moss = 0.3): void {
  for (let y = -ry; y <= ry; y++)
    for (let x = -rx; x <= rx; x++) {
      const u = x / rx;
      const v = y / ry;
      const wob = (noise((cx + x) / 6, (cy + y) / 6, seed) - 0.5) * 0.35;
      if (u * u + v * v > 1 + wob) continue;
      let k = shade(u, v);
      // Facets: a crisp break line across the stone.
      if (Math.abs(u * 0.7 + v + 0.1) < 0.06) k = Math.max(0, k - 1);
      let c = ROCK[k];
      if (v < -0.1 && noise((cx + x) / 4, (cy + y) / 4, seed + 3) > 1 - moss) c = MOSS[k > 1 ? 2 : 1];
      p.set(cx + x, cy + y, c);
    }
}

/** A big boulder, 2 x 2 tiles, mossy on top. */
export function boulder(): ObjectArt {
  const W = 2 * D;
  const H = 2 * D + 16;
  const p = new Px(W, H);
  rockBlob(p, 32, 46, 28, 26, 31, 0.4);
  rockBlob(p, 50, 64, 10, 8, 32, 0.2);
  return art(p, null, 0, H - 2 * D);
}

/** A pile of rocks, 2 x 1. */
export function rockPile(): ObjectArt {
  const W = 2 * D;
  const H = D + 14;
  const p = new Px(W, H);
  rockBlob(p, 20, 28, 15, 12, 41, 0.25);
  rockBlob(p, 44, 32, 13, 10, 42, 0.2);
  rockBlob(p, 32, 38, 9, 6, 43, 0.1);
  return art(p, null, 0, H - D);
}

/** Pebbles scattered on the ground (flat), 2 x 2. */
export function pebbles(): ObjectArt {
  const W = 2 * D;
  const H = 2 * D;
  const p = new Px(W, H);
  for (let i = 0; i < 26; i++) {
    const x = 4 + hash(i, 1, 51) * (W - 8);
    const y = 4 + hash(i, 2, 51) * (H - 8);
    const r = 1.5 + hash(i, 3, 51) * 2.5;
    for (let yy = -r; yy <= r; yy++)
      for (let xx = -r - 1; xx <= r + 1; xx++) if ((xx * xx) / ((r + 1) * (r + 1)) + (yy * yy) / (r * r) <= 1) p.set(x + xx, y + yy, ROCK[yy < -r / 3 ? 3 : yy > r / 3 ? 0 : hash(i, 4, 51) > 0.5 ? 2 : 1]);
  }
  return art(p, null, 0, 0);
}

/** A tree stump with rings and roots. */
export function stump(): ObjectArt {
  const W = 40;
  const H = 40;
  const p = new Px(W, H);
  const cx = 20;
  for (const [a, l] of [[0.3, 9], [2.6, 8], [1.6, 6], [-0.4, 7]] as [number, number][])
    for (let t = 0; t < l; t += 0.5) p.set(cx + Math.cos(a) * (10 + t), 30 + Math.sin(a) * 3 + t * 0.3, BARK[t < l / 2 ? 2 : 1]);
  for (let y = 16; y < 32; y++) for (let x = cx - 10; x <= cx + 10; x++) p.set(x, y, BARK[shade((x - cx) / 10, 0)]);
  for (let y = -5; y <= 5; y++)
    for (let x = -10; x <= 10; x++) {
      const r = Math.hypot(x / 10, y / 5);
      if (r > 1) continue;
      p.set(cx + x, 16 + y, r > 0.85 ? BARK[3] : Math.floor(r * 5) % 2 ? [190, 152, 104] : [166, 128, 84]);
    }
  return art(p, null, 4, H - D);
}

/** A stack of split firewood, 2 x 1. */
export function firewood(): ObjectArt {
  const W = 2 * D;
  const H = D + 18;
  const p = new Px(W, H);
  const rows = [[44, 4], [37, 3], [30, 2]] as const;
  rows.forEach(([y, n], ri) => {
    for (let i = 0; i < n; i++) {
      const x = 32 - (n - 1) * 7 + i * 14 + (ri % 2) * 0;
      for (let yy = -6; yy <= 6; yy++)
        for (let xx = -6; xx <= 6; xx++) {
          const r = Math.hypot(xx, yy) / 6;
          if (r > 1) continue;
          p.set(x + xx, y + yy, r > 0.8 ? BARK[1] : Math.floor(r * 3) % 2 ? [196, 156, 104] : [172, 132, 84]);
        }
    }
  });
  return art(p, null, 0, H - D);
}

/** An iron torch: a black iron pole with a lit bowl. */
export function ironTorch(): ObjectArt {
  const W = D;
  const H = 84;
  const p = new Px(W, H);
  const em = new Px(W, H);
  const cx = 16;
  for (let y = 22; y < 80; y++) for (let x = cx - 1; x <= cx + 1; x++) p.set(x, y, IRON[x === cx - 1 ? 3 : x === cx ? 2 : 0]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    for (let t = 0; t < 7; t++) p.set(cx + Math.cos(a) * t, 79 + Math.sin(a) * t * 0.3, IRON[1]);
  }
  for (let y = 16; y < 23; y++) {
    const half = 7 - (y - 16) * 0.7;
    for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) p.set(x, y, IRON[y === 16 ? 3 : x < cx ? 2 : 1]);
  }
  flame(p, em, cx, 16, 16, 6, 2.1);
  flame(p, em, cx - 2, 14, 8, 2.5, 0.7);
  return art(p, em, 0, H - D);
}

/** Bonfire flames on their own (a bed of coals); the flames are animated on top, like the bonfire. */
export function flamesOnly(): ObjectArt {
  const W = 3 * D;
  const H = 3 * D;
  const p = new Px(W, H);
  const em = new Px(W, H);
  for (let y = -20; y <= 20; y++)
    for (let x = -28; x <= 28; x++) {
      const r = Math.hypot(x / 28, y / 20);
      if (r > 1) continue;
      const hot = noise((48 + x) / 4, (48 + y) / 4, 15) > 0.42;
      const c: RGB = hot ? (r < 0.45 ? [255, 196, 90] : [236, 108, 42]) : [62, 42, 34];
      p.set(48 + x, 52 + y, c);
      if (hot) em.set(48 + x, 52 + y, [255, 150, 60], 230);
    }
  return { base: p.canvas(), emissive: em.canvas(), ox: 0, oy: 0, scale: 0.5 };
}
