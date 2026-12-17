/**
 * Blank maps and building from scratch: a new map is open grass (one big outdoor area people can
 * walk on), and rooms, temples, halls and outdoor ritual or speech areas are drawn onto it from
 * templates. Saved maps are just Facility snapshots, swapped in with the 'replace' edit.
 */
import type { Clearance, Rect } from '../types/core';
import { TILE, type Door, type Facility, type FacilityFloor, type FacilityObjectType, type LightDef, type Room, type RoomPurpose, type RoomTheme } from '../types/facility';
import { FLOOR_ID } from './layout';

export const OPEN_GROUND = 'open-ground';
/**
 * Size of a new blank map (tiles). Everywhere on it can be built on, and the view never goes past
 * its edges, so it is shaped like a phone held upright: 144 across (the view opens showing the
 * full width) and twice as tall, so it fills even a tall phone screen top to bottom. Was 160 x 104 with unbuildable
 * grass round it until 2026-12-12.
 */
export const BLANK_W = 144;
export const BLANK_H = 288;

/**
 * Open maps made before 2026-12-12 (160 x 104, grass all round that could not be built on) grow to
 * at least the new size: new ground is added to the right and below, so nothing on the map moves.
 */
export function grownOpenMap<F extends Facility>(facility: F): F {
  if (facility.site !== 'open') return facility;
  const old = facility.floors[0];
  // Only the old fixed-size maps grow; maps made at a chosen size keep it.
  if (!old || old.width !== 160 || old.height !== 104) return facility;
  const W = Math.max(old.width, BLANK_W);
  const H = Math.max(old.height, BLANK_H);
  if (W === old.width && H === old.height) return facility;
  const tiles: number[] = new Array(W * H);
  const areas: string[] = new Array(W * H);
  const finish: string[] | undefined = old.finish ? new Array(W * H).fill('') : undefined;
  const walls: string[] | undefined = old.walls ? new Array(W * H).fill('') : undefined;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const edge = x === 0 || y === 0 || x === W - 1 || y === H - 1;
      const inOld = x < old.width && y < old.height;
      const j = y * old.width + x;
      const oldEdge = inOld && old.tiles[j] === TILE.ROCK && !old.areas[j];
      if (inOld && !oldEdge) {
        tiles[i] = old.tiles[j];
        areas[i] = old.areas[j];
        if (finish) finish[i] = old.finish?.[j] ?? '';
        if (walls) walls[i] = old.walls?.[j] ?? '';
      } else {
        tiles[i] = edge ? TILE.ROCK : TILE.FLOOR;
        areas[i] = edge ? '' : OPEN_GROUND;
      }
    }
  const floor: FacilityFloor = { ...old, width: W, height: H, tiles, areas, ...(finish ? { finish } : {}), ...(walls ? { walls } : {}) };
  return {
    ...facility,
    floors: [floor, ...facility.floors.slice(1)],
    rooms: facility.rooms.map((r) => (r.id === OPEN_GROUND ? { ...r, bounds: { x: 1, y: 1, w: W - 2, h: H - 2 } } : r)),
  };
}

/** Every new map: one big black canvas, room for an ultra big facility. */
export const NEW_MAP_W = 256;
export const NEW_MAP_H = 256;

/** New map sizes in tiles (a person is about 1 x 2 tiles). */
export const MAP_SIZES = [
  { id: 'scene', label: 'Room or scene', sub: 'One room or an outdoor spot', w: 32, h: 24 },
  { id: 'building', label: 'Building', sub: 'A building with several rooms', w: 72, h: 56 },
  { id: 'complex', label: 'Full complex', sub: 'A whole campus', w: BLANK_W, h: BLANK_H },
] as const;
export const MAP_MIN = 12;
export const MAP_MAX = 320;

