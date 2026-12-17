import { describe, it, expect } from 'vitest';
import { applyFacilityEdit, blankFacility, OPEN_GROUND, reviseMaps, TILE, type Facility, type FacilityObject } from '@institute/shared';
import { reviseOperations } from '../src/maps/operationsHall';
import { restyleOperationsPixels, isOperationsWallArt } from '../src/game/operationsRestyle';
import { NavGrid } from '../../../packages/sim/src/grid';
import { makeSim } from '../../../packages/sim/test/helpers';

/**
 * A small stand-in for the Digital Operations pack's map (the real one is private art): a painted
 * square of rock with the hall's floor inside it and an entrance passage down to its foot.
 */
function lab(): Facility {
  const f = blankFacility(64, 64, 'void');
  const floor = f.floors[0];
  const W = floor.width;
  floor.finish = Array<string>(W * floor.height).fill('');
  for (let y = 20; y <= 39; y++)
    for (let x = 20; x <= 39; x++) {
      const i = y * W + x;
      floor.finish[i] = `ops-floor-${i}`;
      const hall = x >= 23 && x <= 36 && y >= 23 && y <= 33;
      const entry = x >= 28 && x <= 31 && y >= 34 && y <= 38;
      floor.tiles[i] = hall || entry ? TILE.FLOOR : TILE.ROCK;
      floor.areas[i] = hall ? 'ops-hall' : entry ? 'ops-entry' : '';
    }
  f.rooms.push({ ...f.rooms[0], id: 'ops-hall', name: 'Digital Operations Hall', outdoor: undefined, bounds: { x: 23, y: 23, w: 14, h: 11 } });
  return f;
}

const piece = (f: Facility, x: number, y: number, w: number, h: number): FacilityObject => ({
  id: `p${x}-${y}`, floorId: f.floors[0].id, roomId: 'ops-hall', type: 'prop', x, y, w, h, blocking: false, spots: [], sprite: 'ak_flat_ops2_south1',
});

