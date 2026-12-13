/**
 * Custom sprites: turn any picture of a character (a PNG with or without a background) into a
 * full sprite sheet in the game's layout (6 poses × 4 facings of 40×68), plus a portrait. The
 * picture is trimmed, its plain background removed, scaled to the figure's height with hard
 * pixels, and animated by small offsets (walk bob, breath, sitting, lying down).
 */
import { CH, CW, expandLegacy, FOOT_Y, ISO_FACINGS, LEGACY_FRAMES, POSE } from '../iso/isoCharacters';

export interface CustomSprite {
  sheet: string;
  portrait: string;
  /** The single front frame, for previews. */
  frame: string;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('That file could not be read as an image.'));
    img.src = src;
  });
}

export function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('That file could not be read.'));
    r.readAsDataURL(file);
  });
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.imageSmoothingEnabled = false;
  return [c, x];
}

/**
 * Clear a plain background: find the colour most of the picture's border shares (screenshots
 * often have buttons in the corners), then flood it away from every border pixel of that colour.
 */
function removeBackground(img: ImageData): void {
  const { width: w, height: h, data: d } = img;
  const border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, 0, x, h - 1);
  for (let y = 0; y < h; y++) border.push(0, y, w - 1, y);
  const counts = new Map<number, number>();
  let opaque = 0;
  for (let i = 0; i < border.length; i += 2) {
    const k = (border[i + 1] * w + border[i]) * 4;
    if (d[k + 3] < 200) continue;
    opaque++;
    const q = ((d[k] >> 4) << 8) | ((d[k + 1] >> 4) << 4) | (d[k + 2] >> 4);
    counts.set(q, (counts.get(q) ?? 0) + 1);
  }
  if (opaque < border.length / 4) return; // mostly transparent already
  // Screenshots often have a bar or a frame round the picture as well as the background: clear
  // every colour that takes up a good share of the border, one after the other.
  const plains = [...counts.entries()].filter(([, n]) => n >= opaque * 0.1).sort((a, b) => b[1] - a[1]).slice(0, 4);
  if (!plains.length) return;
  for (const [q] of plains) {
    const r0 = ((q >> 8) & 15) * 16 + 8;
    const g0 = ((q >> 4) & 15) * 16 + 8;
    const b0 = (q & 15) * 16 + 8;
    const near = (k: number, tol: number) => Math.abs(d[k] - r0) + Math.abs(d[k + 1] - g0) + Math.abs(d[k + 2] - b0) < tol;
    const seen = new Uint8Array(w * h);
    const stack: number[] = [];
    for (let i = 0; i < border.length; i += 2) {
      const k = (border[i + 1] * w + border[i]) * 4;
      if (d[k + 3] === 0 || near(k, 70)) stack.push(border[i], border[i + 1]);
    }
    while (stack.length) {
      const y = stack.pop()!;
      const x = stack.pop()!;
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const p = y * w + x;
      if (seen[p]) continue;
      seen[p] = 1;
      const k = p * 4;
      // Spread through what is already clear, and through this background colour.
      if (d[k + 3] > 0 && !near(k, 80)) continue;
      d[k + 3] = 0;
      stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
    }
  }
}

/** Keep only the biggest connected shape (the character), dropping stray buttons and specks. */
function keepLargest(img: ImageData): void {
  const { width: w, height: h, data: d } = img;
  const label = new Int32Array(w * h).fill(-1);
  const sizes: number[] = [];
  const stack: number[] = [];
  for (let start = 0; start < w * h; start++) {
    if (label[start] >= 0 || d[start * 4 + 3] <= 24) continue;
    const id = sizes.length;
    let n = 0;
    stack.push(start);
    label[start] = id;
    while (stack.length) {
      const p = stack.pop()!;
      n++;
      const x = p % w;
      const y = (p - x) / w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
        if (q < 0 || label[q] >= 0 || d[q * 4 + 3] <= 24) continue;
        label[q] = id;
        stack.push(q);
      }
    }
    sizes.push(n);
  }
  if (sizes.length < 2) return;
  const keep = sizes.indexOf(Math.max(...sizes));
  for (let p = 0; p < w * h; p++) if (label[p] !== keep) d[p * 4 + 3] = 0;
}

