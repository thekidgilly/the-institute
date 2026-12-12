/**
 * Institute Studios: output formats, the automatic camera director and replay frame lookup.
 * (Real recording and playback are checked in Chromium; see DEVLOG.)
 */
import { describe, expect, it } from 'vitest';
import { CameraDirector, MAX_SHOT, MIN_SHOT } from '../src/studio/director';
import { coverCrop, fitRect, outputSize, supportedMimeTypes } from '../src/studio/formats';
import { frameIndexAt } from '../src/studio/session';

describe('studio formats', () => {
  it('sizes every aspect at every quality with the quality on the short side', () => {
    expect(outputSize('16:9', 1080)).toEqual({ w: 1920, h: 1080 });
    expect(outputSize('9:16', 1080)).toEqual({ w: 1080, h: 1920 });
    expect(outputSize('1:1', 720)).toEqual({ w: 720, h: 720 });
    expect(outputSize('4:5', 1080)).toEqual({ w: 1080, h: 1350 });
    expect(outputSize('16:9', 2160)).toEqual({ w: 3840, h: 2160 });
  });
  it('fits and crops frames to an aspect', () => {
    const r = fitRect({ x: 0, y: 0, w: 1000, h: 800 }, 9 / 16);
    expect(r.h).toBe(800);
    expect(Math.abs(r.w / r.h - 9 / 16)).toBeLessThan(0.01);
    const c = coverCrop({ x: 0, y: 0, w: 400, h: 300 }, 1);
    expect(c).toEqual({ x: 50, y: 0, w: 300, h: 300 });
  });
  it('offers MP4 only when the browser can record it', () => {
    expect(supportedMimeTypes((t) => t.startsWith('video/webm')).map((t) => t.ext)).toEqual(['webm']);
    expect(supportedMimeTypes(() => true).map((t) => t.ext)).toEqual(['webm', 'mp4']);
  });
});

describe('camera director', () => {
  const presets = new Set(['room:lab:medium', 'room:lab:establishing', 'room:lab:overview', 'room:cafe:medium', 'room:cafe:overview', 'broll:aerial']);
  const base = { presets, broll: ['broll:aerial'], incidents: [] as { id: string; roomId?: string; severity: number }[] };
  const people = (speaking: boolean) => [
    { id: 'a', x: 10, y: 10, roomId: 'cafe', speaking },
    { id: 'b', x: 11, y: 10, roomId: 'cafe', speaking: false },
    { id: 'c', x: 40, y: 10, roomId: 'lab', speaking: false },
  ];

  it('cuts to a conversation and holds each shot at least the minimum length', () => {
    const d = new CameraDirector(1);
    const first = d.update({ ...base, now: 0, people: people(true) });
    expect(first?.kind).toBe('track');
    expect(first && first.kind === 'track' && first.ids).toEqual(['a', 'b']);
    // A new incident just after the cut must wait for the minimum shot length.
    expect(d.update({ ...base, now: 1, people: people(false), incidents: [{ id: 'i1', roomId: 'lab', severity: 1 }] })).toBeNull();
    const later = d.update({ ...base, now: MIN_SHOT + 0.1, people: people(false), incidents: [] });
    // i1 was already seen while the shot held, so nothing new; quiet room shots wait for MAX_SHOT.
    expect(later).toBeNull();
  });

  it('cuts to the room of a serious incident sooner', () => {
    const d = new CameraDirector(2);
    d.update({ ...base, now: 0, people: people(false) });
    const s = d.update({ ...base, now: 2, people: people(false), incidents: [{ id: 'x', roomId: 'lab', severity: 3 }] });
    expect(s).toEqual({ kind: 'preset', presetId: 'room:lab:establishing', reason: 'incident' });
  });

  it('moves on when nothing happens, never asking for a missing preset', () => {
    const d = new CameraDirector(3);
    let t = 0;
    const cuts = [];
    for (let i = 0; i < 12; i++) {
      t += MAX_SHOT + 0.5;
      const s = d.update({ ...base, now: t, people: people(false) });
      if (s) cuts.push(s);
    }
    expect(cuts.length).toBeGreaterThan(5);
    for (const s of cuts) if (s.kind === 'preset') expect(presets.has(s.presetId)).toBe(true);
    expect(cuts.some((s) => s.kind === 'preset' && s.presetId === 'broll:aerial')).toBe(true);
  });
});

describe('replay', () => {
  it('finds the frame showing at any moment', () => {
    const frames = [{ t: 0 }, { t: 100 }, { t: 200 }, { t: 300 }];
    expect(frameIndexAt(frames, -5)).toBe(0);
    expect(frameIndexAt(frames, 150)).toBe(1);
    expect(frameIndexAt(frames, 200)).toBe(2);
    expect(frameIndexAt(frames, 999)).toBe(3);
  });
});
