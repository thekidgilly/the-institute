/**
 * The AI scheduler: the Brain the engine talks to when characters have a real model assigned.
 *
 * - routes each request to the character's provider and model
 * - a queue with a concurrency limit, a global requests-per-minute limit and a per-character hourly
 *   limit; requests over a limit, past the spending cap, or for an unconfigured provider are
 *   answered by the local brain straight away (labelled LOCAL, with the reason)
 * - timeouts, retries with backoff for rate limits and server errors
 * - token and cost accounting per model, reported through onUsage
 * - decision frequency: "low" asks the model for one decision in three, "normal" one in two,
 *   "high" every time; the rest are local, which keeps cost down without losing personality
 *
 * Any failure rejects the promise; the engine then falls back to local behaviour for that turn.
 */
import { AUTO_MODEL, conversationTier, decisionTier, type FocusCheck, type ModelTier } from './tiers';
import type { AddressContext, AddressResult, Brain, ConversationContext, ConversationResult, Decision, DecisionContext } from '@institute/shared';
import { ProviderError, type ChatAdapter } from './adapters';
import { addressPrompt, conversationPrompt, decisionPrompt, parseAddress, parseConversation, parseDecision } from './prompts';

export interface SchedulerLimits {
  maxConcurrent: number;
  requestsPerMinute: number;
  perCharacterPerHour: number;
  timeoutMs: number;
  maxRetries: number;
  spendCapUsd: number;
}

export interface Pricing {
  /** US dollars per million tokens. */
  input: number;
  output: number;
}

export interface UsageDelta {
  requests: number;
  failures: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  providerId: string;
  modelId: string;
  ok: boolean;
  ms: number;
  error?: string;
}

export interface SchedulerOptions {
  adapters: Record<string, ChatAdapter>;
  fallback: Brain;
  limits: SchedulerLimits;
  pricing: (providerId: string, modelId: string) => Pricing;
  /** Default model per provider when a character has none set. */
  defaultModel: (providerId: string) => string | undefined;
  /** Money already spent (persisted), so the cap survives restarts. */
  spent: () => number;
  onUsage?: (u: UsageDelta) => void;
  /**
   * Models per tier for providers that pick automatically (see tiers.ts). Used when a character's
   * model is "auto" or empty.
   */
  tierModels?: (providerId: string) => { focus: string; ambient: string } | undefined;
  /** Is the Director working with this character right now (selected, followed, interviewing)? */
  isFocused?: FocusCheck;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

const EVERY: Record<string, number> = { low: 3, normal: 2, high: 1 };

export class AIScheduler implements Brain {
  private active = 0;
  private queue: (() => void)[] = [];
  private minute: number[] = [];
  private perChar = new Map<string, number[]>();
  private turn = new Map<string, number>();
  /** Last few errors, for the Settings screen. */
  readonly recentErrors: { at: number; providerId: string; message: string }[] = [];

  constructor(private opts: SchedulerOptions) {}

  private now(): number {
    return this.opts.now ? this.opts.now() : Date.now();
  }

  /** Why a request cannot go to the model right now, or null. */
  private blocked(charId: string, providerId: string, modelId: string | undefined): string | null {
    if (!this.opts.adapters[providerId]) return `${providerId} is not configured`;
    if (!modelId) return `no model chosen for ${providerId}`;
    if (this.opts.limits.spendCapUsd > 0 && this.opts.spent() >= this.opts.limits.spendCapUsd) return `spending cap of $${this.opts.limits.spendCapUsd.toFixed(2)} reached`;
    const t = this.now();
    this.minute = this.minute.filter((x) => t - x < 60_000);
    if (this.minute.length >= this.opts.limits.requestsPerMinute) return 'rate limit (requests per minute)';
    const mine = (this.perChar.get(charId) ?? []).filter((x) => t - x < 3_600_000);
    this.perChar.set(charId, mine);
    if (mine.length >= this.opts.limits.perCharacterPerHour) return 'hourly limit for this character';
    if (this.queue.length > this.opts.limits.maxConcurrent * 4) return 'queue full';
    return null;
  }

  private note(charId: string): void {
    const t = this.now();
    this.minute.push(t);
    const list = this.perChar.get(charId) ?? [];
    list.push(t);
    this.perChar.set(charId, list);
  }

  private async slot<T>(fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.opts.limits.maxConcurrent) await new Promise<void>((r) => this.queue.push(r));
    this.active++;
    try {
      return await fn();
    } finally {
      this.active--;
      this.queue.shift()?.();
    }
  }

