/**
 * Doors: the Library's 25 door styles (DOOR_STYLES), made to go with the seven wall types.
 *
 * Painted at 32 px per tile (twice the building's 16) and shown at half size, so they carry the
 * same detail as the furniture. Each style is painted once square-on (its face, as in a back
 * wall); the other views come from that face, turned and foreshortened the way the walls are:
 * the front wall of the room above (seen from above and behind), the left and right walls (turned
 * to their angle, mirror images), and the doorway seen from above inside the wall's thickness.
 * doorLook (building.ts) says which view shows at each pixel, so a door sits flush in its wall.
 */
import { DOOR_STYLES, type DoorKind } from '@institute/shared';
import { FACE_DROP, T } from './front';
import { canvas, dk, h2, lt, OUT, Spr } from './paint';
import { DOOR_GEOM, DOOR_VIEW, wallFacePx, wallStripe, type DoorLook } from './building';
import type { ObjectArt } from './furniture';

const { TH: TH_, SF: SF_, SI: SI_, BF: BF_, BI: BI_ } = DOOR_GEOM;

/** Image pixels per world pixel. */
const K = 2;

type Painter = (s: Spr, W: number, H: number, len: number) => void;

/** Colours for the side-wall slab, and what runs along it. */
interface Slab {
  frame: string;
  leaf: string;
  acc?: string;
  mark?: 'hazard' | 'line' | 'glass' | 'planks' | 'bars' | 'rivets';
}

// ---------------------------------------------------------------- helpers

/** The frame: jambs, a lintel and a sill, outlined. Returns the inside rectangle. */
function frame(s: Spr, W: number, H: number, col: string, side = 3, top = 3): { x: number; y: number; w: number; h: number } {
  s.r(0, 0, W, H, col);
  s.hl(1, W - 2, 1, lt(col, 0.18));
  s.vl(1, 1, H - 3, lt(col, 0.1));
  s.vl(W - 2, 1, H - 3, dk(col, 0.16));
  // Sill.
  s.r(0, H - 2, W, 2, '#8a929a');
  s.hl(0, W - 1, H - 2, '#b4bcc4');
  s.vl(0, 0, H - 1, OUT).vl(W - 1, 0, H - 1, OUT).hl(0, W - 1, 0, OUT);
  const x = side;
  const y = top;
  const w = W - side * 2;
  const h = H - top - 2;
  // The opening's shadow line round the leaves.
  s.hl(x - 1, x + w, y - 1, dk(col, 0.4));
  s.vl(x - 1, y - 1, y + h - 1, dk(col, 0.4)).vl(x + w, y - 1, y + h - 1, dk(col, 0.3));
  return { x, y, w, h };
}

/** A flat leaf with a lit top and left edge and a shaded right edge. */
function leaf(s: Spr, x: number, y: number, w: number, h: number, col: string): void {
  s.r(x, y, w, h, col);
  s.hl(x, x + w - 1, y, lt(col, 0.16));
  s.vl(x, y, y + h - 1, lt(col, 0.08));
  s.vl(x + w - 1, y, y + h - 1, dk(col, 0.14));
}

/** A raised panel moulding. */
function panel(s: Spr, x: number, y: number, w: number, h: number, col: string): void {
  s.r(x, y, w, h, dk(col, 0.08));
  s.hl(x, x + w - 1, y, dk(col, 0.22)).vl(x, y, y + h - 1, dk(col, 0.22));
  s.hl(x, x + w - 1, y + h - 1, lt(col, 0.14)).vl(x + w - 1, y, y + h - 1, lt(col, 0.14));
  s.r(x + 2, y + 2, w - 4, h - 4, lt(col, 0.04));
}

/** Glass with a soft sky tint and a diagonal glint. */
function glass(s: Spr, x: number, y: number, w: number, h: number, tint = '#7ab8d8', frameCol = OUT): void {
  s.r(x, y, w, h, tint);
  for (let i = 0; i < w + h; i += 7) for (let k = 0; k < 2; k++) for (let j = 0; j < h; j++) {
    const px = x + i + k - j;
    if (px >= x && px < x + w) s.p(px, y + j, lt(tint, 0.26));
  }
  s.hl(x, x + w - 1, y, lt(tint, 0.3));
  s.hl(x - 1, x + w, y - 1, frameCol).hl(x - 1, x + w, y + h, frameCol).vl(x - 1, y, y + h - 1, frameCol).vl(x + w, y, y + h - 1, frameCol);
}

/** A round window. */
function porthole(s: Spr, cx: number, cy: number, r: number, rim: string): void {
  s.ell(cx, cy, r + 1.6, r + 1.6, OUT);
  s.ell(cx, cy, r + 0.9, r + 0.9, rim);
  s.ell(cx, cy, r, r, '#6fb0d0');
  s.ell(cx - r * 0.3, cy - r * 0.3, r * 0.4, r * 0.4, '#c8ecfc');
}

/** Diagonal warning stripes. */
function hazard(s: Spr, x: number, y: number, w: number, h: number): void {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) s.p(x + i, y + j, ((i + j) >> 2) % 2 ? '#262626' : '#e8b838');
  s.hl(x, x + w - 1, y, OUT);
}

function rivets(s: Spr, x0: number, x1: number, y: number, step: number, col: string): void {
  for (let x = x0; x <= x1; x += step) s.p(x, y, lt(col, 0.3)).p(x + 1, y + 1, dk(col, 0.35));
}

function knob(s: Spr, x: number, y: number, col = '#d8b45a'): void {
  s.r(x - 1, y - 1, 3, 3, OUT);
  s.p(x, y, col);
  s.p(x - 1, y - 1, dk(col, 0.3));
}

function pull(s: Spr, x: number, y: number, h: number, col: string): void {
  s.r(x - 1, y - 1, 3, h + 2, OUT);
  s.vl(x, y, y + h - 1, col);
}

