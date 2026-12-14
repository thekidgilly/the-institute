/**
 * Layout assist: snapping, alignment guides and spacing while building, the way design canvases
 * help. Pure functions on tiles (no drawing), so they can be tested; MapEditor draws the results.
 *
 *  - Rooms (Room tool, wall outlines): a dragged edge within a tile of another room's wall snaps to
 *    it, so walls line up or are shared. The gaps to the nearest rooms are measured, and a gap
 *    within a tile of one already used between other rooms snaps to it (equal spacing).
 *  - Floors (Flooring): a rectangle's edges snap flush to the outside or inside of room walls,
 *    which is what a hallway around a room needs.
 *  - Furniture: a piece being moved or placed lines up with nearby pieces and with its room's walls
 *    and middle (edges and centres), pulled in when it is within a tile.
 */
import { isFlatObject, OPEN_GROUND, TILE, type Facility, type FacilityObject } from '@institute/shared';

/** Inclusive tile rectangle: x0..x1, y0..y1. */
export interface TileRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** A line to draw: along x = at (a vertical line) or y = at, from..to on the other axis (tiles, may be fractional). */
export interface Guide {
  axis: 'x' | 'y';
  at: number;
  from: number;
  to: number;
  kind: 'wall' | 'align' | 'center';
}

/** A measured gap between two things (in whole tiles), drawn as a dimension line with its number. */
export interface Gap {
  axis: 'x' | 'y';
  /** The gap runs from..to along the axis (tile boundaries), at this position on the other axis. */
  from: number;
  to: number;
  at: number;
  tiles: number;
  /** The same as a gap already between other rooms (equal spacing). */
  equal: boolean;
}

export interface Snapped {
  rect: TileRect;
  guides: Guide[];
  gaps: Gap[];
  /** Something pulled the rectangle into place (for a haptic tick). */
  snapped: boolean;
}

const norm = (r: TileRect): TileRect => ({ x0: Math.min(r.x0, r.x1), y0: Math.min(r.y0, r.y1), x1: Math.max(r.x0, r.x1), y1: Math.max(r.y0, r.y1) });

/** The rooms' outer rectangles (walls included). */
export function roomRects(f: Facility, skip?: string): (TileRect & { id: string; name: string })[] {
  return f.rooms
    .filter((r) => r.id !== OPEN_GROUND && r.id !== skip && !r.outdoor)
    .map((r) => ({ id: r.id, name: r.name, x0: r.bounds.x - 1, y0: r.bounds.y - 1, x1: r.bounds.x + r.bounds.w, y1: r.bounds.y + r.bounds.h }));
}

/**
 * How close (in tiles) the finger must be to a line for it to pull. The finger's position is
 * fractional (a tile's middle is a whole number), so on a tile grid the tile next to a line is
 * 1 away and is never pulled onto it: every tile can be landed on, and the snap only settles a
 * finger that is already on the border between two tiles.
 */
export const MAGNET = 0.6;

/** A finger position in tiles, a tile's middle being a whole number (world pixels / tile size - 0.5). */
export interface Finger {
  x: number;
  y: number;
}

/** The nearest candidate within reach, the exact one first; ties go to `prefer` when given. */
function nearest(v: number, candidates: number[], reach = 1, prefer?: (c: number) => boolean): number | null {
  let best: number | null = null;
  let bd = Infinity;
  for (const c of candidates) {
    const d = Math.abs(c - v);
    if (d > reach) continue;
    if (d < bd || (d === bd && prefer?.(c) && !(best !== null && prefer(best)))) {
      best = c;
      bd = d;
    }
  }
  return best;
}

const overlaps = (a0: number, a1: number, b0: number, b1: number) => a0 <= b1 && b0 <= a1;

/** Gaps already used between rooms (tiles of space between their walls), for equal spacing. */
function existingGaps(rooms: TileRect[]): Set<number> {
  const out = new Set<number>();
  for (const a of rooms)
    for (const b of rooms) {
      if (a === b) continue;
      if (overlaps(a.y0, a.y1, b.y0, b.y1) && b.x0 > a.x1) out.add(b.x0 - a.x1 - 1);
      if (overlaps(a.x0, a.x1, b.x0, b.x1) && b.y0 > a.y1) out.add(b.y0 - a.y1 - 1);
    }
  out.delete(0);
  return out;
}

