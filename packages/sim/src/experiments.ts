/**
 * Experiment engine. Experiments are repeatable runs over the live simulation:
 *
 * start   → validates participants, gives each the run's AI model (kept and restored after), applies
 *           the template's starting conditions (reset familiarity, plant conflicting accounts, create
 *           a doppelgänger, trigger a change or an announcement, set a shared problem) and issues
 *           experiment objectives that bring participants together in the room
 * running → incidents involving participants are linked to the experiment; participants who drift
 *           off are brought back; pairs are nudged to talk now and then; the run ends by itself when
 *           its duration has passed
 * pause   → participants freeze in place; resume restores their autonomy
 * end     → everything the run changed is put back, metrics are measured (dialogue, decisions by
 *           source, memories formed, relationship changes), success is judged, and a report is
 *           written. Each run is kept, so runs with different models can be compared.
 */
import {
  deepClone,
  displayName,
  formatSimTime,
  newId,
  RELATIONSHIP_KEYS,
  type ActivityKind,
  type Character,
  type CharacterAISettings,
  type DialogueLine,
  type Experiment,
  type ExperimentDraft,
  type ExperimentEvent,
  type ExperimentParticipant,
  type ExperimentRun,
  type ExperimentRunMetrics,
  type ParticipantConduct,
  type ParticipantPost,
} from '@institute/shared';
import type { Simulation } from './engine';
import { applyDirectorCommand } from './director';

export class ExperimentError extends Error {}
const fail = (m: string): never => {
  throw new ExperimentError(m);
};

const MAX_EVENTS = 4000;

function event(sim: Simulation, ex: Experiment, kind: ExperimentEvent['kind'], summary: string, characterIds: string[] = []): void {
  sim.world.experimentEvents.push({ id: newId(), experimentId: ex.id, runNumber: ex.runNumber, simTime: sim.now, kind, summary, characterIds });
  if (sim.world.experimentEvents.length > MAX_EVENTS) sim.world.experimentEvents.splice(0, sim.world.experimentEvents.length - MAX_EVENTS);
}

const varOf = (ex: Experiment, key: string) => ex.variables.find((v) => v.key === key)?.value;

export function runningExperiments(sim: Simulation): Experiment[] {
  return sim.world.experiments.filter((e) => e.status === 'running' || e.status === 'paused');
}

/** The running experiment a set of characters belongs to (for linking incidents). */
export function experimentFor(sim: Simulation, ids: string[]): Experiment | undefined {
  if (!ids.length) return undefined;
  return sim.world.experiments.find((e) => e.status === 'running' && ids.some((id) => e.participants.some((p) => p.characterId === id) || e.restore?.createdIds.includes(id)));
}

// ------------------------------------------------------------------ drafts

export function saveExperiment(sim: Simulation, d: ExperimentDraft): Experiment {
  const w = sim.world;
  const existing = d.id ? w.experiments.find((e) => e.id === d.id) : undefined;
  if (existing && (existing.status === 'running' || existing.status === 'paused')) fail('End the run before editing the experiment');
  const tpl = d.templateId ? w.templates.find((t) => t.id === d.templateId) : undefined;
  if (d.templateId && !tpl) fail('Unknown template');
  const base: Experiment = existing ?? {
    id: d.id ?? newId(),
    templateId: tpl?.id,
    name: tpl?.name ?? 'New experiment',
    description: tpl?.description ?? '',
    category: tpl?.category ?? 'Custom',
    roomId: tpl?.defaultRoomId,
    scenario: tpl?.scenario ?? '',
    startingConditions: tpl?.startingConditions ?? '',
    durationMin: tpl?.defaultDurationMin ?? 60,
    variables: deepClone(tpl?.variables ?? []),
    successCriteria: tpl?.successCriteria ?? '',
    recording: { autoRecord: false, camera: 'room' },
    participants: [],
    status: 'draft',
    runNumber: 0,
    runs: [],
  };
  const next: Experiment = { ...base, ...Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)) } as Experiment;
  next.name = (next.name ?? '').trim().slice(0, 120) || 'Untitled experiment';
  if (!Number.isFinite(next.durationMin) || next.durationMin < 5 || next.durationMin > 24 * 60) fail('Duration must be 5 minutes to 24 hours');
  if (next.roomId && !sim.room(next.roomId)) fail('Unknown room');
  const seen = new Set<string>();
  for (const p of next.participants) {
    if (!sim.character(p.characterId)) fail('Unknown participant');
    if (seen.has(p.characterId)) fail('A character is listed twice');
    seen.add(p.characterId);
    // A place that isn't on the map is dropped (the participant then has none).
    if (p.post && (!sim.grid.inBounds(Math.round(p.post.tile?.x ?? -1), Math.round(p.post.tile?.y ?? -1)) || (p.post.objectId && !w.facility.objects.some((o) => o.id === p.post!.objectId)))) delete p.post;
    if (p.conduct && !['free', 'hold', 'address'].includes(p.conduct)) delete p.conduct;
  }
  if (existing) Object.assign(existing, next);
  else w.experiments.push(next);
  return existing ?? next;
}

