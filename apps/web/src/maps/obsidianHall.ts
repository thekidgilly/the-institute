import { addMapReviser, adoptLayout, applyFacilityEdit, blankFacility, OPEN_GROUND, paintedBounds, reviseHall, TILE, type Facility, type FacilityObject } from '@institute/shared';
import { NavGrid } from '@institute/sim';
import { hallLayout } from '../game/licensed';

export const HALL_NAME = 'Obsidian Assembly Hall';

/** The hall's painting, in tiles. */
const WIDTH = 45;
const HEIGHT = 53;

/** Each layout coordinate is relative to the inside of the room. */
export function obsidianHall(): Facility {
  const parts = hallLayout();
  if (!parts.length) throw new Error('The hall artwork has not loaded.');
  const margin = 8;
  const width = WIDTH;
  const height = HEIGHT;
  const facility = applyFacilityEdit(blankFacility(width + 2 * margin, height + 2 * margin, 'void'), {
    op: 'buildRoom', template: 'empty', name: HALL_NAME, x: margin - 1, y: margin - 1,
    w: width + 2, h: height + 2, wall: 'obsidian', finish: 'obsidian-gold', furnish: false,
  }).facility;
  const room = facility.rooms.find(r => !r.outdoor)!;
  room.purposes = ['social', 'work'];
  const floor = facility.floors[0];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      floor.finish![(margin + y) * floor.width + margin + x] = 'oh-floor-' + (y * width + x);
    }
  }
  const entrance = facility.doors[0];
  entrance.kind = 'gilded';
  for (const tile of entrance.tiles) floor.finish![(tile.y + 1) * floor.width + tile.x] = 'obsidian-gold';
  facility.objects = parts.map((part): FacilityObject => ({
    ...part, x: margin + part.x, y: margin + part.y, id: part.sprite,
    roomId: room.id, floorId: floor.id, type: 'prop',
    spots: / seat /.test(part.label) ? [{
      tile: { x: margin + part.x, y: margin + part.y + 1 }, facing: 'up', activities: ['observe', 'rest'],
    }] : [],
  }));
  // Floor behind the art closed, the stage walked on, a place to speak from (hallRevision.ts), and
  // the computer lab's walls round it, straight on the black (squareHall).
  return squareHall(reviseHall(facility));
}

/**
 * The speech hall built like the computer lab, so the two belong to one building (Mike, 16 Dec):
 * no grey frame of obsidian wall tiles round it, just the black; and in place of its own stepped
 * stone walls, straight walls of the lab's own pieces (the Digital Operations pack): the north
 * bays either side of the stage, the side wall panels with their square-capped pillars down both
 * sides, and the entrance facades either side of the hall's pediment. Every seat, the stage and the
 * entrance are kept, at the hall's own size. Like the lab, the walls stand on rock with the hall's
 * floor drawn under them. Halls opened or saved before are rebuilt as they load.
 */
const HALL_WALLS = ['ak_oh_scene_131', 'ak_oh_scene_133', 'ak_oh_scene_134', 'ak_oh_scene_135', 'ak_oh_scene_136', 'ak_oh_scene_137'];