/** Two leaves (a pair) or one, in the opening. Returns each leaf's rectangle. */
function leaves(o: { x: number; y: number; w: number; h: number }, pair: boolean): { x: number; y: number; w: number; h: number }[] {
  if (!pair) return [o];
  const half = Math.floor(o.w / 2);
  return [
    { x: o.x, y: o.y, w: half, h: o.h },
    { x: o.x + half, y: o.y, w: o.w - half, h: o.h },
  ];
}

function seam(s: Spr, o: { x: number; y: number; w: number; h: number }): void {
  s.vl(o.x + Math.floor(o.w / 2), o.y, o.y + o.h - 1, OUT);
}

function sun(s: Spr, cx: number, cy: number, r: number, col: string): void {
  for (let a = 0; a < 16; a++) {
    const t = (a / 16) * Math.PI * 2;
    for (let k = r + 1; k <= r + (a % 2 ? 3 : 5); k++) s.p(Math.round(cx + Math.cos(t) * k), Math.round(cy + Math.sin(t) * k), col);
  }
  s.ell(cx, cy, r, r, col);
  s.ell(cx, cy, r - 1.5, r - 1.5, '#2b2831');
  s.ell(cx, cy, 1.4, 1.4, col);
}

// ---------------------------------------------------------------- the 25 doors

