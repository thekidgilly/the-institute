/**
 * Experiments: design an experiment (from a template or from scratch), choose participants and
 * the AI model each one thinks with, run it (start, pause, resume, end, abort, restart), watch it
 * live, read the report of every run and compare runs across models.
 */
import { displayName, formatSimTime, type Experiment, type ExperimentDraft, type ExperimentRun, type ExperimentTemplate, type WorldView } from '@institute/shared';
import { create } from 'zustand';
import { focusRoom } from '../../game/PhaserGame';
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../../store/store';
import { useStudio } from '../../store/studio';
import type { ClipMeta } from '../../studio/library';
import { refreshLibrary } from '../../studio/controller';
import { ModelPicker } from '../components/ModelPicker';
import { confirmAction, Portrait, SectionTitle } from '../components/ui';
import { download } from '../download';
import { openDocument, writeRunDocument } from '../../proctor/report';

const STATUS_TAG: Record<string, string> = { draft: '', running: 'ok', paused: 'director', completed: '', aborted: 'red' };

/** Which experiment the section shows, and on which tab (shared so the map HUD can open it). */
const useExpUI = create<{ openId: string | null; tab: 'setup' | 'live' | 'runs' }>(() => ({ openId: null, tab: 'setup' }));

export function openExperiment(id: string, tab: 'setup' | 'live' | 'runs' = 'live'): void {
  useExpUI.setState({ openId: id, tab });
  useStore.getState().openSection('experiments');
}

/** Start a run and switch to watching it on the map. */
export async function startAndWatch(ex: Experiment): Promise<boolean> {
  const st = useStore.getState();
  const r = await st.run({ type: 'startExperiment', id: ex.id }, `Started “${ex.name}”`);
  if (!r.ok) return false;
  watchExperiment(ex.id, ex.roomId);
  return true;
}

export function watchExperiment(id: string, roomId?: string): void {
  const st = useStore.getState();
  st.watch(id);
  st.openSection(null);
  st.select(null);
  if (roomId) setTimeout(() => focusRoom(roomId), 60);
}

/** Subjects first, then staff: active, not frozen, not already in a running experiment. */
function suggestPeople(world: WorldView, count: number, busy: Set<string>): string[] {
  const ok = world.characters.filter((c) => c.status === 'active' && c.kind !== 'director' && c.autonomy !== 'frozen' && !busy.has(c.id));
  return [...ok.filter((c) => c.kind === 'subject'), ...ok.filter((c) => c.kind !== 'subject')].slice(0, count).map((c) => c.id);
}