/** The lab's wall pieces round the hall: [sprite, x, y, w, h, label] from the painting's corner. */
const LAB_WALLS: [string, number, number, number, number, string][] = [
  // North, either side of the stage (its cornice covers the middle).
  ['ak_ops2_north0_151', 0, 8, 6, 1, 'North wall bay'],
  ['ak_ops2_north1_152', 6, 8, 3, 1, 'North wall bay'],
  ['ak_ops2_north2_153', 10, 8, 7, 1, 'North wall bay'],
  ['ak_ops2_north4_155', 26, 8, 7, 1, 'North wall bay'],
  ['ak_ops2_north5_156', 34, 8, 3, 1, 'North wall bay'],
  ['ak_ops2_north6_157', 38, 8, 6, 1, 'North wall bay'],
  // Down both sides: the lab's run of panels (each meets the next exactly), and one more.
  ...([['158', 11, 6], ['159', 17, 6], ['160', 23, 6], ['161', 30, 6], ['162', 36, 2], ['158', 39, 6]] as const).map(
    ([n, y, h]): [string, number, number, number, number, string] => [`ak_ops2_wall0_${n}`, 0, y, 3, h, 'Side wall panel'],
  ),
  ...([['163', 11, 6], ['164', 17, 6], ['165', 23, 6], ['166', 30, 6], ['167', 36, 2], ['163', 39, 6]] as const).map(
    ([n, y, h]): [string, number, number, number, number, string] => [`ak_ops2_wall1_${n}`, 41, y, 3, h, 'Side wall panel'],
  ),
  // South, either side of the hall's own pediment and double entrance (x 18 to 25).
  ['ak_flat_ops2_south0_168', 0, 51, 6, 1, 'Entrance facade'],
  ['ak_flat_ops2_south1_169', 6, 51, 4, 1, 'Entrance facade'],
  ['ak_flat_ops2_south2_170', 10, 51, 8, 1, 'Entrance facade'],
  ['ak_flat_ops2_south6_174', 26, 51, 7, 1, 'Entrance facade'],
  ['ak_flat_ops2_south7_175', 34, 51, 4, 1, 'Entrance facade'],
  ['ak_flat_ops2_south8_176', 38, 51, 6, 1, 'Entrance facade'],
];

/** The passage through the pediment to the hall's door (x, from the painting's corner). */
const PASSAGE = [21, 22];

