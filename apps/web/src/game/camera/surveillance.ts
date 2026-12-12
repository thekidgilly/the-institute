/**
 * Surveillance wall camera logic (pure, tile units). Each installed camera gets a fixed CCTV
 * position with a slow sweep; tracking picks the camera that can see a character.
 *
 * The art is drawn for one front-facing angle, so feeds never roll: they pan, zoom and take a
 * gentle tilt from the CCTV pass (the same lean-back warp the cinematic camera uses).
 */
import { areaAt, hashString, type Facility, type FacilityFloor, type SurveillanceCamera, type Vec2 } from '@institute/shared';
import { clamp, type CamPose } from './shots';

/** Every wall feed uses the same tilt, so sprites can be stretched upright once for all of them. */
export const WALL_PITCH = 0.22;
/** Largest roll a wall feed reaches during its sweep (radians). */
export const WALL_ROLL = 0;
export const WALL_ZOOM_MIN = 0.5;
export const WALL_ZOOM_MAX = 4;

export type WallLayout = 1 | 4 | 9;

/** The pose a camera shows at time t (seconds), before the Director's zoom for that slot. */
export function wallPose(cam: SurveillanceCamera, facility: Facility, t: number, zoom = 1): CamPose {
  const room = cam.roomId ? facility.rooms.find((r) => r.id === cam.roomId) : undefined;
  const phase = (hashString(cam.id) % 1000) / 1000;
  const period = 22 + (hashString(cam.id + ':p') % 12);
  const sweep = Math.sin((t / period + phase) * Math.PI * 2);
  let base: CamPose;
  if (room) {
    const b = room.bounds;
    // Mounted high on the near wall, looking across the room: the frame sits a little toward
    // the far side so the whole floor reads.
    // The room and its walls: the back wall's face stands above the first row of floor.
    const span = Math.max(b.h + 3, (b.w + 2) / 1.45);
    base = { x: b.x + b.w / 2 + sweep * b.w * 0.05, y: b.y + b.h / 2 - 0.4, span, pitch: WALL_PITCH, roll: sweep * WALL_ROLL };
  } else {
    base = { x: cam.center.x + sweep * 1.2, y: cam.center.y, span: 30 / Math.max(0.3, cam.zoom), pitch: WALL_PITCH, roll: sweep * WALL_ROLL };
  }
  base.span = clamp(base.span / clamp(zoom, WALL_ZOOM_MIN, WALL_ZOOM_MAX), 3, 200);
  return base;
}

/**
 * Which camera can see a ground point: the camera for the room under it, otherwise the camera
 * whose centre is nearest.
 */
export function cameraFor(cameras: SurveillanceCamera[], floor: FacilityFloor, p: Vec2): SurveillanceCamera | undefined {
  const live = cameras.filter((c) => c.enabled);
  const area = areaAt(floor, Math.floor(p.x), Math.floor(p.y));
  const inRoom = area ? live.find((c) => c.roomId === area) : undefined;
  if (inRoom) return inRoom;
  let best: SurveillanceCamera | undefined;
  let d = Infinity;
  for (const c of live) {
    const dd = Math.hypot(c.center.x - p.x, c.center.y - p.y);
    if (dd < d) {
      d = dd;
      best = c;
    }
  }
  return best;
}

/** Is a ground point inside a camera's field of view? Room cameras see their room. */
export function inView(cam: SurveillanceCamera, facility: Facility, floor: FacilityFloor, p: Vec2): boolean {
  if (cam.roomId) return areaAt(floor, Math.floor(p.x), Math.floor(p.y)) === cam.roomId;
  const span = 30 / Math.max(0.3, cam.zoom);
  return Math.abs(p.x - cam.center.x) < span * 0.7 && Math.abs(p.y - cam.center.y) < span * 0.5;
}

/** A first wall that shows where people gather, the corridor and the way in. */
const DEFAULT_ORDER = ['cam-cafeteria', 'cam-courtyard', 'cam-res-a', 'cam-hall-main', 'cam-lecture', 'cam-security', 'cam-command', 'cam-ext-entrance', 'cam-ext-outer-gate'];

/** Default feeds for a layout: the preferred list above, then every other camera in order. */
export function defaultFeeds(cameras: SurveillanceCamera[], n: number): string[] {
  const live = cameras.filter((c) => c.enabled);
  const ids = new Set(live.map((c) => c.id));
  const order = [...DEFAULT_ORDER.filter((id) => ids.has(id)), ...live.map((c) => c.id).filter((id) => !DEFAULT_ORDER.includes(id))];
  const out: string[] = [];
  for (let i = 0; i < n; i++) out.push(order[i % Math.max(1, order.length)] ?? '');
  return out;
}

/** Short camera code shown on the bezel: "CAM 04", "EXT 03". */
export function cameraCode(cam: SurveillanceCamera): string {
  return cam.name.split('·')[0].trim();
}
