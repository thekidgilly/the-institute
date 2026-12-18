/**
 * Windows: the Library's 25 window styles (WINDOW_STYLES).
 *
 * Each is painted once square-on, as it sits in a back wall (len tiles wide, the face's full height),
 * transparent round its frame so the wall it is set in shows all round it. The other views come from
 * that picture the way the walls are drawn (openings.ts): foreshortened in a front wall, turned in a
 * side wall, and on the wall top between the faces the pane seen from above, a fine line of glass.
 * Painted at 32 px per tile and shown at half size, like the doors and furniture.
 */
import { WINDOW_STYLES, type WindowKind } from '@institute/shared';
import { T } from './front';
import { canvas, dk, h2, lt, OUT, Spr } from './paint';
import { wallFacePx, wallStripe, type DoorLook } from './building';
import type { ObjectArt } from './furniture';
import { compose, FACE_PX_H, frontBand, K, pxOf, sideBand, toCanvas, type Px } from './openings';

type Painter = (s: Spr, W: number, H: number, len: number) => void;
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

// ---------------------------------------------------------------- glass and frames

const SKY = ['#b6e4f4', '#8ccbe6', '#6aaed3', '#5596bd'];
const GLINT = '#eaf8fe';

/** Clear glass: the sky reflected (light at the top, deeper below), two diagonal glints. */
function glass(s: Spr, b: Box, tones: string[] = SKY, glints = true): void {
  for (let j = 0; j < b.h; j++) s.hl(b.x, b.x + b.w - 1, b.y + j, tones[Math.min(tones.length - 1, Math.floor((j / Math.max(1, b.h)) * tones.length))]);
  if (glints) {
    // Two streaks from the lower left to the upper right, the second fainter.
    for (const [off, col] of [
      [0.2, GLINT],
      [0.2 + 5 / Math.max(8, b.w), lt(tones[1], 0.25)],
    ] as const)
      for (let j = 0; j < b.h; j++) {
        const x0 = Math.round(b.x + off * b.w + (b.h - 1 - j) * 0.6);
        for (let k = 0; k < 2; k++) if (x0 + k >= b.x && x0 + k < b.x + b.w) s.p(x0 + k, b.y + j, col);
      }
  }
  // The frame's shadow along the top of the pane.
  s.hl(b.x, b.x + b.w - 1, b.y, dk(tones[tones.length - 1], 0.25));
}

/**
 * A frame round an opening, t thick: lit along the top and left, shaded along the bottom and right,
 * outlined. Returns the opening inside it.
 */
function frame(s: Spr, b: Box, t: number, col: string): Box {
  s.r(b.x, b.y, b.w, b.h, col);
  s.hl(b.x, b.x + b.w - 1, b.y, lt(col, 0.28)).vl(b.x, b.y, b.y + b.h - 1, lt(col, 0.18));
  s.hl(b.x, b.x + b.w - 1, b.y + b.h - 1, dk(col, 0.28)).vl(b.x + b.w - 1, b.y, b.y + b.h - 1, dk(col, 0.2));
  outline(s, b);
  const o = { x: b.x + t, y: b.y + t, w: b.w - 2 * t, h: b.h - 2 * t };
  s.r(o.x - 1, o.y - 1, o.w + 2, 1, dk(col, 0.45));
  s.r(o.x - 1, o.y - 1, 1, o.h + 1, dk(col, 0.35));
  return o;
}

function outline(s: Spr, b: Box): void {
  s.hl(b.x - 1, b.x + b.w, b.y - 1, OUT).hl(b.x - 1, b.x + b.w, b.y + b.h, OUT);
  s.vl(b.x - 1, b.y, b.y + b.h - 1, OUT).vl(b.x + b.w, b.y, b.y + b.h - 1, OUT);
}

