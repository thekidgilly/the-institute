/**
 * Map editing: placing, moving and removing furniture, and turning floor into wall or back. Pure
 * functions shared by the simulation (which validates and applies edits as Director commands) and
 * the editor interface (which previews whether a placement is allowed before it is sent).
 *
 * Rules that keep the simulation healthy:
 * - furniture stands on floor or corridor tiles, inside one room or corridor, never on a doorway
 * - solid pieces never overlap each other, never block the tile in front of a door, and never cut
 *   one part of the facility off from the rest
 * - flat pieces (rugs, ritual circles, drains) can lie under anything and never block
 * - walls go only on empty floor and never cut the facility in two; floor goes only on wall inside
 *   the building, and joins the room next to it
 */
import { HALL_FLAT, reviseHall } from './hallRevision';
import { reviseMaps } from './mapRevisers';
import { moveLayout, placeLayout, removeLayout } from './placed';
import type { ActivityKind } from '../types/character';
import type { Facing, ID } from '../types/core';
import { grownOpenMap, isPaintedRock, isVoidTile, OPEN_GROUND, ROOM_TEMPLATES, roomLights } from './blank';
import { CAMERA_SPRITE, CAMERA_FACES, cameraFaces } from './mounted-camera';
import type { Rect, Vec2 } from '../types/core';
import { DOOR_STYLES, GROUNDS, TILE, WALL_STYLES, WINDOW_STYLES, type Door, type FxSettings, type Facility, type FacilityFloor, type FacilityObject, type FacilityObjectType, type FacilityWindow, type InteractionSpot, type Room, type RoomLighting, type WindowKind } from '../types/facility';

export interface NewObject {
  id?: ID;
  type: FacilityObjectType;
  x: number;
  y: number;
  w: number;
  h: number;
  variant?: number;
  sprite?: string;
  label?: string;
  blocking?: boolean;
  flip?: boolean;
  fx?: FxSettings;
}

export type FacilityEdit =
  | { op: 'add'; object: NewObject }
  | { op: 'move'; id: ID; x: number; y: number; cameraFace?: number }
  | { op: 'remove'; id: ID }
  /** Put back an exact object (the undo of a remove). */
  | { op: 'restore'; object: FacilityObject }
  | { op: 'setTile'; x: number; y: number; tile: 'wall' | 'floor'; style?: string }
  /** A whole stroke of walls (or openings) as one edit and one undo step; tiles that can't change are skipped. `style`: the wall type. */
  | { op: 'setTiles'; cells: { x: number; y: number; style?: string }[]; tile: 'wall' | 'floor'; style?: string }
  /** Change the wall type of walls standing on their own ('' = standard). */
  | { op: 'styleWalls'; cells: { x: number; y: number; style: string }[] }
  /** Lay floor finishes ('' = back to the room's own floor). */
  | { op: 'setWindow'; x: number; y: number; glazed: boolean }
  | { op: 'paintFloor'; cells: { x: number; y: number; finish: string }[] }
  /** Rename a room or change its lights. */
  | { op: 'setRoom'; id: ID; patch: { name?: string; code?: string; lighting?: RoomLighting | null; wall?: string | null } }
  /** One time: the grounds' painted features become editable pieces. */
  | { op: 'initGrounds'; objects: NewObject[] }
  /** Cut a door into a wall (one or two tiles), take one out (back to wall), or change its kind. */
  | { op: 'addDoor'; x: number; y: number; kind?: Door['kind']; id?: ID; width?: 1 | 2 }
  /** Move a door to another wall (its style, lock and id go with it): one edit, one undo step. */
  | { op: 'moveDoor'; id: ID; x: number; y: number }
  | { op: 'removeDoor'; id: ID }
  | { op: 'restoreDoor'; door: Door }
  | { op: 'setDoorKind'; id: ID; kind: Door['kind'] }
  /**
   * Set a window into a wall (Library → Windows): one to three wall tiles along the wall, as wide as
   * its style where the wall allows. Its tiles become glass (walls you can see through).
   */
  | { op: 'addWindow'; x: number; y: number; kind?: WindowKind; id?: ID; width?: 1 | 2 | 3 }
  /** Move a window to another wall (style and id go with it). `exact`: put it back just as it was (undo). */
  | { op: 'moveWindow'; id: ID; x: number; y: number; exact?: FacilityWindow }
  | { op: 'removeWindow'; id: ID }
  | { op: 'restoreWindow'; window: FacilityWindow }
  | { op: 'setWindowKind'; id: ID; kind: WindowKind }
  /** Swap in a whole map (new blank map, loading a saved one; undo swaps back). `shift` moves the people standing in a rectangle (undoing a room move). */
  | { op: 'replace'; facility: Facility; label?: string; shift?: RoomShift }
  /** A ready-made layout set down on this map as one block (facility/placed.ts), moved, or taken up. */
  | { op: 'placeLayout'; layout: Facility; x: number; y: number; id: ID; name: string }
  | { op: 'moveLayout'; id: ID; dx: number; dy: number }
  | { op: 'removeLayout'; id: ID }
  /** Move a room with everything in it (walls, windows, doors to the outside, floors, furniture, lights, people). */
  | { op: 'moveRoom'; id: ID; dx: number; dy: number }
  /** Give a room new walls (outer rectangle, walls included): its contents stay put, doors and windows move with their wall. */
  | { op: 'resizeRoom'; id: ID; x: number; y: number; w: number; h: number }
  /** Draw a room or outdoor area from a template over open ground (outer rect, walls included). */
  | { op: 'buildRoom'; template: string; x: number; y: number; w: number; h: number; name?: string; furnish?: boolean; finish?: string; manualWalls?: boolean; wall?: string }
  /** Take a room down: back to the open ground around it (its furniture stays where it is). */
  | { op: 'removeRoom'; id: ID }
  /** Change a piece's settings (a special effect's timing, its label). */
  | { op: 'setObject'; id: ID; patch: { fx?: FxSettings | null; label?: string | null; flip?: boolean | null } }
  | { op: 'setAmbient'; ambient: 'day' | 'dusk' | 'night' | null }
  /** Eraser: walls, floors and doors back to bare ground (black on a black map) as one undo step. */
  | { op: 'erase'; cells: { x: number; y: number }[] }
  /** Undo of an erase: the tiles as they were, and any rooms, doors and windows it took away. */
  | { op: 'unerase'; cells: { x: number; y: number; tile: number; area: string; finish: string; wall?: string }[]; rooms: Room[]; doors: Door[]; windows?: FacilityWindow[] };

/** People standing inside this rectangle move by dx, dy (a room moved, with them in it). */
export interface RoomShift {
  x: number;
  y: number;
  w: number;
  h: number;
  dx: number;
  dy: number;
}

export interface EditResult {
  facility: Facility;
  inverse: FacilityEdit;
  summary: string;
  /** The object added, moved or restored. */
  object?: FacilityObject;
  /** Tiles whose walkability changed (for the engine to move anyone standing there). */
  tiles: { x: number; y: number }[];
  /** People to move along with a room. */
  shift?: RoomShift;
}

export class FacilityEditError extends Error {}

/** Pieces that lie flat on the floor: walkable, and allowed under other furniture. */
export const FLAT_OBJECT_TYPES = new Set<FacilityObjectType>(['rug', 'drain', 'ritual-circle', 'stage', 'light-panel', 'fx']);
/** Licensed sprites that lie flat (stone circles, spills, rugs). */
export const FLAT_PROPS = new Set(['st_circle', 'st_circle_ruin', 'oc_summoning_circle', 'sh_toxic', 'mn_rug', 'wb_348', 'wb_350', 'wb_351', 'wb_353', 'wb_354', 'wb_355', 'wb_356', 'wb_357', 'wb_358', 'wb_361', 'wbf_114', 'wbf_192', ...HALL_FLAT]);

/** Grounds pieces seen from above, lying flat (roofs, pads, courts, beds). */
export const FLAT_GROUNDS = new Set(['g:helipad', 'g:canopy', 'g:planter', 'g:marker', 'g:jetty', 'g:court', 'g:annex', 'g:utility', 'g:greenhouse', 'g:mast', 'g:stones', 'g:stonering', 'g:pebbles']);

export function isFlatObject(o: { type: FacilityObjectType; sprite?: string }): boolean {
  return FLAT_OBJECT_TYPES.has(o.type) || (o.type === 'prop' && (FLAT_PROPS.has(o.sprite ?? '') || !!o.sprite?.startsWith('ak_flat_'))) || (o.type === 'grounds' && FLAT_GROUNDS.has(o.sprite ?? ''));
}

const label = (t: string) => t.replace(/-/g, ' ');

/** What people do at a kind of furniture, and where they stand to do it. */
const USE: Partial<Record<FacilityObjectType, ActivityKind[]>> = {
  desk: ['work'],
  workstation: ['work'],
  console: ['work', 'observe'],
  'crt-bank': ['work', 'observe', 'patrol'],
  'monitor-desk': ['work'],
  'radar-console': ['work', 'patrol'],
  'security-desk': ['work', 'patrol'],
  'lab-bench': ['work', 'experiment'],
  'fume-hood': ['work', 'experiment'],
  'map-table': ['work', 'observe'],
  whiteboard: ['work', 'observe'],
  lectern: ['work', 'observe'],
  podium: ['work', 'observe'],
  'mic-stand': ['work'],
  altar: ['work', 'observe'],
  chair: ['rest', 'socialize'],
  'office-chair': ['rest', 'work'],
  armchair: ['rest', 'read'],
  sofa: ['rest', 'socialize'],
  bench: ['rest', 'socialize'],
  'seat-row': ['observe', 'rest'],
  bed: ['sleep', 'rest'],
  bunk: ['sleep', 'rest'],
  cot: ['sleep', 'rest'],
  bookshelf: ['read'],
  shelf: ['read'],
  'cafeteria-table': ['eat', 'socialize'],
  table: ['eat', 'socialize', 'work'],
  'picnic-table': ['eat', 'socialize'],
  'interview-table': ['work', 'socialize'],
  'medical-bed': ['treatment'],
  'medical-cart': ['treatment'],
  'sim-pod': ['experiment'],
  'memory-chair': ['experiment', 'treatment'],
  'specimen-tank': ['experiment', 'observe'],
  'ritual-circle': ['observe', 'socialize'],
  obelisk: ['observe'],
  'eye-banner': ['observe'],
  'hooded-statue': ['observe'],
  screen: ['observe'],
  'monitor-wall': ['observe', 'work'],
  barrier: ['patrol'],
  sandbags: ['patrol'],
  'weapon-locker': ['patrol'],
  'metal-detector': ['patrol'],
  vending: ['eat'],
  'water-cooler': ['socialize'],
  'mini-bar': ['eat', 'socialize'],
};

export function isWalkableTile(t: number): boolean {
  return t === TILE.FLOOR || t === TILE.HALL || t === TILE.DOOR;
}

function tileAt(floor: FacilityFloor, x: number, y: number): number {
  return x < 0 || y < 0 || x >= floor.width || y >= floor.height ? TILE.ROCK : floor.tiles[y * floor.width + x];
}

