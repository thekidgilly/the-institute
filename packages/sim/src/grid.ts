/**
 * Navigation grid and A* pathfinding.
 * Walls, rock, glass and blocking furniture are impassable. Walkable furniture (beds, sofas)
 * costs more so paths avoid it. Doors are passable unless locked or above the walker's clearance.
 */
import { DECOR_TYPES, isVoidTile, TILE, type Door, type Facility, type FacilityFloor, type Vec2 } from '@institute/shared';

export interface PathOptions {
  leash?: Vec2;
  clearance: number;
  /** Extra tiles to treat as blocked (e.g. other characters) except the goal. */
  blocked?: Set<number>;
  /** Max nodes to expand before giving up. */
  maxExpand?: number;
}

/** Finishes of maps painted as one picture (the biodome, the computer lab). */
const PAINTED_FLOOR = /^(bd|ops)-floor-/;

export class NavGrid {
  readonly width: number;
  readonly height: number;
  /** 0 = impassable, otherwise movement cost. */
  readonly cost: Uint8Array;
  /** Tile index -> door index + 1 (0 = not a door). */
  readonly doorAt: Int16Array;
  readonly doors: Door[];

  constructor(
    readonly floor: FacilityFloor,
    facility: Facility,
  ) {
    this.width = floor.width;
    this.height = floor.height;
    this.cost = new Uint8Array(this.width * this.height);
    this.doorAt = new Int16Array(this.width * this.height);
    this.doors = facility.doors.filter((d) => d.floorId === floor.id);
    for (let i = 0; i < floor.tiles.length; i++) {
      const t = floor.tiles[i];
      this.cost[i] = (t === TILE.FLOOR || t === TILE.HALL || t === TILE.DOOR) && !isVoidTile(facility, floor, i) ? 1 : 0;
    }
    const covered = new Map<number, number>();
    for (const o of facility.objects) {
      if (o.floorId !== floor.id) continue;
      // (Effects are light and air, not furniture: they never stand in anyone's way.)
      if (DECOR_TYPES.includes(o.type) || o.type === 'fx' || (o.roomId === 'grounds' && !o.blocking)) continue;
      for (let y = o.y; y < o.y + o.h; y++)
        for (let x = o.x; x < o.x + o.w; x++) {
          const i = this.idx(x, y);
          // (A painted map's walls are rock under the painting: a wall piece drawn over them is no floor.)
          if (floor.tiles[i] === TILE.ROCK && PAINTED_FLOOR.test(floor.finish?.[i] ?? '')) continue;
          this.cost[i] = o.blocking ? 0 : Math.max(this.cost[i], 6);
        }
      // Floor the piece's art covers beyond its footprint (a wall or backdrop drawn as a piece).
      for (const [dx, dy, w, h] of o.blocks ?? [])
        for (let y = o.y + dy; y < o.y + dy + h; y++)
          for (let x = o.x + dx; x < o.x + dx + w; x++) {
            if (!this.inBounds(x, y)) continue;
            const i = this.idx(x, y);
            if (this.cost[i] > 0) covered.set(i, this.cost[i]);
            this.cost[i] = 0;
          }
    }
    // Spots on pieces stay reachable even where a neighbour's art reaches over them.
    if (covered.size)
      for (const o of facility.objects) {
        if (o.floorId !== floor.id) continue;
        for (const s of o.spots) {
          if (!this.inBounds(s.tile.x, s.tile.y)) continue;
          const i = this.idx(s.tile.x, s.tile.y);
          const was = covered.get(i);
          if (was) this.cost[i] = was;
        }
      }
    this.doors.forEach((d, di) => {
      for (const t of d.tiles) this.doorAt[this.idx(t.x, t.y)] = di + 1;
    });
  }

