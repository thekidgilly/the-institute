/**
 * The Head Doctor's streaming camera: script splitting, the line queue, mouth shapes and the
 * front-facing portrait. (The full camera is checked in Chromium; see DEVLOG.)
 */
import { describe, expect, it } from 'vitest';
import { seedCharacters } from '@institute/shared';
import { PixelBuffer } from '../src/game/art/pixelBuffer';
import { baseSize, paintSeatedRobe, speechState, visemeAt } from '../src/streamcam/render';
import { robePalette, ROBE_DEFAULT } from '../src/game/art/doctorRobe';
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

describe('stream camera Doctor', () => {
  const doctor = seedCharacters().find((c) => c.kind === 'director')!;
  const paint = (frame: number, talking = false, color = doctor.appearance.clothingColor) => {
    const b = new PixelBuffer(320, 180);
    paintSeatedRobe(b, color, 160, 29, frame, talking);
    return b;
  };
  const diff = (a: PixelBuffer, b: PixelBuffer) => a.data.reduce((n, v, i) => n + (v !== b.data[i] ? 1 : 0), 0);
  const at = (b: PixelBuffer, x: number, y: number) => Array.from(b.data.slice((y * 320 + x) * 4, (y * 320 + x) * 4 + 4));

  it('the Head Doctor wears the blue hooded robe, drawn at twice its 40x64 pixels and centred', () => {
    expect(doctor.firstName).toBe('Victor');
    expect(doctor.appearance.clothing).toBe('robe');
    expect(doctor.appearance.clothingColor).toBe(ROBE_DEFAULT);
    const b = paint(0);
    expect(at(b, 160, 29 + 2)[3]).toBe(255); // hood tip
    expect(at(b, 2, 2)[3]).toBe(0); // the room shows round him
    expect(at(b, 160 - 41, 100)[3]).toBe(0); // 80 px wide
    expect(at(b, 160 - 40, 29 + 128)[3]).toBe(0); // 128 px tall
  });

  it('his face is TV static that changes every frame and flares when he talks', () => {
    expect(diff(paint(0), paint(1))).toBeGreaterThan(100);
    expect(diff(paint(0), paint(0))).toBe(0);
    expect(diff(paint(3), paint(3, true))).toBeGreaterThan(100);
  });

  it('recolours the robe but keeps the reference blue exact', () => {
    expect(robePalette(ROBE_DEFAULT).M).toEqual([68, 114, 220]);
    const red = robePalette('#b8283a').M;
    expect(red[0]).toBeGreaterThan(red[2]);
    expect(diff(paint(0), paint(0, false, '#b8283a'))).toBeGreaterThan(1000);
  });
});
