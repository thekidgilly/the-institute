/**
 * Provider catalogue and the AI scheduler wiring. Only a "configured" flag and model names reach
 * the browser; keys stay in this process.
 *
 * Prices are estimates in US dollars per million tokens, used for the spending cap and the cost
 * readout. Override them with AI_PRICING, e.g. {"claude-haiku-5-5":[1,5]}, and the model lists with
 * ANTHROPIC_MODELS, OPENAI_MODELS, GEMINI_MODELS (comma-separated ids).
 */
import { AIScheduler, AnthropicAdapter, GeminiAdapter, KIMI, OpenAIAdapter, type ChatAdapter, type FetchLike, type UsageDelta } from '@institute/ai';
import type { AIProvider, Brain } from '@institute/shared';
import type { ServerConfig } from './config';

const DEFAULT_MODELS: Record<string, [string, string][]> = {
  anthropic: [
    ['claude-haiku-5-5', 'Claude Haiku 5.5'],
    ['claude-sonnet-5-5', 'Claude Sonnet 5.5'],
    ['claude-opus-5-5', 'Claude Opus 5.5'],
  ],
  openai: [
    ['gpt-5-mini', 'GPT-5 mini'],
    ['gpt-5', 'GPT-5'],
  ],
  gemini: [
    ['gemini-2.5-flash', 'Gemini 2.5 Flash'],
    ['gemini-2.5-pro', 'Gemini 2.5 Pro'],
  ],
  kimi: KIMI.models,
};

const DEFAULT_PRICES: Record<string, [number, number]> = {
  'claude-haiku-5-5': [1, 5],
  'claude-sonnet-5-5': [3, 15],
  'claude-opus-5-5': [5, 25],
  'gpt-5-mini': [0.25, 2],
  'gpt-5': [1.25, 10],
  'gemini-2.5-flash': [0.3, 2.5],
  'gemini-2.5-pro': [1.25, 10],
};

function prices(env: NodeJS.ProcessEnv): Record<string, [number, number]> {
  try {
    return { ...DEFAULT_PRICES, ...(env.AI_PRICING ? (JSON.parse(env.AI_PRICING) as Record<string, [number, number]>) : {}) };
  } catch {
    return DEFAULT_PRICES;
  }
}

function modelList(providerId: string, env: NodeJS.ProcessEnv): [string, string][] {
  const key = `${providerId.toUpperCase()}_MODELS`;
  const ids = (env[key] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return ids.length ? ids.map((id) => [id, id]) : (DEFAULT_MODELS[providerId] ?? []);
}

export function providerCatalogue(cfg: ServerConfig, env: NodeJS.ProcessEnv = process.env): AIProvider[] {
  const p = prices(env);
  const m = (providerId: string, id: string, name: string) => ({ id, providerId, name, inputCostPerMTok: p[id]?.[0] ?? 0, outputCostPerMTok: p[id]?.[1] ?? 0 });
  return [
    { id: 'local', name: 'Local behaviour (no AI)', kind: 'local', configured: true, models: [m('local', 'local', 'Rule-based')] },
    { id: 'anthropic', name: 'Anthropic Claude', kind: 'anthropic', configured: !!cfg.keys.anthropic, models: modelList('anthropic', env).map(([id, n]) => m('anthropic', id, n)) },
    { id: 'openai', name: 'OpenAI', kind: 'openai', configured: !!cfg.keys.openai, models: modelList('openai', env).map(([id, n]) => m('openai', id, n)) },
    { id: 'gemini', name: 'Google Gemini', kind: 'gemini', configured: !!cfg.keys.gemini, models: modelList('gemini', env).map(([id, n]) => m('gemini', id, n)) },
    { id: 'kimi', name: 'Kimi (Moonshot AI)', kind: 'kimi', configured: !!cfg.keys.kimi, models: modelList('kimi', env).map(([id, n]) => m('kimi', id, n)) },
    { id: 'compatible', name: cfg.compatible.name, kind: 'openai-compatible', configured: !!cfg.compatible.baseUrl, models: cfg.compatible.models.map((id) => m('compatible', id, id)) },
  ];
}

export function buildAdapters(cfg: ServerConfig, fetchFn?: FetchLike): Record<string, ChatAdapter> {
  const a: Record<string, ChatAdapter> = {};
  if (cfg.keys.anthropic) a.anthropic = new AnthropicAdapter(cfg.keys.anthropic, fetchFn);
  if (cfg.keys.openai) a.openai = new OpenAIAdapter('openai', cfg.keys.openai, 'https://api.openai.com/v1', fetchFn, true);
  if (cfg.keys.gemini) a.gemini = new GeminiAdapter(cfg.keys.gemini, fetchFn);
  // Kimi speaks the OpenAI format; its newest models set their own temperature.
  if (cfg.keys.kimi) a.kimi = new OpenAIAdapter('kimi', cfg.keys.kimi, cfg.kimi.baseUrl, fetchFn, false, false);
  if (cfg.compatible.baseUrl) a.compatible = new OpenAIAdapter('compatible', cfg.keys.compatible, cfg.compatible.baseUrl, fetchFn, false);
  return a;
}

export function buildScheduler(cfg: ServerConfig, fallback: Brain, spent: () => number, onUsage: (u: UsageDelta) => void, fetchFn?: FetchLike, env: NodeJS.ProcessEnv = process.env): AIScheduler {
  const catalogue = providerCatalogue(cfg, env);
  const p = prices(env);
  return new AIScheduler({
    adapters: buildAdapters(cfg, fetchFn),
    fallback,
    limits: cfg.limits,
    pricing: (_providerId, modelId) => ({ input: p[modelId]?.[0] ?? 0, output: p[modelId]?.[1] ?? 0 }),
    defaultModel: (providerId) => catalogue.find((c) => c.id === providerId)?.models.find((x) => x.id !== 'auto')?.id,
    tierModels: (providerId) => (providerId === 'kimi' ? { focus: cfg.kimi.focus, ambient: cfg.kimi.ambient } : undefined),
    spent,
    onUsage,
  });
}
