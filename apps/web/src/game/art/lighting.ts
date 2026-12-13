/**
 * Lighting for the whole property. Paints a low-resolution coloured lightmap each frame that the
 * renderer multiplies over the world:
 *
 * - outside, the sky: full daylight, warm dawn and dusk, blue moonlight, with cloud shadows
 *   drifting over the grounds by day and searchlights sweeping from the towers by night;
 * - inside the building, its own dim ambient, with every lamp clipped to its room or corridor so
 *   walls stop light; screens, pods and vending machines throw small coloured pools;
 * - on the grounds, road lamps, floodlights, gate beacons and lit windows that come on at dusk.
 *
 * It also reports how bright each light is, so the renderer can draw matching additive halos.
 * Pure canvas code with no renderer dependency: the Phaser scene and the art preview both use it.
 */
import { SITE, siteOf, type Facility, type FacilityFloor, type LightDef, type Rect, type ScenarioEventState, type SitePlan } from '@institute/shared';
import { fixtureLights, objectLights, paintLight, T, wallFixtures } from './facilityArt';
import { hash, numToHex } from './palette';
import { searchlights, siteLights } from './siteArt';

export type LightKind = 'room' | 'hall' | 'object' | 'fixture' | 'emergency' | 'site';

export interface LightSource extends LightDef {
  id: number;
  kind: LightKind;
  areaId: string;
  /** Tile rects the light is confined to (walls stop light). Empty means unclipped. */
  clip: Rect[];
  /** Open-air light: fades out in daylight. */
  outdoor: boolean;
}

export interface LightingInput {
  /** Real milliseconds, for flicker, pulses, clouds and searchlights. */
  time: number;
  simMinutes: number;
  events: ScenarioEventState[];
  doors?: Record<string, number>;
}

export interface LightingMood {
  blackout: boolean;
  flicker: boolean;
  alarm: boolean;
  night: boolean;
  /** 0 at night, 1 at full day. */
  daylight: number;
}

/** Lightmap texels per world pixel: 1/8 (half a tile), smoothed when drawn. */
export const LIGHTMAP_SCALE = 8;

/** The building's own ambient light: bright and even by day (rooms read cleanly), dimmer at night so lamps pool. */
const INTERIOR = { day: [224, 224, 230], night: [104, 108, 140], blackout: [30, 26, 40] } as const;

/** Sky colour through the day: [hour, r, g, b]. */
const SKY: [number, number, number, number][] = [
  [0, 46, 60, 102],
  [4.5, 46, 60, 102],
  [5.6, 96, 84, 110],
  [6.4, 214, 156, 124],
  [7.5, 246, 238, 222],
  [17, 250, 242, 226],
  [18.6, 236, 164, 112],
  [19.6, 118, 86, 110],
  [20.8, 46, 60, 102],
  [24, 46, 60, 102],
];

