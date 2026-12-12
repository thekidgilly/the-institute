/**
 * Model tiers: a stronger model when the Director is working with a character, a fast one while
 * they go about their day.
 *
 * "focus" when:
 * - the character is selected or being watched closely in the interface (isFocused)
 * - the request comes from something the Director did (an event, an objective, a rejected order)
 * - they are in an experiment or scenario
 * - they are directed or controlled rather than autonomous
 * - a conversation involves the Head Doctor
 * Otherwise "ambient": wandering, eating, idle chat.
 *
 * A character set to the model "auto" gets the tier's model; a character set to a specific model
 * always uses that model.
 */
import type { ConversationContext, DecisionContext } from '@institute/shared';

export type ModelTier = 'focus' | 'ambient';

export const AUTO_MODEL = 'auto';

/** Kimi (Moonshot AI) on platform.kimi.ai. OpenAI-compatible API. */
export const KIMI = {
  providerId: 'kimi',
  baseUrl: 'https://api.moonshot.ai/v1',
  /** Strongest current model, for scenes the Director is part of. */
  focus: 'kimi-k3.1-pro',
  /** Same family at two to three times the speed, for everyday background behaviour. */
  ambient: 'kimi-k3.1-pro-highspeed',
  models: [
    ['auto', 'Automatic (Pro when working with them, Highspeed otherwise)'],
    ['kimi-k3.1-pro', 'Kimi K3.1 Pro'],
    ['kimi-k3.1-pro-highspeed', 'Kimi K3.1 Pro Highspeed'],
    ['kimi-k3', 'Kimi K3'],
  ] as [string, string][],
};

export type FocusCheck = (characterId: string) => boolean;

const URGENT = new Set(['event', 'objective', 'rejected']);

export function decisionTier(ctx: DecisionContext, isFocused?: FocusCheck): ModelTier {
  if (isFocused?.(ctx.self.id)) return 'focus';
  if (URGENT.has(ctx.trigger)) return 'focus';
  if (ctx.scenario) return 'focus';
  if (ctx.self.autonomy === 'directed' || ctx.self.autonomy === 'controlled') return 'focus';
  return 'ambient';
}

export function conversationTier(ctx: ConversationContext, isFocused?: FocusCheck): ModelTier {
  const a = ctx.a.self;
  const b = ctx.b.self;
  if (isFocused?.(a.id) || isFocused?.(b.id)) return 'focus';
  if (ctx.scenario) return 'focus';
  if (a.kind === 'director' || b.kind === 'director') return 'focus';
  if (a.autonomy === 'controlled' || b.autonomy === 'controlled') return 'focus';
  return 'ambient';
}
