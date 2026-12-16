/**
 * Speeches to a room: the prompt carries the speaker's mission, the audience and what was said
 * before; replies are read safely; the scheduler sends them to the speaker's model and falls back
 * to the local words; the local words fit the speaker and don't repeat.
 */
import { describe, expect, it } from 'vitest';
import { addressPrompt, AIScheduler, AnthropicAdapter, LocalBrain, localAddress, localThought, parseAddress, type FetchLike } from '@institute/ai';
import { createSeedWorld, type AddressContext } from '@institute/shared';
import { Simulation } from '@institute/sim';

const world = createSeedWorld(5);
const sim = new Simulation(world, { fallback: new LocalBrain(5) });
function ctx(patch: Partial<AddressContext> = {}, instructions = 'You are the High Priest. Preach obedience to the eye.'): AddressContext {
  const [a, b, c] = world.characters;
  const self = sim.buildDecisionContext(a, 'idle').self;
  return {
    speaker: { self: { ...self, occupation: 'High Priest', ai: { ...self.ai, customInstructions: instructions } }, relationship: null, memories: [] },
    audience: [b, c].map((x) => ({ id: x.id, name: `${x.firstName} ${x.lastName}`, occupation: x.occupation, relationship: null })),
    location: { areaId: 'hall', areaName: 'Obsidian Assembly Hall' },
    time: { simMinutes: 600, label: 'Day 1, 10:00', block: 'work' },
    scenario: 'You are taking part in "Passive Assembly".',
    part: 1,
    earlier: [],
    maxLines: 5,
    ...patch,
  };
}

describe('speech to a room', () => {
  it('asks for the next part in the speaker’s voice, with their mission, the audience and what came before', () => {
    const p = addressPrompt(ctx({ part: 2, earlier: ['Be still, all of you.'] }));
    expect(p.system).toContain('Preach obedience to the eye');
    expect(p.system).toContain('never repeat');
    expect(p.user).toContain('Obsidian Assembly Hall');
    expect(p.user).toContain(world.characters[1].firstName);
    expect(p.user).toContain('- Be still, all of you.');
    expect(p.user).toContain('Part 2.');
    expect(addressPrompt(ctx()).user).toContain('This is the opening of your address.');
  });

  it('reads a reply: lines in order, trimmed and capped; nothing usable is an error', () => {
    const r = parseAddress('```json\n{"lines":["  Be still.  ","Look to me.","","One.","Two.","Three.","Four."],"summary":"Opened the rite.","mood":"focused"}\n```', ctx(), 'kimi-k3.1-pro-highspeed');
    expect(r).toMatchObject({ lines: ['Be still.', 'Look to me.', 'One.', 'Two.', 'Three.'], summary: 'Opened the rite.', mood: 'focused', source: 'ai', model: 'kimi-k3.1-pro-highspeed' });
    expect(() => parseAddress('{"lines":[]}', ctx(), 'm')).toThrow();
    expect(() => parseAddress('no', ctx(), 'm')).toThrow();
  });

  it('local words suit the speaker, open the first part and do not repeat what was said', () => {
    const first = localAddress(ctx());
    expect(first.source).toBe('local');
    expect(first.lines.length).toBeGreaterThanOrEqual(2);
    const second = localAddress(ctx({ part: 2, earlier: first.lines }));
    expect(second.lines.some((l) => first.lines.includes(l))).toBe(false);
    const lc = ctx({}, 'You are a professor giving a lecture.');
    lc.speaker.self = { ...lc.speaker.self, occupation: 'Professor' };
    const lecture = localAddress(lc);
    expect(lecture.lines.join(' ')).not.toEqual(first.lines.join(' '));
    expect(new LocalBrain(5).address(ctx()).lines).toEqual(localAddress(ctx(), 5).lines);
  });

  it('listeners think about the speech, not about a minute to themselves', () => {
    const base = { id: 'c1', name: 'Theo Quill', kind: 'subject' as const, mood: 'calm', stress: 10, needs: { hunger: 80, energy: 80, social: 80, focus: 80, comfort: 80 }, personality: { confidence: 50, curiosity: 50, introversion: 50, sociability: 50, empathy: 50, humor: 50, competitiveness: 50, riskTolerance: 50, decisionTendencies: '' }, activity: 'Resting in West seat 1.7', room: 'Hall', nearby: [] };
    const heard = Array.from({ length: 40 }, (_, i) => localThought({ ...base, hearing: 'Aldric Vane', simMinutes: i * 7 } as never));
    expect(heard.some((t) => /Aldric|Listen|Remember|Hear it out|believe/.test(t ?? ''))).toBe(true);
    expect(heard).not.toContain('Just a minute to myself.');
    expect(heard.some((t) => t?.includes('Vane'))).toBe(false);
  });

  it('the scheduler sends it to the speaker’s model, and falls back to local words when it can’t', async () => {
    const calls: Record<string, unknown>[] = [];
    const fetch: FetchLike = async (_url, init) => {
      calls.push(JSON.parse(init.body));
      const text = JSON.stringify({ lines: ['Hear me.', 'You were chosen.'], summary: 'Opened.' });
      return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text }], usage: { input_tokens: 900, output_tokens: 60 } }), text: async () => '' };
    };
    const mk = (adapters: Record<string, AnthropicAdapter>) =>
      new AIScheduler({
        adapters,
        fallback: new LocalBrain(1),
        limits: { maxConcurrent: 2, requestsPerMinute: 30, perCharacterPerHour: 60, timeoutMs: 500, maxRetries: 0, spendCapUsd: 5 },
        pricing: () => ({ input: 1, output: 5 }),
        defaultModel: () => 'claude-haiku-5-5',
        spent: () => 0,
      });
    const c = ctx();
    c.speaker.self.ai = { ...c.speaker.self.ai, providerId: 'anthropic', modelId: 'claude-haiku-5-5' };
    const r = await mk({ anthropic: new AnthropicAdapter('k', fetch) }).address(c);
    expect(r).toMatchObject({ lines: ['Hear me.', 'You were chosen.'], source: 'ai', model: 'claude-haiku-5-5' });
    expect(String(calls[0].system)).toContain('address');
    expect(calls[0].max_tokens).toBe(600);
    // No adapter for the provider: the local words, at once.
    const local = await mk({}).address(c);
    expect(local.source).toBe('local');
  });
});
