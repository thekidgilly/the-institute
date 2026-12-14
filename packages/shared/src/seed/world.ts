import { blankFacility, NEW_MAP_H, NEW_MAP_W } from '../facility/blank';
import { buildFacility } from '../facility/build';
import type { WorldState } from '../types/world';
import { WORLD_SCHEMA_VERSION } from '../types/world';
import { seedCharacters, seedMemories, seedRelationships } from './characters';
import { seedTemplates } from './templates';

/** Day 1, 08:00. */
export const SEED_START_MINUTES = 8 * 60;

/**
 * The demonstration world: the handcrafted facility, demo characters, relationships, memories and
 * templates. The simulation's tests run on it; the app itself starts from createBlankWorld.
 */
export function createSeedWorld(seed = 1971): WorldState {
  return {
    schemaVersion: WORLD_SCHEMA_VERSION,
    facility: buildFacility(),
    characters: seedCharacters(),
    memories: seedMemories(),
    relationships: seedRelationships(),
    incidents: [],
    directorLog: [],
    experiments: [],
    experimentEvents: [],
    templates: seedTemplates(),
    recordings: [],
    settings: { paused: false, speed: 1, facilityFrozen: false, aiEnabled: true, seed, dayStartHour: 6 },
    clock: { simMinutes: SEED_START_MINUTES, step: 0 },
    nextIncidentNumber: 1,
    activeEvents: [],
    aiUsage: { requests: 0, failures: 0, fallbacks: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 },
  };
}

/** A fresh start in the app: one big black map with nothing and nobody on it. */
export function createBlankWorld(seed = 1971): WorldState {
  return {
    schemaVersion: WORLD_SCHEMA_VERSION,
    facility: blankFacility(NEW_MAP_W, NEW_MAP_H, 'void'),
    characters: [],
    memories: [],
    relationships: [],
    incidents: [],
    directorLog: [],
    experiments: [],
    experimentEvents: [],
    templates: seedTemplates(),
    recordings: [],
    settings: { paused: false, speed: 1, facilityFrozen: false, aiEnabled: true, seed, dayStartHour: 6 },
    clock: { simMinutes: SEED_START_MINUTES, step: 0 },
    nextIncidentNumber: 1,
    activeEvents: [],
    aiUsage: { requests: 0, failures: 0, fallbacks: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 },
  };
}