const PAINT: Record<DoorKind, Painter> = {
  // Facility panel.
  standard: (s, W, H, len) => {
    const o = frame(s, W, H, '#9aa3ad');
    for (const l of leaves(o, len > 1)) {
      leaf(s, l.x, l.y, l.w, l.h, '#e4e8ec');
      glass(s, l.x + 3, l.y + 4, l.w - 6, 9);
      s.hl(l.x + 1, l.x + l.w - 2, l.y + l.h - 7, '#5aa6d8');
      s.r(l.x + (l === o || l.x === o.x ? l.w - 5 : 2), l.y + 18, 3, 6, '#b4bcc4');
    }
    if (len > 1) seam(s, o);
  },
  security: (s, W, H, len) => {
    const o = frame(s, W, H, '#8a929c');
    for (const l of leaves(o, len > 1)) {
      leaf(s, l.x, l.y, l.w, l.h, '#c8ccd2');
      glass(s, l.x + Math.floor(l.w / 2) - 4, l.y + 4, 8, 7);
      hazard(s, l.x, l.y + l.h - 7, l.w, 6);
    }
    if (len > 1) seam(s, o);
    // Card reader on the jamb.
    s.r(W - 3, 14, 3, 6, OUT).glow(W - 2, 15, 1, 2, '#7dffb0');
  },
  blast: (s, W, H, len) => {
    const o = frame(s, W, H, '#4c535c', 3, 3);
    leaf(s, o.x, o.y, o.w, o.h, '#7d858f');
    for (let y = o.y + 6; y < o.y + o.h; y += 7) s.hl(o.x, o.x + o.w - 1, y, dk('#7d858f', 0.28)).hl(o.x, o.x + o.w - 1, y + 1, lt('#7d858f', 0.12));
    hazard(s, o.x, o.y + Math.floor(o.h / 2) - 3, o.w, 6);
    rivets(s, o.x + 2, o.x + o.w - 3, o.y + 2, 5, '#7d858f');
    rivets(s, o.x + 2, o.x + o.w - 3, o.y + o.h - 4, 5, '#7d858f');
    if (len > 1) seam(s, o);
  },
  airlock: (s, W, H, len) => {
    const o = frame(s, W, H, '#6f7883', 4, 4);
    for (const l of leaves(o, len > 1)) {
      leaf(s, l.x, l.y, l.w, l.h, '#aab3bd');
      porthole(s, l.x + l.w / 2, l.y + 10, 4, '#6f7883');
      s.hl(l.x + 2, l.x + l.w - 3, l.y + l.h - 9, dk('#aab3bd', 0.2));
    }
    if (len > 1) {
      seam(s, o);
      s.vl(o.x + Math.floor(o.w / 2) + 1, o.y, o.y + o.h - 1, '#e8b838');
    }
    s.glow(Math.floor(W / 2) - 5, 1, 3, 2, '#ff4a3a').glow(Math.floor(W / 2) + 2, 1, 3, 2, '#7dffb0');
  },

  // Walnut panelling.
  oak: (s, W, H) => {
    const o = frame(s, W, H, '#4a2f1d');
    leaf(s, o.x, o.y, o.w, o.h, '#8a5a36');
    const pw = Math.floor((o.w - 6) / 2);
    for (const px of [o.x + 2, o.x + 4 + pw]) {
      panel(s, px, o.y + 3, pw, 13, '#8a5a36');
      panel(s, px, o.y + 19, pw, 12, '#8a5a36');
    }
    knob(s, o.x + o.w - 4, o.y + 18);
  },
  'library-doors': (s, W, H, len) => {
    const o = frame(s, W, H, '#3f2818');
    for (const [i, l] of leaves(o, len > 1).entries()) {
      leaf(s, l.x, l.y, l.w, l.h, '#7a4c2d');
      panel(s, l.x + 3, l.y + 3, l.w - 6, 15, '#7a4c2d');
      panel(s, l.x + 3, l.y + 21, l.w - 6, 10, '#7a4c2d');
      pull(s, i === 0 && len > 1 ? l.x + l.w - 3 : l.x + 2, l.y + 15, 6, '#d8b45a');
    }
    if (len > 1) seam(s, o);
  },
  study: (s, W, H) => {
    const o = frame(s, W, H, '#4a3020');
    leaf(s, o.x, o.y, o.w, o.h, '#6e4a31');
    glass(s, o.x + 3, o.y + 3, o.w - 6, 14, '#c9dbe0', '#3a2414');
    s.hl(o.x + 3, o.x + o.w - 4, o.y + 10, '#3a2414');
    panel(s, o.x + 3, o.y + 21, o.w - 6, 10, '#6e4a31');
    knob(s, o.x + o.w - 4, o.y + 19);
  },
  arched: (s, W, H) => {
    const o = frame(s, W, H, '#6b625a', 3, 3);
    leaf(s, o.x, o.y, o.w, o.h, '#6a4128');
    for (let x = o.x + 4; x < o.x + o.w; x += 5) s.vl(x, o.y, o.y + o.h - 1, dk('#6a4128', 0.25));
    // The arch: the corners above it are stone.
    const r = o.w / 2;
    for (let y = o.y; y < o.y + r; y++)
      for (let x = o.x; x < o.x + o.w; x++) {
        const dx = x + 0.5 - (o.x + r);
        const dy = y + 0.5 - (o.y + r);
        if (dx * dx + dy * dy > r * r) s.p(x, y, '#6b625a');
        else if (dx * dx + dy * dy > (r - 1.2) * (r - 1.2)) s.p(x, y, OUT);
      }
    for (const y of [o.y + 14, o.y + 28]) {
      s.hl(o.x, o.x + o.w - 1, y, '#2a2a2e').hl(o.x, o.x + o.w - 1, y + 1, '#2a2a2e');
      for (let x = o.x + 2; x < o.x + o.w; x += 4) s.p(x, y, '#8a8a94');
    }
    s.ell(o.x + o.w - 5, o.y + 21, 2.2, 2.2, '#2a2a2e');
    s.p(o.x + o.w - 5, o.y + 21, '#6a4128');
  },

  // Red brick.
  warehouse: (s, W, H) => {
    const o = frame(s, W, H, '#5e6a63', 3, 4);
    s.r(o.x, o.y, o.w, o.h, '#8d9a92');
    for (let y = o.y; y < o.y + o.h - 3; y += 3) s.hl(o.x, o.x + o.w - 1, y, lt('#8d9a92', 0.14)).hl(o.x, o.x + o.w - 1, y + 2, dk('#8d9a92', 0.22));
    s.r(o.x, o.y + o.h - 3, o.w, 3, '#4c5650');
    s.r(o.x + Math.floor(o.w / 2) - 3, o.y + o.h - 5, 6, 2, OUT);
    // The roll box over the opening.
    s.r(2, 0, W - 4, 4, '#4c5650');
    s.hl(2, W - 3, 1, '#6e7a73');
  },
  barn: (s, W, H, len) => {
    const o = frame(s, W, H, '#4a2a20', 3, 4);
    s.r(0, 0, W, 3, '#2a2a2e');
    for (let x = 4; x < W - 3; x += 10) s.ell(x, 1.5, 1.3, 1.3, '#8a8a94');
    for (const l of leaves(o, len > 1)) {
      s.r(l.x, l.y, l.w, l.h, '#9a3328');
      for (let x = l.x + 3; x < l.x + l.w; x += 4) s.vl(x, l.y, l.y + l.h - 1, dk('#9a3328', 0.2));
      const t = '#ece4d4';
      s.r(l.x, l.y, l.w, 2, t).r(l.x, l.y + l.h - 2, l.w, 2, t).r(l.x, l.y, 2, l.h, t).r(l.x + l.w - 2, l.y, 2, l.h, t);
      for (let j = 0; j < l.h - 4; j++) {
        const k = j / (l.h - 5);
        const xa = Math.round(l.x + 2 + k * (l.w - 6));
        const xb = Math.round(l.x + l.w - 4 - k * (l.w - 6));
        s.r(xa, l.y + 2 + j, 2, 1, t).r(xb, l.y + 2 + j, 2, 1, t);
      }
    }
    if (len > 1) seam(s, o);
  },
  'fire-exit': (s, W, H) => {
    const o = frame(s, W, H, '#3a4a40');
    leaf(s, o.x, o.y, o.w, o.h, '#2f7a4a');
    s.glow(o.x + 4, o.y + 3, o.w - 8, 6, '#3fc46a');
    s.r(o.x + 6, o.y + 4, 2, 4, '#f4fff6').r(o.x + 9, o.y + 5, 4, 1, '#f4fff6').r(o.x + o.w - 8, o.y + 4, 3, 4, '#f4fff6');
    s.r(o.x + 1, o.y + 17, o.w - 2, 3, OUT);
    s.hl(o.x + 2, o.x + o.w - 3, o.y + 18, '#c8ccd2');
    s.r(o.x + 3, o.y + o.h - 6, o.w - 6, 4, dk('#2f7a4a', 0.18));
  },

  // Clinical tile.
  ward: (s, W, H, len) => {
    const o = frame(s, W, H, '#8aa69a');
    for (const l of leaves(o, len > 1)) {
      leaf(s, l.x, l.y, l.w, l.h, '#bfd8cc');
      porthole(s, l.x + l.w / 2, l.y + 10, 4.5, '#8aa69a');
      s.r(l.x + 1, l.y + l.h - 7, l.w - 2, 6, '#a8b0b6');
      s.hl(l.x + 1, l.x + l.w - 2, l.y + l.h - 7, '#d4dade');
    }
    if (len > 1) seam(s, o);
  },
  cleanroom: (s, W, H) => {
    const o = frame(s, W, H, '#b8c2c8', 3, 4);
    leaf(s, o.x, o.y, o.w, o.h, '#eef2f4');
    s.r(o.x + 2, o.y + 2, o.w - 4, o.h - 4, '#c0cad0');
    s.r(o.x + 3, o.y + 3, o.w - 6, o.h - 6, '#eef2f4');
    glass(s, o.x + 5, o.y + 5, o.w - 10, 12);
    s.r(o.x + o.w - 6, o.y + 20, 2, 7, '#8a949c');
    s.glow(Math.floor(W / 2) - 1, 1, 3, 2, '#7dffb0');
  },
  surgery: (s, W, H, len) => {
    const o = frame(s, W, H, '#5f8f8a');
    for (const [i, l] of leaves(o, len > 1).entries()) {
      leaf(s, l.x, l.y, l.w, l.h, '#4fa39b');
      const wx = i === 0 && len > 1 ? l.x + l.w - 8 : l.x + 4;
      glass(s, wx, l.y + 4, 4, 18, '#9fd4e4');
      s.r(i === 0 && len > 1 ? l.x + 2 : l.x + l.w - 7, l.y + 15, 5, 7, '#c8ccd2');
    }
    if (len > 1) seam(s, o);
  },
  'glass-slide': (s, W, H, len) => {
    const o = frame(s, W, H, '#9aa3ad', 2, 3);
    for (const l of leaves(o, len > 1)) glass(s, l.x + 1, l.y + 1, l.w - 2, l.h - 3, '#8fc6de', '#6f7883');
    s.r(o.x, o.y + o.h - 3, o.w, 3, '#6f7883');
    if (len > 1) s.vl(o.x + Math.floor(o.w / 2), o.y, o.y + o.h - 1, '#6f7883');
  },

  // Padded cell.
  cell: (s, W, H) => {
    const o = frame(s, W, H, '#7d858c', 3, 3);
    leaf(s, o.x, o.y, o.w, o.h, '#d9dcd6');
    for (let y = o.y + 3; y < o.y + o.h - 2; y += 6) s.r(o.x + 1, y, 2, 2, '#5d646b');
    s.r(o.x + 5, o.y + 8, o.w - 10, 3, '#5d646b');
    s.r(o.x + 6, o.y + 9, o.w - 12, 1, OUT);
    s.r(o.x + 5, o.y + 22, o.w - 10, 6, dk('#d9dcd6', 0.14));
    s.hl(o.x + 5, o.x + o.w - 6, o.y + 22, '#8a929a');
    knob(s, o.x + o.w - 4, o.y + 17, '#8a929a');
  },
  'padded-door': (s, W, H) => {
    const o = frame(s, W, H, '#b5ad98');
    s.r(o.x, o.y, o.w, o.h, '#ebe5d4');
    for (let j = 0; j < o.h; j++)
      for (let i = 0; i < o.w; i++) {
        const a = (i + j) % 6;
        const b = (((i - j) % 6) + 6) % 6;
        if (a === 0 && b === 0) s.p(o.x + i, o.y + j, '#b5ad98');
        else if (a === 0 || b === 0) s.p(o.x + i, o.y + j, '#d6ceb8');
      }
    glass(s, o.x + Math.floor(o.w / 2) - 3, o.y + 5, 6, 6, '#a9c8d4', '#8a826e');
    s.r(o.x + o.w - 5, o.y + 18, 2, 3, '#8a826e');
  },
  isolation: (s, W, H) => {
    const o = frame(s, W, H, '#5a6068', 3, 4);
    leaf(s, o.x, o.y, o.w, o.h, '#8e969e');
    s.r(o.x + 2, o.y + 2, o.w - 4, o.h - 4, dk('#8e969e', 0.1));
    s.r(o.x + 3, o.y + 3, o.w - 6, o.h - 6, '#8e969e');
    glass(s, o.x + Math.floor(o.w / 2) - 3, o.y + 6, 6, 5);
    s.ell(o.x + o.w / 2, o.y + 21, 4, 4, OUT);
    s.ell(o.x + o.w / 2, o.y + 21, 3, 3, '#c8ccd2');
    s.ell(o.x + o.w / 2, o.y + 21, 1.6, 1.6, '#5a6068');
    hazard(s, o.x, o.y + o.h - 5, o.w, 4);
    s.glow(Math.floor(W / 2) - 2, 0, 4, 3, '#ff4a3a');
  },

  // Bare concrete.
  bunker: (s, W, H) => {
    const o = frame(s, W, H, '#6c6f73', 4, 4);
    leaf(s, o.x, o.y, o.w, o.h, '#5d646b');
    for (const y of [o.y + 6, o.y + 16, o.y + 26]) s.r(o.x, y, o.w, 3, '#4a5056').hl(o.x, o.x + o.w - 1, y, lt('#5d646b', 0.12));
    s.r(o.x, o.y + 3, 3, 5, '#3a3f44').r(o.x, o.y + o.h - 9, 3, 5, '#3a3f44');
    const cx = o.x + o.w / 2 + 1;
    const cy = o.y + 21;
    s.ell(cx, cy, 4.4, 4.4, OUT);
    s.ell(cx, cy, 3.4, 3.4, '#c8ccd2');
    s.ell(cx, cy, 2.2, 2.2, '#5d646b');
    s.hl(Math.round(cx - 4), Math.round(cx + 3), Math.round(cy), '#c8ccd2').vl(Math.round(cx), Math.round(cy - 4), Math.round(cy + 3), '#c8ccd2');
  },
  vault: (s, W, H) => {
    frame(s, W, H, '#5a5e63', 3, 3);
    s.r(3, 3, W - 6, H - 5, '#3a3d41');
    const cx = W / 2;
    const cy = (H - 2) / 2 + 1;
    const r = Math.min(W, H) / 2 - 3;
    s.ell(cx, cy, r + 1.2, r + 1.2, OUT);
    s.ell(cx, cy, r, r, '#8e969e');
    s.ell(cx, cy, r - 2.5, r - 2.5, '#a8b0b8');
    for (let a = 0; a < 12; a++) {
      const t = (a / 12) * Math.PI * 2;
      s.p(Math.round(cx + Math.cos(t) * (r - 1.2)), Math.round(cy + Math.sin(t) * (r - 1.2)), '#5a5e63');
    }
    for (let a = 0; a < 3; a++) {
      const t = (a / 3) * Math.PI;
      for (let k = -6; k <= 6; k++) s.p(Math.round(cx + Math.cos(t) * k), Math.round(cy + Math.sin(t) * k), '#5a5e63');
    }
    s.ell(cx, cy, 2.4, 2.4, '#d8dde2');
  },
  rusted: (s, W, H) => {
    const o = frame(s, W, H, '#4f4a45');
    s.r(o.x, o.y, o.w, o.h, '#7e5a42');
    for (let j = 0; j < o.h; j++)
      for (let i = 0; i < o.w; i++) {
        const v = h2((o.x + i) >> 1, (o.y + j) >> 1, 91);
        if (v < 0.2) s.p(o.x + i, o.y + j, '#6a4128');
        else if (v > 0.85) s.p(o.x + i, o.y + j, '#b06a3a');
      }
    for (const y of [o.y + 2, o.y + o.h - 3]) rivets(s, o.x + 2, o.x + o.w - 3, y, 4, '#7e5a42');
    s.vl(o.x, o.y, o.y + o.h - 1, lt('#7e5a42', 0.1));
    s.r(o.x + o.w - 5, o.y + 16, 3, 6, OUT).r(o.x + o.w - 4, o.y + 17, 1, 4, '#9a9aa2');
  },

  // Obsidian and gold.
  gilded: (s, W, H, len) => {
    const o = frame(s, W, H, '#c9a24a');
    for (const [i, l] of leaves(o, len > 1).entries()) {
      leaf(s, l.x, l.y, l.w, l.h, '#1f1c24');
      for (const [y, h] of [[3, 14], [20, 11]]) {
        s.hl(l.x + 3, l.x + l.w - 4, l.y + y, '#d8b45a').hl(l.x + 3, l.x + l.w - 4, l.y + y + h, '#8a6a2a');
        s.vl(l.x + 3, l.y + y, l.y + y + h, '#d8b45a').vl(l.x + l.w - 4, l.y + y, l.y + y + h, '#8a6a2a');
      }
      pull(s, i === 0 && len > 1 ? l.x + l.w - 3 : l.x + 2, l.y + 14, 6, '#e8c868');
    }
    if (len > 1) seam(s, o);
  },
  temple: (s, W, H, len) => {
    const o = frame(s, W, H, '#b8933c');
    s.r(o.x, o.y, o.w, o.h, '#2b2831');
    s.hl(o.x, o.x + o.w - 1, o.y + 1, '#b8933c').hl(o.x, o.x + o.w - 1, o.y + o.h - 2, '#b8933c');
    if (len > 1) seam(s, o);
    sun(s, W / 2, o.y + o.h / 2, Math.min(5, o.w / 5), '#d8b45a');
  },
  lodge: (s, W, H) => {
    const o = frame(s, W, H, '#17151b', 4, 3);
    leaf(s, o.x, o.y, o.w, o.h, '#5a1e24');
    // Gold pillars on the jambs.
    for (const x of [0, W - 4]) {
      s.r(x, 2, 4, H - 4, '#c9a24a');
      s.vl(x + 1, 2, H - 3, '#e8c868').vl(x + 3, 2, H - 3, '#8a6a2a');
      s.r(x, 1, 4, 2, '#e8c868').r(x, H - 4, 4, 2, '#e8c868');
    }
    // A gold triangle with an eye.
    const cx = Math.round(o.x + o.w / 2);
    for (let j = 0; j < 8; j++) s.hl(cx - j, cx + j, o.y + 3 + j, j === 7 || j === 0 ? '#d8b45a' : '#5a1e24').p(cx - j, o.y + 3 + j, '#d8b45a').p(cx + j, o.y + 3 + j, '#d8b45a');
    s.r(cx - 1, o.y + 7, 3, 2, '#f4efe4').p(cx, o.y + 7, OUT).p(cx, o.y + 8, OUT);
    panel(s, o.x + 3, o.y + 15, o.w - 6, 15, '#5a1e24');
    knob(s, o.x + o.w - 4, o.y + 19, '#e8c868');
  },
  crypt: (s, W, H) => {
    const o = frame(s, W, H, '#26232c', 3, 3);
    s.r(o.x, o.y, o.w, o.h, '#0b0a0e');
    for (const y of [o.y + 9, o.y + o.h - 9]) s.r(o.x, y, o.w, 2, '#b8933c');
    for (let x = o.x + 2; x < o.x + o.w - 1; x += 4) {
      s.vl(x, o.y + 3, o.y + o.h - 1, '#c9a24a').vl(x + 1, o.y + 3, o.y + o.h - 1, '#8a6a2a');
      s.p(x, o.y + 1, '#e8c868').r(x - 1, o.y + 2, 3, 1, '#e8c868');
    }
    s.r(Math.floor(W / 2) - 3, o.y + 15, 6, 7, '#b8933c');
    s.p(Math.floor(W / 2), o.y + 18, OUT).p(Math.floor(W / 2), o.y + 19, OUT);
  },
};

