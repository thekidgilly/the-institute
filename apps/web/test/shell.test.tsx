// @vitest-environment jsdom
/**
 * Smoke test of the Director interface in browser mode: renders the whole app shell (with the
 * Phaser map stubbed out, since jsdom has no canvas), opens every section and drives a few controls.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { LIBRARY_WALL_STYLES } from '@institute/shared';

vi.mock('../src/game/PhaserGame', () => ({ PhaserGame: () => null, focusMap: () => {}, getScene: () => null }));
// jsdom has no ResizeObserver.
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} disconnect() {} };

// jsdom has no canvas: give the procedural art a do-nothing 2D context.
const fakeCtx = new Proxy({}, {
  get: (_t, k) => (k === 'getImageData' || k === 'createImageData' ? () => ({ data: new Uint8ClampedArray(4 * 64 * 64), width: 64, height: 64 }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}),
  set: () => true,
});
HTMLCanvasElement.prototype.getContext = (() => fakeCtx) as never;
HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { App } = await import('../src/app/App');
const { LocalHost } = await import('../src/host/LocalHost');
const { connectHost, useStore } = await import('../src/store/store');
const { useEditor } = await import('../src/store/editor');

const errors: unknown[] = [];
const origError = console.error;
console.error = (...a: unknown[]) => {
  errors.push(a);
  origError(...a);
};

// The demonstration world, so there are people and rooms to drive (a fresh app starts blank).
const { createSeedWorld } = await import('@institute/shared');
const { packWorld } = await import('../src/store/packing');
localStorage.setItem('institute.world.v2', JSON.stringify(packWorld(createSeedWorld())));
localStorage.setItem('institute.cleanSlate.v1', '1');
const host = new LocalHost();
const el = document.createElement('div');
document.body.appendChild(el);
const root = createRoot(el);

function click(node: Element | null | undefined) {
  expect(node, 'element to click').toBeTruthy();
  act(() => (node as HTMLElement).click());
}
const byText = (sel: string, text: string) => [...el.querySelectorAll(sel)].find((n) => n.textContent?.trim().includes(text));

afterAll(() => {
  act(() => root.unmount());
});

describe('director interface (browser mode)', () => {
  it('renders the shell with all five sections and their tabs', async () => {
    connectHost(host);
    await act(async () => {
      root.render(<App />);
      await new Promise((r) => setTimeout(r, 300));
    });
    expect(useStore.getState().world).toBeTruthy();
    const nav = el.querySelectorAll('nav button');
    expect(nav.length).toBe(5);
    expect([...nav].map((b) => b.textContent)).toEqual(['Facility', 'Proctor', 'Command Center', 'Library', 'Settings']);
    for (const b of nav) {
      click(b);
      expect(el.textContent!.length).toBeGreaterThan(50);
      // Every tab inside the section renders too.
      for (const t of [...el.querySelectorAll('.panel .tabs button')]) {
        click(t);
        expect(el.textContent!.length).toBeGreaterThan(50);
      }
      click(b);
    }
    // The building tools come first: Walls (Room, Wall, Eraser), then Flooring; Packs are cards
    // that open their pieces.
    click(nav[3]);
    const tab = (name: string) => [...el.querySelectorAll('button[role="tab"]')].find((b) => b.querySelector('span:last-child')?.textContent === name);
    // Packs come first and the Library opens on them.
    expect([...el.querySelectorAll('button[role="tab"]')][0].textContent).toContain('Packs');
    expect(tab('Packs')!.getAttribute('aria-selected')).toBe('true');
    click(tab('Walls'));
    // One card per wall type (no separate Room and Wall tools): drag for a wall, both ways for a room.
    expect([...el.querySelectorAll('.wall-grid .lib-item span')].map((n) => n.textContent)).toEqual(LIBRARY_WALL_STYLES.map((w) => w.name));
    click(el.querySelector('.wall-grid .lib-item')!);
    expect(useEditor.getState().room?.id).toBe('empty');
    expect(useEditor.getState().room?.wall).toBe(LIBRARY_WALL_STYLES[0].id);
    expect(el.querySelector('.place-hint')?.textContent).toContain('both ways for a room');
    act(() => useEditor.getState().cancel());
    click(nav[3]);
    click(tab('Flooring'));
    // Floors only (the eraser is on the floating edit toolbar).
    click(el.querySelectorAll('.lib-grid .lib-item')[0]);
    expect(useEditor.getState().tool).toBe('finish');
    act(() => useEditor.getState().cancel());
    // Characters: the ready-made characters (their art is private, so this build says it is missing).
    click(nav[3]);
    click(tab('Characters'));
    expect(el.textContent).toMatch(/character art is not in this build|Ruined Temple/);
    click(tab('Packs'));
    expect(el.textContent).toMatch(/No packs in this build|assets?/);
    act(() => useStore.getState().openSection(null));
    // Command Center: overview, cameras, log, controls; no Doctor tab.
    click(nav[2]);
    click(byText('button', 'Overview')!);
    expect(el.textContent).toContain('in the facility');
    expect(byText('.tabs button', 'The Doctor')).toBeUndefined();
    click(nav[2]);
    // Proctor: the assistant greets and asks what's needed (no ready-made requests to tap); its
    // Experiments button opens the experiments.
    click(nav[1]);
    expect(el.querySelector('.proctor-head')?.textContent).toContain('PROCTOR');
    expect(el.querySelector('.proctor-msg')?.textContent).toContain('What do you need set up today?');
    expect(el.querySelectorAll('.proctor-chips .chip').length).toBe(0);
    // My experiments: the cards (none yet in the demonstration world), and the full list from there.
    click(byText('.proctor-tabs button', 'My experiments')!);
    expect(el.querySelector('.xboard-empty, .xboard')).not.toBeNull();
    click(el.querySelector('.xboard-all') as HTMLElement);
    // Experiments: a template sets up a draft with people already chosen.
    click(el.querySelector('.tpl-card')!);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 100));
    });
    const ex = useStore.getState().world!.experiments[0];
    expect(ex.participants.length).toBeGreaterThan(0);
    expect(el.textContent).toContain('Start experiment and watch');
    click(nav[1]);
    expect(errors).toEqual([]);
  });

  it('keeps the edit handle (with its lock) whether the map editor is locked or not', async () => {
    const before = errors.length;
    act(() => useEditor.getState().setUnlocked(false));
    expect(el.querySelector('.edit-dock-tab')).not.toBeNull();
    expect(el.querySelector('.edit-dock-btn.lock')?.textContent).toContain('Locked');
    expect(el.querySelector('.edit-dock-btn[title="Eraser"]')).toBeNull();
    act(() => (el.querySelector('.edit-dock-btn.lock') as HTMLElement).click());
    expect(useEditor.getState().unlocked).toBe(true);
    expect(el.querySelector('.edit-dock-btn.lock')?.textContent).toContain('Editing');
    expect(el.querySelector('.edit-dock-btn[title="Eraser"]')).not.toBeNull();
    // A tapped character shows in the strip, with Remove.
    const c = useStore.getState().world!.characters.find((x) => x.status === 'active' && x.kind !== 'director')!;
    act(() => useStore.getState().select({ kind: 'character', id: c.id }));
    expect(el.querySelector('.edit-dock-cur .nm')?.textContent).toContain(c.firstName);
    expect(byText('.edit-dock-btn', 'Remove')).toBeDefined();
    act(() => useStore.getState().select(null));
    // The menu no longer has the Night or Map editor switches.
    expect(el.querySelector('.menu-switch')).toBeNull();
    expect(el.querySelector('.rail')).not.toBeNull();
    expect(errors.slice(before).filter((e) => String(e).includes('hooks') || String(e).includes('Hooks'))).toEqual([]);
  });

  it('opens a character inspector and switches tabs', async () => {
    const c = useStore.getState().world!.characters.find((x) => x.firstName === 'Walter')!;
    act(() => useStore.getState().select({ kind: 'character', id: c.id }));
    expect(el.textContent).toContain('Walter');
    for (const t of ['Memories', 'People', 'Status']) {
      const b = byText('button', t);
      if (b) click(b);
    }
    expect(errors).toEqual([]);
  });

  it('runs director commands from the interface', async () => {
    let r = { ok: false };
    await act(async () => {
      r = await host.command({ type: 'triggerEvent', kind: 'alarm', roomId: 'cafeteria' });
    });
    expect(r.ok).toBe(true);
    await act(async () => {
      await new Promise((res) => setTimeout(res, 700));
    });
    expect(useStore.getState().world!.activeEvents.length).toBeGreaterThan(0);
    const room = useStore.getState().world!.facility.rooms[0];
    act(() => useStore.getState().select({ kind: 'room', id: room.id }));
    expect(el.textContent).toContain(room.name);
    expect(errors).toEqual([]);
  });
});
