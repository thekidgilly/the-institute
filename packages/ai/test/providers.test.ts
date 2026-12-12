/**
 * Real AI providers against mocked HTTP: request shapes, token accounting, structured replies,
 * the scheduler's limits, retries, timeouts and caps, and an engine run driven by a mocked model.
 */
import { describe, expect, it } from 'vitest';
import { AIScheduler, AnthropicAdapter, GeminiAdapter, LocalBrain, OpenAIAdapter, parseConversation, parseDecision, type ChatAdapter, type FetchLike, type UsageDelta } from '@institute/ai';
import { createSeedWorld, type DecisionContext } from '@institute/shared';
import { Simulation } from '@institute/sim';

type Call = { url: string; headers: Record<string, string>; body: Record<string, unknown> };
function mockFetch(reply: (call: Call, n: number) => { status?: number; json?: unknown }): { fetch: FetchLike; calls: Call[] } {
  const calls: Call[] = [];
  const fetch: FetchLike = async (url, init) => {
    const call = { url, headers: init.headers, body: JSON.parse(init.body) as Record<string, unknown> };
    calls.push(call);
    const r = reply(call, calls.length);
    const status = r.status ?? 200;
    return { ok: status < 300, status, json: async () => r.json, text: async () => JSON.stringify(r.json ?? {}) };
  };
  return { fetch, calls };
}

const DECISION = '{"activity":"read","reason":"Quiet time with a book","mood":"focused","say":"Do not disturb me."}';

describe('provider adapters', () => {
  it('Anthropic: messages API, key header, text and usage', async () => {
    const m = mockFetch(() => ({ json: { content: [{ type: 'text', text: DECISION }], usage: { input_tokens: 812, output_tokens: 41 } } }));
    const r = await new AnthropicAdapter('sk-test', m.fetch).call({ model: 'claude-haiku-5-5', system: 'S', user: 'U', maxTokens: 300, temperature: 0.5, json: true });
    expect(m.calls[0].url).toBe('https://api.anthropic.com/v1/messages');
    expect(m.calls[0].headers['x-api-key']).toBe('sk-test');
    expect(m.calls[0].body).toMatchObject({ model: 'claude-haiku-5-5', system: 'S', max_tokens: 300, messages: [{ role: 'user', content: 'U' }] });
    expect(r).toEqual({ text: DECISION, inputTokens: 812, outputTokens: 41 });
  });
  it('OpenAI and compatible endpoints: chat completions with JSON mode', async () => {
    const m = mockFetch(() => ({ json: { choices: [{ message: { content: DECISION } }], usage: { prompt_tokens: 500, completion_tokens: 30 } } }));
    await new OpenAIAdapter('openai', 'k', 'https://api.openai.com/v1', m.fetch, true).call({ model: 'gpt-5-mini', system: 'S', user: 'U', maxTokens: 300, temperature: 0.5, json: true });
    expect(m.calls[0].body).toMatchObject({ model: 'gpt-5-mini', max_completion_tokens: 300, response_format: { type: 'json_object' } });
    expect(m.calls[0].headers.authorization).toBe('Bearer k');
    const r = await new OpenAIAdapter('compatible', undefined, 'http://localhost:11434/v1/', m.fetch, false).call({ model: 'llama', system: 'S', user: 'U', maxTokens: 200, temperature: 0.7, json: true });
    expect(m.calls[1].url).toBe('http://localhost:11434/v1/chat/completions');
    expect(m.calls[1].body).toMatchObject({ max_tokens: 200, temperature: 0.7 });
    expect(m.calls[1].headers.authorization).toBeUndefined();
    expect(r.inputTokens).toBe(500);
  });
  it('Gemini: generateContent with a system instruction and JSON output', async () => {
    const m = mockFetch(() => ({ json: { candidates: [{ content: { parts: [{ text: DECISION }] } }], usageMetadata: { promptTokenCount: 600, candidatesTokenCount: 25 } } }));
    const r = await new GeminiAdapter('g', m.fetch).call({ model: 'gemini-2.5-flash', system: 'S', user: 'U', maxTokens: 300, temperature: 0.5, json: true });
    expect(m.calls[0].url).toContain('/models/gemini-2.5-flash:generateContent');
    expect(m.calls[0].headers['x-goog-api-key']).toBe('g');
    expect(m.calls[0].body).toMatchObject({ systemInstruction: { parts: [{ text: 'S' }] }, generationConfig: { responseMimeType: 'application/json' } });
    expect(r.outputTokens).toBe(25);
  });
});

