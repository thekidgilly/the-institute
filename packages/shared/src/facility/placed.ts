/**
 * Ready-made layouts (the computer lab, the speech hall, the biodome) placed onto a map you are
 * building, as one block: set down on bare ground, moved again as a whole, or taken up again. The
 * map keeps a note of each (Facility.layouts), so the block can be picked and moved later; the
 * pieces in it stay ordinary pieces, edited one by one.
 */
import { isPaintedRock, OPEN_GROUND } from './blank';
import type { Rect } from '../types/core';
import { TILE, type Facility, type FacilityFloor, type FacilityObject, type PlacedLayout, type Room } from '../types/facility';

type Fail = (m: string) => never;

/** Nothing there: rock with nothing drawn on it, or bare open ground. */
function emptyIn(f: Facility, floor: FacilityFloor, i: number): boolean {
  const t = floor.tiles[i];
  const fin = floor.finish?.[i] ?? '';
  if (t === TILE.ROCK) return !fin;
  const outdoor = f.rooms.find((r) => r.id === floor.areas[i])?.outdoor;
  return t === TILE.FLOOR && (floor.areas[i] === OPEN_GROUND || (!!outdoor && !fin)) && (fin === '' || fin === 'void');
}

/** Bare open ground where a layout can be set down. */
export function bareGround(f: Facility, floor: FacilityFloor, i: number): boolean {
  const fin = floor.finish?.[i] ?? '';
  void f;
  return floor.tiles[i] === TILE.FLOOR && floor.areas[i] === OPEN_GROUND && (fin === '' || fin === 'void');
}

/** The part of a layout's map that has something in it: its tiles and its pieces. */
export function layoutBounds(src: Facility): Rect | null {
  const floor = src.floors[0];
  const W = floor.width;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < floor.tiles.length; i++) {
    if (emptyIn(src, floor, i)) continue;
    const x = i % W, y = (i - x) / W;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  // Its pieces, and its rooms whole (so the block always holds them: it moves by them).
  const boxes = [...src.objects, ...src.rooms.filter((r) => !r.outdoor && r.id !== OPEN_GROUND).map((r) => r.bounds)];
  for (const o of boxes) {
    x0 = Math.min(x0, o.x); y0 = Math.min(y0, o.y); x1 = Math.max(x1, o.x + o.w - 1); y1 = Math.max(y1, o.y + o.h - 1);
  }
  return isFinite(x0) ? { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } : null;
}

const inside = (r: Rect, x: number, y: number) => x >= r.x && y >= r.y && x < r.x + r.w && y < r.y + r.h;
const within = (r: Rect, o: { x: number; y: number; w: number; h: number }) => o.x >= r.x && o.y >= r.y && o.x + o.w <= r.x + r.w && o.y + o.h <= r.y + r.h;
const overlaps = (r: Rect, o: { x: number; y: number; w: number; h: number }) => o.x < r.x + r.w && o.x + o.w > r.x && o.y < r.y + r.h && o.y + o.h > r.y;

/** Why a block of this size can't stand at R on this map (null: it can). `own`: its own old place. */
function spotProblem(f: Facility, R: Rect, own?: Rect): string | null {
  const floor = f.floors[0];
  if (f.site !== 'open') return 'Layouts go on maps you build';
  if (R.x < 1 || R.y < 1 || R.x + R.w > floor.width - 1 || R.y + R.h > floor.height - 1) return 'Not enough room on this map there';
  for (let y = R.y; y < R.y + R.h; y++)
    for (let x = R.x; x < R.x + R.w; x++) {
      if (own && inside(own, x, y)) continue;
      if (!bareGround(f, floor, y * floor.width + x)) return 'Keep it on empty ground';
    }
  for (const o of f.objects) if (overlaps(R, o) && !(own && within(own, o))) return `The ${o.label ?? o.type} is in the way`;
  return null;
}

/** Why a layout can't be set down with its top-left corner at x, y (null: it can). */
export function placeLayoutProblem(f: Facility, src: Facility, x: number, y: number): string | null {
  const b = layoutBounds(src);
  if (!b) return 'That layout is empty';
  return spotProblem(f, { x, y, w: b.w, h: b.h });
}

