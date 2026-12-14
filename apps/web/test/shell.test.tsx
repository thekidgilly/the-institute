// @vitest-environment jsdom
/**
 * Smoke test of the Director interface in browser mode: renders the whole app shell (with the
 * Phaser map stubbed out, since jsdom has no canvas), opens every section and drives a few controls.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterAll, describe, expect, it, vi } from 'vitest';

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
    expect([...nav].map((b) => b.textContent)).toEqual(['Facility', 'Experiments', 'Command Center', 'Library', 'Settings']);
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
    // The building tools come first; all character presets remain available.
    click(nav[3]);
    const tab = (name: string) => [...el.querySelectorAll('button[role="tab"]')].find(b => b.querySelector('span:last-child')?.textContent === name)!;
    expect(tab('Walls').getAttribute('aria-selected')).toBe('true');
    click(tab('Flooring'));
    click(el.querySelector('.lib-grid .lib-item')!);
    expect(useEditor.getState().tool).toBe('finish');
    act(() => useEditor.getState().cancel());
    click(nav[3]);
    click(tab('Characters'));
    expect(el.querySelectorAll('.look-gallery button').length).toBe(28);
    click(el.querySelector('.look-gallery button')!);
    expect(useEditor.getState().character?.name).toContain('Elias');
    expect(el.querySelector('.place-bar')?.textContent).toContain('Elias');
    act(() => useEditor.getState().cancel());
    // Design your own opens the character editor.
    click(nav[3]);
    click(tab('Characters'));
    click(byText('button', '+ Design your own')!);
    expect(el.querySelector('.editor input.text')).toBeTruthy();
    act(() => useStore.getState().openSection(null));
    // Command Center: overview tiles, the Doctor's robe colour, cameras, log, controls.
    click(nav[2]);
    click(byText('button', 'Overview')!);
    expect(el.textContent).toContain('in the facility');
    click(byText('button', 'The Doctor')!);
    expect(el.textContent).toContain('Robe colour');
    expect(el.textContent).not.toContain('Outfit');
    expect(el.textContent).not.toContain('No mask');
    click(el.querySelector('button[aria-label="Crimson robe"]')!);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(useStore.getState().world!.characters.find((c) => c.kind === 'director')!.appearance.clothingColor).toBe('#b8283a');
    click(nav[2]);
    // Experiments: a template sets up a draft with people already chosen.
    click(nav[1]);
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
    const r = await host.command({ type: 'triggerEvent', kind: 'alarm', roomId: 'cafeteria' });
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