export function squareHall(f: Facility): Facility {
  const floor = f.floors[0];
  const fin = floor.finish;
  if (!fin || !f.objects.some((o) => o.sprite === 'ak_oh_scene_121')) return f;
  const W = floor.width;
  // The painting's corner: any tile still showing square n of it says where square 0 is.
  let ox = NaN;
  let oy = NaN;
  for (let i = 0; i < fin.length; i++) {
    const s = fin[i];
    if (!s?.startsWith('oh-floor-')) continue;
    const n = Number(s.slice(9));
    ox = (i % W) - (n % WIDTH);
    oy = Math.floor(i / W) - Math.floor(n / WIDTH);
    break;
  }
  if (!Number.isFinite(ox) || ox < 1 || oy < 1 || ox + WIDTH >= W || oy + HEIGHT >= floor.height) return f;
  const at = (x: number, y: number) => (oy + y) * W + ox + x;
  const pediment = f.objects.find((o) => o.sprite === 'ak_oh_scene_121')!;
  const room = f.rooms.find((r) => r.id === pediment.roomId);
  if (!room) return f;
  const done = f.objects.some((o) => o.id.includes('oh-lab-'));
  const ring: number[] = [];
  for (let x = -1; x <= WIDTH; x++) ring.push(at(x, -1), at(x, HEIGHT));
  for (let y = 0; y < HEIGHT; y++) ring.push(at(-1, y), at(WIDTH, y));
  const framed = ring.some((i) => floor.tiles[i] === TILE.WALL || floor.tiles[i] === TILE.GLASS);
  if (done && !framed) return f;
  const tiles = [...floor.tiles];
  const areas = [...floor.areas];
  const finish = [...fin];
  const walls = floor.walls ? [...floor.walls] : Array<string>(tiles.length).fill('');
  // The grey frame goes: black open ground all round.
  const ground = f.rooms.some((r) => r.id === OPEN_GROUND) ? OPEN_GROUND : '';
  for (const i of ring) {
    if (tiles[i] === TILE.DOOR) continue;
    tiles[i] = TILE.FLOOR;
    areas[i] = ground;
    finish[i] = '';
    walls[i] = '';
  }
  // Rock under the new walls (the floor drawn on under them), as in the lab.
  const rock = (x: number, y: number, keepFloor = true) => {
    const i = at(x, y);
    tiles[i] = TILE.ROCK;
    areas[i] = '';
    if (!keepFloor) finish[i] = '';
  };
  for (let y = 0; y <= 8; y++) for (let x = 0; x < WIDTH; x++) rock(x, y);
  for (let y = 9; y <= 50; y++) for (const x of [0, 1, 2, WIDTH - 3, WIDTH - 2, WIDTH - 1]) rock(x, y);
  for (let y = 46; y < HEIGHT - 1; y++) for (let x = 0; x < WIDTH; x++) if (!PASSAGE.includes(x)) rock(x, y);
  // Below the facades it is black, as below the lab's: the bare ground round the hall.
  for (let x = 0; x < WIDTH; x++) {
    const i = at(x, HEIGHT - 1);
    tiles[i] = TILE.FLOOR;
    areas[i] = ground;
    finish[i] = '';
    walls[i] = '';
  }
  // The door: from the old frame into the foot of the passage.
  const doors = f.doors.map((d) => {
    if (d.areaA !== room.id && d.areaB !== room.id) return d;
    if (!d.tiles.some((t) => t.y === oy + HEIGHT)) return d;
    const area = floor.areas[d.tiles[0].y * W + d.tiles[0].x] || d.id;
    for (const t of d.tiles) {
      const i = t.y * W + t.x;
      tiles[i] = TILE.FLOOR;
      areas[i] = ground;
      finish[i] = '';
      walls[i] = '';
      // (and the gold threshold laid outside it)
      if (finish[i + W] === 'obsidian-gold' && areas[i + W] === ground) finish[i + W] = '';
    }
    // (In under the pediment, which stands over its threshold, as the lab's facade does over its door.)
    const moved = PASSAGE.map((x) => ({ x: ox + x, y: oy + HEIGHT - 2 }));
    for (const t of moved) {
      const i = t.y * W + t.x;
      tiles[i] = TILE.DOOR;
      areas[i] = area;
    }
    return { ...d, tiles: moved, areaA: room.id, areaB: ground || d.areaB };
  });
  // The hall's stepped stone walls out, the lab's straight ones in.
  const objects = f.objects.filter((o) => !HALL_WALLS.includes(o.sprite ?? ''));
  if (!done)
    for (const [sprite, x, y, w, h, label] of LAB_WALLS)
      objects.push({
        id: `oh-lab-${sprite}-${x}-${y}`,
        sprite,
        label,
        type: 'prop',
        floorId: floor.id,
        roomId: room.id,
        x: ox + x,
        y: oy + y,
        w,
        h,
        blocking: !sprite.startsWith('ak_flat_'),
        spots: [],
      });
  const rooms = f.rooms.map((r) => {
    if (r.id !== room.id) return r;
    const next = { ...r, manualWalls: true };
    delete next.wall;
    return next;
  });
  const next: Facility = { ...f, floors: [{ ...floor, tiles, areas, finish, walls }, ...f.floors.slice(1)], rooms, doors, objects, rev: (f.rev ?? 0) + 1 };
  // The corners beside the stage that its stepped walls used to cover: closed in by the stage's
  // columns and banners, out of everyone's reach. Wall there too, so no one is ever set down in one.
  const door = doors.find((d) => d.areaA === room.id || d.areaB === room.id);
  if (door) {
    const grid = new NavGrid(next.floors[0], next);
    const reach = grid.reachableFrom({ x: door.tiles[0].x, y: door.tiles[0].y - 1 }, 0);
    for (let y = 0; y < HEIGHT; y++)
      for (let x = 0; x < WIDTH; x++) {
        const i = at(x, y);
        if (areas[i] === room.id && grid.isWalkable(ox + x, oy + y) && !reach.has(i)) rock(x, y);
      }
  }
  return next;
}
/** Saved halls: rebuilt (squareHall), and movable as one block (one opened as its own map, too). */
export function reviseSpeechHall(f: Facility): Facility {
  let g = squareHall(f);
  const room = g.objects.find((o) => o.sprite === 'ak_oh_scene_121')?.roomId;
  // No name plate on it (Mike, 16 Dec).
  if (room && g.rooms.some((r) => r.id === room && r.sign)) g = { ...g, rooms: g.rooms.map((r) => (r.id === room && r.sign ? (({ sign: _s, ...rest }) => rest)(r) : r)) };
  return room ? adoptLayout(g, HALL_NAME, paintedBounds(g, 'oh-floor-', [room])) : g;
}
addMapReviser(reviseSpeechHall);
