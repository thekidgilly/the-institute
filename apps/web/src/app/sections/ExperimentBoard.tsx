/**
 * My experiments: every experiment as a card. Live runs first (with their progress and who is in
 * them), then those set up and ready, then finished ones with their report document.
 */
import { displayName, type Character, type Experiment, type RunDocument } from '@institute/shared';
import { sprite } from '../../game/licensed';
import { openDocument, runKey, useReports, writeRunDocument } from '../../proctor/report';
import { useStore } from '../../store/store';
import { lookThumb } from './LibrarySection';
import { openExperiment, startAndWatch, watchExperiment } from './ExperimentsSection';

let goatUrl = '';
/** A character's picture: their sprite (or their own drawn look). */
export function characterThumb(c: Character): string {
  if (c.species === 'goat') {
    if (!goatUrl) goatUrl = sprite('ak_goat_experiment_goat')?.toDataURL() ?? '';
    return goatUrl;
  }
  const a = c.appearance;
  const id = `char:${a.look ?? ''}:${a.skinTone}:${a.hairStyle}:${a.hairColor}:${a.face}:${a.facialHair}:${a.clothing}:${a.clothingColor}:${a.accessories.join('+')}:${c.kind}`;
  return lookThumb({ id, label: displayName(c), pack: '', draft: { kind: c.kind, appearance: a } });
}

export const VERDICT: Record<RunDocument['verdict'], { label: string; tone: string }> = {
  met: { label: 'Criteria met', tone: 'ok' },
  partly: { label: 'Partly met', tone: 'amber' },
  'not-met': { label: 'Not met', tone: 'red' },
  inconclusive: { label: 'Inconclusive', tone: 'muted' },
};

export function ExperimentBoard({ onChat }: { onChat: () => void }) {
  const world = useStore((s) => s.world);
  const exps = world?.experiments ?? [];
  const live = exps.filter((e) => e.status === 'running' || e.status === 'paused');
  const ready = exps.filter((e) => e.status === 'draft');
  const done = exps.filter((e) => e.status === 'completed' || e.status === 'aborted').sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0));
  if (!world) return null;
  if (!exps.length)
    return (
      <div className="xboard-empty">
        <div className="xboard-empty-mark">AK</div>
        <b>No experiments yet</b>
        <p className="small muted">Ask Proctor to set one up. Every experiment you create shows here, live runs first.</p>
        <button className="btn primary" onClick={onChat}>
          Talk to Proctor
        </button>
      </div>
    );
  return (
    <div className="xboard">
      {live.length > 0 && <BoardHead label="Live now" n={live.length} live />}
      {live.map((e) => (
        <ExperimentCard key={e.id} ex={e} />
      ))}
      {ready.length > 0 && <BoardHead label="Ready to run" n={ready.length} />}
      {ready.map((e) => (
        <ExperimentCard key={e.id} ex={e} />
      ))}
      {done.length > 0 && <BoardHead label="Completed" n={done.length} />}
      {done.map((e) => (
        <ExperimentCard key={e.id} ex={e} />
      ))}
    </div>
  );
}

function BoardHead({ label, n, live }: { label: string; n: number; live?: boolean }) {
  return (
    <div className={`xboard-head ${live ? 'live' : ''}`}>
      {live && <i className="xpulse" />}
      <span>{label}</span>
      <span className="xboard-n">{String(n).padStart(2, '0')}</span>
    </div>
  );
}

