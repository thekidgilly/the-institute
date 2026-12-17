/**
 * Furniture and doors in the front-facing style. Every piece is a small sprite: a lit top face, a
 * darker front face, crisp details, and a near-black outline traced around it so it pops off the
 * floor. Screens and lamps also go on an emissive twin that glows through the lighting.
 *
 * A sprite's bottom edge sits on the bottom edge of the piece's footprint; taller pieces rise up
 * the screen over whatever stands behind them. The scene places the image at
 * (o.x * T - ox, o.y * T - oy) and sorts it by its footprint's bottom edge.
 */
import { fxEffect } from '../fx';
import { polishedStill } from '../fxPolish';
import { paintGroundPiece } from './groundsArt';
import { operationsAnchor, biodomeAnchor, artDensity, hallAnchor, hallUnderlay, hasLicensed, sprite } from '../licensed';
const OUT_DARK = '#11111a';
import type { FacilityObject } from '@institute/shared';
import { FACE_DROP, T } from './front';
import { hires, withoutOutline } from './hires';
import { dk, h2, INNER, lt, OUT, pick, Spr } from './paint';

export interface ObjectArt {
  base: HTMLCanvasElement;
  emissive: HTMLCanvasElement | null;
  /** Offset of the footprint's top-left corner inside the image, in image pixels. */
  ox: number;
  oy: number;
  /**
   * World pixels per image pixel. Painted pieces are drawn at 16 px per tile (1); art-pack pieces
   * are composed at 32 px per tile, the packs' own resolution, and shown at half size (0.5) so
   * none of their detail is thrown away.
   */
  scale?: number;
  /** Laid flat under everyone at the same place: what a cut-out piece's rectangle used to cover. */
  under?: HTMLCanvasElement;
  /** False: no drop shadow (a piece cut from a painting that already has its own shadows). */
  shadow?: boolean;
  /** Drawn with smooth filtering (painted, not pixel, art: no stair-stepped edges when zoomed). */
  smooth?: boolean;
}

/** Flat pieces lie on the floor under everyone. */
export const FLAT_TYPES = new Set(['rug', 'drain', 'stage', 'ritual-circle', 'light-panel']);

// Palette.
// Mike's reference sets one palette for the whole facility: cream tops, navy fronts, grey steel,
// blue screens and red accents. The old wood names stay so every painter picks the new colours.
const WOOD = { t: '#e4dfcf', f: '#33405a', hi: '#5a6d90' };
const WALNUT = { t: '#3c4b66', f: '#26324a', hi: '#56688a' };
const WHITE = { t: '#f1f4f6', f: '#c7d0d8' };
const STEEL = { t: '#bcc4cb', f: '#8b959f' };
const DARK = { t: '#3d4a5e', f: '#28323f' };
const TEAL = { t: '#4a6f96', f: '#2f4a6a' };
/** Sci-fi furniture, like the reference: cream tops over navy fronts. */
const SCI = { t: '#ece7d8', f: '#2f3b52', p: '#3f4e6a', hi: '#5a6d90' };
const SCI_ROOMS = new Set(['security', 'memory-lab', 'sim-lab', 'exp-a', 'exp-b', 'observation', 'medical', 'isolation', 'training', 'interview']);
const isSci = (o: FacilityObject) => SCI_ROOMS.has(o.roomId) || true;
const SCREEN = '#3fb6ff';
const SCREEN_HI = '#b8f0ff';
const GREEN_SCREEN = '#5fe08a';
const BOOKS = ['#c8463a', '#3f78c0', '#e0b040', '#4a9a5a', '#8a4ab0', '#e07a3a', '#2e5a8a', '#d8d0b8'];
const LEAF = { a: '#4f9a3e', b: '#6fbc4e', c: '#3a7a30', d: '#9ad86a' };

interface Frame {
  s: Spr;
  /** Footprint left, top, width, height and bottom (floor line) in sprite pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
  bot: number;
  ox: number;
  oy: number;
}


const GOLD = '#d8b44a';
const GOLD_DK = '#8a6a2a';

/** A lit candle standing on y (its base), flame glowing. */
function candle(s: Spr, x: number, y: number, h: number): void {
  s.r(x, y - h, 2, h, '#ece4d0').vl(x + 1, y - h, y - 1, '#c8c0aa');
  s.glow(x, y - h - 2, 2, 2, '#ffb84a');
  s.glow(x, y - h - 3, 1, 1, '#fff0a0');
}

function ring(s: Spr, cx: number, cy: number, r: number, col: string): void {
  const n = Math.max(24, Math.round(r * 7));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    s.p(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), col);
  }
}

function line(s: Spr, x0: number, y0: number, x1: number, y1: number, col: string): void {
  const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)));
  for (let i = 0; i <= n; i++) s.p(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), col);
}

function frame(o: { w: number; h: number }, rise: number, pad = 2): Frame {
  const w = o.w * T;
  const h = o.h * T;
  const s = new Spr(w + pad * 2, h + rise + pad * 2);
  return { s, x: pad, y: pad + rise, w, h, bot: pad + rise + h, ox: pad, oy: pad + rise };
}

function done(f: Frame, outline = true): ObjectArt {
  if (outline) f.s.outline();
  return { base: f.s.c, emissive: f.s.emissive, ox: f.ox, oy: f.oy };
}

/** A box resting on the floor line: top face `d` deep, front `h` tall, inset from the footprint. */
function solid(f: Frame, x: number, w: number, d: number, h: number, top: string, front: string, opts?: { rim?: boolean; base?: boolean }, lift = 0): { top: number; front: number } {
  const y = f.bot - h - d - lift;
  f.s.box(x, y, w, d, h, top, front, opts);
  return { top: y, front: y + d };
}

function monitor(s: Spr, x: number, y: number, w = 10, h = 8, col = SCREEN): void {
  s.r(x, y, w, h, '#161a24');
  s.glow(x + 1, y + 1, w - 2, h - 3, dk(col, 0.12));
  s.glow(x + 1, y + 1, w - 2, 1, lt(col, 0.35));
  for (let i = 0; i < h - 5; i += 2) s.glow(x + 2, y + 3 + i, Math.max(2, w - 5 - ((i * 3 + w) % 4)), 1, lt(col, 0.5));
  if (w >= 10) s.glow(x + w - 4, y + h - 5, 2, 1, '#ffd04a');
  s.r(x + Math.floor(w / 2) - 1, y + h, 2, 2, '#3a4252');
  s.r(x + Math.floor(w / 2) - 3, y + h + 1, 6, 1, '#3a4252');
}

function keyboard(s: Spr, x: number, y: number, w = 10): void {
  s.r(x, y, w, 3, '#cfd4dc');
  s.hl(x, x + w - 1, y + 2, '#9aa1ac');
  for (let i = 1; i < w - 1; i += 2) s.p(x + i, y + 1, '#7f8794');
}

/** An office chair seen from behind (the sitter faces up the screen), feet on the floor line `bot`. */
function chairBack(s: Spr, cx: number, bot: number, accent = '#c8463a'): void {
  s.r(cx - 4, bot - 2, 8, 1, '#2a2e38');
  s.p(cx - 5, bot - 1, '#2a2e38').p(cx + 4, bot - 1, '#2a2e38').p(cx, bot - 1, '#2a2e38');
  s.r(cx - 5, bot - 12, 10, 6, '#2c3446');
  s.hl(cx - 4, cx + 3, bot - 12, '#4a566e');
  s.r(cx - 6, bot - 11, 1, 5, accent).r(cx + 5, bot - 11, 1, 5, accent);
  s.r(cx - 5, bot - 8, 10, 6, '#232a3a');
  s.hl(cx - 5, cx + 4, bot - 8, '#4a566e');
  s.r(cx - 3, bot - 6, 6, 2, '#2f3850');
}

function leaves(s: Spr, cx: number, cy: number, r: number, seed: number, pal = LEAF): void {
  s.ell(cx, cy, r, r * 0.85, pal.c);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + seed;
    s.ell(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.45 - 1, r * 0.5, r * 0.42, pal.a);
  }
  s.ell(cx - r * 0.2, cy - r * 0.3, r * 0.5, r * 0.4, pal.b);
  for (let i = 0; i < 5; i++) s.p(Math.round(cx - r * 0.5 + h2(i, seed * 10) * r), Math.round(cy - r * 0.6 + h2(seed * 10, i) * r * 0.6), pal.d);
}

function pot(s: Spr, cx: number, bot: number, w = 8, h = 6, col = '#c8683a'): void {
  s.r(cx - w / 2, bot - h, w, h, col);
  s.r(cx - w / 2, bot - h, w, 2, lt(col, 0.2));
  s.r(cx - w / 2 + 1, bot - 1, w - 2, 1, dk(col, 0.25));
}

function books(s: Spr, x: number, y: number, w: number, h: number, seed: number): void {
  let i = 0;
  for (let bx = x; bx < x + w; ) {
    const bw = h2(i, seed, 3) < 0.3 ? 2 : 1;
    const bh = h - Math.floor(h2(i, seed, 4) * 2);
    if (h2(i, seed, 5) < 0.08) {
      bx += 2;
      i++;
      continue;
    }
    s.r(bx, y + (h - bh), Math.min(bw, x + w - bx), bh, pick(BOOKS, h2(i, seed, 6)));
    bx += bw;
    i++;
  }
}

// ---------------------------------------------------------------- pieces

type Painter = (o: FacilityObject, seed: number) => ObjectArt;

