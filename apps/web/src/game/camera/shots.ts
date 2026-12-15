import { CAMERA_SPRITE, CAMERA_FACES } from '@institute/shared';
/**
 * Camera shots for the cinematic camera (and later Institute Studios and the surveillance wall).
 *
 * Mike chose "Option B": a simulated perspective inside the 2D renderer. A pose is where the
 * camera looks (a ground point in tile coordinates), how much it sees (span: tiles across the
 * shorter side of the frame), how far it is tilted toward the horizon (pitch 0 = straight down,
 * 1 = low and grazing) and its heading (roll: which way is "up" on screen).
 *
 * Everything here is pure and works in tile units, so the same preset composes itself for any
 * output size or aspect ratio.
 */
import type { Facility, FacilityObject, Rect, Room, Vec2 } from '@institute/shared';
import type { SitePlan } from '@institute/shared';

export interface CamPose {
  x: number;
  y: number;
  /** Tiles visible across the shorter side of the frame. */
  span: number;
  /** 0 = top-down, 1 = grazing low angle. */
  pitch: number;
  /** Radians. 0 = north is up. Use headingRoll() to point the camera along a direction. */
  roll: number;
}

export interface CamKey extends CamPose {
  /** Seconds from the start of the move. */
  t: number;
}

export type ShotKind =
  | 'overview'
  | 'establishing'
  | 'wide'
  | 'medium'
  | 'close'
  | 'pov'
  | 'ots'
  | 'reverse'
  | 'two-shot'
  | 'high'
  | 'low'
  | 'security'
  | 'free'
  | 'follow'
  | 'aerial'
  | 'approach'
  | 'tracking'
  | 'walkthrough'
  | 'detail'
  | 'perimeter'
  | 'courtyard';

export type PresetGroup = 'broll' | 'room' | 'detail';

export interface CameraPreset {
  id: string;
  name: string;
  group: PresetGroup;
  kind: ShotKind;
  roomId?: string;
  keys: CamKey[];
  /** What happens after the last key: hold, loop back to the start, or play backwards. */
  end: 'hold' | 'loop' | 'pingpong';
  /** Draw it as a security feed (monochrome, timestamp) when the surveillance look is used. */
  cctv?: boolean;
}

export const SPAN_MIN = 4;
export const SPAN_MAX = 260;
export const PITCH_MAX = 0.95;

// ------------------------------------------------------------------ maths

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

/** Roll that puts the world direction (dx, dy) at the top of the screen. */
export function headingRoll(dx: number, dy: number): number {
  return -Math.atan2(dx, -dy);
}

/** Shortest signed difference between two angles. */
export function angleDelta(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

const ease = (t: number): number => t * t * (3 - 2 * t);

export function lerpPose(a: CamPose, b: CamPose, t: number): CamPose {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    // Zoom feels even when interpolated on a log scale.
    span: Math.exp(Math.log(a.span) + (Math.log(b.span) - Math.log(a.span)) * t),
    pitch: a.pitch + (b.pitch - a.pitch) * t,
    roll: a.roll + angleDelta(a.roll, b.roll) * t,
  };
}

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export function presetDuration(p: CameraPreset): number {
  return p.keys[p.keys.length - 1].t;
}

/**
 * Pose of a preset at time t (seconds). Positions follow a Catmull-Rom spline through the keys,
 * so multi-key moves glide through corners instead of stopping at each one.
 */