export function skyAt(hour: number): { rgb: [number, number, number]; daylight: number } {
  let i = 0;
  while (i < SKY.length - 2 && SKY[i + 1][0] <= hour) i++;
  const a = SKY[i];
  const b = SKY[i + 1];
  const t = Math.min(1, Math.max(0, (hour - a[0]) / (b[0] - a[0] || 1)));
  const rgb: [number, number, number] = [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
  const lum = (rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11) / 240;
  return { rgb, daylight: Math.max(0, Math.min(1, (lum - 0.2) / 0.75)) };
}

function expand(r: Rect, west = 1, north = 1, east = 1, south = 0): Rect {
  return { x: r.x - west, y: r.y - north, w: r.w + west + east, h: r.h + north + south };
}

export class FacilityLighting {
  readonly canvas: HTMLCanvasElement;
  readonly sources: LightSource[] = [];
  /** Current brightness factor (0..1+) of each source, by index. */
  readonly level: Float32Array;
  /** Top-left of the lightmap, in tiles. */
  readonly originX: number;
  readonly originY: number;
  mood: LightingMood = { blackout: false, flicker: false, alarm: false, night: false, daylight: 1 };
  private ctx: CanvasRenderingContext2D;
  private brush: HTMLCanvasElement;
  private tinted = new Map<string, HTMLCanvasElement>();
  private roomFill: { clip: Rect; color: number; id: string }[] = [];
  private interior: Rect[] = [];
  private emergency: LightSource[] = [];
  private doorCenters: { id: string; x: number; y: number }[] = [];
  private towers: { x: number; y: number; phase: number; base: number }[];

  constructor(
    readonly facility: Facility,
    readonly floor: FacilityFloor,
    readonly site: SitePlan = siteOf(facility),
  ) {
    this.originX = site.bounds.x;
    this.originY = site.bounds.y;
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.ceil((site.bounds.w * T) / LIGHTMAP_SCALE);
    this.canvas.height = Math.ceil((site.bounds.h * T) / LIGHTMAP_SCALE);
    // CPU-backed: the lightmap is uploaded to the GPU every other frame, so avoid a GPU readback each time.
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true })!;
    this.brush = paintLight(64);

    const outdoorRoom = new Set(facility.rooms.filter((r) => r.outdoor).map((r) => r.id));
    const areaClip = new Map<string, Rect[]>();
    for (const r of facility.rooms) areaClip.set(r.id, [expand(r.bounds)]);
    for (const h of facility.hallways) areaClip.set(h.id, h.rects.map((r) => expand(r)));
    for (const r of facility.rooms) if (!r.outdoor) this.interior.push(expand(r.bounds, 1, 1, 1, 1));
    for (const h of facility.hallways) if (!h.outdoor) for (const r of h.rects) this.interior.push(expand(r, 1, 1, 1, 1));

    let id = 0;
    // The Director's light settings per room: off, brighter or dimmer, another colour.
    const setting = new Map(facility.rooms.filter((r) => r.lighting).map((r) => [r.id, r.lighting!]));
    const push = (l: LightDef, kind: LightKind, areaId: string, outdoor = outdoorRoom.has(areaId)) => {
      const set = setting.get(areaId);
      if (set?.off && kind !== 'site') return;
      const lit = set && kind !== 'site' ? { ...l, intensity: Math.min(1, l.intensity * (set.level ?? 1)), radius: l.radius * Math.sqrt(Math.max(0.4, set.level ?? 1)), color: set.color ?? l.color } : l;
      this.sources.push({ ...lit, id: id++, kind, areaId, clip: outdoor ? [] : areaClip.get(areaId) ?? [], outdoor });
    };
    for (const r of facility.rooms) {
      for (const l of r.lights) push(l, 'room', r.id);
      if (!r.outdoor && !r.lighting?.off) this.roomFill.push({ clip: expand(r.bounds), color: r.lighting?.color ?? r.lights[0]?.color ?? 0xffffff, id: r.id });
    }
    for (const h of facility.hallways) for (const l of h.lights) push(l, 'hall', h.id);
    for (const o of facility.objects) for (const l of objectLights(o)) if (o.roomId === 'grounds') push(l, 'site', '', true);
      else push(l, 'object', o.roomId);
    for (const f of fixtureLights(wallFixtures(facility, floor))) {
      const area = floor.areas[Math.floor(f.y + 0.6) * floor.width + Math.floor(f.x)] ?? '';
      push(f, 'fixture', area);
    }
    if (facility.site !== 'open') for (const l of siteLights(site, !!facility.groundsInit)) push(l, 'site', '', true);
    // Red emergency lamps used during blackouts and alarms: every other corridor lamp.
    for (const h of facility.hallways)
      h.lights.forEach((l, i) => {
        if (i % 2 === 0) this.emergency.push({ ...l, id: -1 - this.emergency.length, kind: 'emergency', areaId: h.id, clip: areaClip.get(h.id) ?? [], color: 0xff3b2f, radius: l.radius * 1.15, outdoor: false });
      });
    for (const d of facility.doors) {
      const xs = d.tiles.map((t) => t.x);
      const ys = d.tiles.map((t) => t.y);
      this.doorCenters.push({ id: d.id, x: (Math.min(...xs) + Math.max(...xs) + 1) / 2, y: (Math.min(...ys) + Math.max(...ys) + 1) / 2 });
    }
    // No guard towers on a map built from scratch.
    this.towers = facility.site === 'open' ? [] : searchlights(site);
    this.level = new Float32Array(this.sources.length);
  }

  private brushFor(color: number | string): HTMLCanvasElement {
    const key = String(color);
    let b = this.tinted.get(key);
    if (!b) {
      b = document.createElement('canvas');
      b.width = this.brush.width;
      b.height = this.brush.height;
      const c = b.getContext('2d')!;
      c.drawImage(this.brush, 0, 0);
      c.globalCompositeOperation = 'source-in';
      c.fillStyle = typeof color === 'number' ? numToHex(color) : color;
      c.fillRect(0, 0, b.width, b.height);
      this.tinted.set(key, b);
    }
    return b;
  }

  /** Deterministic flicker: returns a dimming factor for this light at this moment. */
  private flickerK(l: LightSource, time: number, chancePerSecond: number): number {
    if (chancePerSecond <= 0) return 1;
    const seg = Math.floor(time / 70);
    const r = hash(seg, l.id, 31);
    const burst = hash(Math.floor(time / 900), l.id, 7) < chancePerSecond * 0.9;
    if (!burst) return 1;
    return r < 0.45 ? 0.12 + r * 0.4 : r < 0.6 ? 0.6 : 1;
  }

  /** Tile coordinates to lightmap texels. */
  private lx(x: number) {
    return ((x - this.originX) * T) / LIGHTMAP_SCALE;
  }
  private ly(y: number) {
    return ((y - this.originY) * T) / LIGHTMAP_SCALE;
  }

  /** Repaint the lightmap for this moment. */
  paint(input: LightingInput): void {
    const { time, events } = input;
    const blackout = events.some((e) => e.kind === 'blackout');
    const flicker = events.some((e) => e.kind === 'power-flicker');
    const alarm = events.some((e) => e.kind === 'alarm' || e.kind === 'lockdown');
    // Scenes can keep their own light: always day, dusk or night.
    const amb0 = this.facility.ambient;
    // The light never follows the clock: each map keeps the light it is set to (day unless night).
    const hour = amb0 === 'night' ? 1 : amb0 === 'dusk' ? 19.4 : 13;
    void input.simMinutes;
    const night = hour < 6 || hour >= 22.5;
    const sky = skyAt(hour);
    const daylight = sky.daylight;
    this.mood = { blackout, flicker, alarm, night, daylight };
    const dark = 1 - daylight;

    const ctx = this.ctx;
    const tpx = T / LIGHTMAP_SCALE;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    // An open map has no lamps until you build them: keep a bright moon over it at night.
    const moon = amb0 === 'night' ? [70, 80, 122] : this.facility.site === 'open' ? [118, 128, 158] : [0, 0, 0];
    ctx.fillStyle = `rgb(${Math.max(sky.rgb[0], moon[0]) | 0},${Math.max(sky.rgb[1], moon[1]) | 0},${Math.max(sky.rgb[2], moon[2]) | 0})`;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Cloud shadows drift across the grounds by day.
    if (daylight > 0.05) {
      const b = this.site.bounds;
      for (let i = 0; i < 7; i++) {
        const r = (18 + hash(i, 3) * 22) * tpx;
        const span = b.w + 80;
        const cx = (((hash(i, 1) * span + time * 0.0011 * (0.7 + hash(i, 4) * 0.6)) % span) - 40) * tpx;
        const cy = (hash(i, 2) * b.h) * tpx + Math.sin(time * 0.00007 + i) * 6 * tpx;
        ctx.globalAlpha = 0.34 * daylight;
        ctx.drawImage(this.brushFor('#1a2028'), cx - r * 1.5, cy - r, r * 3, r * 2);
      }
      ctx.globalAlpha = 1;
    }

    // Under the roof: the building's own ambient light.
    const amb = blackout ? INTERIOR.blackout : night ? INTERIOR.night : INTERIOR.day;
    ctx.fillStyle = `rgb(${amb[0]},${amb[1]},${amb[2]})`;
    for (const r of this.interior) ctx.fillRect(this.lx(r.x), this.ly(r.y), r.w * tpx, r.h * tpx);
    ctx.globalCompositeOperation = 'lighter';

    if (!blackout) {
      for (const f of this.roomFill) {
        const residentialNight = night && (f.id === 'res-a' || f.id === 'res-b');
        ctx.globalAlpha = residentialNight ? 0.03 : 0.07;
        ctx.fillStyle = numToHex(f.color);
        ctx.fillRect(this.lx(f.clip.x), this.ly(f.clip.y), f.clip.w * tpx, f.clip.h * tpx);
      }
    }

    const draw = (l: LightSource, k: number) => {
      if (k <= 0.01) return;
      const r = l.radius * tpx * 1.5;
      const b = this.brushFor(l.color);
      const cx = this.lx(l.x);
      const cy = this.ly(l.y);
      ctx.save();
      if (l.clip.length) {
        ctx.beginPath();
        for (const c of l.clip) ctx.rect(this.lx(c.x), this.ly(c.y), c.w * tpx, c.h * tpx);
        ctx.clip();
      }
      const big = l.kind === 'room' || l.kind === 'hall';
      const a = big ? 0.16 + 0.45 * dark : 0.82;
      ctx.globalAlpha = Math.min(1, l.intensity * k * a);
      ctx.drawImage(b, cx - r, cy - r, r * 2, r * 2);
      ctx.globalAlpha = Math.min(1, l.intensity * k * a * 0.5);
      ctx.drawImage(b, cx - r * 0.45, cy - r * 0.45, r * 0.9, r * 0.9);
      ctx.restore();
    };

    // Outdoor lamps switch on as the light goes.
    const lampsOn = Math.max(0, Math.min(1, (dark - 0.25) / 0.45));
    for (let i = 0; i < this.sources.length; i++) {
      const l = this.sources[i];
      let k = 1;
      if (blackout) {
        // Screens run on backup power, dimly; the grounds keep their own generator lighting.
        k = l.kind === 'object' && !l.outdoor ? 0.6 : l.kind === 'site' ? 0.55 * lampsOn : 0;
      } else {
        const chance = (flicker && l.kind !== 'object' && l.kind !== 'site' ? 0.9 : 0) + (l.flicker ?? 0);
        k = this.flickerK(l, time, chance);
        if (night && !l.outdoor) {
          if (l.areaId === 'res-a' || l.areaId === 'res-b') k *= l.kind === 'room' ? 0.16 : 0.5;
          else if (l.kind === 'room') k *= 0.72;
          else if (l.kind === 'hall') k *= 0.62;
        }
        if (alarm && l.kind !== 'object' && !l.outdoor) k *= 0.62;
      }
      if (l.outdoor) k *= lampsOn;
      this.level[i] = k;
      draw(l, k);
    }

    // Searchlights sweep the lawn and the fence line at night (and during alarms).
    const sweep = Math.max(lampsOn, alarm ? 1 : 0);
    if (sweep > 0.02) {
      const beam = this.brushFor(0xf4f6ff);
      for (const t of this.towers) {
        const a = t.base + Math.sin(time * (alarm ? 0.0011 : 0.00035) + t.phase) * 0.75;
        const len = 26 * tpx;
        const wdt = 6 * tpx;
        ctx.save();
        ctx.translate(this.lx(t.x), this.ly(t.y));
        ctx.rotate(a + Math.PI);
        ctx.globalAlpha = 0.8 * sweep;
        ctx.drawImage(beam, 0, -wdt / 2, len, wdt);
        ctx.globalAlpha = 1 * sweep;
        ctx.drawImage(beam, len * 0.62, -wdt * 0.75, len * 0.5, wdt * 1.5);
        ctx.restore();
      }
    }

    // Light spilling through open doors.
    if (!blackout && input.doors)
      for (const d of this.doorCenters) {
        const open = input.doors[d.id] ?? 0;
        if (open < 0.15) continue;
        const r = 2.6 * tpx;
        ctx.globalAlpha = 0.28 * open;
        ctx.drawImage(this.brushFor(0xffe2b0), this.lx(d.x) - r, this.ly(d.y) - r, r * 2, r * 2);
      }

    if (blackout || alarm) {
      this.emergency.forEach((l, i) => {
        const pulse = alarm ? 0.5 + 0.5 * Math.sin(time / 160 + i * 1.7) : 0.8 + 0.2 * Math.sin(time / 900 + i);
        draw(l, (alarm ? 0.85 : 1) * pulse);
      });
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  /** Emergency lamp positions and their current strength (for red halos during alarms). */
  emergencyGlows(time: number): { x: number; y: number; radius: number; alpha: number }[] {
    const { alarm, blackout } = this.mood;
    if (!alarm && !blackout) return [];
    return this.emergency.map((l, i) => ({
      x: l.x,
      y: l.y,
      radius: l.radius,
      alpha: alarm ? 0.5 + 0.5 * Math.sin(time / 160 + i * 1.7) : 0.7,
    }));
  }
}