const P: Partial<Record<string, Painter>> = {
  desk(o, seed) {
    const sci = isSci(o);
    const c = sci ? SCI : WOOD;
    const f = frame(o, 14);
    const { top, front } = solid(f, f.x, f.w, 11, 9, c.t, c.f);
    // Drawer pedestals with handles.
    for (const dx of [f.x + 2, f.x + f.w - 12]) {
      f.s.r(dx, front + 2, 10, 6, sci ? SCI.p : dk(WOOD.f, 0.1)).hl(dx, dx + 9, front + 2, sci ? SCI.hi : WOOD.hi);
      f.s.hl(dx, dx + 9, front + 5, INNER).r(dx + 4, front + 3, 2, 1, '#d8dce4').r(dx + 4, front + 6, 2, 1, '#d8dce4');
    }
    const mx = f.x + Math.floor(f.w / 2) - 6;
    monitor(f.s, mx, top - 8, 12, 9);
    keyboard(f.s, mx + 1, top + 5, 10);
    f.s.r(mx + 13, top + 6, 2, 3, '#cfd4dc');
    f.s.r(f.x + 3, top + 2, 7, 6, '#f6f4ec').r(f.x + 4, top + 3, 5, 1, '#9aa2ac').r(f.x + 4, top + 5, 4, 1, '#9aa2ac');
    if (f.w > 40) {
      f.s.r(f.x + f.w - 9, top - 4, 2, 8, '#3a3f4c').r(f.x + f.w - 12, top - 7, 7, 4, '#2f7a6a').r(f.x + f.w - 12, top - 7, 7, 1, '#4fa08a');
      f.s.glow(f.x + f.w - 11, top - 3, 5, 1, '#ffe0a0');
    }
    f.s.r(f.x + f.w - 16, top + 3, 3, 3, h2(seed, 1) < 0.5 ? '#e05a4a' : '#f4f2ea').p(f.x + f.w - 15, top + 3, '#ffffff');
    return done(f);
  },
  workstation(o, seed) {
    const sci = o.variant === 1 || isSci(o);
    const c = sci ? SCI : WOOD;
    const f = frame(o, 14);
    const { top, front } = solid(f, f.x, f.w, 10, 9, c.t, c.f);
    f.s.r(f.x + 2, front + 2, 9, 6, sci ? SCI.p : dk(WOOD.f, 0.1)).hl(f.x + 2, f.x + 10, front + 2, sci ? SCI.hi : WOOD.hi);
    f.s.r(f.x + 5, front + 4, 3, 1, '#d8dce4');
    if (sci) f.s.glow(f.x + f.w - 6, front + 3, 2, 1, '#ffd04a').glow(f.x + f.w - 9, front + 3, 2, 1, '#7dffb0');
    monitor(f.s, f.x + 4, top - 8, 12, 9, sci ? '#5fd6ff' : SCREEN);
    if (h2(seed, 2) < 0.6) monitor(f.s, f.x + 18, top - 7, 10, 8, sci ? '#7dffb0' : SCREEN);
    keyboard(f.s, f.x + 5, top + 4, 10);
    f.s.r(f.x + 20, top + 3, 5, 4, '#f6f4ec').r(f.x + 21, top + 4, 3, 1, '#9aa2ac');
    chairBack(f.s, f.x + 10, f.bot + 1);
    return done(f);
  },
  console(o, seed) {
    const vertical = o.h > o.w;
    const f = frame(o, 8);
    if (vertical) {
      solid(f, f.x + 1, f.w - 2, f.h - 6, 12, '#e3e8ec', '#2f3b52');
      for (let y = f.y - 6; y < f.bot - 16; y += 14) {
        f.s.r(f.x + 3, y + 2, f.w - 6, 10, '#161a24');
        f.s.glow(f.x + 4, y + 3, f.w - 8, 8, dk(pick([SCREEN, GREEN_SCREEN, '#ffb84a'], h2(y, seed)), 0.1));
        for (let i = 0; i < 3; i++) f.s.glow(f.x + 5, y + 5 + i * 2, f.w - 11 - i, 1, SCREEN_HI);
      }
      return done(f);
    }
    const { top, front } = solid(f, f.x, f.w, 10, 10, '#2c3a50', '#e2e7ec');
    for (let x = f.x + 2; x < f.x + f.w - 8; x += 12) {
      f.s.r(x - 1, top, 11, 7, '#161a24');
      const c = pick([SCREEN, GREEN_SCREEN, '#5fd6ff'], h2(x, seed));
      f.s.glow(x, top + 1, 9, 5, dk(c, 0.1));
      f.s.glow(x + 1, top + 2, 5, 1, SCREEN_HI).glow(x + 1, top + 4, 3, 1, lt(c, 0.4));
      for (let i = 0; i < 3; i++) f.s.glow(x + 1 + i * 3, top + 8, 1, 1, pick(['#ff5a4a', '#ffd04a', '#7dffb0'], h2(i, x)));
    }
    for (let x = f.x + 3; x < f.x + f.w - 3; x += 6) f.s.r(x, front + 3, 4, 5, '#b9c3cd').hl(x, x + 3, front + 3, '#f4f7f9').hl(x, x + 3, front + 7, '#8b96a2');
    return done(f);
  },
  'crt-bank'(o, seed) {
    const f = frame(o, 16);
    const { top } = solid(f, f.x, f.w, 9, 8, '#7a6a58', '#5a4c3e');
    for (let x = f.x + 1; x + 13 <= f.x + f.w; x += 14) {
      f.s.box(x, top - 13, 13, 4, 11, '#c8c2b0', '#a8a290');
      f.s.r(x + 2, top - 8, 9, 6, '#1a2a1e');
      f.s.glow(x + 3, top - 7, 7, 4, o.variant === 2 ? '#ffb84a' : GREEN_SCREEN);
      f.s.glow(x + 4, top - 6, 3, 1, '#d0ffe0');
      if (h2(x, seed) < 0.5) f.s.glow(x + 4, top - 4, 4, 1, '#b0ffc8');
    }
    return done(f);
  },
  chair(o) {
    const f = frame(o, 10);
    const cx = f.x + 8;
    const sci = isSci(o);
    const seat = sci ? '#2c3446' : '#8a5a3a';
    const hi = sci ? '#4a566e' : '#b07a52';
    // Backrest above the seat (the sitter faces down the screen).
    f.s.r(cx - 5, f.bot - 17, 10, 7, seat).hl(cx - 5, cx + 4, f.bot - 17, hi).r(cx - 3, f.bot - 15, 6, 3, dk(seat, 0.12));
    f.s.r(cx - 5, f.bot - 10, 10, 5, lt(seat, 0.08)).hl(cx - 5, cx + 4, f.bot - 10, hi);
    if (sci) f.s.r(cx - 6, f.bot - 11, 1, 5, '#c8463a').r(cx + 5, f.bot - 11, 1, 5, '#c8463a');
    f.s.r(cx - 1, f.bot - 5, 2, 3, '#3a3f48').r(cx - 4, f.bot - 2, 8, 1, '#3a3f48');
    return done(f);
  },
  'gaming-chair'(o) {
    const f = frame(o, 14);
    const cx = f.x + 8;
    f.s.r(cx - 6, f.bot - 20, 12, 12, '#2a2a30').r(cx - 3, f.bot - 20, 6, 12, '#d03a3a').r(cx - 4, f.bot - 18, 8, 2, '#1a1a20');
    f.s.r(cx - 6, f.bot - 8, 12, 4, '#2a2a30').r(cx - 6, f.bot - 8, 12, 1, '#50505a');
    f.s.r(cx - 1, f.bot - 4, 2, 3, '#3a3f48').r(cx - 5, f.bot - 2, 10, 1, '#3a3f48');
    return done(f);
  },
  armchair(o) {
    const f = frame(o, 10);
    const c = '#8a4a36';
    f.s.r(f.x + 1, f.bot - 17, 14, 9, dk(c, 0.1)).r(f.x + 1, f.bot - 17, 14, 2, lt(c, 0.15));
    solid(f, f.x + 1, 14, 6, 5, lt(c, 0.1), dk(c, 0.15));
    f.s.r(f.x, f.bot - 13, 3, 10, c).r(f.x + 13, f.bot - 13, 3, 10, c);
    return done(f);
  },
  sofa(o) {
    const f = frame(o, 12);
    const c = TEAL;
    // Back cushions, seat cushions, arms, a throw pillow.
    f.s.r(f.x + 1, f.bot - 19, f.w - 2, 9, c.f).hl(f.x + 1, f.x + f.w - 2, f.bot - 19, lt(c.t, 0.2)).hl(f.x + 1, f.x + f.w - 2, f.bot - 18, lt(c.t, 0.05));
    for (let x = f.x + 4; x < f.x + f.w - 4; x += 15) f.s.r(x, f.bot - 17, 12, 6, c.t).hl(x, x + 11, f.bot - 17, lt(c.t, 0.2)).vl(x + 11, f.bot - 17, f.bot - 12, dk(c.t, 0.12));
    solid(f, f.x + 1, f.w - 2, 6, 6, c.t, c.f);
    for (let x = f.x + 1 + 15; x < f.x + f.w - 4; x += 15) f.s.vl(x, f.bot - 12, f.bot - 7, INNER);
    f.s.r(f.x, f.bot - 15, 4, 13, c.f).r(f.x, f.bot - 15, 4, 2, lt(c.t, 0.15)).r(f.x + f.w - 4, f.bot - 15, 4, 13, c.f).r(f.x + f.w - 4, f.bot - 15, 4, 2, lt(c.t, 0.15));
    f.s.r(f.x + 6, f.bot - 15, 7, 5, '#e8c86a').hl(f.x + 6, f.x + 12, f.bot - 15, '#f8e8a0').p(f.x + 9, f.bot - 13, '#c8a040');
    f.s.r(f.x + 2, f.bot - 1, 2, 1, '#2a2e38').r(f.x + f.w - 4, f.bot - 1, 2, 1, '#2a2e38');
    return done(f);
  },
  sectional(o) {
    const f = frame(o, 10);
    const c = { t: '#5a6a8a', f: '#3e4a66' };
    // Back along the top, return down the left.
    f.s.r(f.x + 1, f.y - 9, f.w - 2, 9, c.f).r(f.x + 1, f.y - 9, f.w - 2, 2, lt(c.t, 0.1));
    f.s.r(f.x + 1, f.y, f.w - 2, 12, c.t);
    f.s.r(f.x + 1, f.y, 14, f.h - 2, c.t).r(f.x + 1, f.bot - 6, 14, 5, c.f);
    f.s.r(f.x + 1, f.y + 12, f.w - 2, 4, c.f);
    for (let x = f.x + 17; x < f.x + f.w - 4; x += 16) f.s.vl(x, f.y, f.y + 11, dk(c.t, 0.15));
    f.s.r(f.x + 20, f.y + 1, 7, 4, '#e8c86a').r(f.x + 3, f.y + 20, 8, 5, '#d8604a');
    return done(f);
  },
  'coffee-table'(o) {
    const f = frame(o, 4);
    const { top } = solid(f, f.x + 3, f.w - 6, f.h - 8, 5, WALNUT.t, WALNUT.f);
    f.s.r(f.x + 8, top + 3, 6, 4, '#f4f2ea').r(f.x + f.w - 14, top + 4, 4, 4, '#e0e4e8').ell(f.x + f.w / 2, top + 8, 3, 2, '#c84a3a');
    return done(f);
  },
  table(o, seed) {
    const sci = isSci(o);
    const c = sci ? { t: '#d9dde4', f: '#6f7b8c' } : WOOD;
    const f = frame(o, 6);
    const { top, front } = solid(f, f.x + 1, f.w - 2, f.h - 7, 5, c.t, c.f);
    if (!sci) for (let y = top + 3; y < front - 2; y += 4) f.s.hl(f.x + 3, f.x + f.w - 4, y, dk(c.t, 0.06));
    // Legs below the apron.
    f.s.r(f.x + 2, front + 5, 2, 2, dk(c.f, 0.2)).r(f.x + f.w - 4, front + 5, 2, 2, dk(c.f, 0.2));
    // Papers, a mug, a tablet and a fruit bowl.
    f.s.r(f.x + 5, top + 3, 7, 6, '#f6f4ec').r(f.x + 6, top + 4, 5, 1, '#9aa2ac').r(f.x + 6, top + 6, 4, 1, '#9aa2ac');
    f.s.r(f.x + f.w - 13, top + 4, 7, 5, '#20283a').glow(f.x + f.w - 12, top + 5, 5, 3, '#5fd6ff');
    f.s.r(f.x + f.w / 2 - 1, top + 9, 3, 3, h2(seed, 3) < 0.5 ? '#c84a3a' : '#3a7ac8').p(f.x + f.w / 2 - 1, top + 9, '#ffffff');
    if (f.h >= 32) {
      f.s.ell(f.x + f.w / 2 + 6, top + 15, 4, 2.5, '#e8e4dc').p(f.x + f.w / 2 + 4, top + 14, '#e0b040').p(f.x + f.w / 2 + 7, top + 14, '#c84a3a').p(f.x + f.w / 2 + 6, top + 15, '#6aa84a');
    }
    return done(f);
  },
  'cafeteria-table'(o) {
    const f = frame(o, 6);
    const bench = (y: number) => {
      f.s.r(f.x + 2, y, f.w - 4, 4, '#3f7f9a').hl(f.x + 2, f.x + f.w - 3, y, '#6ab0cc').hl(f.x + 2, f.x + f.w - 3, y + 3, '#2a5a70');
      f.s.r(f.x + 4, y + 4, 2, 1, '#2a3038').r(f.x + f.w - 6, y + 4, 2, 1, '#2a3038');
    };
    bench(f.y - 3);
    const { top, front } = solid(f, f.x, f.w, f.h - 14, 6, '#f4f2ea', '#b9bfc6', undefined, 5);
    f.s.hl(f.x + 1, f.x + f.w - 2, top + Math.floor((f.h - 14) / 2), '#e2dfd4');
    bench(f.bot - 5);
    for (let x = f.x + 6; x < f.x + f.w - 8; x += 16) {
      for (const ty of [top + 2, top + (f.h - 14) - 7]) {
        f.s.r(x, ty, 8, 5, '#c9ced6').hl(x, x + 7, ty, '#eef0f3');
        f.s.r(x + 1, ty + 1, 3, 3, pick(['#c8683a', '#6aa84a', '#e0b040'], h2(x, ty))).r(x + 5, ty + 1, 2, 2, pick(['#f4e8c8', '#c84a3a'], h2(ty, x)));
      }
    }
    void front;
    return done(f);
  },
  counter(o) {
    const f = frame(o, 8);
    const { top, front } = solid(f, f.x, f.w, 10, 12, '#dfe4e8', '#5a6a80');
    f.s.hl(f.x + 1, f.x + f.w - 2, top + 1, '#f4f6f8');
    for (let x = f.x + 3; x < f.x + f.w - 10; x += 12) {
      f.s.r(x, top + 2, 10, 6, '#8a949e').r(x + 1, top + 3, 8, 4, pick(['#e0b040', '#c8683a', '#6aa84a', '#f2ead0'], h2(x, 5)));
      f.s.p(x + 2, top + 3, '#ffffff').p(x + 6, top + 5, dk(pick(['#e0b040', '#c8683a', '#6aa84a'], h2(x, 6)), 0.2));
    }
    // Sneeze guard and the cabinet doors below.
    f.s.hl(f.x + 2, f.x + f.w - 3, top - 2, '#bfe8f4').hl(f.x + 2, f.x + f.w - 3, top - 3, '#e8f8fc');
    for (let x = f.x + 4; x < f.x + f.w - 4; x += 16) f.s.r(x, front + 3, 12, 7, '#6a7a90').hl(x, x + 11, front + 3, '#8a9ab0').r(x + 5, front + 6, 2, 1, '#d8dce4');
    f.s.glow(f.x + 2, front + 1, f.w - 4, 1, '#ffe8b0');
    return done(f);
  },
  bookshelf(o, seed) {
    const f = frame(o, 18);
    const { top, front } = solid(f, f.x, f.w, 5, 27, WALNUT.t, WALNUT.f);
    for (let i = 0; i < 4; i++) {
      const y = front + 2 + i * 6;
      f.s.r(f.x + 2, y, f.w - 4, 5, dk(WALNUT.f, 0.25));
      books(f.s, f.x + 2, y, f.w - 4, 5, seed + i * 13);
      f.s.hl(f.x + 1, f.x + f.w - 2, y + 5, WALNUT.hi);
    }
    for (let x = f.x + 16; x < f.x + f.w - 2; x += 16) f.s.vl(x, front + 1, f.bot - 2, WALNUT.f);
    void top;
    return done(f);
  },
  shelf(o, seed) {
    const v = o.variant ?? 0;
    const f = frame(o, 18);
    const frameC = v === 1 ? WALNUT : v === 2 ? WHITE : v === 4 ? WOOD : STEEL;
    const { front } = solid(f, f.x, f.w, 5, 26, frameC.t, frameC.f);
    for (let i = 0; i < 4; i++) {
      const y = front + 2 + i * 6;
      f.s.r(f.x + 2, y, f.w - 4, 5, dk(frameC.f, 0.3));
      if (v === 1) books(f.s, f.x + 2, y, f.w - 4, 5, seed + i * 7);
      else if (v === 2) {
        for (let x = f.x + 3; x < f.x + f.w - 3; x += 4) {
          const c = pick(['#7dffb0', '#5fd6ff', '#ffb84a', '#e8e8f0'], h2(x, i + seed));
          f.s.r(x, y + 1, 3, 4, '#dfeef4').r(x, y + 3, 3, 2, c);
        }
      } else if (v === 3) {
        for (let x = f.x + 2; x < f.x + f.w - 2; x += 3) f.s.r(x, y + 1, 2, 4, pick(['#e8dcb8', '#c8b088', '#f2ead4', '#d86a4a'], h2(x, i + seed)));
      } else if (v === 4) {
        for (let x = f.x + 3; x < f.x + f.w - 3; x += 4) f.s.ell(x + 1.5, y + 3, 1.5, 2, pick(['#f4f4f0', '#e8e0d0', '#c8463a'], h2(x, i)));
      } else {
        for (let x = f.x + 2; x < f.x + f.w - 3; x += 6) f.s.r(x, y + 1, 5, 4, pick(['#c8a070', '#5a8ac8', '#e8e0c8', '#6aa84a', '#d8604a'], h2(x, i + seed)));
      }
      f.s.hl(f.x + 1, f.x + f.w - 2, y + 5, frameC.t);
    }
    return done(f);
  },
  locker(o, seed) {
    const c = pick([{ t: '#6f8fa8', f: '#4f6f8a' }, { t: '#7a8f6a', f: '#5a6f4c' }], h2(seed, 1));
    if (o.h > o.w) {
      const f = frame(o, 26);
      const { top } = solid(f, f.x + 1, f.w - 2, f.h - 4, 30, c.t, c.f);
      for (let y = top + 8; y < top + f.h - 6; y += 8) f.s.hl(f.x + 2, f.x + f.w - 3, y, dk(c.t, 0.2));
      for (let y = top + 3; y < top + f.h - 8; y += 8) f.s.r(f.x + 4, y, 8, 1, lt(c.t, 0.15));
      return done(f);
    }
    const f = frame(o, 22);
    const { front } = solid(f, f.x, f.w, 5, 30, c.t, c.f);
    for (let x = f.x; x < f.x + f.w; x += 8) {
      f.s.vl(x, front + 1, f.bot - 2, dk(c.f, 0.3));
      for (let i = 0; i < 3; i++) f.s.hl(x + 2, x + 5, front + 3 + i * 2, dk(c.f, 0.22));
      f.s.r(x + 5, front + 14, 1, 4, '#d8dee4');
      f.s.r(x + 2, front + 22, 4, 1, dk(c.f, 0.2));
    }
    return done(f);
  },
  'filing-cabinet'(o) {
    const f = frame(o, 6);
    if (o.h > o.w) {
      const { top } = solid(f, f.x + 1, f.w - 2, f.h - 10, 14, STEEL.t, STEEL.f);
      for (let y = top + 3; y < top + f.h - 12; y += 16) f.s.r(f.x + 3, y, f.w - 6, 10, lt(STEEL.t, 0.05)).hl(f.x + 4, f.x + f.w - 5, y + 5, STEEL.f);
      return done(f);
    }
    const { front } = solid(f, f.x, f.w, 8, 14, STEEL.t, STEEL.f);
    for (let x = f.x; x < f.x + f.w; x += 16) {
      f.s.vl(x, front, f.bot - 1, dk(STEEL.f, 0.15));
      for (let i = 0; i < 2; i++) f.s.r(x + 3, front + 2 + i * 6, 10, 4, lt(STEEL.f, 0.12)).r(x + 6, front + 3 + i * 6, 4, 1, '#5a646e');
    }
    f.s.r(f.x + 4, front - 6, 6, 4, '#f4f2ea');
    return done(f);
  },
  cabinet(o, seed) {
    const v = o.variant ?? 0;
    const c = v === 1 ? WOOD : v === 2 ? { t: SCI.t, f: SCI.f } : STEEL;
    const f = frame(o, 12);
    const { top, front } = solid(f, f.x + 1, f.w - 2, 8, 12, c.t, c.f);
    const panel = v === 2 ? SCI.p : lt(c.f, 0.1);
    f.s.r(f.x + 3, front + 2, f.w - 6, 4, panel).r(f.x + 3, front + 7, f.w - 6, 4, panel);
    f.s.hl(f.x + 3, f.x + f.w - 4, front + 2, v === 2 ? SCI.hi : lt(c.f, 0.22)).hl(f.x + 3, f.x + f.w - 4, front + 7, v === 2 ? SCI.hi : lt(c.f, 0.22));
    f.s.r(f.x + 6, front + 4, 4, 1, v === 2 ? '#d8dce4' : dk(c.f, 0.35)).r(f.x + 6, front + 9, 4, 1, v === 2 ? '#d8dce4' : dk(c.f, 0.35));
    if (v === 2) f.s.glow(f.x + f.w - 5, front + 3, 1, 1, '#7dffb0');
    const r = h2(seed, 7);
    if (r < 0.35) {
      pot(f.s, f.x + 8, top + 5, 6, 4, '#e8eaee');
      leaves(f.s, f.x + 8, top - 1, 4, seed);
    } else if (r < 0.6) f.s.r(f.x + 3, top + 1, 8, 5, '#f6f4ec').r(f.x + 4, top + 2, 6, 1, '#9aa2ac').r(f.x + 4, top + 4, 4, 1, '#9aa2ac');
    else if (r < 0.85) monitor(f.s, f.x + 3, top - 4, 9, 7, v === 2 ? '#7dffb0' : SCREEN);
    return done(f);
  },
  boxes(o, seed) {
    const f = frame(o, 12);
    const bin = o.variant === 1;
    const a = bin ? { t: '#5a9ad8', f: '#3a72b0' } : { t: '#dcb070', f: '#b0844a' };
    solid(f, f.x + 1, 13, 6, 8, a.t, a.f);
    if (bin) f.s.r(f.x + 5, f.bot - 6, 5, 1, '#e8eef4');
    else f.s.vl(f.x + 7, f.bot - 14, f.bot - 9, '#e8d0a0').r(f.x + 3, f.bot - 6, 5, 3, '#f4ead4').hl(f.x + 4, f.x + 6, f.bot - 5, '#8a7a5a');
    const b2 = bin ? { t: '#eceef1', f: '#b8bcc0' } : a;
    if (h2(seed, 4) < 0.7) {
      f.s.box(f.x + 3, f.bot - 22, 10, 5, 7, b2.t, b2.f);
      if (!bin) f.s.vl(f.x + 8, f.bot - 22, f.bot - 18, '#e8d0a0').r(f.x + 5, f.bot - 15, 4, 2, '#d84a3a');
    }
    return done(f);
  },
  bin(o) {
    const f = frame(o, 4);
    f.s.r(f.x + 4, f.bot - 12, 8, 11, '#6a7a8a').r(f.x + 4, f.bot - 12, 8, 3, '#8a9aaa').r(f.x + 5, f.bot - 11, 6, 1, '#3a4450');
    f.s.r(f.x + 6, f.bot - 6, 4, 2, '#4a9a5a');
    return done(f);
  },
  printer(o) {
    const f = frame(o, 8);
    const { top, front } = solid(f, f.x + 1, 14, 9, 11, '#eceff1', '#b9c2c9');
    f.s.r(f.x + 3, top + 2, 10, 3, '#3a4250').hl(f.x + 3, f.x + 12, top + 2, '#5a6270');
    f.s.r(f.x + 4, top - 2, 8, 4, '#fafaf6').hl(f.x + 5, f.x + 10, top - 1, '#b0b4b8');
    f.s.r(f.x + 3, front + 3, 10, 2, '#8a949e').r(f.x + 3, front + 6, 10, 3, '#d8dde2').hl(f.x + 3, f.x + 12, front + 6, '#f4f6f8');
    f.s.glow(f.x + 12, top + 6, 1, 1, '#7dffb0').glow(f.x + 10, top + 6, 1, 1, '#ffd04a');
    return done(f);
  },
  'lab-bench'(o, seed) {
    const f = frame(o, 14);
    const { top, front } = solid(f, f.x, f.w, 10, 10, SCI.t, SCI.f);
    for (let x = f.x + 3; x < f.x + f.w - 4; x += 15) {
      f.s.r(x, front + 2, 12, 6, SCI.p).hl(x, x + 11, front + 2, SCI.hi);
      f.s.r(x + 4, front + 4, 4, 1, '#d8dce4');
    }
    if (o.variant === 1) {
      for (let x = f.x + 4; x < f.x + f.w - 6; x += 6) {
        const c = pick(['#7dffb0', '#5fd6ff', '#ff8ad8', '#ffd04a'], h2(x, seed));
        f.s.r(x, top - 5, 4, 9, '#dff0f6').r(x + 1, top - 6, 2, 1, '#dff0f6');
        f.s.r(x, top, 4, 4, c).p(x, top - 4, '#ffffff');
        if (h2(x, seed, 2) < 0.4) f.s.glow(x + 1, top + 1, 2, 2, lt(c, 0.3));
      }
    } else {
      // Microscope, sample rack, notebook, sample dish.
      f.s.r(f.x + 5, top + 2, 9, 3, '#3a4250').r(f.x + 8, top - 8, 3, 10, '#2a3140').r(f.x + 7, top - 9, 6, 2, '#4a5260').p(f.x + 9, top - 4, '#8a96a6');
      f.s.r(f.x + 18, top + 2, 11, 4, '#c8d0d8').hl(f.x + 18, f.x + 28, top + 2, '#e8edf1');
      for (let i = 0; i < 5; i++) f.s.r(f.x + 19 + i * 2, top - 2, 1, 4, pick(['#ff8ad8', '#7dffb0', '#5fd6ff'], i / 4));
      f.s.r(f.x + 33, top + 1, 9, 7, '#f6f4ec').r(f.x + 34, top + 2, 7, 1, '#7a8a9a').r(f.x + 34, top + 4, 5, 1, '#7a8a9a');
      f.s.ell(f.x + f.w - 5, top + 5, 2.5, 1.5, '#bfe8f4');
    }
    return done(f);
  },
  'equipment-rack'(o, seed) {
    const f = frame(o, 18);
    const { front } = solid(f, f.x + 1, 14, 6, 26, '#e3e8ec', SCI.f);
    f.s.r(f.x + 3, front + 2, 10, 8, '#161a24');
    const c = pick([SCREEN, GREEN_SCREEN, '#5fd6ff'], h2(seed, 1));
    f.s.glow(f.x + 4, front + 3, 8, 6, dk(c, 0.12));
    f.s.glow(f.x + 5, front + 4, 4, 1, SCREEN_HI).glow(f.x + 5, front + 6, 6, 1, lt(c, 0.45));
    for (let i = 0; i < 4; i++) {
      const y = front + 12 + i * 3;
      f.s.r(f.x + 3, y, 10, 2, SCI.p).hl(f.x + 3, f.x + 12, y, SCI.hi);
      f.s.glow(f.x + 4 + ((i * 3 + seed) % 7), y + 1, 1, 1, pick(['#7dffb0', '#ff5a4a', '#ffd04a', '#5fd6ff'], h2(i, seed)));
    }
    return done(f);
  },
  'specimen-tank'(o, seed) {
    const f = frame(o, 20);
    const liquid = pick(['#5fe0a0', '#5fd6ff', '#c88aff'], h2(seed, 2));
    f.s.r(f.x + 2, f.bot - 6, 12, 5, '#7a8794').r(f.x + 2, f.bot - 6, 12, 1, '#aab5bf');
    f.s.r(f.x + 3, f.bot - 30, 10, 24, '#cfeaf2');
    f.s.glow(f.x + 4, f.bot - 26, 8, 20, liquid);
    f.s.r(f.x + 5, f.bot - 25, 1, 17, lt(liquid, 0.4));
    f.s.r(f.x + 7, f.bot - 19, 3, 5, dk(liquid, 0.35)).p(f.x + 9, f.bot - 23, '#ffffff').p(f.x + 6, f.bot - 12, '#ffffff');
    f.s.r(f.x + 2, f.bot - 33, 12, 4, '#7a8794').r(f.x + 2, f.bot - 33, 12, 1, '#aab5bf');
    return done(f);
  },
  'side-table'(o, seed) {
    const f = frame(o, 14);
    const { top } = solid(f, f.x + 2, 12, 7, 8, WOOD.t, WOOD.f);
    if (h2(seed, 3) < 0.6) {
      f.s.r(f.x + 7, top - 5, 2, 7, '#5a5048');
      f.s.r(f.x + 4, top - 10, 8, 6, '#f0dca8').r(f.x + 4, top - 10, 8, 1, '#fff0c8');
      f.s.glow(f.x + 5, top - 5, 6, 1, '#ffe0a0');
    } else {
      pot(f.s, f.x + 8, top + 5, 6, 4, '#e8e4dc');
      leaves(f.s, f.x + 8, top - 1, 4, seed);
    }
    return done(f);
  },
  wardrobe(o) {
    const f = frame(o, 18);
    const { front } = solid(f, f.x, f.w, 5, 26, WOOD.t, WOOD.f);
    f.s.vl(f.x + f.w / 2, front + 2, f.bot - 3, dk(WOOD.f, 0.3));
    f.s.r(f.x + 3, front + 3, f.w / 2 - 5, f.bot - front - 7, lt(WOOD.f, 0.08)).r(f.x + f.w / 2 + 2, front + 3, f.w / 2 - 5, f.bot - front - 7, lt(WOOD.f, 0.08));
    f.s.r(f.x + f.w / 2 - 3, front + 12, 1, 3, '#e8d8a0').r(f.x + f.w / 2 + 2, front + 12, 1, 3, '#e8d8a0');
    return done(f);
  },
  bed(o, seed) {
    const f = frame(o, 8);
    const blanket = pick(['#4a7ac0', '#c8584a', '#5a9a6a', '#8a5ab0'], h2(seed, 1));
    f.s.r(f.x + 2, f.y - 8, f.w - 4, 12, WOOD.f).hl(f.x + 2, f.x + f.w - 3, f.y - 8, WOOD.hi).hl(f.x + 2, f.x + f.w - 3, f.y - 6, dk(WOOD.f, 0.2));
    solid(f, f.x + 2, f.w - 4, f.h - 9, 6, '#f6f6f2', WOOD.f);
    f.s.r(f.x + 5, f.y + 1, f.w - 10, 8, '#ffffff').hl(f.x + 5, f.x + f.w - 6, f.y + 8, '#c8ccd4').vl(f.x + 5, f.y + 1, f.y + 8, '#e4e6ea');
    const by = f.y + 13;
    f.s.r(f.x + 3, by, f.w - 6, f.h - 22, blanket).hl(f.x + 3, f.x + f.w - 4, by, lt(blanket, 0.3)).hl(f.x + 3, f.x + f.w - 4, by + 1, lt(blanket, 0.15));
    for (let y = by + 4; y < by + f.h - 24; y += 5) f.s.hl(f.x + 4, f.x + f.w - 5, y, dk(blanket, 0.12));
    return done(f);
  },
  bunk(o, seed) {
    const f = frame(o, 16);
    const blanket = pick(['#6a7a5a', '#5a6a8a', '#8a6a5a'], h2(seed, 2));
    const metal = '#8a96a4';
    // Posts.
    f.s.r(f.x + 1, f.y - 15, 2, f.h + 14, metal).r(f.x + f.w - 3, f.y - 15, 2, f.h + 14, metal).vl(f.x + 1, f.y - 15, f.bot - 2, '#b8c2cc');
    // Lower bunk.
    solid(f, f.x + 2, f.w - 4, f.h - 7, 5, '#eceee8', metal);
    f.s.r(f.x + 3, f.y, f.w - 6, 5, '#ffffff').hl(f.x + 3, f.x + f.w - 4, f.y + 4, '#c8ccd4');
    f.s.r(f.x + 3, f.y + 7, f.w - 6, f.h - 14, blanket).hl(f.x + 3, f.x + f.w - 4, f.y + 7, lt(blanket, 0.25));
    // Upper bunk with its own pillow and blanket.
    f.s.box(f.x + 2, f.y - 14, f.w - 4, 12, 3, '#eceee8', metal);
    f.s.r(f.x + 3, f.y - 13, f.w - 6, 3, '#ffffff');
    f.s.r(f.x + 3, f.y - 9, f.w - 6, 6, blanket).hl(f.x + 3, f.x + f.w - 4, f.y - 9, lt(blanket, 0.25));
    f.s.r(f.x + f.w - 4, f.y - 2, 1, 8, metal).r(f.x + f.w - 5, f.y + 1, 2, 1, metal).r(f.x + f.w - 5, f.y + 4, 2, 1, metal);
    return done(f);
  },
  cot(o) {
    const f = frame(o, 4);
    solid(f, f.x + 2, f.w - 4, f.h - 7, 4, '#7a8a5a', '#4a5a3a');
    f.s.r(f.x + 4, f.y + 1, f.w - 8, 5, '#e8e4d4');
    return done(f);
  },
  'medical-bed'(o) {
    const f = frame(o, 14);
    f.s.r(f.x + 1, f.y - 10, f.w - 2, 12, '#c7d0d8').hl(f.x + 1, f.x + f.w - 2, f.y - 10, '#eef2f5');
    f.s.r(f.x + 3, f.y - 8, f.w - 6, 4, '#161a24').glow(f.x + 4, f.y - 7, f.w - 8, 2, '#7dffb0');
    solid(f, f.x + 1, f.w - 2, f.h - 9, 6, '#ffffff', SCI.f);
    f.s.r(f.x + 3, f.y + 1, f.w - 6, 6, '#eef6fa').hl(f.x + 3, f.x + f.w - 4, f.y + 6, '#c8d4dc');
    f.s.r(f.x + 2, f.y + 10, f.w - 4, f.h - 18, '#7fd0bd').hl(f.x + 2, f.x + f.w - 3, f.y + 10, '#b0e8da');
    f.s.vl(f.x, f.y - 4, f.bot - 4, '#8a949e');
    return done(f);
  },
  'medical-cart'(o) {
    const f = frame(o, 10);
    const { front } = solid(f, f.x + 2, 12, 7, 12, '#f4f6f8', '#c7d0d8');
    f.s.r(f.x + 7, front + 3, 2, 6, '#d83a3a').r(f.x + 5, front + 5, 6, 2, '#d83a3a');
    return done(f);
  },
  'memory-chair'(o) {
    const f = frame(o, 18);
    const cx = f.x + 8;
    // Headrest dome with its glowing band, the reclined chair, the cable run.
    f.s.ell(cx, f.y - 11, 7, 5, '#c7d0da').ell(cx, f.y - 12, 6, 3, '#e8eef4');
    f.s.r(cx - 6, f.y - 10, 12, 2, '#161a24').glow(cx - 5, f.y - 10, 10, 1, '#5fd6ff');
    f.s.r(f.x + 2, f.y - 6, 12, 10, '#e3e8ec').hl(f.x + 2, f.x + 13, f.y - 6, '#f6f8fa');
    solid(f, f.x + 1, 14, f.h - 8, 6, '#4a6a8a', '#2f3b52');
    f.s.r(f.x + 3, f.y + 4, 10, f.h - 14, '#5a82a8').hl(f.x + 3, f.x + 12, f.y + 4, '#7aa2c8');
    f.s.r(f.x, f.y + 6, 2, 8, '#c8463a').r(f.x + 14, f.y + 6, 2, 8, '#c8463a');
    f.s.vl(f.x + 15, f.y - 8, f.y + 2, '#2a2e38');
    return done(f);
  },
  'sim-pod'(o) {
    const f = frame(o, 14);
    const { top, front } = solid(f, f.x + 1, f.w - 2, f.h - 6, 10, '#eef1f4', '#2f3b52');
    const cx = f.x + f.w / 2;
    const cy = top + (f.h - 6) / 2;
    f.s.ell(cx, cy, f.w / 2 - 3, (f.h - 6) / 2 - 1, '#9aa6b4');
    f.s.ell(cx, cy, f.w / 2 - 5, (f.h - 6) / 2 - 3, '#1f3550');
    f.s.glow(cx - (f.w / 2 - 8), cy - 4, f.w - 16, 8, '#3fa6e8');
    f.s.glow(cx - 5, cy - 3, 6, 2, SCREEN_HI);
    f.s.r(f.x + 5, front + 3, 6, 4, SCI.p).r(f.x + f.w - 11, front + 3, 6, 4, SCI.p);
    f.s.glow(f.x + 6, front + 4, 2, 1, '#7dffb0').glow(f.x + f.w - 8, front + 4, 2, 1, '#ff5a4a').glow(cx - 3, front + 5, 6, 1, '#5fd6ff');
    return done(f);
  },
  'reel-computer'(o, seed) {
    const f = frame(o, 14);
    const vertical = o.h > o.w;
    const { top, front } = solid(f, f.x + 1, f.w - 2, vertical ? f.h - 14 : 6, vertical ? 14 : 24, '#ddd6c2', '#b3ab94');
    const reels = (x: number, y: number) => {
      f.s.r(x, y, 12, 7, '#2a2a30');
      f.s.ell(x + 3, y + 3.5, 2.5, 2.5, '#c8c2b0').p(x + 3, y + 3, '#2a2a30');
      f.s.ell(x + 9, y + 3.5, 2.5, 2.5, '#c8c2b0').p(x + 9, y + 3, '#2a2a30');
    };
    if (vertical) {
      for (let y = top + 3; y < top + f.h - 22; y += 16) {
        reels(f.x + 2, y);
        f.s.glow(f.x + 3, y + 10, 1, 1, pick(['#ff5a4a', '#ffd04a', '#7dffb0'], h2(y, seed))).glow(f.x + 6, y + 10, 1, 1, pick(['#7dffb0', '#ffd04a'], h2(seed, y)));
      }
    } else {
      for (let x = f.x + 2; x + 12 <= f.x + f.w - 2; x += 14) {
        reels(x, front + 3);
        f.s.glow(x + 2, front + 14, 1, 1, pick(['#ff5a4a', '#ffd04a', '#7dffb0'], h2(x, seed)));
      }
    }
    return done(f);
  },
  'interview-table'(o) {
    const f = frame(o, 6);
    const { top, front } = solid(f, f.x + 2, f.w - 4, f.h - 8, 7, '#c4ccd4', '#6f7b8c');
    f.s.hl(f.x + 3, f.x + f.w - 4, top + 2, '#dde3e9');
    f.s.r(f.x + 3, front + 7, 2, 1, '#3a4250').r(f.x + f.w - 5, front + 7, 2, 1, '#3a4250');
    f.s.r(f.x + f.w / 2 - 5, top + 4, 9, 6, '#f6f4ec').r(f.x + f.w / 2 - 4, top + 5, 7, 1, '#9aa2ac').r(f.x + f.w / 2 - 4, top + 7, 5, 1, '#9aa2ac');
    f.s.r(f.x + f.w / 2 + 7, top + 5, 4, 3, '#2a2e38').glow(f.x + f.w / 2 + 8, top + 6, 1, 1, '#ff4a3a');
    f.s.r(f.x + 6, top + 8, 3, 3, '#f4f4f0').p(f.x + 7, top + 9, '#8a5a3a');
    return done(f);
  },
  plant(o, seed) {
    const f = frame(o, 16);
    const cx = f.x + 8;
    const potC = pick(['#d8dde4', '#c8683a', '#3a6a8a'], h2(seed, 9));
    f.s.r(cx - 5, f.bot - 8, 10, 7, potC).hl(cx - 5, cx + 4, f.bot - 8, lt(potC, 0.25)).vl(cx - 5, f.bot - 8, f.bot - 2, lt(potC, 0.12)).vl(cx + 4, f.bot - 8, f.bot - 2, dk(potC, 0.2));
    f.s.r(cx - 6, f.bot - 9, 12, 2, lt(potC, 0.1)).hl(cx - 4, cx + 3, f.bot - 8, '#4a3626');
    f.s.hl(cx - 4, cx + 3, f.bot - 2, dk(potC, 0.3));
    leaves(f.s, cx, f.bot - 14, 7, seed % 7);
    // Leaf veins and tips.
    for (let i = 0; i < 4; i++) f.s.p(cx - 4 + i * 3, f.bot - 17 + (i % 2) * 3, LEAF.c);
    return done(f);
  },
  planter(o, seed) {
    const f = frame(o, 12);
    const { top } = solid(f, f.x + 1, f.w - 2, 7, 7, '#b8b0a0', '#8a8272');
    for (let x = f.x + 6; x < f.x + f.w - 3; x += 10) {
      leaves(f.s, x, top - 2, 5, seed + x);
      f.s.p(x - 2, top - 5, '#f06a8a').p(x + 2, top - 3, '#f4d04a');
    }
    return done(f);
  },
  'water-cooler'(o) {
    const f = frame(o, 16);
    const { front } = solid(f, f.x + 3, 10, 6, 14, '#f0f2f4', '#c7d0d8');
    f.s.r(f.x + 4, front - 16, 8, 11, '#8fd0f4').vl(f.x + 5, front - 15, front - 7, '#d8f2fc').r(f.x + 5, front - 17, 6, 2, '#3a8ac8').r(f.x + 4, front - 10, 8, 1, '#6ab4e0');
    f.s.r(f.x + 5, front + 2, 6, 3, '#2a3038').r(f.x + 6, front + 3, 1, 2, '#3a7ac8').r(f.x + 9, front + 3, 1, 2, '#d83a3a');
    f.s.r(f.x + 5, front + 8, 6, 1, '#9aa4ae');
    return done(f);
  },
  'security-desk'(o) {
    const f = frame(o, 14);
    const { top, front } = solid(f, f.x, f.w, f.h - 10, 12, SCI.t, SCI.f);
    f.s.r(f.x + 3, front + 3, f.w - 6, 5, SCI.p).hl(f.x + 3, f.x + f.w - 4, front + 3, SCI.hi);
    for (let x = f.x + 6; x < f.x + f.w - 6; x += 8) f.s.r(x, front + 5, 4, 1, '#e8b838');
    monitor(f.s, f.x + 8, top - 6, 12, 9);
    monitor(f.s, f.x + 24, top - 6, 12, 9, GREEN_SCREEN);
    monitor(f.s, f.x + 40, top - 6, 12, 9);
    keyboard(f.s, f.x + 9, top + 6, 10);
    keyboard(f.s, f.x + 41, top + 6, 10);
    f.s.r(f.x + 58, top + 4, 8, 6, '#f6f4ec').r(f.x + 59, top + 5, 6, 1, '#9aa2ac').r(f.x + 59, top + 7, 4, 1, '#9aa2ac');
    f.s.r(f.x + 28, top + 7, 4, 3, '#2a2e38').glow(f.x + 29, top + 8, 1, 1, '#ff5a4a');
    return done(f);
  },
  'metal-detector'(o) {
    const f = frame(o, 22);
    const g = '#9aa4ae';
    f.s.r(f.x + 4, f.bot - 30, 6, 29, g).r(f.x + 4, f.bot - 30, 2, 29, lt(g, 0.2));
    f.s.r(f.x + f.w - 10, f.bot - 30, 6, 29, g).r(f.x + f.w - 10, f.bot - 30, 2, 29, lt(g, 0.2));
    f.s.r(f.x + 4, f.bot - 34, f.w - 8, 5, '#6a7480').r(f.x + 4, f.bot - 34, f.w - 8, 1, '#aab5bf');
    f.s.glow(f.x + f.w / 2 - 2, f.bot - 33, 4, 2, '#7dffb0');
    return done(f);
  },
  crate(o) {
    const f = frame(o, 10);
    const c = { t: '#cf9a5c', f: '#a06c3c' };
    const { top, front } = solid(f, f.x + 1, f.w - 2, f.h - 8, 14, c.t, c.f);
    for (let y = front + 3; y < f.bot - 2; y += 4) f.s.hl(f.x + 2, f.x + f.w - 3, y, dk(c.f, 0.18));
    f.s.r(f.x + 1, front + 1, 3, 13, dk(c.f, 0.22)).r(f.x + f.w - 4, front + 1, 3, 13, dk(c.f, 0.22));
    for (let y = top + 3; y < front - 2; y += 5) f.s.hl(f.x + 3, f.x + f.w - 4, y, dk(c.t, 0.1));
    f.s.r(f.x + 3, top + 2, f.w - 6, 2, dk(c.t, 0.16)).r(f.x + 3, front - 4, f.w - 6, 2, dk(c.t, 0.16));
    f.s.r(f.x + 8, front + 5, 12, 5, '#1c1c22').r(f.x + 9, front + 6, 10, 3, '#e8b838').r(f.x + 10, front + 7, 2, 1, '#1c1c22').r(f.x + 14, front + 7, 2, 1, '#1c1c22');
    return done(f);
  },
  vending(o) {
    const f = frame(o, 18);
    const { front } = solid(f, f.x + 1, f.w - 2, 6, 28, '#d83a3a', '#b02a2a');
    f.s.r(f.x + 4, front + 3, 18, 20, '#1a2230');
    f.s.glow(f.x + 5, front + 4, 16, 18, '#a8e4ff');
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) f.s.r(f.x + 6 + c * 4, front + 5 + r * 4, 3, 3, pick(['#e8b838', '#c8463a', '#4a9a5a', '#3a7ac8', '#f4f4f0'], h2(r, c)));
    f.s.r(f.x + 24, front + 6, 4, 8, '#2a2a30').glow(f.x + 25, front + 7, 2, 2, '#7dffb0');
    return done(f);
  },
  radio(o) {
    const f = frame(o, 8);
    const { top, front } = solid(f, f.x + 2, 12, 6, 8, '#6a4a32', '#4a3222');
    f.s.r(f.x + 4, front + 2, 5, 4, '#c8b890').glow(f.x + 10, front + 3, 2, 2, '#ffb84a');
    f.s.vl(f.x + 12, top - 6, top, '#8a8a8a');
    return done(f);
  },
  elevator(o) {
    const f = frame(o, 20);
    const y0 = f.y - 18;
    f.s.r(f.x + 2, y0, f.w - 4, 34, '#8b959f');
    f.s.r(f.x + 6, y0 + 6, f.w - 12, 28, '#c4ccd2');
    f.s.vl(f.x + f.w / 2, y0 + 6, y0 + 33, '#6a747e');
    f.s.r(f.x + 6, y0 + 6, f.w - 12, 2, '#e4e8ec');
    f.s.r(f.x + f.w / 2 - 6, y0 + 1, 12, 4, '#1a2230').glow(f.x + f.w / 2 - 5, y0 + 2, 10, 2, '#ffb84a');
    // Hazard strip at the floor.
    for (let x = f.x + 4; x < f.x + f.w - 4; x += 4) f.s.r(x, f.bot - 6, 2, 3, '#e8b838').r(x + 2, f.bot - 6, 2, 3, '#2a2a2a');
    return done(f);
  },
  drain(o) {
    const f = frame(o, 0);
    f.s.r(f.x + 4, f.y + 4, 8, 8, '#5a646e');
    for (let i = 0; i < 4; i++) f.s.hl(f.x + 5, f.x + 10, f.y + 5 + i * 2, '#2a3038');
    return done(f, false);
  },
  rug(o, seed) {
    const f = frame(o, 0);
    const c = pick(['#3e5a82', '#34507a', '#4a6690', '#8c3a3a'], h2(seed, o.variant ?? 0));
    const long = o.h > o.w * 3;
    f.s.r(f.x + 1, f.y + 1, f.w - 2, f.h - 2, dk(c, 0.2));
    f.s.r(f.x + 3, f.y + 3, f.w - 6, f.h - 6, c);
    f.s.r(f.x + 5, f.y + 5, f.w - 10, f.h - 10, lt(c, 0.15));
    if (!long) f.s.r(f.x + 8, f.y + 8, f.w - 16, f.h - 16, c);
    for (let x = f.x + 2; x < f.x + f.w - 2; x += 2) f.s.p(x, f.y, '#e8dcc0').p(x, f.y + f.h - 1, '#e8dcc0');
    return done(f, false);
  },
  bench(o) {
    const f = frame(o, 8);
    for (let i = 0; i < 3; i++) f.s.r(f.x + 1, f.bot - 12 + i * 3, f.w - 2, 2, i === 0 ? '#c8955a' : '#a8784a');
    f.s.r(f.x + 3, f.bot - 4, 2, 4, '#4a4a50').r(f.x + f.w - 5, f.bot - 4, 2, 4, '#4a4a50');
    f.s.r(f.x + 1, f.bot - 17, f.w - 2, 3, '#a8784a');
    return done(f);
  },
  tree(o, seed) {
    const f = frame(o, 30);
    const cx = f.x + f.w / 2;
    f.s.r(cx - 2, f.bot - 16, 5, 14, '#7a5034').r(cx - 2, f.bot - 16, 2, 14, '#9a6a44');
    const v = o.variant ?? 0;
    const pal = v === 1 ? { a: '#3f8a4a', b: '#5aaa5a', c: '#2f6a3a', d: '#8ad07a' } : v === 2 ? { a: '#c8803a', b: '#e0a04a', c: '#9a5a2a', d: '#f4c86a' } : LEAF;
    leaves(f.s, cx, f.bot - 26, 14, seed % 9, pal);
    return done(f);
  },
  'picnic-table'(o) {
    const f = frame(o, 6);
    f.s.r(f.x + 2, f.y, f.w - 4, 3, '#a8784a');
    solid(f, f.x + 1, f.w - 2, f.h - 12, 5, '#c8955a', '#8a5a34', undefined, 4);
    f.s.r(f.x + 2, f.bot - 3, f.w - 4, 3, '#a8784a');
    return done(f);
  },
  'lamp-post'(o) {
    const f = frame(o, 30);
    const cx = f.x + 8;
    f.s.r(cx - 1, f.bot - 40, 3, 38, '#3a4048').r(cx - 3, f.bot - 4, 7, 3, '#3a4048');
    f.s.r(cx - 4, f.bot - 44, 9, 5, '#3a4048');
    f.s.glow(cx - 3, f.bot - 40, 7, 2, '#fff0c0');
    return done(f);
  },
  fountain(o) {
    const f = frame(o, 10);
    const cx = f.x + f.w / 2;
    const cy = f.bot - 14;
    f.s.ell(cx, cy, 15, 11, '#c8c0ac');
    f.s.ell(cx, cy + 3, 15, 10, '#a8a08c');
    f.s.ell(cx, cy, 12, 8, '#5aaad8');
    f.s.ell(cx - 3, cy - 2, 5, 3, '#8fd0f4');
    f.s.r(cx - 2, cy - 12, 4, 12, '#c8c0ac');
    f.s.r(cx - 1, cy - 14, 2, 3, '#bfe8fc');
    return done(f);
  },
  podium(o) {
    const f = frame(o, 14);
    const { top, front } = solid(f, f.x + 6, f.w - 12, 6, 18, WALNUT.t, WALNUT.f);
    f.s.r(f.x + f.w / 2 - 3, front + 4, 6, 4, '#d8b860');
    f.s.vl(f.x + f.w / 2, top - 6, top, '#3a3a3a');
    f.s.r(f.x + f.w / 2 - 1, top - 8, 3, 3, '#2a2a2a');
    return done(f);
  },
  'seat-row'(o) {
    const f = frame(o, 8);
    for (let x = f.x; x < f.x + f.w; x += 8) {
      f.s.r(x + 1, f.bot - 16, 6, 8, '#2f3c56').r(x + 1, f.bot - 16, 6, 2, '#4a5a7a');
      f.s.r(x + 1, f.bot - 8, 6, 5, '#3a4866').r(x + 1, f.bot - 8, 6, 1, '#c8463a');
      f.s.r(x, f.bot - 12, 1, 10, '#3a3a40');
    }
    return done(f);
  },
  stage(o) {
    const f = frame(o, 6);
    const { top } = solid(f, f.x, f.w, f.h - 6, 6, '#b9c1ca', '#3a475f');
    for (let y = top + 3; y < top + f.h - 6; y += 4) f.s.hl(f.x + 1, f.x + f.w - 2, y, '#a6afba');
    return done(f);
  },
  screen(o) {
    const f = frame(o, 26);
    f.s.r(f.x + 4, f.bot - 32, f.w - 8, 3, '#3a3a40');
    f.s.r(f.x + 8, f.bot - 29, f.w - 16, 22, '#f4f6f8');
    f.s.glow(f.x + 10, f.bot - 27, f.w - 20, 18, '#dff2ff');
    f.s.r(f.x + 30, f.bot - 22, f.w - 60, 3, '#7ab0e0').r(f.x + 30, f.bot - 16, f.w - 90, 2, '#a8c8e8');
    return done(f);
  },
  'command-dais'(o) {
    const f = frame(o, 6);
    solid(f, f.x, f.w, f.h - 4, 4, '#3a4a5e', '#26323f');
    return done(f);
  },
  'map-table'(o) {
    const f = frame(o, 6);
    const { top } = solid(f, f.x + 1, f.w - 2, f.h - 8, 8, '#2a3a50', '#1e2a3a');
    f.s.glow(f.x + 4, top + 2, f.w - 8, f.h - 13, '#3f8ac0');
    return done(f);
  },
  'training-rig'(o, seed) {
    const v = o.variant ?? 0;
    if (v === 2) {
      const f = frame(o, 2);
      f.s.r(f.x + 1, f.y + 1, f.w - 2, f.h - 2, '#3a6aa8').r(f.x + 2, f.y + 2, f.w - 4, f.h - 4, '#4a7ac0');
      for (let x = f.x + 16; x < f.x + f.w - 2; x += 16) f.s.vl(x, f.y + 2, f.bot - 3, '#2f5a90');
      return done(f);
    }
    if (v === 1) {
      const f = frame(o, 26);
      const cx = f.x + 8;
      f.s.r(cx - 6, f.bot - 40, 12, 3, '#4a4a50').vl(cx, f.bot - 37, f.bot - 32, '#8a8a8a');
      f.s.r(cx - 4, f.bot - 32, 8, 22, '#c8463a').r(cx - 4, f.bot - 32, 3, 22, '#e06a5a').r(cx - 4, f.bot - 24, 8, 2, '#2a2a2a');
      return done(f);
    }
    const f = frame(o, 22);
    const g = '#7a8794';
    f.s.r(f.x + 2, f.bot - 34, 3, 33, g).r(f.x + f.w - 5, f.bot - 34, 3, 33, g).r(f.x + 2, f.bot - 34, f.w - 4, 3, g);
    for (let y = f.bot - 28; y < f.bot - 4; y += 6) f.s.hl(f.x + 5, f.x + f.w - 6, y, '#aab5bf');
    f.s.r(f.x + 8, f.bot - 5, f.w - 16, 4, '#2a2a30');
    void seed;
    return done(f);
  },
  fireplace(o) {
    const f = frame(o, 20);
    const { front } = solid(f, f.x, f.w, 5, 26, '#a8988a', '#8a7a6c');
    for (let y = front + 2; y < f.bot - 2; y += 4) for (let x = f.x + ((y >> 2) % 2) * 4; x < f.x + f.w; x += 8) f.s.vl(x, y, y + 3, '#76685c');
    f.s.r(f.x + 10, front + 10, f.w - 20, 15, '#2a1e18');
    f.s.glow(f.x + 13, front + 17, f.w - 26, 8, '#ff8a3a');
    f.s.glow(f.x + 16, front + 14, f.w - 32, 5, '#ffd04a');
    f.s.r(f.x - 1, front - 1, f.w + 2, 3, '#6a4a32');
    return done(f);
  },
  globe(o) {
    const f = frame(o, 14);
    const cx = f.x + 8;
    f.s.r(cx - 1, f.bot - 8, 2, 7, WALNUT.f).r(cx - 4, f.bot - 2, 8, 2, WALNUT.f);
    f.s.ell(cx, f.bot - 15, 6, 6, '#4a8ac8');
    f.s.r(cx - 3, f.bot - 18, 3, 3, '#6aa84a').r(cx + 1, f.bot - 14, 3, 4, '#6aa84a').p(cx - 3, f.bot - 19, '#a8d4f0');
    return done(f);
  },
  'stream-desk'(o) {
    const f = frame(o, 22);
    const { top, front } = solid(f, f.x, f.w, f.h - 12, 12, '#2a2a32', '#1c1c22');
    f.s.glow(f.x + 1, front + 1, f.w - 2, 1, '#c86aff');
    for (let i = 0; i < 3; i++) {
      const x = f.x + 30 + i * 30;
      f.s.r(x, top - 16, 26, 16, '#14141a');
      f.s.glow(x + 2, top - 14, 22, 12, pick([SCREEN, '#c86aff', GREEN_SCREEN], i / 2.5));
      f.s.glow(x + 4, top - 12, 8, 1, SCREEN_HI);
      f.s.r(x + 11, top, 4, 3, '#3a3a44');
    }
    f.s.r(f.x + 40, top + 6, 30, 5, '#3a3a44').glow(f.x + 41, top + 7, 28, 1, '#ff6ad8');
    f.s.r(f.x + 12, top - 8, 3, 12, '#5a5a64').r(f.x + 10, top - 12, 7, 5, '#2a2a30');
    f.s.r(f.x + f.w - 20, top + 4, 6, 6, '#f4f2ea');
    return done(f);
  },
  'monitor-wall'(o) {
    const f = frame(o, 26);
    f.s.r(f.x + 2, f.bot - 36, f.w - 4, 30, '#1c2230');
    for (let r = 0; r < 2; r++)
      for (let c = 0; c < Math.floor((f.w - 6) / 16); c++) {
        const x = f.x + 4 + c * 16;
        const y = f.bot - 34 + r * 14;
        f.s.glow(x, y, 14, 12, pick([SCREEN, GREEN_SCREEN, '#5fd6ff', '#ffb84a'], h2(r, c, 4)));
        f.s.glow(x + 2, y + 2, 6, 1, SCREEN_HI);
      }
    return done(f);
  },
  'mini-bar'(o) {
    const f = frame(o, 18);
    const { top, front } = solid(f, f.x, f.w, 7, 14, WALNUT.t, WALNUT.f);
    for (let i = 0; i < 6; i++) f.s.r(f.x + 4 + i * 7, top - 8, 3, 9, pick(['#4a8a4a', '#a83a3a', '#d8a848', '#5a3a8a'], i / 6)).p(f.x + 5 + i * 7, top - 6, '#ffffff');
    f.s.r(f.x + f.w - 14, front + 2, 11, 10, '#2a3a4a');
    f.s.glow(f.x + f.w - 13, front + 3, 9, 8, '#78dcff');
    return done(f);
  },
  'server-rack'(o, seed) {
    const f = frame(o, 20);
    const { front } = solid(f, f.x + 1, f.w - 2, 6, 28, '#2a2e36', '#1c1f26');
    for (let y = front + 2; y < f.bot - 3; y += 3) {
      f.s.hl(f.x + 3, f.x + f.w - 4, y, '#3a404c');
      for (let x = f.x + 4; x < f.x + f.w - 4; x += 4) if (h2(x, y, seed) < 0.4) f.s.glow(x, y, 1, 1, pick(['#7dffb0', '#5fd6ff', '#ffd04a'], h2(y, x)));
    }
    return done(f);
  },
  // ------------------------------------------------ ceremony and ritual (map editor library)
  altar(o) {
    const f = frame(o, 14);
    // Black stone block with gold trim, a red runner, the gold eye, and candles.
    const { top, front } = solid(f, f.x + 1, f.w - 2, f.h - 10, 12, '#3a3442', '#221e2a');
    f.s.hl(f.x + 1, f.x + f.w - 2, front + 1, GOLD);
    f.s.hl(f.x + 1, f.x + f.w - 2, f.bot - 3, GOLD_DK);
    const cx = f.x + Math.floor(f.w / 2);
    f.s.r(cx - 5, top, 10, front - top + 12, '#7a1a22').r(cx - 5, top, 10, 1, '#a02a30').vl(cx - 5, top, front + 11, '#5a1018');
    // The eye in a triangle on the runner.
    f.s.hl(cx - 3, cx + 2, front + 8, GOLD).p(cx - 2, front + 7, GOLD).p(cx + 1, front + 7, GOLD).r(cx - 1, front + 5, 2, 2, GOLD);
    f.s.p(cx - 1, front + 6, '#f4f0e6').p(cx, front + 6, '#1c1922');
    for (const x of [f.x + 4, f.x + f.w - 6]) candle(f.s, x, top + 3, 6);
    f.s.r(cx - 3, top + 2, 6, 3, '#c8c0b0').hl(cx - 3, cx + 2, top + 2, '#e8e2d4'); // an open book
    return done(f);
  },
  candelabra(o) {
    const f = frame(o, 22);
    const cx = f.x + 8;
    f.s.r(cx - 4, f.bot - 2, 8, 2, GOLD_DK).r(cx - 1, f.bot - 18, 2, 16, GOLD).vl(cx - 1, f.bot - 18, f.bot - 3, '#f6e08a');
    f.s.hl(cx - 5, cx + 4, f.bot - 18, GOLD).r(cx - 5, f.bot - 21, 1, 3, GOLD).r(cx + 4, f.bot - 21, 1, 3, GOLD);
    for (const x of [cx - 6, cx - 1, cx + 3]) candle(f.s, x, f.bot - (x === cx - 1 ? 26 : 23), x === cx - 1 ? 5 : 4);
    return done(f);
  },
  'ritual-circle'(o) {
    const f = frame(o, 0);
    const cx = f.x + f.w / 2;
    const cy = f.y + f.h / 2;
    const R = Math.min(f.w, f.h) / 2 - 1;
    // Dark red floor cloth, two gold rings, runes between them, the triangle and the eye.
    f.s.ell(cx, cy, R, R, '#3a1218');
    f.s.ell(cx, cy, R - 1, R - 1, '#5a1a22');
    ring(f.s, cx, cy, R - 2, GOLD);
    ring(f.s, cx, cy, R - 6, GOLD_DK);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      f.s.r(Math.round(cx + Math.cos(a) * (R - 4)) - 1, Math.round(cy + Math.sin(a) * (R - 4)) - 1, 2, 2, i % 3 ? '#c89a3a' : '#e8c86a');
    }
    const t = R - 8;
    for (let k = 0; k < 3; k++) {
      const a1 = -Math.PI / 2 + (k * 2 * Math.PI) / 3;
      const a2 = -Math.PI / 2 + ((k + 1) * 2 * Math.PI) / 3;
      line(f.s, cx + Math.cos(a1) * t, cy + Math.sin(a1) * t, cx + Math.cos(a2) * t, cy + Math.sin(a2) * t, GOLD);
    }
    f.s.ell(cx, cy + 1, 3, 2, '#f0e8d8');
    f.s.r(Math.round(cx) - 1, Math.round(cy), 2, 2, '#1c1922');
    f.s.glow(Math.round(cx), Math.round(cy), 1, 1, '#ffd870');
    return done(f, false);
  },
  'eye-banner'(o) {
    const f = frame(o, 26);
    const cx = f.x + 8;
    f.s.r(cx - 1, f.bot - 32, 2, 31, '#2a2a30').r(cx - 4, f.bot - 2, 8, 2, '#2a2a30');
    f.s.r(cx - 7, f.bot - 33, 14, 2, GOLD).p(cx - 8, f.bot - 33, GOLD).p(cx + 7, f.bot - 33, GOLD);
    f.s.r(cx - 6, f.bot - 31, 12, 18, '#16141c').vl(cx - 6, f.bot - 31, f.bot - 14, '#2a2632');
    for (let i = 0; i < 6; i++) f.s.p(cx - 6 + i * 2, f.bot - 13, GOLD).p(cx - 5 + i * 2, f.bot - 12, '#16141c');
    f.s.hl(cx - 4, cx + 3, f.bot - 18, GOLD).hl(cx - 3, cx + 2, f.bot - 20, GOLD).hl(cx - 2, cx + 1, f.bot - 22, GOLD).r(cx - 1, f.bot - 25, 2, 3, GOLD);
    f.s.r(cx - 2, f.bot - 20, 4, 2, '#f0e8d8').r(cx - 1, f.bot - 20, 2, 2, '#1c1922');
    return done(f);
  },
  obelisk(o) {
    const f = frame(o, 30);
    const cx = f.x + 8;
    f.s.r(cx - 6, f.bot - 4, 12, 4, '#2a2630').hl(cx - 6, cx + 5, f.bot - 4, '#4a4452');
    for (let y = f.bot - 36; y < f.bot - 4; y++) {
      const half = 3 + Math.floor((y - (f.bot - 36)) / 12);
      f.s.hl(cx - half, cx + half - 1, y, '#1c1a22').p(cx - half, y, '#3a3644').p(cx + half - 1, y, '#121016');
    }
    f.s.r(cx - 2, f.bot - 40, 4, 4, GOLD).p(cx - 1, f.bot - 41, GOLD).p(cx, f.bot - 41, '#f6e08a');
    f.s.glow(cx - 1, f.bot - 38, 2, 1, '#ffe08a');
    for (let y = f.bot - 30; y < f.bot - 8; y += 4) f.s.hl(cx - 1, cx, y, '#4a4252');
    return done(f);
  },
  brazier(o) {
    const f = frame(o, 14);
    const cx = f.x + 8;
    f.s.r(cx - 1, f.bot - 8, 2, 7, '#2a2a30').r(cx - 5, f.bot - 2, 10, 2, '#2a2a30').p(cx - 4, f.bot - 3, '#2a2a30').p(cx + 3, f.bot - 3, '#2a2a30');
    f.s.r(cx - 7, f.bot - 12, 14, 4, '#3a3a42').hl(cx - 7, cx + 6, f.bot - 12, '#6a6a74').hl(cx - 6, cx + 5, f.bot - 9, '#22222a');
    f.s.glow(cx - 5, f.bot - 15, 10, 3, '#ff7a2a');
    f.s.glow(cx - 3, f.bot - 18, 6, 3, '#ffb84a');
    f.s.glow(cx - 1, f.bot - 20, 2, 2, '#fff0a0');
    return done(f);
  },
  'hooded-statue'(o) {
    const f = frame(o, 24);
    const cx = f.x + 8;
    f.s.r(cx - 7, f.bot - 4, 14, 4, '#4a4650').hl(cx - 7, cx + 6, f.bot - 4, '#6a6670');
    for (let y = f.bot - 24; y < f.bot - 4; y++) {
      const half = 3 + Math.floor((y - (f.bot - 24)) / 4);
      f.s.hl(cx - half, cx + half - 1, y, '#8a8690').p(cx + half - 1, y, '#5a5662').p(cx - half, y, '#a8a4ae');
    }
    f.s.ell(cx, f.bot - 27, 4, 4, '#8a8690').r(cx - 2, f.bot - 27, 4, 3, '#1c1a22');
    f.s.vl(cx, f.bot - 18, f.bot - 6, '#6a6672').r(cx - 2, f.bot - 14, 4, 2, '#a8a4ae');
    return done(f);
  },
  lectern(o) {
    const f = frame(o, 16);
    const cx = f.x + 8;
    f.s.r(cx - 5, f.bot - 3, 10, 3, '#1e1a22');
    f.s.r(cx - 4, f.bot - 16, 8, 13, '#2a2430').vl(cx - 4, f.bot - 16, f.bot - 4, '#3a3442').vl(cx + 3, f.bot - 16, f.bot - 4, '#181418');
    f.s.r(cx - 6, f.bot - 19, 12, 3, '#3a3442').hl(cx - 6, cx + 5, f.bot - 19, '#5a5262');
    f.s.hl(cx - 2, cx + 1, f.bot - 11, GOLD).p(cx - 1, f.bot - 12, GOLD).p(cx, f.bot - 12, GOLD).p(cx - 1, f.bot - 10, '#f0e8d8');
    // A microphone on a gooseneck.
    f.s.vl(cx + 4, f.bot - 25, f.bot - 19, '#2a2a30').r(cx + 3, f.bot - 27, 3, 3, '#3a3a42').p(cx + 3, f.bot - 27, '#6a6a74');
    return done(f);
  },
  'mic-stand'(o) {
    const f = frame(o, 20);
    const cx = f.x + 8;
    f.s.r(cx - 4, f.bot - 2, 8, 2, '#2a2a30').p(cx - 5, f.bot - 1, '#2a2a30').p(cx + 4, f.bot - 1, '#2a2a30');
    f.s.vl(cx, f.bot - 22, f.bot - 2, '#3a3a42').vl(cx - 1, f.bot - 22, f.bot - 2, '#5a5a64');
    f.s.r(cx - 2, f.bot - 26, 4, 4, '#2a2a30').hl(cx - 2, cx + 1, f.bot - 26, '#8a8a94').p(cx - 1, f.bot - 25, '#6a6a74');
    f.s.glow(cx + 1, f.bot - 20, 1, 1, '#ff4a3a');
    return done(f);
  },
  'flag-stand'(o) {
    const f = frame(o, 28);
    const cx = f.x + 6;
    f.s.r(cx - 3, f.bot - 2, 7, 2, GOLD_DK).vl(cx, f.bot - 34, f.bot - 2, GOLD).p(cx, f.bot - 35, '#f6e08a');
    // A deep red flag with the gold triangle, hanging in folds.
    for (let y = f.bot - 32; y < f.bot - 16; y++) for (let x = cx + 1; x < cx + 11; x++) f.s.p(x, y + ((x - cx) % 4 === 0 ? 1 : 0), (x - cx) % 4 === 3 ? '#5a1018' : '#7a1a22');
    f.s.hl(cx + 3, cx + 8, f.bot - 20, GOLD).hl(cx + 4, cx + 7, f.bot - 22, GOLD).r(cx + 5, f.bot - 25, 2, 3, GOLD);
    return done(f);
  },
  spotlight(o) {
    const f = frame(o, 18);
    const cx = f.x + 8;
    f.s.r(cx - 5, f.bot - 2, 10, 2, '#2a2a30').vl(cx - 4, f.bot - 12, f.bot - 2, '#3a3a42').vl(cx + 3, f.bot - 12, f.bot - 2, '#3a3a42');
    f.s.r(cx - 5, f.bot - 20, 10, 8, '#22222a').hl(cx - 5, cx + 4, f.bot - 20, '#5a5a64');
    f.s.glow(cx - 3, f.bot - 18, 6, 4, '#fff4d0');
    return done(f);
  },
  'light-panel'(o) {
    // A floor-standing marker for a ceiling light: a soft lit tile; the light does the work.
    const f = frame(o, 0);
    f.s.glow(f.x + 5, f.y + 5, f.w - 10, f.h - 10, '#e8f4ff');
    return done(f, false);
  },
  // ------------------------------------------------ secret base and security
  'weapon-locker'(o) {
    const f = frame(o, 22);
    const { front } = solid(f, f.x + 1, f.w - 2, 4, 26, '#5a6250', '#3e4636');
    f.s.r(f.x + 3, front + 2, f.w - 6, 20, '#1c2018');
    for (let x = f.x + 5; x < f.x + f.w - 4; x += 4) {
      f.s.vl(x, front + 4, front + 19, '#4a4a50').r(x - 1, front + 12, 3, 3, '#2a2a30').p(x, front + 4, '#7a7a84');
    }
    f.s.r(f.x + f.w / 2 - 6, front - 1, 12, 2, '#e8b838');
    return done(f);
  },
  sandbags(o) {
    const f = frame(o, 6);
    for (let row = 0; row < 3; row++)
      for (let x = f.x + (row % 2) * 4; x < f.x + f.w - 4; x += 8) {
        const y = f.bot - 5 - row * 4;
        f.s.r(x, y, 8, 5, '#8a7a56').hl(x, x + 7, y, '#b0a070').hl(x, x + 7, y + 4, '#5e5238').p(x + 3, y + 2, '#6e6244');
      }
    return done(f);
  },
  'ammo-crate'(o) {
    const f = frame(o, 6);
    const { top, front } = solid(f, f.x + 1, f.w - 2, 5, 8, '#5e6a44', '#46502f');
    f.s.r(f.x + 3, front + 2, f.w - 6, 3, '#e8d8a0').hl(f.x + 4, f.x + f.w - 5, front + 3, '#3a3a2a');
    f.s.vl(f.x + 2, top, front - 1, '#3a4428').vl(f.x + f.w - 3, top, front - 1, '#3a4428');
    return done(f);
  },
  'radar-console'(o) {
    const f = frame(o, 16);
    const { top, front } = solid(f, f.x, f.w, f.h - 10, 10, '#4a5248', '#30362e');
    const cx = f.x + Math.floor(f.w / 2);
    f.s.r(cx - 9, top - 14, 18, 15, '#14181a');
    f.s.ell(cx, top - 7, 7, 6, '#0e2a18');
    f.s.glow(cx - 6, top - 7, 13, 1, '#2a6a3a');
    f.s.glow(cx, top - 12, 1, 11, '#2a6a3a');
    f.s.glow(cx, top - 7, 6, 1, '#7dffb0');
    f.s.glow(cx + 3, top - 10, 1, 1, '#c8ffd8').glow(cx - 4, top - 5, 1, 1, '#c8ffd8');
    for (let i = 0; i < 4; i++) f.s.glow(f.x + 3 + i * 3, front + 3, 2, 1, i % 2 ? '#ffd04a' : '#7dffb0');
    return done(f);
  },
  barrier(o) {
    const f = frame(o, 10);
    for (const x of [f.x + 2, f.x + f.w - 4]) f.s.r(x, f.bot - 12, 2, 12, '#3a3a42');
    for (let x = f.x; x < f.x + f.w; x++) {
      const c = Math.floor((x - f.x) / 4) % 2 ? '#e8b838' : '#1c1c22';
      f.s.vl(x, f.bot - 11, f.bot - 8, c);
    }
    f.s.hl(f.x, f.x + f.w - 1, f.bot - 12, '#f6d070');
    return done(f);
  },
  // ------------------------------------------------ office and lab
  'office-chair'(o) {
    const f = frame(o, 12);
    chairBack(f.s, f.x + 8, f.bot - 1);
    return done(f);
  },
  whiteboard(o) {
    const f = frame(o, 22);
    f.s.r(f.x + 2, f.bot - 28, f.w - 4, 20, '#c8ccd2');
    f.s.r(f.x + 3, f.bot - 27, f.w - 6, 18, '#f4f6f8');
    // Diagrams and redacted notes.
    f.s.hl(f.x + 5, f.x + 14, f.bot - 24, '#3a6ab0').hl(f.x + 5, f.x + 11, f.bot - 22, '#3a6ab0');
    f.s.r(f.x + 5, f.bot - 19, 8, 2, '#1c1c22').r(f.x + 16, f.bot - 24, 8, 7, '#e8e4da');
    f.s.ell(f.x + f.w - 8, f.bot - 20, 3, 3, '#c8463a');
    f.s.r(f.x + 2, f.bot - 9, f.w - 4, 1, '#8a9098');
    for (const x of [f.x + 4, f.x + f.w - 6]) f.s.vl(x, f.bot - 8, f.bot - 1, '#6a7078');
    return done(f);
  },
  'monitor-desk'(o) {
    const f = frame(o, 14);
    const { top } = solid(f, f.x + 1, f.w - 2, f.h - 9, 9, SCI.t, SCI.f);
    monitor(f.s, f.x + 3, top - 10, 12, 9, SCREEN);
    monitor(f.s, f.x + f.w - 15, top - 10, 12, 9, GREEN_SCREEN);
    keyboard(f.s, f.x + 8, top + 1, 12);
    return done(f);
  },
  'fume-hood'(o) {
    const f = frame(o, 22);
    const { front } = solid(f, f.x + 1, f.w - 2, 4, 28, '#d8dce2', '#9aa2ac');
    f.s.r(f.x + 3, front + 2, f.w - 6, 13, '#2a3440');
    f.s.glow(f.x + 4, front + 3, f.w - 8, 1, '#bfe6f6');
    f.s.r(f.x + 3, front + 16, f.w - 6, 2, '#5e6670');
    f.s.r(f.x + 6, front + 9, 3, 5, '#5fd6ff').r(f.x + 11, front + 10, 2, 4, '#7dffb0');
    f.s.glow(f.x + f.w - 6, front + 20, 2, 1, '#7dffb0');
    return done(f);
  },
  'floor-lamp'(o) {
    const f = frame(o, 24);
    const cx = f.x + 8;
    f.s.r(cx - 1, f.bot - 26, 2, 24, '#3a3a40').r(cx - 4, f.bot - 3, 8, 2, '#3a3a40');
    f.s.r(cx - 5, f.bot - 34, 10, 8, '#f0dca8').r(cx - 5, f.bot - 34, 10, 2, '#fff0c8');
    f.s.glow(cx - 4, f.bot - 27, 8, 1, '#ffe0a0');
    return done(f);
  },
};

