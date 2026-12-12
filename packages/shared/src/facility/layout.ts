/**
 * The handcrafted facility: the main building of THE INSTITUTE, a training and research campus.
 *
 * Every coordinate here was placed by hand (spec §6: "Do not randomly generate the first building").
 * Rooms are interior rectangles; walls are added automatically around floors by buildFacility().
 *
 *   x: 0        22 26          47      55      74 78          97                  122
 *   y 2  SECURITY │ LECTURE HALL │ARCHIVE│DIRECTOR'S│ │QUARTERS    │ LIBRARY
 *                 │ (stage,      ├───────┴COMMAND───┤ ├────────────┤
 *                 │  tiered      │  TRAINING HALL    │ │MEMORY LAB  │
 *                 │  seating)    │  (glass gallery)  │ │            │
 *   y 24 ═══════════════════════ MAIN CORRIDOR ═══════════════════════════════════
 *        DORM A   │ CAFETERIA    │OBS║INTERVIEW      │ │SIMULATION SUITE│ MEDICAL
 *        DORM B   │ ─── INNER COURTYARD (open air) ──│ ├═══ LAB CORRIDOR ════════
 *                 │                                  │ │EXP. A │ EXP. B │  ISOLATION
 *   y 50   ─────── RECREATION YARD ────── path ── GARDEN
 *
 * The Director's Command looks down into the Training Hall through glass. The Classified Archive
 * opens only into the Director's Command; the Director's Quarters are off the east corridor.
 */
import type { Clearance, Rect, Vec2 } from '../types/core';
import type {
  FacilityObjectType,
  InteractionSpot,
  LightDef,
  RoomPurpose,
  RoomTheme,
} from '../types/facility';

export const FLOOR_ID = 'floor-b3';
export const FLOOR_NAME = 'Level B-3';
export const GRID_W = 124;
export const GRID_H = 64;

/** The painted games court in the Recreation Yard (tiles). */
export const YARD_COURT = { x: 12, y: 52, w: 16, h: 8 };

export interface RoomDef {
  id: string;
  code: string;
  name: string;
  bounds: Rect;
  theme: RoomTheme;
  purposes: RoomPurpose[];
  accessLevel: Clearance;
  capacity: number;
  lightColor: number;
  lightIntensity: number;
  lightSpacing: number;
  extraLights?: LightDef[];
  description: string;
  outdoor?: boolean;
}