const world = createSeedWorld(7);
const sim = new Simulation(world, { fallback: new LocalBrain(7) });
function ctxFor(first: string, patch: Partial<DecisionContext['self']['ai']> = {}): DecisionContext {
  const c = world.characters.find((x) => x.firstName === first)!;
  const ctx = sim.buildDecisionContext(c, 'idle');
  return { ...ctx, self: { ...ctx.self, ai: { ...ctx.self.ai, ...patch } } };
}

describe('structured replies', () => {
  it('reads a decision from a fenced reply and rejects disallowed activities', () => {
    const ctx = ctxFor('Walter');
    const d = parseDecision('Sure!\n```json\n' + DECISION + '\n```', ctx, 'm');
    expect(d).toMatchObject({ activity: 'read', source: 'ai', model: 'm', mood: 'focused', say: 'Do not disturb me.' });
    expect(() => parseDecision('{"activity":"teleport","reason":"x"}', ctx, 'm')).toThrow(/not allowed/);
    expect(() => parseDecision('no json here', ctx, 'm')).toThrow();
  });
  it('keeps only lines and facts from the two participants, and clamps relationship changes', () => {
    const a = world.characters[0];
    const b = world.characters[1];
    const p = (c: typeof a) => ({ self: sim.buildDecisionContext(c, 'idle').self, relationship: null, memories: [] });
    const ctx = { a: p(a), b: p(b), location: { areaId: 'x', areaName: 'X' }, time: { simMinutes: 0, label: '', block: 'work' as const }, maxLines: 4 };
    const text = JSON.stringify({
      lines: [{ speakerId: a.id, text: 'Hello.' }, { speakerId: 'ghost', text: 'Boo.' }, { speakerId: b.id, text: 'Hi.' }],
      summary: 'Greetings',
      aToB: { trust: 99 },
      shared: [{ fromId: a.id, toId: 'ghost', content: 'secret', importance: 5 }],
    });
    const r = parseConversation(text, ctx, 'm');
    expect(r.lines.map((l) => l.text)).toEqual(['Hello.', 'Hi.']);
    expect(r.aToB.trust).toBe(15);
    expect(r.shared).toEqual([]);
  });
});

function scheduler(adapter: ChatAdapter | null, limits: Partial<ConstructorParameters<typeof AIScheduler>[0]['limits']> = {}, extra: { spent?: number; sleeps?: number[] } = {}) {
  const usage: UsageDelta[] = [];
  const s = new AIScheduler({
    adapters: adapter ? { anthropic: adapter } : {},
    fallback: new LocalBrain(1),
    limits: { maxConcurrent: 2, requestsPerMinute: 30, perCharacterPerHour: 60, timeoutMs: 200, maxRetries: 2, spendCapUsd: 5, ...limits },
    pricing: () => ({ input: 1, output: 5 }),
    defaultModel: () => 'claude-haiku-5-5',
    spent: () => extra.spent ?? 0,
    onUsage: (u) => usage.push(u),
    sleep: async (ms) => void extra.sleeps?.push(ms),
  });
  return { s, usage };
}
const anth = (fetch: FetchLike) => new AnthropicAdapter('k', fetch);
const ok = { json: { content: [{ type: 'text', text: DECISION }], usage: { input_tokens: 1000, output_tokens: 200 } } };