function fallback(o: FacilityObject): ObjectArt {
  const f = frame(o, 8);
  solid(f, f.x + 1, f.w - 2, Math.max(4, f.h - 8), 8, STEEL.t, STEEL.f);
  return done(f);
}

const cache = new Map<string, ObjectArt>();

/** Texture key for a piece: pieces that look the same share one. */
export function objectKey(o: FacilityObject): string {
  if (o.sprite === 'ak_goat_security_camera' && o.variant) return `wall-camera-${o.variant}`;
  if (o.type === 'fx') return `front-fx-${o.sprite}-${o.w}x${o.h}`;
  if (o.type === 'grounds') return `front-g-${o.sprite}-${o.w}x${o.h}`;
  const seed = Math.round(o.x * 31 + o.y * 17);
  const lic = licensedPick(o);
  return lic ? `front-lic-${o.type}-${o.w}x${o.h}-${lic.join('+')}` : `front-${o.type}-${o.w}x${o.h}-${o.variant ?? 0}-${seed % 9}-${isSci(o) ? 's' : 'w'}`;
}

// ---------------------------------------------------------------- licensed art

const pickBy = <T,>(list: T[], o: FacilityObject): T => list[Math.abs(Math.round(o.x * 7 + o.y * 13)) % list.length];
const WOOD_ROOMS = new Set(['library', 'archive', 'quarters']);
const LAB_ROOMS = new Set(['memory-lab', 'sim-lab', 'exp-a', 'exp-b']);