export const ROOM_DEFS: RoomDef[] = [
  {
    id: 'security',
    code: 'B3-01',
    name: 'Main Security',
    bounds: { x: 2, y: 2, w: 19, h: 21 },
    theme: 'security',
    purposes: ['security', 'work'],
    accessLevel: 1,
    capacity: 8,
    lightColor: 0xdfe6f2,
    lightIntensity: 0.85,
    lightSpacing: 7,
    extraLights: [{ x: 16, y: 3, radius: 3, color: 0x7dffa8, intensity: 0.45 }],
    description: 'The entrance checkpoint and the only way in or out of the building. Guards log every movement.',
  },
  {
    id: 'lecture',
    code: 'B3-02',
    name: 'Lecture Hall',
    bounds: { x: 26, y: 2, w: 20, h: 21 },
    theme: 'lecture',
    purposes: ['social', 'observe', 'work'],
    accessLevel: 0,
    capacity: 44,
    lightColor: 0xffd8a8,
    lightIntensity: 0.55,
    lightSpacing: 8,
    extraLights: [
      { x: 35.5, y: 3.5, radius: 4.5, color: 0xfff0d0, intensity: 0.95 },
      { x: 30, y: 4, radius: 2.5, color: 0xffc070, intensity: 0.5 },
      { x: 41, y: 4, radius: 2.5, color: 0xffc070, intensity: 0.5 },
    ],
    description: 'Tiered seats facing a stage and lectern. The Head Doctor addresses the students here.',
  },
  {
    id: 'archive',
    code: 'B3-03',
    name: 'Classified Archive',
    bounds: { x: 47, y: 2, w: 7, h: 9 },
    theme: 'archive',
    purposes: ['read'],
    accessLevel: 3,
    capacity: 3,
    lightColor: 0xffb25a,
    lightIntensity: 0.55,
    lightSpacing: 6,
    description: "Restricted records. Reachable only through the Director's Command. Director clearance required.",
  },
  {
    id: 'command',
    code: 'B3-04',
    name: "Director's Command",
    bounds: { x: 55, y: 2, w: 18, h: 9 },
    theme: 'command',
    purposes: ['command', 'work', 'observe'],
    accessLevel: 2,
    capacity: 8,
    lightColor: 0xffc27a,
    lightIntensity: 0.6,
    lightSpacing: 7,
    extraLights: [
      { x: 64.5, y: 6.2, radius: 2.4, color: 0xfff2e0, intensity: 0.55 },
      { x: 59, y: 8.5, radius: 3.5, color: 0xffd9a0, intensity: 0.5 },
    ],
    description: 'The Head Doctor\'s control room and streaming lounge. A broadcast wall of screens over his streaming desk, a sectional and bar by the glass gallery over the Training Hall.',
  },
  {
    id: 'training',
    code: 'B3-05',
    name: 'Training Hall',
    bounds: { x: 47, y: 12, w: 26, h: 11 },
    theme: 'training',
    purposes: ['experiment'],
    accessLevel: 0,
    capacity: 12,
    lightColor: 0xe8f0ff,
    lightIntensity: 0.8,
    lightSpacing: 7,
    extraLights: [
      { x: 48, y: 17, radius: 2.5, color: 0xff5a4a, intensity: 0.35 },
      { x: 72, y: 17, radius: 2.5, color: 0x6fe3ff, intensity: 0.35 },
    ],
    description: 'A steel-gridded hall for drills and trials, watched through glass from the Director\'s Command.',
  },
  {
    id: 'quarters',
    code: 'B3-06',
    name: "Director's Quarters",
    bounds: { x: 78, y: 2, w: 18, h: 8 },
    theme: 'quarters',
    purposes: ['sleep', 'read'],
    accessLevel: 3,
    capacity: 2,
    lightColor: 0xffc890,
    lightIntensity: 0.6,
    lightSpacing: 7,
    extraLights: [{ x: 87.5, y: 2.6, radius: 3.5, color: 0xff9a4a, intensity: 0.7, flicker: 0.15 }],
    description: 'Private rooms of the Head Doctor: a fireplace, a writing desk, books and a bed.',
  },
  {
    id: 'memory-lab',
    code: 'B3-07',
    name: 'Memory Laboratory',
    bounds: { x: 78, y: 11, w: 18, h: 12 },
    theme: 'memory-lab',
    purposes: ['experiment', 'work'],
    accessLevel: 0,
    capacity: 8,
    lightColor: 0x9adcff,
    lightIntensity: 0.75,
    lightSpacing: 6,
    description: 'Reclining chairs under electrode crowns, tape banks and a monitoring console.',
  },
  {
    id: 'library',
    code: 'B3-08',
    name: 'Library',
    bounds: { x: 97, y: 2, w: 25, h: 21 },
    theme: 'library',
    purposes: ['read', 'social'],
    accessLevel: 0,
    capacity: 20,
    lightColor: 0xffd49a,
    lightIntensity: 0.7,
    lightSpacing: 7,
    extraLights: [{ x: 117.5, y: 2.8, radius: 3.5, color: 0xff9a4a, intensity: 0.7, flicker: 0.15 }],
    description: 'Shelves to the ceiling, reading tables and armchairs by the fire. Some volumes are missing pages.',
  },
  {
    id: 'res-a',
    code: 'B3-09',
    name: 'Dormitory A',
    bounds: { x: 2, y: 28, w: 19, h: 10 },
    theme: 'residential',
    purposes: ['sleep', 'social', 'read'],
    accessLevel: 0,
    capacity: 6,
    lightColor: 0xffd49a,
    lightIntensity: 0.7,
    lightSpacing: 7,
    description: 'Student sleeping quarters. Six bunks, a common table, a radio that only gets one station.',
  },
  {
    id: 'res-b',
    code: 'B3-10',
    name: 'Dormitory B',
    bounds: { x: 2, y: 39, w: 19, h: 10 },
    theme: 'residential',
    purposes: ['sleep', 'social', 'read'],
    accessLevel: 0,
    capacity: 8,
    lightColor: 0xffcf8e,
    lightIntensity: 0.65,
    lightSpacing: 7,
    description: 'Staff and overflow sleeping quarters. Eight bunks and a reading corner.',
  },
  {
    id: 'cafeteria',
    code: 'B3-11',
    name: 'Cafeteria',
    bounds: { x: 26, y: 28, w: 22, h: 12 },
    theme: 'cafeteria',
    purposes: ['eat', 'social'],
    accessLevel: 0,
    capacity: 24,
    lightColor: 0xfff0c4,
    lightIntensity: 0.85,
    lightSpacing: 6,
    description: 'Long tables, a serving counter and a vending machine. Glass doors open onto the courtyard.',
  },
  {
    id: 'observation',
    code: 'B3-12',
    name: 'Observation Room',
    bounds: { x: 49, y: 28, w: 8, h: 12 },
    theme: 'observation',
    purposes: ['observe', 'work'],
    accessLevel: 1,
    capacity: 4,
    lightColor: 0x9fb4cc,
    lightIntensity: 0.45,
    lightSpacing: 7,
    description: 'Dark room behind the one-way glass of the Interview Room. Recording equipment, one sofa.',
  },
  {
    id: 'interview',
    code: 'B3-13',
    name: 'Interview Room',
    bounds: { x: 58, y: 28, w: 15, h: 12 },
    theme: 'interview',
    purposes: ['interview'],
    accessLevel: 0,
    capacity: 4,
    lightColor: 0xfff0cc,
    lightIntensity: 0.95,
    lightSpacing: 20,
    extraLights: [{ x: 65, y: 33, radius: 4, color: 0xfff6dd, intensity: 0.9, flicker: 0.02 }],
    description: 'A table, two chairs, a microphone and a mirror that is not a mirror.',
  },
  {
    id: 'sim-lab',
    code: 'B3-14',
    name: 'Simulation Suite',
    bounds: { x: 78, y: 28, w: 22, h: 11 },
    theme: 'simulation-lab',
    purposes: ['experiment', 'work'],
    accessLevel: 0,
    capacity: 8,
    lightColor: 0xa6ffbf,
    lightIntensity: 0.6,
    lightSpacing: 6,
    extraLights: [
      { x: 81, y: 31, radius: 2.5, color: 0x6dff9a, intensity: 0.5, flicker: 0.03 },
      { x: 84, y: 31, radius: 2.5, color: 0x6dff9a, intensity: 0.5 },
      { x: 91, y: 31, radius: 2.5, color: 0x6dff9a, intensity: 0.5 },
      { x: 94, y: 31, radius: 2.5, color: 0x6dff9a, intensity: 0.5 },
    ],
    description: 'Sensory isolation pods and scenario consoles. Students experience constructed environments here.',
  },
  {
    id: 'medical',
    code: 'B3-15',
    name: 'Medical Bay',
    bounds: { x: 101, y: 28, w: 21, h: 11 },
    theme: 'medical',
    purposes: ['medical', 'work'],
    accessLevel: 0,
    capacity: 7,
    lightColor: 0xeef8ff,
    lightIntensity: 0.62,
    lightSpacing: 7,
    description: 'Examination beds, a records desk and the facility physician.',
  },
  {
    id: 'exp-a',
    code: 'B3-16',
    name: 'Experiment Chamber A',
    bounds: { x: 78, y: 44, w: 12, h: 9 },
    theme: 'experiment',
    purposes: ['experiment'],
    accessLevel: 0,
    capacity: 3,
    lightColor: 0xf2f6ff,
    lightIntensity: 0.85,
    lightSpacing: 20,
    extraLights: [{ x: 81.5, y: 48.5, radius: 3, color: 0xfff6e0, intensity: 0.8 }],
    description: 'A white chamber with a restraint chair, a drain and a camera in every corner.',
  },
  {
    id: 'exp-b',
    code: 'B3-17',
    name: 'Experiment Chamber B',
    bounds: { x: 91, y: 44, w: 12, h: 9 },
    theme: 'experiment',
    purposes: ['experiment'],
    accessLevel: 0,
    capacity: 3,
    lightColor: 0xe6f6ff,
    lightIntensity: 0.8,
    lightSpacing: 20,
    extraLights: [{ x: 96, y: 48, radius: 3, color: 0x9fe8ff, intensity: 0.7, flicker: 0.04 }],
    description: 'A sealed chamber built around a single sensory pod.',
  },
  {
    id: 'isolation',
    code: 'B3-18',
    name: 'Isolation Room',
    bounds: { x: 110, y: 44, w: 12, h: 8 },
    theme: 'isolation',
    purposes: ['isolation'],
    accessLevel: 2,
    capacity: 1,
    lightColor: 0xd2dbc4,
    lightIntensity: 0.4,
    lightSpacing: 20,
    extraLights: [{ x: 116, y: 47.5, radius: 4, color: 0xd8e2c8, intensity: 0.55, flicker: 0.12 }],
    description: 'Padded walls, a cot and a drain. At the far end of the lab corridor, behind a heavy door.',
  },
  // ---- Open-air areas. Students can walk out, sit, talk and read here like any other room.
  {
    id: 'courtyard',
    code: 'B3-19',
    name: 'Inner Courtyard',
    bounds: { x: 26, y: 41, w: 47, h: 8 },
    theme: 'courtyard',
    purposes: ['social', 'read'],
    accessLevel: 0,
    capacity: 20,
    lightColor: 0xffd8a0,
    lightIntensity: 0.6,
    lightSpacing: 9,
    outdoor: true,
    description: 'An open-air atrium enclosed by the building. Stone paving, a fountain, benches under old maples.',
  },
  {
    id: 'yard',
    code: 'B3-20',
    name: 'Recreation Yard',
    bounds: { x: 8, y: 50, w: 53, h: 12 },
    theme: 'yard',
    purposes: ['social'],
    accessLevel: 0,
    capacity: 24,
    lightColor: 0xffcf8a,
    lightIntensity: 0.6,
    lightSpacing: 10,
    outdoor: true,
    description: 'Mown lawn and a painted court behind clipped hedges. Picnic tables. The fence line shows through the trees.',
  },
  {
    id: 'garden',
    code: 'B3-21',
    name: 'Contemplation Garden',
    bounds: { x: 62, y: 51, w: 15, h: 11 },
    theme: 'garden',
    purposes: ['read', 'social'],
    accessLevel: 0,
    capacity: 8,
    lightColor: 0xffd8a0,
    lightIntensity: 0.55,
    lightSpacing: 8,
    outdoor: true,
    description: 'Gravel walks between flower beds, two benches and a pair of pines. Quiet, and watched.',
  },
];