/**
 * A room being drawn from an anchor corner to the finger. The moving edges snap to other rooms'
 * walls (aligned or shared), or to an equal gap; the anchor snaps when it is pressed (`anchor`).
 */
export function snapRoom(f: Facility, drag: TileRect, opts: { anchorOnly?: boolean; at?: Finger } = {}): Snapped {
  const rooms = roomRects(f);
  const xs = rooms.flatMap((r) => [r.x0, r.x1]);
  const ys = rooms.flatMap((r) => [r.y0, r.y1]);
  const guides: Guide[] = [];
  let snapped = false;
  const r = { ...drag };
  // The finger's corner (x1, y1) moves; the anchor (x0, y0) snaps once, when pressed.
  const keys: ['x0' | 'x1', 'y0' | 'y1'][] = opts.anchorOnly ? [['x0', 'y0']] : [['x1', 'y1']];
  const free = { x: true, y: true };
  // Where the finger is between tiles (the moving corner, or the anchor when it is pressed).
  const [kx0, ky0] = keys[0];
  const at = opts.at ?? { x: drag[kx0], y: drag[ky0] };
  for (const [kx, ky] of keys) {
    const sx = nearest(at.x, xs, MAGNET);
    if (sx !== null) {
      snapped ||= sx !== drag[kx] || xs.includes(drag[kx]);
      r[kx] = sx;
      free.x = false;
    }
    const sy = nearest(at.y, ys, MAGNET);
    if (sy !== null) {
      snapped ||= sy !== drag[ky] || ys.includes(drag[ky]);
      r[ky] = sy;
      free.y = false;
    }
  }
  let n = norm(r);
  // Equal spacing: a moving edge near a gap already used between rooms takes that gap.
  const gapsUsed = existingGaps(rooms);
  if (!opts.anchorOnly && gapsUsed.size) {
    const towardRight = r.x1 >= r.x0;
    const towardDown = r.y1 >= r.y0;
    // The gap as the finger has it (between tiles), so only a finger near an equal gap is pulled.
    const pull = (g: number, exact: number) => {
      const want = nearest(g, [...gapsUsed], MAGNET);
      return want !== null && want !== exact && exact > 0 ? want : null;
    };
    if (free.x) {
      for (const o of rooms) {
        if (!overlaps(n.y0, n.y1, o.y0, o.y1)) continue;
        if (towardRight && o.x0 > n.x1) {
          const want = pull(o.x0 - at.x - 1, o.x0 - n.x1 - 1);
          if (want !== null) {
            r.x1 = o.x0 - want - 1;
            snapped = true;
          }
        } else if (!towardRight && o.x1 < n.x0) {
          const want = pull(at.x - o.x1 - 1, n.x0 - o.x1 - 1);
          if (want !== null) {
            r.x1 = o.x1 + want + 1;
            snapped = true;
          }
        }
      }
    }
    if (free.y) {
      for (const o of rooms) {
        if (!overlaps(n.x0, n.x1, o.x0, o.x1)) continue;
        if (towardDown && o.y0 > n.y1) {
          const want = pull(o.y0 - at.y - 1, o.y0 - n.y1 - 1);
          if (want !== null) {
            r.y1 = o.y0 - want - 1;
            snapped = true;
          }
        } else if (!towardDown && o.y1 < n.y0) {
          const want = pull(at.y - o.y1 - 1, n.y0 - o.y1 - 1);
          if (want !== null) {
            r.y1 = o.y1 + want + 1;
            snapped = true;
          }
        }
      }
    }
    n = norm(r);
  }
  // Guides: every wall line the new room shares or lines up with.
  for (const o of rooms) {
    for (const c of [n.x0, n.x1])
      if (c === o.x0 || c === o.x1) guides.push({ axis: 'x', at: c + 0.5, from: Math.min(n.y0, o.y0), to: Math.max(n.y1, o.y1) + 1, kind: 'wall' });
    for (const c of [n.y0, n.y1])
      if (c === o.y0 || c === o.y1) guides.push({ axis: 'y', at: c + 0.5, from: Math.min(n.x0, o.x0), to: Math.max(n.x1, o.x1) + 1, kind: 'wall' });
  }
  return { rect: r, guides: dedupe(guides), gaps: roomGaps(n, rooms, gapsUsed), snapped };
}