export function evalPreset(p: CameraPreset, t: number): CamPose {
  const keys = p.keys;
  if (keys.length === 1) return { ...keys[0] };
  const dur = presetDuration(p);
  let tt = Math.max(0, t);
  if (dur > 0) {
    if (p.end === 'loop') tt = tt % dur;
    else if (p.end === 'pingpong') {
      const c = tt % (dur * 2);
      tt = c > dur ? dur * 2 - c : c;
    } else tt = Math.min(tt, dur);
  }
  let i = 0;
  while (i < keys.length - 2 && tt > keys[i + 1].t) i++;
  const k1 = keys[i];
  const k2 = keys[i + 1];
  const k0 = keys[Math.max(0, i - 1)];
  const k3 = keys[Math.min(keys.length - 1, i + 2)];
  const seg = k2.t - k1.t;
  const raw = seg > 0 ? clamp((tt - k1.t) / seg, 0, 1) : 1;
  // Two-key moves ease in and out; longer paths keep a constant speed through the middle keys.
  const u = keys.length === 2 ? ease(raw) : raw;
  const base = lerpPose(k1, k2, keys.length === 2 ? u : ease(raw));
  return {
    ...base,
    x: catmull(k0.x, k1.x, k2.x, k3.x, u),
    y: catmull(k0.y, k1.y, k2.y, k3.y, u),
  };
}

// ------------------------------------------------------------------ paths

/** Resample a polyline by distance and give each point the heading of the path a little ahead. */
function pathKeys(pts: Vec2[], opts: { speed: number; span: number; pitch: number; lookAhead?: number; rollOffset?: number }): CamKey[] {
  const dense: Vec2[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2));
    for (let s = 0; s < n; s++) dense.push({ x: a.x + ((b.x - a.x) * s) / n, y: a.y + ((b.y - a.y) * s) / n });
  }
  dense.push({ ...pts[pts.length - 1] });
  const look = opts.lookAhead ?? 3;
  const keys: CamKey[] = [];
  let t = 0;
  let roll = 0;
  for (let i = 0; i < dense.length; i += 2) {
    const p = dense[i];
    const ahead = dense[Math.min(dense.length - 1, i + look)];
    const back = dense[Math.max(0, i - 1)];
    const dx = ahead.x - back.x;
    const dy = ahead.y - back.y;
    const r = Math.hypot(dx, dy) > 0.01 ? headingRoll(dx, dy) + (opts.rollOffset ?? 0) : roll;
    // Keep roll continuous (no 2π jumps), so interpolation never spins the long way round.
    roll = keys.length ? roll + angleDelta(roll, r) : r;
    if (keys.length) t += Math.hypot(p.x - keys[keys.length - 1].x, p.y - keys[keys.length - 1].y) / opts.speed;
    keys.push({ x: p.x, y: p.y, span: opts.span, pitch: opts.pitch, roll, t });
  }
  // Smooth the heading so corners turn like a dolly rather than a robot.
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 1; i < keys.length - 1; i++) keys[i].roll = (keys[i - 1].roll + keys[i].roll * 2 + keys[i + 1].roll) / 4;
  }
  return keys;
}

// ------------------------------------------------------------------ presets

const centre = (b: Rect): Vec2 => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** Span that fits a rectangle in a typical landscape frame. */
const fitSpan = (b: Rect, margin = 2): number => clamp(Math.max(b.h + margin, (b.w + margin) / 1.7), SPAN_MIN, SPAN_MAX);

const still = (p: CamPose, drift?: Partial<CamPose>, seconds = 24): CamKey[] =>
  drift ? [{ ...p, t: 0 }, { ...p, ...drift, t: seconds }] : [{ ...p, t: 0 }];

/** Furniture that makes a good subject for a close-up, best first. */
const HERO: Record<string, number> = {
  'stream-desk': 10,
  'monitor-wall': 9,
  'command-dais': 10,
  podium: 9,
  'crt-bank': 9,
  'security-desk': 8,
  'memory-chair': 8,
  'training-rig': 7,
  'sim-pod': 8,
  'reel-computer': 7,
  'interview-table': 8,
  'medical-bed': 7,
  'map-table': 7,
  fireplace: 7,
  screen: 6,
  console: 6,
  fountain: 6,
  globe: 5,
  desk: 4,
  'cafeteria-table': 3,
  bookshelf: 3,
  bunk: 2,
  bed: 2,
};

function heroObject(objects: FacilityObject[]): FacilityObject | undefined {
  let best: FacilityObject | undefined;
  let score = -1;
  for (const o of objects) {
    const s = (HERO[o.type] ?? 0) * 10 + o.w * o.h * 0.1;
    if (s > score) {
      score = s;
      best = o;
    }
  }
  return best;
}

