/**
 * Special effects (PVFX Foundry, CC0): animated flames, mists, portals, sparks and alerts. The
 * frames live in one atlas (public/fx, built by scripts/fx/build_fx.py); each effect is a clip of
 * trimmed frames with their own durations, drawn round the effect's pivot.
 */
export interface FxFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Offset of the trimmed frame inside the effect's canvas. */
  ox: number;
  oy: number;
  ms: number;
}

export interface FxEffect {
  name: string;
  group: string;
  loop: boolean;
  size: [number, number];
  pivot: [number, number];
  frames: FxFrame[];
}

let img: HTMLImageElement | null = null;
let effects: Record<string, FxEffect> = {};
const stills = new Map<string, HTMLCanvasElement>();

export async function loadFx(base = import.meta.env.BASE_URL ?? '/'): Promise<boolean> {
  if (img) return true;
  try {
    const res = await fetch(`${base}fx/fx.json`);
    if (!res.ok) return false;
    const json = (await res.json()) as { effects: Record<string, FxEffect> };
    const im = new Image();
    im.src = `${base}fx/fx.png`;
    await im.decode();
    effects = json.effects;
    img = im;
    // The Library lists the effects: tell it they are here.
    window.dispatchEvent(new Event('facility-art-ready'));
    return true;
  } catch {
    return false;
  }
}

export const fxImage = () => img;
export const fxEffects = () => effects;
export const fxEffect = (id: string): FxEffect | undefined => effects[id];

/** Additive glow for light, fire, magic and energy; mists and smoke are drawn normally. */
export function fxGlows(e: FxEffect): boolean {
  return !['Smoke & steam', 'Atmosphere', 'Shadow', 'Ice & water'].includes(e.group);
}

/** The effect at its busiest frame, on its full canvas (for the Library and picking). */
export function fxStill(id: string): HTMLCanvasElement | null {
  const e = effects[id];
  if (!e || !img) return null;
  const hit = stills.get(id);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = e.size[0];
  c.height = e.size[1];
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  // The frame with the most painted pixels reads best as a still (a big frame can be sparse:
  // a burst's last sparks).
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  let f = e.frames[0];
  let most = -1;
  for (const fr of e.frames) {
    let n = fr.w * fr.h;
    if (probe) {
      probe.canvas.width = fr.w;
      probe.canvas.height = fr.h;
      probe.drawImage(img, fr.x, fr.y, fr.w, fr.h, 0, 0, fr.w, fr.h);
      const d = probe.getImageData(0, 0, fr.w, fr.h).data;
      n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
    }
    if (n > most) {
      most = n;
      f = fr;
    }
  }
  g.drawImage(img, f.x, f.y, f.w, f.h, f.ox, f.oy, f.w, f.h);
  stills.set(id, c);
  return c;
}

/** Footprint of an effect on the map, in tiles. */
export function fxFootprint(e: FxEffect): { w: number; h: number } {
  return { w: Math.max(1, Math.round(e.size[0] / 16)), h: Math.max(1, Math.round(e.size[1] / 24)) };
}
