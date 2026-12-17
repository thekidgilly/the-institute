/**
 * Director (God Mode) command handlers. Every change goes through here so it is validated,
 * logged in the Director action log, and given an inverse command where it can be undone.
 */
import {
  AUTONOMY_MODES,
  clamp,
  deepClone,
  displayName,
  FLOOR_ID,
  newId,
  RELATIONSHIP_KEYS,
  SCENARIO_EVENTS,
  type Character,
  type CharacterDraft,
  type CharacterMemory,
  type CharacterRelationship,
  type CommandResult,
  type DirectorAction,
  type DirectorCommand,
  type ScenarioEventState,
  applyFacilityEdit,
  FacilityEditError,
  type EditResult,
} from '@institute/shared';
import { CHOOSABLE_ACTIVITIES } from './activities';
import type { Simulation } from './engine';
import { deleteExperiment, endExperiment, ExperimentError, pauseExperiment, restartExperiment, resumeExperiment, saveExperiment, setParticipantPost, startExperiment } from './experiments';

const MAX_ADVANCE_MINUTES = 720;
const MAX_LOG = 2000;

class CommandError extends Error {}

function fail(msg: string): never {
  throw new CommandError(msg);
}

interface Outcome {
  summary: string;
  inverse?: DirectorCommand;
  createdId?: string;
  /** Do not write to the Director log (pure clock controls). */
  quiet?: boolean;
}

export function applyDirectorCommand(sim: Simulation, cmd: DirectorCommand, log: boolean): CommandResult {
  let out: Outcome;
  try {
    out = handle(sim, cmd);
  } catch (err) {
    if (err instanceof CommandError || err instanceof ExperimentError) return { ok: false, error: err.message };
    throw err;
  }
  let actionId: string | undefined;
  if (log && !out.quiet && cmd.type !== 'undo') {
    const action: DirectorAction = {
      id: newId(),
      simTime: sim.now,
      realTime: sim.realNow(),
      type: cmd.type,
      summary: out.summary,
      payload: cmd,
      inverse: out.inverse,
      undone: false,
    };
    sim.world.directorLog.push(action);
    if (sim.world.directorLog.length > MAX_LOG) sim.world.directorLog.splice(0, sim.world.directorLog.length - MAX_LOG);
    if (isMapSwap(cmd)) trimMapSnapshots(sim.world.directorLog);
    actionId = action.id;
    const inBatch = (cmd.type === 'addMemory' || cmd.type === 'setRelationship') && !!cmd.inBatch;
    if (cmd.type !== 'setPaused' && cmd.type !== 'setSpeed' && cmd.type !== 'editFacility' && !inBatch) {
      sim.recordIncident('director', out.summary, { participants: participantsOf(cmd), source: 'director', severity: 1 });
    }
  }
  sim.touch();
  return { ok: true, actionId, createdId: out.createdId, summary: out.summary };
}

/** New map and Load map keep whole maps in the log (the map before, for undo, and the one loaded). */
const MAX_MAP_SNAPSHOTS = 6;

function isMapSwap(c: unknown): boolean {
  const cmd = c as { type?: string; edit?: { op?: string; facility?: unknown } } | undefined;
  return cmd?.type === 'editFacility' && cmd.edit?.op === 'replace' && !!cmd.edit.facility;
}

/**
 * Keep only the last few map swaps with their maps. Further back, the swap and everything before it
 * can no longer be undone (its map is gone), so their undo steps are dropped too and undo stops there.
 * Keeps the saved game small on phones.
 */
export function trimMapSnapshots(log: DirectorAction[]): void {
  let seen = 0;
  for (let i = log.length - 1; i >= 0; i--) {
    if (!isMapSwap(log[i].payload) && !isMapSwap(log[i].inverse)) continue;
    if (++seen <= MAX_MAP_SNAPSHOTS) continue;
    for (let j = 0; j <= i; j++) {
      const a = log[j];
      delete a.inverse;
      if (isMapSwap(a.payload)) {
        const edit = (a.payload as { edit: { label?: string } }).edit;
        a.payload = { type: 'editFacility', edit: { op: 'replace', label: edit.label } };
      }
    }
    return;
  }
}

function participantsOf(cmd: DirectorCommand): string[] {
  if ('id' in cmd && typeof cmd.id === 'string' && cmd.type !== 'deleteMemory' && cmd.type !== 'updateMemory') return [cmd.id];
  if (cmd.type === 'setRelationship') return [cmd.fromId, cmd.toId];
  return [];
}

function need(sim: Simulation, id: string): Character {
  const c = sim.character(id);
  if (!c) fail('Character not found');
  return c;
}

function needActive(sim: Simulation, id: string): Character {
  const c = need(sim, id);
  if (c.status !== 'active') fail(`${displayName(c)} is archived`);
  return c;
}

