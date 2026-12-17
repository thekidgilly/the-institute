/**
 * The computer lab (Digital Operations Hall) in the speech hall's stone, so the two read as rooms
 * of one building. Applied to the installed pack's pictures as they are drawn (nothing new to
 * import): the lab's warm gold-veined marble takes the hall's obsidian colour at the same
 * brightness (violet-black in shadow, cool violet-grey in the light), and its gold trim, lamps, red
 * banners and cyan screens are kept. The black round the walls stays black: the lab stands straight
 * on the map's black background.
 */

/** The lab's wall pieces, banners and door. */
export const isOperationsWallArt = (name: string) =>
  /^ak_(flat_)?ops2_(north|south|wall|banner)/.test(name) || name === 'ops_entry_leaf';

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

/** Restyle a lab picture's pixels (RGBA) in place; false if it is not one the restyle touches. */
export function restyleOperationsPixels(name: string, d: Uint8ClampedArray): boolean {
  if (!isOperationsWallArt(name)) return false;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) restylePixel(d, i);
  return true;
}

/** Restyle a lab picture in place (a wall piece or the door). */
export function restyleOperationsArt(name: string, canvas: HTMLCanvasElement): void {
  if (!isOperationsWallArt(name)) return;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  const img = g.getImageData(0, 0, canvas.width, canvas.height);
  // Only remove exterior black connected to the frame. Keep enclosed dark stone details.
  if (/^ak_(flat_)?ops2_(north|south|wall)/.test(name)) {
    const { width, height, data } = img;
    const seen = new Uint8Array(width * height);
    const queue: number[] = [];
    const visit = (n: number) => {
      if (seen[n]) return;
      seen[n] = 1;
      const i = n * 4;
      if (data[i + 3] && Math.max(data[i], data[i + 1], data[i + 2]) > 8) return;
      data[i + 3] = 0;
      queue.push(n);
    };
    for (let x = 0; x < width; x++) { visit(x); visit((height - 1) * width + x); }
    for (let y = 0; y < height; y++) { visit(y * width); visit(y * width + width - 1); }
    for (let j = 0; j < queue.length; j++) {
      const n = queue[j];
      if (n % width) visit(n - 1);
      if (n % width < width - 1) visit(n + 1);
      if (n >= width) visit(n - width);
      if (n + width < seen.length) visit(n + width);
    }
  }
  restyleOperationsPixels(name, img.data);
  g.putImageData(img, 0, 0);
}