/** Default interaction spots: in front of the piece (below it on the map), facing it. */
export function defaultSpots(o: { type: FacilityObjectType; x: number; y: number; w: number; h: number; sprite?: string }): InteractionSpot[] {
  // North-facing operators sit in a separately editable chair, one tile south of the desk.
  if (o.sprite?.startsWith('ak_ops2_console_'))
    return [2, 7, 11].map(dx => ({ tile: { x: o.x + dx, y: o.y + o.h + 1 }, facing: 'up', activities: ['work'] }));
  if (o.sprite?.startsWith('ak_ops2_desk_') || o.sprite === 'ak_ops_desk' || o.sprite === 'ak_ops_dual_desk' || o.sprite === 'ak_ops_triple_desk')
    return [{ tile: { x: o.x + Math.floor(o.w / 2), y: o.y + o.h + 1 }, facing: 'up', activities: ['work'] }];
  if (o.sprite === 'ak_ops_console')
    return [0, 2, 4].filter(dx => dx < o.w).map(dx => ({ tile: { x: o.x + dx, y: o.y + o.h + 1 }, facing: 'up', activities: ['work'] }));
  const acts = USE[o.type];
  if (!acts) return [];
  if (o.type === 'ritual-circle') {
    // Stand around the circle.
    const cx = o.x + Math.floor(o.w / 2);
    const cy = o.y + Math.floor(o.h / 2);
    return [
      { tile: { x: cx, y: o.y }, facing: 'down', activities: acts },
      { tile: { x: cx, y: o.y + o.h - 1 }, facing: 'up', activities: acts },
      { tile: { x: o.x, y: cy }, facing: 'right', activities: acts },
      { tile: { x: o.x + o.w - 1, y: cy }, facing: 'left', activities: acts },
    ];
  }
  const n = Math.max(1, Math.min(4, Math.floor(o.w / 2)));
  const out: InteractionSpot[] = [];
  for (let i = 0; i < n; i++) {
    const x = o.w === 1 ? o.x : o.x + Math.round(((i + 0.5) * o.w) / n - 0.5);
    out.push({ tile: { x, y: o.y + o.h }, facing: 'up' as Facing, activities: acts });
  }
  if (o.type === 'cafeteria-table' || o.type === 'picnic-table' || o.type === 'interview-table') {
    for (let i = 0; i < n; i++) out.push({ tile: { x: out[i].tile.x, y: o.y - 1 }, facing: 'down', activities: acts });
  }
  return out;
}

function solidAt(facility: Facility, floor: FacilityFloor, ignoreId?: string): Uint8Array {
  const grid = new Uint8Array(floor.width * floor.height);
  for (let i = 0; i < grid.length; i++) grid[i] = isWalkableTile(floor.tiles[i]) ? 1 : 0;
  for (const o of facility.objects) {
    if (o.id === ignoreId || !o.blocking || o.floorId !== floor.id) continue;
    for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) if (x >= 0 && y >= 0 && x < floor.width && y < floor.height) grid[y * floor.width + x] = 0;
  }
  return grid;
}

/** Are all open tiles still reachable from each other? */
/** How many separate walkable regions there are (rooms without doors are regions of their own). */
function regions(open: Uint8Array, w: number): number {
  const seen = new Uint8Array(open.length);
  let n = 0;
  const stack: number[] = [];
  for (let s = 0; s < open.length; s++) {
    if (!open[s] || seen[s]) continue;
    n++;
    seen[s] = 1;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % w;
      for (const j of [i - 1, i + 1, i - w, i + w]) {
        if (j < 0 || j >= open.length || seen[j] || !open[j]) continue;
        if ((j === i - 1 && x === 0) || (j === i + 1 && x === w - 1)) continue;
        seen[j] = 1;
        stack.push(j);
      }
    }
  }
  return n;
}

function connected(open: Uint8Array, w: number): boolean {
  let start = -1;
  let total = 0;
  for (let i = 0; i < open.length; i++)
    if (open[i]) {
      total++;
      if (start < 0) start = i;
    }
  if (start < 0) return true;
  const seen = new Uint8Array(open.length);
  const stack = [start];
  seen[start] = 1;
  let count = 0;
  while (stack.length) {
    const i = stack.pop()!;
    count++;
    const x = i % w;
    for (const j of [i - 1, i + 1, i - w, i + w]) {
      if (j < 0 || j >= open.length || seen[j] || !open[j]) continue;
      if ((j === i - 1 && x === 0) || (j === i + 1 && x === w - 1)) continue;
      seen[j] = 1;
      stack.push(j);
    }
  }
  return count === total;
}

/** Why an object cannot go here, or null when it can. */
/** Is this tile outside the building and its yards (the open grounds)? */
export function onGrounds(floor: FacilityFloor, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= floor.width || y >= floor.height) return true;
  const i = y * floor.width + x;
  const t = floor.tiles[i];
  return !floor.areas[i] && t !== TILE.WALL && t !== TILE.GLASS && t !== TILE.DOOR && !isPaintedRock(floor, i);
}

/** Where pieces may stand outside: within the perimeter fence. */
const GROUNDS_RECT = { x: -45, y: -35, w: 214, h: 148 };

function groundsProblem(facility: Facility, o: { type: FacilityObjectType; x: number; y: number; w: number; h: number; sprite?: string }, ignoreId?: string): string | null {
  const floor = facility.floors[0];
  const g = GROUNDS_RECT;
  if (o.x < g.x || o.y < g.y || o.x + o.w > g.x + g.w || o.y + o.h > g.y + g.h) return 'Outside the perimeter fence';
  for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) if (!onGrounds(floor, x, y)) return 'Keep it outside, or inside one room';
  // Pieces may stand together or overlap (clusters of trees).
  void ignoreId;
  return null;
}

export function placementProblem(facility: Facility, o: { type: FacilityObjectType; x: number; y: number; w: number; h: number; blocking?: boolean; sprite?: string; variant?: number }, ignoreId?: string): string | null {
  const floor = facility.floors[0];
  if (!Number.isInteger(o.x) || !Number.isInteger(o.y) || o.w < 1 || o.h < 1 || o.w > (o.type === 'grounds' ? 64 : 24) || o.h > (o.type === 'grounds' ? 32 : 24)) return 'Invalid position or size';
  if (o.sprite === CAMERA_SPRITE && o.variant) {
    return o.w === 1 && o.h === 1 && cameraFaces(floor,o.x,o.y).includes(o.variant) ? null : 'Aim at the room side of a wall';
  }
  // Out on the grounds: anywhere inside the fence that is not the building.
  if (onGrounds(floor, o.x, o.y)) return groundsProblem(facility, o, ignoreId);
  if (o.x < 0 || o.y < 0 || o.x + o.w > floor.width || o.y + o.h > floor.height) return 'Outside the facility';
  const flat = isFlatObject(o);
  const blocking = o.blocking ?? !flat;
  let area: string | null = null;
  const doorTiles = new Set<number>();
  for (const d of facility.doors) for (const t of d.tiles) doorTiles.add(t.y * floor.width + t.x);
  for (let y = o.y; y < o.y + o.h; y++)
    for (let x = o.x; x < o.x + o.w; x++) {
      const i = y * floor.width + x;
      const t = floor.tiles[i];
      if (t === TILE.DOOR || doorTiles.has(i)) return 'Doorways must stay clear';
      // A painted map's walls: its wall pieces stand there (and can be put back there). Nobody
      // walks there, so nothing set there can be in anyone's way.
      if (isPaintedRock(floor, i)) continue;
      if (t !== TILE.FLOOR && t !== TILE.HALL) return 'Furniture needs floor to stand on';
      // The black of an open map is nothing yet (lay a floor first); effects may float there.
      if (o.type !== 'fx' && isVoidTile(facility, floor, i)) return 'Furniture needs floor to stand on';
      if (area === null) area = floor.areas[i];
      else if (floor.areas[i] !== area) return 'Keep it inside one room';
    }
  if (flat) return null;
  // Pieces may stand together or overlap (clusters of trees, a lamp on a desk).
  if (!blocking) return null;
  // Keep the tile on each side of every door free, so doors stay usable.
  for (const d of facility.doors)
    for (const t of d.tiles)
      for (const [dx, dy] of [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ])
        if (t.x + dx >= o.x && t.x + dx < o.x + o.w && t.y + dy >= o.y && t.y + dy < o.y + o.h) return 'Too close to a door';
  // Never split a walkable area in two. (Compared with before: on a map you build, rooms without a
  // door yet are already areas of their own, and that must not stop furniture going in them.)
  const open = solidAt(facility, floor, ignoreId);
  const before = regions(open, floor.width);
  for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) open[y * floor.width + x] = 0;
  if (regions(open, floor.width) > before) return 'That would cut part of the facility off';
  return null;
}

function finishObject(facility: Facility, base: Omit<FacilityObject, 'spots' | 'roomId'> & { spots?: InteractionSpot[] }): FacilityObject {
  const floor = facility.floors[0];
  if (onGrounds(floor, base.x, base.y)) return { ...base, roomId: GROUNDS, blocking: false, spots: [] };
  if (base.sprite === CAMERA_SPRITE && base.variant && CAMERA_FACES[base.variant]) {
    const [dx,dy] = CAMERA_FACES[base.variant];
    return { ...base, roomId: floor.areas[(base.y+dy)*floor.width+base.x+dx], blocking: false, spots: [] };
  }
  let roomId = floor.areas[base.y * floor.width + base.x];
  // On a painted map's wall: the room it was in, or the room it stands against.
  if (!roomId && isPaintedRock(floor, base.y * floor.width + base.x)) {
    const was = (base as { roomId?: string }).roomId;
    roomId = (was && facility.rooms.some((r) => r.id === was && !r.outdoor) ? was : roomBeside(facility, base)) ?? '';
  }
  const open = solidAt(facility, floor, base.id);
  for (let y = base.y; y < base.y + base.h; y++) for (let x = base.x; x < base.x + base.w; x++) if (base.blocking) open[y * floor.width + x] = 0;
  const spots = (base.spots ?? defaultSpots(base)).filter((s) => {
    const { x, y } = s.tile;
    const inside = x >= base.x && x < base.x + base.w && y >= base.y && y < base.y + base.h;
    return x >= 0 && y >= 0 && x < floor.width && y < floor.height && (inside ? !base.blocking : open[y * floor.width + x] === 1) && tileAt(floor, x, y) !== TILE.DOOR;
  });
  return { ...base, roomId, spots };
}

/** The indoor room nearest a piece (by the gap between the piece and the room's bounds). */
function roomBeside(facility: Facility, o: { x: number; y: number; w: number; h: number }): string | undefined {
  let best: string | undefined;
  let bestGap = Infinity;
  for (const r of facility.rooms) {
    if (r.outdoor) continue;
    const b = r.bounds;
    const gx = Math.max(0, b.x - (o.x + o.w), o.x - (b.x + b.w));
    const gy = Math.max(0, b.y - (o.y + o.h), o.y - (b.y + b.h));
    const gap = gx + gy;
    if (gap < bestGap) {
      bestGap = gap;
      best = r.id;
    }
  }
  return best;
}

let counter = 0;
const freshId = () => `obj-${Date.now().toString(36)}-${(counter++).toString(36)}`;