/** Each style's frame and leaf colours, and what runs along the leaf (the doorway seen from above). */
const SLAB: Record<DoorKind, Slab> = {
  standard: { frame: '#9aa3ad', leaf: '#e4e8ec', acc: '#5aa6d8', mark: 'line' },
  security: { frame: '#8a929c', leaf: '#c8ccd2', mark: 'hazard' },
  blast: { frame: '#4c535c', leaf: '#7d858f', mark: 'hazard' },
  airlock: { frame: '#6f7883', leaf: '#aab3bd', acc: '#e8b838', mark: 'line' },
  oak: { frame: '#4a2f1d', leaf: '#8a5a36', mark: 'planks' },
  'library-doors': { frame: '#3f2818', leaf: '#7a4c2d', acc: '#d8b45a', mark: 'line' },
  study: { frame: '#4a3020', leaf: '#6e4a31', mark: 'glass' },
  arched: { frame: '#6b625a', leaf: '#6a4128', mark: 'planks' },
  warehouse: { frame: '#5e6a63', leaf: '#8d9a92', mark: 'bars' },
  barn: { frame: '#4a2a20', leaf: '#9a3328', acc: '#ece4d4', mark: 'line' },
  'fire-exit': { frame: '#3a4a40', leaf: '#2f7a4a', acc: '#c8ccd2', mark: 'line' },
  ward: { frame: '#8aa69a', leaf: '#bfd8cc', mark: 'glass' },
  cleanroom: { frame: '#b8c2c8', leaf: '#eef2f4', mark: 'glass' },
  surgery: { frame: '#5f8f8a', leaf: '#4fa39b', mark: 'glass' },
  'glass-slide': { frame: '#9aa3ad', leaf: '#8fc6de', mark: 'glass' },
  cell: { frame: '#7d858c', leaf: '#d9dcd6', acc: '#5d646b', mark: 'rivets' },
  'padded-door': { frame: '#b5ad98', leaf: '#ebe5d4', acc: '#d6ceb8', mark: 'rivets' },
  isolation: { frame: '#5a6068', leaf: '#8e969e', mark: 'hazard' },
  bunker: { frame: '#6c6f73', leaf: '#5d646b', mark: 'bars' },
  vault: { frame: '#5a5e63', leaf: '#8e969e', acc: '#5a5e63', mark: 'rivets' },
  rusted: { frame: '#4f4a45', leaf: '#7e5a42', acc: '#b06a3a', mark: 'rivets' },
  gilded: { frame: '#c9a24a', leaf: '#1f1c24', acc: '#d8b45a', mark: 'line' },
  temple: { frame: '#b8933c', leaf: '#2b2831', acc: '#d8b45a', mark: 'line' },
  lodge: { frame: '#c9a24a', leaf: '#5a1e24', acc: '#d8b45a', mark: 'line' },
  crypt: { frame: '#26232c', leaf: '#0b0a0e', acc: '#c9a24a', mark: 'bars' },
};

