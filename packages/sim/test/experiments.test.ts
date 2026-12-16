import { describe, expect, it } from 'vitest';
import { byName, makeSim, run } from './helpers';

function setup(templateId: string, names: string[], roomId?: string) {
  const { sim } = makeSim();
  const ids = names.map((n) => byName(sim, n).id);
  const r = sim.apply({ type: 'saveExperiment', experiment: { templateId, participants: ids.map((characterId) => ({ characterId, role: '', providerId: 'openai', modelId: 'gpt-5-mini' })), ...(roomId ? { roomId } : {}) } });
  expect(r.ok, r.error).toBe(true);
  return { sim, id: r.createdId!, ids };
}

describe('experiment engine', () => {
  it('runs The Stranger end to end: model per participant, linked incidents, report, restore', () => {
    const { sim, id, ids } = setup('tpl-stranger', ['Walter', 'June']);
    const before = ids.map((i) => ({ ...sim.character(i)!.ai }));
    const s = sim.apply({ type: 'startExperiment', id });
    expect(s.ok, s.error).toBe(true);
    const ex = sim.world.experiments.find((e) => e.id === id)!;
    expect(ex.status).toBe('running');
    // Familiarity reset and the run's model in use.
    expect(sim.relationship(ids[0], ids[1])?.familiarity ?? 0).toBe(0);
    expect(sim.character(ids[0])!.ai.modelId).toBe('gpt-5-mini');
    run(sim, (ex.durationMin + 2) * 10);
    expect(ex.status).toBe('completed');
    const r = ex.runs![0];
    expect(r.runNumber).toBe(1);
    expect(r.participants[0].modelId).toBe('gpt-5-mini');
    expect(r.metrics.incidents).toBeGreaterThan(0);
    expect(r.report).toMatch(/# The Stranger — run 1/);
    expect(r.report).toMatch(/## Measures/);
    expect(sim.world.incidents.some((i) => i.experimentId === id)).toBe(true);
    expect(sim.world.experimentEvents.some((e) => e.experimentId === id && e.kind === 'start')).toBe(true);
    // Everything put back.
    ids.forEach((i, k) => expect(sim.character(i)!.ai).toEqual(before[k]));
    expect(ex.restore).toBeUndefined();
  });

  it('pauses (freezes participants), resumes, restarts as a new run', () => {
    const { sim, id, ids } = setup('tpl-conflicting-records', ['Walter', 'June']);
    expect(sim.apply({ type: 'startExperiment', id }).ok).toBe(true);
    expect(sim.world.memories.filter((m) => m.experimentId === id && m.epistemic === 'told').length).toBe(2);
    run(sim, 30);
    expect(sim.apply({ type: 'pauseExperiment', id }).ok).toBe(true);
    expect(ids.every((i) => sim.character(i)!.autonomy === 'frozen')).toBe(true);
    expect(sim.apply({ type: 'resumeExperiment', id }).ok).toBe(true);
    expect(ids.every((i) => sim.character(i)!.autonomy !== 'frozen')).toBe(true);
    expect(sim.apply({ type: 'restartExperiment', id }).ok).toBe(true);
    const ex = sim.world.experiments.find((e) => e.id === id)!;
    expect(ex.runNumber).toBe(2);
    expect(ex.runs![0].status).toBe('aborted');
    expect(sim.apply({ type: 'endExperiment', id }).ok).toBe(true);
    expect(ex.runs!.length).toBe(2);
  });

  it('creates a doppelgänger for the run and removes it afterwards', () => {
    const { sim, id } = setup('tpl-doppelganger', ['Walter']);
    const n = sim.world.characters.length;
    expect(sim.apply({ type: 'startExperiment', id }).ok).toBe(true);
    expect(sim.world.characters.length).toBe(n + 1);
    expect(sim.world.characters.some((c) => c.subjectNumber.endsWith('-D'))).toBe(true);
    run(sim, 50);
    expect(sim.apply({ type: 'endExperiment', id }).ok).toBe(true);
    expect(sim.world.characters.length).toBe(n);
  });

  it('refuses bad set-ups with clear errors', () => {
    const { sim, id } = setup('tpl-stranger', ['Walter']);
    expect(sim.apply({ type: 'startExperiment', id }).error).toMatch(/needs 2 participants/);
    const other = setup('tpl-stranger', ['Walter', 'June']);
    expect(other.sim.apply({ type: 'startExperiment', id: other.id }).ok).toBe(true);
    expect(other.sim.apply({ type: 'saveExperiment', experiment: { id: other.id, name: 'x' } }).error).toMatch(/End the run/);
    expect(other.sim.apply({ type: 'deleteTemplate', id: 'tpl-stranger' }).error).toMatch(/Built-in/);
  });
  it('keeps a run’s own housekeeping out of the log and memories; an odd one out joins a pair', () => {
    const { sim } = makeSim();
    const names = ['Walter', 'June', 'Raymond', 'Ingrid', 'Frank'];
    const r = sim.apply({ type: 'saveExperiment', experiment: { name: 'Five', roomId: 'cafeteria', durationMin: 90, participants: names.map((n) => ({ characterId: byName(sim, n).id, role: '', providerId: 'local', modelId: 'local' })) } });
    expect(r.ok, r.error).toBe(true);
    const id = r.createdId!;
    const s = sim.apply({ type: 'startExperiment', id });
    expect(s.ok, s.error).toBe(true);
    const fifth = byName(sim, 'Frank');
    let sought = false;
    run(sim, 900, () => {
      if (fifth.objective?.issuedBy === 'experiment' && fifth.objective.activity === 'socialize') sought = true;
    });
    expect(sought).toBe(true);
    expect(sim.world.incidents.filter((i) => i.summary.includes('completed the objective')).length).toBe(0);
    expect(sim.world.memories.some((m) => m.content.startsWith('Carried out the order'))).toBe(false);
  });
});