function ExperimentCard({ ex }: { ex: Experiment }) {
  const world = useStore((s) => s.world)!;
  const run = useStore((s) => s.run);
  const now = useStore((s) => s.lastFrameSim) || 0;
  const writing = useReports((s) => s.writing);
  const room = world.facility.rooms.find((r) => r.id === ex.roomId)?.name ?? 'No room';
  const people = ex.participants.map((p) => world.characters.find((c) => c.id === p.characterId)).filter((c): c is Character => !!c);
  const live = ex.status === 'running' || ex.status === 'paused';
  const last = ex.runs?.[ex.runs.length - 1];
  const doc = last?.document;
  const elapsed = live && ex.startedAt !== undefined ? Math.max(0, now - ex.startedAt) : 0;
  const pct = live ? Math.min(100, (elapsed / Math.max(1, ex.durationMin)) * 100) : 0;
  const state = ex.status === 'running' ? 'Live' : ex.status === 'paused' ? 'Paused' : ex.status === 'draft' ? 'Ready' : ex.status === 'aborted' ? 'Stopped' : 'Complete';
  const isWriting = last ? writing.includes(runKey(ex.id, last.runNumber)) : false;
  const hrs = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${Math.round(m % 60)}m` : ''}` : `${Math.round(m)}m`);
  return (
    <article className={`xcard ${ex.status}`}>
      <button className="xcard-body" onClick={() => openExperiment(ex.id, live ? 'live' : ex.runs?.length ? 'runs' : 'setup')}>
        <div className="xcard-top">
          <span className={`xstate ${ex.status}`}>
            {ex.status === 'running' && <i className="xpulse" />}
            {state}
          </span>
          <span className="xcard-meta">
            {room} · {ex.runNumber ? `Run ${String(ex.runNumber).padStart(2, '0')}` : 'Not run yet'}
          </span>
        </div>
        <h3 className="xcard-title">{ex.name}</h3>
        {(ex.description || ex.scenario) && <p className="xcard-sum">{ex.description || ex.scenario}</p>}
        <div className="xcard-people">
          <span className="xfaces">
            {people.slice(0, 6).map((c) => (
              <img key={c.id} src={characterThumb(c)} alt="" title={displayName(c)} />
            ))}
            {people.length > 6 && <span className="xmore">+{people.length - 6}</span>}
          </span>
          <span className="xcard-who">
            {people.length} {people.length === 1 ? 'participant' : 'participants'} · {hrs(ex.durationMin)}
          </span>
        </div>
        {live && (
          <div className="xprogress">
            <div className="xtrack">
              <i style={{ width: `${pct}%` }} />
            </div>
            <span>
              {hrs(elapsed)} / {hrs(ex.durationMin)}
            </span>
          </div>
        )}
        {!live && last && (
          <div className="xcard-result">
            {doc ? (
              <>
                <span className={`xverdict ${VERDICT[doc.verdict].tone}`}>{VERDICT[doc.verdict].label}</span>
                <span className="xcard-note">{doc.verdictNote}</span>
              </>
            ) : isWriting ? (
              <span className="xcard-note writing">Proctor is writing the report…</span>
            ) : (
              <span className="xcard-note">{last.successNote}</span>
            )}
          </div>
        )}
      </button>
      <div className="xcard-actions">
        {live && (
          <>
            <button className="btn primary" onClick={() => watchExperiment(ex.id, ex.roomId)}>
              Watch
            </button>
            {ex.status === 'running' ? (
              <button className="btn" onClick={() => void run({ type: 'pauseExperiment', id: ex.id })}>
                Pause
              </button>
            ) : (
              <button className="btn" onClick={() => void run({ type: 'resumeExperiment', id: ex.id })}>
                Resume
              </button>
            )}
            <button className="btn" onClick={() => void run({ type: 'endExperiment', id: ex.id }, `“${ex.name}” ended`)}>
              End
            </button>
          </>
        )}
        {ex.status === 'draft' && (
          <button className="btn primary" disabled={!ex.roomId || !people.length} onClick={() => void startAndWatch(ex)}>
            Start run
          </button>
        )}
        {!live && last && (
          <button
            className="btn primary"
            disabled={isWriting}
            onClick={() => {
              if (!doc) void writeRunDocument(ex.id, last.runNumber, { quiet: true });
              openDocument(ex.id, last.runNumber);
            }}
          >
            {doc ? 'Open report' : isWriting ? 'Writing…' : 'Write report'}
          </button>
        )}
        {(ex.status === 'completed' || ex.status === 'aborted') && (
          <button className="btn" onClick={() => void startAndWatch(ex)}>
            Run again
          </button>
        )}
      </div>
    </article>
  );
}