function handle(sim: Simulation, cmd: DirectorCommand): Outcome {
  const w = sim.world;
  switch (cmd.type) {
    // ---------------------------------------------------------------- clock
    case 'setPaused': {
      const prev = w.settings.paused;
      w.settings.paused = !!cmd.paused;
      return { summary: cmd.paused ? 'Simulation paused' : 'Simulation resumed', inverse: { type: 'setPaused', paused: prev }, quiet: true };
    }
    case 'setSpeed': {
      if (![1, 2, 3].includes(cmd.speed)) fail('Speed must be 1, 2 or 3');
      const prev = w.settings.speed;
      w.settings.speed = cmd.speed;
      return { summary: `Speed set to ${cmd.speed}`, inverse: { type: 'setSpeed', speed: prev }, quiet: true };
    }
    case 'advanceTime': {
      const m = Number(cmd.minutes);
      if (!Number.isFinite(m) || m <= 0) fail('Minutes must be positive');
      if (m > MAX_ADVANCE_MINUTES) fail(`You can advance at most ${MAX_ADVANCE_MINUTES} minutes at once`);
      sim.advanceMinutes(m);
      return { summary: `Advanced time by ${m} minutes (local behaviour only while skipping)` };
    }
    case 'resetSimulation': {
      if (cmd.confirm !== true) fail('Reset needs confirmation');
      sim.load(sim.freshWorld());
      sim.emit({ type: 'reset' });
      return { summary: 'Started over' };
    }
    case 'setFacilityFrozen': {
      if (cmd.frozen === w.settings.facilityFrozen) return { summary: cmd.frozen ? 'Facility already frozen' : 'Facility not frozen', quiet: true };
      w.settings.facilityFrozen = cmd.frozen;
      for (const c of w.characters) {
        if (c.status !== 'active') continue;
        if (cmd.frozen) {
          c.modeBeforeFreeze = c.autonomy;
          setMode(sim, c, 'frozen');
        } else {
          setMode(sim, c, c.modeBeforeFreeze && c.modeBeforeFreeze !== 'frozen' ? c.modeBeforeFreeze : c.modeBeforeFreeze ?? 'autonomous');
          c.modeBeforeFreeze = undefined;
        }
      }
      return { summary: cmd.frozen ? 'Entire facility frozen' : 'Facility unfrozen', inverse: { type: 'setFacilityFrozen', frozen: !cmd.frozen } };
    }
    case 'setAIEnabled': {
      const prev = w.settings.aiEnabled;
      w.settings.aiEnabled = !!cmd.enabled;
      return { summary: cmd.enabled ? 'AI decision-making enabled' : 'AI decision-making disabled (local behaviour only)', inverse: { type: 'setAIEnabled', enabled: prev } };
    }

    // ---------------------------------------------------------------- characters
    case 'createCharacter': {
      if (cmd.id && sim.character(cmd.id)) fail('A character with that id already exists');
      const c = buildCharacter(cmd.draft, cmd.id ?? newId(), sim.realNow());
      // Brought in at a spot on the map (the Library drops them where you are looking): the
      // nearest floor someone can stand on.
      const at = cmd.tile ? (sim.isFreeStandTile(cmd.tile.x, cmd.tile.y) ? { x: cmd.tile.x, y: cmd.tile.y } : sim.findFreeTileNear(cmd.tile, 24)) : null;
      if (cmd.tile && !at) fail('People need floor to stand on: build a room or lay a floor here first');
      const spot = at ? sim.room(w.facility.floors[0].areas[sim.grid.idx(at.x, at.y)]) : undefined;
      const home = cmd.roomId ?? (spot && !spot.outdoor ? spot.id : undefined);
      // Ready-made people name rooms of the original facility: on a map without them, they live
      // where they are brought in.
      if (c.residenceRoomId && !sim.room(c.residenceRoomId)) c.residenceRoomId = home && sim.room(home) ? home : undefined;
      if (c.workRoomId && !sim.room(c.workRoomId)) c.workRoomId = undefined;
      validateCharacter(sim, c);
      let where: string;
      if (at) {
        c.position = at;
        where = spot?.name ?? 'the map';
      } else {
        const roomId = cmd.roomId ?? c.residenceRoomId ?? 'res-a';
        const room = sim.room(roomId);
        if (!room) fail('Unknown room');
        const tile = sim.freeTileInRoom(room);
        if (!tile) fail(`${room.name} has no free space`);
        c.position = tile;
        where = room.name;
      }
      if (c.species === 'goat') c.leashAnchor = { ...c.position };
      w.characters.push(c);
      sim.ensureRuntime(c);
      return { summary: `Created ${displayName(c)} in ${where}`, createdId: c.id, inverse: { type: 'deleteCharacter', id: c.id } };
    }
    case 'updateCharacter': {
      const c = need(sim, cmd.id);
      const before = pickDraft(c, Object.keys(cmd.patch) as (keyof CharacterDraft)[]);
      const next = { ...c, ...sanitizeDraft(cmd.patch) } as Character;
      validateCharacter(sim, next);
      if (cmd.patch.autonomy && cmd.patch.autonomy !== c.autonomy) setMode(sim, c, cmd.patch.autonomy);
      Object.assign(c, sanitizeDraft({ ...cmd.patch, autonomy: undefined }));
      return { summary: `Edited ${displayName(c)} (${Object.keys(cmd.patch).join(', ')})`, inverse: { type: 'updateCharacter', id: c.id, patch: before } };
    }
    case 'deleteCharacter': {
      const c = need(sim, cmd.id);
      if (c.kind === 'director') fail('The Head Doctor cannot be deleted');
      const snapshot = snapshotOf(sim, c.id);
      sim.despawn(c.id);
      w.characters = w.characters.filter((x) => x.id !== c.id);
      w.memories = w.memories.filter((m) => m.characterId !== c.id);
      w.relationships = w.relationships.filter((r) => r.fromId !== c.id && r.toId !== c.id);
      for (const o of w.characters) if (o.objective?.targetCharacterId === c.id) o.objective = null;
      return { summary: `Deleted ${displayName(c)}`, inverse: { type: 'restoreCharacterSnapshot', ...snapshot } };
    }
    case 'restoreCharacterSnapshot': {
      const c = deepClone(cmd.character);
      if (sim.character(c.id)) fail('That character already exists');
      c.activity = null;
      w.characters.push(c);
      for (const m of cmd.memories ?? []) w.memories.push(deepClone(m));
      for (const r of cmd.relationships ?? []) {
        if (!w.relationships.some((x) => x.fromId === r.fromId && x.toId === r.toId)) w.relationships.push(deepClone(r));
      }
      sim.ensureRuntime(c);
      return { summary: `Restored ${displayName(c)}`, inverse: { type: 'deleteCharacter', id: c.id } };
    }
    case 'duplicateCharacter': {
      const src = need(sim, cmd.id);
      if (src.kind === 'director') fail('The Head Doctor cannot be duplicated');
      const id = cmd.newId ?? newId();
      if (sim.character(id)) fail('A character with that id already exists');
      const copy: Character = {
        ...deepClone(src),
        id,
        subjectNumber: nextCopyNumber(sim, src.subjectNumber),
        createdAt: sim.realNow(),
        activity: null,
        objective: null,
        decisions: [],
        isDemo: false,
        status: 'active',
        autonomy: src.autonomy === 'controlled' ? 'autonomous' : src.autonomy,
      };
      const here = sim.runtime.get(src.id)?.tile ?? src.position;
      const tile = sim.findFreeTileNear(here, 10);
      if (!tile) fail('No free space near the original');
      copy.position = tile;
      w.characters.push(copy);
      // A duplicate starts with the original's personal history but none of their recent life.
      for (const m of w.memories.filter((m) => m.characterId === src.id && m.category === 'personal_history')) {
        w.memories.push({ ...deepClone(m), id: newId(), characterId: id });
      }
      sim.ensureRuntime(copy);
      return { summary: `Duplicated ${displayName(src)} as ${copy.subjectNumber}`, createdId: id, inverse: { type: 'deleteCharacter', id } };
    }
    case 'archiveCharacter': {
      const c = needActive(sim, cmd.id);
      sim.despawn(c.id);
      c.status = 'archived';
      c.activity = null;
      return { summary: `Archived ${displayName(c)}`, inverse: { type: 'restoreCharacter', id: c.id } };
    }
    case 'restoreCharacter': {
      const c = need(sim, cmd.id);
      if (c.status === 'active') fail(`${displayName(c)} is already active`);
      // Home first; on a map without it, any room with space.
      const rooms = [sim.room(c.residenceRoomId), sim.room('res-a'), ...sim.world.facility.rooms.filter((r) => !r.outdoor), ...sim.world.facility.rooms.filter((r) => r.outdoor)].filter((r): r is NonNullable<typeof r> => !!r);
      let tile: ReturnType<typeof sim.freeTileInRoom> = null;
      for (const r of rooms) if ((tile = sim.freeTileInRoom(r))) break;
      if (!tile) fail('Build a room first');
      c.status = 'active';
      c.position = tile;
      if (c.species === 'goat') c.leashAnchor = { ...tile };
      c.activity = null;
      sim.ensureRuntime(c);
      return { summary: `Restored ${displayName(c)} from the archive`, inverse: { type: 'archiveCharacter', id: c.id } };
    }
    case 'setAutonomy': {
      const c = needActive(sim, cmd.id);
      if (!AUTONOMY_MODES.includes(cmd.mode)) fail('Unknown autonomy mode');
      const prev = c.autonomy;
      if (prev === cmd.mode) return { summary: `${displayName(c)} is already ${cmd.mode}`, quiet: true };
      setMode(sim, c, cmd.mode);
      return { summary: `${displayName(c)} set to ${cmd.mode.toUpperCase()}`, inverse: { type: 'setAutonomy', id: c.id, mode: prev } };
    }
    case 'teleport': {
      const c = needActive(sim, cmd.id);
      const rt = sim.runtime.get(c.id)!;
      const from = { ...rt.tile };
      let tile = cmd.tile;
      let where: string;
      if (cmd.roomId) {
        const room = sim.room(cmd.roomId);
        if (!room) fail('Unknown room');
        tile = sim.freeTileInRoom(room, rt) ?? undefined;
        if (!tile) fail(`${room.name} has no free space`);
        where = room.name;
      } else if (tile) {
        if (!sim.isFreeStandTile(tile.x, tile.y, c.id)) fail('That tile is not free');
        where = sim.room(sim.world.facility.floors[0].areas[sim.grid.idx(tile.x, tile.y)])?.name ?? 'the hallway';
      } else fail('Give a room or a tile');
      if (rt.conversationId) sim.endConversation(rt.conversationId, true);
      if (rt.addressId) sim.endAddress(rt.addressId, true);
      sim.endActivity(c, rt);
      sim.clearMovement(rt);
      const oi = sim.grid.idx(rt.tile.x, rt.tile.y);
      if (sim.occupancy.get(oi) === c.id) sim.occupancy.delete(oi);
      rt.tile = { ...tile! };
      rt.prev = { ...tile! };
      c.position = { ...tile! };
      if (c.species === 'goat') c.leashAnchor = { ...tile! };
      sim.occupancy.set(sim.grid.idx(tile!.x, tile!.y), c.id);
      rt.lastArea = sim.world.facility.floors[0].areas[sim.grid.idx(tile!.x, tile!.y)];
      // Moved in the map editor: set down there, nothing to remember.
      if (cmd.quiet) return { summary: `Moved ${displayName(c)} to ${where}`, inverse: { type: 'teleport', id: c.id, tile: from, quiet: true } };
      sim.addMemory({
        characterId: c.id,
        category: 'important_event',
        epistemic: 'experienced',
        content: `Suddenly found myself in ${where} with no memory of walking there.`,
        importance: 7,
        private: false,
        aboutCharacterIds: [],
        roomId: sim.room(rt.lastArea)?.id,
        tags: ['teleport', 'unexplained'],
        source: 'director',
      });
      return { summary: `Teleported ${displayName(c)} to ${where}`, inverse: { type: 'teleport', id: c.id, tile: from } };
    }
    case 'moveTo': {
      const c = needActive(sim, cmd.id);
      if (c.autonomy === 'frozen') fail(`${displayName(c)} is frozen`);
      const rt = sim.runtime.get(c.id)!;
      if (rt.conversationId) sim.endConversation(rt.conversationId, true);
      const planned = sim.planActivity(c, rt, 'goto', { tile: cmd.tile, source: c.autonomy === 'controlled' ? 'controlled' : 'director', durationMin: 1 });
      if (typeof planned === 'string') fail(planned);
      return { summary: `Ordered ${displayName(c)} to walk to (${cmd.tile.x}, ${cmd.tile.y})`, quiet: c.autonomy === 'controlled' };
    }
    case 'issueObjective': {
      const c = needActive(sim, cmd.id);
      const o = cmd.objective;
      if (!o.description?.trim()) fail('Describe the objective');
      if (o.targetRoomId && !sim.room(o.targetRoomId)) fail('Unknown room');
      if (o.targetCharacterId && (!sim.character(o.targetCharacterId) || o.targetCharacterId === c.id)) fail('Invalid target character');
      if (o.activity && !CHOOSABLE_ACTIVITIES.includes(o.activity) && o.activity !== 'goto') fail('Unknown activity');
      const prev = c.objective ? deepClone(c.objective) : null;
      const prevMode = c.autonomy;
      c.objective = { id: newId(), description: o.description.trim().slice(0, 200), activity: o.activity, targetRoomId: o.targetRoomId, targetCharacterId: o.targetCharacterId, issuedBy: 'director', issuedAt: sim.now, status: 'active' };
      if (c.autonomy !== 'frozen' && c.autonomy !== 'controlled') {
        c.autonomy = 'directed';
        const rt = sim.runtime.get(c.id)!;
        if (!rt.conversationId) {
          sim.endActivity(c, rt);
          sim.requestDecision(c, rt, 'objective');
        }
      }
      return {
        summary: `Objective for ${displayName(c)}: ${c.objective.description}`,
        inverse: prev ? undefined : { type: 'clearObjective', id: c.id },
        ...(prevMode !== c.autonomy && !prev ? {} : {}),
      };
    }
    case 'clearObjective': {
      const c = need(sim, cmd.id);
      if (!c.objective) return { summary: `${displayName(c)} has no objective`, quiet: true };
      c.objective = null;
      if (c.autonomy === 'directed') c.autonomy = 'autonomous';
      return { summary: `Cleared ${displayName(c)}'s objective` };
    }
    case 'overrideActivity': {
      const c = needActive(sim, cmd.id);
      if (c.autonomy === 'frozen') fail(`${displayName(c)} is frozen`);
      const rt = sim.runtime.get(c.id)!;
      if (rt.conversationId) sim.endConversation(rt.conversationId, true);
      const ok = sim.applyDecision(c, {
        activity: cmd.activity,
        roomId: cmd.roomId,
        targetCharacterId: cmd.targetCharacterId,
        reason: 'Director override',
        source: 'director',
      });
      if (!ok) fail(c.decisions[0]?.rejectionReason ?? 'That activity is not possible');
      return { summary: `Overrode ${displayName(c)}'s activity: ${c.activity?.label ?? cmd.activity}` };
    }

    // ---------------------------------------------------------------- memories & relationships
    case 'addMemory': {
      const m = cmd.memory;
      need(sim, m.characterId);
      if (!m.content?.trim()) fail('Memory content is empty');
      const mem = sim.addMemory({ ...m, content: m.content.trim().slice(0, 1000), importance: clamp(Math.round(m.importance ?? 5), 0, 10), source: 'director' });
      return { summary: `Added a memory to ${displayName(need(sim, m.characterId))}`, createdId: mem.id, inverse: { type: 'deleteMemory', id: mem.id } };
    }
    case 'updateMemory': {
      const mem = w.memories.find((m) => m.id === cmd.id);
      if (!mem) fail('Memory not found');
      const before: Partial<CharacterMemory> = {};
      for (const k of Object.keys(cmd.patch) as (keyof CharacterMemory)[]) (before as Record<string, unknown>)[k] = deepClone(mem[k]);
      Object.assign(mem, cmd.patch);
      if (cmd.patch.importance !== undefined) mem.importance = clamp(Math.round(mem.importance), 0, 10);
      return { summary: `Edited a memory of ${displayName(need(sim, mem.characterId))}`, inverse: { type: 'updateMemory', id: mem.id, patch: before } };
    }
    case 'deleteMemory': {
      const mem = w.memories.find((m) => m.id === cmd.id);
      if (!mem) fail('Memory not found');
      w.memories = w.memories.filter((m) => m.id !== cmd.id);
      return { summary: `Deleted a memory of ${displayName(need(sim, mem.characterId))}`, inverse: { type: 'restoreMemory', memory: deepClone(mem) } };
    }
    case 'restoreMemory': {
      if (w.memories.some((m) => m.id === cmd.memory.id)) fail('Memory already exists');
      need(sim, cmd.memory.characterId);
      w.memories.push(deepClone(cmd.memory));
      return { summary: 'Restored a memory', inverse: { type: 'deleteMemory', id: cmd.memory.id } };
    }
    case 'setRelationship': {
      const a = need(sim, cmd.fromId);
      const b = need(sim, cmd.toId);
      if (a.id === b.id) fail('A character has no relationship with themselves');
      const existed = !!sim.relationship(a.id, b.id);
      const r = sim.ensureRelationship(a.id, b.id);
      const before: Record<string, number> = {};
      for (const k of RELATIONSHIP_KEYS) {
        const v = cmd.values[k];
        if (v === undefined) continue;
        if (!Number.isFinite(v)) fail(`Invalid ${k}`);
        before[k] = existed ? r[k] : 0;
        r[k] = clamp(Math.round(v), 0, 100);
      }
      return { summary: `Set how ${displayName(a)} feels about ${displayName(b)}`, inverse: { type: 'setRelationship', fromId: a.id, toId: b.id, values: before } };
    }

    // ---------------------------------------------------------------- facility
    case 'setDoorLocked': {
      const d = w.facility.doors.find((x) => x.id === cmd.doorId);
      if (!d) fail('Door not found');
      if (d.locked === cmd.locked) return { summary: 'No change', quiet: true };
      if (cmd.locked) {
        // Never trap someone inside a door frame: refuse if a character stands on it.
        for (const t of d.tiles) if (sim.occupancy.has(sim.grid.idx(t.x, t.y))) fail('Someone is standing in the doorway');
      }
      d.locked = cmd.locked;
      return { summary: `${cmd.locked ? 'Locked' : 'Unlocked'} ${doorName(sim, d.id)}`, inverse: { type: 'setDoorLocked', doorId: d.id, locked: !cmd.locked } };
    }
    case 'setRoomAccess': {
      const room = sim.room(cmd.roomId);
      if (!room) fail('Unknown room');
      if (![0, 1, 2, 3].includes(cmd.accessLevel)) fail('Access level must be 0 to 3');
      const prev = room.accessLevel;
      room.accessLevel = cmd.accessLevel;
      for (const d of w.facility.doors) {
        if (d.areaA !== room.id && d.areaB !== room.id) continue;
        const levels = [d.areaA, d.areaB].map((a) => sim.room(a)?.accessLevel ?? 0);
        d.accessLevel = Math.max(...levels) as typeof d.accessLevel;
      }
      return { summary: `${room.name} now requires clearance ${cmd.accessLevel}`, inverse: { type: 'setRoomAccess', roomId: room.id, accessLevel: prev } };
    }
    case 'triggerEvent': {
      const def = SCENARIO_EVENTS.find((e) => e.kind === cmd.kind);
      if (!def) fail('Unknown event');
      if (cmd.roomId && !sim.room(cmd.roomId)) fail('Unknown room');
      startScenario(sim, cmd.kind, cmd.roomId, cmd.message, cmd.durationMin ?? def.defaultMinutes);
      return { summary: `Triggered: ${def.label}${cmd.roomId ? ` in ${sim.room(cmd.roomId)!.name}` : ''}` };
    }
    case 'editFacility': {
      let res: EditResult;
      try {
        res = applyFacilityEdit(w.facility, cmd.edit);
      } catch (err) {
        if (err instanceof FacilityEditError) fail(err.message);
        throw err;
      }
      // Solid furniture or a new wall never lands on someone.
      const covered: { x: number; y: number }[] = [...res.tiles];
      if (res.object?.blocking) for (let y = res.object.y; y < res.object.y + res.object.h; y++) for (let x = res.object.x; x < res.object.x + res.object.w; x++) covered.push({ x, y });
      if ((cmd.edit.op === 'setTile' && cmd.edit.tile === 'floor') || cmd.edit.op === 'paintFloor') covered.length = 0;
      // A whole layout set down or taken up: anyone in its way steps aside (applyFacilityChange).
      if (cmd.edit.op === 'placeLayout' || cmd.edit.op === 'removeLayout') covered.length = 0;
      for (const t of covered) if (sim.occupancy.has(sim.grid.idx(t.x, t.y))) fail('Someone is standing there');
      sim.applyFacilityChange(res.facility, res.shift);
      if (cmd.edit.op === 'initGrounds') return { summary: res.summary, quiet: true };
      return { summary: res.summary, inverse: { type: 'editFacility', edit: res.inverse }, createdId: res.object?.id };
    }
    case 'clearEvents': {
      for (const ev of [...w.activeEvents]) sim.endScenarioEvent(ev);
      return { summary: 'Cleared all active scenario events' };
    }

    // ---------------------------------------------------------------- experiments
    case 'saveExperiment': {
      const ex = saveExperiment(sim, cmd.experiment);
      return { summary: `Saved experiment "${ex.name}"`, createdId: ex.id, quiet: true };
    }
    case 'deleteExperiment': {
      const ex = deleteExperiment(sim, cmd.id);
      return { summary: `Deleted experiment "${ex.name}"` };
    }
    case 'startExperiment': {
      const ex = startExperiment(sim, cmd.id);
      return { summary: `Started "${ex.name}" (run ${ex.runNumber})` };
    }
    case 'pauseExperiment':
      return { summary: `Paused "${pauseExperiment(sim, cmd.id).name}"` };
    case 'resumeExperiment':
      return { summary: `Resumed "${resumeExperiment(sim, cmd.id).name}"` };
    case 'endExperiment': {
      const ex = endExperiment(sim, cmd.id, !!cmd.aborted);
      return { summary: `${cmd.aborted ? 'Aborted' : 'Ended'} "${ex.name}" run ${ex.runNumber}` };
    }
    case 'setPost': {
      const { ex, before } = setParticipantPost(sim, cmd.experimentId, cmd.characterId, cmd.post, cmd.conduct);
      const who = sim.character(cmd.characterId);
      const p = ex.participants.find((x) => x.characterId === cmd.characterId)!;
      const what = p.conduct === 'address' ? `speaks from ${p.post?.label ?? 'their place'}` : p.conduct === 'hold' ? `stays in ${p.post?.label ?? 'their place'}` : 'moves about';
      return { summary: `${who ? displayName(who) : 'Participant'} ${what} in "${ex.name}"`, inverse: { type: 'setPost', experimentId: ex.id, characterId: cmd.characterId, post: before.post, conduct: before.conduct } };
    }
    case 'setRunDocument': {
      const ex = sim.world.experiments.find((e) => e.id === cmd.id);
      const run = ex?.runs?.find((r) => r.runNumber === cmd.runNumber);
      if (!ex || !run) throw new ExperimentError('That run no longer exists');
      run.document = cmd.document;
      return { summary: `Report written for "${ex.name}" run ${run.runNumber}`, quiet: true };
    }
    case 'restartExperiment': {
      const ex = restartExperiment(sim, cmd.id);
      return { summary: `Restarted "${ex.name}" (run ${ex.runNumber})` };
    }
    case 'saveTemplate': {
      const t = cmd.template;
      if (!t.name?.trim()) fail('Name the template');
      const existing = w.templates.find((x) => x.id === t.id);
      if (existing?.builtIn) fail('Built-in templates cannot be changed; save a copy');
      const tpl = { ...deepClone(t), id: t.id || newId(), name: t.name.trim().slice(0, 120), builtIn: false };
      if (tpl.minParticipants < 1 || tpl.maxParticipants < tpl.minParticipants) fail('Participant limits are not valid');
      if (existing) Object.assign(existing, tpl);
      else w.templates.push(tpl);
      return { summary: `Saved template "${tpl.name}"`, createdId: tpl.id };
    }
    case 'deleteTemplate': {
      const t = w.templates.find((x) => x.id === cmd.id);
      if (!t) fail('Template not found');
      if (t.builtIn) fail('Built-in templates cannot be deleted');
      w.templates = w.templates.filter((x) => x.id !== cmd.id);
      return { summary: `Deleted template "${t.name}"` };
    }

    // ---------------------------------------------------------------- undo
    case 'undo': {
      const log = w.directorLog;
      const action = cmd.actionId ? log.find((a) => a.id === cmd.actionId) : [...log].reverse().find((a) => !a.undone && a.inverse);
      if (!action) fail('Nothing to undo');
      if (action.undone) fail('That action was already undone');
      if (!action.inverse) fail('That action cannot be undone');
      const r = applyDirectorCommand(sim, action.inverse as DirectorCommand, false);
      if (!r.ok) fail(`Could not undo: ${r.error}`);
      action.undone = true;
      sim.recordIncident('director', `Undid: ${action.summary}`, { source: 'director', severity: 1 });
      return { summary: `Undid: ${action.summary}` };
    }
  }
}