/** The nearest top-left corner to (x, y) where the layout fits, looking outwards; null if none. */
export function findLayoutSpot(f: Facility, src: Facility, x: number, y: number, reach = 160): { x: number; y: number } | null {
  if (!placeLayoutProblem(f, src, x, y)) return { x, y };
  for (let r = 1; r <= reach; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (!placeLayoutProblem(f, src, x + dx, y + dy)) return { x: x + dx, y: y + dy };
      }
  return null;
}

/** Set a layout down with its top-left corner at x, y. */
export function placeLayout(f: Facility, src: Facility, x: number, y: number, id: string, name: string, fail: Fail): Facility {
  const b = layoutBounds(src) ?? fail('That layout is empty');
  const why = placeLayoutProblem(f, src, x, y);
  if (why) fail(why);
  if ((f.layouts ?? []).some((l) => l.id === id)) fail('That layout is already on the map');
  const floor = f.floors[0];
  const sf = src.floors[0];
  const W = floor.width;
  const dx = x - b.x;
  const dy = y - b.y;
  // Its own names unless the map already uses one of them (a second lab): then all made its own.
  const taken = new Set<string>([...f.rooms, ...f.hallways, ...f.doors, ...(f.windows ?? []), ...f.objects].map((o) => o.id));
  const srcIds = [...src.rooms.filter((r) => !r.outdoor), ...src.hallways, ...src.doors, ...(src.windows ?? []), ...src.objects].map((o) => o.id);
  const prefix = srcIds.some((s) => taken.has(s)) ? `${id}-` : '';
  const outdoor = new Set(src.rooms.filter((r) => r.outdoor).map((r) => r.id));
  const area = (a: string) => (!a ? '' : outdoor.has(a) ? OPEN_GROUND : prefix + a);
  const tiles = [...floor.tiles];
  const areas = [...floor.areas];
  const finish = floor.finish ? [...floor.finish] : Array<string>(tiles.length).fill('');
  const walls = floor.walls ? [...floor.walls] : Array<string>(tiles.length).fill('');
  for (let sy = b.y; sy < b.y + b.h; sy++)
    for (let sx = b.x; sx < b.x + b.w; sx++) {
      const j = sy * sf.width + sx;
      if (emptyIn(src, sf, j)) continue;
      const i = (sy + dy) * W + sx + dx;
      tiles[i] = sf.tiles[j];
      areas[i] = area(sf.areas[j]);
      finish[i] = sf.finish?.[j] ?? '';
      walls[i] = sf.walls?.[j] ?? '';
    }
  const at = <T extends { x: number; y: number }>(p: T): T => ({ ...p, x: p.x + dx, y: p.y + dy });
  const rect = (r: Rect): Rect => ({ ...r, x: r.x + dx, y: r.y + dy });
  const rooms: Room[] = src.rooms
    .filter((r) => !r.outdoor)
    .map((r) => ({ ...r, id: prefix + r.id, floorId: floor.id, bounds: rect(r.bounds), lights: r.lights.map(at), ...(r.sign ? { sign: at(r.sign) } : {}) }));
  const hallways = src.hallways.map((h) => ({ ...h, id: prefix + h.id, floorId: floor.id, rects: h.rects.map(rect), lights: h.lights.map(at) }));
  const doors = src.doors.map((d) => ({ ...d, id: prefix + d.id, floorId: floor.id, tiles: d.tiles.map(at), areaA: area(d.areaA), areaB: area(d.areaB) }));
  const windows = (src.windows ?? []).map((w) => ({ ...w, id: prefix + w.id, floorId: floor.id, tiles: w.tiles.map(at) }));
  const objects: FacilityObject[] = src.objects.map((o) => ({
    ...o,
    id: prefix + o.id,
    floorId: floor.id,
    roomId: area(o.roomId) || o.roomId,
    x: o.x + dx,
    y: o.y + dy,
    spots: o.spots.map((s) => ({ ...s, tile: at(s.tile) })),
  }));
  const placed: PlacedLayout = { id, name, x, y, w: b.w, h: b.h };
  return {
    ...f,
    floors: [{ ...floor, tiles, areas, finish, walls }, ...f.floors.slice(1)],
    rooms: [...f.rooms, ...rooms],
    hallways: [...f.hallways, ...hallways],
    doors: [...f.doors, ...doors],
    windows: [...(f.windows ?? []), ...windows],
    objects: [...f.objects, ...objects],
    layouts: [...(f.layouts ?? []), placed],
    rev: (f.rev ?? 0) + 1,
    edited: true,
  };
}