/** The gaps from a rectangle to the nearest room on each side (up to 24 tiles away). */
export function roomGaps(n: TileRect, rooms: TileRect[], used = existingGaps(rooms)): Gap[] {
  const gaps: Gap[] = [];
  const best: Record<'l' | 'r' | 'u' | 'd', Gap | null> = { l: null, r: null, u: null, d: null };
  for (const o of rooms) {
    if (overlaps(n.y0, n.y1, o.y0, o.y1)) {
      const mid = (Math.max(n.y0, o.y0) + Math.min(n.y1, o.y1) + 1) / 2;
      if (o.x0 > n.x1) {
        const t = o.x0 - n.x1 - 1;
        if (t > 0 && t <= 24 && (!best.r || t < best.r.tiles)) best.r = { axis: 'x', from: n.x1 + 1, to: o.x0, at: mid, tiles: t, equal: used.has(t) };
      } else if (o.x1 < n.x0) {
        const t = n.x0 - o.x1 - 1;
        if (t > 0 && t <= 24 && (!best.l || t < best.l.tiles)) best.l = { axis: 'x', from: o.x1 + 1, to: n.x0, at: mid, tiles: t, equal: used.has(t) };
      }
    }
    if (overlaps(n.x0, n.x1, o.x0, o.x1)) {
      const mid = (Math.max(n.x0, o.x0) + Math.min(n.x1, o.x1) + 1) / 2;
      if (o.y0 > n.y1) {
        const t = o.y0 - n.y1 - 1;
        if (t > 0 && t <= 24 && (!best.d || t < best.d.tiles)) best.d = { axis: 'y', from: n.y1 + 1, to: o.y0, at: mid, tiles: t, equal: used.has(t) };
      } else if (o.y1 < n.y0) {
        const t = n.y0 - o.y1 - 1;
        if (t > 0 && t <= 24 && (!best.u || t < best.u.tiles)) best.u = { axis: 'y', from: o.y1 + 1, to: n.y0, at: mid, tiles: t, equal: used.has(t) };
      }
    }
  }
  for (const g of Object.values(best)) if (g) gaps.push(g);
  return gaps;
}

/**
 * A floor rectangle: its edges snap flush to the outside of room walls (a hallway along a room),
 * or to the inside (a room's whole floor). The finger's corner moves. The pressed tile is where the
 * floor starts (it is never moved: the tile shown under the finger is the tile laid).
 */
export function snapFloor(f: Facility, drag: TileRect, opts: { anchorOnly?: boolean; at?: Finger } = {}): Snapped {
  const rooms = roomRects(f);
  const guides: Guide[] = [];
  let snapped = false;
  const r = { ...drag };
  const keys: ['x0' | 'x1', 'y0' | 'y1'][] = opts.anchorOnly ? [['x0', 'y0']] : [['x1', 'y1']];
  // Flush against a wall: one tile outside or inside it. Outside wins a tie (hallways).
  const xs: number[] = [];
  const ys: number[] = [];
  const outside = new Set<number>();
  const outsideY = new Set<number>();
  for (const o of rooms) {
    xs.push(o.x0 - 1, o.x0 + 1, o.x1 - 1, o.x1 + 1);
    ys.push(o.y0 - 1, o.y0 + 1, o.y1 - 1, o.y1 + 1);
    outside.add(o.x0 - 1).add(o.x1 + 1);
    outsideY.add(o.y0 - 1).add(o.y1 + 1);
  }
  const [kx0, ky0] = keys[0];
  const at = opts.at ?? { x: drag[kx0], y: drag[ky0] };
  for (const [kx, ky] of opts.anchorOnly ? [] : keys) {
    const sx = nearest(at.x, xs, MAGNET, (c) => outside.has(c));
    if (sx !== null) {
      snapped ||= sx !== drag[kx] || xs.includes(drag[kx]);
      r[kx] = sx;
    }
    const sy = nearest(at.y, ys, MAGNET, (c) => outsideY.has(c));
    if (sy !== null) {
      snapped ||= sy !== drag[ky] || ys.includes(drag[ky]);
      r[ky] = sy;
    }
  }
  const n = norm(r);
  // A floor edge flush with a wall (just outside or just inside it): a guide along that wall's face.
  const face = (e: number, w0: number, w1: number): number | null =>
    e === w0 - 1 ? w0 : e === w0 + 1 ? w0 + 1 : e === w1 - 1 ? w1 : e === w1 + 1 ? w1 + 1 : null;
  for (const o of rooms) {
    for (const e of [n.x0, n.x1]) {
      const at = face(e, o.x0, o.x1);
      if (at !== null) guides.push({ axis: 'x', at, from: Math.min(n.y0, o.y0), to: Math.max(n.y1, o.y1) + 1, kind: 'wall' });
    }
    for (const e of [n.y0, n.y1]) {
      const at = face(e, o.y0, o.y1);
      if (at !== null) guides.push({ axis: 'y', at, from: Math.min(n.x0, o.x0), to: Math.max(n.x1, o.x1) + 1, kind: 'wall' });
    }
  }
  return { rect: r, guides: dedupe(guides), gaps: [], snapped };
}

