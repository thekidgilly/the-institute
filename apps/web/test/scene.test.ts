// @vitest-environment jsdom
/**
 * Boots the real Phaser facility scene against the browser-mode simulation (canvas renderer with a
 * stub 2D context, since jsdom cannot draw) and checks it builds the map, characters and lighting
 * and keeps updating without throwing.
 */
import { describe, expect, it } from 'vitest';

const calls = new Map<string, number>();
const fakeCtx: object = new Proxy({}, {
  get: (_t, k) => {
    if (k === 'canvas') return document.createElement('canvas');
    if (k === 'getImageData' || k === 'createImageData') return (w = 1, h = 1) => ({ data: new Uint8ClampedArray(4 * (w || 1) * (h || 1)), width: w, height: h });
    if (k === 'measureText') return () => ({ width: 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 });
    if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => ({ addColorStop: () => {} });
    if (k === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
    return (..._a: unknown[]) => { calls.set(String(k), (calls.get(String(k)) ?? 0) + 1); };
  },
  set: () => true,
});
HTMLCanvasElement.prototype.getContext = function (type: string) { return type === '2d' ? fakeCtx : null; } as never;
HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,';
(window as unknown as Record<string, unknown>).CanvasRenderingContext2D ??= function () {};

// jsdom never decodes images, so Phaser's built-in textures would never finish loading.
Object.defineProperty(HTMLImageElement.prototype, 'src', {
  configurable: true,
  get() { return (this as { _src?: string })._src ?? ''; },
  set(v: string) {
    (this as { _src?: string })._src = v;
    setTimeout(() => this.dispatchEvent(new Event('load')), 0);
  },
});
Object.defineProperty(HTMLImageElement.prototype, 'complete', { configurable: true, get: () => true });
for (const k of ['width', 'height', 'naturalWidth', 'naturalHeight'])
  Object.defineProperty(HTMLImageElement.prototype, k, { configurable: true, get: () => 32, set: () => {} });

window.focus = () => {};

describe('facility scene', () => {
  it('boots, renders frames and follows the simulation', async () => {
    const errors: unknown[] = [];
    window.addEventListener('error', (e) => errors.push(e.error ?? e.message));
    const Phaser = (await import('phaser')).default;
    const { FacilityScene } = await import('../src/game/FacilityScene');
    const { LocalHost } = await import('../src/host/LocalHost');
    const { connectHost, useStore } = await import('../src/store/store');
    // The demonstration world (a fresh app starts on a blank map with nobody on it).
    const { createSeedWorld } = await import('@institute/shared');
    const { packWorld } = await import('../src/store/packing');
    localStorage.setItem('institute.world.v2', JSON.stringify(packWorld(createSeedWorld())));
    localStorage.setItem('institute.cleanSlate.v1', '1');
    const host = new LocalHost();
    connectHost(host);
    await new Promise((r) => setTimeout(r, 200));
    expect(useStore.getState().world).toBeTruthy();

    const parent = document.createElement('div');
    document.body.appendChild(parent);
    const scene = new FacilityScene();
    let created = false;
    const origCreate = scene.create.bind(scene);
    scene.create = () => {
      try { origCreate(); created = true; } catch (e) { errors.push(e); }
    };
    const origUpdate = scene.update.bind(scene);
    let updates = 0;
    scene.update = (t: number, d: number) => {
      try { origUpdate(t, d); updates++; } catch (e) { errors.push(e); }
    };
    const game = new Phaser.Game({
      type: Phaser.CANVAS, parent, width: 800, height: 600, pixelArt: true, banner: false,
      scene: [scene], fps: { target: 30, forceSetTimeOut: true }, audio: { noAudio: true },
    });
    // Painting the whole property takes a moment before the first frame (longer on slow machines):
    // wait for the scene, then let it run for two seconds.
    for (let i = 0; i < 120 && !created && !errors.length; i++) await new Promise((r) => setTimeout(r, 250));
    const before = updates;
    await new Promise((r) => setTimeout(r, 2000));
    expect(errors).toEqual([]);
    expect(created).toBe(true);
    expect(updates - before).toBeGreaterThan(10);
    // Something was actually drawn.
    expect((calls.get('drawImage') ?? 0) + (calls.get('fillRect') ?? 0)).toBeGreaterThan(100);
    // People are drawn half as big again, untinted even while waiting, from power-of-two sheets
    // (so the renderer can keep mipmaps of them).
    const views = [...(scene as unknown as { chars: Map<string, { sprite: Phaser.GameObjects.Sprite; textureKey: string }> }).chars.values()];
    expect(views.length).toBeGreaterThan(0);
    const waiting = useStore.getState().world!.characters.find((x) => x.status === 'active' && x.kind !== 'director')!;
    await useStore.getState().run({ type: 'setAutonomy', id: waiting.id, mode: 'frozen' });
    await new Promise((r) => setTimeout(r, 400));
    for (const v of views) {
      expect(v.sprite.scaleX).toBeCloseTo(0.75);
      expect(v.sprite.isTinted).toBe(false);
      const src = scene.textures.get(v.sprite.texture.key).source[0];
      expect([src.width, src.height].every((n) => (n & (n - 1)) === 0)).toBe(true);
    }
    // Name plates are page text over the map (sharp on any screen), one per person, untouchable.
    const plates = parent.querySelectorAll('.name-layer .np');
    expect(plates.length).toBe(views.length);
    expect([...plates].some((e) => (e.textContent ?? '').length > 0)).toBe(true);
    // Selecting a character and following works.
    const c = useStore.getState().world!.characters[1];
    useStore.getState().select({ kind: 'character', id: c.id }, true);
    await new Promise((r) => setTimeout(r, 500));
    expect(errors).toEqual([]);
    game.destroy(true);
    await new Promise((r) => setTimeout(r, 400));
    expect(errors).toEqual([]);
    // (Its save timer would otherwise go on after the test, when there is no window to save to.)
    host.stop();
  }, 60000);
});