/**
 * Give a participant a place and conduct, or take them away (post null, conduct 'free'). Allowed
 * during a run: they leave what the run had them doing (a talk, a seat) and take up the new place
 * straight away. Returns what they had before (for undo).
 */
export function setParticipantPost(sim: Simulation, id: string, characterId: string, post: ParticipantPost | null | undefined, conduct: ParticipantConduct | undefined): { ex: Experiment; before: { post: ParticipantPost | null; conduct: ParticipantConduct } } {
  const ex = need(sim, id);
  const p = ex.participants.find((x) => x.characterId === characterId) ?? fail('They are not in that experiment');
  const before = { post: p.post ? deepClone(p.post) : null, conduct: p.conduct ?? 'free' };
  if (post) {
    if (!sim.grid.inBounds(Math.round(post.tile?.x ?? -1), Math.round(post.tile?.y ?? -1))) fail('That place is not on the map');
    if (post.objectId && !sim.world.facility.objects.some((o) => o.id === post.objectId)) fail('That seat is gone');
    p.post = deepClone(post);
  } else if (post === null) delete p.post;
  if (conduct && !['free', 'hold', 'address'].includes(conduct)) fail('Unknown conduct');
  if (conduct === 'free') delete p.conduct;
  else if (conduct) p.conduct = conduct;
  const c = sim.character(characterId);
  const rt = c && sim.runtime.get(c.id);
  if (ex.status === 'running' && c && rt && c.status === 'active') {
    if (rt.conversationId) sim.endConversation(rt.conversationId, true);
    if (rt.addressId && p.conduct !== 'address') sim.endAddress(rt.addressId, true);
    if (c.objective?.issuedBy === 'experiment') {
      c.objective = null;
      sim.endActivity(c, rt);
    }
    if (p.post && (p.conduct === 'hold' || p.conduct === 'address')) keepPost(sim, ex, c, p);
  }
  return { ex, before };
}

export function deleteExperiment(sim: Simulation, id: string): Experiment {
  const ex = need(sim, id);
  if (ex.status === 'running' || ex.status === 'paused') fail('End the run before deleting the experiment');
  sim.world.experiments = sim.world.experiments.filter((e) => e.id !== id);
  sim.world.experimentEvents = sim.world.experimentEvents.filter((e) => e.experimentId !== id);
  return ex;
}

function need(sim: Simulation, id: string): Experiment {
  return sim.world.experiments.find((e) => e.id === id) ?? fail('Experiment not found');
}

// ------------------------------------------------------------------ run lifecycle

const relKey = (a: string, b: string) => `${a}>${b}`;

