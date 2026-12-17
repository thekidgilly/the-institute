import { addMapReviser, adoptLayout, OPEN_GROUND, paintedBounds, TILE, type Facility } from '@institute/shared';

/**
 * v1.0.94 stood the computer lab (Digital Operations Hall) inside a ring of the game's obsidian
 * walls, like the speech hall's frame. Mike wants the lab's own walls straight against the black, so
 * labs opened or saved with that ring get it taken off again: back to the bare (black) open ground
 * it was built on. Only the whole ring as it was laid is taken off, never walls built since. And the
 * foot of the entrance steps, sealed with rock in the pack, is opened, so a hallway laid outside
 * leads in.
 */
export function reviseOperations(f: Facility): Facility {
  if (!f.rooms.some((r) => r.id === 'ops-hall')) return f;
  let g = unframe(f);
  // No name plate on it (Mike, 16 Dec).
  if (g.rooms.some((r) => r.id.endsWith('ops-hall') || r.id.endsWith('ops-entry') ? !!r.sign : false))
    g = { ...g, rooms: g.rooms.map((r) => ((r.id.endsWith('ops-hall') || r.id.endsWith('ops-entry')) && r.sign ? (({ sign: _s, ...rest }) => rest)(r) : r)) };
  // Opened as its own map before layouts could be placed: movable as one block all the same.
  return adoptLayout(g, 'Digital Operations Hall', paintedBounds(g, 'ops-floor-', ['ops-hall', 'ops-entry']));
}

function unframe(f: Facility): Facility {
  const floor = f.floors[0];
  const fin = floor.finish;
  if (!fin) return f;
  const W = floor.width;
  // The painting: the tiles showing it.
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < fin.length; i++) {
    if (!fin[i]?.startsWith('ops-floor-')) continue;
    const x = i % W, y = Math.floor(i / W);
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  if (!isFinite(x0) || x0 < 1 || y0 < 1 || x1 >= W - 1 || y1 >= floor.height - 1) return f;
  // The ring left its opening where the entrance steps come out.
  const open = new Set<number>();
  for (let y = y1 - 3; y <= y1; y++)
    for (let x = x0; x <= x1; x++) if (floor.tiles[y * W + x] === TILE.FLOOR && floor.areas[y * W + x]) open.add(x);
  const ring: number[] = [];
  for (let x = x0 - 1; x <= x1 + 1; x++) {
    ring.push((y0 - 1) * W + x);
    if (!open.has(x)) ring.push((y1 + 1) * W + x);
  }
  for (let y = y0; y <= y1; y++) ring.push(y * W + x0 - 1, y * W + x1 + 1);
  const framed = !!floor.walls && ring.every((i) => floor.tiles[i] === TILE.WALL && floor.walls![i] === 'obsidian');
  // The pack seals the foot of its entrance steps with rock: open it, so a hallway laid outside
  // the lab leads in.
  const foot = [...open].map((x) => y1 * W + x).filter((i) => floor.tiles[i] === TILE.ROCK && floor.areas[i - W]);
  if (!framed && !foot.length) return f;
  const ground = f.rooms.some((r) => r.id === OPEN_GROUND) ? OPEN_GROUND : '';
  const tiles = floor.tiles.slice();
  const walls = (floor.walls ?? Array<string>(floor.tiles.length).fill('')).slice();
  const areas = floor.areas.slice();
  if (framed)
    for (const i of ring) {
      tiles[i] = TILE.FLOOR;
      walls[i] = '';
      areas[i] = ground;
    }
  for (const i of foot) {
    tiles[i] = TILE.FLOOR;
    areas[i] = areas[i - W];
  }
  return { ...f, floors: [{ ...floor, tiles, walls, areas }, ...f.floors.slice(1)], rev: (f.rev ?? 0) + 1 };
}
addMapReviser(reviseOperations);
