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
  /** Row-major floor finish chosen in the Library ('' or missing = the room's own floor). */
  finish?: string[];
  /** Row-major wall type of walls standing on their own (WALL_STYLES id; '' or missing = standard). */
  walls?: string[];
}

/** Original wall IDs, kept for rooms and wall runs already on saved maps. */
const LEGACY_WALL_STYLES = [
  { id: 'panel', name: 'Facility panel', note: 'The standard grey panels with a navy base and light strip' },
  { id: 'walnut', name: 'Walnut panelling', note: 'Dark wood boards over a skirting' },
  { id: 'brick', name: 'Red brick', note: 'Old brick with pale mortar' },
  { id: 'tile', name: 'Clinical tile', note: 'White glazed tiles, pale green base' },
  { id: 'padded', name: 'Padded cell', note: 'Quilted white padding' },
  { id: 'concrete', name: 'Bare concrete', note: 'Poured grey concrete with form-tie holes' },
  { id: 'obsidian', name: 'Obsidian and gold', note: 'Black stone panels with gold trim' },
] as const;
/** The Library materials, in the order of the wall art sheet. */
export const LIBRARY_WALL_STYLES = [
  { id: 'material-ivory-frame', name: 'Framed ivory', note: 'Smooth ivory with an inset gold frame' },
  { id: 'material-ivory-grid', name: 'Ivory tile', note: 'Square ivory glazed tiles' },
  { id: 'material-gold-marble', name: 'Gold veined marble', note: 'Cream marble with gold veining' },
  { id: 'material-alloy', name: 'Alloy panel', note: 'Smooth steel with interlocking panel seams' },
  { id: 'material-brushed-steel', name: 'Brushed steel', note: 'Dark horizontal brushed metal' },
  { id: 'material-dark-oak', name: 'Dark oak', note: 'Rich brown raised wood panelling' },
  { id: 'material-mahogany', name: 'Mahogany', note: 'Deep red raised wood panelling' },
  { id: 'material-light-oak', name: 'Light oak', note: 'Pale raised wood panelling' },
  { id: 'material-sandstone', name: 'Sandstone', note: 'Warm stone blocks with an inset border' },
  { id: 'material-crimson', name: 'Framed crimson', note: 'Crimson panel with an ivory border' },
  { id: 'material-blue-glass', name: 'Blue glass panel', note: 'Decorative blue reflective panels' },
  { id: 'material-emerald-brick', name: 'Emerald brick', note: 'Glazed deep green masonry' },
  { id: 'material-terracotta', name: 'Terracotta brick', note: 'Warm red brick and dark mortar' },
  { id: 'material-riveted-concrete', name: 'Riveted concrete', note: 'Grey slabs with rows of form ties' },
  { id: 'material-plum-damask', name: 'Plum damask', note: 'Deep purple patterned panels' },
  { id: 'material-black-obsidian', name: 'Black obsidian', note: 'Polished black stone with gold veins and antique gold trim' },
] as const;

export const WALL_STYLES = [...LEGACY_WALL_STYLES, ...LIBRARY_WALL_STYLES] as const;
export type WallStyle = (typeof WALL_STYLES)[number]['id'];

/** Floors the Director can lay from the Library (drawn as 32 px patterns). */
export const FLOOR_FINISHES = [
  { id: 'lodge-checker', name: 'Lodge checkerboard', note: 'Black and white marble, the Masonic floor' },
  { id: 'obsidian-gold', name: 'Obsidian with gold inlay', note: 'Polished black stone, gold grid' },
  { id: 'eye-mosaic', name: 'Gilded diamond mosaic', note: 'Navy stone with gold diamonds' },
  { id: 'marble-white', name: 'White marble', note: 'Veined Carrara slabs' },
  { id: 'terrazzo', name: 'Terrazzo', note: 'Grey stone chips, polished' },
  { id: 'herringbone', name: 'Walnut herringbone', note: 'Dark parquet' },
  { id: 'tread-plate', name: 'Diamond tread plate', note: 'Military steel decking' },
  { id: 'hex-grate', name: 'Hex grating', note: 'Dark metal grate over the sub-floor' },
  { id: 'raised-panels', name: 'Raised floor panels', note: 'Perforated server-room tiles' },
  { id: 'bunker-concrete', name: 'Bunker concrete', note: 'Sealed slabs with expansion joints' },
  { id: 'hazard-stripe', name: 'Hazard stripes', note: 'Yellow and black warning floor' },
  { id: 'rubber-stud', name: 'Studded rubber', note: 'Olive drab anti-slip matting' },
  { id: 'epoxy-white', name: 'White lab epoxy', note: 'Seamless clean-room floor' },
  { id: 'command-navy', name: 'Command navy tiles', note: 'The facility standard, darker' },
  { id: 'oxblood-tile', name: 'Oxblood quarry tile', note: 'Deep red clay tiles' },
  { id: 'packed-earth', name: 'Packed earth', note: 'Trodden forest floor with leaves and stones' },
  { id: 'flagstone', name: 'Flagstones', note: 'Old grey stone slabs with moss in the joints' },
  { id: 'grass', name: 'Grass', note: 'Lawn: on a black map, lay it where you want ground' },
  { id: 'dirt', name: 'Bare dirt', note: 'Dry earth with clods and small stones' },
  { id: 'forest-floor', name: 'Forest floor', note: 'Dark soil under fallen leaves, twigs and moss' },
  { id: 'gravel', name: 'Gravel', note: 'Loose grey stones for paths and yards' },
] as const;
export type FloorFinish = (typeof FLOOR_FINISHES)[number]['id'];

