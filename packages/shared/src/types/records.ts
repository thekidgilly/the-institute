import type { DecisionSource, Facing, ID, SimMinutes, Vec2 } from './core';

// ---------- AI providers ----------

export type AIProviderKind = 'anthropic' | 'openai' | 'gemini' | 'kimi' | 'openai-compatible' | 'local';

export interface AIModel {
  id: string;
  providerId: string;
  name: string;
  /** US dollars per million tokens. */
  inputCostPerMTok: number;
  outputCostPerMTok: number;
}

export interface AIProvider {
  id: string;
  name: string;
  kind: AIProviderKind;
  /** True when the server has credentials for it. The key itself never leaves the server. */
  configured: boolean;
  models: AIModel[];
}

export interface AIUsage {
  requests: number;
  failures: number;
  fallbacks: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  /** Per "provider/model": requests, failures, tokens, estimated cost and average latency. */
  byModel?: Record<string, { requests: number; failures: number; inputTokens: number; outputTokens: number; costUsd: number; avgMs: number }>;
}

// ---------- Incidents ----------

export type IncidentCategory =
  | 'conversation'
  | 'encounter'
  | 'relationship'
  | 'experiment'
  | 'decision'
  | 'movement'
  | 'director'
  | 'discovery'
  | 'scenario'
  | 'system';

export const INCIDENT_CATEGORIES: IncidentCategory[] = [
  'conversation',
  'encounter',
  'relationship',
  'experiment',
  'decision',
  'movement',
  'director',
  'discovery',
  'scenario',
  'system',
];

export interface DialogueLine {
  speakerId: ID;
  text: string;
  at: SimMinutes;
  source: DecisionSource;
  model?: string;
}

export interface Incident {
  id: ID;
  number: number;
  simTime: SimMinutes;
  realTime: string; // ISO
  roomId?: ID;
  participants: ID[];
  category: IncidentCategory;
  summary: string;
  dialogue: DialogueLine[];
  experimentId?: ID;
  recordingId?: ID;
  source: DecisionSource;
  /** 0..3, used for highlighting in the ticker and surveillance event indicators. */
  severity: number;
}

// ---------- Director actions ----------

export interface DirectorAction {
  id: ID;
  simTime: SimMinutes;
  realTime: string;
  type: string;
  summary: string;
  /** The command that was applied (for audit). */
  payload: unknown;
  /** A command that reverses this one, when the action is reversible. */
  inverse?: unknown;
  undone: boolean;
}

// ---------- Experiments (engine arrives in Phase 7) ----------

export type ExperimentStatus = 'draft' | 'running' | 'paused' | 'completed' | 'aborted';

export interface ExperimentVariable {
  key: string;
  label: string;
  value: string | number | boolean;
}

export interface ExperimentTemplate {
  id: ID;
  name: string;
  category: string;
  description: string;
  scenario: string;
  startingConditions: string;
  defaultDurationMin: number;
  minParticipants: number;
  maxParticipants: number;
  defaultRoomId?: ID;
  variables: ExperimentVariable[];
  successCriteria: string;
  builtIn: boolean;
}

export interface ExperimentParticipant {
  characterId: ID;
  role: string;
  /** Provider/model used during this run, so runs can be compared across models. */
  providerId: string;
  modelId: string;
  /** Their place in the room for the run (a seat, the podium), if they have one. */
  post?: ParticipantPost;
  /**
   * How they take part. free (the default): their own minds, paired up to talk; hold: go to their
   * post and stay there for the whole run (seated, if it is a seat), listening; address: from their
   * post, speak to the room at intervals (a speech, a sermon, a lecture) while the others listen.
   */
  conduct?: ParticipantConduct;
}

export type ParticipantConduct = 'free' | 'hold' | 'address';

/** A participant's place: a piece's spot (a seat, behind the podium) or a bare tile. */
export interface ParticipantPost {
  tile: Vec2;
  facing?: Facing;
  objectId?: ID;
  spotIndex?: number;
  /** What it is, for the Director: "West seat 1.4", "Podium". */
  label?: string;
}

export interface Experiment {
  id: ID;
  templateId?: ID;
  name: string;
  description: string;
  category: string;
  roomId?: ID;
  scenario: string;
  startingConditions: string;
  durationMin: number;
  variables: ExperimentVariable[];
  successCriteria: string;
  recording: { autoRecord: boolean; camera: 'room' | 'follow' | 'facility' };
  participants: ExperimentParticipant[];
  status: ExperimentStatus;
  runNumber: number;
  startedAt?: SimMinutes;
  endedAt?: SimMinutes;
  report?: string;
  /** Every finished run, newest last, so runs (and models) can be compared. */
  runs?: ExperimentRun[];
  /** What the run changed and must put back when it ends (engine bookkeeping). */
  restore?: ExperimentRestore;
}

export interface ExperimentRestore {
  ai: Record<ID, CharacterAISettingsLike>;
  autonomy: Record<ID, string>;
  /** Characters created for the run (a doppelgänger), removed when it ends. */
  createdIds: ID[];
  /** Relationship values between participants at the start ("from>to"). */
  relStart: Record<string, Record<string, number>>;
  memoryCount: Record<ID, number>;
  decisionCount: Record<ID, number>;
  /** Incident number when the run started. */
  incidentFrom: number;
  pausedAutonomy?: Record<ID, string>;
  lastNudge: number;
  /** Speakers (conduct "address"): which part of their address is next, when, and what they've said. */
  speeches?: Record<ID, { part: number; next: number; said: string[]; speaking: boolean }>;
}