const styleOf = (kind: string): DoorKind => (kind in PAINT ? (kind as DoorKind) : 'standard');

// ---------------------------------------------------------------- the four views

/** Pixels of one picture, RGBA, row by row. */
interface Px {
  w: number;
  h: number;
  d: Uint8ClampedArray;
}

const OUT_RGB = [0x11, 0x11, 0x1a] as const;
const SEAM_RGB = [0x59, 0x60, 0x6c] as const;

function pxOf(c: HTMLCanvasElement): Px {
  return { w: c.width, h: c.height, d: c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data };
}

function blank(w: number, h: number): Px {
  return { w, h, d: new Uint8ClampedArray(w * h * 4) };
}

function setPx(p: Px, x: number, y: number, rgb: readonly number[], a = 255): void {
  const i = (y * p.w + x) * 4;
  p.d[i] = rgb[0];
  p.d[i + 1] = rgb[1];
  p.d[i + 2] = rgb[2];
  p.d[i + 3] = a;
}

/** Darken a picture's pixels the way the walls shade a face turned away from the light. */
function shadeRow(p: Px, x0: number, x1: number, y0: number, y1: number, k: number): void {
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = (y * p.w + x) * 4;
      p.d[i] = Math.round(p.d[i] * (1 - k));
      p.d[i + 1] = Math.round(p.d[i + 1] * (1 - k));
      p.d[i + 2] = Math.round(p.d[i + 2] * (1 - k));
    }
}

