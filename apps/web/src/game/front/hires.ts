/**
 * Our painted pieces are drawn at 16 px per tile; art-pack pieces and characters are 32 px per
 * tile. To make them one set, a painted piece is brought up to 32 px per tile with Scale2x (EPX):
 * each pixel becomes four, and where two neighbouring edges agree the corner takes their colour,
 * so diagonals and rounded ends stay smooth instead of turning into 2x2 staircases. The outline is
 * then drawn one pixel wide at the new size (painters skip theirs while this runs), so painted
 * pieces carry the same thin #11111a outline as everything else.
 */
import type { ObjectArt } from './furniture';
import { OUT, Spr } from './paint';

function scale2x(src: HTMLCanvasElement): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const s = src.getContext('2d')!.getImageData(0, 0, w, h).data;
  const out = document.createElement('canvas');
  out.width = w * 2;
  out.height = h * 2;
  const octx = out.getContext('2d')!;
  const img = octx.createImageData(w * 2, h * 2);
  const d = img.data;
  const px = (x: number, y: number) => {
    x = x < 0 ? 0 : x >= w ? w - 1 : x;
    y = y < 0 ? 0 : y >= h ? h - 1 : y;
    return (y * w + x) * 4;
  };
  const eq = (a: number, b: number) => s[a] === s[b] && s[a + 1] === s[b + 1] && s[a + 2] === s[b + 2] && s[a + 3] === s[b + 3];
  const put = (x: number, y: number, from: number) => {
    const o = (y * w * 2 + x) * 4;
    d[o] = s[from];
    d[o + 1] = s[from + 1];
    d[o + 2] = s[from + 2];
    d[o + 3] = s[from + 3];
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const P = px(x, y);
      const A = px(x, y - 1);
      const B = px(x + 1, y);
      const C = px(x - 1, y);
      const D = px(x, y + 1);
      put(2 * x, 2 * y, eq(C, A) && !eq(C, D) && !eq(A, B) ? A : P);
      put(2 * x + 1, 2 * y, eq(A, B) && !eq(A, C) && !eq(B, D) ? B : P);
      put(2 * x, 2 * y + 1, eq(D, C) && !eq(D, B) && !eq(C, A) ? C : P);
      put(2 * x + 1, 2 * y + 1, eq(B, D) && !eq(B, A) && !eq(D, C) ? D : P);
    }
  octx.putImageData(img, 0, 0);
  return out;
}

function nearest2x(src: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = src.width * 2;
  out.height = src.height * 2;
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0, out.width, out.height);
  return out;
}

/** Run a painter with its own outline held back (it is added at 32 px afterwards). */
export function withoutOutline<T>(fn: () => T): T {
  Spr.deferOutline = true;
  try {
    return fn();
  } finally {
    Spr.deferOutline = false;
  }
}

/** A painted piece at 32 px per tile, shown at half size. */
export function hires(art: ObjectArt): ObjectArt {
  if ((art.scale ?? 1) !== 1) return art;
  const big = scale2x(art.base);
  const s = new Spr(big.width, big.height);
  s.g.drawImage(big, 0, 0);
  s.outline(1, OUT);
  return { base: s.c, emissive: art.emissive ? nearest2x(art.emissive) : null, ox: art.ox * 2, oy: art.oy * 2, scale: 0.5 };
}
