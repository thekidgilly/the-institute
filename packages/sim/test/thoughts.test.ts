import { describe, expect, it } from 'vitest';
import { makeSim } from './helpers';

describe('thought bubbles', () => {
  it('people in a running experiment think, and the frame carries it', () => {
    const { sim } = makeSim();
    const subjects = sim.world.characters.filter((c) => c.kind === 'subject' && c.status === 'active').slice(0, 2);
    const created = sim.apply({ type: 'saveExperiment', experiment: { templateId: sim.world.templates[0].id, roomId: 'interview', participants: subjects.map((c) => ({ characterId: c.id, role: '', providerId: 'local', modelId: 'local' })) } });
    expect(created.ok).toBe(true);
    expect(sim.apply({ type: 'startExperiment', id: created.createdId! }).ok).toBe(true);
    let thoughts = 0;
    for (let i = 0; i < 400; i++) {
      sim.tick();
      const f = sim.frame(1);
      for (const c of f.characters) if (c.experimentId && c.thought) thoughts++;
    }
    expect(thoughts).toBeGreaterThan(0);
    const f = sim.frame(1);
    expect(f.characters.filter((c) => c.experimentId === created.createdId).length).toBe(2);
  });
});