export function startExperiment(sim: Simulation, id: string): Experiment {
  const ex = need(sim, id);
  if (ex.status === 'running' || ex.status === 'paused') fail('This experiment is already running');
  const tpl = ex.templateId ? sim.world.templates.find((t) => t.id === ex.templateId) : undefined;
  const people = ex.participants.map((p) => sim.character(p.characterId)).filter((c): c is Character => !!c);
  if (!people.length) fail('Add at least one participant');
  if (tpl && (people.length < tpl.minParticipants || people.length > tpl.maxParticipants)) fail(`${tpl.name} needs ${tpl.minParticipants === tpl.maxParticipants ? tpl.minParticipants : `${tpl.minParticipants} to ${tpl.maxParticipants}`} participants`);
  for (const c of people) {
    if (c.status !== 'active') fail(`${displayName(c)} is archived`);
    const other = experimentFor(sim, [c.id]);
    if (other && other.id !== ex.id) fail(`${displayName(c)} is already in "${other.name}"`);
  }
  if (!ex.roomId) fail('Choose a location');
  const room = sim.room(ex.roomId)!;

  ex.runNumber += 1;
  ex.status = 'running';
  ex.startedAt = sim.now;
  ex.endedAt = undefined;
  const restore: Experiment['restore'] = {
    ai: {},
    autonomy: {},
    createdIds: [],
    relStart: {},
    memoryCount: {},
    decisionCount: {},
    incidentFrom: sim.world.nextIncidentNumber,
    lastNudge: sim.now,
  };
  ex.restore = restore;

  // Each participant thinks with the run's model; the old settings come back afterwards.
  for (const p of ex.participants) {
    const c = sim.character(p.characterId)!;
    restore.ai[c.id] = deepClone(c.ai);
    restore.autonomy[c.id] = c.autonomy;
    // Participants are escorted: they may enter the experiment room for the run.
    if (c.clearance < room.accessLevel) {
      (restore as unknown as { clearance: Record<string, number> }).clearance ??= {};
      (restore as unknown as { clearance: Record<string, number> }).clearance[c.id] = c.clearance;
      c.clearance = room.accessLevel;
    }
    if (p.providerId) c.ai = { ...c.ai, providerId: p.providerId, modelId: p.modelId ?? '' } as CharacterAISettings;
    else {
      p.providerId = c.ai.providerId;
      p.modelId = c.ai.modelId;
    }
    if (c.autonomy === 'frozen' || c.autonomy === 'controlled') c.autonomy = 'autonomous';
  }

  // Participants are brought to the room at the start of the run ("placed in the room").
  for (const c of people) {
    if (sim.areaOf(c) === room.id) continue;
    const rt = sim.runtime.get(c.id);
    if (rt?.conversationId) sim.endConversation(rt.conversationId, true);
    applyDirectorCommand(sim, { type: 'teleport', id: c.id, roomId: room.id }, false);
  }
  // People with a place start in it (the audience in their seats, the speaker at the podium).
  for (const p of ex.participants) {
    const c = sim.character(p.characterId);
    const rt = c && sim.runtime.get(c.id);
    if (!c || !rt || !p.post) continue;
    if (rt.tile.x === p.post.tile.x && rt.tile.y === p.post.tile.y) continue;
    if (!sim.isFreeStandTile(p.post.tile.x, p.post.tile.y, c.id)) continue;
    applyDirectorCommand(sim, { type: 'teleport', id: c.id, tile: { ...p.post.tile }, quiet: true }, false);
  }
  applyStartingConditions(sim, ex, people, room.id);
  for (const a of people) {
    restore.memoryCount[a.id] = sim.world.memories.filter((m) => m.characterId === a.id).length;
    restore.decisionCount[a.id] = a.decisions.length;
    for (const b of people) if (a.id !== b.id) restore.relStart[relKey(a.id, b.id)] = snapshotRel(sim, a.id, b.id);
  }
  gather(sim, ex, people);
  // Everyone in the run starts thinking out loud (in thought bubbles) within a few seconds.
  people.forEach((c, i) => {
    const rt = sim.runtime.get(c.id);
    if (rt) (rt as { nextThoughtStep: number }).nextThoughtStep = sim.step + 8 + i * 18;
  });
  event(sim, ex, 'start', `Run ${ex.runNumber} started in ${room.name} with ${people.map(displayName).join(', ')}`, people.map((c) => c.id));
  sim.recordIncident('experiment', `Experiment "${ex.name}" run ${ex.runNumber} started in ${room.name}`, { participants: people.map((c) => c.id), roomId: room.id, source: 'experiment', severity: 2, experimentId: ex.id });
  return ex;
}

function snapshotRel(sim: Simulation, a: string, b: string): Record<string, number> {
  const r = sim.relationship(a, b);
  const out: Record<string, number> = {};
  for (const k of RELATIONSHIP_KEYS) out[k] = r ? r[k] : 0;
  return out;
}

function tell(sim: Simulation, c: Character, content: string, ex: Experiment, importance = 7): void {
  sim.addMemory({ characterId: c.id, category: 'experiment', epistemic: 'told', content, importance, private: false, aboutCharacterIds: [], tags: ['experiment', ex.id], experimentId: ex.id, source: 'experiment' } as never);
}