/** Apply one edit. Throws FacilityEditError with a reason a person can read. */
/**
 * Apply one edit. Windows are kept true to their walls afterwards: one whose glass is gone (a wall
 * opened, a room taken down) goes with it.
 */
export function applyFacilityEdit(facility: Facility, e: FacilityEdit): EditResult {
  const r = applyEdit(facility, e);
  return { ...r, facility: keepWindowsTrue(r.facility) };
}

/** Windows whose tiles are all still glass (the rest are dropped). */
function keepWindowsTrue(f: Facility): Facility {
  if (!f.windows?.length) return f;
  const fl = f.floors[0];
  const ok = f.windows.filter((w) => w.tiles.every((t) => t.x >= 0 && t.y >= 0 && t.x < fl.width && t.y < fl.height && fl.tiles[t.y * fl.width + t.x] === TILE.GLASS));
  return ok.length === f.windows.length ? f : { ...f, windows: ok };
}

/**
 * Where a window fits round wall tile (x, y): which way the wall runs there and the tiles it takes
 * (as many of `want` as the wall allows, centred on the tile where it can be), or why not.
 */
function windowFit(facility: Facility, x: number, y: number, want: number, ignore?: ID): { orientation: FacilityWindow['orientation']; tiles: Vec2[] } | string {
  const floor = facility.floors[0];
  const W = floor.width;
  const at = (xx: number, yy: number) => (xx < 0 || yy < 0 || xx >= W || yy >= floor.height ? -1 : yy * W + xx);
  const t = (i: number) => (i < 0 ? TILE.ROCK : floor.tiles[i]);
  const open = (i: number) => (t(i) === TILE.FLOOR || t(i) === TILE.HALL) && !!floor.areas[i];
  const solid = (i: number) => t(i) === TILE.WALL || t(i) === TILE.GLASS || t(i) === TILE.DOOR;
  // Along a wall running across (floor above or below it, wall either side) or down it.
  const across = (xx: number, yy: number) => (open(at(xx, yy - 1)) || open(at(xx, yy + 1))) && !solid(at(xx, yy - 1)) && !solid(at(xx, yy + 1)) && solid(at(xx - 1, yy)) && solid(at(xx + 1, yy));
  const down = (xx: number, yy: number) => (open(at(xx - 1, yy)) || open(at(xx + 1, yy))) && !solid(at(xx - 1, yy)) && !solid(at(xx + 1, yy)) && solid(at(xx, yy - 1)) && solid(at(xx, yy + 1));
  const taken = (xx: number, yy: number) => (facility.windows ?? []).some((w) => w.id !== ignore && w.tiles.some((p) => p.x === xx && p.y === yy));
  const i0 = at(x, y);
  if (t(i0) === TILE.GLASS) return taken(x, y) ? 'There is already a window here' : 'That is glass already';
  if (t(i0) !== TILE.WALL) return 'Windows go in walls: drag it onto a wall';
  const orientation = across(x, y) ? 'horizontal' : down(x, y) ? 'vertical' : null;
  if (!orientation) return 'Windows go along a wall, not at a corner or the end of one';
  const [dx, dy] = orientation === 'horizontal' ? [1, 0] : [0, 1];
  const fits = (xx: number, yy: number) => t(at(xx, yy)) === TILE.WALL && (orientation === 'horizontal' ? across(xx, yy) : down(xx, yy)) && !taken(xx, yy);
  for (let n = Math.max(1, Math.min(3, want)); n >= 1; n--) {
    // The run of n tiles holding (x, y): centred on it first.
    const starts = Array.from({ length: n }, (_, k) => -k).sort((p, q) => Math.abs(p + (n - 1) / 2) - Math.abs(q + (n - 1) / 2));
    for (const a of starts) {
      const tiles = Array.from({ length: n }, (_, k) => ({ x: x + (a + k) * dx, y: y + (a + k) * dy }));
      if (tiles.every((p) => fits(p.x, p.y))) return { orientation, tiles };
    }
  }
  return 'Windows go along a wall, not at a corner or the end of one';
}

