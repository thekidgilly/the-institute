/**
 * The property around the building: a walled research campus hidden deep in pine forest.
 *
 * All coordinates are in floor tiles, the same grid the simulation uses, so they extend past the
 * floor grid into negative space and beyond its edges. Only the floor grid (the building, its
 * courtyard, yard and garden) is walkable; the rest of the property is drawn and lit by the
 * renderer and watched by exterior cameras, but characters do not path there.
 *
 *   property edge ── outer forest (dense, hills) ── PERIMETER FENCE + gatehouse, corner towers
 *     ── second forest belt (pond, trails) ── soft forest edge
 *       ── cleared grounds: plaza, parking, helipad, floodlights ── THE BUILDING
 */
import type { Rect, Vec2 } from '../types/core';
import type { SurveillanceCamera } from '../types/facility';
import { FLOOR_ID } from './layout';

export interface SitePlan {
  /** Whole property in tiles (the drawn world). */
  bounds: Rect;
  /** Outer perimeter fence line. */
  outerFence: Rect;
  /** The cleared grounds around the building (lawn; the forest edge is irregular, there is no fence). */
  innerZone: Rect;
  /** Centreline of the private access road, from the property edge to the entrance plaza. */
  road: Vec2[];
  roadWidth: number;
  plaza: Rect;
  parking: Rect;
  helipad: { x: number; y: number; r: number };
  pond: { x: number; y: number; rx: number; ry: number };
  /** Entrance canopy on the building's west face. */
  entrance: Rect;
  /** Guard towers at the perimeter fence corners (top-left tile of a 2x2 footprint). */
  towers: Vec2[];
  /** Gatehouse at the perimeter gate. */
  booths: Vec2[];
  /** Dirt trails through the forest belt. */
  trails: Vec2[][];
  /** Extra paved connections (tiles): parking entry, walks along the building. */
  paving: { rect: Rect; kind: 'asphalt' | 'walk' }[];
  /** Other buildings on the campus, seen as roofs from above (not enterable yet). */
  outbuildings: { id: string; name: string; rect: Rect; kind: 'annex' | 'utility' | 'greenhouse' | 'mast' }[];
}

export const SITE: SitePlan = {
  bounds: { x: -62, y: -48, w: 248, h: 176 },
  outerFence: { x: -46, y: -36, w: 216, h: 150 },
  innerZone: { x: -18, y: -16, w: 160, h: 104 },
  road: [
    { x: -30, y: 128 },
    { x: -37, y: 121 },
    { x: -33, y: 113 },
    { x: -25, y: 106 },
    { x: -33, y: 98 },
    { x: -26, y: 94 },
    { x: -14, y: 92 },
    { x: -10, y: 86 },
    { x: -9, y: 78 },
    { x: -9, y: 70 },
    { x: -9, y: 56 },
    { x: -9, y: 22 },
    { x: -8, y: 14 },
  ],
  roadWidth: 4,
  plaza: { x: -14, y: 5, w: 13, h: 16 },
  parking: { x: -31, y: 25, w: 17, h: 28 },
  helipad: { x: 130, y: -7, r: 5 },
  pond: { x: 156, y: 38, rx: 9, ry: 7 },
  entrance: { x: -3, y: 9, w: 3, h: 7 },
  towers: [
    { x: -44, y: -34 },
    { x: 166, y: -34 },
    { x: -44, y: 110 },
    { x: 166, y: 110 },
  ],
  booths: [
    { x: -23, y: 109 },
  ],
  trails: [
    [
      { x: 143, y: 20 },
      { x: 148, y: 28 },
      { x: 150, y: 34 },
    ],
    [
      { x: 30, y: -34 },
      { x: 34, y: -26 },
      { x: 30, y: -19 },
    ],
  ],
  paving: [
    { rect: { x: -14, y: 36, w: 5, h: 4 }, kind: 'asphalt' },
    { rect: { x: -5, y: 21, w: 3, h: 44 }, kind: 'walk' },
    { rect: { x: -5, y: 63, w: 130, h: 2 }, kind: 'walk' },
    { rect: { x: -14, y: 21, w: 5, h: 3 }, kind: 'walk' },
    { rect: { x: 123, y: 13, w: 5, h: 2 }, kind: 'walk' },
    { rect: { x: 25, y: -6, w: 2, h: 6 }, kind: 'walk' },
  ],
  outbuildings: [
    { id: 'annex', name: 'Research Annex', rect: { x: 128, y: 5, w: 10, h: 17 }, kind: 'annex' },
    { id: 'utility', name: 'Power and Utility Plant', rect: { x: -12, y: -10, w: 9, h: 8 }, kind: 'utility' },
    { id: 'greenhouse', name: 'Botany Glasshouse', rect: { x: 20, y: -12, w: 12, h: 6 }, kind: 'greenhouse' },
    { id: 'mast', name: 'Communications Mast', rect: { x: 84, y: -12, w: 4, h: 4 }, kind: 'mast' },
  ],
};