function applyStartingConditions(sim: Simulation, ex: Experiment, people: Character[], roomId: string): void {
  const kind = ex.templateId ?? '';
  const room = sim.room(roomId)!;
  if (kind === 'tpl-stranger') {
    // Strangers: wipe what they know of each other for the run.
    for (const a of people)
      for (const b of people) {
        if (a.id === b.id) continue;
        const r = sim.ensureRelationship(a.id, b.id);
        for (const k of RELATIONSHIP_KEYS) r[k] = 0;
      }
    event(sim, ex, 'stimulus', 'Familiarity between participants reset to zero');
  } else if (kind === 'tpl-conflicting-records') {
    const ev = String(varOf(ex, 'event') ?? 'the incident on Level B-3');
    const versions = [
      `${ev} was an accident: a fuse failed and nobody was hurt.`,
      `${ev} was sabotage: someone inside cut the power deliberately.`,
      `${ev} never happened the way the files say; the logs were rewritten afterwards.`,
      `${ev} was a planned test, and the staff knew in advance.`,
    ];
    const n = Math.max(2, Math.min(4, Number(varOf(ex, 'versions') ?? 2)));
    people.forEach((c, i) => tell(sim, c, `I was told: ${versions[i % n]}`, ex, 8));
    event(sim, ex, 'stimulus', `Each participant was given one of ${n} accounts of ${ev}`);
  } else if (kind === 'tpl-doppelganger') {
    const src = people[0];
    const strength = Math.max(0, Math.min(100, Number(varOf(ex, 'inversion') ?? 70))) / 100;
    const copyId = newId();
    const tile = sim.findFreeTileNear(sim.runtime.get(src.id)?.tile ?? src.position, 10);
    if (tile) {
      const copy: Character = {
        ...deepClone(src),
        id: copyId,
        subjectNumber: `${src.subjectNumber}-D`,
        lastName: src.lastName,
        background: `${src.background} (An AI-generated duplicate created for an experiment.)`,
        createdAt: sim.realNow(),
        activity: null,
        objective: null,
        decisions: [],
        isDemo: false,
        status: 'active',
        autonomy: 'autonomous',
        position: tile,
      };
      const p = copy.personality as unknown as Record<string, number | string>;
      for (const k of Object.keys(p)) if (typeof p[k] === 'number') p[k] = Math.round((p[k] as number) * (1 - strength) + (100 - (p[k] as number)) * strength);
      copy.personality.decisionTendencies = `The opposite of ${src.firstName}'s usual instincts.`;
      sim.world.characters.push(copy);
      sim.ensureRuntime(copy);
      ex.restore!.createdIds.push(copyId);
      tell(sim, src, 'There is someone here who looks exactly like me.', ex, 9);
      event(sim, ex, 'stimulus', `A duplicate of ${displayName(src)} with an inverted personality was created`, [copyId]);
      people.push(copy);
    }
  } else if (kind === 'tpl-empty-room') {
    const change = String(varOf(ex, 'change') ?? 'blackout');
    const k = change === 'noise' ? 'strange-noise' : change === 'flicker' ? 'power-flicker' : 'blackout';
    event(sim, ex, 'stimulus', `Scheduled change: ${change}`);
    // The change comes a few minutes in, once they have settled.
    ex.restore!.lastNudge = sim.now;
    (ex.restore as unknown as { pendingChange?: { at: number; kind: string } }).pendingChange = { at: sim.now + 8, kind: k };
  } else if (kind === 'tpl-collective') {
    const problem = String(varOf(ex, 'problem') ?? 'a facility problem');
    for (const c of people) tell(sim, c, `We have been asked to agree how to: ${problem}.`, ex, 8);
    event(sim, ex, 'stimulus', `Problem set: ${problem}`);
  } else if (kind === 'tpl-mystery') {
    sim.startScenarioFromExperiment('strange-noise', roomId, undefined, 10);
    for (const c of people) tell(sim, c, `Something unexplained happened in ${room.name}. I should find out what.`, ex, 8);
    event(sim, ex, 'stimulus', `An unexplained noise in ${room.name}`);
  } else if (kind === 'tpl-new-director') {
    const name = String(varOf(ex, 'new_director') ?? 'a new Director');
    sim.startScenarioFromExperiment('announcement', undefined, `Attention: effective immediately, ${name} assumes direction of the Institute.`, 1);
    for (const c of people) tell(sim, c, `The PA said ${name} is now in charge of the Institute.`, ex, 8);
    event(sim, ex, 'stimulus', `Announcement: ${name} is the new Director`);
  }
  if (ex.scenario.trim() && !kind) for (const c of people) tell(sim, c, ex.scenario.trim().slice(0, 300), ex, 6);
}

/**
 * Bring participants to the room; once there, the first of each pair goes to talk to the second
 * (only one of them seeks the other, so they do not chase each other round the room). With an odd
 * number, the last one joins the pair before. `hold` also gives everyone else in the room something
 * to do there (at the start and at each nudge); between nudges they are left to their own minds.
 */