/** The placed layout covering this tile, if any. */
export function layoutAt(f: Facility, x: number, y: number): PlacedLayout | undefined {
  return (f.layouts ?? []).find((l) => inside(l, x, y));
}

/** Room surfaces accept a finish under their architecture. Bare rock outside a layout stays empty. */
export function canLayFinish(f: Facility, floor: FacilityFloor, x: number, y: number): boolean {
  const i = y * floor.width + x;
  return floor.tiles[i] !== TILE.ROCK || isPaintedRock(floor, i) || !!layoutAt(f, x, y);
}

/** Why a placed layout can't move by dx, dy (null: it can). */
export function moveLayoutProblem(f: Facility, id: string, dx: number, dy: number): string | null {
  const l = (f.layouts ?? []).find((x) => x.id === id);
  if (!l) return 'No such layout';
  return spotProblem(f, { ...l, x: l.x + dx, y: l.y + dy }, l);
}

/** Everything in a placed layout's block: what moves with it, or goes with it. */
function blockParts(f: Facility, l: Rect) {
  const roomIds = new Set(f.rooms.filter((r) => !r.outdoor && within(l, r.bounds)).map((r) => r.id));
  return {
    roomIds,
    hallIds: new Set(f.hallways.filter((h) => h.rects.length && h.rects.every((r) => within(l, r))).map((h) => h.id)),
    doorIds: new Set(f.doors.filter((d) => d.tiles.every((t) => inside(l, t.x, t.y))).map((d) => d.id)),
    windowIds: new Set((f.windows ?? []).filter((w) => w.tiles.every((t) => inside(l, t.x, t.y))).map((w) => w.id)),
    objectIds: new Set(f.objects.filter((o) => within(l, o)).map((o) => o.id)),
  };
}

