/**
 * Where furniture art stands in front of people: a coarse map of the opaque pixels of each piece
 * (4 world px cells) with the depth it is drawn at. The scene asks it whether someone is hidden
 * behind art (a hall's backdrop, a tall cabinet) and then draws a faint silhouette over the art, so
 * nobody vanishes from view whatever a pack's art covers.
 */

const CELL = 4;
const key = (cx: number, cy: number) => (cy + 1024) * 16384 + (cx + 1024);

export class Occluders {
  private parts = new Map<string, { cells: number[]; depth: number }>();
  private map = new Map<number, number>();
  private dirty = false;

  /** A piece's art (its canvas, drawn at x, y in world px at scale k) and the depth it is drawn at. */
  set(id: string, art: HTMLCanvasElement | OffscreenCanvas, x: number, y: number, k: number, depth: number, flip = false): void {
    const w = art.width;
    const h = art.height;
    const ctx = (art as HTMLCanvasElement).getContext('2d', { willReadFrequently: true } as CanvasRenderingContext2DSettings) as CanvasRenderingContext2D | null;
    if (!ctx || !w || !h) return this.remove(id);
    let data: Uint8ClampedArray;
    try {
      data = ctx.getImageData(0, 0, w, h).data;
    } catch {
      return this.remove(id);
    }
    const cells: number[] = [];
    const x1 = x + w * k;
    const y1 = y + h * k;
    for (let cy = Math.floor(y / CELL); cy * CELL < y1; cy++)
      for (let cx = Math.floor(x / CELL); cx * CELL < x1; cx++) {
        // The cell's middle, in the art's pixels.
        let px = Math.floor((cx * CELL + CELL / 2 - x) / k);
        const py = Math.floor((cy * CELL + CELL / 2 - y) / k);
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        if (flip) px = w - 1 - px;
        if (data[(py * w + px) * 4 + 3] >= 160) cells.push(key(cx, cy));
      }
    this.parts.set(id, { cells, depth });
    this.dirty = true;
  }

  remove(id: string): void {
    if (this.parts.delete(id)) this.dirty = true;
  }

  clear(): void {
    this.parts.clear();
    this.map.clear();
    this.dirty = false;
  }

  /** The depth of the art in front of a point drawn at `depth` (0 when nothing covers it). */
  coverAt(wx: number, wy: number, depth: number): number {
    if (this.dirty) this.rebuild();
    const d = this.map.get(key(Math.floor(wx / CELL), Math.floor(wy / CELL))) ?? 0;
    return d > depth ? d : 0;
  }

  /**
   * Is someone standing with their feet at (x, y), drawn at `depth` and `scale`, hidden behind art? Their
   * head, face and chest are checked across their width: a band is covered when two of its three
   * points are, and two covered bands mean hidden (a sliver of an armrest doesn't count). Returns
   * the depth to draw a silhouette at (just over the art), or 0.
   */
  hidden(x: number, y: number, depth: number, scale = 1): number {
    let n = 0;
    let top = 0;
    for (const dy of [31, 24, 16]) {
      let m = 0;
      let d = 0;
      for (const dx of [-4, 0, 4]) {
        const c = this.coverAt(x + dx * scale, y - dy * scale, depth);
        if (c) {
          m++;
          d = Math.max(d, c);
        }
      }
      if (m >= 2) {
        n++;
        top = Math.max(top, d);
      }
    }
    return n >= 2 ? top + 0.05 : 0;
  }

  private rebuild(): void {
    this.map.clear();
    for (const p of this.parts.values()) for (const c of p.cells) if ((this.map.get(c) ?? -Infinity) < p.depth) this.map.set(c, p.depth);
    this.dirty = false;
  }
}
