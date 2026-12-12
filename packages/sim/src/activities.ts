import type { ActivityKind, CharacterNeeds, RoomPurpose, ScheduleBlock } from '@institute/shared';
import { simMinuteOfDay } from '@institute/shared';

export interface ActivitySpec {
  kind: ActivityKind;
  label: string;
  /** Room purposes where this activity can happen. Empty = anywhere. */
  purposes: RoomPurpose[];
  /** Default perform duration range in sim minutes. */
  duration: [number, number];
  /** Need change per sim minute while performing. */
  effects: Partial<CharacterNeeds>;
  stressPerMin?: number;
  /** Base priority; higher activities interrupt lower ones. */
  priority: number;
  /** Whether a character may be interrupted for a conversation while doing this. */
  interruptible: boolean;
}

export const ACTIVITIES: Record<ActivityKind, ActivitySpec> = {
  idle: { kind: 'idle', label: 'Standing by', purposes: [], duration: [2, 6], effects: { comfort: 0.05 }, priority: 0, interruptible: true },
  wander: { kind: 'wander', label: 'Walking the corridors', purposes: [], duration: [3, 8], effects: { comfort: 0.05, focus: 0.02 }, priority: 1, interruptible: true },
  goto: { kind: 'goto', label: 'Moving', purposes: [], duration: [1, 2], effects: {}, priority: 5, interruptible: false },
  eat: { kind: 'eat', label: 'Eating', purposes: ['eat'], duration: [20, 35], effects: { hunger: 3.2, social: 0.2, comfort: 0.2 }, priority: 4, interruptible: true },
  sleep: { kind: 'sleep', label: 'Sleeping', purposes: ['sleep'], duration: [300, 480], effects: { energy: 0.32, comfort: 0.1 }, stressPerMin: -0.08, priority: 4, interruptible: false },
  rest: { kind: 'rest', label: 'Resting', purposes: ['sleep', 'social', 'medical', 'isolation'], duration: [20, 45], effects: { energy: 0.25, comfort: 0.4 }, stressPerMin: -0.1, priority: 2, interruptible: true },
  socialize: { kind: 'socialize', label: 'Looking for company', purposes: ['social', 'eat'], duration: [15, 30], effects: { social: 0.6, comfort: 0.1 }, priority: 2, interruptible: true },
  converse: { kind: 'converse', label: 'In conversation', purposes: [], duration: [4, 8], effects: { social: 2.5 }, stressPerMin: -0.1, priority: 3, interruptible: false },
  work: { kind: 'work', label: 'Working', purposes: ['work', 'command', 'security'], duration: [45, 90], effects: { focus: 0.45, energy: -0.03 }, stressPerMin: 0.02, priority: 3, interruptible: true },
  read: { kind: 'read', label: 'Reading', purposes: ['read', 'sleep', 'social'], duration: [25, 50], effects: { focus: 0.25, comfort: 0.15 }, stressPerMin: -0.05, priority: 2, interruptible: true },
  observe: { kind: 'observe', label: 'Observing', purposes: ['observe', 'command', 'security'], duration: [20, 40], effects: { focus: 0.2 }, priority: 2, interruptible: true },
  experiment: { kind: 'experiment', label: 'In an experiment session', purposes: ['experiment'], duration: [40, 70], effects: { focus: 0.3, comfort: -0.15, energy: -0.05 }, stressPerMin: 0.1, priority: 5, interruptible: false },
  patrol: { kind: 'patrol', label: 'On patrol', purposes: ['security'], duration: [10, 20], effects: { focus: 0.3 }, priority: 3, interruptible: true },
  investigate: { kind: 'investigate', label: 'Investigating', purposes: [], duration: [10, 20], effects: { focus: 0.35 }, stressPerMin: 0.05, priority: 5, interruptible: true },
  treatment: { kind: 'treatment', label: 'Under medical observation', purposes: ['medical'], duration: [30, 60], effects: { energy: 0.2, comfort: 0.2 }, stressPerMin: -0.1, priority: 4, interruptible: true },
};

/** Activities a brain may choose. 'goto' and 'converse' are engine-internal. */
export const CHOOSABLE_ACTIVITIES: ActivityKind[] = [
  'idle',
  'wander',
  'eat',
  'sleep',
  'rest',
  'socialize',
  'work',
  'read',
  'observe',
  'experiment',
  'patrol',
  'investigate',
  'treatment',
];

/** Need decay per sim minute when not being restored. */
export const NEED_DECAY: CharacterNeeds = { hunger: 0.11, energy: 0.075, social: 0.09, focus: 0.05, comfort: 0.04 };

export function scheduleBlock(simMinutes: number): ScheduleBlock {
  const m = simMinuteOfDay(simMinutes);
  const h = m / 60;
  if (h < 6 || h >= 22.5) return 'sleep';
  if (h < 7.5) return 'morning';
  if (h < 8.5) return 'breakfast';
  if (h < 12) return 'work';
  if (h < 13) return 'lunch';
  if (h < 17.5) return 'afternoon';
  if (h < 19) return 'dinner';
  return 'evening';
}