/** The Director's light settings for a room. */
export interface RoomLighting {
  off?: boolean;
  /** Brightness multiplier, 0.2..1.6 (1 = as built). */
  level?: number;
  /** Colour override (0xRRGGBB). */
  color?: number;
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
  manualWalls?: boolean;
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
  /** The Director's light settings. */
  lighting?: RoomLighting;
  /** The room's wall type (WALL_STYLES id; missing = standard). */
  wall?: string;
  /** Where the room's name sign hangs on the map, in tiles (its centre); missing = no sign. */
  sign?: Vec2;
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
  /** Its style (DOOR_STYLES id). */
  kind: DoorKind;
}

/**
 * Door styles in the Library (Doors & windows), grouped by the wall type they are made for
 * (WALL_STYLES). w: tiles wide where the wall allows it (1: a single door, 2: a pair or a wide door).
 */
export const DOOR_STYLES = [
  { id: 'standard', name: 'Lab sliding doors', wall: 'panel', w: 2 },
  { id: 'security', name: 'Security door', wall: 'panel', w: 2 },
  { id: 'blast', name: 'Blast door', wall: 'panel', w: 2 },
  { id: 'airlock', name: 'Airlock', wall: 'panel', w: 2 },
  { id: 'oak', name: 'Oak panel door', wall: 'walnut', w: 1 },
  { id: 'library-doors', name: 'Library double doors', wall: 'walnut', w: 2 },
  { id: 'study', name: 'Study door', wall: 'walnut', w: 1 },
  { id: 'arched', name: 'Arched oak door', wall: 'walnut', w: 1 },
  { id: 'warehouse', name: 'Warehouse shutter', wall: 'brick', w: 2 },
  { id: 'barn', name: 'Barn doors', wall: 'brick', w: 2 },
  { id: 'fire-exit', name: 'Fire exit', wall: 'brick', w: 1 },
  { id: 'ward', name: 'Ward swing doors', wall: 'tile', w: 2 },
  { id: 'cleanroom', name: 'Clean-room door', wall: 'tile', w: 1 },
  { id: 'surgery', name: 'Surgery doors', wall: 'tile', w: 2 },
  { id: 'glass-slide', name: 'Glass sliding doors', wall: 'tile', w: 2 },
  { id: 'cell', name: 'Cell door', wall: 'padded', w: 1 },
  { id: 'padded-door', name: 'Padded door', wall: 'padded', w: 1 },
  { id: 'isolation', name: 'Isolation hatch', wall: 'padded', w: 1 },
  { id: 'bunker', name: 'Bunker door', wall: 'concrete', w: 1 },
  { id: 'vault', name: 'Vault door', wall: 'concrete', w: 2 },
  { id: 'rusted', name: 'Rusted steel door', wall: 'concrete', w: 1 },
  { id: 'gilded', name: 'Gilded doors', wall: 'obsidian', w: 2 },
  { id: 'temple', name: 'Temple doors', wall: 'obsidian', w: 2 },
  { id: 'lodge', name: 'Lodge door', wall: 'obsidian', w: 1 },
  { id: 'crypt', name: 'Crypt gate', wall: 'obsidian', w: 2 },
] as const;
export type DoorKind = (typeof DOOR_STYLES)[number]['id'];

/**
 * A window set into a wall: a pane of one of the Library's styles across one to three wall tiles
 * (glass tiles: walls that can be seen through). Like a door it shows on every face of its wall.
 */
export interface FacilityWindow {
  id: ID;
  floorId: ID;
  tiles: Vec2[];
  /** horizontal: in a wall running across (a back or front wall); vertical: in a side wall. */
  orientation: 'horizontal' | 'vertical';
  kind: WindowKind;
}

