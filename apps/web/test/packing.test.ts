// @vitest-environment jsdom
/**
 * The game saved on the phone: maps packed as runs, under a new key, read back exactly.
 * A big black map used to save as nearly 5 MB, the most a phone keeps for the app.
 */
import { describe, expect, it } from 'vitest';
import { blankFacility, createSeedWorld, NEW_MAP_H, NEW_MAP_W, type WorldState } from '@institute/shared';
import { LocalBrain } from '@institute/ai';
import { Simulation } from '@institute/sim';
import { LocalHost } from '../src/host/LocalHost';
import { packWorld, unpackWorld } from '../src/store/packing';
import type { HostListener } from '../src/host/types';

function bigMapWorld(): WorldState {
  const local = new LocalBrain(7);
  const sim = new Simulation(createSeedWorld(7), { fallback: local, brain: local, now: () => '2026-12-12T00:00:00.000Z' });
  for (const c of sim.world.characters.filter((c) => c.status === 'active')) expect(sim.apply({ type: 'archiveCharacter', id: c.id }).ok).toBe(true);
  expect(sim.apply({ type: 'editFacility', edit: { op: 'replace', facility: blankFacility(NEW_MAP_W, NEW_MAP_H, 'void'), label: 'a new map' } }).ok).toBe(true);
  expect(sim.apply({ type: 'editFacility', edit: { op: 'buildRoom', template: 'lab', x: 120, y: 110, w: 12, h: 10 } }).ok).toBe(true);
  return sim.world;
}

const quiet: HostListener = { init() {}, view() {}, frame() {}, incidents() {}, speech() {}, connection() {} };

describe('saved game on this device', () => {
  it('packs every map in the game (and in the undo log) and reads it back exactly', () => {
    const w = bigMapWorld();
    const plain = JSON.stringify(w);
    const packed = JSON.stringify(packWorld(w));
    expect(packed.length).toBeLessThan(plain.length / 5);
    expect(JSON.stringify(unpackWorld(JSON.parse(packed) as WorldState))).toBe(plain);
  });

  it('moves an older save to the packed one, frees the old one, and opens with it', () => {
    localStorage.clear();
    const w = bigMapWorld();
    localStorage.setItem('institute.world.v1', JSON.stringify(w));
    const a = new LocalHost();
    a.start(quiet);
    expect(a.sim.world.facility.floors[0].width).toBe(NEW_MAP_W);
    expect(a.sim.world.facility.rooms.map((r) => r.name)).toEqual(w.facility.rooms.map((r) => r.name));
    a.stop(); // saves
    expect(localStorage.getItem('institute.world.v1')).toBeNull();
    const saved = localStorage.getItem('institute.world.v2')!;
    expect(saved.length).toBeLessThan(600_000);
    const b = new LocalHost();
    b.start(quiet);
    expect(b.sim.world.facility.floors[0].tiles).toEqual(a.sim.world.facility.floors[0].tiles);
    expect(b.sim.world.facility.floors[0].areas).toEqual(a.sim.world.facility.floors[0].areas);
    b.stop();
  });

  it('prefers the packed save over an old one an older version wrote beside it', () => {
    localStorage.clear();
    const mine = bigMapWorld();
    localStorage.setItem('institute.world.v2', JSON.stringify(packWorld(mine)));
    localStorage.setItem('institute.world.v1', JSON.stringify(createSeedWorld()));
    const h = new LocalHost();
    h.start(quiet);
    expect(h.sim.world.facility.floors[0].width).toBe(NEW_MAP_W);
    h.stop();
  });
});