function roomPresets(room: Room, facility: Facility): CameraPreset[] {
  const b = room.bounds;
  const c = centre(b);
  const fit = fitSpan(b);
  const id = (k: string) => `room:${room.id}:${k}`;
  const base = { group: 'room' as const, roomId: room.id };
  const objs = facility.objects.filter((o) => o.roomId === room.id);
  const hero = heroObject(objs);
  const hc = hero ? { x: hero.x + hero.w / 2, y: hero.y + hero.h / 2 } : c;
  const door = facility.doors.find((d) => d.areaA === room.id || d.areaB === room.id);
  const dt = door ? door.tiles[Math.floor(door.tiles.length / 2)] : { x: c.x, y: b.y + b.h };
  const dp = { x: dt.x + 0.5, y: dt.y + 0.5 };
  const inward = headingRoll(c.x - dp.x, c.y - dp.y);
  const corner = { x: b.x + 0.5, y: b.y + 0.5 };
  const fromCorner = headingRoll(c.x - corner.x, c.y - corner.y);
  const farCorner = { x: b.x + b.w - 1.5, y: b.y + b.h - 1.5 };
  const lowRoll = headingRoll(c.x - farCorner.x, c.y - farCorner.y);

  return [
    { ...base, id: id('overview'), name: 'Room overview', kind: 'overview', end: 'hold', keys: still({ ...c, span: fit, pitch: 0, roll: 0 }) },
    {
      ...base,
      id: id('establishing'),
      name: 'Wide establishing',
      kind: 'establishing',
      end: 'hold',
      keys: still({ x: c.x, y: c.y + b.h * 0.08, span: fit * 1.05, pitch: 0.5, roll: 0 }, { y: c.y - b.h * 0.04, span: fit * 0.9 }, 18),
    },
    {
      ...base,
      id: id('medium'),
      name: 'Medium shot',
      kind: 'medium',
      end: 'pingpong',
      keys: still({ x: c.x - b.w * 0.12, y: c.y, span: fit * 0.6, pitch: 0.35, roll: 0.1 }, { x: c.x + b.w * 0.12, roll: -0.05 }, 20),
    },
    {
      ...base,
      id: id('close'),
      name: hero ? `Close up · ${hero.label ?? hero.type.replace(/-/g, ' ')}` : 'Close up',
      kind: 'close',
      end: 'hold',
      keys: still({ ...hc, span: clamp(Math.max(hero?.w ?? 3, hero?.h ?? 3) + 4, 5, 10), pitch: 0.32, roll: 0 }, { span: clamp(Math.max(hero?.w ?? 3, hero?.h ?? 3) + 2.5, 4.5, 8) }, 16),
    },
    {
      ...base,
      id: id('high'),
      name: 'High angle',
      kind: 'high',
      end: 'pingpong',
      keys: still({ ...c, span: fit * 0.85, pitch: 0.18, roll: 0.3 }, { roll: 0.5, span: fit * 0.78 }, 26),
    },
    {
      ...base,
      id: id('low'),
      name: 'Low angle',
      kind: 'low',
      end: 'pingpong',
      keys: still(
        { x: farCorner.x + (c.x - farCorner.x) * 0.55, y: farCorner.y + (c.y - farCorner.y) * 0.55, span: clamp(fit * 0.85, 9, 26), pitch: 0.86, roll: lowRoll },
        { roll: lowRoll + 0.2 },
        22,
      ),
    },
    {
      ...base,
      id: id('pov'),
      name: 'First person · from the door',
      kind: 'pov',
      end: 'hold',
      keys: [
        { x: dp.x, y: dp.y, span: 11, pitch: 0.88, roll: inward, t: 0 },
        { x: dp.x + (c.x - dp.x) * 0.55, y: dp.y + (c.y - dp.y) * 0.55, span: 12, pitch: 0.88, roll: inward, t: 9 },
      ],
    },
    {
      ...base,
      id: id('security'),
      name: 'Security camera',
      kind: 'security',
      cctv: true,
      end: 'pingpong',
      keys: still(
        { x: corner.x + (c.x - corner.x) * 0.95, y: corner.y + (c.y - corner.y) * 0.95, span: fit * 0.95, pitch: 0.45, roll: fromCorner - 0.25 },
        { roll: fromCorner + 0.25 },
        14,
      ),
    },
  ];
}

