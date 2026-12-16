/**
 * The Obsidian Assembly Hall (an art-pack hall) and experiments with places: the floor under the
 * hall's art is closed, the podium has a speaking place, an audience holds its seats for the whole
 * run while the speaker addresses the room part by part, and nobody pairs off to chat.
 */
import { describe, expect, it } from 'vitest';
import { LocalBrain } from '@institute/ai';
import { applyFacilityEdit, blankFacility, createBlankWorld, reviseHall, type AddressContext, type Brain, type Facility, type FacilityObject } from '@institute/shared';
import { applyDirectorCommand, Simulation } from '../src';

const O = 8; // the hall's inside starts here (as the furnished hall map lays it out)
type Part = [sprite: string, label: string, x: number, y: number, w: number, h: number, blocking: boolean];
// A slice of the pack's layout (positions only): the backdrop over the stage, the cornice, the
// podium, the first row of seats on the west side and the second row behind it.
const PARTS: Part[] = [
  ['ak_oh_scene_132', 'Overstage cornice', 10, 11, 25, 1, false],
  ['ak_oh_scene_124', 'Eye backdrop', 18, 11, 9, 1, true],
  ['ak_oh_scene_112', 'Eye podium', 21, 15, 3, 1, true],
  ['ak_oh_scene_129', 'Curved wooden stage', 11, 19, 23, 2, false],
  ...[8, 9, 11, 13, 15, 16, 18].map((x, i): Part => [`ak_oh_scene_${i}`, `West seat 1.${i + 1}`, x, 23, 1, 1, true]),
  ...[8, 9, 11, 13, 15, 16, 18].map((x, i): Part => [`ak_oh_scene_${14 + i}`, `West seat 2.${i + 1}`, x, 26, 1, 1, true]),
  // The entrance at the bottom: the double doors between the two facades.
  ['ak_oh_scene_121', 'Eye pediment and double entrance', 18, 51, 8, 1, false],
  ['ak_oh_scene_136', 'West entrance facade', 1, 51, 16, 1, false],
  ['ak_oh_scene_137', 'East entrance facade', 28, 51, 16, 1, false],
];

function hall(): Facility {
  const f = applyFacilityEdit(blankFacility(45 + 2 * O, 53 + 2 * O, 'void'), {
    op: 'buildRoom', template: 'empty', name: 'Obsidian Assembly Hall', x: O - 1, y: O - 1, w: 47, h: 55, wall: 'obsidian', finish: 'obsidian-gold', furnish: false,
  } as never).facility;
  const room = f.rooms.find((r) => !r.outdoor)!;
  room.purposes = ['social', 'work'];
  f.objects = PARTS.map(([sprite, label, x, y, w, h, blocking]): FacilityObject => ({
    id: sprite, sprite, label, x: O + x, y: O + y, w, h, blocking, type: 'prop', roomId: room.id, floorId: f.floors[0].id,
    spots: / seat /.test(` ${label} `) ? [{ tile: { x: O + x, y: O + y + 1 }, facing: 'up', activities: ['observe', 'rest'] }] : [],
  }));
  return f;
}

function sim(brain?: Brain) {
  const w = createBlankWorld(9);
  w.facility = hall();
  return new Simulation(w, { fallback: new LocalBrain(9), brain: brain ?? new LocalBrain(9), now: () => '2026-12-15T00:00:00.000Z' });
}
const step = (s: Simulation, n: number, each?: (i: number) => void) => {
  for (let i = 0; i < n; i++) {
    s.tick();
    each?.(i);
  }
};