export function ExperimentsSection() {
  const world = useStore((s) => s.world);
  const run = useStore((s) => s.run);
  const openId = useExpUI((s) => s.openId);
  const experiments = world?.experiments ?? [];
  const open = experiments.find((e) => e.id === openId);
  if (!world) return null;
  if (open) return <ExperimentView ex={open} onBack={() => useExpUI.setState({ openId: null })} />;

  const busy = new Set(experiments.filter((e) => e.status === 'running' || e.status === 'paused').flatMap((e) => e.participants.map((p) => p.characterId)));
  const setUp = async (t?: ExperimentTemplate) => {
    const people = suggestPeople(world, t ? Math.max(1, t.minParticipants) : 2, busy);
    const draft: ExperimentDraft = t
      ? { templateId: t.id, roomId: t.defaultRoomId ?? 'interview' }
      : { name: 'Custom experiment', category: 'Custom', roomId: 'interview', durationMin: 60 };
    draft.participants = people.map((id) => {
      const c = world.characters.find((x) => x.id === id)!;
      return { characterId: id, role: '', providerId: c.ai.providerId, modelId: c.ai.modelId };
    });
    const r = await run({ type: 'saveExperiment', experiment: draft });
    if (r.ok && r.createdId) useExpUI.setState({ openId: r.createdId, tab: 'setup' });
  };
  const running = experiments.filter((e) => e.status === 'running' || e.status === 'paused');
  const others = experiments.filter((e) => !running.includes(e));
  return (
    <>
      <div className="btn-row" style={{ marginBottom: 8 }}>
        <button className="btn ghost" onClick={() => useStore.getState().openSection('proctor')}>
          ‹ Proctor
        </button>
      </div>
      {running.map((e) => (
        <div key={e.id} className="exp-live-card">
          <div className="grow">
            <div className="small mono muted">{e.status === 'paused' ? 'PAUSED' : 'RUNNING NOW'}</div>
            <b>{e.name}</b>
            <div className="small muted">
              Run {e.runNumber} · {e.participants.length} people · {world.facility.rooms.find((r) => r.id === e.roomId)?.name}
            </div>
          </div>
          <button className="btn primary" onClick={() => watchExperiment(e.id, e.roomId)}>
            Watch
          </button>
          <button className="btn" onClick={() => useExpUI.setState({ openId: e.id, tab: 'live' })}>
            Details
          </button>
        </div>
      ))}

      <SectionTitle>Start a new experiment</SectionTitle>
      
      <div className="tpl-grid">
        {world.templates.map((t) => (
          <button key={t.id} className="tpl-card" onClick={() => void setUp(t)}>
            <span className="small mono muted">{t.category}</span>
            <b>{t.name}</b>
            <span className="small muted">{t.description}</span>
            <span className="small mono">
              {t.minParticipants === t.maxParticipants ? t.minParticipants : `${t.minParticipants}–${t.maxParticipants}`} people · {t.defaultDurationMin} min
            </span>
          </button>
        ))}
        <button className="tpl-card blank" onClick={() => void setUp()}>
          <span className="small mono muted">Custom</span>
          <b>Blank experiment</b>
          <span className="small muted">Write your own scenario.</span>
        </button>
      </div>

      {others.length > 0 && <SectionTitle>Your experiments · {others.length}</SectionTitle>}
      <div className="list">
        {others.map((e) => (
          <button key={e.id} className="row" onClick={() => useExpUI.setState({ openId: e.id, tab: e.runs?.length ? 'runs' : 'setup' })}>
            <span className="grow">
              <span className="name">{e.name}</span>
              <span className="sub">
                {e.category} · {e.participants.length} people · {e.runs?.length ?? 0} runs
              </span>
            </span>
            <span className={`tag ${STATUS_TAG[e.status]}`}>{e.status}</span>
          </button>
        ))}
      </div>
      {world.templates.some((t) => !t.builtIn) && (
        <>
          <SectionTitle>Your saved templates</SectionTitle>
          {world.templates
            .filter((t) => !t.builtIn)
            .map((t) => (
              <div key={t.id} className="btn-row" style={{ alignItems: 'center', marginBottom: 4 }}>
                <span className="grow small">{t.name}</span>
                <button className="btn danger" onClick={() => void run({ type: 'deleteTemplate', id: t.id })}>
                  Delete
                </button>
              </div>
            ))}
        </>
      )}
    </>
  );
}

function useElapsed(ex: Experiment): number {
  const now = useStore((s) => s.lastFrameSim) || 0;
  return ex.startedAt !== undefined ? Math.max(0, now - ex.startedAt) : 0;
}