/** Window styles in the Library (Windows). w: tiles wide where the wall allows it. */
export const WINDOW_STYLES = [
  { id: 'lab-window', name: 'Lab window', w: 1 },
  { id: 'observation', name: 'Observation glass', w: 3 },
  { id: 'porthole', name: 'Porthole', w: 1 },
  { id: 'blast-window', name: 'Blast window', w: 1 },
  { id: 'control', name: 'Control-room glass', w: 2 },
  { id: 'sash', name: 'Sash window', w: 1 },
  { id: 'casement', name: 'Casement window', w: 1 },
  { id: 'leaded', name: 'Leaded library window', w: 1 },
  { id: 'arched-window', name: 'Arched window', w: 1 },
  { id: 'picture', name: 'Picture window', w: 2 },
  { id: 'factory', name: 'Factory grid window', w: 2 },
  { id: 'clerestory', name: 'Clerestory strip', w: 3 },
  { id: 'barred', name: 'Barred window', w: 1 },
  { id: 'glass-block', name: 'Glass block window', w: 1 },
  { id: 'frosted', name: 'Frosted window', w: 1 },
  { id: 'viewing', name: 'Clean-room viewing panel', w: 2 },
  { id: 'blinds', name: 'Window with blinds', w: 1 },
  { id: 'cell-slot', name: 'Cell slot', w: 1 },
  { id: 'wired', name: 'Wired-glass window', w: 1 },
  { id: 'bunker-slit', name: 'Bunker slit', w: 2 },
  { id: 'shuttered', name: 'Shuttered window', w: 1 },
  { id: 'boarded', name: 'Boarded-up window', w: 1 },
  { id: 'stained', name: 'Stained glass', w: 1 },
  { id: 'rose', name: 'Rose window', w: 1 },
  { id: 'lancet', name: 'Gothic lancet', w: 1 },
] as const;
export type WindowKind = (typeof WINDOW_STYLES)[number]['id'];

export type FacilityObjectType =
  /** An animated special effect (sprite: 'fx:<effect>'; settings in FacilityObject.fx). */
  | 'fx'
  /** A piece on the grounds outside the building (sprite: 'g:<kind>'). */
  | 'grounds'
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
  /** Drawn mirrored (cars parked facing the other way). */
  flip?: boolean;
  /** For special effects: when the animation plays. */
  fx?: FxSettings;
  /**
   * Floor the piece's art covers beyond its footprint, made impassable: [dx, dy, w, h] from the
   * piece's x, y (a wall or a backdrop drawn as one piece; people standing there would be hidden).
   */
  blocks?: [number, number, number, number][];
}

/**
 * When a special effect plays. always: all the time (one-shot effects repeat every few seconds);
 * every: once every `every` seconds; night: after dark; events: while one of `events` is on (in
 * its room, or facility-wide); experiment: while an experiment runs in its room; manual: only
 * when the Director presses Play.
 */
export interface FxSettings {
  mode: 'always' | 'every' | 'night' | 'events' | 'experiment' | 'manual';
  every?: number;
  events?: ('alarm' | 'lockdown' | 'blackout' | 'power-flicker' | 'strange-noise' | 'announcement')[];
  /** Playback speed (1 = as made). */
  speed?: number;
}

/** roomId of pieces on the grounds outside the building. */
export const GROUNDS = 'grounds';

export interface SurveillanceCamera {
  id: ID;
  name: string;
  floorId: ID;
  roomId?: ID;
  center: Vec2; // tile coords
  zoom: number;
  enabled: boolean;
}

/** A ready-made layout placed on a map you build, kept as one block (facility/placed.ts). */
export interface PlacedLayout {
  id: ID;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Facility {
  floors: FacilityFloor[];
  rooms: Room[];
  hallways: Hallway[];
  doors: Door[];
  /** Windows from the Library, set into walls (maps from before windows had styles have none). */
  windows?: FacilityWindow[];
  objects: FacilityObject[];
  cameras: SurveillanceCamera[];
  /** Bumped by every map edit, so renderers know to repaint. */
  rev?: number;
  /** Edited in the map editor: the automatic set dressing is never re-added. */
  edited?: boolean;
  /** 'open': a map built from scratch on open grass (no campus around it). */
  site?: 'campus' | 'open';
  /** The grounds outside the building have been turned into editable pieces. */
  groundsInit?: number;
  /** Open maps: what bare ground is: grass (the default for older maps) or nothing (black). Tiles can
   *  override it with the 'grass' or 'void' floor finish. */
  ground?: 'grass' | 'void';
  /** Light on this map: undefined follows the clock; scenes can stay day, dusk or night. */
  ambient?: 'day' | 'dusk' | 'night';
  /** Version of the licensed-art pieces placed into the facility (facility/extras.ts). */
  extras?: number;
  /** Ready-made layouts placed on this map, each movable as one block. */
  layouts?: PlacedLayout[];
}
