/**
 * Experiments: design an experiment (from a template or from scratch), choose participants and
 * the AI model each one thinks with, run it (start, pause, resume, end, abort, restart), watch it
 * live, read the report of every run and compare runs across models.
 */
import { displayName, formatSimTime, type Experiment, type ExperimentDraft, type ExperimentRun } from '@institute/shared';
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../../store/store';
import { useStudio } from '../../store/studio';
import type { ClipMeta } from '../../studio/library';
import { refreshLibrary } from '../../studio/controller';
import { ModelPicker } from '../components/ModelPicker';
import { confirmAction, SectionTitle } from '../components/ui';
import { download } from '../download';

const STATUS_TAG: Record<string, string> = { draft: '', running: 'ok', paused: 'director', completed: '', aborted: 'red' };

export function ExperimentsSection() {
  const world = useStore((s) => s.world);
  const run = useStore((s) => s.run);
  const [openId, setOpenId] = useState<string | null>(null);
  const experiments = world?.experiments ?? [];
  const open = experiments.find((e) => e.id === openId);
  if (!world) return null;
  if (open) return <ExperimentView ex={open} onBack={() => setOpenId(null)} />;

  const create = async (draft: ExperimentDraft) => {
    const r = await run({ type: 'saveExperiment', experiment: draft });
    if (r.ok && r.createdId) setOpenId(r.createdId);
  };
  return (
    <>
      <SectionTitle>Experiments · {experiments.length}</SectionTitle>
      {experiments.length === 0 && <p className="small muted">No experiments yet. Start from a template below.</p>}
      <div className="list">
        {experiments.map((e) => (
          <button key={e.id} className="row" onClick={() => setOpenId(e.id)}>
            <span className="grow">
              <span className="name">{e.name}</span>
              <span className="sub">
                {e.category} · {e.participants.length} participants · {e.runs?.length ?? 0} runs
              </span>
            </span>
            <span className={`tag ${STATUS_TAG[e.status]}`}>{e.status}</span>
          </button>
        ))}
      </div>
      <SectionTitle>New from a template</SectionTitle>
      {world.templates.map((t) => (
        <div key={t.id} className="entry">
          <div className="meta">
            {t.category} · {t.minParticipants}–{t.maxParticipants} participants · {t.defaultDurationMin} min{t.builtIn ? '' : ' · saved template'}
          </div>
          <div>
            <b>{t.name}</b>
          </div>
          <div className="small muted">{t.description}</div>
          <div className="btn-row" style={{ marginTop: 4 }}>
            <button className="btn" onClick={() => void create({ templateId: t.id })}>
              Design from this template
            </button>
            {!t.builtIn && (
              <button className="btn danger" onClick={() => void run({ type: 'deleteTemplate', id: t.id })}>
                Delete template
              </button>
            )}
          </div>
        </div>
      ))}
      <button className="btn" onClick={() => void create({ name: 'Custom experiment', category: 'Custom', roomId: 'interview', durationMin: 60 })}>
        Blank experiment
      </button>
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
  const [tab, setTab] = useState<'design' | 'live' | 'runs'>(live ? 'live' : 'design');
  useEffect(() => {
    if (live) setTab('live');
  }, [live]);
  return (
    <>
      <div className="btn-row" style={{ marginBottom: 8 }}>
        <button className="btn" onClick={onBack}>
          ← All experiments
        </button>
        <span className={`tag ${STATUS_TAG[ex.status]}`} style={{ alignSelf: 'center' }}>
          {ex.status}
          {ex.runNumber ? ` · run ${ex.runNumber}` : ''}
        </span>
      </div>
      <Controls ex={ex} />
      <div className="tabs" style={{ marginTop: 10 }}>
        {(['design', 'live', 'runs'] as const).map((t) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {t === 'design' ? 'Design' : t === 'live' ? 'Live' : `Runs · ${ex.runs?.length ?? 0}`}
          </button>
        ))}
      </div>
      {tab === 'design' && <Design ex={ex} />}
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
      <p className="small muted">Each participant thinks with the model chosen here for the run; their usual model comes back when it ends. Run the same design with other models to compare them.</p>

      <SectionTitle>Recording</SectionTitle>
      <label className="toggle">
        <span className="grow">
          Record every run automatically
          <span className="sub">Institute Studios records from start to end; the clip is linked to the run.</span>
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
  if (!ex.runNumber) return <p className="small muted">Not run yet. Press Start.</p>;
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
  const setSection = useStore((s) => s.setSection);
  if (!clips.length) return null;
  return (
    <p className="small">
      Recordings: {clips.map((c) => c.name).join(', ')}.{' '}
      <button
        className="btn"
        onClick={() => {
          useStudio.getState().setTab('library');
          setSection('studio');
        }}
      >
        Open in the library
      </button>
    </p>
  );
}