function ExperimentView({ ex, onBack }: { ex: Experiment; onBack: () => void }) {
  const run = useStore((s) => s.run);
  const live = ex.status === 'running' || ex.status === 'paused';
  const tab = useExpUI((s) => s.tab);
  const setTab = (t: 'setup' | 'live' | 'runs') => useExpUI.setState({ tab: t });
  useEffect(() => {
    if (live && tab === 'setup') setTab('live');
  }, [live, tab]);
  return (
    <>
      <div className="btn-row" style={{ marginBottom: 8, alignItems: 'center' }}>
        <button className="btn" onClick={onBack}>
          ← Experiments
        </button>
        <b className="grow" style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {ex.name}
        </b>
        <span className={`tag ${STATUS_TAG[ex.status]}`}>
          {ex.status}
          {ex.runNumber ? ` · run ${ex.runNumber}` : ''}
        </span>
      </div>
      {live && (
        <>
          <button className="btn primary wide" onClick={() => watchExperiment(ex.id, ex.roomId)}>
            ▶ Watch it on the map
          </button>
          <Controls ex={ex} />
        </>
      )}
      <div className="tabs" style={{ marginTop: 10 }}>
        {(['setup', 'live', 'runs'] as const).map((t) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {t === 'setup' ? 'Set up' : t === 'live' ? 'Live log' : `Reports · ${ex.runs?.length ?? 0}`}
          </button>
        ))}
      </div>
      {tab === 'setup' && <QuickSetup ex={ex} />}
      {tab === 'live' && <Live ex={ex} />}
      {tab === 'runs' && <Runs ex={ex} />}
      {!live && (
        <button
          className="btn danger"
          style={{ marginTop: 14 }}
          onClick={() => confirmAction({ title: 'Delete experiment', body: `Delete “${ex.name}” and all ${ex.runs?.length ?? 0} of its run reports?`, confirmLabel: 'Delete', danger: true, onConfirm: () => void run({ type: 'deleteExperiment', id: ex.id }).then(onBack) })}
        >
          Delete experiment
        </button>
      )}
    </>
  );
}

/** The short version: who, where, how long, Start. Everything else sits under "More options". */
function QuickSetup({ ex }: { ex: Experiment }) {
  const world = useStore((s) => s.world)!;
  const run = useStore((s) => s.run);
  const [more, setMore] = useState(false);
  const [busyStart, setBusyStart] = useState(false);
  const locked = ex.status === 'running' || ex.status === 'paused';
  const tpl = world.templates.find((t) => t.id === ex.templateId);
  const min = tpl?.minParticipants ?? 1;
  const max = tpl?.maxParticipants ?? 8;
  const save = (patch: ExperimentDraft) => void run({ type: 'saveExperiment', experiment: { id: ex.id, ...patch } });
  const elsewhere = new Set(world.experiments.filter((e) => e.id !== ex.id && (e.status === 'running' || e.status === 'paused')).flatMap((e) => e.participants.map((p) => p.characterId)));
  const people = world.characters.filter((c) => c.status === 'active');
  const chosen = new Set(ex.participants.map((p) => p.characterId));
  const toggle = (id: string) => {
    if (locked) return;
    if (chosen.has(id)) save({ participants: ex.participants.filter((p) => p.characterId !== id) });
    else if (ex.participants.length < max) {
      const c = world.characters.find((x) => x.id === id)!;
      save({ participants: [...ex.participants, { characterId: id, role: '', providerId: c.ai.providerId, modelId: c.ai.modelId }] });
    } else useStore.getState().toast(`This experiment takes at most ${max} people.`, 'info');
  };
  const count = ex.participants.length;
  const ready = count >= min && count <= max && !!ex.roomId;
  return (
    <>
      {tpl && <p className="small muted">{tpl.description}</p>}
      <label className="field">
        <span>Name</span>
        <input className="text" defaultValue={ex.name} key={ex.id + ex.name} disabled={locked} onBlur={(e) => e.target.value.trim() !== ex.name && save({ name: e.target.value })} />
      </label>
      <label className="field">
        <span>Where</span>
        <select value={ex.roomId ?? ''} disabled={locked} onChange={(e) => save({ roomId: e.target.value })}>
          {world.facility.rooms
            .filter((r) => !r.outdoor)
            .map((r) => (
              <option key={r.id} value={r.id}>
                {r.code} · {r.name}
              </option>
            ))}
        </select>
      </label>
      <div className="field">
        <span>
          Who · {count} chosen ({min === max ? min : `${min}–${max}`})
        </span>
        <div className="people-pick">
          {people.map((c) => {
            const away = elsewhere.has(c.id);
            return (
              <button key={c.id} className={chosen.has(c.id) ? 'on' : ''} disabled={locked || away} onClick={() => toggle(c.id)} title={away ? 'Already in another experiment' : displayName(c)}>
                <Portrait c={c} />
                <span>{c.firstName}</span>
                <small>{c.kind === 'subject' ? c.subjectNumber : c.kind === 'director' ? 'Head Dr' : 'Staff'}</small>
              </button>
            );
          })}
        </div>
      </div>
      <div className="field">
        <span>How long (sim time)</span>
        <div className="btn-row">
          {[15, 30, 60, 120, 240].map((m) => (
            <button key={m} className={`btn ${ex.durationMin === m ? 'on' : ''}`} disabled={locked} onClick={() => save({ durationMin: m })}>
              {m < 60 ? `${m} min` : `${m / 60} h`}
            </button>
          ))}
        </div>
      </div>
      {!locked && (
        <button
          className="btn primary wide start-btn"
          disabled={!ready || busyStart}
          onClick={() => {
            setBusyStart(true);
            void startAndWatch(ex).finally(() => setBusyStart(false));
          }}
        >
          {ex.runNumber ? '▶ Run it again and watch' : '▶ Start experiment and watch'}
        </button>
      )}
      {!ready && !locked && <p className="small warn">{count < min ? `Choose at least ${min} ${min === 1 ? 'person' : 'people'}.` : count > max ? `Choose at most ${max}.` : 'Choose a room.'}</p>}
      <button className="btn ghost wide" style={{ marginTop: 10 }} onClick={() => setMore((m) => !m)}>
        {more ? '▲ Fewer options' : '▼ More options: scenario, roles, AI models, recording, template'}
      </button>
      {more && <Design ex={ex} />}
    </>
  );
}