/** A sill under the window, standing a little proud of the wall. */
function sill(s: Spr, x: number, y: number, w: number, col: string): void {
  s.r(x - 2, y, w + 4, 3, col);
  s.hl(x - 2, x + w + 1, y, lt(col, 0.3));
  s.hl(x - 2, x + w + 1, y + 2, dk(col, 0.3));
  s.hl(x - 3, x + w + 2, y + 3, OUT).hl(x - 3, x + w + 2, y - 1, OUT);
  s.vl(x - 3, y, y + 2, OUT).vl(x + w + 2, y, y + 2, OUT);
}

function vbar(s: Spr, x: number, y0: number, y1: number, col: string, w = 2): void {
  s.r(x, y0, w, y1 - y0 + 1, col);
  s.vl(x, y0, y1, lt(col, 0.2));
  if (w > 1) s.vl(x + w - 1, y0, y1, dk(col, 0.25));
}

function hbar(s: Spr, x0: number, x1: number, y: number, col: string, h = 2): void {
  s.r(x0, y, x1 - x0 + 1, h, col);
  s.hl(x0, x1, y, lt(col, 0.2));
  if (h > 1) s.hl(x0, x1, y + h - 1, dk(col, 0.25));
}

function rivet(s: Spr, x: number, y: number, col: string): void {
  s.p(x, y, lt(col, 0.35)).p(x + 1, y + 1, dk(col, 0.4));
}

/** The usual window opening on a face W wide: a margin of wall each side, a lintel above, a sill below. */
function std(W: number, top = 6, bottom = 27, side = 4): Box {
  return { x: side, y: top, w: W - side * 2, h: bottom - top };
}

/** Panes split by mullions (n across) and transoms (m down). */
function panes(s: Spr, o: Box, n: number, m: number, col: string, bar = 2, tones?: string[]): void {
  glass(s, o, tones);
  for (let i = 1; i < n; i++) vbar(s, Math.round(o.x + (i * o.w) / n - bar / 2), o.y, o.y + o.h - 1, col, bar);
  for (let j = 1; j < m; j++) hbar(s, o.x, o.x + o.w - 1, Math.round(o.y + (j * o.h) / m - bar / 2), col, bar);
}

// ---------------------------------------------------------------- the 25 windows

const STEEL = '#9aa3ad';
const DARK_STEEL = '#5d646b';
const WALNUT = '#6e4a31';
const OAK = '#8a5a36';
const STONE = '#8f8a82';
const GOLD = '#c9a24a';

