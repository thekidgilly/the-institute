// @vitest-environment jsdom
/**
 * The lighting model: which lights are on, how bright, and how they react to the clock and to
 * scenario events. Uses a do-nothing 2D context (jsdom cannot draw); the brightness levels the
 * renderer uses for halos are plain numbers and are checked directly.
 */
import { createSeedWorld, SEED_START_MINUTES, SITE, type ScenarioEventState } from '@institute/shared';
import { describe, expect, it } from 'vitest';

const fakeCtx: object = new Proxy(
  {},
  {
    get: (_t, k) => {
      if (k === 'createImageData' || k === 'getImageData') return (w = 1, h = 1) => ({ data: new Uint8ClampedArray(4 * w * h), width: w, height: h });
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop: () => {} });
      return () => {};
    },
    set: () => true,
  },
);
HTMLCanvasElement.prototype.getContext = (() => fakeCtx) as never;

const { FacilityLighting } = await import('../src/game/art/lighting');
const { paintFloorLayers, paintObjectLayers, wallFixtures, objectLights } = await import('../src/game/art/facilityArt');
const { paintSiteLayers, siteFeatures } = await import('../src/game/art/siteArt');
const { drawCharacterSheet, FACINGS, FRAMES_PER_FACING, SPRITE_H, SPRITE_W } = await import('../src/game/art/characterArt');

const world = createSeedWorld();
const facility = world.facility;
const floor = facility.floors[0];
const ev = (kind: ScenarioEventState['kind']) => [{ kind, startedAt: 0, endsAt: 9999 } as unknown as ScenarioEventState];

function levels(l: InstanceType<typeof FacilityLighting>, kind: string, area?: string) {
  return l.sources.map((s, i) => ({ s, v: l.level[i] })).filter((x) => x.s.kind === kind && (!area || x.s.areaId === area)).map((x) => x.v);
}

describe('facility lighting', () => {
  it('collects room, corridor, furniture and wall lights, each confined to its area', () => {
    const l = new FacilityLighting(facility, floor);
    const kinds = new Set(l.sources.map((s) => s.kind));
    expect(kinds).toEqual(new Set(['room', 'hall', 'object', 'fixture', 'site']));
    for (const s of l.sources.filter((x) => (x.kind === 'room' || x.kind === 'hall') && !x.outdoor)) expect(s.clip.length).toBeGreaterThan(0);
    // Open-air lamps are not confined by walls.
    expect(l.sources.some((x) => x.outdoor && x.clip.length === 0)).toBe(true);
    // Screens and pods cast light; plain tables do not.
    expect(facility.objects.filter((o) => o.type === 'crt-bank').every((o) => objectLights(o).length === 1)).toBe(true);
    expect(facility.objects.filter((o) => o.type === 'table').every((o) => objectLights(o).length === 0)).toBe(true);
  });

  it('lights everything in the day and dims the dormitories at night', () => {
    const l = new FacilityLighting(facility, floor);
    l.paint({ time: 1000, simMinutes: SEED_START_MINUTES + 120, events: [] });
    expect(l.mood.night).toBe(false);
    expect(Math.min(...levels(l, 'room', 'res-a'))).toBeGreaterThan(0.5);
    // Night is the map's own setting now, not the clock.
    const n = new FacilityLighting({ ...facility, ambient: 'night' }, floor);
    n.paint({ time: 1000, simMinutes: SEED_START_MINUTES + 120, events: [] });
    expect(n.mood.night).toBe(true);
    expect(Math.max(...levels(n, 'room', 'res-a'))).toBeLessThan(0.25);
    expect(Math.max(...levels(n, 'room', 'command'))).toBeGreaterThan(0.5);
  });

  it('goes dark in a blackout except screens on backup power, with emergency lamps', () => {
    const l = new FacilityLighting(facility, floor);
    l.paint({ time: 500, simMinutes: SEED_START_MINUTES, events: ev('blackout') });
    expect(l.mood.blackout).toBe(true);
    expect(Math.max(...levels(l, 'room'), ...levels(l, 'hall'), ...levels(l, 'fixture'))).toBe(0);
    const indoorScreens = l.sources.map((s, i) => ({ s, v: l.level[i] })).filter((x) => x.s.kind === 'object' && !x.s.outdoor);
    expect(Math.min(...indoorScreens.map((x) => x.v))).toBeGreaterThan(0);
    expect(l.emergencyGlows(500).length).toBeGreaterThan(0);
  });

  it('pulses emergency lamps during an alarm and flickers deterministically', () => {
    const l = new FacilityLighting(facility, floor);
    l.paint({ time: 0, simMinutes: SEED_START_MINUTES, events: ev('alarm') });
    expect(l.mood.alarm).toBe(true);
    const a = l.emergencyGlows(0).map((g) => g.alpha);
    const b = l.emergencyGlows(500).map((g) => g.alpha);
    expect(a).not.toEqual(b);
    const run = () => {
      const x = new FacilityLighting(facility, floor);
      const out: number[] = [];
      for (let t = 0; t < 20000; t += 70) {
        x.paint({ time: t, simMinutes: SEED_START_MINUTES, events: ev('power-flicker') });
        out.push(x.level[0]);
      }
      return out;
    };
    const r1 = run();
    expect(r1).toEqual(run());
    expect(Math.min(...r1)).toBeLessThan(1);
  });
});

