/**
 * Cinematic camera shots: presets cover every room, moves are continuous, and character shots
 * frame the people they are about.
 */
import { createSeedWorld, SITE } from '@institute/shared';
import { describe, expect, it } from 'vitest';
import { angleDelta, buildPresets, evalPreset, headingRoll, lerpPose, presetDuration, trackPose } from '../src/game/camera/shots';

const world = createSeedWorld();
const facility = world.facility;
const grid = { w: facility.floors[0].width, h: facility.floors[0].height };
const presets = buildPresets(facility, SITE, grid);

describe('camera presets', () => {
  it('give every room at least six camera positions, including first person and a security view', () => {
    for (const room of facility.rooms) {
      const mine = presets.filter((p) => p.roomId === room.id);
      expect(mine.length, room.id).toBeGreaterThanOrEqual(6);
      expect(mine.some((p) => p.kind === 'pov')).toBe(true);
      expect(mine.some((p) => p.kind === 'security' && p.cctv)).toBe(true);
    }
  });

  it('include the B-roll shots from the brief', () => {
    const kinds = new Set(presets.filter((p) => p.group === 'broll').map((p) => p.kind));
    for (const k of ['aerial', 'establishing', 'approach', 'low', 'tracking', 'walkthrough', 'courtyard', 'perimeter']) expect(kinds.has(k as never), k).toBe(true);
    expect(presets.filter((p) => p.group === 'detail').length).toBeGreaterThanOrEqual(5);
  });

  it('have unique ids and sane poses at every point of every move', () => {
    expect(new Set(presets.map((p) => p.id)).size).toBe(presets.length);
    for (const p of presets) {
      const dur = presetDuration(p);
      for (let i = 0; i <= 20; i++) {
        const pose = evalPreset(p, (dur * i) / 20);
        expect(Number.isFinite(pose.x) && Number.isFinite(pose.y) && Number.isFinite(pose.roll), p.id).toBe(true);
        expect(pose.span).toBeGreaterThan(3);
        expect(pose.pitch).toBeGreaterThanOrEqual(0);
        expect(pose.pitch).toBeLessThanOrEqual(0.96);
      }
    }
  });

  it('move smoothly: no jumps between frames of a path move', () => {
    const walk = presets.find((p) => p.id === 'broll:walkthrough')!;
    const dur = presetDuration(walk);
    let prev = evalPreset(walk, 0);
    for (let t = 1 / 30; t <= dur; t += 1 / 30) {
      const cur = evalPreset(walk, t);
      expect(Math.hypot(cur.x - prev.x, cur.y - prev.y)).toBeLessThan(0.6);
      expect(Math.abs(angleDelta(prev.roll, cur.roll))).toBeLessThan(0.12);
      prev = cur;
    }
  });

  it('loop and ping-pong without leaving the keyed range', () => {
    const p = presets.find((x) => x.end === 'pingpong')!;
    const dur = presetDuration(p);
    const a = evalPreset(p, dur * 0.25);
    const b = evalPreset(p, dur * 1.75);
    expect(a.x).toBeCloseTo(b.x, 5);
  });
});

describe('camera maths', () => {
  it('headingRoll puts north up at 0 and east up at -90°', () => {
    expect(headingRoll(0, -1)).toBeCloseTo(0);
    expect(headingRoll(1, 0)).toBeCloseTo(-Math.PI / 2);
  });

  it('interpolates roll the short way round and zoom on a log scale', () => {
    const p = lerpPose({ x: 0, y: 0, span: 10, pitch: 0, roll: 3 }, { x: 0, y: 0, span: 40, pitch: 0, roll: -3 }, 0.5);
    expect(Math.abs(p.roll)).toBeGreaterThan(3);
    expect(p.span).toBeCloseTo(20, 5);
  });

  it('frames over-the-shoulder shots from behind the first person, looking at the second', () => {
    const a = { x: 10, y: 10 };
    const b = { x: 10, y: 4 };
    const ots = trackPose('ots', a, b);
    expect(ots.roll).toBeCloseTo(headingRoll(0, -1));
    expect(ots.y).toBeLessThan(a.y);
    expect(ots.y).toBeGreaterThan(b.y);
    const rev = trackPose('reverse', a, b);
    expect(Math.abs(angleDelta(rev.roll, ots.roll))).toBeCloseTo(Math.PI);
    const two = trackPose('two-shot', a, b);
    expect(two.x).toBeCloseTo(10);
    expect(two.y).toBeCloseTo(7);
  });
});