function applyEdit(facility: Facility, e: FacilityEdit): EditResult {
  const floor = facility.floors[0];
  const next = (objects: FacilityObject[], fl: FacilityFloor = floor): Facility => ({ ...facility, floors: [fl, ...facility.floors.slice(1)], objects, rev: (facility.rev ?? 0) + 1, edited: true });
  const fail = (m: string): never => {
    throw new FacilityEditError(m);
  };
  switch (e.op) {
    case 'add': {
      const n = e.object;
      const blocking = n.blocking ?? !isFlatObject(n);
      const why = placementProblem(facility, { ...n, blocking });
      if (why) fail(why);
      const id = n.id && !facility.objects.some((o) => o.id === n.id) ? n.id : freshId();
      const obj = finishObject(facility, { id, floorId: floor.id, type: n.type, x: n.x, y: n.y, w: n.w, h: n.h, blocking, variant: n.variant, sprite: n.sprite, label: n.label, ...(n.flip ? { flip: true } : {}), ...(n.fx ? { fx: n.fx } : {}) });
      return { facility: next([...facility.objects, obj]), inverse: { op: 'remove', id }, summary: `Placed ${obj.label ?? label(obj.type)}`, object: obj, tiles: [] };
    }
    case 'addDoor': {
      const at = (x: number, y: number) => (x < 0 || y < 0 || x >= floor.width || y >= floor.height ? -1 : y * floor.width + x);
      const open = (i: number) => i >= 0 && (floor.tiles[i] === TILE.FLOOR || floor.tiles[i] === TILE.HALL) && !!floor.areas[i];
      const i0 = at(e.x, e.y);
      if (i0 < 0 || floor.tiles[i0] !== TILE.WALL) fail('Doors go in walls: tap a wall');
      // Which way does it face: floor above and below, or left and right?
      let orientation: Door['orientation'] | null = null;
      if (open(at(e.x, e.y - 1)) && open(at(e.x, e.y + 1))) orientation = 'horizontal';
      else if (open(at(e.x - 1, e.y)) && open(at(e.x + 1, e.y))) orientation = 'vertical';
      if (!orientation) fail('A door needs floor on both sides of the wall');
      const sideA = orientation === 'horizontal' ? floor.areas[at(e.x, e.y - 1)] : floor.areas[at(e.x - 1, e.y)];
      const sideB = orientation === 'horizontal' ? floor.areas[at(e.x, e.y + 1)] : floor.areas[at(e.x + 1, e.y)];
      if (sideA === sideB) fail('Both sides are the same room');
      if (facility.doors.some((d) => d.tiles.some((t) => Math.abs(t.x - e.x) + Math.abs(t.y - e.y) <= 1))) fail('There is already a door here');
      if (e.kind && !DOOR_STYLES.some((s) => s.id === e.kind)) fail('No such door');
      // Two tiles wide (a pair, or a wide door) where the wall allows it: the next wall tile along,
      // or else the one before; one tile for a single door.
      const tiles = [{ x: e.x, y: e.y }];
      const wide = e.width ?? (e.kind ? (DOOR_STYLES.find((s) => s.id === e.kind)?.w ?? 2) : 2);
      const fits = (nx: number, ny: number) => {
        const j = at(nx, ny);
        const twin = orientation === 'horizontal' ? [at(nx, ny - 1), at(nx, ny + 1)] : [at(nx - 1, ny), at(nx + 1, ny)];
        return j >= 0 && floor.tiles[j] === TILE.WALL && floor.areas[twin[0]] === sideA && floor.areas[twin[1]] === sideB && open(twin[0]) && open(twin[1]) && !facility.doors.some((d) => d.tiles.some((t) => Math.abs(t.x - nx) + Math.abs(t.y - ny) <= 1));
      };
      if (wide > 1) {
        const [ax, ay] = orientation === 'horizontal' ? [e.x + 1, e.y] : [e.x, e.y + 1];
        const [bx, by] = orientation === 'horizontal' ? [e.x - 1, e.y] : [e.x, e.y - 1];
        if (fits(ax, ay)) tiles.push({ x: ax, y: ay });
        else if (fits(bx, by)) tiles.unshift({ x: bx, y: by });
      }
      for (const t of tiles)
        if (facility.objects.some((o) => o.blocking && o.roomId !== GROUNDS && [[0, -1], [0, 1], [-1, 0], [1, 0]].some(([dx, dy]) => t.x + dx >= o.x && t.x + dx < o.x + o.w && t.y + dy >= o.y && t.y + dy < o.y + o.h)))
          fail('Furniture is in the way of the doorway');
      const id = e.id ?? `door-${Date.now().toString(36)}`;
      const t2 = [...floor.tiles];
      const a2 = [...floor.areas];
      for (const t of tiles) {
        t2[at(t.x, t.y)] = TILE.DOOR;
        a2[at(t.x, t.y)] = id;
      }
      const acc = (a: string) => facility.rooms.find((r) => r.id === a)?.accessLevel ?? 0;
      const door: Door = { id, floorId: floor.id, tiles, orientation: orientation!, areaA: sideA, areaB: sideB, locked: false, accessLevel: Math.max(acc(sideA), acc(sideB)) as Door['accessLevel'], kind: e.kind ?? 'standard' };
      return { facility: { ...next(facility.objects, { ...floor, tiles: t2, areas: a2 }), doors: [...facility.doors, door] }, inverse: { op: 'removeDoor', id }, summary: 'Added a door', tiles: [] };
    }
    case 'removeDoor': {
      const d = facility.doors.find((x) => x.id === e.id) ?? fail('No such door');
      const t2 = [...floor.tiles];
      const a2 = [...floor.areas];
      for (const t of d.tiles) {
        t2[t.y * floor.width + t.x] = TILE.WALL;
        a2[t.y * floor.width + t.x] = '';
      }
      // On the built-in facility a door may not shut a room off. On a map you build, rooms may be
      // closed (you add the doors you want).
      if (facility.site !== 'open') {
        const shut = solidAt({ ...facility, doors: facility.doors.filter((x) => x.id !== d.id) }, { ...floor, tiles: t2, areas: a2 });
        if (!connected(shut, floor.width)) fail('That would shut a room off: add another door first');
      }
      return { facility: { ...next(facility.objects, { ...floor, tiles: t2, areas: a2 }), doors: facility.doors.filter((x) => x.id !== d.id) }, inverse: { op: 'restoreDoor', door: d }, summary: 'Removed a door', tiles: d.tiles };
    }
    case 'restoreDoor': {
      const d = e.door;
      if (facility.doors.some((x) => x.id === d.id)) fail('That door is already there');
      const t2 = [...floor.tiles];
      const a2 = [...floor.areas];
      for (const t of d.tiles) {
        const i = t.y * floor.width + t.x;
        if (t2[i] !== TILE.WALL) fail('The wall there has changed');
        t2[i] = TILE.DOOR;
        a2[i] = d.id;
      }
      return { facility: { ...next(facility.objects, { ...floor, tiles: t2, areas: a2 }), doors: [...facility.doors, d] }, inverse: { op: 'removeDoor', id: d.id }, summary: 'Put a door back', tiles: [] };
    }
    case 'moveDoor': {
      const d = facility.doors.find((x) => x.id === e.id) ?? fail('No such door');
      if (d.tiles.some((t) => t.x === e.x && t.y === e.y)) fail('The door is already there');
      // Take it out (back to wall), then put it in again at the new place, the same width.
      const t2 = [...floor.tiles];
      const a2 = [...floor.areas];
      for (const t of d.tiles) {
        t2[t.y * floor.width + t.x] = TILE.WALL;
        a2[t.y * floor.width + t.x] = '';
      }
      const without: Facility = { ...facility, floors: [{ ...floor, tiles: t2, areas: a2 }, ...facility.floors.slice(1)], doors: facility.doors.filter((x) => x.id !== d.id) };
      const put = applyFacilityEdit(without, { op: 'addDoor', x: e.x, y: e.y, kind: d.kind, id: d.id, width: d.tiles.length > 1 ? 2 : 1 });
      const moved = put.facility.doors.find((x) => x.id === d.id)!;
      const doors = put.facility.doors.map((x) => (x.id === d.id ? { ...moved, locked: d.locked } : x));
      const nf = { ...put.facility, doors, rev: (facility.rev ?? 0) + 1 };
      if (facility.site !== 'open' && !connected(solidAt(nf, nf.floors[0]), floor.width)) fail('That would shut a room off');
      return { facility: nf, inverse: { op: 'replace', facility, label: 'the door' }, summary: 'Moved a door', tiles: [...d.tiles, ...moved.tiles] };
    }
    case 'setDoorKind': {
      if (!DOOR_STYLES.some((s) => s.id === e.kind)) fail('No such door');
      const d = facility.doors.find((x) => x.id === e.id) ?? fail('No such door');
      return { facility: { ...next(facility.objects), doors: facility.doors.map((x) => (x.id === d.id ? { ...x, kind: e.kind } : x)) }, inverse: { op: 'setDoorKind', id: d.id, kind: d.kind }, summary: `Door changed to ${DOOR_STYLES.find((s) => s.id === e.kind)?.name ?? e.kind}`, tiles: [] };
    }
    case 'addWindow': {
      if (e.kind && !WINDOW_STYLES.some((st) => st.id === e.kind)) fail('No such window');
      const kind = e.kind ?? 'lab-window';
      if (e.id && (facility.windows ?? []).some((w) => w.id === e.id)) fail('That window is already in');
      const fit = windowFit(facility, e.x, e.y, e.width ?? WINDOW_STYLES.find((st) => st.id === kind)?.w ?? 1);
      if (typeof fit === 'string') fail(fit);
      const { orientation, tiles: at } = fit as Exclude<typeof fit, string>;
      const tiles = [...floor.tiles];
      for (const p of at) tiles[p.y * floor.width + p.x] = TILE.GLASS;
      const win: FacilityWindow = { id: e.id ?? freshId().replace('obj-', 'window-'), floorId: floor.id, tiles: at, orientation, kind };
      return { facility: { ...next(facility.objects, { ...floor, tiles }), windows: [...(facility.windows ?? []), win] }, inverse: { op: 'removeWindow', id: win.id }, summary: `Added a ${WINDOW_STYLES.find((st) => st.id === kind)?.name.toLowerCase() ?? 'window'}`, tiles: [] };
    }
    case 'removeWindow': {
      const w = (facility.windows ?? []).find((x) => x.id === e.id) ?? fail('No such window');
      const tiles = [...floor.tiles];
      for (const p of w.tiles) if (tiles[p.y * floor.width + p.x] === TILE.GLASS) tiles[p.y * floor.width + p.x] = TILE.WALL;
      return { facility: { ...next(facility.objects, { ...floor, tiles }), windows: (facility.windows ?? []).filter((x) => x.id !== w.id) }, inverse: { op: 'restoreWindow', window: w }, summary: 'Took a window out', tiles: [] };
    }
    case 'restoreWindow': {
      const w = e.window;
      if ((facility.windows ?? []).some((x) => x.id === w.id)) fail('That window is already in');
      const tiles = [...floor.tiles];
      for (const p of w.tiles) {
        const i = p.y * floor.width + p.x;
        if (p.x < 0 || p.y < 0 || p.x >= floor.width || p.y >= floor.height || tiles[i] !== TILE.WALL) fail('The wall there has changed');
        tiles[i] = TILE.GLASS;
      }
      return { facility: { ...next(facility.objects, { ...floor, tiles }), windows: [...(facility.windows ?? []), w] }, inverse: { op: 'removeWindow', id: w.id }, summary: 'Put a window back', tiles: [] };
    }
    case 'moveWindow': {
      const w = (facility.windows ?? []).find((x) => x.id === e.id) ?? fail('No such window');
      const tiles = [...floor.tiles];
      for (const p of w.tiles) tiles[p.y * floor.width + p.x] = TILE.WALL;
      const without: Facility = { ...facility, floors: [{ ...floor, tiles }, ...facility.floors.slice(1)], windows: (facility.windows ?? []).filter((x) => x.id !== w.id) };
      const put = e.exact ? applyEdit(without, { op: 'restoreWindow', window: { ...e.exact, id: w.id, kind: w.kind } }) : applyEdit(without, { op: 'addWindow', x: e.x, y: e.y, kind: w.kind, id: w.id });
      return { facility: { ...put.facility, rev: (facility.rev ?? 0) + 1 }, inverse: { op: 'moveWindow', id: w.id, x: w.tiles[0].x, y: w.tiles[0].y, exact: w }, summary: 'Moved a window', tiles: [] };
    }
    case 'setWindowKind': {
      if (!WINDOW_STYLES.some((st) => st.id === e.kind)) fail('No such window');
      const w = (facility.windows ?? []).find((x) => x.id === e.id) ?? fail('No such window');
      return { facility: { ...next(facility.objects), windows: (facility.windows ?? []).map((x) => (x.id === w.id ? { ...x, kind: e.kind } : x)) }, inverse: { op: 'setWindowKind', id: w.id, kind: w.kind }, summary: `Window changed to ${WINDOW_STYLES.find((st) => st.id === e.kind)?.name ?? e.kind}`, tiles: [] };
    }
    case 'replace': {
      const f = e.facility;
      if (!f?.floors?.[0]?.tiles?.length || !Array.isArray(f.rooms) || !Array.isArray(f.objects)) fail('That map is damaged');
      // (A hall from the Obsidian pack gets its revisions: floor behind the art closed, the podium's place.)
      return { facility: { ...reviseMaps(reviseHall(grownOpenMap(f))), rev: Math.max(facility.rev ?? 0, f.rev ?? 0) + 1 }, inverse: { op: 'replace', facility, label: 'previous map' }, summary: e.shift ? `Put back ${e.label ?? 'the room'}` : `Loaded ${e.label ?? 'a map'}`, tiles: [], ...(e.shift ? { shift: e.shift } : {}) };
    }
    case 'placeLayout': {
      // (The layout with its revisions, as it would be if opened on its own.)
      const src = reviseMaps(reviseHall(e.layout));
      const nf = placeLayout(facility, src, e.x, e.y, e.id, e.name, fail);
      const l = nf.layouts!.find((x) => x.id === e.id)!;
      const tiles: { x: number; y: number }[] = [];
      for (let y = l.y; y < l.y + l.h; y++) for (let x = l.x; x < l.x + l.w; x++) tiles.push({ x, y });
      return { facility: nf, inverse: { op: 'removeLayout', id: e.id }, summary: `Placed ${e.name}`, tiles };
    }
    case 'moveLayout': {
      const l = (facility.layouts ?? []).find((x) => x.id === e.id) ?? fail('No such layout');
      const nf = moveLayout(facility, e.id, e.dx, e.dy, fail);
      return { facility: nf, inverse: { op: 'moveLayout', id: e.id, dx: -e.dx, dy: -e.dy }, summary: `Moved ${l.name}`, tiles: [], shift: { x: l.x, y: l.y, w: l.w, h: l.h, dx: e.dx, dy: e.dy } };
    }
    case 'removeLayout': {
      const l = (facility.layouts ?? []).find((x) => x.id === e.id) ?? fail('No such layout');
      const tiles: { x: number; y: number }[] = [];
      for (let y = l.y; y < l.y + l.h; y++) for (let x = l.x; x < l.x + l.w; x++) tiles.push({ x, y });
      return { facility: removeLayout(facility, e.id, fail), inverse: { op: 'replace', facility, label: l.name }, summary: `Took up ${l.name}`, tiles };
    }
    case 'moveRoom': {
      if (!Number.isInteger(e.dx) || !Number.isInteger(e.dy) || (!e.dx && !e.dy)) fail('It is already there');
      const r = facility.rooms.find((x) => x.id === e.id) ?? fail('No such room');
      const b = r.bounds;
      return reshapeRoom(facility, r, { x: b.x - 1 + e.dx, y: b.y - 1 + e.dy, w: b.w + 2, h: b.h + 2 }, e.dx, e.dy, fail);
    }
    case 'resizeRoom': {
      const r = facility.rooms.find((x) => x.id === e.id) ?? fail('No such room');
      if (![e.x, e.y, e.w, e.h].every(Number.isInteger)) fail('Rooms sit on whole tiles');
      return reshapeRoom(facility, r, { x: e.x, y: e.y, w: e.w, h: e.h }, 0, 0, fail);
    }
    case 'buildRoom':
      return buildRoom(facility, e, fail);
    case 'removeRoom':
      return removeRoom(facility, e.id, fail);
    case 'erase': {
      if (facility.site !== 'open') fail('The eraser works on maps you build');
      const W = floor.width;
      const H = floor.height;
      const want = new Set<number>();
      for (const c of e.cells) if (Number.isInteger(c.x) && Number.isInteger(c.y) && c.x >= 0 && c.y >= 0 && c.x < W && c.y < H) want.add(c.y * W + c.x);
      // A door goes as a whole.
      const doorsOut = facility.doors.filter((d) => d.tiles.some((t) => want.has(t.y * W + t.x)));
      for (const d of doorsOut) for (const t of d.tiles) want.add(t.y * W + t.x);
      const tiles = [...floor.tiles];
      const areas = [...floor.areas];
      const fin = floor.finish ? [...floor.finish] : new Array<string>(W * H).fill('');
      const before: { x: number; y: number; tile: number; area: string; finish: string; wall?: string }[] = [];
      // A window touched by the eraser comes out whole: the glass it leaves behind is wall again.
      const windowsOut = (facility.windows ?? []).filter((w) => w.tiles.some((t) => want.has(t.y * W + t.x)));
      for (const w of windowsOut)
        for (const t of w.tiles) {
          const i = t.y * W + t.x;
          if (want.has(i) || tiles[i] !== TILE.GLASS) continue;
          before.push({ x: t.x, y: t.y, tile: TILE.GLASS, area: areas[i], finish: fin[i] ?? '', ...(floor.walls?.[i] ? { wall: floor.walls[i] } : {}) });
          tiles[i] = TILE.WALL;
        }
      for (const i of want) {
        const bare = tiles[i] === TILE.FLOOR && areas[i] === OPEN_GROUND && (fin[i] === '' || (fin[i] === 'void' && facility.ground === 'void'));
        if (bare) continue;
        const wall = floor.walls?.[i];
        before.push({ x: i % W, y: Math.floor(i / W), tile: tiles[i], area: areas[i], finish: fin[i] ?? '', ...(wall ? { wall } : {}) });
        tiles[i] = TILE.FLOOR;
        areas[i] = OPEN_GROUND;
        fin[i] = '';
      }
      if (!before.some((b) => want.has(b.y * W + b.x))) fail('Nothing to erase there');
      // Rooms with nothing left of them go too.
      const left = new Set(areas);
      const roomsOut = facility.rooms.filter((r) => r.id !== OPEN_GROUND && !r.outdoor && !left.has(r.id) && before.some((b) => b.area === r.id));
      const gone = new Set(roomsOut.map((r) => r.id));
      return {
        facility: {
          ...next(facility.objects, { ...floor, tiles, areas, finish: fin }),
          rooms: facility.rooms.filter((r) => !gone.has(r.id)),
          doors: facility.doors.filter((d) => !doorsOut.includes(d)),
          ...(windowsOut.length ? { windows: (facility.windows ?? []).filter((w) => !windowsOut.includes(w)) } : {}),
        },
        inverse: { op: 'unerase', cells: before, rooms: roomsOut, doors: doorsOut, ...(windowsOut.length ? { windows: windowsOut } : {}) },
        summary: `Erased ${before.length} tile${before.length === 1 ? '' : 's'}`,
        tiles: before.map((b) => ({ x: b.x, y: b.y })),
      };
    }
    case 'unerase': {
      const W = floor.width;
      const tiles = [...floor.tiles];
      const areas = [...floor.areas];
      const fin = floor.finish ? [...floor.finish] : new Array<string>(W * floor.height).fill('');
      const walls = floor.walls || e.cells.some((c) => c.wall) ? [...(floor.walls ?? new Array<string>(W * floor.height).fill(''))] : undefined;
      for (const c of e.cells) {
        const i = c.y * W + c.x;
        if (i < 0 || i >= tiles.length) continue;
        tiles[i] = c.tile;
        areas[i] = c.area;
        fin[i] = c.finish;
        if (walls) walls[i] = c.wall ?? '';
      }
      const have = new Set(facility.rooms.map((r) => r.id));
      const haveDoor = new Set(facility.doors.map((d) => d.id));
      const haveWindow = new Set((facility.windows ?? []).map((w) => w.id));
      return {
        facility: {
          ...next(facility.objects, { ...floor, tiles, areas, finish: fin, ...(walls ? { walls } : {}) }),
          rooms: [...facility.rooms, ...e.rooms.filter((r) => !have.has(r.id))],
          doors: [...facility.doors, ...e.doors.filter((d) => !haveDoor.has(d.id))],
          ...(e.windows?.length || facility.windows ? { windows: [...(facility.windows ?? []), ...(e.windows ?? []).filter((w) => !haveWindow.has(w.id))] } : {}),
        },
        inverse: { op: 'erase', cells: e.cells.map((c) => ({ x: c.x, y: c.y })) },
        summary: 'Put back what was erased',
        tiles: [],
      };
    }
    case 'setObject': {
      const o = facility.objects.find((x) => x.id === e.id) ?? fail('No such piece');
      const next = { ...o };
      if (e.patch.fx !== undefined) {
        if (e.patch.fx) next.fx = { ...e.patch.fx, every: e.patch.fx.every === undefined ? undefined : Math.max(1, Math.min(3600, e.patch.fx.every)) };
        else delete next.fx;
      }
      if (e.patch.label !== undefined) {
        if (e.patch.label) next.label = e.patch.label.slice(0, 40);
        else delete next.label;
      }
      if (e.patch.flip !== undefined) {
        if (e.patch.flip) next.flip = true;
        else delete next.flip;
      }
      return {
        facility: { ...facility, objects: facility.objects.map((x) => (x.id === o.id ? next : x)), rev: (facility.rev ?? 0) + 1, edited: true },
        inverse: { op: 'setObject', id: o.id, patch: { fx: o.fx ?? null, label: o.label ?? null, flip: o.flip ?? null } },
        summary: `Changed ${o.label ?? label(o.type)}`,
        object: next,
        tiles: [],
      };
    }
    case 'setAmbient': {
      const was = facility.ambient ?? null;
      const nf: Facility = { ...facility, rev: (facility.rev ?? 0) + 1, edited: true };
      if (e.ambient) nf.ambient = e.ambient;
      else delete nf.ambient;
      return { facility: nf, inverse: { op: 'setAmbient', ambient: was }, summary: e.ambient ? `The map stays ${e.ambient}` : 'The map follows the clock', tiles: [] };
    }
    case 'initGrounds': {
      if (facility.groundsInit) fail('The grounds are already set up');
      const made: FacilityObject[] = e.objects.map((n, i) => {
        const inside = !onGrounds(floor, n.x, n.y);
        return {
          id: n.id ?? `g-${i}`,
          floorId: floor.id,
          roomId: inside ? floor.areas[n.y * floor.width + n.x] : GROUNDS,
          type: n.type,
          x: n.x,
          y: n.y,
          w: n.w,
          h: n.h,
          blocking: false,
          spots: [],
          variant: n.variant,
          sprite: n.sprite,
          label: n.label,
          ...(n.flip ? { flip: true } : {}),
        };
      });
      return { facility: { ...next([...facility.objects, ...made]), groundsInit: 1 }, inverse: { op: 'initGrounds', objects: [] }, summary: `Set up ${made.length} pieces on the grounds`, tiles: [] };
    }
    case 'setWindow': {
      const i = e.y * floor.width + e.x;
      // Glass that is part of a window from the Library: the window comes out whole.
      const styled = !e.glazed ? (facility.windows ?? []).find((w) => w.tiles.some((t) => t.x === e.x && t.y === e.y)) : undefined;
      if (styled) return applyEdit(facility, { op: 'removeWindow', id: styled.id });
      if (!Number.isInteger(e.x) || !Number.isInteger(e.y) || e.x < 0 || e.x >= floor.width || e.y < 0 || e.y >= floor.height ||
          floor.tiles[i] !== (e.glazed ? TILE.WALL : TILE.GLASS)) fail('Tap a wall or window');
      const tiles = [...floor.tiles];
      tiles[i] = e.glazed ? TILE.GLASS : TILE.WALL;
      return { facility: next(facility.objects, { ...floor, tiles }), inverse: { ...e, glazed: !e.glazed }, summary: e.glazed ? 'Added window' : 'Removed window', tiles: [{ x: e.x, y: e.y }] };
    }
    case 'paintFloor': {
      const fin = floor.finish ? [...floor.finish] : new Array<string>(floor.width * floor.height).fill('');
      const before: { x: number; y: number; finish: string }[] = [];
      for (const c of e.cells) {
        if (c.x < 0 || c.y < 0 || c.x >= floor.width || c.y >= floor.height) continue;
        const i = c.y * floor.width + c.x;
        const t = floor.tiles[i];
        // Floor goes on floor, and in under the walls of a painted map (right up against them).
        if (t !== TILE.FLOOR && t !== TILE.HALL && !isPaintedRock(floor, i)) continue;
        // Emptying ground (black) only applies to open ground, not to rooms.
        if (c.finish === 'void' && floor.areas[i] !== OPEN_GROUND) continue;
        if ((fin[i] ?? '') === c.finish) continue;
        before.push({ x: c.x, y: c.y, finish: fin[i] ?? '' });
        fin[i] = c.finish;
      }
      if (!before.length) fail('That floor is already laid there');
      return {
        facility: next(facility.objects, { ...floor, finish: fin }),
        inverse: { op: 'paintFloor', cells: before },
        summary: `Laid new floor on ${before.length} tile${before.length === 1 ? '' : 's'}`,
        tiles: before.map(({ x, y }) => ({ x, y })),
      };
    }
    case 'setRoom': {
      const room = facility.rooms.find((r) => r.id === e.id);
      if (!room) fail('No such room');
      const r = room!;
      const p = e.patch;
      const name = p.name !== undefined ? p.name.trim().slice(0, 40) : r.name;
      const code = p.code !== undefined ? p.code.trim().toUpperCase().slice(0, 8) : r.code;
      if (!name) fail('The room needs a name');
      if (!code) fail('The room needs a code');
      const lighting = p.lighting === undefined ? r.lighting : (p.lighting ?? undefined);
      const nr: Room = { ...r, name, code, lighting };
      if (p.wall !== undefined) {
        if (p.wall && !WALL_STYLES.some((w) => w.id === p.wall)) fail('No such wall');
        if (p.wall) nr.wall = p.wall;
        else delete nr.wall;
      }
      const wallName = WALL_STYLES.find((w) => w.id === (nr.wall ?? 'panel'))?.name ?? 'Facility panel';
      return {
        facility: { ...next(facility.objects), rooms: facility.rooms.map((x) => (x.id === r.id ? nr : x)) },
        inverse: { op: 'setRoom', id: r.id, patch: { name: r.name, code: r.code, lighting: r.lighting ?? null, ...(p.wall !== undefined ? { wall: r.wall ?? null } : {}) } },
        summary: p.wall !== undefined && p.name === undefined && p.lighting === undefined ? `${name}: ${wallName} walls` : p.lighting !== undefined && p.name === undefined ? `Changed the lights in ${name}` : `Renamed ${r.name} to ${name}`,
        tiles: [],
      };
    }
    case 'restore': {
      const o = e.object;
      if (facility.objects.some((x) => x.id === o.id)) fail('That piece is already there');
      const why = placementProblem(facility, o);
      if (why) fail(why);
      return { facility: next([...facility.objects, o]), inverse: { op: 'remove', id: o.id }, summary: `Put back ${o.label ?? label(o.type)}`, object: o, tiles: [] };
    }
    case 'remove': {
      const o = facility.objects.find((x) => x.id === e.id) ?? fail('No such piece');
      if (o.type === 'elevator' || o.type === 'stream-desk') fail('That piece is part of the building');
      return { facility: next(facility.objects.filter((x) => x.id !== e.id)), inverse: { op: 'restore', object: o }, summary: `Removed ${o.label ?? label(o.type)}`, tiles: [] };
    }
    case 'move': {
      const o = facility.objects.find((x) => x.id === e.id) ?? fail('No such piece');
      const variant = o.sprite === CAMERA_SPRITE ? e.cameraFace ?? o.variant : o.variant;
      if (o.x === e.x && o.y === e.y && variant === o.variant) fail('It is already there');
      const why = placementProblem(facility, { ...o, variant, x: e.x, y: e.y }, o.id);
      if (why) fail(why);
      const dx = e.x - o.x;
      const dy = e.y - o.y;
      const moved = finishObject(
        { ...facility, objects: facility.objects.filter((x) => x.id !== o.id) },
        { ...o, variant, x: e.x, y: e.y, spots: o.spots.map((s) => ({ ...s, tile: { x: s.tile.x + dx, y: s.tile.y + dy } })) },
      );
      return { facility: next(facility.objects.map((x) => (x.id === o.id ? moved : x))), inverse: { op: 'move', id: o.id, x: o.x, y: o.y, ...(o.sprite === CAMERA_SPRITE ? {cameraFace:o.variant ?? 0} : {}) }, summary: `Moved ${o.label ?? label(o.type)}`, object: moved, tiles: [] };
    }
    case 'setTiles': {
      let f = facility;
      const done: { x: number; y: number; style?: string }[] = [];
      let why = '';
      for (const c of e.cells) {
        try {
          const style = c.style ?? e.style;
          f = applyFacilityEdit(f, { op: 'setTile', x: c.x, y: c.y, tile: e.tile, ...(style !== undefined ? { style } : {}) }).facility;
          // Opening a wall: remember its type, so undo builds the same wall back.
          const was = e.tile === 'floor' ? floor.walls?.[c.y * floor.width + c.x] : undefined;
          done.push({ x: c.x, y: c.y, ...(was ? { style: was } : {}) });
        } catch (err) {
          why ||= (err as Error).message;
        }
      }
      if (!done.length) fail(why || 'Nothing to change there');
      return {
        facility: f,
        inverse: { op: 'setTiles', cells: [...done].reverse(), tile: e.tile === 'wall' ? 'floor' : 'wall' },
        summary: e.tile === 'wall' ? `Built ${done.length} wall tile${done.length === 1 ? '' : 's'}` : `Opened ${done.length} wall tile${done.length === 1 ? '' : 's'}`,
        tiles: done.map((c) => ({ x: c.x, y: c.y })),
      };
    }
    case 'styleWalls': {
      const W = floor.width;
      const walls = [...(floor.walls ?? new Array<string>(W * floor.height).fill(''))];
      const before: { x: number; y: number; style: string }[] = [];
      for (const c of e.cells) {
        if (!Number.isInteger(c.x) || !Number.isInteger(c.y) || c.x < 0 || c.y < 0 || c.x >= W || c.y >= floor.height) continue;
        const i = c.y * W + c.x;
        if (floor.tiles[i] !== TILE.WALL) continue;
        if (c.style && !WALL_STYLES.some((w) => w.id === c.style)) fail('No such wall');
        const style = c.style === 'panel' ? '' : c.style;
        if ((walls[i] ?? '') === style) continue;
        before.push({ x: c.x, y: c.y, style: walls[i] ?? '' });
        walls[i] = style;
      }
      if (!before.length) fail('Those walls are that type already');
      return {
        facility: next(facility.objects, { ...floor, walls }),
        inverse: { op: 'styleWalls', cells: before },
        summary: `Changed ${before.length} wall tile${before.length === 1 ? '' : 's'}`,
        tiles: before.map((c) => ({ x: c.x, y: c.y })),
      };
    }
    case 'setTile': {
      const { x, y } = e;
      if (x < 1 || y < 1 || x >= floor.width - 1 || y >= floor.height - 1) fail('Outside the building');
      const i = y * floor.width + x;
      const t = floor.tiles[i];
      const tiles = [...floor.tiles];
      const areas = [...floor.areas];
      let walls = floor.walls;
      if (e.tile === 'wall') {
        if (t !== TILE.FLOOR && t !== TILE.HALL) fail('Walls go on open floor');
        if (facility.doors.some((d) => d.tiles.some((p) => Math.abs(p.x - x) + Math.abs(p.y - y) <= 1))) fail('Too close to a door');
        if (facility.objects.some((o) => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h)) fail('Move the furniture off that tile first');
        // On the built-in facility a wall may not shut anyone off. On a map you build, walls may
        // close spaces in (doors come after).
        if (facility.site !== 'open') {
          const open = solidAt(facility, floor);
          open[i] = 0;
          if (!connected(open, floor.width)) fail('That wall would cut part of the facility off');
        }
        tiles[i] = TILE.WALL;
        areas[i] = '';
        // Its wall type ('' = standard); a wall built over an old one's place never keeps the old type.
        if (e.style || floor.walls) {
          walls = [...(floor.walls ?? new Array<string>(floor.width * floor.height).fill(''))];
          walls[i] = e.style && e.style !== 'panel' ? e.style : '';
        }
      } else {
        if (t !== TILE.WALL) fail('Only walls can be opened up');
        // Join the room or corridor next to it (the most common neighbour).
        const count = new Map<string, { n: number; tile: number }>();
        for (const [nx, ny] of [
          [x - 1, y],
          [x + 1, y],
          [x, y - 1],
          [x, y + 1],
        ]) {
          const j = ny * floor.width + nx;
          const nt = floor.tiles[j];
          if (nt !== TILE.FLOOR && nt !== TILE.HALL) continue;
          const a = floor.areas[j];
          const c = count.get(a) ?? { n: 0, tile: nt };
          c.n++;
          count.set(a, c);
        }
        const best = [...count.entries()].sort((a, b) => b[1].n - a[1].n)[0];
        if (!best) fail('Open floor must touch a room or corridor');
        if (count.size > 1) fail('That would join two rooms: use a door instead');
        tiles[i] = best[1].tile;
        areas[i] = best[0];
      }
      return {
        facility: next(facility.objects, { ...floor, tiles, areas, ...(walls ? { walls } : {}) }),
        inverse: { op: 'setTile', x, y, tile: e.tile === 'wall' ? 'floor' : 'wall', ...(e.tile === 'floor' && floor.walls?.[i] ? { style: floor.walls[i] } : {}) },
        summary: e.tile === 'wall' ? 'Built a wall' : 'Opened up a wall',
        tiles: [{ x, y }],
      };
    }
  }
}