/** Move a placed layout, everything in its block with it. */
export function moveLayout(f: Facility, id: string, dx: number, dy: number, fail: Fail): Facility {
  if (!Number.isInteger(dx) || !Number.isInteger(dy) || (!dx && !dy)) fail('It is already there');
  const l = (f.layouts ?? []).find((x) => x.id === id) ?? fail('No such layout');
  const why = moveLayoutProblem(f, id, dx, dy);
  if (why) fail(why);
  const floor = f.floors[0];
  const W = floor.width;
  const tiles = [...floor.tiles];
  const areas = [...floor.areas];
  const finish = floor.finish ? [...floor.finish] : Array<string>(tiles.length).fill('');
  const walls = floor.walls ? [...floor.walls] : Array<string>(tiles.length).fill('');
  // Lift it (bare ground behind it), then set it down.
  const lifted: { i: number; t: number; a: string; fin: string; w: string }[] = [];
  for (let y = l.y; y < l.y + l.h; y++)
    for (let x = l.x; x < l.x + l.w; x++) {
      const i = y * W + x;
      lifted.push({ i, t: tiles[i], a: areas[i], fin: finish[i] ?? '', w: walls[i] ?? '' });
      tiles[i] = TILE.FLOOR;
      areas[i] = OPEN_GROUND;
      finish[i] = '';
      walls[i] = '';
    }
  for (const c of lifted) {
    const i = c.i + dy * W + dx;
    tiles[i] = c.t;
    areas[i] = c.a;
    finish[i] = c.fin;
    walls[i] = c.w;
  }
  const p = blockParts(f, l);
  const at = <T extends { x: number; y: number }>(q: T): T => ({ ...q, x: q.x + dx, y: q.y + dy });
  const rect = (r: Rect): Rect => ({ ...r, x: r.x + dx, y: r.y + dy });
  return {
    ...f,
    floors: [{ ...floor, tiles, areas, finish, walls }, ...f.floors.slice(1)],
    rooms: f.rooms.map((r) => (p.roomIds.has(r.id) ? { ...r, bounds: rect(r.bounds), lights: r.lights.map(at), ...(r.sign ? { sign: at(r.sign) } : {}) } : r)),
    hallways: f.hallways.map((h) => (p.hallIds.has(h.id) ? { ...h, rects: h.rects.map(rect), lights: h.lights.map(at) } : h)),
    doors: f.doors.map((d) => (p.doorIds.has(d.id) ? { ...d, tiles: d.tiles.map(at) } : d)),
    windows: (f.windows ?? []).map((w) => (p.windowIds.has(w.id) ? { ...w, tiles: w.tiles.map(at) } : w)),
    objects: f.objects.map((o) => (p.objectIds.has(o.id) ? { ...o, x: o.x + dx, y: o.y + dy, spots: o.spots.map((s) => ({ ...s, tile: at(s.tile) })) } : o)),
    cameras: f.cameras.map((c) => (inside(l, Math.floor(c.center.x), Math.floor(c.center.y)) ? { ...c, center: at(c.center) } : c)),
    layouts: (f.layouts ?? []).map((x) => (x.id === id ? { ...x, x: x.x + dx, y: x.y + dy } : x)),
    rev: (f.rev ?? 0) + 1,
    edited: true,
  };
}

/** Take a placed layout up: its block back to bare ground, everything in it gone. */
export function removeLayout(f: Facility, id: string, fail: Fail): Facility {
  const l = (f.layouts ?? []).find((x) => x.id === id) ?? fail('No such layout');
  const floor = f.floors[0];
  const W = floor.width;
  const tiles = [...floor.tiles];
  const areas = [...floor.areas];
  const finish = floor.finish ? [...floor.finish] : Array<string>(tiles.length).fill('');
  const walls = floor.walls ? [...floor.walls] : Array<string>(tiles.length).fill('');
  for (let y = l.y; y < l.y + l.h; y++)
    for (let x = l.x; x < l.x + l.w; x++) {
      const i = y * W + x;
      tiles[i] = TILE.FLOOR;
      areas[i] = OPEN_GROUND;
      finish[i] = '';
      walls[i] = '';
    }
  const p = blockParts(f, l);
  return {
    ...f,
    floors: [{ ...floor, tiles, areas, finish, walls }, ...f.floors.slice(1)],
    rooms: f.rooms.filter((r) => !p.roomIds.has(r.id)),
    hallways: f.hallways.filter((h) => !p.hallIds.has(h.id)),
    doors: f.doors.filter((d) => !p.doorIds.has(d.id)),
    windows: (f.windows ?? []).filter((w) => !p.windowIds.has(w.id)),
    objects: f.objects.filter((o) => !p.objectIds.has(o.id)),
    layouts: (f.layouts ?? []).filter((x) => x.id !== id),
    rev: (f.rev ?? 0) + 1,
    edited: true,
  };
}

/**
 * A layout's map cut down to what is in it, with a tile of bare ground round it: what a placing
 * carries (a small map rather than the whole open site it was drawn on).
 */