/** Structural copy of CharacterAISettings (records.ts cannot import character.ts without a cycle). */
export interface CharacterAISettingsLike {
  providerId: string;
  modelId: string;
  customInstructions: string;
  memoryDepth: number;
  responseStyle: string;
  decisionFrequency: string;
}

export interface ExperimentRunMetrics {
  lines: number;
  conversations: number;
  aiDecisions: number;
  localDecisions: number;
  rejectedDecisions: number;
  memoriesFormed: number;
  incidents: number;
  /** Change in each relationship value between participants, "from>to". */
  relationshipDelta: Record<string, Record<string, number>>;
}

export interface ExperimentRun {
  runNumber: number;
  status: 'completed' | 'aborted';
  startedAt: SimMinutes;
  endedAt: SimMinutes;
  participants: ExperimentParticipant[];
  variables: ExperimentVariable[];
  metrics: ExperimentRunMetrics;
  success: boolean | null;
  successNote: string;
  dialogue: DialogueLine[];
  incidentIds: ID[];
  report: string;
  /** The finished write-up of this run (Proctor's experiment document), once written. */
  document?: RunDocument;
}

/** The written report of a finished run: what happened, what it showed, the evidence. */
export interface RunDocument {
  /** Real time it was written (ISO). */
  writtenAt: string;
  /** Who wrote it: Kimi (with the model) or the app's own summary. */
  by: 'ai' | 'built-in';
  model?: string;
  /** Against the experiment's success criteria. */
  verdict: 'met' | 'partly' | 'not-met' | 'inconclusive';
  verdictNote: string;
  /** Executive summary: a paragraph. */
  summary: string;
  /** What was set up and why: a paragraph. */
  overview: string;
  findings: { title: string; detail: string }[];
  /** Lines worth reading, quoted from the run's dialogue. */
  highlights: { speakerId?: ID; speaker: string; quote: string; note: string }[];
  participants: { characterId?: ID; name: string; assessment: string }[];
  /** The moments the run turned on, in order. */
  turningPoints: string[];
  recommendations: string[];
}

export interface ExperimentEvent {
  id: ID;
  experimentId: ID;
  runNumber: number;
  simTime: SimMinutes;
  kind: 'start' | 'pause' | 'resume' | 'end' | 'dialogue' | 'decision' | 'note' | 'stimulus';
  summary: string;
  characterIds: ID[];
}

// ---------- Recordings (studio arrives in Phase 9) ----------

export interface Recording {
  id: ID;
  title: string;
  createdAt: string;
  durationMs: number;
  mimeType: string;
  sizeBytes: number;
  camera: 'facility' | 'room' | 'follow' | 'free' | 'surveillance';
  roomId?: ID;
  characterId?: ID;
  experimentId?: ID;
  storage: 'browser' | 'server';
}

// ---------- Settings ----------

export type SimSpeed = 0 | 1 | 2 | 3; // paused handled separately; 1 normal, 2 fast, 3 very fast
export const SPEED_MULTIPLIER: Record<SimSpeed, number> = { 0: 0, 1: 1, 2: 4, 3: 12 };
export const SPEED_LABELS: Record<SimSpeed, string> = { 0: 'Paused', 1: 'Normal', 2: 'Fast', 3: 'Very fast' };

export interface SimulationSettings {
  paused: boolean;
  speed: Exclude<SimSpeed, 0>;
  facilityFrozen: boolean;
  aiEnabled: boolean;
  seed: number;
  /** Start of day for the schedule, 0..23 */
  dayStartHour: number;
}

export interface ScenarioEventState {
  kind: ScenarioEventKind;
  startedAt: SimMinutes;
  endsAt: SimMinutes;
  roomId?: string;
  message?: string;
  /** Lockdown: doors that were already locked before it began. */
  previousLocks?: string[];
}

export type ScenarioEventKind = 'power-flicker' | 'alarm' | 'lockdown' | 'announcement' | 'strange-noise' | 'blackout';
export const SCENARIO_EVENTS: { kind: ScenarioEventKind; label: string; description: string; defaultMinutes: number }[] = [
  { kind: 'power-flicker', label: 'Power flicker', description: 'Lights stutter across the facility for a few minutes.', defaultMinutes: 3 },
  { kind: 'blackout', label: 'Blackout', description: 'Main power fails. Emergency lighting only.', defaultMinutes: 20 },
  { kind: 'alarm', label: 'Security alarm', description: 'Red alert. Staff respond, subjects become anxious.', defaultMinutes: 15 },
  { kind: 'lockdown', label: 'Lockdown', description: 'All doors lock. Characters stay where they are.', defaultMinutes: 30 },
  { kind: 'announcement', label: 'PA announcement', description: 'A message over the public address system.', defaultMinutes: 1 },
  { kind: 'strange-noise', label: 'Unexplained noise', description: 'A sound from one room. Curious characters investigate.', defaultMinutes: 10 },
];