/** Face height in picture pixels (TH + FACE_DROP world pixels). */
const DOOR_FACE_H = (TH_ + FACE_DROP) * K;

const faces = new Map<string, Px>();
/**
 * The door seen square-on, as it stands in a back wall: len tiles wide, the face's full height.
 * Its top and foot are the wall's own lines, so it sits flush with the face round it.
 */
function face(id: DoorKind, len: number): Px {
  const key = `${id}:${len}`;
  const hit = faces.get(key);
  if (hit) return hit;
  const W = len * T * K;
  const s = new Spr(W, DOOR_FACE_H);
  PAINT[id](s, W, DOOR_FACE_H, len);
  const src = pxOf(s.c);
  // One row down (the painted top row is the wall's line again), then the wall's line top and
  // foot: no sill sticking out onto the floor.
  const p = blank(W, DOOR_FACE_H);
  for (let y = 0; y < DOOR_FACE_H; y++)
    for (let x = 0; x < W; x++) {
      if (y < K || y >= DOOR_FACE_H - K) {
        setPx(p, x, y, OUT_RGB);
        continue;
      }
      const i = ((y - 1) * W + x) * 4;
      setPx(p, x, y, [src.d[i], src.d[i + 1], src.d[i + 2]], src.d[i + 3]);
    }
  faces.set(key, p);
  return p;
}

/** Colour distance between two rows of a picture. */
function rowDiff(p: Px, a: number, b: number): number {
  let s = 0;
  for (let x = 0; x < p.w; x++) {
    const i = (a * p.w + x) * 4;
    const j = (b * p.w + x) * 4;
    s += Math.abs(p.d[i] - p.d[j]) + Math.abs(p.d[i + 1] - p.d[j + 1]) + Math.abs(p.d[i + 2] - p.d[j + 2]);
  }
  return s;
}

/**
 * Which of the face's rows to keep when the door is seen at a steep angle (n rows, head first).
 * Evenly spaced, each picked from its own stretch: the row that differs most from the one kept
 * before it, so edges and stripes survive the squeeze instead of falling between samples.
 */
function keepRows(p: Px, n: number): number[] {
  const first = K;
  const span = p.h - 2 * K;
  const rows: number[] = [];
  let prev = -1;
  for (let k = 0; k < n; k++) {
    const a = first + Math.floor((k * span) / n);
    const b = Math.max(a + 1, first + Math.floor(((k + 1) * span) / n));
    const mid = Math.floor((a + b - 1) / 2);
    let best = mid;
    if (prev >= 0) {
      let bd = rowDiff(p, prev, mid) + 0.5;
      for (let r = a; r < b; r++) {
        const dd = rowDiff(p, prev, r);
        if (dd > bd) {
          bd = dd;
          best = r;
        }
      }
    }
    rows.push(best);
    prev = best;
  }
  return rows;
}

/** Wall line, then the door squeezed into the band, then the wall line again. */
const BAND_FRONT = (BI_ + BF_) * K;
const BAND_SIDE = (SI_ + SF_) * K;

const bands = new Map<string, Px>();
/**
 * The door in the front wall of the room above it: seen from above and behind, foreshortened like
 * that low wall (its foot at the band's top, against the floor, its head at the bottom).
 */
