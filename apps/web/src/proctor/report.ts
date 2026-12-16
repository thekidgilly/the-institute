/**
 * The experiment document: when a run finishes, Proctor writes it up (Kimi, from what actually
 * happened: the run's dialogue, events, measures and relationship changes, and who everyone was),
 * and the write-up is kept on the run (`ExperimentRun.document`). Signed out or offline, the app
 * writes a plainer one from the same evidence. Quotes are kept only if they were really said.
 */
import { displayName, formatSimTime, type Experiment, type ExperimentRun, type RunDocument, type WorldView } from '@institute/shared';
import { create } from 'zustand';
import { useStore } from '../store/store';
import { parseJson, PROCTOR_MODEL, relayCaller, type Caller } from './brain';

export interface ReportInput {
  experiment: {
    title: string;
    category: string;
    description: string;
    scenario: string;
    startingConditions: string;
    successCriteria: string;
    room: string;
    run: number;
    plannedMin: number;
    ranMin: number;
    status: string;
    engineVerdict: string;
  };
  participants: { id: string; name: string; role: string; occupation: string; background: string; mission: string; secret?: string; model: string }[];
  measures: Omit<ExperimentRun['metrics'], 'relationshipDelta'>;
  relationshipChanges: { from: string; to: string; changes: Record<string, number> }[];
  events: string[];
  dialogue: { speakerId: string; speaker: string; text: string }[];
}

/** Everything the write-up may draw on, read from the world. */
export function reportInput(world: WorldView, ex: Experiment, run: ExperimentRun): ReportInput {
  const name = (id: string) => {
    const c = world.characters.find((x) => x.id === id);
    return c ? displayName(c) : 'someone (removed)';
  };
  const ids = new Set(run.incidentIds);
  const events = world.incidents
    .filter((i) => ids.has(i.id) && !/crossed paths for the first time|was not interested/.test(i.summary))
    .slice(-40)
    .map((i) => `${formatSimTime(i.simTime)} ${i.summary}`);
  const { relationshipDelta, ...measures } = run.metrics;
  return {
    experiment: {
      title: ex.name,
      category: ex.category,
      description: ex.description,
      scenario: ex.scenario,
      startingConditions: ex.startingConditions,
      successCriteria: ex.successCriteria,
      room: world.facility.rooms.find((r) => r.id === ex.roomId)?.name ?? 'no room',
      run: run.runNumber,
      plannedMin: ex.durationMin,
      ranMin: Math.round(run.endedAt - run.startedAt),
      status: run.status,
      engineVerdict: run.successNote,
    },
    participants: run.participants.map((p) => {
      const c = world.characters.find((x) => x.id === p.characterId);
      const secret = world.memories.find((m) => m.characterId === p.characterId && m.private && m.tags.includes('secret'))?.content;
      return {
        id: p.characterId,
        name: name(p.characterId),
        role: p.role,
        occupation: c?.occupation ?? '',
        background: (c?.background ?? '').slice(0, 500),
        mission: (c?.ai.customInstructions ?? '').slice(0, 700),
        ...(secret ? { secret: secret.slice(0, 300) } : {}),
        model: p.modelId || p.providerId,
      };
    }),
    measures,
    relationshipChanges: Object.entries(relationshipDelta)
      .filter(([, d]) => Object.keys(d).length)
      .map(([k, changes]) => {
        const [a, b] = k.split('>');
        return { from: name(a), to: name(b), changes };
      }),
    events,
    dialogue: run.dialogue.map((l) => ({ speakerId: l.speakerId, speaker: name(l.speakerId), text: l.text })),
  };
}

export function reportPrompt(): string {
  return `You are Proctor, the research assistant of Artificial Kontrol, writing the official report of a finished experiment run with AI-driven characters, for the Director. Write like a sharp research lead: specific, evidence-based, readable. Use only what the input shows (the dialogue, events, measures and relationship changes); never invent events or lines. The participants' secrets and missions are known to you and the Director, not to the other participants: say how they played out.

Answer with ONE JSON object and nothing else:
{
  "verdict": "met | partly | not-met | inconclusive (against the success criteria, from the evidence)",
  "verdictNote": "one or two sentences: why",
  "summary": "executive summary, 3 to 5 sentences: what was tested, what happened, the outcome, what it shows",
  "overview": "2 to 4 sentences: the setup, the stakes, who took part and why it was designed this way",
  "findings": [{"title": "short", "detail": "2 to 3 sentences with the evidence"}],
  "highlights": [{"speakerId": "id from dialogue", "quote": "copied word for word from one dialogue line (it may be a part of one)", "note": "one sentence: why it matters"}],
  "participants": [{"id": "participant id", "assessment": "2 to 3 sentences: how they played their role, their mission and secret, how they changed"}],
  "turningPoints": ["the moments the run turned on, in order, one sentence each"],
  "recommendations": ["next runs or changes worth trying, one sentence each"]
}
3 to 5 findings, 3 to 6 highlights (none if there was no dialogue), every participant, 2 to 5 turning points, 2 to 4 recommendations. No emoji, no markdown.`;
}