// ---------------------------------------------------------------- building rooms

const DEFAULT_TEMPLATE = ROOM_TEMPLATES.find((t) => t.id === 'empty')!;

function buildRoom(facility: Facility, e: Extract<FacilityEdit, { op: 'buildRoom' }>, fail: (m: string) => never): EditResult {
  const floor = facility.floors[0];
  const tpl = ROOM_TEMPLATES.find((t) => t.id === e.template) ?? DEFAULT_TEMPLATE;
  const { x, y, w, h } = e;
  if (!Number.isInteger(x) || !Number.isInteger(y) || w < tpl.min.w || h < tpl.min.h) fail(`${tpl.name} needs at least ${tpl.min.w}×${tpl.min.h} tiles`);
  if (w > 120 || h > 120) fail('Too big: keep it under 120×120 tiles');
  if (x < 1 || y < 1 || x + w > floor.width - 1 || y + h > floor.height - 1) fail('Keep it inside the map');
  // On open ground; its outer walls may share another room's wall (rooms can be built side by side).
  const outdoorIds = new Set(facility.rooms.filter((r) => r.outdoor).map((r) => r.id));
  const at = (tx: number, ty: number) => ty * floor.width + tx;
  const isEdge = (tx: number, ty: number) => !tpl.outdoor && (tx === x || ty === y || tx === x + w - 1 || ty === y + h - 1);
  let parent = '';
  for (let ty = y; ty < y + h && !parent; ty++)
    for (let tx = x; tx < x + w && !parent; tx++) if (floor.tiles[at(tx, ty)] === TILE.FLOOR && outdoorIds.has(floor.areas[at(tx, ty)])) parent = floor.areas[at(tx, ty)];
  if (!parent) fail('Build on open ground');
  for (let ty = y; ty < y + h; ty++)
    for (let tx = x; tx < x + w; tx++) {
      const i = at(tx, ty);
      // A shared wall, or a neighbour's door in it (that door then opens into the new room).
      if (isEdge(tx, ty) && (floor.tiles[i] === TILE.WALL || floor.tiles[i] === TILE.DOOR)) continue;
      if (floor.tiles[i] === TILE.DOOR) fail('Keep doors clear');
      if (floor.tiles[i] !== TILE.FLOOR || floor.areas[i] !== parent) fail('This overlaps another room');
    }
  for (const o of facility.objects)
    if (o.roomId !== GROUNDS && !isFlatObject(o) && o.x < x + w && o.x + o.w > x && o.y < y + h && o.y + o.h > y) fail(`Move the ${o.label ?? label(o.type)} out of the way first`);
  let id = `room-${Date.now().toString(36)}`;
  for (let k = 2; facility.rooms.some((r) => r.id === id); k++) id = `room-${Date.now().toString(36)}-${k}`;
  const tiles = [...floor.tiles];
  const areas = [...floor.areas];
  const fin = floor.finish ? [...floor.finish] : new Array<string>(floor.width * floor.height).fill('');
  const outdoor = !!tpl.outdoor;
  const inner: Rect = outdoor ? { x, y, w, h } : { x: x + 1, y: y + 1, w: w - 2, h: h - 2 };
  for (let ty = y; ty < y + h; ty++)
    for (let tx = x; tx < x + w; tx++) {
      const i = at(tx, ty);
      const edge = !outdoor && (tx === x || ty === y || tx === x + w - 1 || ty === y + h - 1);
      if (edge && floor.tiles[i] === TILE.DOOR) continue; // keep a neighbour's door
      tiles[i] = edge ? TILE.WALL : TILE.FLOOR;
      areas[i] = edge ? '' : id;
      // Inside: the chosen floor, or the room's default floor (change it later from Flooring).
      fin[i] = edge ? '' : (e.finish ?? tpl.finish ?? '');
    }
  // Neighbours' doors in the new walls now lead into this room instead of outside.
  const doors = facility.doors.map((d) =>
    d.tiles.some((t) => t.x >= x && t.x < x + w && t.y >= y && t.y < y + h) ? { ...d, areaA: d.areaA === parent ? id : d.areaA, areaB: d.areaB === parent ? id : d.areaB } : d,
  );
  if (!outdoor && !e.manualWalls) {
    // A double door in the middle of the front wall (or another wall with open ground outside).
    const cx = x + Math.floor(w / 2) - 1;
    const cy = y + Math.floor(h / 2) - 1;
    const options: { tiles: Vec2[]; o: Door['orientation']; out: Vec2 }[] = [
      { tiles: [{ x: cx, y: y + h - 1 }, { x: cx + 1, y: y + h - 1 }], o: 'horizontal', out: { x: cx, y: y + h } },
      { tiles: [{ x: cx, y }, { x: cx + 1, y }], o: 'horizontal', out: { x: cx, y: y - 1 } },
      { tiles: [{ x, y: cy }, { x, y: cy + 1 }], o: 'vertical', out: { x: x - 1, y: cy } },
      { tiles: [{ x: x + w - 1, y: cy }, { x: x + w - 1, y: cy + 1 }], o: 'vertical', out: { x: x + w, y: cy } },
    ];
    // Prefer a door onto open ground; next to another room, a door into that room.
    const outside = (d: (typeof options)[number]) =>
      d.tiles.map((t) => {
        const ox = d.o === 'horizontal' ? t.x : d.out.x;
        const oy = d.o === 'horizontal' ? d.out.y : t.y;
        return ox >= 0 && oy >= 0 && ox < floor.width && oy < floor.height ? at(ox, oy) : -1;
      });
    const opens = (d: (typeof options)[number], want: (i: number) => boolean) => outside(d).every((i) => i >= 0 && tiles[i] === TILE.FLOOR && want(i));
    const pick = options.find((d) => opens(d, (i) => areas[i] === parent)) ?? options.find((d) => opens(d, (i) => !!areas[i] && areas[i] !== id));
    if (!pick) fail('No room for a door');
    const did = `door-${id}`;
    for (const t of pick!.tiles) {
      tiles[at(t.x, t.y)] = TILE.DOOR;
      areas[at(t.x, t.y)] = did;
    }
    const into = areas[outside(pick!)[0]];
    doors.push({ id: did, floorId: floor.id, tiles: pick!.tiles, orientation: pick!.o, areaA: id, areaB: into, locked: false, accessLevel: tpl.clearance ?? 0, kind: (tpl.clearance ?? 0) >= 2 ? 'security' : 'standard' });
  }
  const count = facility.rooms.filter((r) => r.id.startsWith('room-')).length + 1;
  const room: Room = {
    id,
    code: `${outdoor ? 'O' : 'R'}-${String(count).padStart(2, '0')}`,
    name: (e.name ?? '').trim().slice(0, 40) || tpl.name,
    floorId: floor.id,
    bounds: inner,
    ...(e.manualWalls ? { manualWalls: true } : {}),
    theme: tpl.theme,
    purposes: [...tpl.purposes],
    accessLevel: tpl.clearance ?? 0,
    capacity: Math.max(2, Math.floor((inner.w * inner.h) / 4)),
    lights: roomLights(inner, tpl.light.color, tpl.light.intensity, outdoor ? 8 : 6),
    description: tpl.blurb + '.',
    ...(outdoor ? { outdoor: true } : {}),
    ...(e.wall && e.wall !== 'panel' && !outdoor ? { wall: e.wall } : {}),
  };
  let next: Facility = {
    ...facility,
    floors: [{ ...floor, tiles, areas, finish: fin }, ...facility.floors.slice(1)],
    rooms: [...facility.rooms, room],
    doors,
    cameras: [...facility.cameras, { id: `cam-${id}`, name: `CAM ${room.code} · ${room.name.toUpperCase()}`, floorId: floor.id, roomId: id, center: { x: inner.x + inner.w / 2, y: inner.y + inner.h / 2 }, zoom: 2, enabled: true }],
    rev: (facility.rev ?? 0) + 1,
    edited: true,
  };
  // Furnish: each piece in the first free place in its part of the room.
  let placed = 0;
  if (e.furnish !== false)
    for (const p of tpl.furnish) {
      const spots: Vec2[] = [];
      const xs = [...Array(Math.max(0, inner.w - p.w + 1)).keys()].map((i) => inner.x + i);
      const centre = (a: number[]) => a.sort((m, n) => Math.abs(m - (inner.x + inner.w / 2 - p.w / 2)) - Math.abs(n - (inner.x + inner.w / 2 - p.w / 2)));
      const top = inner.y + (outdoor ? 0 : 0);
      const bottom = inner.y + inner.h - p.h;
      if (p.at === 'back') for (let ty = top; ty <= Math.min(bottom, top + 2); ty++) for (const tx of centre([...xs])) spots.push({ x: tx, y: ty });
      else if (p.at === 'front') for (let ty = bottom; ty >= Math.max(top, bottom - 2); ty--) for (const tx of centre([...xs])) spots.push({ x: tx, y: ty });
      else if (p.at === 'side') for (const tx of [inner.x, inner.x + inner.w - p.w, inner.x + 1, inner.x + inner.w - p.w - 1]) for (let ty = top + 1; ty <= bottom; ty++) spots.push({ x: tx, y: ty });
      else {
        const my = inner.y + Math.floor(inner.h / 2 - p.h / 2);
        for (let d = 0; d < inner.h; d++) for (const ty of [my + d, my - d]) if (ty >= top && ty <= bottom) for (const tx of centre([...xs])) spots.push({ x: tx, y: ty });
      }
      for (const s of spots) {
        const blocking = !isFlatObject(p);
        if (placementProblem(next, { type: p.type, x: s.x, y: s.y, w: p.w, h: p.h, blocking, sprite: p.sprite })) continue;
        const obj = finishObject(next, { id: `${id}-f${placed}`, floorId: floor.id, type: p.type, x: s.x, y: s.y, w: p.w, h: p.h, blocking, sprite: p.sprite, ...(p.sprite ? { label: label(p.type) } : {}) });
        next = { ...next, objects: [...next.objects, obj] };
        placed++;
        break;
      }
    }
  return { facility: next, inverse: { op: 'replace', facility, label: 'the map before' }, summary: `Built ${room.name}${placed ? ` with ${placed} pieces` : ''}`, tiles: [] };
}

