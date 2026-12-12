import type { Character, CharacterMemory, CharacterRelationship } from './character';
import type { SimMinutes } from './core';
import type { Facility } from './facility';
import type {
  DirectorAction,
  Experiment,
  ExperimentEvent,
  ExperimentTemplate,
  Incident,
  Recording,
  ScenarioEventState,
  SimulationSettings,
  AIUsage,
} from './records';

/** 2: outdoor areas added to the facility (older saves are replaced by the new demonstration state). */
export const WORLD_SCHEMA_VERSION = 2;

/** The complete, persistable state of a simulation. */
export interface WorldState {
  schemaVersion: number;
  facility: Facility;
  characters: Character[];
  memories: CharacterMemory[];
  relationships: CharacterRelationship[];
  incidents: Incident[];
  directorLog: DirectorAction[];
  experiments: Experiment[];
  experimentEvents: ExperimentEvent[];
  templates: ExperimentTemplate[];
  recordings: Recording[];
  settings: SimulationSettings;
  clock: { simMinutes: SimMinutes; step: number };
  nextIncidentNumber: number;
  activeEvents: ScenarioEventState[];
  aiUsage: AIUsage;
}

// ---------- Render frames (engine -> renderer) ----------

export interface CharacterFrame {
  id: string;
  /** Fractional tile coordinates (interpolated). */
  x: number;
  y: number;
  facing: Character['facing'];
  moving: boolean;
  kind: Character['kind'];
  autonomy: Character['autonomy'];
  activityKind: string;
  activityLabel: string;
  /** Activity phase: travelling or performing. */
  performing: boolean;
  speech?: { text: string; source: string };
  /** A passing inner thought (thought bubble). */
  thought?: string;
  /** The running experiment this person is taking part in. */
  experimentId?: string;
  emotion: Character['emotion']['mood'];
  /** Changes whenever appearance changes, so the renderer knows to rebuild the sprite. */
  appearanceKey: string;
  thinking: boolean;
}

export interface RenderFrame {
  simMinutes: SimMinutes;
  step: number;
  /** 0..1 progress between the last engine step and the next, for interpolation. */
  alpha: number;
  characters: CharacterFrame[];
  /** Door id -> openness 0..1 */
  doors: Record<string, number>;
  lockedDoors: string[];
  events: ScenarioEventState[];
  paused: boolean;
}