function setMode(sim: Simulation, c: Character, mode: Character['autonomy']): void {
  const rt = sim.runtime.get(c.id);
  c.autonomy = mode;
  if (!rt) return;
  if (mode === 'frozen') {
    sim.clearMovement(rt);
    rt.path = [];
    rt.pendingDecision = 0;
    rt.decisionToken++;
  } else if (mode === 'controlled') {
    if (rt.conversationId) sim.endConversation(rt.conversationId, true);
    sim.endActivity(c, rt);
    rt.pendingDecision = 0;
    rt.decisionToken++;
  } else if (mode === 'autonomous' && c.objective?.issuedBy === 'director') {
    // Objectives stay but are only pursued in DIRECTED mode.
  }
}

function doorName(sim: Simulation, id: string): string {
  const d = sim.world.facility.doors.find((x) => x.id === id)!;
  const n = (a: string) => sim.room(a)?.name ?? sim.world.facility.hallways.find((h) => h.id === a)?.name ?? a;
  return `the door between ${n(d.areaA)} and ${n(d.areaB)}`;
}

function nextCopyNumber(sim: Simulation, base: string): string {
  const root = base.replace(/-D\d+$/, '');
  for (let i = 2; i < 100; i++) {
    const s = `${root}-D${i}`;
    if (!sim.world.characters.some((c) => c.subjectNumber === s)) return s;
  }
  return `${root}-D${Date.now() % 1000}`;
}