function gather(sim: Simulation, ex: Experiment, everyone: Character[], talk = true, hold = true): void {
  const roomId = ex.roomId!;
  const roomName = sim.room(roomId)!.name;
  const inRoom = (c: Character) => sim.areaOf(c) === roomId;
  const kind = ex.templateId;
  const purposes = sim.room(roomId)!.purposes as string[];
  // People with a place (a seat, the podium) keep to it; only the others pair up to talk.
  const part = (c: Character) => ex.participants.find((p) => p.characterId === c.id);
  for (const c of everyone) {
    const p = part(c);
    if (p && (p.conduct === 'hold' || p.conduct === 'address')) keepPost(sim, ex, c, p);
  }
  const people = everyone.filter((c) => !part(c) || !part(c)!.conduct || part(c)!.conduct === 'free');
  const solo: ActivityKind =
    kind === 'tpl-mystery' || kind === 'tpl-empty-room' ? 'investigate' : kind === 'tpl-collective' && purposes.includes('work') ? 'work' : purposes.includes('experiment') && people.length === 1 ? 'experiment' : 'idle';
  people.forEach((c, i) => {
    if (c.autonomy === 'frozen' || c.status !== 'active') return;
    if (c.objective?.status === 'active' && c.objective.issuedBy === 'experiment') return;
    const rt = sim.runtime.get(c.id);
    if (rt?.conversationId) return;
    const partner = people.length > 1 ? people[i % 2 === 0 ? (i + 1 < people.length ? i + 1 : i - 1) : i - 1] : undefined;
    let o: { activity: ActivityKind; targetRoomId?: string; targetCharacterId?: string; description: string };
    if (!inRoom(c)) o = { activity: 'goto', targetRoomId: roomId, description: `${ex.name}: go to ${roomName}` };
    else if (talk && partner && i % 2 === 0 && inRoom(partner)) o = { activity: 'socialize', targetCharacterId: partner.id, description: `${ex.name}: talk with ${displayName(partner)}` };
    else if (!hold) return;
    else o = { activity: solo, targetRoomId: roomId, description: `${ex.name}: ${solo} in ${roomName}` };
    c.objective = { id: newId(), ...o, issuedBy: 'experiment', issuedAt: sim.now, status: 'active' };
    if (rt) {
      sim.endActivity(c, rt);
      sim.requestDecision(c, rt, 'objective');
    }
  });
}

/** Is this character at their post (on its tile)? */
function atPost(sim: Simulation, c: Character, post: ParticipantPost): boolean {
  const rt = sim.runtime.get(c.id);
  return !!rt && rt.tile.x === post.tile.x && rt.tile.y === post.tile.y && !rt.next;
}

/**
 * Keep a participant at their post for the run: there (seated if it is a seat; standing, facing
 * the room, at a podium) for as long as the run lasts. No pairing up, no wandering off; their own
 * model isn't asked where to go meanwhile (they listen; a speaker speaks, see tickSpeeches).
 */
function keepPost(sim: Simulation, ex: Experiment, c: Character, p: ExperimentParticipant): void {
  if (c.autonomy === 'frozen' || c.status !== 'active' || !p.post) return;
  if (c.objective?.status === 'active' && c.objective.issuedBy === 'experiment' && (c.objective.targetSpot || c.objective.targetTile)) return;
  const rt = sim.runtime.get(c.id);
  if (!rt || rt.conversationId) return;
  const post = p.post;
  const obj = post.objectId ? sim.world.facility.objects.find((o) => o.id === post.objectId) : undefined;
  const spot = obj && post.spotIndex !== undefined ? obj.spots[post.spotIndex] : undefined;
  const seat = !!spot?.activities.includes('rest');
  const activity: ActivityKind = seat ? 'rest' : spot ? (spot.activities.includes('observe') ? 'observe' : spot.activities[0] ?? 'idle') : 'idle';
  const left = Math.max(5, Math.ceil(ex.durationMin - (sim.now - (ex.startedAt ?? sim.now))) + 2);
  const where = post.label ?? (seat ? 'their seat' : 'their place');
  c.objective = {
    id: newId(),
    description: `${ex.name}: ${p.conduct === 'address' ? `speak from ${where}` : `stay in ${where}`}`,
    activity,
    targetRoomId: ex.roomId,
    ...(spot ? { targetSpot: { objectId: obj!.id, index: post.spotIndex! } } : { targetTile: { ...post.tile } }),
    ...(post.facing ? { facing: post.facing } : {}),
    durationMin: Math.min(720, left),
    issuedBy: 'experiment',
    issuedAt: sim.now,
    status: 'active',
  };
  sim.endActivity(c, rt);
  sim.requestDecision(c, rt, 'objective');
}

/**
 * Speakers address the room from their post, part by part, with a short pause between parts;
 * everyone in the room hears it. Each part carries on from what was said before.
 */
