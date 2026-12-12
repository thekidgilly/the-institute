import { describe, expect, it } from 'vitest';
import { CHARACTER_PRESETS } from '@institute/shared';
import { makeSim } from './helpers';

describe('thought bubbles and the character gallery', () => {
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

  it('offers a doctor and twenty-five others, and every one can join the facility', () => {
    expect(CHARACTER_PRESETS.length).toBe(26);
    expect(CHARACTER_PRESETS[0].draft.appearance?.clothing).toBe('lab-coat');
    expect(new Set(CHARACTER_PRESETS.map((p) => p.id)).size).toBe(26);
    const { sim } = makeSim();
    for (const p of CHARACTER_PRESETS) {
      const r = sim.apply({ type: 'createCharacter', draft: p.draft, roomId: 'cafeteria' });
      expect(r.ok, `${p.id}: ${r.error}`).toBe(true);
    }
  });
});
