import { describe, expect, it } from 'vitest';
import { hallCutoutCover, hallCutoutNames, hasHallCutout } from '../src/game/hallCutouts';

describe('hall piece cut-outs', () => {
  it('covers the free-standing pieces, each shape filling its frame exactly', () => {
    const names = hallCutoutNames();
    // Candle stands, globes, plants, banners and the podium.
    expect(names.length).toBe(11);
    for (const n of names) {
      const cover = hallCutoutCover(n);
      // Each keeps its own shape and clears a real share of background around it.
      expect(cover).toBeGreaterThan(0.2);
      expect(cover).toBeLessThan(0.9);
    }
    // Only when the pack's frame is the size the shape was made for.
    expect(hasHallCutout('ak_oh_scene_113', 36, 78)).toBe(true);
    expect(hasHallCutout('ak_oh_scene_113', 40, 78)).toBe(false);
    expect(hasHallCutout('ak_oh_scene_129', 1, 1)).toBe(false);
  });
});