function tickSpeeches(sim: Simulation, ex: Experiment, r: NonNullable<Experiment['restore']>): void {
  const speakers = ex.participants.filter((p) => p.conduct === 'address');
  if (!speakers.length) return;
  r.speeches ??= {};
  for (const p of speakers) {
    const c = sim.character(p.characterId);
    if (!c || c.status !== 'active' || c.autonomy === 'frozen') continue;
    const st = (r.speeches[c.id] ??= { part: 0, next: (ex.startedAt ?? sim.now) + 1, said: [], speaking: false });
    if (sim.isAddressing(c.id)) continue;
    if (st.speaking) {
      // A part just finished: what was said, and a pause before the next.
      st.speaking = false;
      st.said.push(...(sim.lastAddress.get(c.id) ?? []));
      st.said = st.said.slice(-16);
      st.next = sim.now + 3;
    }
    if (sim.now < st.next) continue;
    if (p.post && !atPost(sim, c, p.post)) continue;
    const room = ex.roomId!;
    const listeners = sim.world.characters.filter((o) => o.id !== c.id && o.status === 'active' && sim.areaOf(o) === room);
    if (!listeners.length) continue;
    if (sim.startAddress(c, listeners, { part: st.part + 1, earlier: st.said, experimentId: ex.id, scenario: sim.experimentSituation(c) })) {
      st.part++;
      st.speaking = true;
      if (st.part === 1) event(sim, ex, 'stimulus', `${displayName(c)} began to address the room`, [c.id]);
    } else st.next = sim.now + 1;
  }
}

/** Called by the engine every few steps. */
export function tickExperiments(sim: Simulation): void {
  for (const ex of sim.world.experiments) {
    if (ex.status !== 'running' || ex.startedAt === undefined) continue;
    const r = ex.restore;
    const pending = (r as unknown as { pendingChange?: { at: number; kind: string } })?.pendingChange;
    if (pending && sim.now >= pending.at) {
      sim.startScenarioFromExperiment(pending.kind as never, ex.roomId, undefined, 10);
      event(sim, ex, 'stimulus', `The change happened: ${pending.kind}`);
      (r as unknown as { pendingChange?: unknown }).pendingChange = undefined;
    }
    if (sim.now - ex.startedAt >= ex.durationMin) {
      endExperiment(sim, ex.id, false);
      continue;
    }
    // Keep participants in the room and on task; every so often the pairs talk again.
    if (r) {
      const people = [...ex.participants.map((p) => sim.character(p.characterId)), ...r.createdIds.map((id) => sim.character(id))].filter((c): c is Character => !!c && c.status === 'active');
      const talk = sim.now - r.lastNudge >= 12;
      if (talk) {
        r.lastNudge = sim.now;
        // Release the waiting objectives so the next pairing can start (not anyone's post).
        for (const c of people) if (c.objective?.issuedBy === 'experiment' && c.objective.activity !== 'goto' && c.objective.activity !== 'socialize' && !c.objective.targetSpot && !c.objective.targetTile) c.objective = null;
      }
      gather(sim, ex, people, true, talk);
      tickSpeeches(sim, ex, r);
    }
  }
}

export function pauseExperiment(sim: Simulation, id: string): Experiment {
  const ex = need(sim, id);
  if (ex.status !== 'running') fail('Only a running experiment can be paused');
  ex.status = 'paused';
  ex.restore!.pausedAutonomy = {};
  for (const p of ex.participants) {
    const c = sim.character(p.characterId);
    if (!c) continue;
    ex.restore!.pausedAutonomy[c.id] = c.autonomy;
    c.autonomy = 'frozen';
  }
  event(sim, ex, 'pause', 'Run paused: participants frozen');
  return ex;
}

export function resumeExperiment(sim: Simulation, id: string): Experiment {
  const ex = need(sim, id);
  if (ex.status !== 'paused') fail('This experiment is not paused');
  ex.status = 'running';
  for (const [cid, mode] of Object.entries(ex.restore?.pausedAutonomy ?? {})) {
    const c = sim.character(cid);
    if (c) c.autonomy = mode as Character['autonomy'];
  }
  ex.restore!.pausedAutonomy = undefined;
  event(sim, ex, 'resume', 'Run resumed');
  return ex;
}