/** Centre line of a hallway's longest rectangle. */
function hallLine(r: Rect): [Vec2, Vec2] {
  return r.w >= r.h
    ? [
        { x: r.x + 0.5, y: r.y + r.h / 2 },
        { x: r.x + r.w - 0.5, y: r.y + r.h / 2 },
      ]
    : [
        { x: r.x + r.w / 2, y: r.y + 0.5 },
        { x: r.x + r.w / 2, y: r.y + r.h - 0.5 },
      ];
}

function brollPresets(facility: Facility, site: SitePlan, grid: { w: number; h: number }): CameraPreset[] {
  const out: CameraPreset[] = [];
  const b = site.bounds;
  const bld = { x: 0, y: 0, w: grid.w, h: grid.h };
  const bc = centre(bld);
  const add = (p: Omit<CameraPreset, 'group'>) => out.push({ ...p, group: 'broll' });

  add({
    id: 'broll:aerial',
    name: 'Aerial overview',
    kind: 'aerial',
    end: 'hold',
    keys: [
      { x: b.x + b.w / 2, y: b.y + b.h / 2, span: Math.min(b.h, b.w / 1.78) * 0.94, pitch: 0, roll: 0, t: 0 },
      // Crane down: from straight overhead, descending and leaning back toward the building.
      { ...bc, y: bc.y + grid.h * 0.35, span: grid.h * 1.5, pitch: 0.45, roll: 0, t: 26 },
    ],
  });

  const road = site.road;
  const roadEnd = road[road.length - 1];
  const gate = road[Math.min(3, road.length - 1)];
  add({
    id: 'broll:establishing',
    name: 'Exterior establishing',
    kind: 'establishing',
    end: 'hold',
    keys: [
      { x: gate.x + 6, y: gate.y - 26, span: 70, pitch: 0.62, roll: headingRoll(bc.x - gate.x, bc.y - gate.y) * 0.4, t: 0 },
      { x: gate.x + 14, y: gate.y - 44, span: 58, pitch: 0.58, roll: headingRoll(bc.x - gate.x, bc.y - gate.y) * 0.3, t: 24 },
    ],
  });

  // Down the private road from the outer gate to the entrance, at car height.
  const tail = road.slice(Math.max(0, road.findIndex((p) => p.y < site.outerFence.y + site.outerFence.h + 4) - 1));
  add({
    id: 'broll:approach',
    name: 'Slow approach · access drive',
    kind: 'approach',
    end: 'hold',
    keys: pathKeys([...tail, { x: roadEnd.x + 3, y: roadEnd.y - 2 }], { speed: 4.2, span: 26, pitch: 0.72, lookAhead: 6 }),
  });

  // The west facade, the side visitors see first.
  add({
    id: 'broll:facade',
    name: 'Low angle · main facade',
    kind: 'low',
    end: 'pingpong',
    keys: [
      // The front-facing art shows the south facade: a low crane along it, leaning back.
      { x: grid.w * 0.15, y: grid.h - 15, span: 24, pitch: 0.55, roll: -0.04, t: 0 },
      { x: grid.w * 0.45, y: grid.h - 15, span: 22, pitch: 0.58, roll: 0.04, t: 26 },
    ],
  });

  const main = facility.hallways.find((h) => h.id === 'hall-main') ?? facility.hallways[0];
  if (main) {
    const [a, z] = hallLine(main.rects[0]);
    add({
      id: 'broll:hall-track',
      name: 'Hallway tracking',
      kind: 'tracking',
      end: 'pingpong',
      keys: pathKeys([a, z], { speed: 3.2, span: 17, pitch: 0.8, lookAhead: 4 }),
    });
  }

  // A walk through the corridors: down the west wing, along the spine, out to the east labs.
  const west = facility.hallways.find((h) => h.id === 'hall-west');
  const east = facility.hallways.find((h) => h.id === 'hall-east');
  if (west && main && east) {
    const w = hallLine(west.rects[0]);
    const m = hallLine(main.rects[0]);
    const e = east.rects.map(hallLine);
    const walk: Vec2[] = [
      { x: w[0].x, y: w[0].y + 2 },
      { x: w[0].x, y: m[0].y },
      { x: e[0][0].x, y: m[0].y },
      { x: e[0][0].x, y: e.length > 1 ? e[1][0].y : e[0][1].y },
    ];
    if (e.length > 1) walk.push({ x: e[1][1].x - 2, y: e[1][0].y });
    add({ id: 'broll:walkthrough', name: 'First person walkthrough', kind: 'walkthrough', end: 'hold', keys: pathKeys(walk, { speed: 3, span: 13, pitch: 0.88, lookAhead: 5 }) });
  }

  const court = facility.rooms.find((r) => r.id === 'courtyard') ?? facility.rooms.find((r) => r.outdoor);
  if (court) {
    const c = centre(court.bounds);
    add({
      id: 'broll:courtyard',
      name: 'Outdoor courtyard',
      kind: 'courtyard',
      end: 'pingpong',
      keys: [
        { x: court.bounds.x + 6, y: c.y + 1, span: 14, pitch: 0.6, roll: headingRoll(1, -0.3), t: 0 },
        { x: court.bounds.x + court.bounds.w - 6, y: c.y + 1, span: 14, pitch: 0.6, roll: headingRoll(1, 0.2), t: 28 },
      ],
    });
  }

  const f = site.outerFence;
  const tower = site.towers[1] ?? site.towers[0];
  if (tower) {
    add({
      id: 'broll:perimeter',
      name: 'Forest and perimeter',
      kind: 'perimeter',
      end: 'pingpong',
      keys: [
        { x: tower.x - 30, y: f.y + 2, span: 34, pitch: 0.7, roll: headingRoll(1, 0), t: 0 },
        { x: tower.x - 4, y: f.y + 6, span: 28, pitch: 0.74, roll: headingRoll(1, 0.5), t: 30 },
      ],
    });
  }

  add({
    id: 'broll:helipad',
    name: 'Helipad',
    kind: 'establishing',
    end: 'hold',
    keys: still({ x: site.helipad.x, y: site.helipad.y + 2, span: 22, pitch: 0.55, roll: headingRoll(-1, -0.4) }, { span: 16, roll: headingRoll(-1, -0.1) }, 20),
  });

  add({
    id: 'broll:pond',
    name: 'East woods · pond',
    kind: 'perimeter',
    end: 'hold',
    keys: still({ x: site.pond.x - 4, y: site.pond.y + 6, span: 26, pitch: 0.68, roll: headingRoll(0.4, -1) }, { x: site.pond.x, span: 22 }, 24),
  });

  add({
    id: 'broll:plaza',
    name: 'Entrance plaza',
    kind: 'establishing',
    end: 'hold',
    keys: still({ x: site.plaza.x + site.plaza.w / 2, y: site.plaza.y + site.plaza.h - 2, span: 18, pitch: 0.7, roll: headingRoll(0.6, -1) }, { y: site.plaza.y + site.plaza.h / 2, span: 14 }, 20),
  });
  return out;
}