function Controls({ ex }: { ex: Experiment }) {
  const run = useStore((s) => s.run);
  const elapsed = useElapsed(ex);
  const id = ex.id;
  return (
    <>
      <div className="btn-row">
        {(ex.status === 'draft' || ex.status === 'completed' || ex.status === 'aborted') && (
          <button className="btn primary" onClick={() => void run({ type: 'startExperiment', id }, `Started “${ex.name}”`)}>
            {ex.runNumber ? 'Run again' : 'Start'}
          </button>
        )}
        {ex.status === 'running' && (
          <button className="btn" onClick={() => void run({ type: 'pauseExperiment', id })}>
            Pause
          </button>
        )}
        {ex.status === 'paused' && (
          <button className="btn" onClick={() => void run({ type: 'resumeExperiment', id })}>
            Resume
          </button>
        )}
        {(ex.status === 'running' || ex.status === 'paused') && (
          <>
            <button className="btn" onClick={() => void run({ type: 'endExperiment', id }, 'Run ended; report written')}>
              End and report
            </button>
            <button className="btn" onClick={() => void run({ type: 'restartExperiment', id })}>
              Restart
            </button>
            <button className="btn danger" onClick={() => void run({ type: 'endExperiment', id, aborted: true })}>
              Abort
            </button>
          </>
        )}
      </div>
      {(ex.status === 'running' || ex.status === 'paused') && (
        <div className="bar" style={{ marginTop: 8 }}>
          <span className="label">{formatSimTime(elapsed, false)}</span>
          <span className="track">
            <span className="fill" style={{ width: `${Math.min(100, (elapsed / ex.durationMin) * 100)}%` }} />
          </span>
          <span className="val">{ex.durationMin}m</span>
        </div>
      )}
    </>
  );
}