/** Which of a rectangle's walls a tile of its outer ring is on, and where along it (corners: none). */
function ringSide(R: Rect, x: number, y: number): { side: 'top' | 'bottom' | 'left' | 'right'; along: number } | null {
  const right = R.x + R.w - 1;
  const bottom = R.y + R.h - 1;
  const onX = x === R.x || x === right;
  const onY = y === R.y || y === bottom;
  if (onX && onY) return null;
  if (y === R.y && x > R.x && x < right) return { side: 'top', along: x };
  if (y === bottom && x > R.x && x < right) return { side: 'bottom', along: x };
  if (x === R.x && y > R.y && y < bottom) return { side: 'left', along: y };
  if (x === right && y > R.y && y < bottom) return { side: 'right', along: y };
  return null;
}

/** The tile on a rectangle's wall at a place along it, if that place is on the wall (not a corner). */
function ringTile(R: Rect, side: 'top' | 'bottom' | 'left' | 'right', along: number): Vec2 | null {
  if (side === 'top' || side === 'bottom') return along > R.x && along < R.x + R.w - 1 ? { x: along, y: side === 'top' ? R.y : R.y + R.h - 1 } : null;
  return along > R.y && along < R.y + R.h - 1 ? { x: side === 'left' ? R.x : R.x + R.w - 1, y: along } : null;
}