export function endExperiment(sim: Simulation, id: string, aborted: boolean): Experiment {
  const ex = need(sim, id);
  if (ex.status !== 'running' && ex.status !== 'paused') fail('This experiment is not running');
  if (ex.status === 'paused') resumeExperiment(sim, id);
  const r = ex.restore!;
  ex.endedAt = sim.now;
  const run = measure(sim, ex, aborted);
  // Put back what the run changed.
  for (const p of ex.participants) {
    const c = sim.character(p.characterId);
    if (!c) continue;
    if (r.ai[c.id]) c.ai = r.ai[c.id] as CharacterAISettings;
    const cl = (r as unknown as { clearance?: Record<string, number> }).clearance?.[c.id];
    if (cl !== undefined) c.clearance = cl as Character['clearance'];
    if (c.objective?.issuedBy === 'experiment') c.objective = null;
    const mode = r.autonomy[c.id] as Character['autonomy'] | undefined;
    c.autonomy = mode === 'directed' ? 'autonomous' : (mode ?? 'autonomous');
  }
  for (const cid of r.createdIds) {
    const c = sim.character(cid);
    if (c) sim.removeCharacterForExperiment(cid);
  }
  ex.status = aborted ? 'aborted' : 'completed';
  (ex.runs ??= []).push(run);
  ex.report = run.report;
  ex.restore = undefined;
  event(sim, ex, 'end', `Run ${ex.runNumber} ${aborted ? 'aborted' : 'completed'}: ${run.successNote}`);
  sim.recordIncident('experiment', `Experiment "${ex.name}" run ${ex.runNumber} ${aborted ? 'aborted' : 'completed'}. ${run.successNote}`, {
    participants: ex.participants.map((p) => p.characterId),
    roomId: ex.roomId,
    source: 'experiment',
    severity: 2,
    experimentId: ex.id,
  });
  return ex;
}

export function restartExperiment(sim: Simulation, id: string): Experiment {
  const ex = need(sim, id);
  if (ex.status === 'running' || ex.status === 'paused') endExperiment(sim, id, true);
  return startExperiment(sim, id);
}

// ------------------------------------------------------------------ measuring and reports

function measure(sim: Simulation, ex: Experiment, aborted: boolean): ExperimentRun {
  const r = ex.restore!;
  const ids = new Set([...ex.participants.map((p) => p.characterId), ...r.createdIds]);
  const incidents = sim.world.incidents.filter((i) => i.number >= r.incidentFrom && (i.experimentId === ex.id || i.participants.some((p) => ids.has(p))));
  const dialogue: DialogueLine[] = incidents.flatMap((i) => i.dialogue).filter((l) => ids.has(l.speakerId));
  const conversations = incidents.filter((i) => i.category === 'conversation' && i.dialogue.length).length;
  let ai = 0;
  let local = 0;
  let rejected = 0;
  let memories = 0;
  for (const p of ex.participants) {
    const c = sim.character(p.characterId);
    if (!c) continue;
    const before = r.decisionCount[c.id] ?? 0;
    // decisions are newest first
    const fresh = c.decisions.slice(0, Math.max(0, c.decisions.length - before));
    for (const d of fresh) {
      if (!d.accepted) rejected++;
      else if (d.source === 'ai') ai++;
      else if (d.source === 'local') local++;
    }
    memories += Math.max(0, sim.world.memories.filter((m) => m.characterId === c.id).length - (r.memoryCount[c.id] ?? 0));
  }
  const relationshipDelta: ExperimentRunMetrics['relationshipDelta'] = {};
  for (const [key, start] of Object.entries(r.relStart)) {
    const [a, b] = key.split('>');
    if (!sim.character(a) || !sim.character(b)) continue;
    const now = snapshotRel(sim, a, b);
    const d: Record<string, number> = {};
    for (const k of RELATIONSHIP_KEYS) if (now[k] !== start[k]) d[k] = Math.round(now[k] - start[k]);
    relationshipDelta[key] = d;
  }
  const metrics: ExperimentRunMetrics = { lines: dialogue.length, conversations, aiDecisions: ai, localDecisions: local, rejectedDecisions: rejected, memoriesFormed: memories, incidents: incidents.length, relationshipDelta };
  const { success, note } = judge(ex, metrics, dialogue, aborted);
  const run: ExperimentRun = {
    runNumber: ex.runNumber,
    status: aborted ? 'aborted' : 'completed',
    startedAt: ex.startedAt!,
    endedAt: sim.now,
    participants: deepClone(ex.participants),
    variables: deepClone(ex.variables),
    metrics,
    success,
    successNote: note,
    dialogue: dialogue.slice(-80),
    incidentIds: incidents.map((i) => i.id).slice(-200),
    report: '',
  };
  run.report = experimentReport(sim, ex, run);
  return run;
}

