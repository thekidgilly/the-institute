import { LocalBrain } from '@institute/ai';
import { createSeedWorld, type Brain } from '@institute/shared';
import { Simulation, type SimEvent } from '@institute/sim';

export function makeSim(opts: { brain?: Brain; events?: SimEvent[] } = {}) {
  const local = new LocalBrain(7);
  const events = opts.events ?? [];
  const sim = new Simulation(createSeedWorld(7), {
    fallback: local,
    brain: opts.brain ?? local,
    now: () => '2026-12-12T00:00:00.000Z',
    onEvent: (e) => events.push(e),
  });
  return { sim, events };
}

export function byName(sim: Simulation, first: string) {
  const c = sim.world.characters.find((x) => x.firstName === first);
  if (!c) throw new Error(`No character ${first}`);
  return c;
}

export function run(sim: Simulation, steps: number, each?: () => void) {
  for (let i = 0; i < steps; i++) {
    sim.tick();
    each?.();
  }
}
