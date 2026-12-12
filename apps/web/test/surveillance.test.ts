/**
 * Surveillance wall: monitors point at the right places, tracking picks the camera that can see
 * a person, and the default wall covers rooms, the corridor and the grounds.
 */
import { createSeedWorld } from '@institute/shared';
import { describe, expect, it } from 'vitest';
import { cameraFor, defaultFeeds, inView, wallPose, WALL_PITCH, WALL_ROLL } from '../src/game/camera/surveillance';

const world = createSeedWorld();
const facility = world.facility;
const floor = facility.floors[0];

describe('surveillance wall', () => {
  it('points every room camera at its room, tilted, with only a small roll', () => {
    for (const cam of facility.cameras.filter((c) => c.roomId)) {
      const room = facility.rooms.find((r) => r.id === cam.roomId)!;
      for (const t of [0, 7, 19, 40]) {
        const p = wallPose(cam, facility, t);
        expect(p.x).toBeGreaterThan(room.bounds.x);
        expect(p.x).toBeLessThan(room.bounds.x + room.bounds.w);
        expect(p.y).toBeGreaterThan(room.bounds.y);
        expect(p.y).toBeLessThan(room.bounds.y + room.bounds.h);
        expect(p.pitch).toBe(WALL_PITCH);
        expect(Math.abs(p.roll)).toBeLessThanOrEqual(WALL_ROLL + 1e-9);
        // The whole room fits across the frame.
        expect(p.span).toBeGreaterThanOrEqual(Math.min(room.bounds.h, room.bounds.w / 1.45));
      }
    }
  });

  it('zooms in by narrowing the span', () => {
    const cam = facility.cameras[0];
    expect(wallPose(cam, facility, 3, 2).span).toBeCloseTo(wallPose(cam, facility, 3, 1).span / 2, 5);
  });

  it('tracks a person to the camera of the room they are in', () => {
    for (const c of world.characters) {
      const cam = cameraFor(facility.cameras, floor, { x: c.position.x + 0.5, y: c.position.y + 0.5 });
      expect(cam).toBeDefined();
      if (cam!.roomId) expect(inView(cam!, facility, floor, { x: c.position.x + 0.5, y: c.position.y + 0.5 })).toBe(true);
    }
    const lib = facility.rooms.find((r) => r.id === 'library')!;
    const at = { x: lib.bounds.x + lib.bounds.w / 2, y: lib.bounds.y + lib.bounds.h / 2 };
    expect(cameraFor(facility.cameras, floor, at)?.id).toBe('cam-library');
  });

  it('falls back to the nearest camera outside the rooms', () => {
    const ext = facility.cameras.find((c) => c.id === 'cam-ext-helipad')!;
    expect(cameraFor(facility.cameras, floor, { x: ext.center.x + 1, y: ext.center.y })?.id).toBe(ext.id);
  });

  it('fills a default wall with rooms, the main corridor and the grounds', () => {
    const nine = defaultFeeds(facility.cameras, 9);
    expect(new Set(nine).size).toBe(9);
    expect(nine).toContain('cam-hall-main');
    expect(nine.some((id) => id.startsWith('cam-ext'))).toBe(true);
    for (const id of nine) expect(facility.cameras.some((c) => c.id === id)).toBe(true);
  });
});
