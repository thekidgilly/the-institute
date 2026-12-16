/**
 * The interface between the simulation engine and any "brain" (local fallback or an AI provider).
 * The engine builds a context describing only what the character can perceive and remember,
 * the brain returns an intent, and the engine validates and executes it.
 */
import type {
  ActivityKind,
  CharacterAISettings,
  CharacterKind,
  CharacterMemory,
  CharacterNeeds,
  CharacterObjective,
  CharacterPersonality,
  AutonomyMode,
  Emotion,
  EmotionalState,
  RelationshipValues,
} from './character';
import type { DecisionSource, Facing, ID, SimMinutes, Vec2 } from './core';
import type { RoomPurpose } from './facility';

export type ScheduleBlock = 'sleep' | 'morning' | 'breakfast' | 'work' | 'lunch' | 'afternoon' | 'dinner' | 'evening';

export interface SelfSummary {
  id: ID;
  name: string;
  kind: CharacterKind;
  age: number;
  occupation: string;
  background: string;
  personality: CharacterPersonality;
  needs: CharacterNeeds;
  emotion: EmotionalState;
  autonomy: AutonomyMode;
  currentActivity: string;
  objective: CharacterObjective | null;
  residenceRoomId?: ID;
  workRoomId?: ID;
  ai: CharacterAISettings;
}

export interface PersonSummary {
  id: ID;
  name: string;
  kind: CharacterKind;
  occupation: string;
  activity: string;
  /** How the deciding character feels about this person (their own relationship values). */
  relationship: RelationshipValues | null;
  sameRoom: boolean;
  distance: number;
  available: boolean;
}

export interface RoomOption {
  id: ID;
  name: string;
  purposes: RoomPurpose[];
  reachable: boolean;
  occupants: number;
  distance: number;
}

export interface DecisionContext {
  self: SelfSummary;
  time: { simMinutes: SimMinutes; label: string; block: ScheduleBlock; hour: number };
  location: { areaId: string; areaName: string; roomId?: ID };
  people: PersonSummary[];
  rooms: RoomOption[];
  memories: CharacterMemory[];
  allowedActivities: ActivityKind[];
  recentEvents: string[];
  scenario?: string;
  /** Why a decision is being requested now. */
  trigger: 'idle' | 'activity-complete' | 'interrupted' | 'event' | 'objective' | 'rejected';
  lastRejection?: string;
}

export interface Decision {
  activity: ActivityKind;
  roomId?: ID;
  targetCharacterId?: ID;
  durationMin?: number;
  /** Concise explanation shown to the Director. */
  reason: string;
  thought?: string;
  mood?: Emotion;
  /** A line said aloud when starting the activity (optional). */
  say?: string;
  /** Something the character concludes and wants to remember (stored as a "believes" memory). */
  remember?: { content: string; importance: number; private: boolean };
  source: DecisionSource;
  model?: string;
  /** The engine's own directions (an experiment post): this piece's spot, or this tile, facing this way. */
  spot?: { objectId: ID; index: number };
  tile?: Vec2;
  facing?: Facing;
}

export interface ConversationParticipant {
  self: SelfSummary;
  /** How this participant feels about the other one. */
  relationship: RelationshipValues | null;
  /** Relevant memories this participant might bring up. Private ones are flagged and should not be volunteered without high trust. */
  memories: CharacterMemory[];
}

export interface ConversationContext {
  a: ConversationParticipant; // initiator
  b: ConversationParticipant;
  location: { areaId: string; areaName: string };
  time: { simMinutes: SimMinutes; label: string; block: ScheduleBlock };
  scenario?: string;
  maxLines: number;
}

export interface ConversationResult {
  lines: { speakerId: ID; text: string }[];
  summary: string;
  /** Relationship changes, each value -15..15. */
  aToB: Partial<RelationshipValues>;
  bToA: Partial<RelationshipValues>;
  /** Facts one participant told the other (become "told" memories for the listener). */
  shared: { fromId: ID; toId: ID; content: string; importance: number }[];
  moodA?: Emotion;
  moodB?: Emotion;
  source: DecisionSource;
  model?: string;
}

/** One person speaking to a room (a speech, a sermon, a lecture), part by part. */
export interface AddressContext {
  speaker: ConversationParticipant;
  /** Who is listening (the speaker's own view of them). */
  audience: { id: ID; name: string; occupation: string; relationship: RelationshipValues | null }[];
  location: { areaId: string; areaName: string };
  time: { simMinutes: SimMinutes; label: string; block: ScheduleBlock };
  scenario?: string;
  /** Which part of the address this is (1 = the opening). */
  part: number;
  /** What the speaker has said so far in this run, to carry on from (not repeat). */
  earlier: string[];
  maxLines: number;
}

export interface AddressResult {
  /** Said in order, by the speaker. */
  lines: string[];
  /** One sentence: what this part said. */
  summary: string;
  mood?: Emotion;
  source: DecisionSource;
  model?: string;
}

export interface Brain {
  /** Return an intent. May resolve asynchronously; the engine keeps the character on local behaviour meanwhile. */
  decide(ctx: DecisionContext): Decision | Promise<Decision>;
  converse(ctx: ConversationContext): ConversationResult | Promise<ConversationResult>;
  /** A part of a speech to the room. Optional: the engine has a plain one of its own. */
  address?(ctx: AddressContext): AddressResult | Promise<AddressResult>;
  /** A passing inner thought (shown in a thought bubble). Local and instant; optional. */
  think?(ctx: ThoughtContext): string | null;
}

/** What a character is aware of for a passing thought. */
export interface ThoughtContext {
  id: ID;
  name: string;
  kind: CharacterKind;
  mood: string;
  stress: number;
  needs: CharacterNeeds;
  personality: CharacterPersonality;
  activity: string;
  room: string;
  /** People in the same room: name and how much this character likes them (-100..100, 0 = stranger). */
  nearby: { name: string; affinity: number }[];
  experiment?: { name: string; category: string; scenario: string; role: string; minutesIn: number };
  /** Why they chose what they are doing. */
  reason?: string;
  event?: string;
  /** Who is speaking to the room they're in (a speech, a sermon, a lecture). */
  hearing?: string;
  simMinutes: SimMinutes;
}