  idx(x: number, y: number): number {
    return y * this.width + x;
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  /** Static walkability (ignores doors' lock state and clearance). */
  isWalkable(x: number, y: number): boolean {
    return this.inBounds(x, y) && this.cost[this.idx(x, y)] > 0;
  }

  doorOf(x: number, y: number): Door | undefined {
    if (!this.inBounds(x, y)) return undefined;
    const d = this.doorAt[this.idx(x, y)];
    return d ? this.doors[d - 1] : undefined;
  }

  /** Can a walker with this clearance stand on / pass this tile right now? */
  passable(x: number, y: number, clearance: number): boolean {
    if (!this.isWalkable(x, y)) return false;
    const door = this.doorOf(x, y);
    if (door) {
      if (door.locked) return false;
      if (door.accessLevel > clearance) return false;
    }
    return true;
  }

  /** A* (4-directional). Returns the path excluding the start tile, or null when unreachable. */
  findPath(start: Vec2, goal: Vec2, opts: PathOptions): Vec2[] | null {
    const W = this.width;
    const sx = Math.round(start.x);
    const sy = Math.round(start.y);
    const gx = Math.round(goal.x);
    const gy = Math.round(goal.y);
    if (sx === gx && sy === gy) return [];
    if (!this.passable(gx, gy, opts.clearance)) return null;
    const startI = this.idx(sx, sy);
    const goalI = this.idx(gx, gy);
    const n = W * this.height;
    // Scratch kept between searches and marked per search, so a path across a small room on a
    // big map doesn't clear the whole map's worth of arrays first.
    const { g, came, seen, closed } = this.scratch(n);
    const gen = ++this.gen;
    const heap = new MinHeap();
    g[startI] = 0;
    came[startI] = -1;
    seen[startI] = gen;
    heap.push(startI, this.h(sx, sy, gx, gy));
    const maxExpand = opts.maxExpand ?? n;
    let expanded = 0;
    while (heap.size > 0) {
      const cur = heap.pop();
      if (cur === goalI) break;
      if (closed[cur] === gen) continue;
      closed[cur] = gen;
      if (++expanded > maxExpand) return null;
      const cx = cur % W;
      const cy = (cur - cx) / W;
      for (let k = 0; k < 4; k++) {
        const nx = cx + DX[k];
        const ny = cy + DY[k];
        if (!this.inBounds(nx, ny)) continue;
        if (opts.leash && Math.max(Math.abs(nx-opts.leash.x), Math.abs(ny-opts.leash.y)) > 2) continue;
        const ni = ny * W + nx;
        if (closed[ni] === gen) continue;
        if (!this.passable(nx, ny, opts.clearance)) continue;
        if (opts.blocked && ni !== goalI && opts.blocked.has(ni)) continue;
        const ng = g[cur] + this.cost[ni];
        if (seen[ni] !== gen || ng < g[ni]) {
          seen[ni] = gen;
          g[ni] = ng;
          came[ni] = cur;
          heap.push(ni, ng + this.h(nx, ny, gx, gy));
        }
      }
    }
    if (seen[goalI] !== gen) return null;
    const path: Vec2[] = [];
    let c = goalI;
    while (c !== startI && c !== -1) {
      path.push({ x: c % W, y: Math.floor(c / W) });
      c = came[c];
    }
    path.reverse();
    return path;
  }

  private gen = 0;
  private scratchBufs: { g: Float32Array; came: Int32Array; seen: Uint32Array; closed: Uint32Array } | null = null;
  private scratch(n: number) {
    if (!this.scratchBufs || this.scratchBufs.g.length !== n || this.gen > 0xfffffff0) {
      this.scratchBufs = { g: new Float32Array(n), came: new Int32Array(n), seen: new Uint32Array(n), closed: new Uint32Array(n) };
      this.gen = 0;
    }
    return this.scratchBufs;
  }

  /** Breadth-first set of tiles reachable from a start tile. */
  reachableFrom(start: Vec2, clearance: number): Set<number> {
    const seen = new Set<number>();
    const q: number[] = [this.idx(start.x, start.y)];
    seen.add(q[0]);
    // (A read position, not shift(): shifting a long queue copies it every time.)
    for (let head = 0; head < q.length; head++) {
      const cur = q[head];
      const cx = cur % this.width;
      const cy = (cur - cx) / this.width;
      for (let k = 0; k < 4; k++) {
        const nx = cx + DX[k];
        const ny = cy + DY[k];
        if (!this.passable(nx, ny, clearance)) continue;
        const ni = this.idx(nx, ny);
        if (seen.has(ni)) continue;
        seen.add(ni);
        q.push(ni);
      }
    }
    return seen;
  }

  private h(x: number, y: number, gx: number, gy: number): number {
    return Math.abs(x - gx) + Math.abs(y - gy);
  }
}

const DX = [1, -1, 0, 0];
const DY = [0, 0, 1, -1];

class MinHeap {
  private items: number[] = [];
  private prio: number[] = [];
  get size(): number {
    return this.items.length;
  }
  push(item: number, p: number): void {
    const a = this.items;
    const pr = this.prio;
    a.push(item);
    pr.push(p);
    let i = a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (pr[parent] <= pr[i]) break;
      [a[parent], a[i]] = [a[i], a[parent]];
      [pr[parent], pr[i]] = [pr[i], pr[parent]];
      i = parent;
    }
  }
  pop(): number {
    const a = this.items;
    const pr = this.prio;
    const top = a[0];
    const lastI = a.pop()!;
    const lastP = pr.pop()!;
    if (a.length > 0) {
      a[0] = lastI;
      pr[0] = lastP;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && pr[l] < pr[m]) m = l;
        if (r < a.length && pr[r] < pr[m]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        [pr[m], pr[i]] = [pr[i], pr[m]];
        i = m;
      }
    }
    return top;
  }
}
