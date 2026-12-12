/**
 * Small overlays on the map: the "tap again to open" chip for a lit-up room, and the experiment
 * HUD shown while you watch a run (name, time, the people in it, pause / end / details).
 */
import { displayName, formatSimTime } from '@institute/shared';
import { focusMap, focusRoom } from '../game/PhaserGame';
import { useStore } from '../store/store';
import { Portrait } from './components/ui';
import { openExperiment } from './sections/ExperimentsSection';

export function TapHint() {
  const id = useStore((s) => s.highlight);
  const room = useStore((s) => s.world?.facility.rooms.find((r) => r.id === id));
  if (!room) return null;
  const open = () => {
    useStore.getState().select({ kind: 'room', id: room.id });
    focusRoom(room.id);
  };
  return (
    <div className="tap-hint" role="status">
      <span className="mono small">{room.code}</span>
      <b>{room.name}</b>
      <span className="muted small hide-sm">Tap again to open</span>
      <button className="btn primary" onClick={open}>
        Open
      </button>
      <button className="btn" aria-label="Dismiss" onClick={() => useStore.getState().setHighlight(null)}>
        ✕
      </button>
    </div>
  );
}

export function WatchHud() {
  const watching = useStore((s) => s.watching);
  const world = useStore((s) => s.world);
  const now = useStore((s) => s.lastFrameSim);
  const run = useStore((s) => s.run);
  const ex = world?.experiments.find((e) => e.id === watching);
  if (!world || !ex) return null;
  const live = ex.status === 'running' || ex.status === 'paused';
  const elapsed = ex.startedAt !== undefined ? Math.max(0, (now || world.clock.simMinutes) - ex.startedAt) : 0;
  const people = ex.participants.map((p) => world.characters.find((c) => c.id === p.characterId)).filter((c): c is NonNullable<typeof c> => !!c);
  const room = world.facility.rooms.find((r) => r.id === ex.roomId);
  const stop = () => useStore.getState().watch(null);
  return (
    <div className="watch-hud" role="region" aria-label="Watching an experiment">
      <div className="wh-top">
        <span className={`wh-dot ${ex.status}`} />
        <span className="wh-name">
          {ex.name}
          <span className="muted small mono">
            {' '}
            · run {ex.runNumber} · {room?.name ?? ''}
          </span>
        </span>
        <button className="btn" onClick={stop} aria-label="Stop watching">
          ✕
        </button>
      </div>
      {live ? (
        <div className="bar">
          <span className="label">{formatSimTime(elapsed, false)}</span>
          <span className="track">
            <span className="fill" style={{ width: `${Math.min(100, (elapsed / Math.max(1, ex.durationMin)) * 100)}%` }} />
          </span>
          <span className="val">{ex.durationMin}m</span>
        </div>
      ) : (
        <p className="small">Run {ex.status === 'aborted' ? 'aborted' : 'complete'}. The report is ready.</p>
      )}
      <div className="wh-people">
        {people.map((c) => (
          <button
            key={c.id}
            title={`Follow ${displayName(c)}`}
            onClick={() => {
              useStore.getState().select({ kind: 'character', id: c.id }, true);
              focusMap(c.position.x, c.position.y);
            }}
          >
            <Portrait c={c} />
            <span>{c.firstName}</span>
          </button>
        ))}
      </div>
      <div className="btn-row">
        {ex.status === 'running' && (
          <button className="btn" onClick={() => void run({ type: 'pauseExperiment', id: ex.id })}>
            Pause
          </button>
        )}
        {ex.status === 'paused' && (
          <button className="btn" onClick={() => void run({ type: 'resumeExperiment', id: ex.id })}>
            Resume
          </button>
        )}
        {live && (
          <button className="btn" onClick={() => void run({ type: 'endExperiment', id: ex.id }, 'Run ended; report written')}>
            End &amp; report
          </button>
        )}
        <button className="btn" onClick={() => room && focusRoom(room.id)}>
          Frame room
        </button>
        <button className="btn primary" onClick={() => openExperiment(ex.id, live ? 'live' : 'runs')}>
          {live ? 'Details' : 'Report'}
        </button>
      </div>
    </div>
  );
}