  private async call<T>(charId: string, providerId: string, modelId: string, prompt: { system: string; user: string }, maxTokens: number, parse: (text: string) => T): Promise<T> {
    const adapter = this.opts.adapters[providerId];
    this.note(charId);
    return this.slot(async () => {
      const started = this.now();
      let lastErr: unknown;
      for (let attempt = 0; attempt <= this.opts.limits.maxRetries; attempt++) {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), this.opts.limits.timeoutMs);
        try {
          const res = await adapter.call({ model: modelId, system: prompt.system, user: prompt.user, maxTokens, temperature: 0.8, json: true, signal: ctl.signal });
          clearTimeout(timer);
          const price = this.opts.pricing(providerId, modelId);
          const cost = (res.inputTokens * price.input + res.outputTokens * price.output) / 1e6;
          try {
            const out = parse(res.text);
            this.opts.onUsage?.({ requests: 1, failures: 0, inputTokens: res.inputTokens, outputTokens: res.outputTokens, costUsd: cost, providerId, modelId, ok: true, ms: this.now() - started });
            return out;
          } catch (e) {
            // The model answered but not usably: count the tokens, do not retry the same prompt.
            this.opts.onUsage?.({ requests: 1, failures: 1, inputTokens: res.inputTokens, outputTokens: res.outputTokens, costUsd: cost, providerId, modelId, ok: false, ms: this.now() - started, error: `Unusable reply: ${(e as Error).message}` });
            throw new Error(`Unusable reply: ${(e as Error).message}`);
          }
        } catch (e) {
          clearTimeout(timer);
          lastErr = e;
          if (e instanceof ProviderError && e.retryable && attempt < this.opts.limits.maxRetries) {
            const wait = Math.min(8000, 500 * 2 ** attempt * (e.status === 429 ? 2 : 1));
            await (this.opts.sleep ? this.opts.sleep(wait) : new Promise((r) => setTimeout(r, wait)));
            continue;
          }
          break;
        }
      }
      const message = (lastErr as Error)?.message ?? String(lastErr);
      if (!message.startsWith('Unusable reply')) this.opts.onUsage?.({ requests: 1, failures: 1, inputTokens: 0, outputTokens: 0, costUsd: 0, providerId, modelId, ok: false, ms: this.now() - started, error: message });
      this.recentErrors.unshift({ at: Date.now(), providerId, message });
      this.recentErrors.length = Math.min(this.recentErrors.length, 20);
      throw new Error(`${providerId}: ${message}`);
    });
  }

  /** The model for this request: the character's own, or the tier's when set to automatic. */
  private pick(providerId: string, modelId: string, tier: () => ModelTier): string | undefined {
    const tiers = this.opts.tierModels?.(providerId);
    if (tiers && (!modelId || modelId === AUTO_MODEL)) return tiers[tier()];
    if (modelId === AUTO_MODEL) return this.opts.defaultModel(providerId);
    return modelId || this.opts.defaultModel(providerId);
  }

  decide(ctx: DecisionContext): Decision | Promise<Decision> {
    const ai = ctx.self.ai;
    const providerId = ai.providerId;
    const modelId = this.pick(providerId, ai.modelId, () => decisionTier(ctx, this.opts.isFocused));
    const local = (why: string) => {
      const d = this.opts.fallback.decide(ctx) as Decision;
      return { ...d, reason: `${d.reason} (local: ${why})` };
    };
    // Decision frequency: only some turns go to the model.
    const n = (this.turn.get(ctx.self.id) ?? 0) + 1;
    this.turn.set(ctx.self.id, n);
    const every = EVERY[ai.decisionFrequency] ?? 2;
    const urgent = ctx.trigger === 'event' || ctx.trigger === 'objective' || ctx.trigger === 'rejected';
    if (!urgent && n % every !== 0) return this.opts.fallback.decide(ctx);
    const why = this.blocked(ctx.self.id, providerId, modelId);
    if (why) return local(why);
    return this.call(ctx.self.id, providerId, modelId!, decisionPrompt(ctx), 400, (t) => parseDecision(t, ctx, modelId!));
  }

  converse(ctx: ConversationContext): ConversationResult | Promise<ConversationResult> {
    const ai = ctx.a.self.ai;
    const providerId = ai.providerId;
    const modelId = this.pick(providerId, ai.modelId, () => conversationTier(ctx, this.opts.isFocused));
    const why = this.blocked(ctx.a.self.id, providerId, modelId);
    if (why) return this.opts.fallback.converse(ctx);
    return this.call(ctx.a.self.id, providerId, modelId!, conversationPrompt(ctx), 700, (t) => parseConversation(t, ctx, modelId!));
  }

  address(ctx: AddressContext): AddressResult | Promise<AddressResult> {
    const ai = ctx.speaker.self.ai;
    const providerId = ai.providerId;
    // A speech is the speaker's moment in front of the Director: the strong tier when automatic.
    const modelId = this.pick(providerId, ai.modelId, () => 'focus');
    const local = () => (this.opts.fallback.address?.(ctx) as AddressResult | undefined) ?? { lines: ['…'], summary: 'Spoke to the room.', source: 'local' as const };
    if (this.blocked(ctx.speaker.self.id, providerId, modelId)) return local();
    return this.call(ctx.speaker.self.id, providerId, modelId!, addressPrompt(ctx), 600, (t) => parseAddress(t, ctx, modelId!));
  }
}
