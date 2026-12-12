/**
 * Set dressing: shelves, cabinets, plants, boxes, lab benches and workstations placed along the
 * walls of every indoor room (and a few clusters in the larger rooms), so the rooms read as lived-in
 * places rather than empty floors.
 *
 * Dressing is real furniture to the simulation (it blocks movement) but has no interaction spots, so
 * nobody uses it. Placement is deterministic and never cuts the floor apart: a piece is only kept if
 * every walkable tile can still reach every other one, and doorways, interaction spots and the tiles
 * in front of them stay clear.
 */
import type { Facility, FacilityObject, FacilityObjectType, RoomTheme } from '../types/facility';
import { TILE } from '../types/facility';
import { YARD_COURT } from './layout';

interface Piece {
  type: FacilityObjectType;
  w: number;
  h: number;
  variant?: number;
}

const p = (type: FacilityObjectType, w = 1, h = 1, variant?: number): Piece => ({ type, w, h, variant });

/** What stands against the back wall, along the side walls and along the front wall of each kind of room. */
interface Catalog {
  back: Piece[];
  side: Piece[];
  front: Piece[];
  /** Free-standing groups in big open floors. */
  cluster?: Piece[][];
  density?: number;
}

const LAB_BACK = [p('equipment-rack'), p('specimen-tank'), p('shelf', 1, 1, 2), p('cabinet', 1, 1, 2), p('printer'), p('shelf', 2, 1, 2), p('equipment-rack')];
const LAB_SIDE = [p('cabinet', 1, 1, 2), p('specimen-tank'), p('plant'), p('equipment-rack'), p('bin'), p('cabinet', 1, 1, 2)];
const LAB_FRONT = [p('cabinet', 1, 1, 2), p('plant'), p('bin'), p('boxes', 1, 1, 1)];

