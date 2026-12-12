import { describe, expect, it } from 'vitest';
import { createSeedWorld } from '@institute/shared';
import { Simulation } from '@institute/sim';
import { LocalBrain } from '@institute/ai';
import { openDatabase, migrate } from '../src/db/database';
import { WorldRepository } from '../src/db/worldRepository';

describe('database', () => {
  it('migrations are idempotent', () => {
    const db = openDatabase(':memory:');
    expect(migrate(db)).toEqual([]);
  });

  it('saves and reloads a running world with characters, memories and incidents', () => {
    const db = openDatabase(':memory:');
    const repo = new WorldRepository(db);
    expect(repo.load()).toBeNull();
    const brain = new LocalBrain(3);
    const sim = new Simulation(createSeedWorld(3), { brain, fallback: brain });
    for (let i = 0; i < 2000; i++) sim.tick();
    sim.apply({ type: 'triggerEvent', kind: 'alarm', roomId: 'cafeteria' });
    repo.save(sim.snapshot());
    const loaded = repo.load()!;
    expect(loaded.clock.step).toBe(sim.world.clock.step);
    expect(loaded.characters.map((c) => c.id).sort()).toEqual(sim.world.characters.map((c) => c.id).sort());
    expect(loaded.memories.length).toBe(sim.world.memories.length);
    expect(loaded.relationships.length).toBe(sim.world.relationships.length);
    expect(loaded.incidents.length).toBe(sim.world.incidents.length);
    expect(loaded.activeEvents.length).toBe(sim.world.activeEvents.length);
    // A reloaded world keeps running.
    const savedStep = loaded.clock.step;
    const sim2 = new Simulation(loaded, { brain, fallback: brain });
    for (let i = 0; i < 200; i++) sim2.tick();
    expect(sim2.world.clock.step).toBeGreaterThan(savedStep);
  });

  it('saving twice does not duplicate incidents', () => {
    const db = openDatabase(':memory:');
    const repo = new WorldRepository(db);
    const brain = new LocalBrain(3);
    const sim = new Simulation(createSeedWorld(3), { brain, fallback: brain });
    for (let i = 0; i < 1000; i++) sim.tick();
    repo.save(sim.snapshot());
    repo.save(sim.snapshot());
    expect(repo.load()!.incidents.length).toBe(sim.world.incidents.length);
  });
});
