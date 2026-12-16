/**
 * Kimi: the OpenAI-format request without a temperature, the relay adapter used by the phone app,
 * and the automatic tier (Pro when the Director is working with someone, Highspeed otherwise).
 */
import { describe, expect, it } from 'vitest';
import { AIScheduler, KIMI, LocalBrain, OpenAIAdapter, RelayAdapter, type ChatAdapter, type ChatRequest, type FetchLike } from '@institute/ai';
import { createSeedWorld, type DecisionContext } from '@institute/shared';
import { Simulation } from '@institute/sim';

const DECISION = '{"activity":"read","reason":"Quiet time","mood":"focused","say":""}';

function ctxFor(first: string, trigger: DecisionContext['trigger'] = 'idle'): DecisionContext {
  const sim = new Simulation(createSeedWorld(), { fallback: new LocalBrain(1) });
  const c = sim.world.characters.find((x) => x.firstName === first)!;
  c.ai = { ...c.ai, providerId: 'kimi', modelId: 'auto', decisionFrequency: 'high' };
  c.autonomy = 'autonomous';
  return sim.buildDecisionContext(c, trigger);
}

function recorder(): { adapter: ChatAdapter; models: string[] } {
  const models: string[] = [];
  return {
    models,
    adapter: {
      providerId: 'kimi',
      async call(req: ChatRequest) {
        models.push(req.model);
        return { text: DECISION, inputTokens: 10, outputTokens: 5 };
      },
    },
  };
}

function scheduler(adapter: ChatAdapter, focused: Set<string>) {
  return new AIScheduler({
    adapters: { kimi: adapter },
    fallback: new LocalBrain(1),
    limits: { maxConcurrent: 2, requestsPerMinute: 100, perCharacterPerHour: 100, timeoutMs: 500, maxRetries: 0, spendCapUsd: 5 },
    pricing: () => ({ input: 0, output: 0 }),
    defaultModel: () => KIMI.ambient,
    tierModels: () => ({ focus: KIMI.focus, ambient: KIMI.ambient }),
    isFocused: (id) => focused.has(id),
    spent: () => 0,
  });
}

describe('Kimi', () => {
  it('sends the OpenAI format to api.moonshot.ai without a temperature', async () => {
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    const fetch: FetchLike = async (url, init) => {
      calls.push({ url, body: JSON.parse(init.body) });
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: DECISION } }], usage: { prompt_tokens: 9, completion_tokens: 4 } }), text: async () => '' };
    };
    const r = await new OpenAIAdapter('kimi', 'k', KIMI.baseUrl, fetch, false, false).call({ model: KIMI.ambient, system: 'S', user: 'U', maxTokens: 300, temperature: 0.8, json: true });
    expect(calls[0].url).toBe('https://api.moonshot.ai/v1/chat/completions');
    expect(calls[0].body.temperature).toBeUndefined();
    expect(calls[0].body).toMatchObject({ model: 'kimi-k3.1-pro-highspeed', max_tokens: 300, response_format: { type: 'json_object' } });
    expect(r.inputTokens).toBe(9);
  });

  it('relays through the Supabase function with the sign-in token, and refuses when signed out', async () => {
    const calls: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = [];
    const fetch: FetchLike = async (url, init) => {
      calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
      return { ok: true, status: 200, json: async () => ({ text: DECISION, inputTokens: 3, outputTokens: 2 }), text: async () => '' };
    };
    const relay = new RelayAdapter('kimi', 'https://x.supabase.co/functions/v1/kimi-chat', async () => ({ authorization: 'Bearer jwt' }), fetch);
    const r = await relay.call({ model: KIMI.focus, system: 'S', user: 'U', maxTokens: 100, temperature: 0.5, json: true });
    expect(calls[0].headers.authorization).toBe('Bearer jwt');
    expect(calls[0].body).toMatchObject({ provider: 'kimi', model: 'kimi-k3.1-pro', maxTokens: 100 });
    expect(r.text).toBe(DECISION);
    // The app's characters ask for answers without Kimi's long thinking pass.
    const quick = new RelayAdapter('kimi', 'u', async () => ({ authorization: 'Bearer jwt' }), fetch, { thinking: false });
    await quick.call({ model: KIMI.focus, system: 'S', user: 'U', maxTokens: 100, temperature: 0.5, json: true });
    expect(calls[1].body).toMatchObject({ thinking: false, model: 'kimi-k3.1-pro' });
    const out = new RelayAdapter('kimi', 'u', async () => null, fetch);
    await expect(out.call({ model: KIMI.focus, system: '', user: 'U', maxTokens: 1, temperature: 0, json: false })).rejects.toThrow(/Not signed in/);
  });

  it('uses Highspeed for everyday behaviour and Pro when the Director is working with the character', async () => {
    const rec = recorder();
    const focused = new Set<string>();
    const s = scheduler(rec.adapter, focused);
    const idle = ctxFor('Walter');
    await s.decide(idle);
    expect(rec.models.at(-1)).toBe(KIMI.ambient);
    focused.add(idle.self.id);
    await s.decide(idle);
    expect(rec.models.at(-1)).toBe(KIMI.focus);
    focused.clear();
    await s.decide(ctxFor('Walter', 'objective'));
    expect(rec.models.at(-1)).toBe(KIMI.focus);
  });

  it('keeps a model the Director picked by hand', async () => {
    const rec = recorder();
    const s = scheduler(rec.adapter, new Set());
    const ctx = ctxFor('Walter');
    ctx.self.ai = { ...ctx.self.ai, modelId: 'kimi-k3' };
    await s.decide(ctx);
    expect(rec.models.at(-1)).toBe('kimi-k3');
  });
});