export function cropLayout(src: Facility): Facility {
  const b = layoutBounds(src);
  if (!b) return src;
  const sf = src.floors[0];
  const W = b.w + 2;
  const H = b.h + 2;
  const dx = 1 - b.x;
  const dy = 1 - b.y;
  const tiles = Array<number>(W * H).fill(TILE.FLOOR);
  const areas = Array<string>(W * H).fill(OPEN_GROUND);
  const finish = Array<string>(W * H).fill('');
  const walls = Array<string>(W * H).fill('');
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const sx = x - dx;
      const sy = y - dy;
      if (sx < 0 || sy < 0 || sx >= sf.width || sy >= sf.height) continue;
      const j = sy * sf.width + sx;
      if (emptyIn(src, sf, j)) continue;
      const i = y * W + x;
      tiles[i] = sf.tiles[j];
      areas[i] = sf.areas[j];
      finish[i] = sf.finish?.[j] ?? '';
      walls[i] = sf.walls?.[j] ?? '';
    }
  const at = <T extends { x: number; y: number }>(p: T): T => ({ ...p, x: p.x + dx, y: p.y + dy });
  const rect = (r: Rect): Rect => ({ ...r, x: r.x + dx, y: r.y + dy });
  const ground = src.rooms.find((r) => r.id === OPEN_GROUND);
  return {
    ...src,
    floors: [{ ...sf, width: W, height: H, tiles, areas, finish, walls }],
    rooms: [...(ground ? [{ ...ground, bounds: { x: 1, y: 1, w: W - 2, h: H - 2 } }] : []), ...src.rooms.filter((r) => r.id !== OPEN_GROUND && !r.outdoor).map((r) => ({ ...r, bounds: rect(r.bounds), lights: r.lights.map(at), ...(r.sign ? { sign: at(r.sign) } : {}) }))],
    hallways: src.hallways.map((h) => ({ ...h, rects: h.rects.map(rect), lights: h.lights.map(at) })),
    doors: src.doors.map((d) => ({ ...d, tiles: d.tiles.map(at) })),
    windows: (src.windows ?? []).map((w) => ({ ...w, tiles: w.tiles.map(at) })),
    objects: src.objects.map((o) => ({ ...o, x: o.x + dx, y: o.y + dy, spots: o.spots.map((s) => ({ ...s, tile: at(s.tile) })) })),
    cameras: [],
    layouts: [],
  };
}

/** The placed layout a room belongs to (its bounds inside the layout's block), if any. */
export function layoutOfRoom(f: Facility, roomId: string | null | undefined): PlacedLayout | undefined {
  const r = roomId ? f.rooms.find((x) => x.id === roomId) : undefined;
  if (!r || r.outdoor) return undefined;
  return (f.layouts ?? []).find((l) => within(l, r.bounds));
}

/** A room of a placed layout to pick it by (its biggest). */
export function roomOfLayout(f: Facility, l: PlacedLayout): Room | undefined {
  return f.rooms.filter((r) => !r.outdoor && within(l, r.bounds)).sort((a, b) => b.bounds.w * b.bounds.h - a.bounds.w * a.bounds.h)[0];
}

/** The box round every tile whose floor is drawn with one of these finishes, and these rooms. */
export function paintedBounds(f: Facility, prefix: string, roomIds: string[] = []): Rect | null {
  const floor = f.floors[0];
  const W = floor.width;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const fin = floor.finish ?? [];
  for (let i = 0; i < fin.length; i++) {
    if (!fin[i]?.startsWith(prefix)) continue;
    const x = i % W, y = (i - x) / W;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  for (const r of f.rooms) {
    if (!roomIds.includes(r.id)) continue;
    const b = r.bounds;
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w - 1); y1 = Math.max(y1, b.y + b.h - 1);
  }
  return isFinite(x0) ? { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } : null;
}

/**
 * A ready-made layout opened as a map of its own (before layouts could be placed): noted as a
 * placed layout, so it moves as one block too (to make room for another beside it).
 */
export function adoptLayout(f: Facility, name: string, r: Rect | null): Facility {
  if (!r || f.site !== 'open') return f;
  if ((f.layouts ?? []).some((l) => overlaps(l, r))) return f;
  const floor = f.floors[0];
  if (r.x < 1 || r.y < 1 || r.x + r.w > floor.width - 1 || r.y + r.h > floor.height - 1) return f;
  const id = `layout-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  if ((f.layouts ?? []).some((l) => l.id === id)) return f;
  return { ...f, layouts: [...(f.layouts ?? []), { id, name, ...r }] };
}