export interface HallwayDef {
  id: string;
  name: string;
  rects: Rect[];
  outdoor?: boolean;
}

export const HALLWAY_DEFS: HallwayDef[] = [
  { id: 'hall-main', name: 'Main Corridor', rects: [{ x: 2, y: 24, w: 120, h: 3 }] },
  { id: 'hall-west', name: 'West Corridor', rects: [{ x: 22, y: 2, w: 3, h: 47 }] },
  {
    id: 'hall-east',
    name: 'East Corridor',
    rects: [
      { x: 74, y: 2, w: 3, h: 47 },
      { x: 77, y: 40, w: 45, h: 3 },
    ],
  },
  { id: 'path-garden', name: 'Garden Walk', rects: [{ x: 61, y: 54, w: 1, h: 3 }], outdoor: true },
];

export interface DoorDef {
  id: string;
  tiles: Vec2[];
  a: string;
  b: string;
  kind?: 'standard' | 'security' | 'blast';
  locked?: boolean;
}

const v = (x: number, y: number): Vec2 => ({ x, y });

export const DOOR_DEFS: DoorDef[] = [
  { id: 'd-sec-west', tiles: [v(21, 12), v(21, 13)], a: 'security', b: 'hall-west', kind: 'security' },
  { id: 'd-sec-main', tiles: [v(10, 23), v(11, 23)], a: 'security', b: 'hall-main', kind: 'security' },
  { id: 'd-lec-west', tiles: [v(25, 11), v(25, 12)], a: 'lecture', b: 'hall-west' },
  { id: 'd-lec-main', tiles: [v(35, 23), v(36, 23)], a: 'lecture', b: 'hall-main' },
  { id: 'd-cmd-archive', tiles: [v(54, 6)], a: 'command', b: 'archive', kind: 'blast' },
  { id: 'd-cmd-east', tiles: [v(73, 5), v(73, 6)], a: 'command', b: 'hall-east', kind: 'security' },
  { id: 'd-train-main', tiles: [v(59, 23), v(60, 23)], a: 'training', b: 'hall-main', kind: 'security' },
  { id: 'd-train-east', tiles: [v(73, 17), v(73, 18)], a: 'training', b: 'hall-east', kind: 'security' },
  { id: 'd-quarters', tiles: [v(77, 5), v(77, 6)], a: 'quarters', b: 'hall-east', kind: 'security' },
  { id: 'd-mem-east', tiles: [v(77, 15), v(77, 16)], a: 'memory-lab', b: 'hall-east' },
  { id: 'd-mem-main', tiles: [v(86, 23), v(87, 23)], a: 'memory-lab', b: 'hall-main' },
  { id: 'd-lib-main', tiles: [v(108, 23), v(109, 23)], a: 'library', b: 'hall-main' },
  { id: 'd-lib-west', tiles: [v(100, 23), v(101, 23)], a: 'library', b: 'hall-main' },
  { id: 'd-resa-main', tiles: [v(10, 27), v(11, 27)], a: 'res-a', b: 'hall-main' },
  { id: 'd-resa-west', tiles: [v(21, 32), v(21, 33)], a: 'res-a', b: 'hall-west' },
  { id: 'd-resb-west', tiles: [v(21, 43), v(21, 44)], a: 'res-b', b: 'hall-west' },
  { id: 'd-caf-main', tiles: [v(36, 27), v(37, 27)], a: 'cafeteria', b: 'hall-main' },
  { id: 'd-caf-west', tiles: [v(25, 33), v(25, 34)], a: 'cafeteria', b: 'hall-west' },
  { id: 'd-obs-main', tiles: [v(52, 27), v(53, 27)], a: 'observation', b: 'hall-main' },
  { id: 'd-int-main', tiles: [v(64, 27), v(65, 27)], a: 'interview', b: 'hall-main' },
  { id: 'd-sim-east', tiles: [v(77, 32), v(77, 33)], a: 'sim-lab', b: 'hall-east' },
  { id: 'd-sim-main', tiles: [v(88, 27), v(89, 27)], a: 'sim-lab', b: 'hall-main' },
  { id: 'd-med-main', tiles: [v(110, 27), v(111, 27)], a: 'medical', b: 'hall-main' },
  { id: 'd-med-lab', tiles: [v(112, 39), v(113, 39)], a: 'medical', b: 'hall-east' },
  { id: 'd-expa', tiles: [v(83, 43), v(84, 43)], a: 'exp-a', b: 'hall-east', kind: 'security' },
  { id: 'd-expb', tiles: [v(96, 43), v(97, 43)], a: 'exp-b', b: 'hall-east', kind: 'security' },
  { id: 'd-iso', tiles: [v(115, 43), v(116, 43)], a: 'isolation', b: 'hall-east', kind: 'blast' },
  // Glass doors out to the open air.
  { id: 'd-court-west', tiles: [v(25, 44), v(25, 45)], a: 'courtyard', b: 'hall-west' },
  { id: 'd-court-east', tiles: [v(73, 43), v(73, 44)], a: 'courtyard', b: 'hall-east' },
  { id: 'd-caf-court', tiles: [v(36, 40), v(37, 40)], a: 'cafeteria', b: 'courtyard' },
  { id: 'd-court-yard', tiles: [v(48, 49), v(49, 49)], a: 'courtyard', b: 'yard' },
];