const PAINT: Record<WindowKind, Painter> = {
  // Facility.
  'lab-window': (s, W) => {
    const o = frame(s, std(W), 3, STEEL);
    glass(s, o);
    sill(s, 4, 27, W - 8, '#c3cad2');
  },
  observation: (s, W, H, len) => {
    // One-way glass, darkened, in a heavy steel surround; slim posts where the tiles meet.
    const o = frame(s, std(W, 5, 28, 3), 3, DARK_STEEL);
    glass(s, o, ['#3a5268', '#2c4256', '#22364a', '#1b2d3e']);
    for (let i = 1; i < len; i++) vbar(s, Math.round(o.x + (i * o.w) / len - 1), o.y, o.y + o.h - 1, DARK_STEEL, 2);
    s.hl(o.x, o.x + o.w - 1, o.y + o.h - 3, '#4f6d86');
    s.glow(W - 7, 7, 2, 2, '#ff4a3a');
    sill(s, 3, 28, W - 6, '#7d858f');
  },
  porthole: (s, W) => {
    const cx = W / 2;
    const cy = 16;
    s.ell(cx, cy, 11.5, 11.5, OUT);
    s.ell(cx, cy, 10.5, 10.5, '#8a929c');
    s.ell(cx, cy, 9.5, 9.5, '#b4bcc4');
    s.ell(cx, cy, 7.6, 7.6, OUT);
    s.ell(cx, cy, 7, 7, '#6aaed3');
    s.ell(cx - 1, cy - 1, 5, 5, '#8ccbe6');
    s.ell(cx - 3, cy - 3, 1.8, 1.8, GLINT);
    for (let a = 0; a < 8; a++) {
      const t = (a / 8) * Math.PI * 2;
      rivet(s, Math.round(cx + Math.cos(t) * 9), Math.round(cy + Math.sin(t) * 9), '#8a929c');
    }
  },
  'blast-window': (s, W) => {
    const o = frame(s, std(W, 7, 26, 3), 5, '#6c7480');
    glass(s, o, ['#9cc3cf', '#7aa8b8', '#5f8ea0']);
    for (let x = o.x + 2; x < o.x + o.w; x += 4) for (let y = o.y + 2; y < o.y + o.h; y += 4) s.p(x, y, '#4d6f7d');
    for (const [x, y] of [
      [5, 9],
      [W - 7, 9],
      [5, 23],
      [W - 7, 23],
    ])
      rivet(s, x, y, '#6c7480');
    sill(s, 3, 26, W - 6, '#8a929c');
  },
  control: (s, W, H, len) => {
    // Wide panes with slim posts, a console glow along the bottom.
    const o = frame(s, std(W, 6, 25, 3), 2, '#7d8692');
    panes(s, o, len * 2, 1, '#7d8692', 1);
    s.glow(o.x, o.y + o.h - 2, o.w, 1, '#5fd6ff');
    sill(s, 3, 25, W - 6, '#aab3bd');
  },

  // Wood.
  sash: (s, W) => {
    const o = frame(s, std(W, 5, 27), 3, '#e9e4d8');
    glass(s, o);
    hbar(s, o.x - 1, o.x + o.w, o.y + Math.floor(o.h / 2) - 1, '#e9e4d8', 3);
    vbar(s, o.x + Math.floor(o.w / 2) - 1, o.y, o.y + o.h - 1, '#e9e4d8', 2);
    s.r(o.x + Math.floor(o.w / 2) - 2, o.y + Math.floor(o.h / 2) + 2, 4, 1, '#b8933c');
    sill(s, 4, 27, W - 8, '#d8d2c4');
  },
  casement: (s, W) => {
    const o = frame(s, std(W, 6, 27), 3, OAK);
    panes(s, o, 2, 2, OAK, 2);
    s.p(o.x + Math.floor(o.w / 2) + 2, o.y + Math.floor(o.h / 2) + 3, '#d8b45a');
    sill(s, 4, 27, W - 8, dk(OAK, 0.1));
  },
  leaded: (s, W) => {
    // Diamond leading in an oak frame with a round-headed top light.
    const o = frame(s, std(W, 4, 28), 3, WALNUT);
    glass(s, o, ['#d6e8dc', '#b9d6c8', '#9fc3b3'], false);
    for (let j = 0; j < o.h; j++)
      for (let i = 0; i < o.w; i++) {
        const a = (i + j) % 6;
        const b = (((i - j) % 6) + 6) % 6;
        if (a === 0 || b === 0) s.p(o.x + i, o.y + j, '#3f3b38');
      }
    hbar(s, o.x, o.x + o.w - 1, o.y + 7, WALNUT, 2);
    s.p(o.x + 3, o.y + 3, '#c43f3f').p(o.x + o.w - 4, o.y + 3, '#3f6fc4');
    sill(s, 4, 28, W - 8, dk(WALNUT, 0.1));
  },
  'arched-window': (s, W) => {
    // A round-headed window in a stone surround.
    const b = std(W, 3, 28, 4);
    const r = b.w / 2;
    const cx = b.x + r;
    const cy = b.y + r;
    for (let y = b.y - 1; y <= b.y + b.h; y++)
      for (let x = b.x - 1; x <= b.x + b.w; x++) {
        const inArch = y >= cy || (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r;
        const inArchOut = y >= cy || (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= (r + 1) ** 2;
        if (inArch && x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) s.p(x, y, STONE);
        else if (inArchOut) s.p(x, y, OUT);
      }
    const ir = r - 3;
    for (let y = b.y + 3; y < b.y + b.h - 3; y++)
      for (let x = b.x + 3; x < b.x + b.w - 3; x++) {
        if (y < cy && (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 > ir * ir) continue;
        const k = (y - b.y) / b.h;
        s.p(x, y, k < 0.35 ? SKY[0] : k < 0.7 ? SKY[1] : SKY[2]);
      }
    vbar(s, Math.round(cx) - 1, b.y + 3, b.y + b.h - 4, '#6b625a', 2);
    hbar(s, b.x + 3, b.x + b.w - 4, Math.round(cy) + 2, '#6b625a', 2);
    for (let j = 0; j < 8; j++) s.p(Math.round(cx) - 5 + j, Math.round(cy) + 8 - j, GLINT);
    s.ell(cx, b.y + 1.5, 2, 1.5, lt(STONE, 0.2));
    sill(s, 4, 28, W - 8, lt(STONE, 0.08));
  },
  picture: (s, W, H, len) => {
    const o = frame(s, std(W, 5, 28, 3), 3, WALNUT);
    glass(s, o);
    for (let i = 1; i < len; i++) vbar(s, Math.round(o.x + (i * o.w) / len - 1), o.y, o.y + o.h - 1, WALNUT, 2);
    sill(s, 3, 28, W - 6, dk(WALNUT, 0.05));
  },

  // Industrial.
  factory: (s, W) => {
    const o = frame(s, std(W, 5, 28, 3), 2, '#4c5650');
    panes(s, o, Math.round(o.w / 7), 4, '#4c5650', 1, ['#a9c6c0', '#8fb0aa', '#7a9c96']);
    // A pivot pane, opened a crack.
    const pw = Math.round(o.w / Math.round(o.w / 7));
    s.r(o.x + pw + 1, o.y + Math.round(o.h / 4) + 1, pw - 1, Math.round(o.h / 4) - 1, '#5f7a75');
    sill(s, 3, 28, W - 6, '#6e7a73');
  },
  clerestory: (s, W, H, len) => {
    // A long, low strip high in the wall.
    const o = frame(s, std(W, 4, 14, 3), 2, '#7d8692');
    glass(s, o);
    for (let i = 1; i < len * 2; i++) vbar(s, Math.round(o.x + (i * o.w) / (len * 2)), o.y, o.y + o.h - 1, '#7d8692', 1);
    s.hl(3, W - 4, 14, dk('#7d8692', 0.3));
  },
  barred: (s, W) => {
    const o = frame(s, std(W, 6, 26), 2, '#5a5e63');
    glass(s, o, ['#9fb8c4', '#83a2b0', '#6b8c9b']);
    for (let x = o.x + 2; x < o.x + o.w - 1; x += 4) vbar(s, x, o.y - 1, o.y + o.h, '#3a3d41', 2);
    hbar(s, o.x, o.x + o.w - 1, o.y + Math.floor(o.h / 2), '#3a3d41', 1);
    sill(s, 4, 26, W - 8, '#7d858c');
  },
  'glass-block': (s, W) => {
    const b = std(W, 5, 28, 4);
    outline(s, b);
    for (let y = b.y; y < b.y + b.h; y += 6)
      for (let x = b.x; x < b.x + b.w; x += 6) {
        const w = Math.min(6, b.x + b.w - x);
        const h = Math.min(6, b.y + b.h - y);
        s.r(x, y, w, h, '#c7cfd6');
        s.r(x + 1, y + 1, w - 2, h - 2, h2(x, y, 5) < 0.5 ? '#bfe0ee' : '#a9d3e6');
        s.p(x + 1, y + 1, GLINT).p(x + w - 2, y + h - 2, '#7fb3cc');
      }
    sill(s, 4, 28, W - 8, '#d0d6dc');
  },
  frosted: (s, W) => {
    const o = frame(s, std(W), 3, '#dfe4e8');
    for (let j = 0; j < o.h; j++)
      for (let i = 0; i < o.w; i++) s.p(o.x + i, o.y + j, h2(o.x + i, o.y + j, 9) < 0.18 ? '#e9f0f3' : j < 4 ? '#c9dde6' : '#d7e4ea');
    s.hl(o.x, o.x + o.w - 1, o.y + 4, '#b6ccd6');
    s.hl(o.x, o.x + o.w - 1, o.y, dk('#d7e4ea', 0.2));
    sill(s, 4, 27, W - 8, '#e9edf0');
  },
  viewing: (s, W, H, len) => {
    // Double glazing with rounded corners in a white clean-room frame.
    const b = std(W, 6, 27, 3);
    const o = frame(s, b, 3, '#e6edef');
    glass(s, o, ['#cdeaf2', '#a9d8e8', '#8cc6dc']);
    s.r(o.x + 2, o.y + 2, o.w - 4, o.h - 4, '#9ed2e6');
    glass(s, { x: o.x + 3, y: o.y + 3, w: o.w - 6, h: o.h - 6 }, ['#bfe5f2', '#9dd2e6', '#7fbfd8']);
    for (const [x, y] of [
      [o.x, o.y],
      [o.x + o.w - 1, o.y],
      [o.x, o.y + o.h - 1],
      [o.x + o.w - 1, o.y + o.h - 1],
    ])
      s.p(x, y, '#e6edef');
    if (len > 1) for (let i = 1; i < len; i++) vbar(s, Math.round(o.x + (i * o.w) / len - 1), o.y, o.y + o.h - 1, '#e6edef', 2);
    s.glow(W - 6, 7, 1, 1, '#7dffb0');
  },
  blinds: (s, W) => {
    const o = frame(s, std(W), 3, '#dfe4e8');
    glass(s, o);
    // Slats down to two thirds, the cord at the side.
    const down = o.y + Math.round(o.h * 0.66);
    for (let y = o.y; y < down; y += 2) s.hl(o.x, o.x + o.w - 1, y, y % 4 === o.y % 4 ? '#eef1f4' : '#c9d0d6');
    s.hl(o.x, o.x + o.w - 1, down, '#9aa3ad');
    s.vl(o.x + o.w - 3, o.y, down + 3, '#7d8692');
    sill(s, 4, 27, W - 8, '#e9edf0');
  },

  // Holding.
  'cell-slot': (s, W) => {
    const b = { x: Math.round(W / 2) - 5, y: 6, w: 10, h: 20 };
    const o = frame(s, b, 2, '#7d858c');
    glass(s, o, ['#8fa9b6', '#748f9d', '#5f7a88'], false);
    for (let x = o.x + 1; x < o.x + o.w - 1; x += 3) vbar(s, x, o.y, o.y + o.h - 1, '#3a3f44', 1);
    s.hl(b.x - 1, b.x + b.w, b.y + b.h + 1, dk('#7d858c', 0.3));
  },
  wired: (s, W) => {
    const o = frame(s, std(W), 3, '#8a929a');
    glass(s, o, ['#b5d0c8', '#9cbfb4', '#86ad9f']);
    for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) if ((i % 4 === 0 || j % 4 === 0) && (i + j) % 2 === 0) s.p(o.x + i, o.y + j, '#6f8a80');
    sill(s, 4, 27, W - 8, '#a8b0b6');
  },
  'bunker-slit': (s, W) => {
    // A narrow gun slit in thick concrete: deep reveal, a dark gap with a glint of thick glass.
    const b = std(W, 11, 19, 4);
    s.r(b.x - 2, b.y - 2, b.w + 4, b.h + 4, '#6c6f73');
    s.hl(b.x - 2, b.x + b.w + 1, b.y - 2, lt('#6c6f73', 0.2));
    outline(s, { x: b.x - 2, y: b.y - 2, w: b.w + 4, h: b.h + 4 });
    s.r(b.x, b.y, b.w, b.h, '#2a2e33');
    glass(s, { x: b.x + 1, y: b.y + 2, w: b.w - 2, h: b.h - 3 }, ['#4f6a78', '#3d5664', '#30454f']);
    s.hl(b.x, b.x + b.w - 1, b.y, '#1a1d21').hl(b.x, b.x + b.w - 1, b.y + 1, '#23272c');
  },
  shuttered: (s, W) => {
    const o = frame(s, std(W), 2, '#5d646b');
    glass(s, o);
    // A steel roller shutter, half down.
    const down = o.y + Math.round(o.h * 0.55);
    for (let y = o.y; y < down; y += 3) {
      s.hl(o.x, o.x + o.w - 1, y, '#9aa1a9').hl(o.x, o.x + o.w - 1, y + 1, '#868d95').hl(o.x, o.x + o.w - 1, y + 2, '#6f767e');
    }
    s.hl(o.x, o.x + o.w - 1, down, OUT);
    s.r(o.x - 2, o.y - 3, o.w + 4, 3, '#6c7480');
    s.hl(o.x - 2, o.x + o.w + 1, o.y - 3, lt('#6c7480', 0.2));
    sill(s, 4, 27, W - 8, '#8a929a');
  },
  boarded: (s, W) => {
    const o = frame(s, std(W), 2, '#5e5246');
    s.r(o.x, o.y, o.w, o.h, '#1b1d22');
    for (let x = o.x + 2; x < o.x + o.w - 2; x += 5) s.vl(x, o.y + 2, o.y + o.h - 3, '#2a2f36');
    // Planks nailed across.
    for (const [y, tilt] of [
      [o.y + 2, 1],
      [o.y + 9, -1],
      [o.y + 15, 0],
    ] as const) {
      for (let i = -2; i < o.w + 2; i++) {
        const yy = y + Math.round((tilt * (i - o.w / 2)) / 8);
        s.r(o.x + i, yy, 1, 4, i % 7 === 0 ? '#7a5e40' : '#8b6c4a');
        s.p(o.x + i, yy, '#a5865f').p(o.x + i, yy + 3, '#5e4630');
      }
      s.p(o.x, y + 1, '#2a2a2e').p(o.x + o.w - 1, y + 1, '#2a2a2e');
    }
    sill(s, 4, 27, W - 8, '#6e6052');
  },

  // Ceremony.
  stained: (s, W) => {
    const o = frame(s, std(W, 4, 28), 3, '#3a2f2a');
    const cols = ['#c43f3f', '#3f6fc4', '#d8b45a', '#3f9c6a', '#8a4fc4'];
    for (let j = 0; j < o.h; j++)
      for (let i = 0; i < o.w; i++) {
        const cell = Math.floor(i / 6) + Math.floor(j / 5) * 3;
        const c = cols[(cell * 7 + Math.floor(h2(Math.floor(i / 6), Math.floor(j / 5), 3) * 5)) % cols.length];
        s.p(o.x + i, o.y + j, i % 6 === 0 || j % 5 === 0 ? '#2a2420' : (i + j) % 7 === 0 ? lt(c, 0.25) : c);
      }
    // A gold sun at the centre.
    s.ell(o.x + o.w / 2, o.y + o.h / 2, 3.5, 3.5, '#2a2420');
    s.ell(o.x + o.w / 2, o.y + o.h / 2, 2.6, 2.6, '#f0d47a');
    sill(s, 4, 28, W - 8, '#4a3c34');
  },
  rose: (s, W) => {
    const cx = W / 2;
    const cy = 15;
    s.ell(cx, cy, 12.5, 12.5, OUT);
    s.ell(cx, cy, 11.5, 11.5, STONE);
    s.ell(cx, cy, 9.5, 9.5, OUT);
    const cols = ['#c43f3f', '#3f6fc4', '#d8b45a', '#3f9c6a'];
    for (let y = Math.floor(cy - 9); y <= Math.ceil(cy + 9); y++)
      for (let x = Math.floor(cx - 9); x <= Math.ceil(cx + 9); x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const r = Math.hypot(dx, dy);
        if (r > 8.8) continue;
        const a = Math.atan2(dy, dx);
        const petal = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 8);
        const spoke = Math.abs(Math.sin(a * 4)) < 0.12;
        s.p(x, y, r < 2.4 ? '#f0d47a' : spoke || Math.abs(r - 5.5) < 0.5 ? '#2a2420' : cols[(petal + (r > 5.5 ? 1 : 0)) % cols.length]);
      }
    s.ell(cx, cy, 1, 1, '#2a2420');
  },
  lancet: (s, W) => {
    // A tall pointed arch in a gold frame.
    const x0 = Math.round(W / 2) - 7;
    const w = 14;
    const y0 = 2;
    const y1 = 30;
    // Where the arch springs: low enough that its two arcs meet in a point at the top.
    const spring = y0 + 12;
    const inside = (x: number, y: number, inset: number) => {
      if (x < x0 + inset || x >= x0 + w - inset || y < y0 + inset || y >= y1 - inset) return false;
      if (y >= spring) return true;
      // Two arcs meeting at a point.
      const r = w - inset;
      const ax = x0 + w - 0.5;
      const bx = x0 - 0.5 + 1;
      const yy = y + 0.5 - spring;
      const xx = x + 0.5;
      return (xx - (bx + inset - 1)) ** 2 + yy * yy <= r * r && (xx - (ax - inset + 1)) ** 2 + yy * yy <= r * r;
    };
    for (let y = y0 - 1; y <= y1; y++)
      for (let x = x0 - 1; x <= x0 + w; x++) {
        if (inside(x, y, 3)) {
          const k = (y - y0) / (y1 - y0);
          s.p(x, y, k < 0.3 ? '#c9b6e8' : k < 0.65 ? '#9a86d4' : '#7a68b8');
        } else if (inside(x, y, 0)) s.p(x, y, (x + y) % 5 === 0 ? '#e8c868' : GOLD);
        else if (inside(x, y, -1) || inside(x + 1, y, 0) || inside(x - 1, y, 0) || inside(x, y + 1, 0)) s.p(x, y, OUT);
      }
    vbar(s, Math.round(W / 2) - 1, spring - 2, y1 - 4, '#8a6a2a', 2);
    s.ell(W / 2, spring + 4, 2, 2, '#f0d47a');
    s.hl(x0 - 1, x0 + w, y1, OUT);
  },
};

const styleOf = (kind: string): WindowKind => (kind in PAINT ? (kind as WindowKind) : 'lab-window');

// ---------------------------------------------------------------- the views

const faces = new Map<string, Px>();
/** The window seen square-on, as it sits in a back wall: transparent round its frame. */
function face(id: WindowKind, len: number): Px {
  const key = `${id}:${len}`;
  const hit = faces.get(key);
  if (hit) return hit;
  const W = len * T * K;
  const s = new Spr(W, FACE_PX_H);
  PAINT[id](s, W, FACE_PX_H, len);
  const p = pxOf(s.c);
  faces.set(key, p);
  return p;
}

const bands = new Map<string, Px>();
const band = (key: string, make: () => Px): Px => {
  let p = bands.get(key);
  if (!p) bands.set(key, (p = make()));
  return p;
};

const tops = new Map<string, Px>();
/**
 * The pane seen from above, inside the wall's thickness: a fine line of glass along the middle of
 * the wall top, held at each end by the frame. The wall top itself is the building's.
 */
function topView(len: number, across: number): Px {
  const key = `${len}:${across}`;
  const hit = tops.get(key);
  if (hit) return hit;
  const A = across * K;
  const L = len * T * K;
  const s = new Spr(L, A);
  const y = Math.floor(A / 2) - 1;
  s.hl(5, L - 6, y - 1, '#8a929c').hl(5, L - 6, y, '#bfe6f6').hl(5, L - 6, y + 1, '#7fbcd8').hl(5, L - 6, y + 2, '#6a737e');
  for (const x of [3, L - 5]) s.r(x, y - 1, 2, 4, '#7d8692');
  const p = pxOf(s.c);
  tops.set(key, p);
  return p;
}

const pictures = new Map<string, ObjectArt>();
/** A window's picture on the map: its look (doorLook) filled from its views. Drawn at (look.x, look.y), half size. */
export function paintWindow(kind: string, look: DoorLook): ObjectArt {
  const id = styleOf(kind);
  const key = `${id}:${look.key}`;
  const hit = pictures.get(key);
  if (hit) return hit;
  const len = look.len;
  const c = compose(look, {
    back: look.back ? face(id, len) : null,
    upright: look.elevations?.front.some((f) => f?.upright) ? face(id, len) : undefined,
    front: look.front ? band(`f:${id}:${len}`, () => frontBand(face(id, len), false)) : null,
    left: look.left ? band(`l:${id}:${len}`, () => sideBand(face(id, len), false, false)) : null,
    right: look.right ? band(`r:${id}:${len}`, () => sideBand(face(id, len), true, false)) : null,
    top: topView(len, look.top.b - look.top.a),
  });
  const art: ObjectArt = { base: c, emissive: null, ox: 0, oy: 0, scale: 1 / K };
  pictures.set(key, art);
  return art;
}

/** A window on its own, square-on (as in a back wall), for one carried in hand. Half size. */
export function windowFaceArt(kind: string, len: number): ObjectArt {
  const id = styleOf(kind);
  const key = `face:${id}:${len}`;
  const hit = pictures.get(key);
  if (hit) return hit;
  // Trimmed to the window itself (the face round it is wall, not part of what is carried).
  const p = face(id, len);
  let x0 = p.w;
  let y0 = p.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < p.h; y++)
    for (let x = 0; x < p.w; x++)
      if (p.d[(y * p.w + x) * 4 + 3]) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  const full = toCanvas(p);
  const c = canvas(Math.max(1, x1 - x0 + 1), Math.max(1, y1 - y0 + 1));
  c.getContext('2d')!.drawImage(full, -x0, -y0);
  const art: ObjectArt = { base: c, emissive: null, ox: 0, oy: 0, scale: 1 / K };
  pictures.set(key, art);
  return art;
}

