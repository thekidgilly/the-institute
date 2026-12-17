import { describe, it, expect } from 'vitest';
import { blankFacility, reviseMaps, TILE, type Facility, type FacilityObject } from '@institute/shared';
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

describe('Digital Operations Hall in the speech hall\'s style', () => {
  it('stands the lab inside the hall\'s obsidian frame, open at its entrance', () => {
    const before = lab();
    const f = reviseOperations(before);
    const fl = f.floors[0];
    const at = (x: number, y: number) => y * fl.width + x;
    expect(f).not.toBe(before);
    for (let x = 19; x <= 40; x++) {
      expect(fl.tiles[at(x, 19)], `top ${x}`).toBe(TILE.WALL);
      expect(fl.walls?.[at(x, 19)]).toBe('obsidian');
      const door = x >= 28 && x <= 31;
      expect(fl.tiles[at(x, 40)], `foot ${x}`).toBe(door ? TILE.FLOOR : TILE.WALL);
    }
    for (let y = 19; y <= 40; y++) {
      expect(fl.tiles[at(19, y)]).toBe(TILE.WALL);
      expect(fl.tiles[at(40, y)]).toBe(TILE.WALL);
    }
    // The painting and the people's floor are left as they were.
    for (let i = 0; i < fl.tiles.length; i++) if (before.floors[0].finish?.[i]) expect(fl.tiles[i]).toBe(before.floors[0].tiles[i]);
    // Once only, and only the lab.
    expect(reviseOperations(f)).toBe(f);
    const other = blankFacility(32, 24);
    expect(reviseOperations(other)).toBe(other);
    // Labs already open or saved pick it up as they load.
    expect(reviseMaps(lab()).floors[0].walls?.[at(19, 19)]).toBe('obsidian');
  });

  it('keeps people off wall pieces drawn over the painting\'s rock', () => {
    const f = reviseOperations(lab());
    // The south wall's facade, one row of pieces across the rock either side of the passage.
    f.objects.push(piece(f, 21, 35, 7, 1), piece(f, 32, 35, 7, 1));
    const grid = new NavGrid(f.floors[0], f);
    for (let x = 21; x <= 38; x++) expect(grid.isWalkable(x, 35), `${x},35`).toBe(x >= 28 && x <= 31);
    expect(grid.isWalkable(30, 28)).toBe(true);
  });

  it('lets hungry people get on with their work where there is nowhere to eat', () => {
    const f = reviseOperations(lab());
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
    expect(restyleOperationsPixels('ak_ops2_wall0_160', d, 3, 2)).toBe(true);
    const get = (i: number) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];
    // The void round the walls is the hall's violet-grey ledge.
    const [lr, lg, lb] = get(0);
    expect(lb).toBeGreaterThan(lg);
    expect(lr + lg + lb).toBeGreaterThan(120);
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
    expect(restyleOperationsPixels('ak_ops2_desk_12', new Uint8ClampedArray(4), 1, 1)).toBe(false);
  });
});