function snapshotOf(sim: Simulation, id: string): { character: Character; memories: CharacterMemory[]; relationships: CharacterRelationship[] } {
  return {
    character: deepClone(sim.character(id)!),
    memories: deepClone(sim.world.memories.filter((m) => m.characterId === id)),
    relationships: deepClone(sim.world.relationships.filter((r) => r.fromId === id || r.toId === id)),
  };
}

const DRAFT_KEYS: (keyof CharacterDraft)[] = [
  'species',
  'kind',
  'firstName',
  'lastName',
  'subjectNumber',
  'title',
  'age',
  'genderPresentation',
  'occupation',
  'background',
  'appearance',
  'personality',
  'ai',
  'autonomy',
  'clearance',
  'residenceRoomId',
  'workRoomId',
  'isDemo',
];

function sanitizeDraft(d: CharacterDraft): CharacterDraft {
  const out: Record<string, unknown> = {};
  for (const k of DRAFT_KEYS) if (d[k] !== undefined) out[k] = deepClone(d[k]);
  return out as CharacterDraft;
}

function pickDraft(c: Character, keys: (keyof CharacterDraft)[]): CharacterDraft {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (DRAFT_KEYS.includes(k)) out[k] = deepClone(c[k]);
  return out as CharacterDraft;
}