function bbox(img: ImageData): { x: number; y: number; w: number; h: number } | null {
  const { width: w, height: h, data: d } = img;
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3] > 24) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Process an uploaded picture into a sprite sheet and portrait. */
export async function makeCustomSprite(src: string, opts: { removeBg: boolean }): Promise<CustomSprite> {
  const img = await loadImage(src);
  const scaleIn = Math.min(1, 600 / Math.max(img.width, img.height));
  const [wc, wx] = canvas(Math.max(1, Math.round(img.width * scaleIn)), Math.max(1, Math.round(img.height * scaleIn)));
  wx.imageSmoothingEnabled = true;
  wx.drawImage(img, 0, 0, wc.width, wc.height);
  const data = wx.getImageData(0, 0, wc.width, wc.height);
  if (opts.removeBg) {
    removeBackground(data);
    keepLargest(data);
  }
  wx.putImageData(data, 0, 0);
  const box = bbox(data);
  if (!box) throw new Error('The picture is empty after removing its background.');

  // Fit the figure: two tiles tall at most (64 px), 38 wide, feet on the floor line.
  const k = Math.min(64 / box.h, (CW - 2) / box.w);
  const fw = Math.max(1, Math.round(box.w * k));
  const fh = Math.max(1, Math.round(box.h * k));
  const [fc, fx] = canvas(fw, fh);
  fx.imageSmoothingEnabled = true;
  fx.imageSmoothingQuality = 'high';
  fx.drawImage(wc, box.x, box.y, box.w, box.h, 0, 0, fw, fh);
  // Hard edges: every pixel is either there or not.
  const fd = fx.getImageData(0, 0, fw, fh);
  for (let i = 3; i < fd.data.length; i += 4) fd.data[i] = fd.data[i] >= 110 ? 255 : 0;
  fx.putImageData(fd, 0, 0);

  const [base, bx] = canvas(CW, CH);
  bx.drawImage(fc, Math.round((CW - fw) / 2), FOOT_Y + 1 - fh);

  const [six, sx] = canvas(CW * LEGACY_FRAMES, CH * ISO_FACINGS.length);
  const drawPose = (pose: number, col: number, row: number, mirror: boolean, dark: boolean) => {
    const ox = col * CW;
    const oy = row * CH;
    sx.save();
    sx.beginPath();
    sx.rect(ox, oy, CW, CH);
    sx.clip();
    if (mirror) {
      sx.translate(ox * 2 + CW, 0);
      sx.scale(-1, 1);
    }
    if (dark) sx.filter = 'brightness(0.82)';
    if (pose === POSE.stepA) sx.drawImage(base, ox, oy - 1);
    else if (pose === POSE.breathe) {
      sx.drawImage(base, 0, Math.round(CH * 0.55), CW, CH, ox, oy + Math.round(CH * 0.55), CW, CH);
      sx.drawImage(base, 0, 0, CW, Math.round(CH * 0.55), ox, oy + 1, CW, Math.round(CH * 0.55));
    } else if (pose === POSE.sit) {
      const h = Math.round(CH * 0.84);
      sx.drawImage(base, ox, oy + (CH - h), CW, h);
    } else if (pose === POSE.lie) {
      sx.translate(ox + CW / 2, oy + FOOT_Y - 8);
      sx.rotate(-Math.PI / 2);
      sx.drawImage(base, -CH * 0.31, -CW * 0.31, CH * 0.62, CW * 0.62);
    } else sx.drawImage(base, ox, oy);
    sx.restore();
  };
  ISO_FACINGS.forEach((f, row) => {
    for (let p = 0; p < LEGACY_FRAMES; p++) drawPose(p, p, row, f === 'right' || f === 'left', f === 'up' || f === 'left');
  });

  const sheet = expandLegacy(six, six.width, six.height);

  // Portrait: the top of the picture, framed and scaled up with hard pixels.
  const [pc, px] = canvas(80, 80);
  px.fillStyle = '#1d1f1a';
  px.fillRect(0, 0, 80, 80);
  px.fillStyle = '#262a22';
  px.fillRect(12, 4, 56, 70);
  const top = Math.max(1, Math.round(box.h * 0.42));
  const pk = Math.min(76 / box.w, 74 / top);
  px.imageSmoothingEnabled = true;
  px.drawImage(wc, box.x, box.y, box.w, top, (80 - box.w * pk) / 2, 80 - top * pk, box.w * pk, top * pk);
  px.fillStyle = '#7a2e24';
  px.fillRect(0, 77, 80, 3);

  return { sheet: sheet.toDataURL('image/png'), portrait: pc.toDataURL('image/png'), frame: base.toDataURL('image/png') };
}