/**
 * Lift a room off the map and set it down with new outer walls `N`. With a shift (moving), all of it
 * travels: walls, windows, its doors, the floors laid in it, the furniture in it and its lights. Without
 * one (resizing) its contents stay where they are and each window or door moves with its own wall.
 * Walls it shares with another room stay with that room; doors into other rooms are dropped (the
 * rooms no longer meet there); doors that end up between two areas are kept.
 */
function reshapeRoom(facility: Facility, room: Room, N: Rect, dx: number, dy: number, fail: (m: string) => never): EditResult {
  const floor = facility.floors[0];
  const W = floor.width;
  const H = floor.height;
  const moving = !!(dx || dy);
  const verb = moving ? 'moved' : 'resized';
  if (facility.site !== 'open') fail(`Rooms can be ${verb} on maps you build`);
  if (room.id === OPEN_GROUND || room.outdoor) fail(`Only rooms with walls can be ${verb}`);
  const id = room.id;
  const b = room.bounds;
  const O: Rect = { x: b.x - 1, y: b.y - 1, w: b.w + 2, h: b.h + 2 };
  if (!moving && N.x === O.x && N.y === O.y && N.w === O.w && N.h === O.h) fail('It is already that size');
  if (N.w < 3 || N.h < 3) fail('A room needs at least one tile of floor inside its walls');
  if (N.w > 122 || N.h > 122) fail('Too big: keep it under 120×120 tiles');
  if (N.x < 1 || N.y < 1 || N.x + N.w > W - 1 || N.y + N.h > H - 1) fail('Keep it inside the map');
  const at = (x: number, y: number) => y * W + x;
  const tiles = [...floor.tiles];
  const areas = [...floor.areas];
  const fin = floor.finish ? [...floor.finish] : new Array<string>(W * H).fill('');
  const was = floor.finish ?? [];
  // A plain rectangle with its walls all round (rooms drawn with the Room tool or a wall outline).
  for (let y = O.y; y < O.y + O.h; y++)
    for (let x = O.x; x < O.x + O.w; x++) {
      const i = at(x, y);
      const ring = x === O.x || y === O.y || x === O.x + O.w - 1 || y === O.y + O.h - 1;
      if (ring ? !(tiles[i] === TILE.WALL || tiles[i] === TILE.GLASS || tiles[i] === TILE.DOOR) : areas[i] !== id) fail(`Only rectangular rooms with walls all round can be ${verb}`);
    }
  // The open ground it stands on.
  const outdoorIds = new Set(facility.rooms.filter((r) => r.outdoor && r.id !== id).map((r) => r.id));
  const count = new Map<string, number>();
  for (let y = O.y - 1; y <= O.y + O.h; y++)
    for (let x = O.x - 1; x <= O.x + O.w; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const a = areas[at(x, y)];
      if (outdoorIds.has(a)) count.set(a, (count.get(a) ?? 0) + 1);
    }
  const parent = [...count.entries()].sort((m, n) => n[1] - m[1])[0]?.[0];
  if (!parent) fail(`Only rooms standing on open ground can be ${verb}`);
  const ownDoors = facility.doors.filter((d) => d.areaA === id || d.areaB === id);
  const ownDoorIds = new Set(ownDoors.map((d) => d.id));
  // What its walls carry: windows and its doors, by wall and place along it.
  const windows: { side: 'top' | 'bottom' | 'left' | 'right'; along: number }[] = [];
  for (let y = O.y; y < O.y + O.h; y++)
    for (let x = O.x; x < O.x + O.w; x++) {
      if (tiles[at(x, y)] !== TILE.GLASS) continue;
      const s = ringSide(O, x, y);
      if (s) windows.push(s);
    }
  // 1. Lift it: its floor back to open ground; its walls too, except those another room still needs.
  const otherInside = (x: number, y: number) => {
    for (let ny = y - 1; ny <= y + 1; ny++)
      for (let nx = x - 1; nx <= x + 1; nx++) {
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const a = areas[at(nx, ny)];
        if (a && a !== id && a !== parent && !ownDoorIds.has(a) && !outdoorIds.has(a) && !facility.doors.some((d) => d.id === a)) return true;
      }
    return false;
  };
  const shared: number[] = [];
  for (let y = O.y; y < O.y + O.h; y++)
    for (let x = O.x; x < O.x + O.w; x++) {
      const i = at(x, y);
      const ring = x === O.x || y === O.y || x === O.x + O.w - 1 || y === O.y + O.h - 1;
      if (ring && otherInside(x, y)) shared.push(i);
    }
  for (let y = O.y; y < O.y + O.h; y++)
    for (let x = O.x; x < O.x + O.w; x++) {
      const i = at(x, y);
      tiles[i] = TILE.FLOOR;
      areas[i] = parent!;
      fin[i] = '';
    }
  for (const i of shared) {
    tiles[i] = floor.tiles[i] === TILE.GLASS ? TILE.GLASS : TILE.WALL;
    areas[i] = '';
  }
  // What goes with it: the furniture inside its walls.
  const inside = (o: FacilityObject, R: Rect) => o.x >= R.x && o.y >= R.y && o.x + o.w <= R.x + R.w && o.y + o.h <= R.y + R.h;
  const mine = facility.objects.filter((o) => o.roomId !== GROUNDS && (o.roomId === id || inside(o, b)));
  const mineIds = new Set(mine.map((o) => o.id));
  const nb: Rect = { x: N.x + 1, y: N.y + 1, w: N.w - 2, h: N.h - 2 };
  if (!moving) for (const o of mine) if (!inside(o, nb)) fail(`The ${o.label ?? label(o.type)} would end up outside the walls: move it first`);
  // 2. Where it goes must be open ground (its outer walls may share another room's wall).
  for (let y = N.y; y < N.y + N.h; y++)
    for (let x = N.x; x < N.x + N.w; x++) {
      const i = at(x, y);
      const ring = x === N.x || y === N.y || x === N.x + N.w - 1 || y === N.y + N.h - 1;
      if (ring && (tiles[i] === TILE.WALL || tiles[i] === TILE.GLASS || tiles[i] === TILE.DOOR)) continue;
      if (tiles[i] === TILE.DOOR) fail('Keep doors clear');
      if (tiles[i] !== TILE.FLOOR || areas[i] !== parent) fail('That overlaps another room');
    }
  for (const o of facility.objects)
    if (!mineIds.has(o.id) && o.roomId !== GROUNDS && !isFlatObject(o) && o.x < N.x + N.w && o.x + o.w > N.x && o.y < N.y + N.h && o.y + o.h > N.y)
      fail(`Move the ${o.label ?? label(o.type)} out of the way first`);
  // The floor laid across most of it, for new floor when it grows.
  const tally = new Map<string, number>();
  for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) tally.set(was[at(x, y)] ?? '', (tally.get(was[at(x, y)] ?? '') ?? 0) + 1);
  const common = [...tally.entries()].sort((m, n) => n[1] - m[1])[0]?.[0] ?? '';
  // 3. Set it down.
  for (let y = N.y; y < N.y + N.h; y++)
    for (let x = N.x; x < N.x + N.w; x++) {
      const i = at(x, y);
      const ring = x === N.x || y === N.y || x === N.x + N.w - 1 || y === N.y + N.h - 1;
      if (ring) {
        if (tiles[i] === TILE.WALL || tiles[i] === TILE.GLASS || tiles[i] === TILE.DOOR) continue;
        tiles[i] = TILE.WALL;
        areas[i] = '';
        fin[i] = '';
        continue;
      }
      tiles[i] = TILE.FLOOR;
      areas[i] = id;
      const sx = x - dx;
      const sy = y - dy;
      const inOld = sx >= b.x && sy >= b.y && sx < b.x + b.w && sy < b.y + b.h;
      fin[i] = inOld ? (was[at(sx, sy)] ?? '') : common;
    }
  const shiftAlong = (side: 'top' | 'bottom' | 'left' | 'right') => (side === 'top' || side === 'bottom' ? dx : dy);
  for (const wdw of windows) {
    const t = ringTile(N, wdw.side, wdw.along + shiftAlong(wdw.side));
    if (t && tiles[at(t.x, t.y)] === TILE.WALL) tiles[at(t.x, t.y)] = TILE.GLASS;
  }
  // Windows from the Library go the same way, each as a whole; one in a wall another room keeps
  // stays there with it (and leaves no copy in the new wall).
  const movedWindows = new Map<string, FacilityWindow>();
  for (const w of facility.windows ?? []) {
    const sides = w.tiles.map((p) => ringSide(O, p.x, p.y));
    if (!sides.every((q) => q && q.side === sides[0]!.side)) continue;
    const side = sides[0]!.side;
    const to = sides.map((q) => ringTile(N, side, q!.along + shiftAlong(side)));
    if (w.tiles.every((p) => tiles[at(p.x, p.y)] === TILE.GLASS)) {
      if (moving) for (const t of to) if (t && !w.tiles.some((p) => p.x === t.x && p.y === t.y) && tiles[at(t.x, t.y)] === TILE.GLASS) tiles[at(t.x, t.y)] = TILE.WALL;
      continue;
    }
    if (to.every((t) => t && tiles[at(t.x, t.y)] === TILE.GLASS)) movedWindows.set(w.id, { ...w, tiles: to as Vec2[] });
  }
  // Its doors move with their walls; each is kept if it still opens between two different areas.
  const floorish = (i: number) => i >= 0 && (tiles[i] === TILE.FLOOR || tiles[i] === TILE.HALL) && !!areas[i];
  const idx = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? -1 : at(x, y));
  const doors: Door[] = facility.doors.filter((d) => !ownDoorIds.has(d.id));
  let dropped = 0;
  for (const d of ownDoors) {
    const moved: Vec2[] = [];
    for (const t of d.tiles) {
      const s = ringSide(O, t.x, t.y);
      const nt = s ? ringTile(N, s.side, s.along + shiftAlong(s.side)) : null;
      if (!nt || tiles[at(nt.x, nt.y)] !== TILE.WALL) break;
      moved.push(nt);
    }
    if (moved.length !== d.tiles.length) {
      dropped++;
      continue;
    }
    const [p, q] = d.orientation === 'horizontal' ? [idx(moved[0].x, moved[0].y - 1), idx(moved[0].x, moved[0].y + 1)] : [idx(moved[0].x - 1, moved[0].y), idx(moved[0].x + 1, moved[0].y)];
    if (!floorish(p) || !floorish(q) || areas[p] === areas[q]) {
      dropped++;
      continue;
    }
    for (const t of moved) {
      tiles[at(t.x, t.y)] = TILE.DOOR;
      areas[at(t.x, t.y)] = d.id;
    }
    doors.push({ ...d, tiles: moved, areaA: areas[p], areaB: areas[q] });
  }
  // Other rooms' doors in its new walls now open into it.
  for (let k = 0; k < doors.length; k++) {
    const d = doors[k];
    if (ownDoorIds.has(d.id) || !d.tiles.some((t) => t.x >= N.x && t.x < N.x + N.w && t.y >= N.y && t.y < N.y + N.h)) continue;
    const t0 = d.tiles[0];
    const [p, q] = d.orientation === 'horizontal' ? [idx(t0.x, t0.y - 1), idx(t0.x, t0.y + 1)] : [idx(t0.x - 1, t0.y), idx(t0.x + 1, t0.y)];
    if (floorish(p) && floorish(q)) doors[k] = { ...d, areaA: areas[p], areaB: areas[q] };
  }
  // The room itself, its lights and its camera.
  const lit = room.lights[0];
  const lights = moving ? room.lights.map((l) => ({ ...l, x: l.x + dx, y: l.y + dy })) : roomLights(nb, lit?.color ?? 0xfff1d6, lit?.intensity ?? 0.9, 6);
  const nr: Room = { ...room, bounds: nb, lights, capacity: Math.max(2, Math.floor((nb.w * nb.h) / 4)) };
  let next: Facility = {
    ...facility,
    floors: [{ ...floor, tiles, areas, finish: fin }, ...facility.floors.slice(1)],
    rooms: facility.rooms.map((r) => (r.id === id ? nr : r)),
    doors,
    ...(facility.windows ? { windows: facility.windows.map((w) => movedWindows.get(w.id) ?? w) } : {}),
    cameras: facility.cameras.map((c) => (c.roomId === id ? { ...c, center: { x: nb.x + nb.w / 2, y: nb.y + nb.h / 2 } } : c)),
    rev: (facility.rev ?? 0) + 1,
    edited: true,
  };
  // Furniture travels with it (keeping its ids, settings and where people use it).
  if (moving) {
    const shifted = facility.objects.map((o) => (mineIds.has(o.id) ? { ...o, x: o.x + dx, y: o.y + dy, spots: o.spots.map((s) => ({ ...s, tile: { x: s.tile.x + dx, y: s.tile.y + dy } })) } : o));
    next = { ...next, objects: shifted };
    next = { ...next, objects: next.objects.map((o) => (mineIds.has(o.id) ? finishObject({ ...next, objects: next.objects.filter((x) => x.id !== o.id) }, o) : o)) };
  } else {
    next = { ...next, objects: next.objects.map((o) => (mineIds.has(o.id) ? { ...o, roomId: id } : o)) };
  }
  const extra = dropped ? ` (${dropped} door${dropped === 1 ? '' : 's'} into another room taken out)` : '';
  return {
    facility: next,
    inverse: { op: 'replace', facility, label: room.name, ...(moving ? { shift: { ...nb, dx: -dx, dy: -dy } } : {}) },
    summary: moving ? `Moved ${room.name}${extra}` : `Resized ${room.name} to ${nb.w}×${nb.h}${extra}`,
    tiles: [],
    ...(moving ? { shift: { ...b, dx, dy } } : {}),
  };
}