describe('Obsidian hall revisions', () => {
  it('closes the floor behind the backdrop, keeps the seats and gives the podium a speaking place', () => {
    const s = sim();
    const f = s.world.facility;
    const podium = f.objects.find((o) => o.label === 'Eye podium')!;
    // Behind the backdrop (where people vanished): closed. The hall floor and the seats' spots: open.
    expect(s.grid.isWalkable(O + 22, O + 6)).toBe(false);
    expect(s.grid.isWalkable(O + 22, O + 3)).toBe(false);
    expect(s.grid.isWalkable(O + 22, O + 30)).toBe(true);
    for (const o of f.objects.filter((x) => x.label?.includes('seat'))) expect(s.grid.isWalkable(o.spots[0].tile.x, o.spots[0].tile.y)).toBe(true);
    // The podium: a place behind it, facing the hall, and reachable.
    expect(podium.spots).toEqual([{ tile: { x: podium.x + 1, y: podium.y - 3 }, facing: 'down', activities: ['observe', 'work'] }]);
    expect(s.grid.findPath({ x: O + 22, y: O + 30 }, podium.spots[0].tile, { clearance: 0 })).not.toBeNull();
    // Nobody stands right behind the podium (its art would hide them), but its sides stay open.
    expect(s.grid.isWalkable(podium.x + 1, podium.y - 1)).toBe(false);
    expect(s.grid.isWalkable(podium.x + 1, podium.y - 2)).toBe(false);
    expect(s.grid.isWalkable(podium.x, podium.y - 2)).toBe(true);
    // The hall's door leads in through the double entrance; the facades either side are closed.
    const door = f.doors[0].tiles[0];
    expect(door).toEqual({ x: O + 21, y: O + 53 });
    expect(s.grid.findPath(door, { x: O + 22, y: O + 30 }, { clearance: 0 })).not.toBeNull();
    expect(s.grid.isWalkable(O + 19, O + 47)).toBe(false);
    expect(s.grid.isWalkable(O + 10, O + 48)).toBe(false);
    // The hall is a place to watch from; revising twice changes nothing.
    expect(f.rooms.find((r) => r.id === podium.roomId)!.purposes).toContain('observe');
    expect(reviseHall(f)).toBe(f);
  });

  it('moves anyone saved standing behind the art onto the hall floor', () => {
    const w = createBlankWorld(3);
    w.facility = hall();
    const s0 = new Simulation(w, { fallback: new LocalBrain(3), now: () => '2026-12-15T00:00:00.000Z' });
    const r = applyDirectorCommand(s0, { type: 'createCharacter', draft: { kind: 'subject', firstName: 'Aldric', lastName: 'Mourn' }, tile: { x: O + 22, y: O + 30 } }, true);
    const c = s0.character(r.createdId!)!;
    // As in the Director's saved map: Aldric was left behind the backdrop, from before the revision.
    c.position = { x: O + 32, y: O + 6 };
    const s1 = new Simulation(JSON.parse(JSON.stringify(s0.world)), { fallback: new LocalBrain(3), now: () => '2026-12-15T00:00:00.000Z' });
    const moved = s1.character(c.id)!.position;
    expect(s1.grid.isWalkable(moved.x, moved.y)).toBe(true);
  });
});