/**
 * Which licensed sprites replace this object, if any (and if this build has the atlas). Chosen so
 * the art keeps the facility's dark, clinical look: dark wood only in the library, archive and the
 * Director's quarters; hospital equipment in medical and the labs; crystals as lab specimens.
 */
function licensedPick(o: FacilityObject): string[] | null {
  if (!hasLicensed()) return null;
  const r = o.roomId;
  if (o.type === 'prop' || o.sprite?.startsWith('ak_signature_')) return o.sprite ? [o.sprite] : null;
  if (r === 'cafeteria') {
    // The serving line and back wall are a working kitchen.
    if (o.type === 'counter') return o.w >= 8 ? ['kt_range_gas', 'kt_grill_sausage', 'kt_prep_veg'] : o.w >= 3 ? ['kt_counter'] : ['kt_counter_short'];
    if (o.type === 'shelf' || o.type === 'cabinet') return ['kt_fridge_tall'];
  }
  switch (o.type) {
    case 'bookshelf':
      if (r === 'quarters') return ['mn_bookcase'];
      if (!WOOD_ROOMS.has(r) || o.w < 3) return null;
      return Array.from({ length: Math.max(1, Math.round((o.w * T) / 46)) }, (_, i) => (i % 2 ? 'bookshelf_b' : 'bookshelf_a'));
    case 'table':
      return WOOD_ROOMS.has(r) ? [o.w >= 4 ? 'table_long' : pickBy(['table_a', 'table_b'], o)] : ['lab_table'];
    case 'desk':
      return r === 'quarters' ? ['mn_desk'] : null;
    case 'fireplace':
      return ['mn_fireplace_lit'];
    case 'side-table':
      return WOOD_ROOMS.has(r) ? [pickBy(['mn_side_a', 'mn_side_b'], o)] : null;
    case 'locker':
      return o.h === 1 && o.w >= 2 ? Array.from({ length: Math.max(1, Math.round((o.w * T) / 20)) }, (_, i) => (i % 2 ? 'sh_locker_b' : 'sh_locker_a')) : null;
    case 'crate':
      return [pickBy(['sh_ammo_b', 'sh_mil_chest_b'], o)];
    case 'console':
      return LAB_ROOMS.has(r) && o.h === 1 && o.w >= 5 ? [pickBy(['lab_core_blue', 'lab_core_red', 'lab_core_blue2'], o)] : null;
    case 'crt-bank':
      return r === 'command' ? null : Array.from({ length: Math.max(1, Math.round((o.w * T) / 46)) }, (_, i) => ['lab_screen_a', 'lab_screen_b', 'lab_screen_c'][i % 3]);
    case 'security-desk':
      return ['cyber_terminal_cyan'];
    case 'server-rack':
      return ['lab_server'];
    case 'lab-bench':
      return ['lab_bench'];
    case 'shelf':
      return WOOD_ROOMS.has(r) ? null : o.w === 2 ? [pickBy(['sf_shelf_a', 'sf_shelf_b'], o)] : o.w >= 3 ? ['lab_shelf'] : null;
    case 'boxes':
      return [pickBy(['sf_crates_b', 'sh_box', 'sh_ammo_a'], o)];
    case 'bed':
      return r === 'quarters' ? ['mn_bed'] : ['cyber_bed'];
    case 'armchair':
      return WOOD_ROOMS.has(r) ? [pickBy(['mn_wingchair', 'mn_armchair'], o)] : null;
    case 'plant':
      return WOOD_ROOMS.has(r) || r === 'command' || r === 'lecture' ? [pickBy(['vase_a', 'vase_b', 'vase_c', 'vase_d'], o)] : null;
    case 'medical-cart':
      return [pickBy(['hosp_iv', 'hosp_oxygen', 'hosp_iv'], o)];
    case 'specimen-tank':
      return r === 'medical' ? ['hosp_oxygen'] : r === 'memory-lab' || r === 'sim-lab' ? ['lab_tank'] : LAB_ROOMS.has(r) ? [pickBy(['crystal_blue_3', 'crystal_white_3', 'crystal_violet_3'], o)] : null;
    case 'cabinet':
      return null;
    case 'vending':
      return [pickBy(['cyber_fridge_b', 'hosp_vending'], o)];
    case 'water-cooler':
      return ['hosp_water'];
    case 'equipment-rack':
      return r === 'medical' || r === 'memory-lab' ? ['hosp_lamp'] : null;
    case 'tree':
      return [pickBy(['tree_leaf_m', 'tree_moss_m', 'tree_leaf_s'], o)];
    default:
      return null;
  }
}