/** A window style's width in tiles where the wall allows it. */
export function windowWidth(kind: string): number {
  return WINDOW_STYLES.find((w) => w.id === kind)?.w ?? 1;
}

const swatches = new Map<string, string>();
/** A window style's picture for the Library: set into a stretch of facility wall, as in a room. */
export function windowSwatch(kind: string): string {
  const id = styleOf(kind);
  const hit = swatches.get(id);
  if (hit) return hit;
  const len = windowWidth(id);
  const tiles = Math.max(3, len + 2);
  const W = tiles * T * K;
  const capH = 5 * K;
  const faceH = 20 * K;
  const floorH = 6 * K;
  const H = capH + faceH + floorH;
  const c = canvas(W, H);
  const g = c.getContext('2d')!;
  const img = g.createImageData(W, H);
  const stripe = wallStripe('panel');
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
      else if (wy < 24) rgb = stripe && wy === 7 ? hex(stripe) : wallFacePx('panel', wx, 24 - wy, 20);
      else rgb = hex(wy < 27 ? '#2a3546' : '#3a4a62');
      put(x, y, rgb);
    }
  const dx = Math.round((W - len * T * K) / 2);
  const top = topView(len, 5);
  const f = face(id, len);
  for (let y = 0; y < capH + faceH; y++)
    for (let x = 0; x < f.w; x++) {
      const src = y < capH ? top : f;
      const sy = y < capH ? y : y - capH;
      const i = (sy * src.w + x) * 4;
      const a = src.d[i + 3] / 255;
      if (!a) continue;
      const o = (y * W + dx + x) * 4;
      img.data[o] = Math.round(img.data[o] * (1 - a) + src.d[i] * a);
      img.data[o + 1] = Math.round(img.data[o + 1] * (1 - a) + src.d[i + 1] * a);
      img.data[o + 2] = Math.round(img.data[o + 2] * (1 - a) + src.d[i + 2] * a);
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