const norm = (s: string) => s.toLowerCase().replace(/[“”"‘’'`]/g, '').replace(/\s+/g, ' ').trim();
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const list = (v: unknown) => (Array.isArray(v) ? v : []);

/** Make a model's write-up safe: known values only, quotes that were really said. */
export function checkDocument(raw: Record<string, unknown>, input: ReportInput, model?: string): RunDocument {
  const fallback = plainDocument(input);
  const verdict = (['met', 'partly', 'not-met', 'inconclusive'] as const).find((v) => v === raw.verdict) ?? fallback.verdict;
  const lines = input.dialogue.map((l) => ({ ...l, n: norm(l.text) }));
  const highlights = list(raw.highlights)
    .map((h) => {
      const o = (h ?? {}) as Record<string, unknown>;
      const quote = str(o.quote, 400);
      const q = norm(quote);
      const line = q.length >= 8 ? lines.find((l) => l.n.includes(q) && (!o.speakerId || l.speakerId === o.speakerId)) ?? lines.find((l) => l.n.includes(q)) : undefined;
      return line ? { speakerId: line.speakerId, speaker: line.speaker, quote: quote.replace(/^["“]|["”]$/g, ''), note: str(o.note, 300) } : null;
    })
    .filter((h): h is NonNullable<typeof h> => !!h)
    .slice(0, 6);
  const people = input.participants.map((p) => {
    const o = list(raw.participants).find((x) => (x as { id?: unknown })?.id === p.id || (x as { name?: unknown })?.name === p.name) as Record<string, unknown> | undefined;
    return { characterId: p.id, name: p.name, assessment: str(o?.assessment, 700) || fallback.participants.find((f) => f.characterId === p.id)!.assessment };
  });
  const findings = list(raw.findings)
    .map((f) => ({ title: str((f as Record<string, unknown>)?.title, 90), detail: str((f as Record<string, unknown>)?.detail, 700) }))
    .filter((f) => f.title && f.detail)
    .slice(0, 6);
  const strings = (v: unknown, n: number) => list(v).map((x) => str(x, 400)).filter(Boolean).slice(0, n);
  return {
    writtenAt: new Date().toISOString(),
    by: 'ai',
    ...(model ? { model } : {}),
    verdict,
    verdictNote: str(raw.verdictNote, 500) || fallback.verdictNote,
    summary: str(raw.summary, 1500) || fallback.summary,
    overview: str(raw.overview, 1200) || fallback.overview,
    findings: findings.length ? findings : fallback.findings,
    highlights: highlights.length ? highlights : fallback.highlights,
    participants: people,
    turningPoints: strings(raw.turningPoints, 6).length ? strings(raw.turningPoints, 6) : fallback.turningPoints,
    recommendations: strings(raw.recommendations, 5).length ? strings(raw.recommendations, 5) : fallback.recommendations,
  };
}

/** The app's own write-up, from the evidence alone (signed out, offline, or if Kimi fails). */
export function plainDocument(input: ReportInput): RunDocument {
  const e = input.experiment;
  const m = input.measures;
  const v: RunDocument['verdict'] = e.status === 'aborted' ? 'inconclusive' : /^(They spoke|The accounts|The original|The change was|The group discussed|Participants compared|The news)/.test(e.engineVerdict) ? 'met' : m.lines === 0 ? 'not-met' : 'inconclusive';
  const names = input.participants.map((p) => p.name);
  const who = names.length > 2 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join(' and ');
  const talkers = new Map<string, number>();
  for (const l of input.dialogue) talkers.set(l.speaker, (talkers.get(l.speaker) ?? 0) + 1);
  const top = [...talkers.entries()].sort((a, b) => b[1] - a[1])[0];
  const best = [...input.dialogue].sort((a, b) => b.text.length - a.text.length).slice(0, 4);
  const shifts = input.relationshipChanges.map((r) => `${r.from} → ${r.to}: ${Object.entries(r.changes).map(([k, d]) => `${k} ${d > 0 ? '+' : ''}${d}`).join(', ')}`);
  return {
    writtenAt: new Date().toISOString(),
    by: 'built-in',
    verdict: v,
    verdictNote: e.successCriteria ? `Judged against: ${e.successCriteria} ${e.engineVerdict}` : e.engineVerdict,
    summary: `${e.title} ran for ${e.ranMin} minutes in ${e.room} with ${who}. ${m.lines} lines of dialogue were spoken in ${m.conversations} conversations, and ${m.aiDecisions} decisions were made by the participants' models.${top ? ` ${top[0]} spoke most (${top[1]} lines).` : ''}`,
    overview: [e.description, e.scenario].filter(Boolean).join(' ') || `${who} took part in ${e.room}.`,
    findings: [
      { title: 'Engagement', detail: `${m.conversations} conversations and ${m.lines} lines of dialogue over ${e.ranMin} minutes; ${m.memoriesFormed} new memories formed.` },
      { title: 'Decisions', detail: `${m.aiDecisions} decisions by AI, ${m.localDecisions} by built-in behaviour, ${m.rejectedDecisions} overruled by the engine.` },
      ...(shifts.length ? [{ title: 'Relationships', detail: shifts.slice(0, 4).join('; ') + '.' }] : []),
    ],
    highlights: best.map((l) => ({ speakerId: l.speakerId, speaker: l.speaker, quote: l.text, note: '' })),
    participants: input.participants.map((p) => ({ characterId: p.id, name: p.name, assessment: `${p.role || p.occupation || 'Participant'}. ${talkers.get(p.name) ?? 0} lines spoken.` })),
    turningPoints: input.events.slice(0, 5),
    recommendations: ['Run it again with a different model per participant to compare.', 'Lengthen the run if the conversations were still going when it ended.'],
  };
}

/** Write one run's document: Kimi when it can be reached, else the plain one. */
export async function writeDocument(input: ReportInput, call: Caller | null): Promise<RunDocument> {
  if (!call) return plainDocument(input);
  try {
    const user = JSON.stringify(input);
    let r = await call({ system: reportPrompt(), user, maxTokens: 3000 });
    let o = parseJson(r.text);
    if (!o || r.finish === 'length') {
      r = await call({ system: reportPrompt(), user: `${user}\n\nAnswer again, as one complete JSON object, more briefly.`, maxTokens: 3000 });
      o = parseJson(r.text);
    }
    if (!o) throw new Error('unreadable');
    return checkDocument(o, input, PROCTOR_MODEL);
  } catch {
    return plainDocument(input);
  }
}

// ------------------------------------------------------------------ in the app

/** Which run's document is open, and which runs are being written. */
export const useReports = create<{ open: { experimentId: string; runNumber: number } | null; writing: string[] }>(() => ({ open: null, writing: [] }));

export const runKey = (experimentId: string, runNumber: number) => `${experimentId}#${runNumber}`;

export function openDocument(experimentId: string, runNumber: number): void {
  useReports.setState({ open: { experimentId, runNumber } });
}

/** Write (or write again) a run's document and keep it on the run. */
export async function writeRunDocument(experimentId: string, runNumber: number, opts: { quiet?: boolean } = {}): Promise<boolean> {
  const key = runKey(experimentId, runNumber);
  if (useReports.getState().writing.includes(key)) return false;
  const st = useStore.getState();
  const ex = st.world?.experiments.find((e) => e.id === experimentId);
  const run = ex?.runs?.find((r) => r.runNumber === runNumber);
  if (!st.world || !ex || !run) return false;
  useReports.setState((s) => ({ writing: [...s.writing, key] }));
  try {
    const doc = await writeDocument(reportInput(st.world, ex, run), relayCaller(PROCTOR_MODEL));
    const r = await useStore.getState().run({ type: 'setRunDocument', id: experimentId, runNumber, document: doc });
    if (r.ok && !opts.quiet) useStore.getState().toast(`Report ready: “${ex.name}” run ${runNumber}`, 'ok');
    return r.ok;
  } finally {
    useReports.setState((s) => ({ writing: s.writing.filter((k) => k !== key) }));
  }
}

let started = false;
/** From now on, every run that finishes gets its document written. */
export function startReportWriter(): void {
  if (started) return;
  started = true;
  let known: Set<string> | null = null;
  const check = (world: WorldView | null) => {
    if (!world) return;
    const runs = world.experiments.flatMap((e) => (e.runs ?? []).map((r) => ({ e, r })));
    if (!known) {
      // Runs that finished before this session keep their state (their document is written on request).
      known = new Set(runs.map(({ e, r }) => runKey(e.id, r.runNumber)));
      return;
    }
    for (const { e, r } of runs) {
      const key = runKey(e.id, r.runNumber);
      if (known.has(key)) continue;
      known.add(key);
      if (r.status === 'completed' && !r.document) void writeRunDocument(e.id, r.runNumber);
    }
  };
  check(useStore.getState().world);
  useStore.subscribe((s, prev) => {
    if (s.world !== prev.world) check(s.world);
  });
}
