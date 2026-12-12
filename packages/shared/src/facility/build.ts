import type { Rect, Vec2 } from '../types/core';
import type { Door, Facility, FacilityFloor, FacilityObject, Hallway, LightDef, Room, SurveillanceCamera } from '../types/facility';
import { TILE } from '../types/facility';
import { siteCameras } from './site';
import { withDecor } from './decor';
import {
  DOOR_DEFS,
  FLOOR_ID,
  FLOOR_NAME,
  GLASS_TILES,
  GRID_H,
  GRID_W,
  HALLWAY_DEFS,
  OBJECT_DEFS,
  ROOM_DEFS,
  type RoomDef,
} from './layout';

/** Evenly spaced ceiling lamps inside a rectangle. */
export function autoLights(rect: Rect, color: number, intensity: number, spacing: number): LightDef[] {
  const nx = Math.max(1, Math.round(rect.w / spacing));
  const ny = Math.max(1, Math.round(rect.h / spacing));
  const out: LightDef[] = [];
  for (let iy = 0; iy < ny; iy++) {
    for (let ix = 0; ix < nx; ix++) {
      out.push({
        x: rect.x + ((ix + 0.5) * rect.w) / nx,
        y: rect.y + ((iy + 0.5) * rect.h) / ny,
        radius: Math.max(4, Math.min(rect.w / nx, rect.h / ny) * 0.85 + 2),
        color,
        intensity,
      });
    }
  }
  return out;
}

function hallwayLights(rect: Rect): LightDef[] {
  const horizontal = rect.w >= rect.h;
  const len = horizontal ? rect.w : rect.h;
  const n = Math.max(1, Math.floor(len / 8));
  const out: LightDef[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) * (len / n);
    out.push({
      x: horizontal ? rect.x + t : rect.x + rect.w / 2,
      y: horizontal ? rect.y + rect.h / 2 : rect.y + t,
      radius: 4.5,
      color: 0xe9e1c6,
      intensity: 0.6,
      flicker: i % 4 === 2 ? 0.08 : 0.01,
    });
  }
  return out;
}

function roomFromDef(d: RoomDef): Room {
  return {
    id: d.id,
    code: d.code,
    name: d.name,
    floorId: FLOOR_ID,
    bounds: { ...d.bounds },
    theme: d.theme,
    purposes: [...d.purposes],
    accessLevel: d.accessLevel,
    capacity: d.capacity,
    lights: [...autoLights(d.bounds, d.lightColor, d.lightIntensity, d.lightSpacing), ...(d.extraLights ?? [])],
    description: d.description,
    ...(d.outdoor ? { outdoor: true } : {}),
  };
}

export class FacilityBuildError extends Error {}