export function buildCharacter(draft: CharacterDraft, id: string, createdAt: string): Character {
  const d = sanitizeDraft(draft);
  return {
    id,
    ...(d.species === 'goat' ? { species: d.species } : {}),
    kind: d.kind ?? 'subject',
    firstName: d.firstName ?? 'New',
    lastName: d.lastName ?? 'Subject',
    subjectNumber: d.subjectNumber ?? `S-${String(Math.floor(500 + Math.random() * 499))}`,
    title: d.title,
    age: d.age ?? 35,
    genderPresentation: d.genderPresentation ?? 'Unspecified',
    occupation: d.occupation ?? 'Test subject',
    background: d.background ?? '',
    appearance: {
      skinTone: '#c99a74',
      hairStyle: 'short',
      hairColor: '#3b2a1e',
      face: 'neutral',
      facialHair: 'none',
      clothing: 'jumpsuit',
      clothingColor: '#5b6347',
      accentColor: '#c8a24a',
      accessories: [],
      ...d.appearance,
    },
    personality: {
      confidence: 50,
      curiosity: 50,
      introversion: 50,
      sociability: 50,
      empathy: 50,
      humor: 50,
      competitiveness: 50,
      riskTolerance: 50,
      decisionTendencies: '',
      ...d.personality,
    },
    ai: { providerId: 'local', modelId: '', customInstructions: '', memoryDepth: 8, responseStyle: 'conversational', decisionFrequency: 'normal', ...d.ai },
    autonomy: d.autonomy ?? 'autonomous',
    clearance: d.clearance ?? 0,
    residenceRoomId: d.residenceRoomId ?? (d.kind === 'staff' ? 'res-b' : 'res-a'),
    workRoomId: d.workRoomId,
    status: 'active',
    isDemo: d.isDemo ?? false,
    createdAt,
    floorId: FLOOR_ID,
    position: { x: 0, y: 0 },
    facing: 'down',
    needs: { hunger: 75, energy: 80, social: 55, focus: 60, comfort: 70 },
    emotion: { mood: 'calm', valence: 5, arousal: 30, stress: 20 },
    activity: null,
    objective: null,
    decisions: [],
  };
}