describe('day, night and the grounds', () => {
  it('keeps the map light: day unless the map is set to night, whatever the clock says', () => {
    const l = new FacilityLighting(facility, floor);
    l.paint({ time: 0, simMinutes: 0, events: [] });
    expect(l.mood.daylight).toBeGreaterThan(0.9);
    expect(Math.max(...levels(l, 'site'))).toBeLessThan(0.05);
    const n = new FacilityLighting({ ...facility, ambient: 'night' }, floor);
    n.paint({ time: 0, simMinutes: 12 * 60, events: [] });
    expect(n.mood.daylight).toBeLessThan(0.1);
    expect(Math.min(...levels(n, 'site'))).toBeGreaterThan(0.5);
    // Indoor lamps do not care whether it is day or night.
    expect(Math.max(...levels(l, 'room', 'command'))).toBeGreaterThan(Math.max(...levels(n, 'room', 'command')) - 0.01);
  });

  it('places the property around the floor grid and paints it', () => {
    const site = paintSiteLayers(facility, floor);
    expect(site.x).toBeLessThan(0);
    expect(site.y).toBeLessThan(0);
    expect(site.base.width).toBe(SITE.bounds.w * 16);
    expect(site.x + SITE.bounds.w).toBeGreaterThan(floor.width);
    expect(site.y + SITE.bounds.h).toBeGreaterThan(floor.height);
    // Gates sit where the road meets each fence.
    const f = siteFeatures();
    expect(f.outerGateX).toBeGreaterThan(SITE.outerFence.x);
    expect(f.innerGateX).toBeGreaterThan(SITE.innerZone.x);
    expect(f.innerGateX).toBeLessThan(SITE.innerZone.x + SITE.innerZone.w);
    expect(f.outerGateX).toBeLessThan(SITE.outerFence.x + SITE.outerFence.w);
    expect(f.lamps.length).toBeGreaterThan(20);
    expect(facility.cameras.filter((c) => c.id.startsWith('cam-ext-')).length).toBeGreaterThan(5);
  });
});

describe('procedural art', () => {
  it('paints the floor and its glowing layer at full map size', () => {
    const { base, emissive } = paintFloorLayers(facility, floor);
    expect(base.width).toBe(floor.width * 16);
    expect(base.height).toBe(floor.height * 16);
    expect(emissive.width).toBe(base.width);
    expect(wallFixtures(facility, floor).some((f) => f.kind === 'sconce')).toBe(true);
    expect(wallFixtures(facility, floor).some((f) => f.kind === 'plate')).toBe(true);
  });

  it('gives screens an emissive layer and plain furniture none', () => {
    const crt = facility.objects.find((o) => o.type === 'crt-bank')!;
    const rug = facility.objects.find((o) => o.type === 'rug')!;
    expect(paintObjectLayers(crt).emissive).not.toBeNull();
    expect(paintObjectLayers(rug).emissive).toBeNull();
  });

  it('keeps the replaceable sprite-sheet layout', () => {
    const c = world.characters[0];
    const sheet = drawCharacterSheet(c.appearance, c.kind);
    expect(sheet.width).toBe(SPRITE_W * FRAMES_PER_FACING);
    expect(sheet.height).toBe(SPRITE_H * FACINGS.length);
  });
});
