/**
 * People's name plates as page text over the map. The map is drawn at the page's pixel size and
 * scaled up to the phone's screen, so text drawn into it came out soft and blocky; plates laid
 * over it as HTML are drawn by the browser at the screen's own resolution, sharp at any zoom.
 * The scene still decides where each plate goes and whether it shows (FacilityScene).
 */

export type PlateRole = 'subject' | 'staff' | 'director';

/** The plate's height on screen (CSS px) at its normal size. */
export const PLATE_H = 17;

interface Plate {
  el: HTMLDivElement;
  key: string;
  w: number;
  shown: boolean;
  at: string;
}

export class NameLayer {
  private root: HTMLDivElement;
  private items = new Map<string, Plate>();
  private box = { x: 0, y: 0, k: 1 };

  constructor(private canvas: HTMLCanvasElement) {
    this.root = document.createElement('div');
    this.root.className = 'name-layer';
    this.root.setAttribute('aria-hidden', 'true');
    canvas.parentElement?.appendChild(this.root);
  }

  /** Set a plate's words (only touches the page when they change). Returns its width on screen. */
  set(id: string, main: string, sub: string, role: PlateRole): number {
    const key = `${main}|${sub}|${role}`;
    let p = this.items.get(id);
    if (p && p.key === key) return p.w;
    if (!p) {
      const el = document.createElement('div');
      el.className = 'np';
      el.style.display = 'none';
      this.root.appendChild(el);
      p = { el, key: '', w: 0, shown: false, at: '' };
      this.items.set(id, p);
    }
    p.key = key;
    p.el.className = `np np-${role}`;
    p.el.replaceChildren();
    if (!main) {
      p.w = 0;
      return 0;
    }
    const dot = document.createElement('i');
    const b = document.createElement('b');
    b.textContent = main.toUpperCase();
    p.el.append(dot, b);
    if (sub) {
      const s = document.createElement('span');
      s.textContent = sub;
      p.el.append(s);
    }
    // Measured while shown (hidden elements have no size).
    const was = p.el.style.display;
    p.el.style.display = '';
    p.w = p.el.offsetWidth || Math.round(main.length * 7 + sub.length * 6 + 24);
    p.el.style.display = was;
    return p.w;
  }

  /** Before placing a frame's plates: where the canvas sits now (read once, not per plate). */
  begin(): void {
    const c = this.canvas;
    this.box = { x: c.offsetLeft, y: c.offsetTop, k: c.width ? c.clientWidth / c.width : 1 };
  }

  /**
   * Put a plate with its top middle at (x, y) in the canvas's pixels, at `scale` (1: normal), or
   * hide it.
   */
  place(id: string, x: number, y: number, scale: number, shown: boolean): void {
    const p = this.items.get(id);
    if (!p) return;
    const show = shown && p.w > 0;
    if (show !== p.shown) {
      p.shown = show;
      p.el.style.display = show ? '' : 'none';
    }
    if (!show) return;
    const r = this.box;
    // Whole pixels at the normal size, so the text lands on the screen's pixel grid.
    const left = r.x + (x - (p.w * scale) / 2) * r.k;
    const top = r.y + y * r.k;
    const s = scale * r.k;
    const at = Math.abs(s - 1) < 0.01 ? `translate3d(${Math.round(left)}px,${Math.round(top)}px,0)` : `translate3d(${left.toFixed(1)}px,${top.toFixed(1)}px,0) scale(${s.toFixed(3)})`;
    if (at !== p.at) {
      p.at = at;
      p.el.style.transform = at;
    }
  }

  remove(id: string): void {
    this.items.get(id)?.el.remove();
    this.items.delete(id);
  }

  /** Hide every plate (the map is showing something else). */
  hideAll(): void {
    for (const p of this.items.values()) if (p.shown) {
      p.shown = false;
      p.el.style.display = 'none';
    }
  }

  destroy(): void {
    this.root.remove();
    this.items.clear();
  }

}
