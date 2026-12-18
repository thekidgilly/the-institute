import { OPEN_GROUND, type Facility } from '@institute/shared';
import { T } from './front';

/**
 * Which parts of the building picture an edit can change, so the scene repaints only those
 * (paintBuildingFront with a clip) instead of the whole building. Everything the painter draws for
 * a tile depends on the tiles within two of it, and on the room (or hallway) it belongs to: its
 * walls, light beam and wall fixtures all stay inside that room's box. So the parts to repaint are
 * the changed tiles and the whole boxes of every room or hallway an edit touched, with a margin.
 */
export interface ShellSnap {
  key: string;
  w: number;
  h: number;
  tiles: number[];
  areas: string[];
  finish: string[];
  walls: string[];
  recs: Map<string, string>;
  /** Each record's tile boxes (rooms' bounds, hallways' rects, doors' and windows' tiles). */
  boxes: Map<string, Box[]>;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const globalKey = (f: Facility) => {
  const fl = f.floors[0];
  return `${f.site ?? ''}|${f.ground ?? ''}|${f.groundsInit ?? 0}|${fl.width}x${fl.height}`;
};

const tilesBox = (ts: { x: number; y: number }[]): Box[] => ts.map((p) => ({ x: p.x, y: p.y, w: 1, h: 1 }));

export function snapShell(f: Facility): ShellSnap {
  const fl = f.floors[0];
  const n = fl.width * fl.height;
  const recs = new Map<string, string>();
  const boxes = new Map<string, Box[]>();
  for (const r of f.rooms) {
    recs.set(`r:${r.id}`, JSON.stringify(r));
    boxes.set(`r:${r.id}`, [r.bounds]);
  }
  for (const h of f.hallways) {
    recs.set(`h:${h.id}`, JSON.stringify(h));
    boxes.set(`h:${h.id}`, h.rects);
  }
  for (const d of f.doors) {
    recs.set(`d:${d.id}`, JSON.stringify(d));
    boxes.set(`d:${d.id}`, tilesBox(d.tiles));
  }
  for (const w of f.windows ?? []) {
    recs.set(`w:${w.id}`, JSON.stringify(w));
    boxes.set(`w:${w.id}`, tilesBox(w.tiles));
  }
  return {
    key: globalKey(f),
    w: fl.width,
    h: fl.height,
    tiles: fl.tiles.slice(),
    areas: fl.areas.slice(),
    finish: fl.finish ? fl.finish.slice() : new Array<string>(n).fill(''),
    walls: fl.walls ? fl.walls.slice() : new Array<string>(n).fill(''),
    recs,
    boxes,
  };
}

/**
 * The world-pixel rectangles to repaint going from `prev` to `next`, clipped to `cb`; null when
 * the whole picture must be painted (a different map, or so much changed that parts don't pay).
 */
export function shellDirty(prev: ShellSnap, next: ShellSnap, cb: Box): Box[] | null {
  if (prev.key !== next.key || prev.w !== next.w || prev.h !== next.h) return null;
  const W = next.w;
  const H = next.h;
  const tileBoxes: Box[] = [];
  const areas = new Set<string>();
  const touch = (arr: string[], x: number, y: number) => {
    // Also look through a shared wall at the room whose corner or front elevation changes.
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < W && yy < H) areas.add(arr[yy * W + xx]);
      }
  };
  for (let i = 0; i < W * H; i++) {
    if (prev.tiles[i] === next.tiles[i] && prev.areas[i] === next.areas[i] && (prev.finish[i] ?? '') === (next.finish[i] ?? '') && (prev.walls[i] ?? '') === (next.walls[i] ?? '')) continue;
    const x = i % W;
    const y = (i / W) | 0;
    tileBoxes.push({ x, y, w: 1, h: 1 });
    touch(prev.areas, x, y);
    touch(next.areas, x, y);
  }
  // Records that changed (moved, restyled, added, removed).
  const ids = new Set([...prev.recs.keys(), ...next.recs.keys()]);
  for (const k of ids) {
    if (prev.recs.get(k) === next.recs.get(k)) continue;
    for (const s of [prev, next]) {
      for (const b of s.boxes.get(k) ?? []) {
        tileBoxes.push(b);
        for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (x >= 0 && y >= 0 && x < W && y < H) touch(s.areas, x, y);
      }
      const rec = s.recs.get(k);
      if (!rec) continue;
      const id = k.slice(2);
      areas.add(id);
      if (k[0] === 'd') {
        const d = JSON.parse(rec) as { areaA?: string; areaB?: string };
        if (d.areaA) areas.add(d.areaA);
        if (d.areaB) areas.add(d.areaB);
      }
    }
  }
  areas.delete('');
  areas.delete(OPEN_GROUND);
  if (!tileBoxes.length && !areas.size) return [];
  // Whole boxes of the rooms and hallways touched (and where their tiles lie, old and new).
  for (const s of [prev, next])
    for (const id of areas) for (const p of ['r:', 'h:', 'd:']) for (const b of s.boxes.get(p + id) ?? []) tileBoxes.push(b);
  const span = new Map<string, Box>();
  for (const s of [prev, next])
    for (let i = 0; i < W * H; i++) {
      const a = s.areas[i];
      if (!areas.has(a)) continue;
      const x = i % W;
      const y = (i / W) | 0;
      const b = span.get(a);
      if (!b) span.set(a, { x, y, w: 1, h: 1 });
      else {
        const x1 = Math.max(b.x + b.w, x + 1);
        const y1 = Math.max(b.y + b.h, y + 1);
        b.x = Math.min(b.x, x);
        b.y = Math.min(b.y, y);
        b.w = x1 - b.x;
        b.h = y1 - b.y;
      }
    }
  tileBoxes.push(...span.values());
  // To pixels, with a margin: walls rise above their tile (up to two tiles), faces and lines reach
  // a little past it on the other sides.
  let rects: Box[] = tileBoxes.map((b) => {
    const x0 = Math.max(cb.x, (b.x - 2) * T);
    const y0 = Math.max(cb.y, (b.y - 3) * T);
    const x1 = Math.min(cb.x + cb.w, (b.x + b.w + 2) * T);
    const y1 = Math.min(cb.y + cb.h, (b.y + b.h + 2) * T);
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  });
  rects = rects.filter((r) => r.w > 0 && r.h > 0);
  // Join overlapping (or touching) rectangles until none overlap.
  for (let joined = true; joined; ) {
    joined = false;
    for (let i = 0; i < rects.length && !joined; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i];
        const b = rects[j];
        if (a.x > b.x + b.w || b.x > a.x + a.w || a.y > b.y + b.h || b.y > a.y + a.h) continue;
        const x0 = Math.min(a.x, b.x);
        const y0 = Math.min(a.y, b.y);
        rects[i] = { x: x0, y: y0, w: Math.max(a.x + a.w, b.x + b.w) - x0, h: Math.max(a.y + a.h, b.y + b.h) - y0 };
        rects.splice(j, 1);
        joined = true;
        break;
      }
  }
  const area = rects.reduce((s, r) => s + r.w * r.h, 0);
  if (area > cb.w * cb.h * 0.6) return null;
  return rects;
}