/** Art-pack pieces are composed at the packs' own 32 px per tile. */
const LIC_TILE = 32;

/** Compose the chosen licensed sprites over the object's footprint, standing on its floor line. */
function licensedArt(o: FacilityObject, names: string[]): ObjectArt | null {
  const parts = names.map((n) => sprite(n));
  if (parts.some((p) => !p)) return null;
  // Packs drawn on a 16 px grid are doubled (whole pixels) to sit on the 32 px grid; any other
  // size-check factor is applied to the finished image (ex), so pixels stay whole and crisp.
  const exact = names.map((n) => LIC_TILE / artDensity(n));
  const mult = exact.map((m) => (m >= 1.75 ? Math.round(m) : 1));
  const ex = exact[0] / mult[0];
  const FW = (o.w * LIC_TILE) / ex;
  const FH = (o.h * LIC_TILE) / ex;
  const totalW = parts.reduce((a, p, i) => a + p!.width * mult[i], 0);
  const maxH = Math.max(...parts.map((p, i) => p!.height * mult[i]));
  // Shrink to fit a footprint only when a piece is clearly too wide; never enlarge.
  const scale = totalW > FW + 12 ? FW / totalW : 1;
  const vehicle = names[0].startsWith('veh_');
  if (scale < 0.5 && !vehicle) return null;
  const crystal = o.type === 'specimen-tank' && names[0].startsWith('crystal');
  const plinth = crystal ? 10 : 0;
  const cw = Math.max(FW, Math.round(totalW * scale)) + 8;
  const ch = Math.max(FH, Math.round(maxH * scale) + plinth) + 4;
  const base = document.createElement('canvas');
  base.width = cw;
  base.height = ch;
  const ctx = base.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  if (crystal) {
    // A specimen plinth: navy base with a lit steel top.
    ctx.fillStyle = OUT_DARK;
    ctx.fillRect(Math.round(cw / 2) - 16, ch - 16, 32, 14);
    ctx.fillStyle = '#33405a';
    ctx.fillRect(Math.round(cw / 2) - 14, ch - 14, 28, 10);
    ctx.fillStyle = '#9aa6b6';
    ctx.fillRect(Math.round(cw / 2) - 14, ch - 14, 28, 2);
  }
  let x = Math.round((cw - totalW * scale) / 2);
  parts.forEach((p, i) => {
    const w = Math.round(p!.width * mult[i] * scale);
    const h = Math.round(p!.height * mult[i] * scale);
    if (scale < 1) {
      // Average pixels when shrinking rather than dropping them.
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
    }
    ctx.drawImage(p!, x, ch - h - 2 - plinth, w, h);
    ctx.imageSmoothingEnabled = false;
    x += w;
  });
  let emissive: HTMLCanvasElement | null = null;
  if (crystal) {
    // Specimens glow faintly in the dark.
    emissive = document.createElement('canvas');
    emissive.width = cw;
    emissive.height = ch;
    const e = emissive.getContext('2d')!;
    e.globalAlpha = 0.35;
    e.drawImage(base, 0, 0);
  }
  return { base, emissive, ox: Math.round((cw - FW) / 2), oy: Math.round(ch - FH), scale: (T / LIC_TILE) * ex };
}

