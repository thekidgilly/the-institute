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
  return !['Smoke & steam', 'Atmosphere', 'Shadow'].includes(e.group);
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
  // The frame with the most pixels reads best as a still.
  const f = e.frames.reduce((a, b) => (b.w * b.h > a.w * a.h ? b : a), e.frames[0]);
  g.drawImage(img, f.x, f.y, f.w, f.h, f.ox, f.oy, f.w, f.h);
  stills.set(id, c);
  return c;
}

/** Footprint of an effect on the map, in tiles. */
export function fxFootprint(e: FxEffect): { w: number; h: number } {
  return { w: Math.max(1, Math.round(e.size[0] / 16)), h: Math.max(1, Math.round(e.size[1] / 24)) };
}