describe('experiments with places: an audience and a speaker', () => {
  function assembly(brain?: Brain) {
    const s = sim(brain);
    const f = s.world.facility;
    const room = f.rooms.find((r) => !r.outdoor)!;
    const podium = f.objects.find((o) => o.label === 'Eye podium')!;
    const seats = f.objects.filter((o) => o.label?.startsWith('West seat 1.')).slice(0, 4);
    const mk = (firstName: string, x: number, y: number) => applyDirectorCommand(s, { type: 'createCharacter', draft: { kind: 'subject', firstName, lastName: 'Test', autonomy: 'frozen', ai: { providerId: 'kimi', modelId: 'kimi-k3.1-pro-highspeed' } as never }, tile: { x, y } }, true).createdId!;
    const leader = mk('Aldric', O + 22, O + 20);
    const audience = ['Bram', 'Celia', 'Dorian', 'Edda'].map((n, i) => mk(n, O + 20 + i, O + 33));
    const r = applyDirectorCommand(s, {
      type: 'saveExperiment',
      experiment: {
        name: 'Passive Assembly',
        scenario: 'The leader speaks from the podium; the acolytes sit and listen.',
        roomId: room.id,
        durationMin: 90,
        participants: [
          { characterId: leader, role: 'Leader', providerId: 'kimi', modelId: 'kimi-k3.1-pro-highspeed', conduct: 'address', post: { tile: podium.spots[0].tile, facing: 'down', objectId: podium.id, spotIndex: 0, label: 'the podium' } },
          ...audience.map((id, i) => ({ characterId: id, role: 'Acolyte', providerId: 'kimi', modelId: 'kimi-k3.1-pro-highspeed', conduct: 'hold' as const, post: { tile: seats[i].spots[0].tile, facing: 'up' as const, objectId: seats[i].id, spotIndex: 0, label: seats[i].label } })),
        ],
      },
    }, true);
    expect(r.ok, r.error).toBe(true);
    return { s, id: r.createdId!, leader, audience, seats, podium };
  }

  it('starts everyone in their place, keeps the audience seated and silent, and the speaker addresses the room', () => {
    const { s, id, leader, audience, seats, podium } = assembly();
    expect(applyDirectorCommand(s, { type: 'startExperiment', id }, true).ok).toBe(true);
    const at = (cid: string) => s.runtime.get(cid)!.tile;
    expect(at(leader)).toEqual(podium.spots[0].tile);
    audience.forEach((a, i) => expect(at(a)).toEqual(seats[i].spots[0].tile));
    let paired = false;
    let away = 0;
    step(s, 700, () => {
      for (const a of audience) {
        const c = s.character(a)!;
        if (c.objective?.activity === 'socialize' || s.runtime.get(a)!.conversationId) paired = true;
        if (s.runtime.get(a)!.tile.y !== seats[0].spots[0].tile.y) away++;
      }
    });
    expect(paired).toBe(false);
    expect(away).toBe(0);
    // Seated: resting in their seat, facing the stage.
    for (const a of audience) expect(s.character(a)!.activity).toMatchObject({ kind: 'rest', facing: 'up' });
    // The speaker spoke, part after part, from the podium; everyone heard it.
    const speeches = s.world.incidents.filter((i) => i.summary.startsWith('Aldric Test addressed'));
    expect(speeches.length).toBeGreaterThanOrEqual(2);
    expect(speeches.every((i) => i.dialogue.every((l) => l.speakerId === leader))).toBe(true);
    expect(at(leader)).toEqual(podium.spots[0].tile);
    for (const a of audience) expect(s.world.memories.some((m) => m.characterId === a && m.tags.includes('address'))).toBe(true);
    // In the run's report: the speech is its dialogue.
    applyDirectorCommand(s, { type: 'endExperiment', id }, true);
    const run = s.world.experiments.find((e) => e.id === id)!.runs![0];
    expect(run.dialogue.length).toBeGreaterThan(2);
    expect(run.dialogue.every((l) => l.speakerId === leader)).toBe(true);
  });

  it('asks the speaker’s model for each part, carrying on from what was said', async () => {
    const asked: AddressContext[] = [];
    const brain: Brain = {
      decide: (ctx) => new LocalBrain(1).decide(ctx),
      converse: (ctx) => new LocalBrain(1).converse(ctx),
      address: async (ctx) => {
        asked.push(ctx);
        return { lines: [`Part ${ctx.part}, line one.`, `Part ${ctx.part}, line two.`], summary: `Part ${ctx.part}.`, source: 'ai', model: 'kimi-k3.1-pro-highspeed' };
      },
    };
    const { s, id, audience } = assembly(brain);
    applyDirectorCommand(s, { type: 'startExperiment', id }, true);
    for (let i = 0; i < 900; i++) {
      s.tick();
      if (i % 5 === 0) await Promise.resolve();
    }
    expect(asked.length).toBeGreaterThanOrEqual(2);
    expect(asked[0].part).toBe(1);
    expect(asked[0].audience.map((a) => a.id).sort()).toEqual([...audience].sort());
    expect(asked[0].scenario).toContain('Passive Assembly');
    expect(asked[1].earlier).toEqual(['Part 1, line one.', 'Part 1, line two.']);
    const lines = s.world.incidents.flatMap((i) => i.dialogue);
    expect(lines.some((l) => l.text === 'Part 2, line one.' && l.source === 'ai')).toBe(true);
  });
});