/** One-way glass: the Director's gallery over the Training Hall, and Observation over Interview. */
export const GLASS_TILES: Vec2[] = [
  ...Array.from({ length: 16 }, (_, i) => v(56 + i, 11)),
  ...[30, 31, 32, 33, 34, 35, 36, 37].map((y) => v(57, y)),
];

export interface ObjectDef {
  room: string;
  type: FacilityObjectType;
  x: number;
  y: number;
  w?: number;
  h?: number;
  blocking?: boolean;
  spots?: InteractionSpot[];
  label?: string;
  variant?: number;
}

const s = (x: number, y: number, facing: InteractionSpot['facing'], activities: InteractionSpot['activities']): InteractionSpot => ({
  tile: v(x, y),
  facing,
  activities,
});

/** Beds/seats are walkable furniture: the character occupies the furniture tile itself. */
function bed(room: string, x: number, y: number, type: FacilityObjectType = 'bunk', acts: InteractionSpot['activities'] = ['sleep', 'rest']): ObjectDef {
  return { room, type, x, y, w: 1, h: 2, blocking: false, spots: [s(x, y + 1, 'up', acts)] };
}

function cafTable(x: number, y: number): ObjectDef {
  return {
    room: 'cafeteria',
    type: 'cafeteria-table',
    x,
    y,
    w: 4,
    h: 2,
    blocking: true,
    spots: [
      s(x + 1, y - 1, 'down', ['eat', 'socialize']),
      s(x + 2, y - 1, 'down', ['eat', 'socialize']),
      s(x + 1, y + 2, 'up', ['eat', 'socialize']),
      s(x + 2, y + 2, 'up', ['eat', 'socialize']),
    ],
  };
}

