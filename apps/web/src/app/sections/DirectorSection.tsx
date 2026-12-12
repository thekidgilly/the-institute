import { formatSimTime, SCENARIO_EVENTS, type ScenarioEventKind } from '@institute/shared';
import { useState } from 'react';
import { useStore } from '../../store/store';
import { confirmAction, SectionTitle } from '../components/ui';

/** Facility-wide controls (in the Facility section): skip time, freeze, AI, assembly, scenario events. */
export function FacilityControls() {
  const world = useStore((s) => s.world);
  const run = useStore((s) => s.run);
  const [eventRoom, setEventRoom] = useState('');
  const [announcement, setAnnouncement] = useState('Attention all personnel. Report to your assigned areas.');
  if (!world) return null;
  const s = world.settings;
  const callAssembly = async () => {
    const people = world.characters.filter((c) => c.status === 'active' && c.autonomy !== 'frozen');
    await run({ type: 'triggerEvent', kind: 'announcement', message: 'All students to the Lecture Hall. The Head Doctor will address you.' });
    // The Director goes first so the lectern is free; everyone else takes a seat.
    const order = [...people.filter((c) => c.kind === 'director'), ...people.filter((c) => c.kind !== 'director')];
    let seated = 0;
    for (const c of order) {
      const r = await run({ type: 'overrideActivity', id: c.id, activity: c.kind === 'director' ? 'work' : 'observe', roomId: 'lecture' });
      if (r.ok) seated++;
    }
    useStore.getState().toast(`Assembly called: ${seated} of ${order.length} on their way to the Lecture Hall.`, 'ok');
  };
  const trigger = (kind: ScenarioEventKind) =>
    run({ type: 'triggerEvent', kind, roomId: kind === 'strange-noise' || kind === 'alarm' ? eventRoom || undefined : undefined, message: kind === 'announcement' ? announcement : undefined });
  return (
    <>
      <SectionTitle>Skip ahead</SectionTitle>
      <div className="btn-row">
        <button className="btn" onClick={() => run({ type: 'advanceTime', minutes: 10 }, 'Skipped ahead 10 minutes')}>
          +10 min
        </button>
        <button className="btn" onClick={() => run({ type: 'advanceTime', minutes: 60 }, 'Skipped ahead 1 hour')}>
          +1 hour
        </button>
        <button className="btn" onClick={() => run({ type: 'advanceTime', minutes: 480 }, 'Skipped ahead 8 hours')}>
          +8 hours
        </button>
      </div>
      <p className="muted small">Pause and speed are in the top bar. Skipping ahead runs the simulation instantly on local behaviour (no AI calls while skipping).</p>

      <SectionTitle>Whole facility</SectionTitle>
      <div className="btn-row">
        <button className={`btn ${s.facilityFrozen ? 'on' : ''}`} onClick={() => run({ type: 'setFacilityFrozen', frozen: !s.facilityFrozen })}>
          {s.facilityFrozen ? 'Unfreeze everyone' : 'Freeze everyone'}
        </button>
        <button className={`btn ${!s.aiEnabled ? 'on' : ''}`} onClick={() => run({ type: 'setAIEnabled', enabled: !s.aiEnabled })}>
          {s.aiEnabled ? 'Turn AI off' : 'Turn AI on'}
        </button>
      </div>

      <SectionTitle>Assembly</SectionTitle>
      <p className="small muted">Calls everyone who is not frozen to the Lecture Hall. The Head Doctor takes the lectern; the others take seats.</p>
      <div className="btn-row">
        <button className="btn primary" onClick={() => void callAssembly()} disabled={!world.facility.rooms.some((r) => r.id === 'lecture')}>
          Call an assembly
        </button>
      </div>

      <SectionTitle>Scenario events</SectionTitle>
      <div className="grid2" style={{ marginBottom: 8 }}>
        <label className="field">
          Room (alarm, noise)
          <select value={eventRoom} onChange={(e) => setEventRoom(e.target.value)}>
            <option value="">Whole facility</option>
            {world.facility.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Announcement text
          <input value={announcement} maxLength={200} onChange={(e) => setAnnouncement(e.target.value)} />
        </label>
      </div>
      <div className="list">
        {SCENARIO_EVENTS.map((e) => {
          const active = world.activeEvents.find((a) => a.kind === e.kind);
          return (
            <div key={e.kind} className="row" style={{ cursor: 'default' }}>
              <span className="grow">
                <div className="name">{e.label}</div>
                <div className="sub">{active ? `Active until ${formatSimTime(active.endsAt, false)}` : e.description}</div>
              </span>
              <button className="btn" onClick={() => trigger(e.kind)}>
                {active ? 'Restart' : 'Trigger'}
              </button>
            </div>
          );
        })}
      </div>
      {world.activeEvents.length > 0 && (
        <div className="btn-row" style={{ marginTop: 8 }}>
          <button className="btn" onClick={() => run({ type: 'clearEvents' }, 'Events cleared')}>
            End all events
          </button>
        </div>
      )}

    </>
  );
}

/** Every Director action, with undo and the full reset (in the Log section). */
export function DirectorLog() {
  const world = useStore((s) => s.world);
  const run = useStore((s) => s.run);
  if (!world) return null;
  const lastUndoable = [...world.directorLog].reverse().find((a) => !a.undone && a.inverse);
  return (
    <>
      <SectionTitle>Your actions</SectionTitle>
      <div className="btn-row" style={{ marginBottom: 8 }}>
        <button className="btn" disabled={!lastUndoable} onClick={() => run({ type: 'undo' })} title={lastUndoable?.summary}>
          Undo last action
        </button>
        <button
          className="btn danger"
          onClick={() =>
            confirmAction({
              title: 'Reset simulation',
              body: 'This replaces the whole facility with the starting demonstration: all characters, memories, relationships and incidents are discarded. This cannot be undone.',
              confirmLabel: 'Reset everything',
              danger: true,
              onConfirm: () => void run({ type: 'resetSimulation', confirm: true }, 'Simulation reset'),
            })
          }
        >
          Reset simulation
        </button>
      </div>
      {world.directorLog.length === 0 && <p className="muted">No Director actions yet.</p>}
      {[...world.directorLog]
        .reverse()
        .slice(0, 40)
        .map((a) => (
          <div key={a.id} className="entry">
            <div className="meta">
              {formatSimTime(a.simTime)} · {a.type}
              {a.undone && ' · undone'}
            </div>
            <div style={{ textDecoration: a.undone ? 'line-through' : 'none' }}>{a.summary}</div>
          </div>
        ))}
    </>
  );
}