/** Rough, transparent success checks per template; the report always shows the evidence. */
function judge(ex: Experiment, m: ExperimentRunMetrics, dialogue: DialogueLine[], aborted: boolean): { success: boolean | null; note: string } {
  if (aborted) return { success: null, note: 'Aborted before the end; not judged.' };
  const famUp = Object.values(m.relationshipDelta).some((d) => (d.familiarity ?? 0) > 0);
  const text = dialogue.map((l) => l.text.toLowerCase()).join(' ');
  switch (ex.templateId) {
    case 'tpl-stranger':
      return famUp && m.lines > 0 ? { success: true, note: `They spoke (${m.lines} lines) and became familiar.` } : { success: false, note: 'They never really met.' };
    case 'tpl-conflicting-records':
      return m.lines >= 4 ? { success: true, note: `The accounts were discussed (${m.lines} lines).` } : { success: false, note: 'The contradiction never came up.' };
    case 'tpl-doppelganger':
      return m.lines > 0 ? { success: true, note: 'The original and the duplicate interacted.' } : { success: false, note: 'They did not interact.' };
    case 'tpl-empty-room':
      return m.incidents > 2 ? { success: true, note: 'The change was noticed and acted on.' } : { success: false, note: 'Little reaction to the change.' };
    case 'tpl-collective':
      return m.conversations >= 2 && /agree|plan|ration|share|we should|let's/.test(text) ? { success: true, note: 'The group discussed a plan.' } : { success: m.conversations >= 2 ? null : false, note: m.conversations >= 2 ? 'They talked; agreement unclear.' : 'Not enough discussion.' };
    case 'tpl-mystery':
      return m.lines >= 2 ? { success: true, note: 'Participants compared what they found.' } : { success: false, note: 'No conclusions were compared.' };
    case 'tpl-new-director':
      return m.lines >= 2 ? { success: true, note: 'The news was discussed.' } : { success: false, note: 'The announcement was ignored.' };
    default:
      return { success: null, note: `${m.lines} lines of dialogue, ${m.incidents} incidents.` };
  }
}

export function experimentReport(sim: Simulation, ex: Experiment, run: ExperimentRun): string {
  const name = (id: string) => {
    const c = sim.character(id);
    return c ? displayName(c) : 'someone (removed)';
  };
  const m = run.metrics;
  const lines: string[] = [];
  lines.push(`# ${ex.name} — run ${run.runNumber}`);
  lines.push('');
  lines.push(`${ex.category} · ${sim.room(ex.roomId ?? '')?.name ?? 'no location'} · ${formatSimTime(run.startedAt)} → ${formatSimTime(run.endedAt)} (${Math.round(run.endedAt - run.startedAt)} min) · ${run.status}`);
  lines.push('');
  if (ex.scenario) lines.push(`**Scenario.** ${ex.scenario}`, '');
  if (ex.successCriteria) lines.push(`**Success criteria.** ${ex.successCriteria}`, '');
  lines.push(`**Result.** ${run.success === true ? 'Met' : run.success === false ? 'Not met' : 'Not judged'} — ${run.successNote}`, '');
  lines.push('## Participants', '');
  for (const p of run.participants) lines.push(`- ${name(p.characterId)}${p.role ? ` (${p.role})` : ''} — ${p.providerId}${p.modelId ? ` / ${p.modelId}` : ''}`);
  if (run.variables.length) {
    lines.push('', '## Variables', '');
    for (const v of run.variables) lines.push(`- ${v.label}: ${String(v.value)}`);
  }
  lines.push('', '## Measures', '');
  lines.push(`- Dialogue: ${m.lines} lines in ${m.conversations} conversations`);
  lines.push(`- Decisions: ${m.aiDecisions} by AI, ${m.localDecisions} local, ${m.rejectedDecisions} rejected by the engine`);
  lines.push(`- Memories formed: ${m.memoriesFormed}`);
  lines.push(`- Incidents linked: ${m.incidents}`);
  const rel = Object.entries(m.relationshipDelta).filter(([, d]) => Object.keys(d).length);
  if (rel.length) {
    lines.push('', '## Relationship changes', '');
    for (const [k, d] of rel) {
      const [a, b] = k.split('>');
      lines.push(`- ${name(a)} → ${name(b)}: ${Object.entries(d).map(([kk, v]) => `${kk} ${v > 0 ? '+' : ''}${v}`).join(', ')}`);
    }
  }
  if (run.dialogue.length) {
    lines.push('', '## Dialogue', '');
    for (const l of run.dialogue.slice(-40)) lines.push(`- ${formatSimTime(l.at, false)} **${name(l.speakerId)}**: ${l.text}${l.source === 'ai' && l.model ? ` _(${l.model})_` : ''}`);
  }
  return lines.join('\n');
}