/** Where a polyline first crosses a horizontal line y (used to place gates where the road meets a fence). */
export function crossingX(line: Vec2[], y: number): number | null {
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i];
    const b = line[i + 1];
    if ((a.y - y) * (b.y - y) <= 0 && a.y !== b.y) return a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x);
  }
  return null;
}

/** Exterior surveillance cameras, watching the approach, the perimeter and the grounds. */
export function siteCameras(): SurveillanceCamera[] {
  const s = SITE;
  const outerGateX = crossingX(s.road, s.outerFence.y + s.outerFence.h) ?? -33;
  const innerGateX = crossingX(s.road, s.innerZone.y + s.innerZone.h) ?? -24;
  const cam = (n: number, id: string, name: string, center: Vec2, zoom: number): SurveillanceCamera => ({
    id: `cam-ext-${id}`,
    name: `EXT ${String(n).padStart(2, '0')} · ${name}`,
    floorId: FLOOR_ID,
    center,
    zoom,
    enabled: true,
  });
  return [
    cam(1, 'outer-gate', 'OUTER GATE', { x: outerGateX, y: s.outerFence.y + s.outerFence.h - 2 }, 1.8),
    cam(2, 'drive', 'ACCESS DRIVE', { x: innerGateX, y: s.innerZone.y + s.innerZone.h - 2 }, 1.8),
    cam(3, 'entrance', 'MAIN ENTRANCE', { x: s.plaza.x + s.plaza.w / 2, y: s.plaza.y + s.plaza.h / 2 }, 2),
    cam(4, 'parking', 'PARKING', { x: s.parking.x + s.parking.w / 2, y: s.parking.y + s.parking.h / 2 }, 1.6),
    cam(5, 'helipad', 'HELIPAD', { x: s.helipad.x, y: s.helipad.y }, 2),
    cam(6, 'perimeter-ne', 'PERIMETER NORTH-EAST', { x: s.innerZone.x + s.innerZone.w - 4, y: s.innerZone.y + 4 }, 1.4),
    cam(7, 'perimeter-sw', 'PERIMETER SOUTH-WEST', { x: s.innerZone.x + 4, y: s.innerZone.y + s.innerZone.h - 4 }, 1.4),
    cam(8, 'pond', 'EAST WOODS', { x: s.pond.x, y: s.pond.y }, 1.2),
  ];
}

/**
 * The plan around a map built from scratch: open grass with forest beyond. Only the bounds and the
 * cleared zone matter for drawing; the rest are camera targets inside the map.
 */
const openCache = new Map<string, SitePlan>();
export function openSitePlan(w: number, h: number): SitePlan {
  const key = `${w}x${h}`;
  const hit = openCache.get(key);
  if (hit) return hit;
  const plan: SitePlan = {
    bounds: { x: -40, y: -36, w: w + 80, h: h + 72 },
    outerFence: { x: -2, y: -2, w: w + 4, h: h + 4 },
    innerZone: { x: 0, y: 0, w, h },
    road: [
      { x: -30, y: h + 30 },
      { x: -24, y: h + 20 },
      { x: -20, y: h + 10 },
    ],
    roadWidth: 4,
    plaza: { x: w / 2 - 6, y: h / 2 - 6, w: 12, h: 12 },
    parking: { x: 2, y: 2, w: 4, h: 4 },
    helipad: { x: w / 2, y: h / 2, r: 5 },
    pond: { x: w / 2, y: h / 2, rx: 6, ry: 4 },
    entrance: { x: w / 2, y: h / 2, w: 2, h: 2 },
    towers: [
      { x: 2, y: 2 },
      { x: w - 4, y: 2 },
      { x: 2, y: h - 4 },
      { x: w - 4, y: h - 4 },
    ],
    booths: [],
    trails: [],
    paving: [],
    outbuildings: [],
  };
  openCache.set(key, plan);
  return plan;
}

/** The site plan a facility sits in: the original campus, or open ground for a map built from scratch. */
export function siteOf(f: { site?: 'campus' | 'open'; floors: { width: number; height: number }[] }): SitePlan {
  return f.site === 'open' ? openSitePlan(f.floors[0].width, f.floors[0].height) : SITE;
}
