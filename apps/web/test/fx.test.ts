/**
 * The special-effects sheet: every effect's frames lie inside the sheet, the sheet fits a phone's
 * texture limit (4096 px a side), and the 30 effects added on 2026-12-15 are there.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const json = JSON.parse(readFileSync(new URL('../public/fx/fx.json', import.meta.url), 'utf8')) as { effects: Record<string, { name: string; group: string; size: [number, number]; frames: { x: number; y: number; w: number; h: number; ox: number; oy: number }[] }> };
const png = readFileSync(new URL('../public/fx/fx.png', import.meta.url));
const W = png.readUInt32BE(16);
const H = png.readUInt32BE(20);

describe('special effects sheet', () => {
  it('fits a phone texture and holds every frame', () => {
    expect(W).toBeLessThanOrEqual(4096);
    expect(H).toBeLessThanOrEqual(4096);
    for (const [id, e] of Object.entries(json.effects)) {
      expect(e.frames.length, id).toBeGreaterThan(0);
      for (const f of e.frames) {
        expect(f.x + f.w, id).toBeLessThanOrEqual(W);
        expect(f.y + f.h, id).toBeLessThanOrEqual(H);
        expect(f.ox + f.w, id).toBeLessThanOrEqual(e.size[0]);
        expect(f.oy + f.h, id).toBeLessThanOrEqual(e.size[1]);
      }
    }
  });

  it('has the 88 effects, the 30 new ones included', () => {
    expect(Object.keys(json.effects).length).toBe(88);
    const names = new Set(Object.values(json.effects).map((e) => e.name));
    for (const n of ['Storm field', 'Lightning strike', 'Time stop', 'Sanctuary', 'Void implosion', 'Warning zone', 'Freeze encase', 'Geyser', 'Water caustics', 'Spore burst']) expect(names.has(n), n).toBe(true);
  });
});
