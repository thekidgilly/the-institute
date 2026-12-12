import type { ActivityKind } from './character';
import type { Clearance, Facing, ID, Rect, Vec2 } from './core';

/**
 * Tile codes in a floor grid.
 *  0 = rock (outside the building)
 *  1 = wall
 *  2 = room floor
 *  3 = hallway floor
 *  4 = door
 *  5 = glass wall (blocks movement, renders as one-way glass)
 */
export const TILE = {
  ROCK: 0,
  WALL: 1,
  FLOOR: 2,
  HALL: 3,
  DOOR: 4,
  GLASS: 5,
} as const;
export type TileCode = (typeof TILE)[keyof typeof TILE];

export interface FacilityFloor {
  id: ID;
  name: string;
  level: number;
  width: number;
  height: number;
  /** Row-major tile codes, length width * height. */
  tiles: number[];
  /** Row-major area index: room id, hallway id or '' for none. */
  areas: string[];
}

export type RoomTheme =
  | 'security'
  | 'command'
  | 'observation'
  | 'interview'
  | 'memory-lab'
  | 'simulation-lab'
  | 'isolation'
  | 'medical'
  | 'residential'
  | 'cafeteria'
  | 'archive'
  | 'hallway'
  | 'courtyard'
  | 'yard'
  | 'garden'
  | 'lecture'
  | 'library'
  | 'training'
  | 'experiment'
  | 'quarters';

/** What a room is used for. The engine uses purposes to pick rooms for activities. */
export type RoomPurpose =
  | 'security'
  | 'command'
  | 'observe'
  | 'interview'
  | 'experiment'
  | 'isolation'
  | 'medical'
  | 'sleep'
  | 'eat'
  | 'social'
  | 'read'
  | 'work';

export interface LightDef {
  x: number; // tile coords (may be fractional)
  y: number;
  radius: number; // tiles
  color: number; // 0xRRGGBB
  intensity: number; // 0..1
  flicker?: number; // 0..1 chance of flicker per second
}

export interface Room {
  id: ID;
  code: string; // room identification plate, e.g. "B3-01"
  name: string;
  floorId: ID;
  bounds: Rect; // interior tiles
  theme: RoomTheme;
  purposes: RoomPurpose[];
  accessLevel: Clearance;
  capacity: number;
  lights: LightDef[];
  description: string;
  /** Open-air area (courtyard, yard, garden): lit by the sky, bounded by hedges rather than walls. */
  outdoor?: boolean;
}

export interface Hallway {
  id: ID;
  name: string;
  floorId: ID;
  rects: Rect[];
  lights: LightDef[];
  /** Open-air path. */
  outdoor?: boolean;
}

export interface Door {
  id: ID;
  floorId: ID;
  tiles: Vec2[];
  orientation: 'horizontal' | 'vertical'; // horizontal = in a north/south wall
  /** Area ids on each side (room id or hallway id). */
  areaA: ID;
  areaB: ID;
  locked: boolean;
  /** Derived from the rooms it joins; can be raised by the Director. */
  accessLevel: Clearance;
  kind: 'standard' | 'security' | 'blast';
}

export type FacilityObjectType =
  | 'desk'
  | 'console'
  | 'crt-bank'
  | 'chair'
  | 'bed'
  | 'bunk'
  | 'locker'
  | 'table'
  | 'cafeteria-table'
  | 'counter'
  | 'bookshelf'
  | 'filing-cabinet'
  | 'medical-bed'
  | 'medical-cart'
  | 'memory-chair'
  | 'sim-pod'
  | 'reel-computer'
  | 'interview-table'
  | 'cot'
  | 'plant'
  | 'water-cooler'
  | 'security-desk'
  | 'metal-detector'
  | 'map-table'
  | 'crate'
  | 'vending'
  | 'sofa'
  | 'radio'
  | 'elevator'
  | 'drain'
  | 'rug'
  | 'bench'
  | 'planter'
  | 'tree'
  | 'picnic-table'
  | 'lamp-post'
  | 'fountain'
  | 'podium'
  | 'seat-row'
  | 'stage'
  | 'screen'
  | 'command-dais'
  | 'training-rig'
  | 'armchair'
  | 'fireplace'
  | 'globe'
  // The Head Doctor's streaming lounge.
  | 'stream-desk'
  | 'monitor-wall'
  | 'gaming-chair'
  | 'sectional'
  | 'coffee-table'
  | 'mini-bar'
  | 'server-rack'
  | 'floor-lamp'
  // Set dressing added along the walls (facility/decor.ts): fills the rooms, never used by anyone.
  | 'shelf'
  | 'cabinet'
  | 'boxes'
  | 'bin'
  | 'printer'
  | 'lab-bench'
  | 'equipment-rack'
  | 'specimen-tank'
  | 'side-table'
  | 'wardrobe'
  | 'workstation'
  // Map editor library (2026-12-12): ceremony, ritual, military, office, lab and lighting pieces.
  | 'altar'
  | 'candelabra'
  | 'ritual-circle'
  | 'eye-banner'
  | 'obelisk'
  | 'brazier'
  | 'hooded-statue'
  | 'lectern'
  | 'mic-stand'
  | 'flag-stand'
  | 'weapon-locker'
  | 'sandbags'
  | 'ammo-crate'
  | 'radar-console'
  | 'barrier'
  | 'office-chair'
  | 'whiteboard'
  | 'monitor-desk'
  | 'fume-hood'
  | 'light-panel'
  | 'spotlight'
  // A piece of licensed art (FacilityObject.sprite names the atlas frame).
  | 'prop';

export interface InteractionSpot {
  /** Tile the character stands on (must be walkable). */
  tile: Vec2;
  facing: Facing;
  activities: ActivityKind[];
}

export interface FacilityObject {
  id: ID;
  floorId: ID;
  roomId: ID;
  type: FacilityObjectType;
  x: number;
  y: number;
  w: number;
  h: number;
  blocking: boolean;
  /** Optional visual variant index. */
  variant?: number;
  spots: InteractionSpot[];
  label?: string;
  /** For 'prop' objects: the licensed atlas frame to draw. */
  sprite?: string;
}

export interface SurveillanceCamera {
  id: ID;
  name: string;
  floorId: ID;
  roomId?: ID;
  center: Vec2; // tile coords
  zoom: number;
  enabled: boolean;
}

export interface Facility {
  floors: FacilityFloor[];
  rooms: Room[];
  hallways: Hallway[];
  doors: Door[];
  objects: FacilityObject[];
  cameras: SurveillanceCamera[];
  /** Bumped by every map edit, so renderers know to repaint. */
  rev?: number;
  /** Edited in the map editor: the automatic set dressing is never re-added. */
  edited?: boolean;
  /** Version of the licensed-art pieces placed into the facility (facility/extras.ts). */
  extras?: number;
}