/** Paint one piece of furniture. */
export function paintFrontObject(o: FacilityObject): ObjectArt {
  const seed = Math.round(o.x * 31 + o.y * 17);
  const key = objectKey(o);
  const hit = cache.get(key);
  if (hit) return hit;
  // A biodome scene piece: cut from the floor painting at 32 px per tile; it sits back on it exactly.
  const bd = o.sprite && (operationsAnchor(o.sprite) ?? biodomeAnchor(o.sprite));
  if (bd && o.sprite) {
    const base = sprite(o.sprite);
    if (base) return { base, emissive: null, ox: bd[0], oy: bd[1], scale: 0.5, shadow: false, smooth: true };
  }
  const anchor = o.sprite && hallAnchor(o.sprite);
  if (anchor && o.sprite) {
    const base = sprite(o.sprite);
    const under = hallUnderlay(o.sprite) ?? undefined;
    if (base) return { base, emissive: null, ox: anchor[0], oy: anchor[1], scale: 1, ...(under ? { under } : {}) };
  }
  if (o.sprite === 'ak_goat_security_camera' && o.variant) {
    const src = sprite(o.sprite);
    if (src) {
      const base = document.createElement('canvas');
      base.width=32; base.height=32;
      const g=base.getContext('2d')!;
      g.imageSmoothingEnabled=false;
      const face=o.variant;
      if (face===3 || face===4) {
        if (face===3) { g.translate(32,0); g.scale(-1,1); }
        g.drawImage(src,2,2,28,28);
      } else {
        // Looking along the barrel: the wall plate is behind the housing on the back wall.
        const top=face===1?3:9;
        g.fillStyle='#11111a'; g.fillRect(10,face===1?1:22,12,8); g.fillRect(6,top,20,18);
        g.fillStyle='#555d69'; g.fillRect(8,top+2,16,14);
        g.fillStyle='#89929c'; g.fillRect(8,top+2,16,3);
        g.fillStyle='#222934'; g.fillRect(10,top+7,12,8);
        if(face===1){g.fillStyle='#458c99';g.fillRect(13,top+8,6,6);g.fillStyle='#b4efef';g.fillRect(14,top+8,2,2);}
        else {g.fillStyle='#6c7480';g.fillRect(12,top+8,8,2);}
      }
      const art={base,emissive:null,ox:0,oy:face===2?0:8,scale:.5};
      cache.set(key,art);
      return art;
    }
  }
  if (o.type === 'fx') {
    // The effect's busiest frame, its pivot on the middle of the footprint (the map animates it).
    const e = fxEffect((o.sprite ?? '').slice(3));
    // Polished at 32 px detail (fxPolish.ts): twice the pixels and a margin, shown at half size.
    const still = e && polishedStill((o.sprite ?? '').slice(3));
    const pad = still && e ? (still.width - e.size[0] * 2) / 2 : 0;
    const art: ObjectArt = still && e ? { base: still, emissive: null, ox: e.pivot[0] * 2 + pad - o.w * 16, oy: e.pivot[1] * 2 + pad - o.h * 16, scale: 0.5 } : fallback(o);
    cache.set(key, art);
    return art;
  }
  if (o.type === 'grounds') {
    const g = hires(withoutOutline(() => paintGroundPiece(o)));
    cache.set(key, g);
    return g;
  }
  const lic = licensedPick(o);
  const painter = P[o.type];
  // Painted pieces are brought up to the packs' 32 px per tile (hires.ts).
  const art = (lic && licensedArt(o, lic)) || hires(withoutOutline(() => (painter ? painter(o, seed % 9) : fallback(o))));
  cache.set(key, art);
  return art;
}

// Doors are painted in doors.ts.
