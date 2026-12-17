import { addMapReviser, adoptLayout, blankFacility, paintedBounds, TILE, type Facility, type FacilityObject, type Facing, type ActivityKind, type RoomTheme, type RoomPurpose } from '@institute/shared';
import plan from './biodomePlan.json';

/**
 * The furnished Biodome Research Complex. Its picture is one painting (public/biodome/floor.webp,
 * 32 px per tile) with the standing pieces cut out of it as furniture; biodomePlan.json says which
 * tiles are floor, which room each belongs to, where every piece stands and where people use it.
 * (Made from the art by the scripts described in docs/DEVLOG.md, 2026-12-16.)
 */
export const BIODOME_NAME = 'Biodome Research Complex';
const margin = 4;
const width = plan.walk[0].length;
const height = plan.walk.length;
const CORRIDOR = 'bd-promenade';

export function biodomeFacility(): Facility {
  const f = blankFacility(width + 2 * margin, height + 2 * margin, 'void');
  const floor = f.floors[0];
  const finish = (floor.finish = Array<string>(floor.tiles.length).fill(''));
  const at = (x: number, y: number) => (y + margin) * floor.width + x + margin;
  floor.name = BIODOME_NAME;
  // The open ground round the dome is empty: nobody is sent out there to work or read.
  const ground = f.rooms[0];
  ground.purposes = [];
  f.hallways = [{ id: CORRIDOR, name: 'Glasshouse promenade', floorId: floor.id, rects: [], lights: [] }];
  f.rooms.push(
    ...plan.rooms.map((r, i) => {
      const [x, y, w, h] = r.bounds;
      return {
        id: `bd-${r.key}`,
        name: r.name,
        code: `BD-${String(i + 1).padStart(2, '0')}`,
        floorId: floor.id,
        theme: r.theme as RoomTheme,
        purposes: r.purposes as RoomPurpose[],
        bounds: { x: x + margin, y: y + margin, w, h },
        manualWalls: true,
        description: r.name,
        accessLevel: 0 as const,
        capacity: Math.max(4, Math.round((w * h) / 12)),
        lights: [{ x: x + margin + w / 2, y: y + margin + h / 2, radius: 8, color: 0xffe1af, intensity: 0.45 }],
        sign: { x: r.sign[0] + margin, y: r.sign[1] + margin },
      };
    }),
  );
  const roomOf = (c: string) => (c === '.' ? CORRIDOR : `bd-${plan.rooms[Number(c)].key}`);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = at(x, y);
      const open = plan.walk[y][x] === '1';
      floor.tiles[i] = open ? TILE.FLOOR : TILE.ROCK;
      floor.areas[i] = open ? roomOf(plan.areas[y][x]) : '';
      finish[i] = 'bd-floor-' + (y * width + x);
    }
  // The margin round the painting is rock, not open ground.
  for (let i = 0; i < floor.tiles.length; i++)
    if (!finish[i]) {
      floor.tiles[i] = TILE.ROCK;
      floor.areas[i] = '';
    }
  // The promenade: every corridor tile, as runs along each row.
  for (let y = 0; y < height; y++) {
    let start = -1;
    for (let x = 0; x <= width; x++) {
      const corridor = x < width && floor.areas[at(x, y)] === CORRIDOR;
      if (corridor && start < 0) start = x;
      else if (!corridor && start >= 0) {
        f.hallways[0].rects.push({ x: margin + start, y: margin + y, w: x - start, h: 1 });
        start = -1;
      }
    }
  }
  const inRoom = (x: number, y: number) => f.rooms.find((r) => !r.outdoor && x >= r.bounds.x && x < r.bounds.x + r.bounds.w && y >= r.bounds.y && y < r.bounds.y + r.bounds.h);
  f.objects = plan.parts.map((p): FacilityObject => {
    const x = p.x + margin;
    const y = p.y + margin;
    return {
      id: p.sprite,
      sprite: p.sprite,
      label: p.label,
      type: 'prop',
      floorId: floor.id,
      roomId: inRoom(x, y)?.id ?? CORRIDOR,
      x,
      y,
      w: p.w,
      h: p.h,
      blocking: p.blocking,
      ...(p.blocks.length ? { blocks: p.blocks.map((b) => b as [number, number, number, number]) } : {}),
      spots: p.spots.map((s) => ({ tile: { x: s.x + margin, y: s.y + margin }, facing: s.facing as Facing, activities: s.activities as ActivityKind[] })),
    };
  });
  // Life: pollen and fireflies in the rainforest and orchard, ripples on the water, bubbles in the
  // life-support tanks, a scanner on the command screen, sparks at the assembly arm.
  for (const [effect, x, y, w, h, mode] of plan.fx as [string, number, number, number, number, string][])
    f.objects.push({
      id: `bd-fx-${effect}-${x}-${y}`, sprite: `fx:${effect}`, label: effect.replace(/-/g, ' '), type: 'fx', floorId: floor.id,
      roomId: inRoom(x + margin, y + margin)?.id ?? CORRIDOR, x: x + margin, y: y + margin, w, h, blocking: false, spots: [],
      fx: mode === 'every' ? { mode: 'every', every: 7 } : { mode: mode as 'always' | 'night' },
    });
  f.cameras[0] = { ...f.cameras[0], name: 'CAM 01 · RAINFOREST', roomId: 'bd-rainforest', center: { x: margin + 45, y: margin + 45 } };
  return f;
}

/**
 * A biodome saved before the map was rebuilt (2026-12-16: rooms "bd-room-n", flat scene pieces as
 * furniture, the old cut-outs) is opened as the rebuilt one: its pieces no longer match the art.
 */
export function reviseBiodome(f: Facility): Facility {
  const old = f.rooms.some((r) => r.id.startsWith('bd-room-')) || f.objects.some((o) => o.sprite?.startsWith('ak_flat_bd_scene_'));
  return old ? { ...biodomeFacility(), rev: (f.rev ?? 0) + 1 } : f;
}
addMapReviser(reviseBiodome);
/** A biodome opened as its own map: movable as one block all the same (facility/placed.ts). */
export function movableBiodome(f: Facility): Facility {
  const rooms = f.rooms.filter((r) => r.id.startsWith('bd-')).map((r) => r.id);
  return rooms.length ? adoptLayout(f, BIODOME_NAME, paintedBounds(f, 'bd-floor-', rooms)) : f;
}
addMapReviser(movableBiodome);