export function blankFacility(w: number = BLANK_W, h: number = BLANK_H, groundKind: 'grass' | 'void' = 'grass'): Facility {
  const W = Math.max(MAP_MIN, Math.min(MAP_MAX, Math.round(w)));
  const H = Math.max(MAP_MIN, Math.min(MAP_MAX, Math.round(h)));
  const tiles: number[] = new Array(W * H);
  const areas: string[] = new Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const edge = x === 0 || y === 0 || x === W - 1 || y === H - 1;
      tiles[y * W + x] = edge ? TILE.ROCK : TILE.FLOOR;
      areas[y * W + x] = edge ? '' : OPEN_GROUND;
    }
  const floor: FacilityFloor = { id: FLOOR_ID, name: 'Open ground', level: 0, width: W, height: H, tiles, areas };
  const ground: Room = {
    id: OPEN_GROUND,
    code: 'G-00',
    name: 'Open Ground',
    floorId: FLOOR_ID,
    bounds: { x: 1, y: 1, w: W - 2, h: H - 2 },
    theme: 'garden',
    purposes: ['social', 'work', 'read'],
    accessLevel: 0,
    capacity: 200,
    lights: [],
    description: 'Open grass, ready to build on.',
    outdoor: true,
  };
  return {
    floors: [floor],
    rooms: [ground],
    hallways: [],
    doors: [],
    objects: [],
    cameras: [{ id: 'cam-open', name: 'CAM 01 · OPEN GROUND', floorId: FLOOR_ID, roomId: OPEN_GROUND, center: { x: W / 2, y: H / 2 }, zoom: 0.6, enabled: true }],
    rev: 1,
    edited: true,
    groundsInit: 1,
    extras: 99,
    site: 'open',
    ...(groundKind === 'void' ? { ground: 'void' as const } : {}),
  };
}

/** Finishes of maps painted as one picture (the biodome, the computer lab). */
export const PAINTED_FINISH = /^(bd|ops)-floor-/;

/**
 * Rock with a floor drawn on it: under a painted map's picture (its walls, facades and backdrops),
 * or floor laid in under a wall piece. Nobody walks there, but the wall pieces drawn over it stand
 * there (and can be put back there), and floor can be laid on it, under the walls.
 */
export function isPaintedRock(floor: FacilityFloor, i: number): boolean {
  if (floor.tiles[i] !== TILE.ROCK) return false;
  const f = floor.finish?.[i];
  return !!f && f !== 'void';
}

/** Open maps: is this tile empty (black, not walkable)? Only bare open ground can be. */
export function isVoidTile(f: Facility, floor: FacilityFloor, i: number): boolean {
  if (f.site !== 'open' || floor.areas[i] !== OPEN_GROUND || floor.tiles[i] !== TILE.FLOOR) return false;
  const fin = floor.finish?.[i] ?? '';
  return fin === 'void' || (fin === '' && f.ground === 'void');
}

// ---------------------------------------------------------------- room templates

export interface FurnishPiece {
  type: FacilityObjectType;
  w: number;
  h: number;
  /** Where it goes: along the back wall, the side walls, the middle, or the front. */
  at: 'back' | 'side' | 'middle' | 'front';
  sprite?: string;
}

export interface RoomTemplate {
  id: string;
  name: string;
  /** One line for the Library card. */
  blurb: string;
  theme: RoomTheme;
  purposes: RoomPurpose[];
  outdoor?: boolean;
  /** Floor finish laid inside (see FLOOR_FINISHES). */
  finish?: string;
  light: { color: number; intensity: number };
  clearance?: Clearance;
  /** Smallest outer size (walls included). */
  min: { w: number; h: number };
  /** Suggested outer size when you just tap. */
  size: { w: number; h: number };
  furnish: FurnishPiece[];
  group: 'Rooms' | 'Ceremony' | 'Outdoor areas';
}

const F = (type: FacilityObjectType, w: number, h: number, at: FurnishPiece['at'], sprite?: string): FurnishPiece => ({ type, w, h, at, sprite });