describe('AI scheduler', () => {
  it('sends a character to its model and accounts tokens and cost', async () => {
    const m = mockFetch(() => ok);
    const { s, usage } = scheduler(anth(m.fetch));
    const d = await s.decide(ctxFor('Walter', { providerId: 'anthropic', modelId: 'claude-haiku-5-5', decisionFrequency: 'high' }));
    expect(d).toMatchObject({ activity: 'read', source: 'ai', model: 'claude-haiku-5-5' });
    expect(usage[0]).toMatchObject({ ok: true, inputTokens: 1000, outputTokens: 200 });
    expect(usage[0].costUsd).toBeCloseTo((1000 * 1 + 200 * 5) / 1e6, 10);
  });
  it('retries rate limits and server errors, then succeeds', async () => {
    const sleeps: number[] = [];
    const m = mockFetch((_c, n) => (n === 1 ? { status: 429 } : n === 2 ? { status: 503 } : ok));
    const { s } = scheduler(anth(m.fetch), {}, { sleeps });
    const d = await s.decide(ctxFor('Walter', { providerId: 'anthropic', decisionFrequency: 'high' }));
    expect(d.source).toBe('ai');
    expect(m.calls.length).toBe(3);
    expect(sleeps.length).toBe(2);
  });
  it('does not retry a bad key, and rejects so the engine falls back', async () => {
    const m = mockFetch(() => ({ status: 401, json: { error: 'invalid x-api-key' } }));
    const { s, usage } = scheduler(anth(m.fetch));
    await expect(s.decide(ctxFor('Walter', { providerId: 'anthropic', decisionFrequency: 'high' }))).rejects.toThrow(/401/);
    expect(m.calls.length).toBe(1);
    expect(usage[0].ok).toBe(false);
    expect(s.recentErrors[0].message).toMatch(/401/);
  });
  it('times out slow providers', async () => {
    const slow: ChatAdapter = { providerId: 'anthropic', call: (req) => new Promise((_r, rej) => req.signal?.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })))) };
    const { s } = scheduler(slow, { timeoutMs: 30, maxRetries: 0 });
    await expect(s.decide(ctxFor('Walter', { providerId: 'anthropic', decisionFrequency: 'high' }))).rejects.toThrow();
  });
  it('answers locally, at once, when the provider is not configured, over the spending cap or over the rate limit', () => {
    const none = scheduler(null).s.decide(ctxFor('Walter', { providerId: 'anthropic', decisionFrequency: 'high' }));
    expect(none).not.toBeInstanceOf(Promise);
    expect((none as { reason: string; source: string }).reason).toMatch(/not configured/);
    const capped = scheduler(anth(mockFetch(() => ok).fetch), {}, { spent: 9 }).s.decide(ctxFor('Walter', { providerId: 'anthropic', decisionFrequency: 'high' }));
    expect((capped as { reason: string }).reason).toMatch(/spending cap/);
    const { s } = scheduler(anth(mockFetch(() => ok).fetch), { requestsPerMinute: 1 });
    const first = s.decide(ctxFor('Walter', { providerId: 'anthropic', decisionFrequency: 'high' }));
    expect(first).toBeInstanceOf(Promise);
    const second = s.decide(ctxFor('Walter', { providerId: 'anthropic', decisionFrequency: 'high' }));
    expect((second as { reason: string }).reason).toMatch(/rate limit/);
  });
  it('asks the model for one decision in three at low frequency', () => {
    const { s } = scheduler(anth(mockFetch(() => ok).fetch));
    const ctx = ctxFor('Walter', { providerId: 'anthropic', decisionFrequency: 'low' });
    const out = [1, 2, 3, 4, 5, 6].map(() => s.decide(ctx));
    expect(out.filter((d) => d instanceof Promise).length).toBe(2);
  });
});

describe('engine with a mocked model', () => {
  it('characters on a real provider act on model decisions; local ones stay local', async () => {
    const m = mockFetch(() => ok);
    const { s, usage } = scheduler(anth(m.fetch));
    const w = createSeedWorld(7);
    const engine = new Simulation(w, { fallback: new LocalBrain(7), brain: s, now: () => '2026-12-12T00:00:00.000Z' });
    for (let i = 0; i < 1500; i++) {
      engine.tick();
      if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    const ai = w.characters.filter((c) => c.ai.providerId === 'anthropic');
    expect(ai.some((c) => c.decisions.some((d) => d.source === 'ai' && d.accepted))).toBe(true);
    const local = w.characters.filter((c) => c.ai.providerId === 'local');
    for (const c of local) expect(c.decisions.some((d) => d.source === 'ai')).toBe(false);
    expect(usage.length).toBeGreaterThan(0);
  });
});
