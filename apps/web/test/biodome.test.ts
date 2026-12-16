import { describe, it, expect } from 'vitest';
import { biodomeFacility, reviseBiodome } from '../src/maps/biodome';
import { reviseMaps } from '@institute/shared';
import { packFacility, unpackFacility } from '../src/store/packing';
import { makeSim, byName } from '../../../packages/sim/test/helpers';
import { NavGrid } from '../../../packages/sim/src/grid';

/** The main entrance: the foot of the carpeted steps outside the arch. */
const ENTRANCE = { x: 48, y: 91 };

describe('Biodome Research Complex', () => {
  const original = biodomeFacility();
  const f = unpackFacility(packFacility(original));
  const floor = f.floors[0];
  const grid = new NavGrid(floor, f);
  const reach = grid.reachableFrom(ENTRANCE, 0);
  const idx = (x: number, y: number) => y * floor.width + x;

  it('reopens as it was saved', () => {
    expect(f).toEqual(original);
  });

  it('has no floor that cannot be reached from the main entrance', () => {
    const cut: string[] = [];
    for (let y = 0; y < floor.height; y++)
      for (let x = 0; x < floor.width; x++) if (grid.isWalkable(x, y) && !reach.has(idx(x, y))) cut.push(`${x},${y}`);
    expect(cut).toEqual([]);
    expect(reach.size).toBeGreaterThan(1500);
  });

  it('lets people reach every district and use every work place, seat and table', () => {
    for (const room of f.rooms.filter((r) => !r.outdoor)) {
      let tiles = 0;
      for (let i = 0; i < floor.areas.length; i++) if (floor.areas[i] === room.id && reach.has(i)) tiles++;
      expect(tiles, room.name).toBeGreaterThan(8);
      expect(room.sign, room.name).toBeTruthy();
    }
    let spots = 0;
    for (const o of f.objects)
      for (const s of o.spots) {
        spots++;
        expect(grid.passable(s.tile.x, s.tile.y, 0), `${o.label} at ${s.tile.x},${s.tile.y}`).toBe(true);
        expect(reach.has(idx(s.tile.x, s.tile.y)), `${o.label} at ${s.tile.x},${s.tile.y}`).toBe(true);
        // a work place is in front of (or beside) its piece, not out in the open
        const near = s.tile.x >= o.x - 3 && s.tile.x < o.x + o.w + 3 && s.tile.y >= o.y - 4 && s.tile.y <= o.y + o.h + 2;
        expect(near, `${o.label} at ${s.tile.x},${s.tile.y}`).toBe(true);
      }
    expect(spots).toBeGreaterThan(40);
    // Every district has somewhere to do what it is for.
    const uses = (id: string) => new Set(f.objects.filter((o) => o.roomId === id).flatMap((o) => o.spots.flatMap((s) => s.activities)));
    expect([...uses('bd-command')]).toContain('work');
    expect([...uses('bd-hydroponics')]).toContain('work');
    expect([...uses('bd-orchard')]).toContain('work');
    expect([...uses('bd-life')]).toContain('work');
    expect([...uses('bd-workshop')]).toContain('work');
    expect([...uses('bd-commons')]).toContain('eat');
    expect([...uses('bd-rainforest')]).toContain('observe');
  });

  it('keeps people out of the walls, the water and the rainforest dome', () => {
    // The pond under the waterfall, the dome's glass, the marsh pond, a rock in the desert.
    for (const [x, y] of [[49, 44], [36, 30], [74, 26], [18, 26]]) expect(grid.isWalkable(x, y), `${x},${y}`).toBe(false);
    // The promenade round the dome, the hub, the desert's sand, the hydroponic aisle.
    for (const [x, y] of [[12, 33], [48, 66], [22, 24], [16, 46]]) expect(grid.isWalkable(x, y), `${x},${y}`).toBe(true);
  });

  it('walks two people past each other across the complex and on to work places', () => {
    const { sim } = makeSim();
    expect(sim.apply({ type: 'editFacility', edit: { op: 'replace', label: 'Biodome', facility: biodomeFacility() } }).ok).toBe(true);
    const people = [byName(sim, 'Walter'), byName(sim, 'June')];
    const hydro = f.objects.find((o) => o.label === 'Hydroponic bed W1')!.spots[0].tile;
    const console = f.objects.find((o) => o.label === 'Workshop console')!.spots[0].tile;
    const start = [{ x: 47, y: 82 }, { x: 49, y: 82 }];
    people.forEach((c, i) => {
      sim.apply({ type: 'setAutonomy', id: c.id, mode: 'controlled' });
      expect(sim.apply({ type: 'teleport', id: c.id, tile: start[i] }).ok).toBe(true);
    });
    for (const targets of [[hydro, console], [console, hydro]]) {
      people.forEach((c, i) => expect(sim.apply({ type: 'moveTo', id: c.id, tile: targets[i] }).ok).toBe(true));
      for (let i = 0; i < 3000; i++) {
        sim.tick();
        const pos = people.map((c) => sim.runtime.get(c.id)!.tile);
        expect(pos[0]).not.toEqual(pos[1]);
        if (pos.every((p, j) => p.x === targets[j].x && p.y === targets[j].y)) break;
      }
      people.forEach((c, i) => expect(sim.runtime.get(c.id)!.tile).toEqual(targets[i]));
    }
  });

  it('gives the people who live in it a working day: work in the districts, meals, sleep', () => {
    const { sim } = makeSim();
    expect(sim.apply({ type: 'editFacility', edit: { op: 'replace', label: 'Biodome', facility: biodomeFacility() } }).ok).toBe(true);
    const people = sim.world.characters.filter((c) => c.status === 'active' && c.kind !== 'director');
    const did = new Map<string, Set<string>>();
    const workRooms = new Set<string>();
    const seen = new Map<string, string>();
    // A day and a half.
    for (let i = 0; i < 21600; i++) {
      sim.tick();
      if (i % 10) continue;
      for (const c of people) {
        const a = c.activity;
        if (!a || seen.get(c.id) === `${a.kind}:${a.startedAt}`) continue;
        seen.set(c.id, `${a.kind}:${a.startedAt}`);
        if (!did.has(c.id)) did.set(c.id, new Set());
        did.get(c.id)!.add(a.kind);
        if (a.kind === 'work' && a.roomId) workRooms.add(a.roomId);
      }
    }
    const everyone = (kind: string) => people.filter((c) => did.get(c.id)?.has(kind)).length;
    // (Some of the cast are kept away by their own routines: most, not all.)
    expect(everyone('work')).toBeGreaterThanOrEqual(people.length - 3);
    expect(everyone('eat')).toBeGreaterThanOrEqual(people.length - 3);
    expect(everyone('sleep')).toBeGreaterThanOrEqual(people.length - 3);
    expect(workRooms.size).toBeGreaterThanOrEqual(3);
  }, 120000);

  it('opens a biodome saved before the rebuild as the rebuilt one', () => {
    const old = biodomeFacility();
    old.rooms = old.rooms.map((r, i) => (r.outdoor ? r : { ...r, id: `bd-room-${i}` }));
    old.objects = [...old.objects, { ...old.objects[0], id: 'x', sprite: 'ak_flat_bd_scene_40' }];
    const now = reviseMaps(old);
    expect(now.rooms.some((r) => r.id === 'bd-commons')).toBe(true);
    expect(now.objects.some((o) => o.sprite?.startsWith('ak_flat_'))).toBe(false);
    // the rebuilt one is left alone
    const fresh = biodomeFacility();
    expect(reviseBiodome(fresh)).toBe(fresh);
    expect(fresh.objects.filter((o) => o.type === 'fx').length).toBeGreaterThan(8);
  });
});