const CATALOG: Partial<Record<RoomTheme, Catalog>> = {
  security: {
    back: [p('shelf', 2, 1, 0), p('equipment-rack'), p('cabinet', 1, 1, 0), p('printer'), p('shelf', 1, 1, 3), p('boxes'), p('plant')],
    side: [p('cabinet', 1, 1, 0), p('boxes'), p('plant'), p('bin'), p('shelf', 1, 1, 0), p('printer')],
    front: [p('plant'), p('bin'), p('boxes'), p('cabinet', 1, 1, 0)],
    cluster: [[p('workstation', 2, 1, 0)], [p('workstation', 2, 1, 0)], [p('shelf', 2, 1, 0)], [p('cabinet', 1, 1, 0)], [p('plant')]],
  },
  command: {
    back: [p('shelf', 1, 1, 1), p('cabinet', 1, 1, 1), p('plant'), p('side-table')],
    side: [p('plant'), p('side-table'), p('cabinet', 1, 1, 1)],
    front: [p('plant'), p('bin')],
    density: 0.5,
  },
  observation: {
    back: [p('equipment-rack'), p('cabinet', 1, 1, 0), p('printer')],
    side: [p('cabinet', 1, 1, 0), p('bin'), p('equipment-rack')],
    front: [p('bin'), p('boxes')],
  },
  interview: {
    back: [p('cabinet', 1, 1, 0), p('plant'), p('shelf', 1, 1, 3), p('printer')],
    side: [p('plant'), p('bin'), p('cabinet', 1, 1, 0)],
    front: [p('plant'), p('bin')],
    cluster: [[p('plant')], [p('cabinet', 1, 1, 0)]],
  },
  'memory-lab': { back: LAB_BACK, side: LAB_SIDE, front: LAB_FRONT, cluster: [[p('lab-bench', 3, 1, 0)], [p('workstation', 2, 1, 1)], [p('specimen-tank')], [p('lab-bench', 3, 1, 1)]] },
  'simulation-lab': { back: LAB_BACK, side: LAB_SIDE, front: LAB_FRONT, cluster: [[p('workstation', 2, 1, 1)], [p('equipment-rack')], [p('workstation', 2, 1, 1)]] },
  experiment: { back: LAB_BACK, side: LAB_SIDE, front: LAB_FRONT, cluster: [[p('lab-bench', 3, 1, 1)], [p('specimen-tank')]] },
  medical: {
    back: [p('cabinet', 1, 1, 2), p('shelf', 1, 1, 2), p('medical-cart'), p('specimen-tank'), p('plant'), p('shelf', 2, 1, 2)],
    side: [p('cabinet', 1, 1, 2), p('plant'), p('bin'), p('medical-cart')],
    front: [p('plant'), p('bin'), p('cabinet', 1, 1, 2)],
    cluster: [[p('medical-cart')], [p('workstation', 2, 1, 1)]],
  },
  residential: {
    back: [p('wardrobe', 2, 1), p('side-table'), p('plant'), p('shelf', 1, 1, 1), p('side-table')],
    side: [p('side-table'), p('plant'), p('boxes', 1, 1, 1), p('bin'), p('cabinet', 1, 1, 1)],
    front: [p('plant'), p('boxes', 1, 1, 1), p('bin')],
    cluster: [[p('side-table')], [p('plant')]],
  },
  quarters: {
    back: [p('shelf', 1, 1, 1), p('plant'), p('wardrobe', 2, 1), p('side-table')],
    side: [p('plant'), p('side-table'), p('cabinet', 1, 1, 1)],
    front: [p('plant')],
    density: 0.55,
  },
  cafeteria: {
    back: [p('plant'), p('cabinet', 1, 1, 1), p('bin'), p('shelf', 1, 1, 4), p('water-cooler')],
    side: [p('plant'), p('bin'), p('vending', 2, 1)],
    front: [p('plant'), p('bin')],
    cluster: [[p('plant')]],
  },
  archive: {
    back: [p('shelf', 1, 1, 3), p('shelf', 2, 1, 3), p('boxes'), p('cabinet', 1, 1, 0)],
    side: [p('shelf', 1, 1, 3), p('boxes'), p('cabinet', 1, 1, 0)],
    front: [p('boxes')],
    cluster: [[p('shelf', 2, 1, 3)]],
    density: 0.9,
  },
  library: {
    back: [p('shelf', 2, 1, 1), p('shelf', 1, 1, 1), p('plant'), p('side-table')],
    side: [p('shelf', 1, 1, 1), p('plant'), p('side-table'), p('shelf', 1, 1, 1)],
    front: [p('plant'), p('side-table')],
    cluster: [[p('shelf', 3, 1, 1)], [p('shelf', 3, 1, 1)], [p('plant')]],
  },
  lecture: {
    back: [p('plant'), p('cabinet', 1, 1, 1)],
    side: [p('plant'), p('bin'), p('shelf', 1, 1, 1)],
    front: [p('plant'), p('bin')],
    density: 0.45,
  },
  training: {
    back: [p('equipment-rack'), p('boxes'), p('cabinet', 1, 1, 0), p('shelf', 1, 1, 0)],
    side: [p('boxes'), p('cabinet', 1, 1, 0), p('bin'), p('equipment-rack')],
    front: [p('boxes'), p('bin')],
    cluster: [[p('training-rig', 1, 1, 1)], [p('boxes')], [p('training-rig', 1, 1, 1)]],
    density: 0.45,
  },
  isolation: { back: [p('cabinet', 1, 1, 2)], side: [p('bin')], front: [], density: 0.2 },
  // Open-air areas: planters and shade trees along the edges, a few in the open.
  courtyard: { back: [p('planter', 1, 1), p('planter', 1, 1)], side: [p('planter', 1, 1)], front: [p('planter', 1, 1)], density: 0.35 },
  yard: { back: [p('tree', 2, 2, 1), p('planter', 1, 1), p('tree', 2, 2, 0)], side: [p('planter', 1, 1), p('tree', 2, 2, 1)], front: [p('planter', 1, 1), p('bench', 2, 1)], cluster: [[p('tree', 2, 2, 0)], [p('planter', 3, 1, 1)]], density: 0.35 },
  garden: { back: [p('planter', 3, 1, 1), p('tree', 2, 2, 2)], side: [p('planter', 1, 1)], front: [p('planter', 1, 1)], density: 0.4 },
};

