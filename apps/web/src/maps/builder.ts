/**
 * Helpers for building designed maps from the Library: every room and piece goes through the same
 * map edits the editor uses, so a scene is an ordinary map you can change afterwards.
 */
import { applyFacilityEdit, blankFacility, type Facility, type FacilityEdit, type FxSettings } from '@institute/shared';
import { catalog, type CatalogItem } from '../editor/catalog';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PutOptions {
  blocking?: boolean;
  fx?: FxSettings;
  w?: number;
  h?: number;
  flip?: boolean;
  /** Use this sprite instead of the Library item's (e.g. a darker tree shade). */
  sprite?: string;
}

export class MapBuilder {
  f: Facility;
  readonly problems: string[] = [];
  private items = new Map<string, CatalogItem>();
  private seed: number;

  constructor(
    readonly W: number,
    readonly H: number,
    seed = 7,
  ) {
    this.f = blankFacility(W, H);
    for (const it of catalog()) this.items.set(it.id, it);
    this.seed = seed;
  }

  /** A repeatable random number in [0, 1). */
  rnd(): number {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return this.seed / 0x7fffffff;
  }

  item(id: string): CatalogItem | undefined {
    return this.items.get(id) ?? this.items.get(`lic-${id}`) ?? this.items.get(`grounds-${id}`) ?? this.items.get(`fx-${id}`);
  }

  apply(e: FacilityEdit): boolean {
    try {
      this.f = applyFacilityEdit(this.f, e).facility;
      return true;
    } catch (err) {
      this.problems.push(`${e.op}: ${(err as Error).message}`);
      return false;
    }
  }

  /** Place a Library piece with its top-left at (x, y). */
  put(id: string, x: number, y: number, o: PutOptions = {}): boolean {
    const it = this.item(id);
    if (!it) {
      this.problems.push(`missing ${id}`);
      return false;
    }
    return this.apply({
      op: 'add',
      object: {
        type: it.type,
        x: Math.round(x),
        y: Math.round(y),
        w: o.w ?? it.w,
        h: o.h ?? it.h,
        variant: it.variant,
        sprite: o.sprite ?? it.sprite,
        label: it.licensed || it.type === 'fx' || it.type === 'grounds' ? it.name : undefined,
        ...(o.blocking !== undefined ? { blocking: o.blocking } : it.blocking !== undefined ? { blocking: it.blocking } : {}),
        ...(o.fx ? { fx: o.fx } : {}),
        ...(o.flip ? { flip: true } : {}),
      },
    });
  }

  /** Place a piece centred on (cx, cy). */
  putAt(id: string, cx: number, cy: number, o: PutOptions = {}): boolean {
    const it = this.item(id);
    if (!it) return this.put(id, cx, cy, o);
    return this.put(id, cx - (o.w ?? it.w) / 2, cy - (o.h ?? it.h) / 2, o);
  }

  paintCells(cells: { x: number; y: number }[], finish: string): void {
    const ok = cells.filter((c) => c.x >= 1 && c.y >= 1 && c.x < this.W - 1 && c.y < this.H - 1);
    if (ok.length) this.apply({ op: 'paintFloor', cells: ok.map((c) => ({ ...c, finish })) });
  }

  paint(r: Rect, finish: string): void {
    const cells: { x: number; y: number }[] = [];
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) cells.push({ x, y });
    this.paintCells(cells, finish);
  }

  /** Build a room (no furniture) and return its inside. */
  room(template: string, r: Rect, name: string, finish?: string): Rect {
    this.apply({ op: 'buildRoom', template, x: r.x, y: r.y, w: r.w, h: r.h, name, furnish: false, ...(finish ? { finish } : {}) });
    const outdoor = /clearing|grounds|garden|yard/.test(template);
    return outdoor ? r : { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 };
  }

  ambient(a: 'day' | 'dusk' | 'night'): void {
    this.apply({ op: 'setAmbient', ambient: a });
  }

  /** Points round an ellipse. */
  ring(cx: number, cy: number, rx: number, ry: number, n: number, start = 0): { x: number; y: number }[] {
    return [...Array(n).keys()].map((i) => {
      const a = start + (i / n) * Math.PI * 2;
      return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry };
    });
  }
}

/** Trees for forests: the Library's trees, some in a darker shade for depth. */
export const FOREST_TREES = ['tree:pine:l', 'tree:pine:m', 'tree:moss:l', 'tree:leaf:l', 'tree:moss:m', 'tree:leaf:m', 'tree:pine:s'];

/** Fill the map with forest outside the given test, on a jittered grid (trees may overlap). */
export function forest(b: MapBuilder, keepClear: (x: number, y: number) => boolean, opts: { stepX?: number; stepY?: number; dark?: number } = {}): void {
  const sx = opts.stepX ?? 3;
  const sy = opts.stepY ?? 2;
  for (let y = -1; y < b.H - 1; y += sy)
    for (let x = -1; x < b.W - 1; x += sx) {
      const jx = x + Math.floor(b.rnd() * 2);
      const jy = y + Math.floor(b.rnd() * 2);
      const kind = FOREST_TREES[Math.floor(b.rnd() * FOREST_TREES.length)];
      const it = b.item(`${kind}:1`);
      if (!it) continue;
      const cx = jx + it.w / 2;
      const cy = jy + it.h;
      if (keepClear(cx, cy) || jx < 0 || jy < 0 || jx + it.w > b.W || jy + it.h > b.H) continue;
      const shadeIdx = b.rnd() < (opts.dark ?? 0.5) ? 2 : b.rnd() < 0.5 ? 1 : 0;
      b.put(`${kind}:1`, jx, jy, { blocking: false, sprite: `g:${kind}:${shadeIdx}` });
    }
}