function Design({ ex }: { ex: Experiment }) {
  const world = useStore((s) => s.world)!;
  const run = useStore((s) => s.run);
  const locked = ex.status === 'running' || ex.status === 'paused';
  const [d, setD] = useState<Experiment>(ex);
  useEffect(() => setD(ex), [ex]);
  const tpl = world.templates.find((t) => t.id === ex.templateId);
  const save = (patch: Partial<Experiment>) => {
    const next = { ...d, ...patch };
    setD(next);
    void run({ type: 'saveExperiment', experiment: { id: ex.id, ...patch } });
  };
  const chars = world.characters.filter((c) => c.status === 'active');
  const free = chars.filter((c) => !d.participants.some((p) => p.characterId === c.id));
  const text = (k: 'name' | 'description' | 'scenario' | 'startingConditions' | 'successCriteria' | 'category', area = false) => {
    const props = {
      value: d[k],
      disabled: locked,
      onChange: (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value }),
      onBlur: () => d[k] !== ex[k] && save({ [k]: d[k] } as Partial<Experiment>),
    };
    return area ? <textarea rows={2} {...props} /> : <input className="text" {...props} />;
  };
  return (
    <>
      {locked && <p className="small muted">The design is locked while a run is in progress.</p>}
      <label className="field">
        <span>Name</span>
        {text('name')}
      </label>
      <div className="grid2">
        <label className="field">
          <span>Category</span>
          {text('category')}
        </label>
        <label className="field">
          <span>Duration (sim minutes)</span>
          <input type="number" min={5} max={1440} value={d.durationMin} disabled={locked} onChange={(e) => setD({ ...d, durationMin: Number(e.target.value) })} onBlur={() => d.durationMin !== ex.durationMin && save({ durationMin: d.durationMin })} />
        </label>
      </div>
      <label className="field">
        <span>Location</span>
        <select value={d.roomId ?? ''} disabled={locked} onChange={(e) => save({ roomId: e.target.value })}>
          {world.facility.rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.code} · {r.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Description</span>
        {text('description', true)}
      </label>
      <label className="field">
        <span>Scenario</span>
        {text('scenario', true)}
      </label>
      <label className="field">
        <span>Starting conditions</span>
        {text('startingConditions', true)}
      </label>
      <label className="field">
        <span>Success criteria</span>
        {text('successCriteria', true)}
      </label>
      {d.variables.length > 0 && <SectionTitle>Variables</SectionTitle>}
      {d.variables.map((v, i) => (
        <label key={v.key} className="field">
          <span>{v.label}</span>
          {typeof v.value === 'boolean' ? (
            <select value={String(v.value)} disabled={locked} onChange={(e) => save({ variables: d.variables.map((x, j) => (j === i ? { ...x, value: e.target.value === 'true' } : x)) })}>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          ) : (
            <input
              className="text"
              value={String(v.value)}
              disabled={locked}
              onChange={(e) => setD({ ...d, variables: d.variables.map((x, j) => (j === i ? { ...x, value: typeof v.value === 'number' ? Number(e.target.value) : e.target.value } : x)) })}
              onBlur={() => save({ variables: d.variables })}
            />
          )}
        </label>
      ))}

      <SectionTitle>
        Participants · {d.participants.length}
        {tpl ? ` (${tpl.minParticipants}–${tpl.maxParticipants})` : ''}
      </SectionTitle>
      {d.participants.map((p, i) => {
        const c = world.characters.find((x) => x.id === p.characterId);
        return (
          <div key={p.characterId} className="entry">
            <div className="btn-row" style={{ alignItems: 'center' }}>
              <b style={{ flex: 1 }}>{c ? displayName(c) : 'Unknown'}</b>
              <input className="text" style={{ width: 110 }} placeholder="Role" value={p.role} disabled={locked} onChange={(e) => setD({ ...d, participants: d.participants.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)) })} onBlur={() => save({ participants: d.participants })} />
              <button className="btn danger" disabled={locked} onClick={() => save({ participants: d.participants.filter((_, j) => j !== i) })} aria-label="Remove participant">
                ✕
              </button>
            </div>
            <ModelPicker compact providerId={p.providerId || c?.ai.providerId || 'local'} modelId={p.modelId || c?.ai.modelId || ''} onChange={(providerId, modelId) => !locked && save({ participants: d.participants.map((x, j) => (j === i ? { ...x, providerId, modelId } : x)) })} />
          </div>
        );
      })}
      {!locked && free.length > 0 && (tpl ? d.participants.length < tpl.maxParticipants : true) && (
        <select value="" onChange={(e) => {
          const c = chars.find((x) => x.id === e.target.value);
          if (c) save({ participants: [...d.participants, { characterId: c.id, role: '', providerId: c.ai.providerId, modelId: c.ai.modelId }] });
        }} aria-label="Add participant">
          <option value="">+ Add a participant…</option>
          {free.map((c) => (
            <option key={c.id} value={c.id}>
              {displayName(c)} ({c.kind})
            </option>
          ))}
        </select>
      )}

      <SectionTitle>Recording</SectionTitle>
      <label className="toggle">
        <span className="grow">
          Record every run automatically
          
        </span>
        <input type="checkbox" checked={d.recording.autoRecord} disabled={locked} onChange={(e) => save({ recording: { ...d.recording, autoRecord: e.target.checked } })} />
      </label>
      <div className="btn-row" style={{ marginTop: 6 }}>
        {(['room', 'follow', 'facility'] as const).map((c) => (
          <button key={c} className={`btn ${d.recording.camera === c ? 'on' : ''}`} disabled={locked} onClick={() => save({ recording: { ...d.recording, camera: c } })}>
            {c === 'room' ? 'Room camera' : c === 'follow' ? 'Follow first participant' : 'Automatic director'}
          </button>
        ))}
      </div>
      <button
        className="btn"
        style={{ marginTop: 10 }}
        onClick={() =>
          void run(
            {
              type: 'saveTemplate',
              template: {
                id: '',
                name: `${d.name} (template)`,
                category: d.category,
                description: d.description,
                scenario: d.scenario,
                startingConditions: d.startingConditions,
                defaultDurationMin: d.durationMin,
                minParticipants: Math.max(1, tpl?.minParticipants ?? d.participants.length),
                maxParticipants: Math.max(1, tpl?.maxParticipants ?? d.participants.length, d.participants.length),
                defaultRoomId: d.roomId,
                variables: d.variables,
                successCriteria: d.successCriteria,
              },
            },
            'Saved as a template',
          )
        }
      >
        Save as a template
      </button>
    </>
  );
}

