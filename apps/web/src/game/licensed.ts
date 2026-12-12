/**
 * Licensed art: craftpix trees, crystals and guild hall furniture, and the Modern Hospital props,
 * packed into one atlas (scripts/licensed/build_atlas.py). The atlas is downloaded at build time
 * and never committed (the licenses forbid sharing the files), so it may be missing: every user of
 * this module falls back to the painted art when sprite() returns null.
 */
interface Atlas {
  img: HTMLImageElement;
  frames: Record<string, [number, number, number, number]>;
  /** Pixels per map tile each frame was drawn at (16 or 32), when the atlas says. */
  density?: Record<string, number>;
}

/** Packs drawn on a 16 px grid (or reduced to it when the atlas was built). Everything else is 32. */
const DENSITY_16 = ['lab_', 'kt_', 'sh_', 'sf_', 'hosp_', 'hazmat_'];

/** Pixels per map tile a frame was drawn at: the atlas's own note, else by pack. */
export function artDensity(name: string): number {
  return atlas?.density?.[name] ?? (DENSITY_16.some((p) => name.startsWith(p)) ? 16 : 32);
}

let atlas: Atlas | null = null;
const cache = new Map<string, HTMLCanvasElement>();

/** Load the atlas if this build has it. Never throws; gives up after a few seconds. */
export async function loadLicensed(base = import.meta.env.BASE_URL ?? '/'): Promise<boolean> {
  if (atlas) return true;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 4000);
    const res = await fetch(`${base}licensed/atlas.json`, { signal: ctl.signal });
    clearTimeout(timer);
    if (!res.ok) return false;
    const json = (await res.json()) as { frames: Atlas['frames']; density?: Atlas['density'] };
    const img = new Image();
    img.src = `${base}licensed/atlas.png`;
    await img.decode();
    atlas = { img, frames: json.frames, density: json.density };
    return true;
  } catch {
    return false;
  }
}

export function hasLicensed(): boolean {
  return !!atlas;
}

/** One sprite as its own canvas (cached), or null when the atlas is not in this build. */
export function sprite(name: string): HTMLCanvasElement | null {
  if (!atlas) return null;
  const hit = cache.get(name);
  if (hit) return hit;
  const f = atlas.frames[name];
  if (!f) return null;
  const c = document.createElement('canvas');
  c.width = f[2];
  c.height = f[3];
  const ctx = c.getContext('2d')!;
  ctx.drawImage(atlas.img, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
  cache.set(name, c);
  return c;
}

/** A sprite recoloured toward a tint (multiply), for darker or cooler variants of the same art. */
export function tinted(name: string, tint: string, amount: number): HTMLCanvasElement | null {
  const key = `${name}|${tint}|${amount}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const s = sprite(name);
  if (!s) return null;
  const c = document.createElement('canvas');
  c.width = s.width;
  c.height = s.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(s, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = amount;
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, c.width, c.height);
  cache.set(key, c);
  return c;
}

/** Test hook: drop the loaded atlas. */
export function resetLicensed(): void {
  atlas = null;
  cache.clear();
}