/** Close-ups of doors, security gear, monitors and other facility details. */
function detailPresets(facility: Facility): CameraPreset[] {
  const out: CameraPreset[] = [];
  const pick = (type: string, roomId?: string) => facility.objects.find((o) => o.type === type && (!roomId || o.roomId === roomId));
  const shot = (id: string, name: string, at: Vec2 | undefined, span = 5, pitch = 0.4, roll = 0) => {
    if (!at) return;
    out.push({
      id: `detail:${id}`,
      name,
      group: 'detail',
      kind: 'detail',
      end: 'pingpong',
      keys: [
        { x: at.x, y: at.y, span: span * 1.25, pitch, roll: roll - 0.12, t: 0 },
        { x: at.x, y: at.y, span, pitch, roll: roll + 0.12, t: 16 },
      ],
    });
  };
  const mid = (o?: FacilityObject): Vec2 | undefined => (o ? { x: o.x + o.w / 2, y: o.y + o.h / 2 } : undefined);
  shot('monitors', 'Security monitor bank', mid(pick('crt-bank', 'security') ?? pick('crt-bank')), 7, 0.45);
  shot('dais', "Director's streaming desk", mid(pick('stream-desk') ?? pick('command-dais')), 7, 0.5);
  const blast = facility.doors.find((d) => d.kind === 'blast');
  if (blast) shot('blast', 'Blast door', { x: blast.tiles[0].x + 0.5, y: blast.tiles[0].y + 0.5 }, 5, 0.55, blast.orientation === 'vertical' ? headingRoll(1, 0) : 0);
  const sec = facility.doors.find((d) => d.kind === 'security');
  if (sec) shot('security-door', 'Security door', { x: sec.tiles[0].x + 1, y: sec.tiles[0].y + 0.5 }, 5, 0.55);
  shot('detector', 'Metal detector', mid(pick('metal-detector')), 5, 0.6);
  shot('memory', 'Memory chair', mid(pick('memory-chair')), 5, 0.45);
  shot('reels', 'Reel computers', mid(pick('reel-computer')), 6, 0.4);
  shot('sim-pod', 'Simulation pod', mid(pick('sim-pod')), 6, 0.4);
  shot('interview', 'Interview table', mid(pick('interview-table')), 6, 0.5);
  shot('podium', 'Lecture podium', mid(pick('podium')), 5, 0.6);
  return out;
}