function hash(a: number, b: number, s = 0): number {
  let h = (a * 374761393 + b * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Set-dressing objects for a facility. Deterministic: the same building always gets the same pieces. */
export function decorate(facility: Facility): FacilityObject[] {
  const floor = facility.floors[0];
  if (!floor) return [];
  const W = floor.width;
  const H = floor.height;
  const idx = (x: number, y: number) => y * W + x;
  const walk = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return false;
    const t = floor.tiles[idx(x, y)];
    return t === TILE.FLOOR || t === TILE.HALL || t === TILE.DOOR;
  };
  // Tiles taken (furniture, rugs, stages) and tiles to keep clear (spots, doorways and their approach).
  const taken = new Uint8Array(W * H);
  const keep = new Uint8Array(W * H);
  const blocked = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) if (!walk(i % W, Math.floor(i / W))) blocked[i] = 1;
  for (const o of facility.objects) {
    for (let y = o.y; y < o.y + o.h; y++)
      for (let x = o.x; x < o.x + o.w; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        taken[idx(x, y)] = 1;
        if (o.blocking) blocked[idx(x, y)] = 1;
      }
    for (const s of o.spots) {
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const x = s.tile.x + dx;
          const y = s.tile.y + dy;
          if (x >= 0 && y >= 0 && x < W && y < H && (Math.abs(dx) + Math.abs(dy) <= 1)) keep[idx(x, y)] = 1;
        }
    }
  }
  for (const d of facility.doors)
    for (const t of d.tiles)
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const x = t.x + dx;
          const y = t.y + dy;
          if (x >= 0 && y >= 0 && x < W && y < H) keep[idx(x, y)] = 1;
        }

  // The games court stays clear.
  for (let y = YARD_COURT.y - 1; y < YARD_COURT.y + YARD_COURT.h + 1; y++) for (let x = YARD_COURT.x - 1; x < YARD_COURT.x + YARD_COURT.w + 1; x++) if (x >= 0 && y >= 0 && x < W && y < H) keep[idx(x, y)] = 1;

  // Every open tile must stay reachable: count what a flood fill reaches before and after.
  const open = () => {
    let n = 0;
    for (let i = 0; i < W * H; i++) if (!blocked[i]) n++;
    return n;
  };
  let seed = -1;
  for (let i = 0; i < W * H && seed < 0; i++) if (!blocked[i] && floor.tiles[i] === TILE.HALL) seed = i;
  const queue = new Int32Array(W * H);
  const seen = new Uint8Array(W * H);
  const reach = (from: number) => {
    seen.fill(0);
    let head = 0;
    let tail = 0;
    queue[tail++] = from;
    seen[from] = 1;
    while (head < tail) {
      const i = queue[head++];
      const x = i % W;
      const y = (i - x) / W;
      if (x > 0 && !blocked[i - 1] && !seen[i - 1]) (seen[i - 1] = 1), (queue[tail++] = i - 1);
      if (x < W - 1 && !blocked[i + 1] && !seen[i + 1]) (seen[i + 1] = 1), (queue[tail++] = i + 1);
      if (y > 0 && !blocked[i - W] && !seen[i - W]) (seen[i - W] = 1), (queue[tail++] = i - W);
      if (y < H - 1 && !blocked[i + W] && !seen[i + W]) (seen[i + W] = 1), (queue[tail++] = i + W);
    }
    return tail;
  };
  if (seed < 0) return [];
  // Tiles cut off before we start (behind counters and the like) stay as they were.
  let expected = reach(seed);
  const baseOpen = open();
  const isolated = baseOpen - expected;

  const out: FacilityObject[] = [];
  const fits = (x: number, y: number, w: number, h: number, room: { x: number; y: number; w: number; h: number }, margin = 0) => {
    if (x < room.x || y < room.y || x + w > room.x + room.w || y + h > room.y + room.h) return false;
    for (let yy = y - margin; yy < y + h + margin; yy++)
      for (let xx = x - margin; xx < x + w + margin; xx++) {
        if (xx < 0 || yy < 0 || xx >= W || yy >= H) return false;
        const i = idx(xx, yy);
        const inside = xx >= x && xx < x + w && yy >= y && yy < y + h;
        if (inside && (taken[i] || keep[i] || blocked[i])) return false;
        if (!inside && (taken[i] || (blocked[i] && walk(xx, yy)))) return false;
      }
    return true;
  };
  const place = (roomId: string, piece: Piece, x: number, y: number): boolean => {
    const tiles: number[] = [];
    for (let yy = y; yy < y + piece.h; yy++) for (let xx = x; xx < x + piece.w; xx++) tiles.push(idx(xx, yy));
    for (const i of tiles) blocked[i] = 1;
    const ok = reach(seed) === expected - tiles.length;
    if (!ok) {
      for (const i of tiles) blocked[i] = 0;
      return false;
    }
    expected -= tiles.length;
    for (const i of tiles) taken[i] = 1;
    out.push({
      id: `decor-${roomId}-${out.length}`,
      floorId: floor.id,
      roomId,
      type: piece.type,
      x,
      y,
      w: piece.w,
      h: piece.h,
      blocking: true,
      variant: piece.variant,
      spots: [],
    });
    return true;
  };

  for (const room of facility.rooms) {
    const cat = CATALOG[room.theme];
    if (!cat) continue;
    const b = room.bounds;
    const density = cat.density ?? 0.75;
    const salt = room.id.length * 31 + room.id.charCodeAt(0);
    // Back wall: left to right along the top row.
    let k = 0;
    for (let x = b.x; x < b.x + b.w; ) {
      const piece = cat.back[(k + salt) % cat.back.length];
      if (hash(x, b.y, salt) < density && fits(x, b.y, piece.w, piece.h, b) && place(room.id, piece, x, b.y)) {
        x += piece.w;
        k++;
      } else x++;
    }
    // Side walls: down the left and right columns.
    for (const x of [b.x, b.x + b.w - 1]) {
      let j = 0;
      for (let y = b.y + 1; y < b.y + b.h - 1; y++) {
        const piece = cat.side[(j + salt + x) % cat.side.length];
        if (piece.w > 1 && x !== b.x) continue;
        const px = x === b.x ? x : x - piece.w + 1;
        if (hash(x, y, salt + 7) < density * 0.62 && fits(px, y, piece.w, piece.h, b) && place(room.id, piece, px, y)) {
          j++;
          y++; // leave a gap
        }
      }
    }
    // Front wall: a few low pieces.
    if (cat.front.length && b.h > 4) {
      let j = 0;
      for (let x = b.x + 1; x < b.x + b.w - 1; x++) {
        const piece = cat.front[(j + salt) % cat.front.length];
        if (hash(x, b.y + b.h - 1, salt + 3) < density * 0.4 && fits(x, b.y + b.h - 1, piece.w, piece.h, b) && place(room.id, piece, x, b.y + b.h - 1)) {
          j++;
          x += 2;
        }
      }
    }
    // Free-standing groups in the open floor of bigger rooms.
    if (cat.cluster && b.w >= 8 && b.h >= 7) {
      let j = 0;
      for (let y = b.y + 2; y < b.y + b.h - 2; y += 3)
        for (let x = b.x + 2 + ((y - b.y) % 2) * 2; x < b.x + b.w - 3; x += 4) {
          const group = cat.cluster[(j + salt) % cat.cluster.length];
          const piece = group[0];
          if (hash(x, y, salt + 11) < 0.8 && fits(x, y, piece.w, piece.h, b, 1) && place(room.id, piece, x, y)) j++;
        }
    }
  }
  void isolated;
  return out;
}

/**
 * Worlds saved before set dressing existed get it added on load, around the people already in them.
 * Returns the facility unchanged if it already has dressing.
 */
export function withDecor<F extends Facility>(facility: F, occupied: { x: number; y: number }[] = []): F {
  if (facility.edited || facility.objects.some((o) => o.id.startsWith('decor-'))) return facility;
  const busy = new Set(occupied.map((t) => `${Math.floor(t.x)},${Math.floor(t.y)}`));
  const extra = decorate(facility).filter((o) => {
    for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) if (busy.has(`${x},${y}`)) return false;
    return true;
  });
  return { ...facility, objects: [...facility.objects, ...extra] };
}