/**
 * A piece of furniture being moved or placed at (x, y): pulled within a tile into line with nearby
 * pieces (left, right or centre), against its room's walls, or onto the room's middle.
 */
export function snapPiece(f: Facility, piece: { x: number; y: number; w: number; h: number }, ignore?: string): { x: number; y: number; guides: Guide[]; snapped: boolean } {
  const fl = f.floors[0];
  // The finger's position may be between tiles (a drag): the piece goes to the nearest tile, and is
  // pulled onto a line only when the finger is close to it (MAGNET tiles), so every tile, including
  // the one right next to a piece or a wall, can still be reached.
  const rx = Math.round(piece.x);
  const ry = Math.round(piece.y);
  const solid = f.objects.filter((o) => o.id !== ignore && !isFlatObject(o));
  const hits = (x: number, y: number) => solid.some((o) => x < o.x + o.w && x + piece.w > o.x && y < o.y + o.h && y + piece.h > o.y);
  const rawHits = hits(rx, ry);
  const cx = Math.min(fl.width - 1, Math.max(0, Math.floor(piece.x + piece.w / 2)));
  const cy = Math.min(fl.height - 1, Math.max(0, Math.floor(piece.y + piece.h / 2)));
  const roomId = fl.areas[cy * fl.width + cx];
  const room = f.rooms.find((r) => r.id === roomId && r.id !== OPEN_GROUND);
  const near = f.objects.filter((o) => o.id !== ignore && Math.abs(o.x - piece.x) < 14 && Math.abs(o.y - piece.y) < 10);
  // Candidate x positions for the piece's left edge, and why.
  const xs: { x: number; line: number; kind: Guide['kind']; span: [number, number] }[] = [];
  const ys: { y: number; line: number; kind: Guide['kind']; span: [number, number] }[] = [];
  const addPiece = (o: Pick<FacilityObject, 'x' | 'y' | 'w' | 'h'>) => {
    const span: [number, number] = [o.y, o.y + o.h];
    xs.push({ x: o.x, line: o.x, kind: 'align', span }, { x: o.x + o.w - piece.w, line: o.x + o.w, kind: 'align', span });
    // Flush beside it, left and right (and above and below, further down).
    xs.push({ x: o.x - piece.w, line: o.x, kind: 'align', span }, { x: o.x + o.w, line: o.x + o.w, kind: 'align', span });
    if ((o.w - piece.w) % 2 === 0) xs.push({ x: o.x + (o.w - piece.w) / 2, line: o.x + o.w / 2, kind: 'center', span });
    const spanX: [number, number] = [o.x, o.x + o.w];
    ys.push({ y: o.y, line: o.y, kind: 'align', span: spanX }, { y: o.y + o.h - piece.h, line: o.y + o.h, kind: 'align', span: spanX });
    ys.push({ y: o.y - piece.h, line: o.y, kind: 'align', span: spanX }, { y: o.y + o.h, line: o.y + o.h, kind: 'align', span: spanX });
    if ((o.h - piece.h) % 2 === 0) ys.push({ y: o.y + (o.h - piece.h) / 2, line: o.y + o.h / 2, kind: 'center', span: spanX });
  };
  near.forEach(addPiece);
  if (room) {
    const b = room.bounds;
    const spanY: [number, number] = [b.y, b.y + b.h];
    const spanX: [number, number] = [b.x, b.x + b.w];
    // Against a wall, and on the room's middle line.
    xs.push({ x: b.x, line: b.x, kind: 'wall', span: spanY }, { x: b.x + b.w - piece.w, line: b.x + b.w, kind: 'wall', span: spanY });
    if ((b.w - piece.w) % 2 === 0) xs.push({ x: b.x + (b.w - piece.w) / 2, line: b.x + b.w / 2, kind: 'center', span: spanY });
    ys.push({ y: b.y, line: b.y, kind: 'wall', span: spanX }, { y: b.y + b.h - piece.h, line: b.y + b.h, kind: 'wall', span: spanX });
    if ((b.h - piece.h) % 2 === 0) ys.push({ y: b.y + (b.h - piece.h) / 2, line: b.y + b.h / 2, kind: 'center', span: spanX });
  }
  const pick = <T extends { kind: Guide['kind'] }>(list: T[], v: (c: T) => number, at: number, fits: (c: T) => boolean): T | null => {
    let best: T | null = null;
    for (const c of list) {
      const d = Math.abs(v(c) - at);
      if (d >= MAGNET) continue;
      // Never pull a piece onto another one (unless it is already over one).
      if (!rawHits && !fits(c)) continue;
      const bd = best ? Math.abs(v(best) - at) : Infinity;
      // Closer wins; at the same distance a wall beats a centre beats another piece.
      const rank = (k: Guide['kind']) => (k === 'wall' ? 0 : k === 'center' ? 1 : 2);
      if (d < bd || (d === bd && best && rank(c.kind) < rank(best.kind))) best = c;
    }
    return best;
  };
  const sx = pick(xs, (c) => c.x, piece.x, (c) => !hits(c.x, ry));
  const sy = pick(ys, (c) => c.y, piece.y, (c) => !hits(rx, c.y));
  let x = sx ? sx.x : rx;
  let y = sy ? sy.y : ry;
  if (!rawHits && hits(x, y)) {
    // Both pulls together would land on a piece: keep the one that does not.
    if (!hits(x, ry)) y = ry;
    else if (!hits(rx, y)) x = rx;
    else {
      x = rx;
      y = ry;
    }
  }
  const guides: Guide[] = [];
  // Draw every line the piece now sits on (not only the one that pulled it).
  for (const c of xs) if (c.x === x) guides.push({ axis: 'x', at: c.line, from: Math.min(c.span[0], y), to: Math.max(c.span[1], y + piece.h), kind: c.kind });
  for (const c of ys) if (c.y === y) guides.push({ axis: 'y', at: c.line, from: Math.min(c.span[0], x), to: Math.max(c.span[1], x + piece.w), kind: c.kind });
  return { x, y, guides: dedupe(guides), snapped: x !== rx || y !== ry };
}

