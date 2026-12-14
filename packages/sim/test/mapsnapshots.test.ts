/**
 * New map and Load map keep whole maps in the Director log for undo. Only the last few stay, so
 * the saved game stays small on phones; undo stops where the maps were dropped.
 */
import { describe, expect, it } from 'vitest';
import { blankFacility } from '@institute/shared';
import { makeSim } from './helpers';

const hasMap = (c: unknown) => !!(c as { edit?: { facility?: unknown } } | undefined)?.edit?.facility;

describe('map snapshots in the Director log', () => {
  it('keeps the last six map swaps with their maps, and undo stops before the older ones', () => {
    const { sim } = makeSim();
    for (let i = 0; i < 9; i++) expect(sim.apply({ type: 'editFacility', edit: { op: 'replace', facility: blankFacility(40 + i, 30), label: `map ${i}` } }).ok).toBe(true);
    const swaps = sim.world.directorLog.filter((a) => (a.payload as { edit?: { op?: string } }).edit?.op === 'replace');
    expect(swaps).toHaveLength(9);
    expect(swaps.filter((a) => hasMap(a.payload) && hasMap(a.inverse))).toHaveLength(6);
    expect(swaps.slice(0, 3).every((a) => a.inverse === undefined && !hasMap(a.payload))).toBe(true);
    expect((swaps[0].payload as { edit: { label: string } }).edit.label).toBe('map 0');
    // Undo walks back through the six kept swaps, then has nothing left.
    for (let i = 0; i < 6; i++) expect(sim.apply({ type: 'undo' }).ok).toBe(true);
    expect(sim.world.facility.floors[0].width).toBe(42); // map 2, the last one that could still be reached
    expect(sim.apply({ type: 'undo' }).ok).toBe(false);
  });
});
