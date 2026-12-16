/**
 * The experiment document: written from a finished run's evidence, kept on the run, and safe
 * (only quotes that were really said, every participant assessed, a plain version offline).
 */
import { describe, expect, it } from 'vitest';
import { LocalBrain } from '@institute/ai';
import { createSeedWorld } from '@institute/shared';
import { applyDirectorCommand, Simulation } from '@institute/sim';
import { checkDocument, plainDocument, reportInput, writeDocument } from '../src/proctor/report';

function finishedRun() {
  const sim = new Simulation(createSeedWorld(7), { fallback: new LocalBrain(7), brain: new LocalBrain(7), now: () => '2026-12-15T00:00:00.000Z' });
  const ids = ['Walter', 'June', 'Raymond'].map((n) => sim.world.characters.find((c) => c.firstName === n)!.id);
  const r = applyDirectorCommand(sim, { type: 'saveExperiment', experiment: { name: 'Split', description: 'Three agree a split.', successCriteria: 'All three agree out loud.', roomId: 'cafeteria', durationMin: 60, participants: ids.map((characterId) => ({ characterId, role: 'Claimant', providerId: 'local', modelId: 'local' })) } }, true);
  const id = r.createdId!;
  applyDirectorCommand(sim, { type: 'startExperiment', id }, true);
  for (let i = 0; i < 2000 && sim.world.experiments[0].status === 'running'; i++) sim.tick();
  const ex = sim.world.experiments.find((e) => e.id === id)!;
  return { sim, ex, run: ex.runs![0], ids };
}

describe('experiment report document', () => {
  it('reads the run: who took part, what was said and what changed', () => {
    const { sim, ex, run } = finishedRun();
    expect(run.status).toBe('completed');
    const input = reportInput(sim.world as never, ex, run);
    expect(input.experiment).toMatchObject({ title: 'Split', room: sim.room('cafeteria')!.name, successCriteria: 'All three agree out loud.' });
    expect(input.participants.map((p) => p.role)).toEqual(['Claimant', 'Claimant', 'Claimant']);
    expect(input.dialogue.length).toBe(run.dialogue.length);
    expect(input.dialogue.length).toBeGreaterThan(0);
  });

  it('keeps only quotes that were really said, and assesses everyone', () => {
    const { sim, ex, run, ids } = finishedRun();
    const input = reportInput(sim.world as never, ex, run);
    const real = input.dialogue[0];
    const doc = checkDocument(
      {
        verdict: 'partly',
        verdictNote: 'Close.',
        summary: 'S',
        overview: 'O',
        findings: [{ title: 'T', detail: 'D' }, { title: '', detail: 'no title' }],
        highlights: [{ speakerId: real.speakerId, quote: `“${real.text}”`, note: 'real' }, { speakerId: ids[0], quote: 'I never said anything like this at all.', note: 'made up' }],
        participants: [{ id: ids[0], assessment: 'Led.' }],
        turningPoints: ['A'],
        recommendations: ['R'],
      },
      input,
      'kimi-k3.1-pro-highspeed',
    );
    expect(doc.by).toBe('ai');
    expect(doc.verdict).toBe('partly');
    expect(doc.highlights.map((h) => h.note)).toEqual(['real']);
    expect(doc.highlights[0].speaker).toBe(real.speaker);
    expect(doc.findings).toEqual([{ title: 'T', detail: 'D' }]);
    expect(doc.participants.length).toBe(3);
    expect(doc.participants[0].assessment).toBe('Led.');
    expect(doc.participants[1].assessment.length).toBeGreaterThan(0);
    // An unknown verdict falls back to the evidence.
    expect(checkDocument({ verdict: 'great' }, input).verdict).toBe(plainDocument(input).verdict);
  });

  it('writes a plain document offline or when Kimi fails, and keeps it on the run', async () => {
    const { sim, ex, run } = finishedRun();
    const input = reportInput(sim.world as never, ex, run);
    const offline = await writeDocument(input, null);
    expect(offline.by).toBe('built-in');
    expect(offline.summary).toContain('Split');
    expect(offline.participants.length).toBe(3);
    const failed = await writeDocument(input, async () => {
      throw new Error('HTTP 503');
    });
    expect(failed.by).toBe('built-in');
    const ai = await writeDocument(input, async () => ({ text: JSON.stringify({ verdict: 'met', verdictNote: 'All agreed.', summary: 'Sum', overview: 'Ov', findings: [], highlights: [], participants: [], turningPoints: [], recommendations: [] }) }));
    expect(ai).toMatchObject({ by: 'ai', verdict: 'met', summary: 'Sum' });
    const r = applyDirectorCommand(sim, { type: 'setRunDocument', id: ex.id, runNumber: run.runNumber, document: ai }, true);
    expect(r.ok).toBe(true);
    expect(sim.world.experiments.find((e) => e.id === ex.id)!.runs![0].document?.summary).toBe('Sum');
    expect(applyDirectorCommand(sim, { type: 'setRunDocument', id: ex.id, runNumber: 9, document: ai }, true).ok).toBe(false);
  });
});