function frontBand(id: DoorKind, len: number): Px {
  const key = `f:${id}:${len}`;
  const hit = bands.get(key);
  if (hit) return hit;
  const f = face(id, len);
  const n = BAND_FRONT - 2 * K;
  const rows = keepRows(f, n);
  const p = blank(f.w, BAND_FRONT);
  for (let y = 0; y < BAND_FRONT; y++)
    for (let x = 0; x < f.w; x++) {
      if (y < K || y >= BAND_FRONT - K) {
        setPx(p, x, y, OUT_RGB);
        continue;
      }
      // Band row K is the foot (the face's last kept row), the last one the head.
      const r = rows[n - 1 - (y - K)];
      const i = (r * f.w + x) * 4;
      setPx(p, x, y, [f.d[i], f.d[i + 1], f.d[i + 2]], f.d[i + 3]);
    }
  shadeRow(p, 0, p.w, K, BAND_FRONT - K, 0.16);
  bands.set(key, p);
  return p;
}

/**
 * The door in a room's left wall: turned to the wall's angle, its head against the wall top (the
 * band's left edge), its foot on the floor (the right edge), its width running down the wall.
 * The right wall's view is its mirror image.
 */
function sideBand(id: DoorKind, len: number, right: boolean): Px {
  const key = `${right ? 'r' : 'l'}:${id}:${len}`;
  const hit = bands.get(key);
  if (hit) return hit;
  const f = face(id, len);
  const n = BAND_SIDE - 2 * K;
  const rows = keepRows(f, n);
  const H = f.w;
  const p = blank(BAND_SIDE, H);
  for (let y = 0; y < H; y++)
    for (let c = 0; c < BAND_SIDE; c++) {
      const x = right ? BAND_SIDE - 1 - c : c;
      if (c < K || c >= BAND_SIDE - K) {
        setPx(p, x, y, OUT_RGB);
        continue;
      }
      // Across the band: head (by the wall top) to foot (by the floor). Down the wall: the face's
      // left edge is at the south end, so the door reads the same from either room.
      const r = rows[c - K];
      const i = (r * f.w + (f.w - 1 - y)) * 4;
      setPx(p, x, y, [f.d[i], f.d[i + 1], f.d[i + 2]], f.d[i + 3]);
    }
  shadeRow(p, K, BAND_SIDE - K, 0, H, 0.26);
  // The strip by the wall top a shade darker still, as on the side walls.
  if (right) shadeRow(p, BAND_SIDE - 2 * K, BAND_SIDE - K, 0, H, 0.12);
  else shadeRow(p, K, 2 * K, 0, H, 0.12);
  bands.set(key, p);
  return p;
}

const tops = new Map<string, Px>();
/**
 * The doorway seen from above, inside the wall's thickness (what is left of the wall top between
 * the faces): the frame's jambs at either end, the shut leaf across the middle, the steel sill
 * either side of it, and the wall's outline where it meets the outside.
 * across: the thickness shown (world px), along: the door's length (world px).
 */
function topView(id: DoorKind, len: number, across: number, outA: boolean, outB: boolean): Px {
  const key = `t:${id}:${len}:${across}:${outA ? 1 : 0}${outB ? 1 : 0}`;
  const hit = tops.get(key);
  if (hit) return hit;
  const st = SLAB[id];
  const A = across * K;
  const L = len * T * K;
  // Drawn with the doorway running left to right (a door in a back or front wall); turned for
  // side walls by the caller.
  const s = new Spr(L, A);
  // The sill: a plain steel plate a shade under the wall top, so the doorway reads as part of the
  // wall it is set in.
  const sill = '#aab2bb';
  s.r(0, 0, L, A, sill);
  // The shut leaf, across the middle, with its shadow on the sill.
  const lh = Math.min(4, Math.max(2, A - 4));
  const ly = Math.floor((A - lh) / 2);
  s.hl(4, L - 5, ly + lh + 1, dk(sill, 0.1));
  s.r(4, ly, L - 8, lh, st.leaf);
  s.hl(4, L - 5, ly, lt(st.leaf, 0.22));
  if (lh > 2) s.hl(4, L - 5, ly + lh - 1, dk(st.leaf, 0.2));
  if (st.acc && st.mark === 'line') s.hl(4, L - 5, ly + Math.floor(lh / 2), st.acc);
  s.hl(4, L - 5, ly - 1, OUT).hl(4, L - 5, ly + lh, OUT);
  if (len > 1) s.r(L / 2 - 1, ly - 1, 2, lh + 2, OUT);
  // The sill's edges against the jambs, a fine groove.
  s.vl(4, 0, A - 1, dk(sill, 0.12)).vl(L - 5, 0, A - 1, dk(sill, 0.12));
  // The jambs, lined up with the frame's sides on the face.
  for (const x of [0, L - 4]) {
    s.r(x, 0, 4, A, st.frame);
    s.vl(x + 1, 0, A - 1, lt(st.frame, 0.2));
    s.vl(x + 3, 0, A - 1, dk(st.frame, 0.25));
  }
  s.vl(0, 0, A - 1, OUT).vl(L - 1, 0, A - 1, OUT);
  // The building's outline where the doorway meets the outside.
  if (outA) s.r(0, 0, L, K, OUT);
  if (outB) s.r(0, A - K, L, K, OUT);
  const p = pxOf(s.c);
  tops.set(key, p);
  return p;
}

const pictures = new Map<string, ObjectArt>();
/**
 * A door's picture on the map: each pixel of its look (doorLook) filled from the view that shows
 * there. Drawn at (look.x, look.y), half size.
 */