/** Tiles of open ground in a ring `width` tiles wide round a room's outer walls (a hallway). */
export function ringAround(f: Facility, roomId: string, width: number): { x: number; y: number }[] {
  const r = roomRects(f).find((o) => o.id === roomId);
  if (!r) return [];
  const fl = f.floors[0];
  const out: { x: number; y: number }[] = [];
  for (let y = r.y0 - width; y <= r.y1 + width; y++)
    for (let x = r.x0 - width; x <= r.x1 + width; x++) {
      if (x < 0 || y < 0 || x >= fl.width || y >= fl.height) continue;
      if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) continue;
      const i = y * fl.width + x;
      if (fl.tiles[i] !== TILE.FLOOR || fl.areas[i] !== OPEN_GROUND) continue;
      out.push({ x, y });
    }
  return out;
}

/** The room a tile belongs to: its floor, or one of its walls or doors (the room inside them). */
export function roomAtTile(f: Facility, tx: number, ty: number): string | null {
  const fl = f.floors[0];
  if (tx < 0 || ty < 0 || tx >= fl.width || ty >= fl.height) return null;
  const a = fl.areas[ty * fl.width + tx];
  if (a && a !== OPEN_GROUND && f.rooms.some((r) => r.id === a)) return a;
  const hit = roomRects(f).filter((r) => tx >= r.x0 && tx <= r.x1 && ty >= r.y0 && ty <= r.y1);
  return hit.length ? hit.sort((p, q) => (p.x1 - p.x0) * (p.y1 - p.y0) - (q.x1 - q.x0) * (q.y1 - q.y0))[0].id : null;
}

function dedupe(gs: Guide[]): Guide[] {
  const seen = new Map<string, Guide>();
  for (const g of gs) {
    const k = `${g.axis}:${g.at}:${g.kind}`;
    const o = seen.get(k);
    if (o) seen.set(k, { ...o, from: Math.min(o.from, g.from), to: Math.max(o.to, g.to) });
    else seen.set(k, g);
  }
  return [...seen.values()];
}