function validateCharacter(sim: Simulation, c: Character): void {
  if (!c.firstName?.trim() || !c.lastName?.trim()) fail('First and last name are required');
  if (c.firstName.length > 40 || c.lastName.length > 40) fail('Names are limited to 40 characters');
  if (!Number.isFinite(c.age) || c.age < 18 || c.age > 110) fail('Age must be between 18 and 110');
  if (![0, 1, 2, 3].includes(c.clearance)) fail('Clearance must be 0 to 3');
  if (!AUTONOMY_MODES.includes(c.autonomy)) fail('Unknown autonomy mode');
  if (c.residenceRoomId && !sim.room(c.residenceRoomId)) fail('Unknown residence room');
  if (c.workRoomId && !sim.room(c.workRoomId)) fail('Unknown work room');
  if (c.kind === 'director' && sim.world.characters.some((o) => o.kind === 'director' && o.id !== c.id)) fail('There is only one Head Doctor');
  for (const k of ['confidence', 'curiosity', 'introversion', 'sociability', 'empathy', 'humor', 'competitiveness', 'riskTolerance'] as const) {
    const v = c.personality[k];
    if (!Number.isFinite(v) || v < 0 || v > 100) fail(`${k} must be 0 to 100`);
  }
  if (!Number.isFinite(c.ai.memoryDepth) || c.ai.memoryDepth < 1 || c.ai.memoryDepth > 30) fail('Memory depth must be 1 to 30');
  // Custom sprites and portraits are small images carried inside the save.
  for (const k of ['spriteUrl', 'portraitUrl'] as const) {
    const u = c.appearance[k];
    if (u === undefined || u === '') continue;
    if (!/^data:image\/(png|jpeg|webp);base64,/.test(u) && !/^https:\/\//.test(u)) fail('Custom images must be PNG, JPEG or WebP');
    if (u.length > 400_000) fail('That image is too large (keep custom sprites under about 300 KB)');
  }
}

// ---------------------------------------------------------------- scenario events

export function startScenario(sim: Simulation, kind: ScenarioEventState['kind'], roomId: string | undefined, message: string | undefined, minutes: number): void {
  const w = sim.world;
  const mins = clamp(Math.round(minutes), 1, 240);
  // Replace an existing event of the same kind.
  for (const ev of w.activeEvents.filter((e) => e.kind === kind)) sim.endScenarioEvent(ev);
  const ev: ScenarioEventState = { kind, startedAt: sim.now, endsAt: sim.now + mins, roomId, message: message?.slice(0, 200) };
  const label = SCENARIO_EVENTS.find((e) => e.kind === kind)!.label;
  const room = sim.room(roomId);
  if (kind === 'lockdown') {
    ev.previousLocks = w.facility.doors.filter((d) => d.locked).map((d) => d.id);
    for (const d of w.facility.doors) {
      const someoneInside = d.tiles.some((t) => sim.occupancy.has(sim.grid.idx(t.x, t.y)));
      if (!someoneInside) d.locked = true;
    }
  }
  w.activeEvents.push(ev);
  const chars = sim.activeCharacters().filter((c) => c.autonomy !== 'frozen');
  for (const c of chars) {
    const stress = kind === 'announcement' ? 2 : kind === 'strange-noise' ? 6 : kind === 'power-flicker' ? 8 : 15;
    c.emotion.stress = clamp(c.emotion.stress + stress * (1 - c.personality.confidence / 200), 0, 100);
    const content =
      kind === 'announcement'
        ? `The facility announcement said: "${message ?? 'Attention all personnel.'}"`
        : `${label}${room ? ` in ${room.name}` : ''}${message ? `: ${message}` : ''}.`;
    sim.addMemory({
      characterId: c.id,
      category: 'important_event',
      epistemic: kind === 'announcement' ? 'told' : 'experienced',
      content,
      importance: kind === 'announcement' ? 5 : 7,
      private: false,
      aboutCharacterIds: [],
      roomId: room?.id,
      tags: ['scenario', kind],
      source: 'system',
    });
    if (c.autonomy !== 'autonomous') continue;
    const rt = sim.runtime.get(c.id)!;
    if (rt.conversationId) continue;
    let reaction: { activity: 'investigate' | 'patrol' | 'rest'; roomId?: string } | null = null;
    if (kind === 'alarm' && c.kind === 'staff') reaction = { activity: room ? 'investigate' : 'patrol', roomId: room?.id };
    if (kind === 'strange-noise' && room && c.personality.curiosity >= 55) reaction = { activity: 'investigate', roomId: room.id };
    if (reaction) {
      sim.applyDecision(c, { activity: reaction.activity, roomId: reaction.roomId, reason: `Reacting to ${label.toLowerCase()}`, source: 'local' }, 6);
    } else if ((kind === 'alarm' || kind === 'blackout') && c.kind === 'subject' && c.personality.riskTolerance < 45) {
      if (c.residenceRoomId) sim.applyDecision(c, { activity: 'rest', roomId: c.residenceRoomId, reason: `Frightened by the ${label.toLowerCase()}`, source: 'local' }, 6);
    }
  }
  sim.recordIncident('scenario', `${label}${room ? ` in ${room.name}` : ''}${message ? `: "${message}"` : ''}.`, {
    roomId: room?.id,
    participants: [],
    source: 'director',
    severity: kind === 'announcement' ? 1 : 2,
  });
}
