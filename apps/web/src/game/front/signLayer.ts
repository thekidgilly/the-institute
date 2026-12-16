/**
 * Room name signs as page text over the map (rooms that say where their sign hangs: Room.sign).
 * Like the name plates (nameLayer.ts), they are drawn by the browser at the screen's own
 * resolution, so they stay sharp at any zoom; the scene says where the map is.
 */
import type { Room } from '@institute/shared';

interface Sign {
  el: HTMLDivElement;
  text: string;
  /** Tile position of the sign's centre. */
  x: number;
  y: number;
  shown: boolean;
  at: string;
  size: string;
}

/** Long names go on two lines, split near the middle (at " & " if there is one). */
function lines(name: string): string[] {
  const n = name.trim().toUpperCase();
  if (n.length <= 15) return [n];
  const amp = n.indexOf(' & ');
  if (amp > 0) return [n.slice(0, amp), '& ' + n.slice(amp + 3)];
  const mid = n.length / 2;
  let best = -1;
  for (let i = 0; i < n.length; i++) if (n[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return best < 0 ? [n] : [n.slice(0, best), n.slice(best + 1)];
}

export class SignLayer {
  private root: HTMLDivElement;
  private items = new Map<string, Sign>();
  private rooms: readonly Room[] | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.root = document.createElement('div');
    this.root.className = 'sign-layer';
    this.root.setAttribute('aria-hidden', 'true');
    canvas.parentElement?.appendChild(this.root);
  }

  /** The rooms' signs (only touches the page when a room's sign or name changed). */
  sync(rooms: readonly Room[]): void {
    if (rooms === this.rooms) return;
    this.rooms = rooms;
    const keep = new Set<string>();
    for (const r of rooms) {
      if (!r.sign) continue;
      keep.add(r.id);
      let s = this.items.get(r.id);
      if (!s) {
        const el = document.createElement('div');
        el.className = 'rs';
        el.style.display = 'none';
        this.root.appendChild(el);
        s = { el, text: '', x: 0, y: 0, shown: false, at: '', size: '' };
        this.items.set(r.id, s);
      }
      s.x = r.sign.x;
      s.y = r.sign.y;
      if (s.text !== r.name) {
        s.text = r.name;
        s.el.replaceChildren(...lines(r.name).map((l) => Object.assign(document.createElement('span'), { textContent: l })));
      }
    }
    for (const [id, s] of this.items)
      if (!keep.has(id)) {
        s.el.remove();
        this.items.delete(id);
      }
  }

  /**
   * Place every sign. toScreen gives a world point's position on the page (CSS px from the
   * layer's corner); size is the lettering's height in CSS px; shown false hides them all.
   */
  place(toScreen: (wx: number, wy: number) => { x: number; y: number }, tile: number, size: number, shown: boolean): void {
    const fs = `${(Math.round(size * 4) / 4).toFixed(2)}px`;
    for (const s of this.items.values()) {
      if (shown !== s.shown) {
        s.shown = shown;
        s.el.style.display = shown ? '' : 'none';
      }
      if (!shown) continue;
      if (fs !== s.size) {
        s.size = fs;
        s.el.style.fontSize = fs;
      }
      const p = toScreen(s.x * tile, s.y * tile);
      const at = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0) translate(-50%,-50%)`;
      if (at !== s.at) {
        s.at = at;
        s.el.style.transform = at;
      }
    }
  }

  destroy(): void {
    this.root.remove();
    this.items.clear();
  }
}
