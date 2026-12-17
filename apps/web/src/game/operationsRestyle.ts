/**
 * The computer lab (Digital Operations Hall) in the speech hall's stone, so the two read as rooms
 * of one building. Applied to the installed pack's pictures as they are drawn (nothing new to
 * import): the lab's warm gold-veined marble takes the hall's obsidian colour at the same
 * brightness (violet-black in shadow, cool violet-grey in the light), its gold trim, lamps, red
 * banners and cyan screens are kept, and the black left round the walls becomes the hall's dark
 * stone ledge. The map side (the hall's walled frame round the lab) is in maps/operationsHall.ts.
 */

/** The lab's wall pieces, its door, and the floor painting (for the ledge round the walls). */
export const isOperationsWallArt = (name: string) =>
  /^ak_(flat_)?ops2_(north|south|wall|banner)/.test(name) || name === 'ops_entry_leaf';

/** The hall's dark stone ledge between its walls and its outer frame. */
const LEDGE: [number, number, number] = [52, 46, 60];

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** One pixel of warm marble in the hall's stone (gold, red and cyan kept). */
function restylePixel(d: Uint8ClampedArray, i: number): void {
  const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn;
  const l = (mx + mn) / 2;
  const s = c === 0 ? 0 : c / (1 - Math.abs(2 * l - 1) + 1e-6);
  let h = 0;
  if (c > 0) h = mx === r ? ((g - b) / c) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4;
  h = ((h * 60) % 360 + 360) % 360;
  // Red banners and cyan screens stay as painted.
  if (((h < 12 || h > 335) && s > 0.5 && l > 0.12) || (h > 160 && h < 230 && s > 0.25)) return;
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const t = Math.min(1, y / 0.4);
  // The hall's stone at this brightness.
  const sr = y * (1.163 * (1 - t) + 1.03 * t), sg = y * (0.912 * (1 - t) + 0.96 * t), sb = y * (1.026 * (1 - t) + 1.07 * t);
  // Bright, rich trim and lamps stay gold, a little quieter (the hall's antique gold); the veins,
  // copper glow and tan stone in between go to the hall's grey.
  const k = smooth(0.38, 0.6, l) * smooth(0.3, 0.55, s);
  const q = (v: number) => v * 0.85 + y * 0.15;
  d[i] = Math.round(Math.min(1, sr * (1 - k) + q(r) * k) * 255);
  d[i + 1] = Math.round(Math.min(1, sg * (1 - k) + q(g) * k) * 255);
  d[i + 2] = Math.round(Math.min(1, sb * (1 - k) + q(b) * k) * 255);
}

/**
 * Black reaching in from the picture's edge (the void the lab was painted on): the hall's ledge,
 * with a faint grain so it reads as stone.
 */
function fillVoid(d: Uint8ClampedArray, w: number, h: number): void {
  const dark = (i: number) => d[i * 4 + 3] > 0 && d[i * 4] < 16 && d[i * 4 + 1] < 16 && d[i * 4 + 2] < 16;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (i: number) => {
    if (!seen[i] && dark(i)) {
      seen[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w, y = (i / w) | 0;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (y > 0) push(i - w);
    if (y < h - 1) push(i + w);
  }
  // A lighter lip where the ledge meets the walls (the hall's stone steps catch the light there).
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && !seen[y * w + x] && d[(y * w + x) * 4 + 3] > 0;
  for (let i = 0; i < w * h; i++) {
    if (!seen[i]) continue;
    const x = i % w, y = (i / w) | 0;
    const grain = (((x * 73856093) ^ (y * 19349663)) >>> 0) % 7 - 3;
    let lip = 0;
    for (let r = 1; r <= 2 && !lip; r++) if (solid(x - r, y) || solid(x + r, y) || solid(x, y - r) || solid(x, y + r)) lip = r === 1 ? 14 : 8;
    d[i * 4] = LEDGE[0] + grain + lip;
    d[i * 4 + 1] = LEDGE[1] + grain + lip;
    d[i * 4 + 2] = LEDGE[2] + grain + lip;
  }
}

/** Restyle a lab picture's pixels (RGBA) in place; false if it is not one the restyle touches. */
export function restyleOperationsPixels(name: string, d: Uint8ClampedArray, w: number, h: number): boolean {
  const wall = isOperationsWallArt(name);
  if (!wall && name !== 'ops_floor_surface') return false;
  if (wall) for (let i = 0; i < d.length; i += 4) if (d[i + 3]) restylePixel(d, i);
  fillVoid(d, w, h);
  return true;
}

/** Restyle a lab picture in place (a wall piece, the door, or the floor painting). */
export function restyleOperationsArt(name: string, canvas: HTMLCanvasElement): void {
  if (!isOperationsWallArt(name) && name !== 'ops_floor_surface') return;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  const img = g.getImageData(0, 0, canvas.width, canvas.height);
  restyleOperationsPixels(name, img.data, canvas.width, canvas.height);
  g.putImageData(img, 0, 0);
}