export const OBJECT_DEFS: ObjectDef[] = [
  // ---- Main Security ----
  { room: 'security', type: 'elevator', x: 4, y: 2, w: 4, h: 2, label: 'Elevator' },
  { room: 'security', type: 'crt-bank', x: 14, y: 2, w: 5, h: 1, spots: [s(15, 3, 'up', ['work', 'observe', 'patrol']), s(17, 3, 'up', ['work', 'observe'])] },
  { room: 'security', type: 'security-desk', x: 8, y: 8, w: 5, h: 2, spots: [s(9, 10, 'up', ['work', 'patrol']), s(11, 10, 'up', ['work'])] },
  { room: 'security', type: 'metal-detector', x: 9, y: 15, w: 3, h: 1, blocking: false },
  { room: 'security', type: 'locker', x: 2, y: 6, w: 1, h: 5, spots: [s(3, 8, 'left', ['rest'])] },
  { room: 'security', type: 'sofa', x: 14, y: 12, w: 4, h: 1, blocking: false, spots: [s(14, 12, 'down', ['rest', 'socialize']), s(16, 12, 'down', ['rest', 'socialize'])] },
  { room: 'security', type: 'table', x: 15, y: 18, w: 3, h: 2, spots: [s(16, 20, 'up', ['socialize', 'read']), s(14, 19, 'right', ['socialize', 'eat'])] },
  { room: 'security', type: 'radio', x: 18, y: 18, w: 1, h: 1 },
  { room: 'security', type: 'crate', x: 18, y: 21, w: 2, h: 2 },
  { room: 'security', type: 'plant', x: 20, y: 2, w: 1, h: 1 },
  { room: 'security', type: 'water-cooler', x: 2, y: 16, w: 1, h: 1, spots: [s(3, 16, 'left', ['socialize'])] },
  { room: 'security', type: 'rug', x: 8, y: 11, w: 5, h: 3, blocking: false },

  // ---- Lecture Hall: stage, lectern, tiered rows ----
  { room: 'lecture', type: 'screen', x: 29, y: 2, w: 14, h: 1, blocking: false },
  { room: 'lecture', type: 'stage', x: 29, y: 3, w: 14, h: 3, blocking: false },
  { room: 'lecture', type: 'podium', x: 35, y: 5, w: 2, h: 1, spots: [s(35, 4, 'down', ['work']), s(36, 4, 'down', ['work'])] },
  { room: 'lecture', type: 'rug', x: 35, y: 7, w: 2, h: 15, blocking: false },
  ...[8, 10, 12, 14, 16, 18].flatMap((y) => [
    { room: 'lecture', type: 'seat-row' as FacilityObjectType, x: 27, y, w: 8, h: 1, blocking: false, spots: [28, 30, 32, 34].map((x) => s(x, y, 'up', ['observe', 'rest', 'read'])) },
    { room: 'lecture', type: 'seat-row' as FacilityObjectType, x: 37, y, w: 8, h: 1, blocking: false, spots: [37, 39, 41, 43].map((x) => s(x, y, 'up', ['observe', 'rest', 'socialize'])) },
  ]),
  { room: 'lecture', type: 'plant', x: 26, y: 2, w: 1, h: 1 },
  { room: 'lecture', type: 'plant', x: 45, y: 2, w: 1, h: 1 },
  { room: 'lecture', type: 'plant', x: 45, y: 22, w: 1, h: 1 },

  // ---- Classified Archive ----
  { room: 'archive', type: 'filing-cabinet', x: 47, y: 2, w: 7, h: 1, spots: [s(48, 3, 'up', ['read', 'investigate']), s(51, 3, 'up', ['read'])] },
  { room: 'archive', type: 'bookshelf', x: 47, y: 5, w: 3, h: 1, spots: [s(48, 6, 'up', ['read'])] },
  { room: 'archive', type: 'bookshelf', x: 51, y: 5, w: 3, h: 1, spots: [s(52, 6, 'up', ['read'])] },
  { room: 'archive', type: 'table', x: 49, y: 8, w: 3, h: 2, spots: [s(48, 9, 'right', ['read', 'work']), s(52, 9, 'left', ['read', 'investigate'])] },

  // ---- Director's Command: monitor wall, streaming desk and a lounge over the Training Hall ----
  { room: 'command', type: 'plant', x: 55, y: 2, w: 1, h: 1 },
  { room: 'command', type: 'crt-bank', x: 56, y: 2, w: 4, h: 1, variant: 1, spots: [s(56, 3, 'up', ['work', 'observe']), s(58, 3, 'up', ['work', 'observe'])] },
  { room: 'command', type: 'monitor-wall', x: 60, y: 2, w: 9, h: 1, label: 'Broadcast wall' },
  { room: 'command', type: 'server-rack', x: 69, y: 2, w: 2, h: 1 },
  { room: 'command', type: 'plant', x: 72, y: 2, w: 1, h: 1 },
  {
    room: 'command',
    type: 'stream-desk',
    x: 60,
    y: 4,
    w: 9,
    h: 2,
    label: "Head Doctor's streaming desk",
    spots: [s(64, 6, 'up', ['work', 'observe']), s(61, 6, 'up', ['work']), s(67, 6, 'up', ['work', 'observe'])],
  },
  { room: 'command', type: 'gaming-chair', x: 64, y: 6, w: 1, h: 1, blocking: false },
  { room: 'command', type: 'rug', x: 56, y: 7, w: 6, h: 4, variant: 1, blocking: false },
  { room: 'command', type: 'coffee-table', x: 57, y: 8, w: 3, h: 2 },
  {
    room: 'command',
    type: 'sectional',
    x: 56,
    y: 8,
    w: 5,
    h: 3,
    blocking: false,
    spots: [s(56, 8, 'right', ['rest', 'socialize']), s(57, 10, 'up', ['rest', 'socialize', 'observe']), s(59, 10, 'up', ['rest', 'socialize', 'observe'])],
  },
  { room: 'command', type: 'floor-lamp', x: 61, y: 10, w: 1, h: 1 },
  { room: 'command', type: 'globe', x: 55, y: 10, w: 1, h: 1 },
  { room: 'command', type: 'mini-bar', x: 67, y: 10, w: 3, h: 1, spots: [s(68, 9, 'down', ['eat', 'socialize'])] },
  { room: 'command', type: 'floor-lamp', x: 70, y: 10, w: 1, h: 1 },
  { room: 'command', type: 'console', x: 72, y: 8, w: 1, h: 3, spots: [s(71, 9, 'right', ['work'])] },

  // ---- Training Hall ----
  { room: 'training', type: 'training-rig', x: 49, y: 14, w: 3, h: 2, variant: 2, blocking: false, spots: [s(50, 15, 'up', ['experiment'])] },
  { room: 'training', type: 'training-rig', x: 49, y: 18, w: 3, h: 2, variant: 2, blocking: false, spots: [s(50, 19, 'up', ['experiment'])] },
  { room: 'training', type: 'training-rig', x: 62, y: 16, w: 3, h: 2, variant: 2, blocking: false, spots: [s(63, 17, 'up', ['experiment'])] },
  { room: 'training', type: 'training-rig', x: 60, y: 13, w: 1, h: 1, variant: 1 },
  { room: 'training', type: 'training-rig', x: 64, y: 13, w: 1, h: 1, variant: 1 },
  { room: 'training', type: 'training-rig', x: 68, y: 13, w: 1, h: 1, variant: 1 },
  { room: 'training', type: 'training-rig', x: 55, y: 17, w: 2, h: 2, variant: 0 },
  { room: 'training', type: 'training-rig', x: 67, y: 19, w: 2, h: 2, variant: 0 },
  { room: 'training', type: 'locker', x: 47, y: 21, w: 3, h: 1 },

  // ---- Director's Quarters ----
  { room: 'quarters', type: 'bed', x: 93, y: 2, w: 2, h: 3, blocking: false, spots: [s(93, 4, 'up', ['sleep', 'rest'])] },
  { room: 'quarters', type: 'desk', x: 81, y: 3, w: 3, h: 1, spots: [s(82, 4, 'up', ['work', 'read'])] },
  { room: 'quarters', type: 'fireplace', x: 86, y: 2, w: 3, h: 1 },
  { room: 'quarters', type: 'rug', x: 85, y: 4, w: 5, h: 3, blocking: false },
  { room: 'quarters', type: 'armchair', x: 85, y: 5, w: 1, h: 1, blocking: false, spots: [s(85, 5, 'up', ['read', 'rest'])] },
  { room: 'quarters', type: 'armchair', x: 89, y: 5, w: 1, h: 1, blocking: false, spots: [s(89, 5, 'up', ['read', 'rest'])] },
  { room: 'quarters', type: 'bookshelf', x: 78, y: 2, w: 2, h: 1 },
  { room: 'quarters', type: 'globe', x: 80, y: 8, w: 1, h: 1 },
  { room: 'quarters', type: 'plant', x: 95, y: 9, w: 1, h: 1 },

  // ---- Memory Laboratory ----
  ...[80, 83, 86, 89].map(
    (x): ObjectDef => ({ room: 'memory-lab', type: 'memory-chair', x, y: 12, w: 1, h: 2, blocking: false, spots: [s(x, 13, 'up', ['experiment', 'rest'])] }),
  ),
  { room: 'memory-lab', type: 'reel-computer', x: 95, y: 12, w: 1, h: 7, variant: 1, spots: [s(94, 13, 'right', ['work', 'experiment']), s(94, 16, 'right', ['work'])] },
  { room: 'memory-lab', type: 'console', x: 80, y: 19, w: 5, h: 1, variant: 2, spots: [s(81, 18, 'down', ['work', 'observe']), s(83, 18, 'down', ['work', 'observe'])] },
  { room: 'memory-lab', type: 'desk', x: 89, y: 20, w: 3, h: 1, spots: [s(90, 19, 'down', ['work', 'read'])] },

  // ---- Library ----
  ...[98, 104, 110].map((x): ObjectDef => ({ room: 'library', type: 'bookshelf', x, y: 2, w: 5, h: 1, spots: [s(x + 2, 3, 'up', ['read'])] })),
  { room: 'library', type: 'fireplace', x: 116, y: 2, w: 3, h: 1 },
  { room: 'library', type: 'rug', x: 114, y: 4, w: 7, h: 3, blocking: false },
  { room: 'library', type: 'armchair', x: 115, y: 5, w: 1, h: 1, blocking: false, spots: [s(115, 5, 'up', ['read', 'rest'])] },
  { room: 'library', type: 'armchair', x: 119, y: 5, w: 1, h: 1, blocking: false, spots: [s(119, 5, 'up', ['read', 'socialize'])] },
  ...[7, 11, 15].map((y): ObjectDef => ({ room: 'library', type: 'bookshelf', x: 98, y, w: 5, h: 1, spots: [s(100, y + 1, 'up', ['read'])] })),
  ...[
    [106, 8],
    [106, 14],
    [113, 11],
    [113, 17],
  ].map(
    ([x, y]): ObjectDef => ({
      room: 'library',
      type: 'table',
      x,
      y,
      w: 4,
      h: 2,
      spots: [s(x - 1, y + 1, 'right', ['read', 'socialize']), s(x + 4, y + 1, 'left', ['read', 'socialize'])],
    }),
  ),
  { room: 'library', type: 'globe', x: 121, y: 21, w: 1, h: 1 },
  { room: 'library', type: 'plant', x: 121, y: 9, w: 1, h: 1 },
  { room: 'library', type: 'plant', x: 97, y: 22, w: 1, h: 1 },

  // ---- Observation Room ----
  { room: 'observation', type: 'console', x: 56, y: 30, w: 1, h: 5, variant: 1, spots: [s(55, 31, 'right', ['observe', 'work']), s(55, 33, 'right', ['observe', 'work'])] },
  { room: 'observation', type: 'desk', x: 50, y: 31, w: 3, h: 1, spots: [s(51, 32, 'up', ['work', 'read'])] },
  { room: 'observation', type: 'sofa', x: 50, y: 37, w: 3, h: 1, blocking: false, spots: [s(50, 37, 'right', ['observe', 'rest']), s(52, 37, 'right', ['observe', 'rest'])] },

  // ---- Interview Room ----
  { room: 'interview', type: 'interview-table', x: 63, y: 32, w: 4, h: 2, spots: [s(62, 33, 'right', ['socialize', 'work']), s(67, 33, 'left', ['socialize', 'work'])] },
  { room: 'interview', type: 'filing-cabinet', x: 69, y: 28, w: 3, h: 1, spots: [s(70, 29, 'up', ['read'])] },
  { room: 'interview', type: 'chair', x: 59, y: 36, w: 1, h: 1, blocking: false, spots: [s(59, 36, 'right', ['observe', 'rest'])] },
  { room: 'interview', type: 'drain', x: 68, y: 37, w: 1, h: 1, blocking: false },
  { room: 'interview', type: 'plant', x: 72, y: 39, w: 1, h: 1 },

  // ---- Simulation Suite ----
  ...[80, 83, 90, 93].map(
    (x): ObjectDef => ({ room: 'sim-lab', type: 'sim-pod', x, y: 30, w: 2, h: 2, spots: [s(x, 32, 'up', ['experiment'])] }),
  ),
  { room: 'sim-lab', type: 'console', x: 85, y: 35, w: 4, h: 1, variant: 3, spots: [s(86, 34, 'down', ['work', 'observe']), s(87, 34, 'down', ['work', 'observe'])] },
  { room: 'sim-lab', type: 'reel-computer', x: 99, y: 30, w: 1, h: 4, spots: [s(98, 31, 'right', ['work'])] },
  { room: 'sim-lab', type: 'crt-bank', x: 93, y: 37, w: 4, h: 1, variant: 2, spots: [s(94, 36, 'down', ['work', 'observe'])] },

  // ---- Dormitory A ----
  ...[3, 5, 7, 14, 16, 18].map((x) => bed('res-a', x, 28)),
  { room: 'res-a', type: 'locker', x: 2, y: 33, w: 1, h: 4 },
  { room: 'res-a', type: 'table', x: 8, y: 33, w: 3, h: 2, spots: [s(7, 33, 'right', ['socialize', 'read', 'eat']), s(11, 34, 'left', ['socialize', 'read']), s(9, 35, 'up', ['socialize', 'eat'])] },
  { room: 'res-a', type: 'sofa', x: 14, y: 36, w: 3, h: 1, blocking: false, spots: [s(14, 36, 'up', ['rest', 'socialize']), s(15, 36, 'up', ['rest', 'socialize']), s(16, 36, 'up', ['rest', 'read'])] },
  { room: 'res-a', type: 'bookshelf', x: 18, y: 37, w: 3, h: 1, spots: [s(19, 36, 'down', ['read'])] },
  { room: 'res-a', type: 'radio', x: 13, y: 33, w: 1, h: 1 },
  { room: 'res-a', type: 'rug', x: 12, y: 30, w: 5, h: 3, blocking: false },

  // ---- Dormitory B ----
  ...[3, 5, 7, 9, 11, 13, 16, 18].map((x) => bed('res-b', x, 39)),
  { room: 'res-b', type: 'table', x: 4, y: 45, w: 3, h: 2, spots: [s(7, 45, 'left', ['socialize', 'eat', 'read']), s(5, 44, 'down', ['socialize', 'read'])] },
  { room: 'res-b', type: 'sofa', x: 11, y: 48, w: 3, h: 1, blocking: false, spots: [s(11, 48, 'up', ['rest', 'socialize']), s(12, 48, 'up', ['rest', 'read'])] },
  { room: 'res-b', type: 'bookshelf', x: 17, y: 48, w: 3, h: 1, spots: [s(18, 47, 'down', ['read'])] },
  { room: 'res-b', type: 'plant', x: 2, y: 48, w: 1, h: 1 },
  { room: 'res-b', type: 'locker', x: 20, y: 46, w: 1, h: 3 },

  // ---- Cafeteria ----
  { room: 'cafeteria', type: 'counter', x: 27, y: 28, w: 8, h: 1, spots: [s(28, 29, 'up', ['work', 'eat']), s(31, 29, 'up', ['eat']), s(34, 29, 'up', ['eat'])] },
  { room: 'cafeteria', type: 'vending', x: 46, y: 28, w: 2, h: 1, spots: [s(46, 29, 'up', ['eat'])] },
  cafTable(28, 32),
  cafTable(34, 32),
  cafTable(40, 32),
  cafTable(28, 36),
  cafTable(34, 36),
  cafTable(40, 36),
  { room: 'cafeteria', type: 'water-cooler', x: 47, y: 39, w: 1, h: 1, spots: [s(46, 39, 'right', ['socialize'])] },
  { room: 'cafeteria', type: 'plant', x: 26, y: 39, w: 1, h: 1 },

  // ---- Medical Bay ----
  ...[103, 105, 114, 116, 118].map((x) => bed('medical', x, 28, 'medical-bed', ['rest', 'treatment', 'sleep'])),
  { room: 'medical', type: 'medical-cart', x: 108, y: 28, w: 1, h: 1, spots: [s(108, 29, 'up', ['work'])] },
  { room: 'medical', type: 'desk', x: 114, y: 34, w: 4, h: 1, spots: [s(115, 35, 'up', ['work', 'read']), s(116, 35, 'up', ['work'])] },
  { room: 'medical', type: 'filing-cabinet', x: 121, y: 31, w: 1, h: 3, spots: [s(120, 32, 'right', ['read', 'work'])] },

  // ---- Experiment Chambers ----
  { room: 'exp-a', type: 'memory-chair', x: 81, y: 48, w: 1, h: 2, blocking: false, spots: [s(81, 49, 'up', ['experiment', 'treatment'])] },
  { room: 'exp-a', type: 'console', x: 86, y: 51, w: 3, h: 1, variant: 2, spots: [s(87, 50, 'down', ['work', 'observe'])] },
  { room: 'exp-a', type: 'crt-bank', x: 78, y: 44, w: 3, h: 1, spots: [s(79, 45, 'up', ['observe', 'work'])] },
  { room: 'exp-a', type: 'drain', x: 84, y: 49, w: 1, h: 1, blocking: false },
  { room: 'exp-a', type: 'medical-cart', x: 79, y: 51, w: 1, h: 1 },
  { room: 'exp-b', type: 'sim-pod', x: 95, y: 47, w: 2, h: 2, spots: [s(95, 49, 'up', ['experiment'])] },
  { room: 'exp-b', type: 'console', x: 99, y: 51, w: 3, h: 1, variant: 3, spots: [s(100, 50, 'down', ['work', 'observe'])] },
  { room: 'exp-b', type: 'crt-bank', x: 91, y: 44, w: 3, h: 1, variant: 2, spots: [s(92, 45, 'up', ['observe', 'work'])] },
  { room: 'exp-b', type: 'drain', x: 98, y: 48, w: 1, h: 1, blocking: false },

  // ---- Isolation Room ----
  { room: 'isolation', type: 'cot', x: 119, y: 45, w: 1, h: 2, blocking: false, spots: [s(119, 46, 'up', ['rest', 'sleep'])] },
  { room: 'isolation', type: 'chair', x: 113, y: 46, w: 1, h: 1, blocking: false, spots: [s(113, 46, 'down', ['rest', 'observe'])] },
  { room: 'isolation', type: 'drain', x: 116, y: 50, w: 1, h: 1, blocking: false },

  // ---- Inner Courtyard (open air) ----
  { room: 'courtyard', type: 'tree', x: 29, y: 42, w: 2, h: 2 },
  { room: 'courtyard', type: 'tree', x: 52, y: 45, w: 2, h: 2, variant: 1 },
  { room: 'courtyard', type: 'tree', x: 66, y: 42, w: 2, h: 2 },
  { room: 'courtyard', type: 'fountain', x: 45, y: 43, w: 2, h: 2, spots: [s(44, 44, 'right', ['socialize', 'rest']), s(47, 43, 'left', ['socialize'])] },
  { room: 'courtyard', type: 'bench', x: 32, y: 47, w: 3, h: 1, blocking: false, spots: [s(32, 47, 'up', ['rest', 'read', 'socialize']), s(34, 47, 'up', ['rest', 'socialize'])] },
  { room: 'courtyard', type: 'bench', x: 47, y: 41, w: 3, h: 1, blocking: false, spots: [s(47, 41, 'down', ['read', 'rest']), s(49, 41, 'down', ['socialize', 'rest'])] },
  { room: 'courtyard', type: 'bench', x: 59, y: 47, w: 3, h: 1, blocking: false, spots: [s(59, 47, 'up', ['read', 'socialize']), s(61, 47, 'up', ['rest'])] },
  { room: 'courtyard', type: 'bench', x: 62, y: 41, w: 2, h: 1, blocking: false, spots: [s(62, 41, 'down', ['read', 'socialize'])] },
  { room: 'courtyard', type: 'planter', x: 27, y: 41, w: 1, h: 1 },
  { room: 'courtyard', type: 'planter', x: 27, y: 48, w: 1, h: 1 },
  { room: 'courtyard', type: 'planter', x: 55, y: 48, w: 1, h: 1 },
  { room: 'courtyard', type: 'planter', x: 39, y: 41, w: 1, h: 1 },
  { room: 'courtyard', type: 'planter', x: 71, y: 41, w: 1, h: 1 },
  { room: 'courtyard', type: 'planter', x: 71, y: 48, w: 1, h: 1 },
  { room: 'courtyard', type: 'lamp-post', x: 35, y: 44, w: 1, h: 1 },
  { room: 'courtyard', type: 'lamp-post', x: 56, y: 43, w: 1, h: 1 },
  { room: 'courtyard', type: 'lamp-post', x: 68, y: 46, w: 1, h: 1 },

  // ---- Recreation Yard (open air) ----
  { room: 'yard', type: 'picnic-table', x: 33, y: 53, w: 3, h: 2, spots: [s(34, 52, 'down', ['eat', 'socialize']), s(34, 55, 'up', ['socialize', 'read'])] },
  { room: 'yard', type: 'picnic-table', x: 40, y: 56, w: 3, h: 2, spots: [s(41, 55, 'down', ['socialize', 'eat']), s(41, 58, 'up', ['socialize', 'read'])] },
  { room: 'yard', type: 'bench', x: 51, y: 51, w: 3, h: 1, blocking: false, spots: [s(51, 51, 'down', ['rest', 'socialize']), s(53, 51, 'down', ['read', 'rest'])] },
  { room: 'yard', type: 'bench', x: 30, y: 60, w: 3, h: 1, blocking: false, spots: [s(30, 60, 'up', ['observe', 'rest']), s(32, 60, 'up', ['socialize', 'rest'])] },
  { room: 'yard', type: 'tree', x: 52, y: 55, w: 2, h: 2 },
  { room: 'yard', type: 'tree', x: 57, y: 59, w: 2, h: 2, variant: 1 },
  { room: 'yard', type: 'tree', x: 9, y: 50, w: 2, h: 2, variant: 1 },
  { room: 'yard', type: 'lamp-post', x: 29, y: 51, w: 1, h: 1 },
  { room: 'yard', type: 'lamp-post', x: 45, y: 60, w: 1, h: 1 },
  { room: 'yard', type: 'lamp-post', x: 59, y: 51, w: 1, h: 1 },

  // ---- Contemplation Garden (open air) ----
  { room: 'garden', type: 'tree', x: 64, y: 51, w: 2, h: 2, variant: 2 },
  { room: 'garden', type: 'tree', x: 74, y: 59, w: 2, h: 2, variant: 2 },
  { room: 'garden', type: 'planter', x: 66, y: 58, w: 3, h: 1, variant: 1 },
  { room: 'garden', type: 'planter', x: 70, y: 53, w: 3, h: 1, variant: 1 },
  { room: 'garden', type: 'bench', x: 71, y: 57, w: 2, h: 1, blocking: false, spots: [s(71, 57, 'up', ['read', 'rest'])] },
  { room: 'garden', type: 'bench', x: 66, y: 55, w: 2, h: 1, blocking: false, spots: [s(66, 55, 'down', ['read', 'socialize'])] },
  { room: 'garden', type: 'lamp-post', x: 75, y: 52, w: 1, h: 1 },
  { room: 'garden', type: 'lamp-post', x: 63, y: 60, w: 1, h: 1 },
];

/** Decorative objects never affect path cost. */
export const DECOR_TYPES: FacilityObjectType[] = ['rug', 'drain', 'metal-detector', 'stage', 'screen'];
