/**
 * Director (God Mode) commands. Every change the Director makes goes through one of these,
 * so it can be validated, logged and (where reversible) undone. The same commands travel
 * over the WebSocket to the server or straight into the in-browser engine.
 */
import type {
  ActivityKind,
  AutonomyMode,
  Character,
  CharacterMemory,
  CharacterObjective,
  CharacterRelationship,
  RelationshipValues,
} from './types/character';
import type { Clearance, ID, Vec2 } from './types/core';
import type { Experiment, ExperimentTemplate, ParticipantConduct, ParticipantPost, RunDocument, ScenarioEventKind, SimulationSettings } from './types/records';
import type { FacilityEdit } from './facility/edit';

/** Fields the Director may set when creating or editing a character. */
export type CharacterDraft = Partial<
  Pick<
    Character,
    | 'species'
    | 'kind'
    | 'firstName'
    | 'lastName'
    | 'subjectNumber'
    | 'title'
    | 'age'
    | 'genderPresentation'
    | 'occupation'
    | 'background'
    | 'appearance'
    | 'personality'
    | 'ai'
    | 'autonomy'
    | 'clearance'
    | 'residenceRoomId'
    | 'workRoomId'
    | 'isDemo'
  >
>;

export type DirectorCommand =
  // Clock
  | { type: 'setPaused'; paused: boolean }
  | { type: 'setSpeed'; speed: SimulationSettings['speed'] }
  | { type: 'advanceTime'; minutes: number }
  | { type: 'resetSimulation'; confirm: true }
  | { type: 'setFacilityFrozen'; frozen: boolean }
  | { type: 'setAIEnabled'; enabled: boolean }
  // Characters
  /** tile: bring them in at (or as near as there is free floor to) this tile, instead of a room. */
  | { type: 'createCharacter'; draft: CharacterDraft; roomId?: ID; id?: ID; tile?: Vec2 }
  | { type: 'updateCharacter'; id: ID; patch: CharacterDraft }
  | { type: 'deleteCharacter'; id: ID }
  | { type: 'duplicateCharacter'; id: ID; newId?: ID }
  | { type: 'archiveCharacter'; id: ID }
  | { type: 'restoreCharacter'; id: ID }
  | { type: 'setAutonomy'; id: ID; mode: AutonomyMode }
  /** quiet: a move made in the map editor (no memory of it, no mystery). */
  | { type: 'teleport'; id: ID; roomId?: ID; tile?: Vec2; quiet?: boolean }
  | { type: 'moveTo'; id: ID; tile: Vec2 }
  | { type: 'issueObjective'; id: ID; objective: Pick<CharacterObjective, 'description' | 'activity' | 'targetRoomId' | 'targetCharacterId'> }
  | { type: 'clearObjective'; id: ID }
  | { type: 'overrideActivity'; id: ID; activity: ActivityKind; roomId?: ID; targetCharacterId?: ID }
  | { type: 'restoreCharacterSnapshot'; character: Character; memories?: CharacterMemory[]; relationships?: CharacterRelationship[] }
  // Memories and relationships
  /** inBatch: one step of a larger setup (Proctor's briefings): logged for undo, but no incident of its own. */
  | { type: 'addMemory'; memory: Omit<CharacterMemory, 'id' | 'simTime' | 'source'> & Partial<Pick<CharacterMemory, 'id' | 'simTime'>>; inBatch?: boolean }
  | { type: 'updateMemory'; id: ID; patch: Partial<Omit<CharacterMemory, 'id' | 'characterId'>> }
  | { type: 'deleteMemory'; id: ID }
  | { type: 'restoreMemory'; memory: CharacterMemory }
  | { type: 'setRelationship'; fromId: ID; toId: ID; values: Partial<RelationshipValues>; inBatch?: boolean }
  // Facility
  | { type: 'setDoorLocked'; doorId: ID; locked: boolean }
  | { type: 'setRoomAccess'; roomId: ID; accessLevel: Clearance }
  | { type: 'triggerEvent'; kind: ScenarioEventKind; roomId?: ID; message?: string; durationMin?: number }
  | { type: 'clearEvents' }
  | { type: 'editFacility'; edit: FacilityEdit }
  // Experiments
  | { type: 'saveExperiment'; experiment: ExperimentDraft }
  | { type: 'deleteExperiment'; id: ID }
  | { type: 'startExperiment'; id: ID }
  | { type: 'pauseExperiment'; id: ID }
  | { type: 'resumeExperiment'; id: ID }
  | { type: 'endExperiment'; id: ID; aborted?: boolean }
  /** A participant's place (a seat, the podium; null: none) and conduct; allowed during a run. */
  | { type: 'setPost'; experimentId: ID; characterId: ID; post?: ParticipantPost | null; conduct?: ParticipantConduct }
  /** Attach the written report to a finished run. */
  | { type: 'setRunDocument'; id: ID; runNumber: number; document: RunDocument }
  | { type: 'restartExperiment'; id: ID }
  | { type: 'saveTemplate'; template: Omit<ExperimentTemplate, 'builtIn'> }
  | { type: 'deleteTemplate'; id: ID }
  // Undo
  | { type: 'undo'; actionId?: ID };

/** Editable fields of an experiment (id given = update a draft or finished experiment). */
export type ExperimentDraft = Partial<Pick<Experiment, 'id' | 'templateId' | 'name' | 'description' | 'category' | 'roomId' | 'scenario' | 'startingConditions' | 'durationMin' | 'variables' | 'successCriteria' | 'recording' | 'participants'>>;

export type DirectorCommandType = DirectorCommand['type'];

export interface CommandResult {
  ok: boolean;
  error?: string;
  actionId?: ID;
  /** Id of a created entity, when the command creates one. */
  createdId?: ID;
  summary?: string;
}