function removeRoom(facility: Facility, id: ID, fail: (m: string) => never): EditResult {
  const floor = facility.floors[0];
  const room = facility.rooms.find((r) => r.id === id) ?? fail('No such room');
  if (room.id === OPEN_GROUND) fail('The open ground cannot be removed');
  const W = floor.width;
  const tiles = [...floor.tiles];
  const areas = [...floor.areas];
  const fin = floor.finish ? [...floor.finish] : undefined;
  // The outdoor area it stands in: the commonest outdoor area just outside its walls.
  const outdoorIds = new Set(facility.rooms.filter((r) => r.outdoor && r.id !== id).map((r) => r.id));
  const count = new Map<string, number>();
  const b = room.bounds;
  for (let ty = b.y - 2; ty < b.y + b.h + 2; ty++)
    for (let tx = b.x - 2; tx < b.x + b.w + 2; tx++) {
      const a = areas[ty * W + tx];
      if (outdoorIds.has(a)) count.set(a, (count.get(a) ?? 0) + 1);
    }
  const parent = [...count.entries()].sort((m, n) => n[1] - m[1])[0]?.[0];
  if (!parent) fail('Only rooms standing on open ground can be removed');
  const mine = (i: number) => areas[i] === id;
  const doorIds = new Set(facility.doors.filter((d) => d.areaA === id || d.areaB === id).map((d) => d.id));
  const otherInside = (tx: number, ty: number) => {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const a = areas[(ty + dy) * W + tx + dx];
        if (a && a !== id && a !== parent && !doorIds.has(a) && !outdoorIds.has(a)) return true;
      }
    return false;
  };
  const wallsToOpen: number[] = [];
  for (let ty = b.y - 1; ty <= b.y + b.h; ty++)
    for (let tx = b.x - 1; tx <= b.x + b.w; tx++) {
      const i = ty * W + tx;
      if ((tiles[i] === TILE.WALL || tiles[i] === TILE.GLASS || doorIds.has(areas[i])) && !otherInside(tx, ty)) wallsToOpen.push(i);
    }
  for (let i = 0; i < areas.length; i++)
    if (mine(i)) {
      areas[i] = parent!;
      if (fin) fin[i] = '';
    }
  for (const i of wallsToOpen) {
    tiles[i] = TILE.FLOOR;
    areas[i] = parent!;
    if (fin) fin[i] = '';
  }
  const objects = facility.objects.map((o) => (o.roomId === id ? { ...o, roomId: parent! } : o));
  return {
    facility: {
      ...facility,
      floors: [{ ...floor, tiles, areas, ...(fin ? { finish: fin } : {}) }, ...facility.floors.slice(1)],
      rooms: facility.rooms.filter((r) => r.id !== id),
      doors: facility.doors.filter((d) => !doorIds.has(d.id)),
      cameras: facility.cameras.filter((c) => c.roomId !== id),
      objects,
      rev: (facility.rev ?? 0) + 1,
      edited: true,
    },
    inverse: { op: 'replace', facility, label: 'the map before' },
    summary: `Took down ${room.name}`,
    tiles: [],
  };
}
