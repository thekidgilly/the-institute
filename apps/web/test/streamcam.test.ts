/**
 * The Head Doctor's streaming camera: script splitting, the line queue, mouth shapes and the
 * front-facing portrait. (The full camera is checked in Chromium; see DEVLOG.)
 */
import { describe, expect, it } from 'vitest';
import { seedCharacters } from '@institute/shared';
import { PixelBuffer } from '../src/game/art/pixelBuffer';
import { paintBust, type BustPose } from '../src/streamcam/bust';
import { baseSize, speechState, visemeAt } from '../src/streamcam/render';
import { lineDuration, splitScript, useStreamCam } from '../src/store/streamcam';

describe('stream camera script', () => {
  it('splits a script into lines and long paragraphs at sentence ends', () => {
    expect(splitScript('Good evening.\n\nWe begin.')).toEqual(['Good evening.', 'We begin.']);
    const long = 'This is a sentence that goes on for a while. '.repeat(6).trim();
    const parts = splitScript(long);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.length <= 140)).toBe(true);
  });

  it('plays script lines one after another and drops stale live lines', () => {
    const s = useStreamCam.getState();
    s.clear();
    s.setOptions({ live: true, pace: 20 });
    expect(s.say('One.\nTwo.')).toBe(2);
    s.sayLive('live a');
    s.sayLive('live b');
    expect(useStreamCam.getState().queue.map((l) => l.text)).toEqual(['One.', 'Two.', 'live b']);
    const t0 = 1_000_000;
    expect(useStreamCam.getState().tick(t0)?.text).toBe('One.');
    const d = lineDuration('One.', 20);
    expect(useStreamCam.getState().tick(t0 + d - 10)?.text).toBe('One.');
    expect(useStreamCam.getState().tick(t0 + d + 10)).toBeNull();
    expect(useStreamCam.getState().tick(t0 + d + 600)?.text).toBe('Two.');
    useStreamCam.getState().setOptions({ live: false });
    useStreamCam.getState().sayLive('ignored');
    expect(useStreamCam.getState().queue.map((l) => l.text)).toEqual(['live b']);
    useStreamCam.getState().clear();
  });

  it('moves the mouth with the text and frames every format with 180 px on the short side', () => {
    expect(visemeAt('mob', 0)).toBe(0);
    expect(visemeAt('mob', 1)).toBe(3);
    expect(visemeAt('hat', 1)).toBe(2);
    expect(visemeAt('a b', 1)).toBe(0);
    const s = { id: 1, text: 'Hello there', source: 'script' as const, startedAt: 0, durationMs: 2000 };
    expect(speechState(s, 500, 10)).toMatchObject({ shown: 5, talking: true });
    expect(speechState(s, 5000, 10).talking).toBe(false);
    expect(baseSize(16 / 9)).toEqual({ w: 320, h: 180 });
    expect(baseSize(9 / 16)).toEqual({ w: 180, h: 320 });
    expect(baseSize(1)).toEqual({ w: 180, h: 180 });
  });
});

describe('stream camera portrait', () => {
  const doctor = seedCharacters().find((c) => c.kind === 'director')!;
  const pose = (p: Partial<BustPose> = {}): BustPose => ({ cx: 160, hy: 77, lid: 0, gaze: 0, mouth: 0, brow: 0, breath: 0, gesture: 0, H: 180, W: 320, rimL: '#4ae0ff', rimR: '#ff4ad5', light: 1, alarm: 0, ...p });
  const paint = (p: Partial<BustPose>) => {
    const b = new PixelBuffer(320, 180);
    paintBust(b, doctor.appearance, pose(p), doctor.age);
    return b;
  };
  const diff = (a: PixelBuffer, b: PixelBuffer) => a.data.reduce((n, v, i) => n + (v !== b.data[i] ? 1 : 0), 0);

  it('the Head Doctor is a man with a goatee, and is painted centred in frame', () => {
    expect(doctor.firstName).toBe('Victor');
    expect(doctor.appearance.facialHair).toBe('goatee');
    const b = paint({});
    const at = (x: number, y: number) => b.data[(y * 320 + x) * 4 + 3];
    expect(at(160, 77)).toBe(255); // face
    expect(at(160, 170)).toBe(255); // shirt and tie
    expect(at(2, 2)).toBe(0); // background left for the room
  });

  it('blinks, talks and gestures', () => {
    const base = paint({});
    expect(diff(base, paint({ lid: 1 }))).toBeGreaterThan(8);
    expect(diff(base, paint({ mouth: 2 }))).toBeGreaterThan(8);
    expect(diff(base, paint({ gesture: 1 }))).toBeGreaterThan(50);
  });
});