describe('Digital Operations Hall (computer lab)', () => {
  it('takes the obsidian frame of v1.0.94 back off, leaving the walls against the black', () => {
    // The ring v1.0.94 laid round the painting, open below the entrance passage.
    const framed = lab();
    const fl = framed.floors[0];
    const at = (x: number, y: number) => y * fl.width + x;
    fl.walls = Array<string>(fl.tiles.length).fill('');
    const ring: number[] = [];
    for (let x = 19; x <= 40; x++) ring.push(at(x, 19), ...(x >= 28 && x <= 31 ? [] : [at(x, 40)]));
    for (let y = 20; y <= 39; y++) ring.push(at(19, y), at(40, y));
    for (const i of ring) {
      fl.tiles[i] = TILE.WALL;
      fl.walls[i] = 'obsidian';
      fl.areas[i] = '';
    }
    const f = reviseOperations(framed);
    expect(f).not.toBe(framed);
    const nf = f.floors[0];
    for (const i of ring) {
      expect(nf.tiles[i]).toBe(TILE.FLOOR);
      expect(nf.walls?.[i]).toBe('');
      expect(nf.areas[i]).toBe(OPEN_GROUND);
    }
    // The painting and the people's floor are left as they were, but for the foot of the entrance
    // passage, which the pack sealed with rock: open now, so a hallway laid outside leads in.
    for (let i = 0; i < nf.tiles.length; i++) {
      if (!fl.finish?.[i]) continue;
      const foot = Math.floor(i / fl.width) === 39 && i % fl.width >= 28 && i % fl.width <= 31;
      expect(nf.tiles[i], `${i % fl.width},${Math.floor(i / fl.width)}`).toBe(foot ? TILE.FLOOR : fl.tiles[i]);
      if (foot) expect(nf.areas[i]).toBe('ops-entry');
    }
    // Once only, only the lab, and only the whole ring as it was laid.
    expect(reviseOperations(f)).toBe(f);
    const plain = reviseOperations(lab());
    expect(reviseOperations(plain)).toBe(plain);
    const other = blankFacility(32, 24);
    expect(reviseOperations(other)).toBe(other);
    const built = reviseOperations(structuredClone(framed));
    const again = structuredClone(framed);
    again.floors[0].tiles = [...built.floors[0].tiles];
    for (const i of ring) again.floors[0].tiles[i] = TILE.WALL;
    again.floors[0].walls![ring[5]] = 'panel';
    expect(reviseOperations(again).floors[0]).toBe(again.floors[0]);
    // (A lab opened as its own map is noted as a layout, to move as one block.)
    expect(f.layouts).toEqual([{ id: 'layout-digital-operations-hall', name: 'Digital Operations Hall', x: 20, y: 20, w: 20, h: 20 }]);
    // Labs already open or saved lose it as they load.
    expect(reviseMaps(structuredClone(framed)).floors[0].tiles[at(19, 19)]).toBe(TILE.FLOOR);
  });

  it('lets a wall piece moved off its painted wall go back into it', () => {
    let f = lab();
    f.objects.push(piece(f, 21, 35, 7, 1));
    f.objects[0].roomId = 'ops-hall';
    const id = f.objects[0].id;
    // Not out onto the empty black round the lab (where it was lost in Mike's recording)...
    expect(() => applyFacilityEdit(f, { op: 'move', id, x: 21, y: 44 })).toThrow(/floor/);
    // ...but into the hall, and from there back into its wall.
    f = applyFacilityEdit(f, { op: 'move', id, x: 24, y: 30 }).facility;
    f = applyFacilityEdit(f, { op: 'move', id, x: 21, y: 35 }).facility;
    const o = f.objects.find((x) => x.id === id)!;
    expect([o.x, o.y, o.roomId]).toEqual([21, 35, 'ops-hall']);
    // Along the wall too, and across the entrance passage's floor.
    expect(applyFacilityEdit(f, { op: 'move', id, x: 25, y: 35 }).facility.objects.find((x) => x.id === id)!.x).toBe(25);
    // The solid wall bays too (they block nothing: nobody walks on the wall).
    f.objects.push({ ...piece(f, 21, 21, 6, 1), id: 'bay', sprite: 'ak_ops2_north0_151', blocking: true, roomId: 'ops-hall' });
    f = applyFacilityEdit(f, { op: 'move', id: 'bay', x: 30, y: 25 }).facility;
    f = applyFacilityEdit(f, { op: 'move', id: 'bay', x: 21, y: 21 }).facility;
    expect(f.objects.find((x) => x.id === 'bay')).toMatchObject({ x: 21, y: 21, roomId: 'ops-hall' });
    // Still one room at a time: not half in the hall, half in the entrance passage.
    f.objects.push({ ...piece(f, 24, 25, 1, 2), id: 'lamp', roomId: 'ops-hall' });
    expect(() => applyFacilityEdit(f, { op: 'move', id: 'lamp', x: 29, y: 33 })).toThrow(/one room/);
    // And people still can't walk on the wall it went back to.
    expect(new NavGrid(f.floors[0], f).isWalkable(23, 35)).toBe(false);
  });

  it('lays floor right up against the walls, in under them', () => {
    let f = reviseOperations(lab());
    f.objects.push({ ...piece(f, 21, 37, 7, 1), roomId: 'ops-hall' });
    const fl0 = f.floors[0];
    // A checker hallway outside the lab, dragged up over the wall's foot (rock under the painting).
    const cells: { x: number; y: number; finish: string }[] = [];
    for (let y = 36; y <= 42; y++) for (let x = 20; x <= 27; x++) cells.push({ x, y, finish: 'lodge-checker' });
    f = applyFacilityEdit(f, { op: 'paintFloor', cells }).facility;
    const fl = f.floors[0];
    const at = (x: number, y: number) => y * fl.width + x;
    for (const c of cells) expect(fl.finish?.[at(c.x, c.y)], `${c.x},${c.y}`).toBe('lodge-checker');
    // The wall's tiles stay wall: nobody walks there, even with the facade standing on them...
    const grid = new NavGrid(fl, f);
    for (let y = 36; y <= 39; y++) for (let x = 21; x <= 27; x++) expect(grid.isWalkable(x, y), `${x},${y}`).toBe(fl0.tiles[at(x, y)] !== TILE.ROCK);
    // ...the hallway outside is walked on...
    expect(grid.isWalkable(24, 41)).toBe(true);
    // ...and the facade can still be put back on its wall over the new floor.
    const id = f.objects[0].id;
    f = applyFacilityEdit(f, { op: 'move', id, x: 22, y: 30 }).facility;
    f = applyFacilityEdit(f, { op: 'move', id, x: 21, y: 37 }).facility;
    expect(f.objects.find((o) => o.id === id)).toMatchObject({ x: 21, y: 37 });
    // Plain rock at a map's edge takes no floor.
    expect(() => applyFacilityEdit(blankFacility(20, 20), { op: 'paintFloor', cells: [{ x: 0, y: 5, finish: 'lodge-checker' }] })).toThrow();
  });

  it('keeps people off wall pieces drawn over the painting\'s rock', () => {
    const f = lab();
    // The south wall's facade, one row of pieces across the rock either side of the passage.
    f.objects.push(piece(f, 21, 35, 7, 1), piece(f, 32, 35, 7, 1));
    const grid = new NavGrid(f.floors[0], f);
    for (let x = 21; x <= 38; x++) expect(grid.isWalkable(x, 35), `${x},35`).toBe(x >= 28 && x <= 31);
    expect(grid.isWalkable(30, 28)).toBe(true);
  });

  it('lets hungry people get on with their work where there is nowhere to eat', () => {
    const f = lab();
    for (let i = 0; i < 6; i++) {
      const x = 24 + (i % 3) * 4, y = 25 + Math.floor(i / 3) * 4;
      f.objects.push({ ...piece(f, x, y, 2, 1), id: `desk${i}`, label: 'Operator workstation', type: 'desk', blocking: true, spots: [{ tile: { x, y: y + 1 }, facing: 'up', activities: ['work'] }] });
    }
    const { sim } = makeSim();
    expect(sim.apply({ type: 'editFacility', edit: { op: 'replace', label: 'Lab', facility: f } }).ok).toBe(true);
    const people = sim.world.characters.filter((c) => c.status === 'active' && c.autonomy === 'autonomous');
    expect(people.length).toBeGreaterThan(3);
    for (const c of people) c.needs.hunger = 5;
    let interrupted = 0;
    const build = sim.buildDecisionContext.bind(sim);
    sim.buildDecisionContext = (c, t, why) => {
      if (why?.startsWith('Interrupted by hunger')) interrupted++;
      return build(c, t, why);
    };
    // Two hours: asked again every half hour, not every moment.
    for (let i = 0; i < 1200; i++) sim.tick();
    expect(interrupted).toBeLessThanOrEqual(people.length * 5);
    expect(people.filter((c) => c.activity?.kind === 'work' || c.decisions.some((d) => d.intent.includes('work'))).length).toBeGreaterThan(0);
  });

  it('turns the warm marble to the hall\'s stone and keeps gold, banners and screens', () => {
    expect(isOperationsWallArt('ak_ops2_north3_154')).toBe(true);
    expect(isOperationsWallArt('ak_flat_ops2_south2_170')).toBe(true);
    expect(isOperationsWallArt('ops_entry_leaf')).toBe(true);
    expect(isOperationsWallArt('ak_ops2_desk_12')).toBe(false);
    // 3 x 2: void, brown marble, tan stone / gold trim, banner red, screen cyan.
    const px = [[0, 0, 0], [116, 70, 35], [150, 120, 95], [228, 189, 120], [170, 20, 30], [40, 200, 220]];
    const d = new Uint8ClampedArray(px.flatMap((p) => [...p, 255]));
    expect(restyleOperationsPixels('ak_ops2_wall0_160', d)).toBe(true);
    const get = (i: number) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];
    // The black round the walls stays black.
    expect(get(0)).toEqual([0, 0, 0]);
    // Brown marble and tan stone go cool: blue no longer far below red.
    for (const i of [1, 2]) {
      const [r, , b] = get(i);
      expect(b, `pixel ${i}`).toBeGreaterThan(r * 0.85);
    }
    // Gold stays gold; red and cyan untouched.
    const [gr, , gb] = get(3);
    expect(gr - gb).toBeGreaterThan(60);
    expect(get(4)).toEqual([170, 20, 30]);
    expect(get(5)).toEqual([40, 200, 220]);
    // Desks, chairs and the rest of the room are left alone.
    expect(restyleOperationsPixels('ak_ops2_desk_12', new Uint8ClampedArray(4))).toBe(false);
    expect(restyleOperationsPixels('ops_floor_surface', new Uint8ClampedArray(4))).toBe(false);
  });
});