/** Every built-in preset: B-roll, detail close-ups and at least eight positions per room. */
export function mountedCameraPresets(facility: Facility): CameraPreset[] {
  return facility.objects.filter(o => o.sprite === CAMERA_SPRITE && o.variant && CAMERA_FACES[o.variant]).map(o => {
    const [dx,dy] = CAMERA_FACES[o.variant!];
    const pose = {x:o.x+.5+3*dx,y:o.y+.5+3*dy,span:8,pitch:.52,roll:headingRoll(dx,dy)};
    return {id:`mounted-${o.id}`,name:o.label ?? 'Security camera',group:'room',kind:'security',roomId:o.roomId,cctv:true,end:'hold',keys:still(pose)};
  });
}

export function buildPresets(facility: Facility, site: SitePlan, grid: { w: number; h: number }): CameraPreset[] {
  return [...mountedCameraPresets(facility), ...brollPresets(facility, site, grid), ...detailPresets(facility), ...facility.rooms.flatMap((r) => roomPresets(r, facility))];
}

// ------------------------------------------------------------------ character shots

export type TrackKind = 'follow' | 'ots' | 'reverse' | 'two-shot';

/**
 * Shots that frame characters, from their live positions (tile coordinates).
 * - follow: behind and above, heading the way they face
 * - over the shoulder: low behind A looking at B, A at the bottom of frame
 * - reverse: the same from behind B
 * - two shot: both in frame, side on
 */
export function trackPose(kind: TrackKind, a: Vec2 & { facing?: string }, b?: Vec2): CamPose {
  if (kind === 'follow' || !b) {
    const dir = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[a.facing ?? 'down'] ?? [0, 1];
    return { x: a.x + dir[0] * 1.5, y: a.y + dir[1] * 1.5, span: 9, pitch: 0.6, roll: headingRoll(dir[0], dir[1]) };
  }
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  if (kind === 'two-shot') {
    // Look across the pair so both stand side by side in frame.
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: clamp(d * 1.6 + 4, 6, 18), pitch: 0.55, roll: headingRoll(-dy, dx) };
  }
  const [from, to] = kind === 'ots' ? [a, b] : [b, a];
  const fx = to.x - from.x;
  const fy = to.y - from.y;
  return { x: from.x + fx * 0.62, y: from.y + fy * 0.62, span: clamp(d * 1.2 + 3, 5, 12), pitch: 0.82, roll: headingRoll(fx, fy) };
}
