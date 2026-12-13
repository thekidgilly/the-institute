/**
 * New maps and building from scratch: a blank grass map, rooms and outdoor areas drawn from
 * templates (walls, a door, furniture), taking them down, loading maps of another size, undo.
 */
import { describe, expect, it } from 'vitest';
import { blankFacility, ROOM_TEMPLATES, TILE } from '@institute/shared';
import { makeSim } from './helpers';

describe('building from scratch', () => {
  it('starts a blank map, builds every template, runs, and undoes back to the facility', () => {
    const { sim } = makeSim();
    const original = sim.world.facility;
    const blank = blankFacility();
    const r = sim.apply({ type: 'editFacility', edit: { op: 'replace', facility: blank, label: 'a new map' } });
    expect(r.ok).toBe(true);
    expect(sim.world.facility.floors[0].width).toBe(blank.floors[0].width);
    // Everyone is standing on walkable ground of the new map.
    for (const c of sim.world.characters.filter((c) => c.status === 'active')) expect(sim.grid.cost[sim.grid.idx(c.position.x, c.position.y)]).toBeGreaterThan(0);

    // Lay the templates out in a grid of plots.
    let px = 3;
    let py = 3;
    let rowH = 0;
    const built: string[] = [];
    for (const t of ROOM_TEMPLATES) {
      const { w, h } = t.size;
      if (px + w > blank.floors[0].width - 3) {
        px = 3;
        py += rowH + 3;
        rowH = 0;
      }
      const res = sim.apply({ type: 'editFacility', edit: { op: 'buildRoom', template: t.id, x: px, y: py, w, h } });
      expect(res.ok, `${t.id}: ${res.ok ? '' : res.error}`).toBe(true);
      const room = sim.world.facility.rooms[sim.world.facility.rooms.length - 1];
      built.push(room.id);
      expect(room.theme).toBe(t.theme);
      if (!t.outdoor) {
        expect(sim.world.facility.doors.some((d) => d.areaA === room.id)).toBe(true);
        expect(sim.world.facility.floors[0].tiles[py * blank.floors[0].width + px]).toBe(TILE.WALL);
      }
      if (t.furnish.length) expect(sim.world.facility.objects.filter((o) => o.roomId === room.id).length).toBeGreaterThan(0);
      px += w + 3;
      rowH = Math.max(rowH, h);
    }
    // Rooms can't overlap.
    const clash = sim.apply({ type: 'editFacility', edit: { op: 'buildRoom', template: 'office', x: 3, y: 3, w: 10, h: 8 } });
    expect(clash.ok).toBe(false);

    // People keep living in it.
    for (let i = 0; i < 3000; i++) sim.tick();

    // Take a room down, then undo it.
    const temple = built[0];
    const down = sim.apply({ type: 'editFacility', edit: { op: 'removeRoom', id: temple } });
    expect(down.ok).toBe(true);
    expect(sim.world.facility.rooms.some((r) => r.id === temple)).toBe(false);
    expect(sim.apply({ type: 'undo' }).ok).toBe(true);
    expect(sim.world.facility.rooms.some((r) => r.id === temple)).toBe(true);

    // Load the original facility back (a map of another size).
    expect(sim.apply({ type: 'editFacility', edit: { op: 'replace', facility: original, label: 'the facility' } }).ok).toBe(true);
    expect(sim.world.facility.floors[0].width).toBe(original.floors[0].width);
    for (const c of sim.world.characters.filter((c) => c.status === 'active')) expect(sim.grid.cost[sim.grid.idx(c.position.x, c.position.y)]).toBeGreaterThan(0);
    for (let i = 0; i < 100; i++) sim.tick();
  });
});

describe('open maps from before every tile could be built on', () => {
  it('grow to the new size without moving anything', async () => {
    const { grownOpenMap, OPEN_GROUND, BLANK_W, BLANK_H } = await import('@institute/shared');
    const blank = blankFacility();
    // An old 160 x 104 open map with a wall in its middle.
    const W = 160;
    const H = 104;
    const tiles: number[] = [];
    const areas: string[] = [];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const edge = x === 0 || y === 0 || x === W - 1 || y === H - 1;
        tiles.push(edge ? TILE.ROCK : x === 50 && y === 50 ? TILE.WALL : TILE.FLOOR);
        areas.push(edge ? '' : OPEN_GROUND);
      }
    const old = { ...blank, floors: [{ ...blank.floors[0], width: W, height: H, tiles, areas }] };
    const g = grownOpenMap(old);
    const f = g.floors[0];
    expect(f.width).toBe(Math.max(W, BLANK_W));
    expect(f.height).toBe(Math.max(H, BLANK_H));
    expect(f.tiles[50 * f.width + 50]).toBe(TILE.WALL);
    // The old bottom edge is open ground now; the new edge is rock.
    expect(f.tiles[(H - 1) * f.width + 10]).toBe(TILE.FLOOR);
    expect(f.areas[(H - 1) * f.width + 10]).toBe(OPEN_GROUND);
    expect(f.tiles[(f.height - 1) * f.width + 10]).toBe(TILE.ROCK);
    expect(g.rooms.find((r) => r.id === OPEN_GROUND)?.bounds).toEqual({ x: 1, y: 1, w: f.width - 2, h: f.height - 2 });
    // Already the new size: unchanged.
    expect(grownOpenMap(blank)).toBe(blank);
  });
});
