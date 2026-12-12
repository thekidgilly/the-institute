/**
 * Open-ground grass at 32 px per tile (the art packs' own density): a seamless 4x4-tile patch of
 * lawn with blades, clover and the odd flower, and a faint seam on every tile so a new map reads
 * as one even 32x32 grid. Repeated across the whole map as a tiling sprite (shown at half size).
 */
import { h2 } from './paint';

const BASE = ['#6fae49', '#73b24c', '#77b650', '#6bab46'];
const DARK = '#5a9a3c';
const DARKER = '#4e8a34';
const LIGHT = '#8cc65e';
const LIGHTER = '#a2d472';

let cached: HTMLCanvasElement | null = null;

export function grassTile32(): HTMLCanvasElement {
  if (cached) return cached;
  const S = 128; // 4 tiles of 32 px
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d')!;
  const px = (x: number, y: number, col: string) => {
    g.fillStyle = col;
    g.fillRect(((x % S) + S) % S, ((y % S) + S) % S, 1, 1);
  };
  // Soft patches of slightly different greens, one per tile quarter.
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const patch = Math.floor(h2((x >> 4) & 7, (y >> 4) & 7, 5) * BASE.length);
      px(x, y, BASE[patch]);
    }
  // Grass blades: short upright strokes, lit at the tip, wrapping across the edges.
  for (let i = 0; i < 900; i++) {
    const x = Math.floor(h2(i, 1, 11) * S);
    const y = Math.floor(h2(i, 2, 12) * S);
    const len = 2 + Math.floor(h2(i, 3, 13) * 3);
    const dark = h2(i, 4, 14) < 0.55;
    for (let k = 0; k < len; k++) px(x, y - k, k === len - 1 ? (dark ? DARK : LIGHTER) : dark ? DARKER : LIGHT);
  }
  // Clover and tiny flowers.
  for (let i = 0; i < 18; i++) {
    const x = Math.floor(h2(i, 7, 21) * S);
    const y = Math.floor(h2(i, 8, 22) * S);
    if (h2(i, 9, 23) < 0.6) {
      for (const [dx, dy] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [-1, 0],
      ])
        px(x + dx, y + dy, DARK);
    } else {
      const col = h2(i, 10, 24) < 0.5 ? '#f4f0d8' : '#f2d65a';
      px(x, y, col);
      px(x + 1, y + 1, col);
      px(x, y + 1, '#c9a23a');
    }
  }
  // The 32x32 grid: a whisper of a seam along each tile's top and left edge.
  g.fillStyle = 'rgba(30, 70, 20, 0.16)';
  for (let k = 0; k < S; k += 32) {
    g.fillRect(k, 0, 1, S);
    g.fillRect(0, k, S, 1);
  }
  cached = c;
  return c;
}