function Live({ ex }: { ex: Experiment }) {
  const world = useStore((s) => s.world)!;
  const incidents = useStore((s) => s.incidents);
  const events = world.experimentEvents.filter((e) => e.experimentId === ex.id && e.runNumber === ex.runNumber).slice(-12).reverse();
  const linked = incidents.filter((i) => i.experimentId === ex.id && i.simTime >= (ex.startedAt ?? 0)).slice(-30).reverse();
  const name = (id: string) => {
    const c = world.characters.find((x) => x.id === id);
    return c ? displayName(c) : '?';
  };
  if (!ex.runNumber) return <p className="small muted">Not run yet. Press Start in Set up.</p>;
  return (
    <>
      <SectionTitle>Run {ex.runNumber} · events</SectionTitle>
      {events.map((e) => (
        <div key={e.id} className="entry">
          <div className="meta">
            {formatSimTime(e.simTime, false)} · {e.kind}
          </div>
          {e.summary}
        </div>
      ))}
      <SectionTitle>Dialogue and incidents</SectionTitle>
      {linked.length === 0 && <p className="small muted">Nothing yet.</p>}
      {linked.map((i) => (
        <div key={i.id} className="entry">
          <div className="meta">
            #{String(i.number).padStart(4, '0')} · {formatSimTime(i.simTime, false)} · {i.category}
          </div>
          <div>{i.summary}</div>
          {i.dialogue.length > 0 && (
            <ul className="dialogue">
              {i.dialogue.map((l, k) => (
                <li key={k}>
                  <b>{name(l.speakerId)}:</b> {l.text}
                  {l.model ? <span className="muted small"> · {l.model}</span> : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </>
  );
}

const modelsOf = (r: ExperimentRun) => [...new Set(r.participants.map((p) => p.modelId || p.providerId))].join(', ');

function Runs({ ex }: { ex: Experiment }) {
  const world = useStore((s) => s.world)!;
  const clips = useStudio((s) => s.clips);
  const [openRun, setOpenRun] = useState<number | null>(null);
  useEffect(() => {
    void refreshLibrary();
  }, []);
  // Runs of this experiment plus runs of other experiments from the same template, for comparison.
  const rows = useMemo(() => {
    const same = world.experiments.filter((e) => e.id === ex.id || (ex.templateId && e.templateId === ex.templateId));
    return same.flatMap((e) => (e.runs ?? []).map((r) => ({ e, r })));
  }, [world.experiments, ex.id, ex.templateId]);
  const runs = ex.runs ?? [];
  const sel = runs.find((r) => r.runNumber === openRun);
  if (!rows.length) return <p className="small muted">No finished runs yet.</p>;
  return (
    <>
      <SectionTitle>Compare runs{ex.templateId ? ' (same template)' : ''}</SectionTitle>
      <div style={{ overflowX: 'auto' }}>
        <table className="usage">
          <thead>
            <tr>
              <th>Run</th>
              <th>Models</th>
              <th>Lines</th>
              <th>Talks</th>
              <th>AI/local</th>
              <th>Mem</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ e, r }) => (
              <tr key={e.id + r.runNumber} onClick={() => e.id === ex.id && setOpenRun(r.runNumber)} style={{ cursor: e.id === ex.id ? 'pointer' : 'default' }}>
                <td>
                  {e.id === ex.id ? '' : `${e.name} `}#{r.runNumber}
                </td>
                <td>{modelsOf(r)}</td>
                <td>{r.metrics.lines}</td>
                <td>{r.metrics.conversations}</td>
                <td>
                  {r.metrics.aiDecisions}/{r.metrics.localDecisions}
                </td>
                <td>{r.metrics.memoriesFormed}</td>
                <td>{r.status === 'aborted' ? 'aborted' : r.success === true ? 'met' : r.success === false ? 'not met' : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">Click a run of this experiment to read its report.</p>
      {sel && (
        <>
          <SectionTitle>Run {sel.runNumber} report</SectionTitle>
          <div className="btn-row">
            <button
              className="btn primary"
              onClick={() => {
                if (!sel.document) void writeRunDocument(ex.id, sel.runNumber, { quiet: true });
                openDocument(ex.id, sel.runNumber);
              }}
            >
              {sel.document ? 'Open report document' : 'Write report document'}
            </button>
            <button className="btn" onClick={() => download(`${ex.name.replace(/[^\p{L}\p{N} _-]+/gu, '')} run ${sel.runNumber}.md`, sel.report, 'text/markdown')}>
              Export report (Markdown)
            </button>
            <button className="btn" onClick={() => download(`${ex.name.replace(/[^\p{L}\p{N} _-]+/gu, '')} run ${sel.runNumber}.json`, JSON.stringify(sel, null, 2), 'application/json')}>
              Export data (JSON)
            </button>
          </div>
          <RunClips clips={clips.filter((c) => c.experimentId === ex.id && c.runNumber === sel.runNumber)} />
          <pre className="report">{sel.report}</pre>
        </>
      )}
    </>
  );
}

function RunClips({ clips }: { clips: ClipMeta[] }) {
  if (!clips.length) return null;
  return (
    <p className="small">
      Recordings: {clips.map((c) => c.name).join(', ')}.{' '}
      <button
        className="btn"
        onClick={() => {
          useStudio.getState().setTab('library');
          useStore.getState().openSection('cameras');
        }}
      >
        Open in the library
      </button>
    </p>
  );
}