/** Build the initial facility (one floor: 18 rooms, 3 open-air areas) from the handcrafted layout definitions. */
export function buildFacility(): Facility {
  const W = GRID_W;
  const H = GRID_H;
  const tiles = new Array<number>(W * H).fill(TILE.ROCK);
  const areas = new Array<string>(W * H).fill('');
  const idx = (x: number, y: number) => y * W + x;
  const paint = (r: Rect, code: number, area: string) => {
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) {
        if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) throw new FacilityBuildError(`Area ${area} leaves the grid at ${x},${y}`);
        tiles[idx(x, y)] = code;
        areas[idx(x, y)] = area;
      }
  };

  const rooms = ROOM_DEFS.map(roomFromDef);
  for (const r of rooms) paint(r.bounds, TILE.FLOOR, r.id);

  const hallways: Hallway[] = HALLWAY_DEFS.map((h) => ({
    id: h.id,
    name: h.name,
    floorId: FLOOR_ID,
    rects: h.rects.map((r) => ({ ...r })),
    lights: h.outdoor ? [] : h.rects.flatMap(hallwayLights),
    ...(h.outdoor ? { outdoor: true } : {}),
  }));
  for (const h of hallways) for (const r of h.rects) paint(r, TILE.HALL, h.id);

  // Walls: any rock tile touching a floor tile (8-neighbourhood).
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (tiles[idx(x, y)] !== TILE.ROCK) continue;
      let touches = false;
      for (let dy = -1; dy <= 1 && !touches; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const t = tiles[idx(nx, ny)];
          if (t === TILE.FLOOR || t === TILE.HALL) {
            touches = true;
            break;
          }
        }
      if (touches) tiles[idx(x, y)] = TILE.WALL;
    }

  for (const g of GLASS_TILES) {
    if (tiles[idx(g.x, g.y)] !== TILE.WALL) throw new FacilityBuildError(`Glass at ${g.x},${g.y} is not on a wall`);
    tiles[idx(g.x, g.y)] = TILE.GLASS;
  }

  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const areaAccess = (id: string) => roomById.get(id)?.accessLevel ?? 0;

  const doors: Door[] = DOOR_DEFS.map((d) => {
    const first = d.tiles[0];
    const t0 = tiles[idx(first.x, first.y)];
    if (t0 !== TILE.WALL) throw new FacilityBuildError(`Door ${d.id} is not on a wall tile`);
    // Orientation: horizontal when the floor is above and below the door.
    const above = areas[idx(first.x, first.y - 1)];
    const below = areas[idx(first.x, first.y + 1)];
    const left = areas[idx(first.x - 1, first.y)];
    const right = areas[idx(first.x + 1, first.y)];
    let orientation: Door['orientation'];
    if (above && below) orientation = 'horizontal';
    else if (left && right) orientation = 'vertical';
    else throw new FacilityBuildError(`Door ${d.id} does not join two areas`);
    for (const t of d.tiles) {
      if (tiles[idx(t.x, t.y)] !== TILE.WALL) throw new FacilityBuildError(`Door ${d.id} tile ${t.x},${t.y} is not a wall`);
      const sides = orientation === 'horizontal' ? [areas[idx(t.x, t.y - 1)], areas[idx(t.x, t.y + 1)]] : [areas[idx(t.x - 1, t.y)], areas[idx(t.x + 1, t.y)]];
      if (!(sides.includes(d.a) && sides.includes(d.b)))
        throw new FacilityBuildError(`Door ${d.id} tile ${t.x},${t.y} joins ${sides.join('/')} instead of ${d.a}/${d.b}`);
      tiles[idx(t.x, t.y)] = TILE.DOOR;
      areas[idx(t.x, t.y)] = d.id;
    }
    return {
      id: d.id,
      floorId: FLOOR_ID,
      tiles: d.tiles.map((t) => ({ ...t })),
      orientation,
      areaA: d.a,
      areaB: d.b,
      locked: d.locked ?? false,
      accessLevel: Math.max(areaAccess(d.a), areaAccess(d.b)) as Door['accessLevel'],
      kind: d.kind ?? 'standard',
    };
  });

  const objects: FacilityObject[] = OBJECT_DEFS.map((o, i) => {
    const room = roomById.get(o.room);
    if (!room) throw new FacilityBuildError(`Object ${o.type} references unknown room ${o.room}`);
    const w = o.w ?? 1;
    const h = o.h ?? 1;
    const b = room.bounds;
    if (o.x < b.x || o.y < b.y || o.x + w > b.x + b.w || o.y + h > b.y + b.h)
      throw new FacilityBuildError(`Object ${o.type} at ${o.x},${o.y} is outside ${room.name}`);
    return {
      id: `obj-${o.room}-${o.type}-${i}`,
      floorId: FLOOR_ID,
      roomId: o.room,
      type: o.type,
      x: o.x,
      y: o.y,
      w,
      h,
      blocking: o.blocking ?? true,
      variant: o.variant,
      spots: (o.spots ?? []).map((sp) => ({ ...sp, tile: { ...sp.tile }, activities: [...sp.activities] })),
      label: o.label,
    };
  });

  const cameras: SurveillanceCamera[] = rooms.map((r) => ({
    id: `cam-${r.id}`,
    name: `CAM ${r.code.replace('B3-', '')} · ${r.name.toUpperCase()}`,
    floorId: FLOOR_ID,
    roomId: r.id,
    center: { x: r.bounds.x + r.bounds.w / 2, y: r.bounds.y + r.bounds.h / 2 },
    zoom: 2,
    enabled: true,
  }));
  cameras.push({
    id: 'cam-hall-main',
    name: 'CAM 22 · MAIN CORRIDOR',
    floorId: FLOOR_ID,
    center: { x: 62, y: 25.5 },
    zoom: 1.5,
    enabled: true,
  });

  cameras.push(...siteCameras());

  const floor: FacilityFloor = { id: FLOOR_ID, name: FLOOR_NAME, level: -3, width: W, height: H, tiles, areas };
  return withDecor({ floors: [floor], rooms, hallways, doors, objects, cameras });
}

// ---------- Query helpers (pure, used by engine, renderer and tests) ----------

export function tileAt(floor: FacilityFloor, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= floor.width || y >= floor.height) return TILE.ROCK;
  return floor.tiles[y * floor.width + x];
}

export function areaAt(floor: FacilityFloor, x: number, y: number): string {
  if (x < 0 || y < 0 || x >= floor.width || y >= floor.height) return '';
  return floor.areas[y * floor.width + x];
}

export function roomAt(facility: Facility, floorId: string, p: Vec2): Room | undefined {
  const floor = facility.floors.find((f) => f.id === floorId);
  if (!floor) return undefined;
  const id = areaAt(floor, Math.floor(p.x), Math.floor(p.y));
  return facility.rooms.find((r) => r.id === id);
}

export function rectContains(r: Rect, p: Vec2): boolean {
  return p.x >= r.x && p.y >= r.y && p.x < r.x + r.w && p.y < r.y + r.h;
}

export function areaName(facility: Facility, areaId: string | undefined): string {
  if (!areaId) return 'Unknown';
  return (
    facility.rooms.find((r) => r.id === areaId)?.name ??
    facility.hallways.find((h) => h.id === areaId)?.name ??
    (facility.doors.find((d) => d.id === areaId) ? 'Doorway' : 'Unknown')
  );
}