export const ROOM_TEMPLATES: RoomTemplate[] = [
  // Ceremony
  {
    id: 'temple', name: 'Temple', group: 'Ceremony', blurb: 'Lodge floor, altar, candles, statues and pews', theme: 'lecture', purposes: ['social', 'observe'], finish: 'lodge-checker',
    light: { color: 0xffc27a, intensity: 0.7 }, min: { w: 10, h: 10 }, size: { w: 16, h: 14 },
    furnish: [F('altar', 3, 2, 'back'), F('candelabra', 1, 1, 'back'), F('candelabra', 1, 1, 'back'), F('hooded-statue', 1, 1, 'back'), F('hooded-statue', 1, 1, 'back'), F('eye-banner', 1, 1, 'back'), F('eye-banner', 1, 1, 'back'), F('ritual-circle', 5, 5, 'middle'), F('bench', 3, 1, 'front'), F('bench', 3, 1, 'front'), F('bench', 3, 1, 'front'), F('bench', 3, 1, 'front'), F('brazier', 1, 1, 'side'), F('brazier', 1, 1, 'side')],
  },
  {
    id: 'speech-hall', name: 'Speech hall', group: 'Ceremony', blurb: 'Stage, lectern, flags, spotlights and seat rows', theme: 'lecture', purposes: ['social', 'observe'], finish: 'obsidian-gold',
    light: { color: 0xffd8a0, intensity: 0.75 }, min: { w: 12, h: 10 }, size: { w: 20, h: 16 },
    furnish: [F('stage', 8, 3, 'back'), F('lectern', 1, 1, 'back'), F('mic-stand', 1, 1, 'back'), F('flag-stand', 1, 1, 'back'), F('flag-stand', 1, 1, 'back'), F('spotlight', 1, 1, 'side'), F('spotlight', 1, 1, 'side'), F('seat-row', 8, 1, 'middle'), F('seat-row', 8, 1, 'middle'), F('seat-row', 8, 1, 'middle'), F('seat-row', 8, 1, 'front')],
  },
  {
    id: 'ritual-chamber', name: 'Ritual chamber', group: 'Ceremony', blurb: 'Obsidian floor, circle, obelisk and braziers', theme: 'experiment', purposes: ['observe', 'experiment'], finish: 'obsidian-gold',
    light: { color: 0xff6a3a, intensity: 0.55 }, min: { w: 8, h: 8 }, size: { w: 12, h: 12 },
    furnish: [F('ritual-circle', 5, 5, 'middle'), F('obelisk', 1, 1, 'back'), F('altar', 3, 2, 'back'), F('brazier', 1, 1, 'side'), F('brazier', 1, 1, 'side'), F('hooded-statue', 1, 1, 'side'), F('hooded-statue', 1, 1, 'side'), F('candelabra', 1, 1, 'front'), F('candelabra', 1, 1, 'front')],
  },
  // Outdoor areas
  {
    id: 'ritual-clearing', name: 'Ritual clearing', group: 'Outdoor areas', blurb: 'Open-air stone circle with braziers in the woods', theme: 'garden', purposes: ['social', 'observe'], outdoor: true, finish: 'packed-earth',
    light: { color: 0xff8a4a, intensity: 0.6 }, min: { w: 6, h: 6 }, size: { w: 12, h: 10 },
    furnish: [F('prop', 4, 3, 'middle', 'st_circle_ruin'), F('obelisk', 1, 1, 'back'), F('brazier', 1, 1, 'side'), F('brazier', 1, 1, 'side'), F('prop', 2, 1, 'side', 'st_runestone'), F('prop', 2, 1, 'side', 'st_runestone_tall'), F('hooded-statue', 1, 1, 'back'), F('hooded-statue', 1, 1, 'back')],
  },
  {
    id: 'speech-grounds', name: 'Speech grounds', group: 'Outdoor areas', blurb: 'Paved square with a lectern, flags and benches', theme: 'courtyard', purposes: ['social', 'read'], outdoor: true, finish: 'flagstone',
    light: { color: 0xffd8a0, intensity: 0.6 }, min: { w: 8, h: 6 }, size: { w: 16, h: 12 },
    furnish: [F('podium', 2, 1, 'back'), F('lectern', 1, 1, 'back'), F('mic-stand', 1, 1, 'back'), F('flag-stand', 1, 1, 'back'), F('flag-stand', 1, 1, 'back'), F('spotlight', 1, 1, 'side'), F('spotlight', 1, 1, 'side'), F('bench', 3, 1, 'middle'), F('bench', 3, 1, 'middle'), F('bench', 3, 1, 'middle'), F('bench', 3, 1, 'front'), F('lamp-post', 1, 1, 'side'), F('lamp-post', 1, 1, 'side')],
  },
  {
    id: 'garden', name: 'Garden', group: 'Outdoor areas', blurb: 'Lawn with trees, planters and benches', theme: 'garden', purposes: ['social', 'read'], outdoor: true,
    light: { color: 0xffd8a0, intensity: 0.5 }, min: { w: 4, h: 4 }, size: { w: 12, h: 10 },
    furnish: [F('tree', 2, 2, 'side'), F('tree', 2, 2, 'side'), F('planter', 1, 1, 'back'), F('planter', 1, 1, 'back'), F('bench', 3, 1, 'middle'), F('fountain', 2, 2, 'middle'), F('lamp-post', 1, 1, 'front')],
  },
  {
    id: 'yard', name: 'Exercise yard', group: 'Outdoor areas', blurb: 'Grass yard with a games court', theme: 'yard', purposes: ['social'], outdoor: true,
    light: { color: 0xdfe8ff, intensity: 0.6 }, min: { w: 10, h: 8 }, size: { w: 20, h: 12 },
    furnish: [F('grounds', 16, 8, 'middle', 'g:court'), F('bench', 3, 1, 'front'), F('lamp-post', 1, 1, 'side')],
  },
  // Rooms
  {
    id: 'lab', name: 'Laboratory', group: 'Rooms', blurb: 'Lab benches, fume hood, specimen tanks', theme: 'experiment', purposes: ['experiment', 'work'], finish: 'epoxy-white',
    light: { color: 0xe8f4ff, intensity: 0.85 }, clearance: 2, min: { w: 7, h: 6 }, size: { w: 12, h: 9 },
    furnish: [F('lab-bench', 3, 1, 'back'), F('fume-hood', 2, 1, 'back'), F('specimen-tank', 1, 1, 'back'), F('specimen-tank', 1, 1, 'side'), F('monitor-desk', 2, 1, 'middle'), F('lab-bench', 3, 1, 'middle'), F('equipment-rack', 1, 1, 'side')],
  },
  {
    id: 'office', name: 'Office', group: 'Rooms', blurb: 'Desks, chairs, filing and a whiteboard', theme: 'command', purposes: ['work'], finish: 'command-navy',
    light: { color: 0xf4f6ff, intensity: 0.8 }, min: { w: 6, h: 5 }, size: { w: 10, h: 8 },
    furnish: [F('desk', 3, 1, 'middle'), F('office-chair', 1, 1, 'middle'), F('filing-cabinet', 3, 1, 'back'), F('whiteboard', 2, 1, 'back'), F('monitor-desk', 2, 1, 'side'), F('plant', 1, 1, 'side')],
  },
  {
    id: 'command', name: 'Command centre', group: 'Rooms', blurb: 'Monitor banks, consoles and a radar', theme: 'command', purposes: ['command', 'observe', 'work'], finish: 'raised-panels',
    light: { color: 0x9fd8ff, intensity: 0.75 }, clearance: 3, min: { w: 10, h: 8 }, size: { w: 14, h: 10 },
    furnish: [F('crt-bank', 4, 1, 'back'), F('crt-bank', 3, 1, 'back'), F('console', 4, 1, 'middle'), F('radar-console', 2, 1, 'side'), F('server-rack', 2, 1, 'side'), F('map-table', 4, 2, 'middle')],
  },
  {
    id: 'security', name: 'Security post', group: 'Rooms', blurb: 'Guard desk, weapon lockers, sandbags', theme: 'security', purposes: ['security', 'work'], finish: 'tread-plate',
    light: { color: 0xf4f6ff, intensity: 0.8 }, clearance: 2, min: { w: 7, h: 6 }, size: { w: 10, h: 8 },
    furnish: [F('security-desk', 5, 2, 'middle'), F('weapon-locker', 2, 1, 'back'), F('weapon-locker', 2, 1, 'back'), F('ammo-crate', 1, 1, 'side'), F('sandbags', 2, 1, 'front'), F('barrier', 2, 1, 'front')],
  },
  {
    id: 'medical', name: 'Medical bay', group: 'Rooms', blurb: 'Beds, carts and cabinets', theme: 'medical', purposes: ['medical'], finish: 'epoxy-white',
    light: { color: 0xf0fbff, intensity: 0.9 }, min: { w: 7, h: 6 }, size: { w: 11, h: 8 },
    furnish: [F('medical-bed', 1, 2, 'back'), F('medical-bed', 1, 2, 'back'), F('medical-bed', 1, 2, 'back'), F('medical-cart', 1, 1, 'side'), F('cabinet', 1, 1, 'back'), F('specimen-tank', 1, 1, 'side')],
  },
  {
    id: 'dorm', name: 'Dormitory', group: 'Rooms', blurb: 'Bunks, lockers and a rug', theme: 'residential', purposes: ['sleep'], min: { w: 7, h: 6 }, size: { w: 11, h: 8 },
    light: { color: 0xffd8a0, intensity: 0.6 },
    furnish: [F('bunk', 1, 2, 'back'), F('bunk', 1, 2, 'back'), F('bunk', 1, 2, 'back'), F('bunk', 1, 2, 'back'), F('locker', 3, 1, 'side'), F('rug', 4, 3, 'middle')],
  },
  {
    id: 'mess', name: 'Mess hall', group: 'Rooms', blurb: 'Tables, a serving counter and a vending machine', theme: 'cafeteria', purposes: ['eat', 'social'], min: { w: 9, h: 7 }, size: { w: 14, h: 10 },
    light: { color: 0xfff2d8, intensity: 0.85 },
    furnish: [F('counter', 4, 1, 'back'), F('vending', 2, 1, 'back'), F('cafeteria-table', 4, 2, 'middle'), F('cafeteria-table', 4, 2, 'middle'), F('water-cooler', 1, 1, 'side')],
  },
  {
    id: 'quarters', name: 'Private quarters', group: 'Rooms', blurb: 'Bed, armchairs, fireplace and books', theme: 'quarters', purposes: ['sleep', 'read'], finish: 'herringbone',
    light: { color: 0xffc98a, intensity: 0.65 }, clearance: 3, min: { w: 7, h: 6 }, size: { w: 10, h: 8 },
    furnish: [F('bed', 2, 3, 'back'), F('fireplace', 3, 1, 'back'), F('bookshelf', 3, 1, 'back'), F('armchair', 1, 1, 'middle'), F('armchair', 1, 1, 'middle'), F('rug', 4, 3, 'middle'), F('side-table', 1, 1, 'side')],
  },
  {
    id: 'library', name: 'Library', group: 'Rooms', blurb: 'Bookshelves, reading chairs and a globe', theme: 'library', purposes: ['read'], finish: 'herringbone',
    light: { color: 0xffd8a0, intensity: 0.7 }, min: { w: 7, h: 6 }, size: { w: 11, h: 8 },
    furnish: [F('bookshelf', 3, 1, 'back'), F('bookshelf', 3, 1, 'back'), F('armchair', 1, 1, 'middle'), F('armchair', 1, 1, 'middle'), F('globe', 1, 1, 'side'), F('table', 3, 2, 'middle')],
  },
  {
    id: 'interview', name: 'Interview room', group: 'Rooms', blurb: 'Table, two chairs, a one-way mirror feel', theme: 'interview', purposes: ['interview'], clearance: 1,
    light: { color: 0xfff2d8, intensity: 0.75 }, min: { w: 6, h: 5 }, size: { w: 8, h: 7 },
    furnish: [F('interview-table', 4, 2, 'middle'), F('chair', 1, 1, 'middle'), F('chair', 1, 1, 'middle'), F('light-panel', 1, 1, 'middle')],
  },
  {
    id: 'empty', name: 'Empty room', group: 'Rooms', blurb: 'Walls, a door and nothing else', theme: 'experiment', purposes: ['work'], min: { w: 3, h: 3 }, size: { w: 8, h: 7 },
    light: { color: 0xf4f6ff, intensity: 0.8 }, furnish: [],
  },
];

/** Ceiling lights spread over a room. */
export function roomLights(b: Rect, color: number, intensity: number, spacing = 6): LightDef[] {
  const out: LightDef[] = [];
  const nx = Math.max(1, Math.round(b.w / spacing));
  const ny = Math.max(1, Math.round(b.h / spacing));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) out.push({ x: b.x + ((i + 0.5) * b.w) / nx, y: b.y + ((j + 0.5) * b.h) / ny, radius: Math.max(4, Math.min(9, spacing * 0.9)), color, intensity });
  return out;
}

export { type Door };
