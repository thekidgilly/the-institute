import { addMapReviser, TILE, type Facility } from '@institute/shared';

/**
 * The computer lab (Digital Operations Hall) framed like the speech hall: the hall stands inside
 * a ring of the game's obsidian walls (light panel coping on dark stone), so the lab gets the same
 * ring round its painting, open where its entrance steps come out. With the lab's walls recoloured
 * to the hall's stone (game/operationsRestyle.ts) the two read as rooms of one building.
 * Applied to the pack's map when it opens and to labs already open or saved (addMapReviser).
 */
export function reviseOperations(f: Facility): Facility {
  if (!f.rooms.some((r) => r.id === 'ops-hall')) return f;
  const floor = f.floors[0];
  const fin = floor.finish;
  if (!fin) return f;
  // The painting: the tiles showing it.
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < fin.length; i++) {
    if (!fin[i]?.startsWith('ops-floor-')) continue;
    const x = i % floor.width, y = Math.floor(i / floor.width);
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  if (!isFinite(x0) || x0 < 1 || y0 < 1 || x1 >= floor.width - 1 || y1 >= floor.height - 1) return f;
  // Where the entrance steps come out at the bottom: the columns walkable near the painting's foot.
  const open = new Set<number>();
  for (let y = y1 - 3; y <= y1; y++)
    for (let x = x0; x <= x1; x++) if (floor.tiles[y * floor.width + x] === TILE.FLOOR && floor.areas[y * floor.width + x]) open.add(x);
  const ring: number[] = [];
  for (let x = x0 - 1; x <= x1 + 1; x++) {
    ring.push((y0 - 1) * floor.width + x);
    if (!open.has(x)) ring.push((y1 + 1) * floor.width + x);
  }
  for (let y = y0; y <= y1; y++) ring.push(y * floor.width + x0 - 1, y * floor.width + x1 + 1);
  // Already framed?
  if (ring.every((i) => floor.tiles[i] === TILE.WALL)) return f;
  const tiles = floor.tiles.slice();
  const walls = (floor.walls ?? Array<string>(tiles.length).fill('')).slice();
  const areas = floor.areas.slice();
  for (const i of ring) {
    tiles[i] = TILE.WALL;
    walls[i] = 'obsidian';
    areas[i] = '';
  }
  return { ...f, floors: [{ ...floor, tiles, walls, areas }, ...f.floors.slice(1)], rev: (f.rev ?? 0) + 1 };
}
addMapReviser(reviseOperations);
