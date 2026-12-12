import { describe, expect, it } from 'vitest';
import { makeSim } from './helpers';

describe("the Head Doctor's streaming desk", () => {
  it('sends him to his own chair when he works in the Director\'s Command', () => {
    const { sim } = makeSim();
    const hd = sim.world.characters.find((c) => c.kind === 'director')!;
    const desk = sim.world.facility.objects.find((o) => o.type === 'stream-desk')!;
    expect(desk.roomId).toBe('command');
    expect(sim.apply({ type: 'overrideActivity', id: hd.id, activity: 'work', roomId: 'command' }).ok).toBe(true);
    for (let i = 0; i < 80; i++) sim.tick();
    expect(sim.runtime.get(hd.id)!.tile).toEqual(desk.spots[0].tile);
  });

  it('keeps everyone else out of his chair', () => {
    const { sim } = makeSim();
    const others = sim.world.characters.filter((c) => c.kind !== 'director' && c.status === 'active').slice(0, 3);
    for (const c of others) sim.apply({ type: 'teleport', id: c.id, roomId: 'command' });
    for (const c of others) sim.apply({ type: 'setRoomAccess', roomId: 'command', accessLevel: 0 });
    for (const c of others) sim.apply({ type: 'overrideActivity', id: c.id, activity: 'work', roomId: 'command' });
    for (let i = 0; i < 80; i++) sim.tick();
    const seat = sim.world.facility.objects.find((o) => o.type === 'stream-desk')!.spots[0].tile;
    for (const c of others) expect(sim.runtime.get(c.id)!.tile).not.toEqual(seat);
  });
});
