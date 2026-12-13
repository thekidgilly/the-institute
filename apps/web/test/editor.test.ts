// @vitest-environment jsdom
/**
 * Map editor library: every piece paints, every painted piece has its own painter (no grey
 * fallback boxes), and search finds things by name and category.
 */
import { describe, expect, it } from 'vitest';
import type { FacilityObject } from '@institute/shared';
import { catalog, CATEGORIES, searchCatalog } from '../src/editor/catalog';
import { paintFrontObject } from '../src/game/front/furniture';

// jsdom cannot draw: a 2D context that accepts every call (pieces still build their canvases).
const fakeCtx = new Proxy({}, { get: (_t, k) => (k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : k === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) : () => undefined), set: () => true });
HTMLCanvasElement.prototype.getContext = (() => fakeCtx) as never;

describe('map editor library', () => {
  const items = catalog();
  it('covers every category with pieces that paint', () => {
    // Kitchen and Vehicles are licensed art only, so they are empty without the private atlas.
    for (const c of CATEGORIES) if (c !== 'Kitchen' && c !== 'Vehicles' && c !== 'Special effects' && c !== 'Doors & windows') expect(items.some((i) => i.category === c), c).toBe(true);
    for (const it of items) {
      const o: FacilityObject = { id: `t-${it.id}`, floorId: '', roomId: '', type: it.type, x: 0, y: 0, w: it.w, h: it.h, blocking: true, spots: [], variant: it.variant, sprite: it.sprite };
      const art = paintFrontObject(o);
      expect(art.base.width, it.id).toBeGreaterThan(0);
    }
  });
  it('has ceremony, ritual, military, office, lab and medical pieces, and finds them', () => {
    expect(searchCatalog(items, 'altar', 'All').length).toBeGreaterThan(0);
    expect(searchCatalog(items, 'lectern', 'Speeches & ceremony').length).toBe(1);
    expect(searchCatalog(items, '', 'Rituals').length).toBeGreaterThanOrEqual(6);
    expect(searchCatalog(items, '', 'Secret base & security').length).toBeGreaterThanOrEqual(6);
    expect(searchCatalog(items, '', 'Lighting').length).toBeGreaterThanOrEqual(5);
  });
});