export function paintDoor(kind: string, look: DoorLook): ObjectArt {
  const id = styleOf(kind);
  const key = `${id}:${look.key}`;
  const hit = pictures.get(key);
  if (hit) return hit;
  const { tx, ty, len, horizontal: hz } = look;
  const across = look.top.b - look.top.a;
  // Which edges of the doorway meet the outside (no face there).
  const top = topView(id, len, across, hz ? !look.front : !look.right, hz ? !look.back : !look.left);
  const f = look.back ? face(id, len) : null;
  const fb = look.front ? frontBand(id, len) : null;
  const lb = look.left ? sideBand(id, len, false) : null;
  const rb = look.right ? sideBand(id, len, true) : null;
  const W = look.w * K;
  const H = look.h * K;
  const out = blank(W, H);
  const copy = (src: Px, sx: number, sy: number, x: number, y: number) => {
    if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) return;
    const i = (sy * src.w + sx) * 4;
    setPx(out, x, y, [src.d[i], src.d[i + 1], src.d[i + 2]], src.d[i + 3]);
  };
  const at = (i: number, j: number) => (i < 0 || j < 0 || i >= look.w || j >= look.h ? DOOR_VIEW.none : look.px[j * look.w + i]);
  for (let j = 0; j < look.h; j++)
    for (let i = 0; i < look.w; i++) {
      const v = look.px[j * look.w + i];
      if (v === DOOR_VIEW.none || v === DOOR_VIEW.other) continue;
      const X = look.x + i;
      const Y = look.y + j;
      // A corner where another face takes over: the wall's seam line, as between its own faces.
      const seam = v !== DOOR_VIEW.top && [at(i - 1, j), at(i + 1, j), at(i, j - 1), at(i, j + 1)].includes(DOOR_VIEW.other);
      for (let sj = 0; sj < K; sj++)
        for (let si = 0; si < K; si++) {
          const x = i * K + si;
          const y = j * K + sj;
          if (seam) {
            setPx(out, x, y, SEAM_RGB);
            continue;
          }
          if (v === DOOR_VIEW.back && f) copy(f, (X - tx * T) * K + si, (Y - ((ty + 1) * T - TH_)) * K + sj, x, y);
          else if (v === DOOR_VIEW.front && fb) copy(fb, (X - tx * T) * K + si, (Y - (ty * T - BI_)) * K + sj, x, y);
          else if (v === DOOR_VIEW.left && lb) copy(lb, (X - ((tx + 1) * T - SF_)) * K + si, (Y - ty * T) * K + sj, x, y);
          else if (v === DOOR_VIEW.right && rb) copy(rb, (X - (tx * T - SI_)) * K + si, (Y - ty * T) * K + sj, x, y);
          else if (v === DOOR_VIEW.top) {
            // The doorway runs along the door: across the wall is down for a back or front wall,
            // to the right for a side wall.
            const along = hz ? (X - tx * T) * K + si : (Y - ty * T) * K + sj;
            const acr = (hz ? Y - ty * T : X - tx * T) * K + (hz ? sj : si) - look.top.a * K;
            copy(top, along, acr, x, y);
          }
        }
    }
  const c = canvas(W, H);
  const g = c.getContext('2d')!;
  const img = g.createImageData(W, H);
  img.data.set(out.d);
  g.putImageData(img, 0, 0);
  const art: ObjectArt = { base: c, emissive: null, ox: 0, oy: 0, scale: 1 / K };
  pictures.set(key, art);
  return art;
}

/**
 * A door on its own, square-on (as in a back wall), for one carried in hand: len tiles wide, the
 * face's height. Half size, like the map.
 */
export function doorFaceArt(kind: string, len: number): ObjectArt {
  const id = styleOf(kind);
  const key = `face:${id}:${len}`;
  const hit = pictures.get(key);
  if (hit) return hit;
  const f = face(id, len);
  const c = canvas(f.w, f.h);
  const g = c.getContext('2d')!;
  const img = g.createImageData(f.w, f.h);
  img.data.set(f.d);
  g.putImageData(img, 0, 0);
  const art: ObjectArt = { base: c, emissive: null, ox: 0, oy: 0, scale: 1 / K };
  pictures.set(key, art);
  return art;
}

const swatches = new Map<string, string>();
/**
 * A door style's picture for the Library: the door set into a stretch of the wall type it is made
 * for (the wall top with the doorway in it, the face, the floor at its foot), as it looks in a room.
 */
export function doorSwatch(kind: string): string {
  const id = styleOf(kind);
  const hit = swatches.get(id);
  if (hit) return hit;
  const style = DOOR_STYLES.find((d) => d.id === id)!;
  const tiles = 4;
  const W = tiles * T * K;
  const capH = 5 * K;
  const faceH = 20 * K;
  const floorH = 6 * K;
  const H = capH + faceH + floorH;
  const c = canvas(W, H);
  const g = c.getContext('2d')!;
  const img = g.createImageData(W, H);
  const stripe = wallStripe(style.wall);
  const put = (x: number, y: number, rgb: readonly number[]) => {
    const i = (y * W + x) * 4;
    img.data[i] = rgb[0];
    img.data[i + 1] = rgb[1];
    img.data[i + 2] = rgb[2];
    img.data[i + 3] = 255;
  };
  const hex = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const wy = Math.floor(y / K);
      const wx = Math.floor(x / K);
      let rgb: readonly number[];
      if (wy === 0 || wy === 5 || wy === 24) rgb = hex(OUT);
      else if (wy < 5) rgb = hex(wy === 1 ? '#98a1ab' : '#b4bcc5');
      else if (wy < 24) rgb = stripe && wy === 7 ? hex(stripe) : wallFacePx(style.wall, wx, 24 - wy, 20);
      else rgb = hex(wy < 27 ? '#2a3546' : '#3a4a62');
      put(x, y, rgb);
    }
  // The door: the doorway in the wall top, its face below (flush with the wall's lines).
  const dx = Math.round((W - style.w * T * K) / 2);
  const top = topView(id, style.w, 5, true, false);
  const f = face(id, style.w);
  for (let y = 0; y < capH + faceH; y++)
    for (let x = 0; x < f.w; x++) {
      const src = y < capH ? top : f;
      const sy = y < capH ? y : y - capH;
      const i = (sy * src.w + x) * 4;
      if (src.d[i + 3]) put(dx + x, y, [src.d[i], src.d[i + 1], src.d[i + 2]]);
    }
  g.putImageData(img, 0, 0);
  const out = canvas(W * 2, H * 2);
  const og = out.getContext('2d')!;
  og.imageSmoothingEnabled = false;
  og.drawImage(c, 0, 0, W * 2, H * 2);
  const url = out.toDataURL();
  swatches.set(id, url);
  return url;
}
