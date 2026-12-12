/**
 * Command Center: the Head Doctor's god-mode menu. One place to watch (cameras), read the record
 * (log), dress and direct the Doctor himself, and pull the facility's levers (time, freeze, AI,
 * assemblies, alarms and other events). The Overview tab sums it all up at a glance.
 */
import { displayName, formatSimTime, MASK_STYLES, type Character, type Emotion } from '@institute/shared';
import { focusMap } from '../../game/PhaserGame';
import { useCommand, type CommandTab } from '../../store/command';
import { openStreamCam } from '../../store/streamcam';
import { useStore } from '../../store/store';
import { DOCTOR_LOOKS } from '../CharacterEditor';
import { Portrait, SectionTitle } from '../components/ui';
import { openEditor } from './CharactersSection';
import { FacilityControls } from './DirectorSection';
import { LogSection } from './LogSection';
import { StudioSection } from './StudioSection';

const TABS: { id: CommandTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'doctor', label: 'The Doctor' },
  { id: 'cameras', label: 'Cameras' },
  { id: 'log', label: 'Log' },
  { id: 'controls', label: 'Controls' },
];

/** Moods worth the Doctor's attention. */
const TROUBLED: Emotion[] = ['afraid', 'anxious', 'irritated', 'suspicious', 'lonely'];

export function CommandCenterSection() {
  const tab = useCommand((s) => s.tab);
  const setTab = useCommand((s) => s.setTab);
  return (
    <>
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'overview' && <Overview />}
      {tab === 'doctor' && <Doctor />}
      {tab === 'cameras' && <StudioSection />}
      {tab === 'log' && <LogSection />}
      {tab === 'controls' && <FacilityControls />}
    </>
  );
}

function goTo(c: Character): void {
  useStore.getState().select({ kind: 'character', id: c.id });
  focusMap(c.position.x, c.position.y, 2.6);
}

function Overview() {
  const world = useStore((s) => s.world);
  const incidents = useStore((s) => s.incidents);
  const run = useStore((s) => s.run);
  const setTab = useCommand((s) => s.setTab);
  if (!world) return null;
  const s = world.settings;
  const people = world.characters.filter((c) => c.status === 'active');
  const frozen = people.filter((c) => c.autonomy === 'frozen').length;
  const running = world.experiments.filter((e) => e.status === 'running');
  const today = Math.floor(world.clock.simMinutes / 1440);
  const todays = incidents.filter((i) => Math.floor(i.simTime / 1440) === today);
  const troubled = people.filter((c) => c.kind !== 'director' && TROUBLED.includes(c.emotion.mood)).slice(0, 5);
  const head = people.find((c) => c.kind === 'director');
  return (
    <>
      <div className="cc-tiles">
        <div className="cc-tile">
          <b>{people.length}</b>
          <span>in the facility</span>
        </div>
        <div className="cc-tile">
          <b>{running.length}</b>
          <span>experiments running</span>
        </div>
        <div className="cc-tile">
          <b>{todays.length}</b>
          <span>incidents today</span>
        </div>
        <div className={`cc-tile ${world.activeEvents.length ? 'alert' : ''}`}>
          <b>{world.activeEvents.length}</b>
          <span>{world.activeEvents.length ? world.activeEvents.map((e) => e.kind.replace(/-/g, ' ')).join(', ') : 'events active'}</span>
        </div>
      </div>

      <SectionTitle>God mode</SectionTitle>
      <div className="btn-row">
        <button className={`btn ${s.facilityFrozen ? 'on' : ''}`} onClick={() => run({ type: 'setFacilityFrozen', frozen: !s.facilityFrozen })}>
          {s.facilityFrozen ? 'Unfreeze everyone' : `Freeze everyone${frozen ? ` (${frozen} frozen)` : ''}`}
        </button>
        <button className="btn" onClick={() => run({ type: 'advanceTime', minutes: 60 }, 'Skipped ahead 1 hour')}>
          Skip 1 hour
        </button>
        <button className="btn" onClick={() => run({ type: 'triggerEvent', kind: 'alarm' })}>
          Sound the alarm
        </button>
        {world.activeEvents.length > 0 && (
          <button className="btn" onClick={() => run({ type: 'clearEvents' }, 'Events cleared')}>
            End all events
          </button>
        )}
        <button className="btn" onClick={() => setTab('controls')}>
          More controls…
        </button>
      </div>

      <SectionTitle>Needs your attention</SectionTitle>
      {troubled.length === 0 && <p className="muted small">Everyone is holding steady.</p>}
      <div className="list">
        {troubled.map((c) => (
          <button key={c.id} className="row" onClick={() => goTo(c)}>
            <Portrait c={c} />
            <span className="grow">
              <div className="name">{displayName(c)}</div>
              <div className="sub">
                {c.emotion.mood} · {c.activity?.label ?? 'deciding what to do'}
              </div>
            </span>
          </button>
        ))}
      </div>

      {running.length > 0 && (
        <>
          <SectionTitle>Running experiments</SectionTitle>
          <div className="list">
            {running.map((e) => (
              <button key={e.id} className="row" onClick={() => useStore.getState().openSection('experiments')}>
                <span className="grow">
                  <div className="name">{e.name}</div>
                  <div className="sub">{e.participants.length} people</div>
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      <SectionTitle>Latest from the log</SectionTitle>
      {incidents.length === 0 && <p className="muted small">Nothing logged yet.</p>}
      {[...incidents]
        .reverse()
        .slice(0, 4)
        .map((i) => (
          <div key={i.id} className="entry">
            <div className="meta">
              {formatSimTime(i.simTime)} · {i.category}
            </div>
            <div>{i.summary}</div>
          </div>
        ))}
      <div className="btn-row" style={{ marginTop: 6 }}>
        <button className="btn" onClick={() => setTab('log')}>
          Open the log
        </button>
        <button className="btn" onClick={() => setTab('cameras')}>
          Watch the cameras
        </button>
        {head && (
          <button className="btn" onClick={() => setTab('doctor')}>
            The Doctor
          </button>
        )}
      </div>
    </>
  );
}

function Doctor() {
  const world = useStore((s) => s.world);
  const run = useStore((s) => s.run);
  if (!world) return null;
  const head = world.characters.find((c) => c.kind === 'director' && c.status === 'active');
  if (!head) return <p className="muted">The Head Doctor is not in the facility.</p>;
  const a = head.appearance;
  const dress = (look: Partial<typeof a>, label: string) => run({ type: 'updateCharacter', id: head.id, patch: { appearance: { ...a, ...look } } }, label);
  const controlled = head.autonomy === 'controlled';
  return (
    <>
      <div className="head-card">
        <Portrait c={head} large />
        <div className="grow">
          <div className="small mono muted">HEAD DOCTOR · {head.subjectNumber}</div>
          <b>{displayName(head)}</b>
          <div className="small muted bio">{head.activity?.label ?? 'Deciding what to do'}</div>
          <div className="btn-row">
            <button className="btn" onClick={() => goTo(head)}>
              Find him
            </button>
            <button className="btn" onClick={() => openEditor(head.id)}>
              Name, bio &amp; full look
            </button>
          </div>
        </div>
      </div>

      <SectionTitle>Outfit</SectionTitle>
      <div className="cc-looks">
        {DOCTOR_LOOKS.map((l) => {
          const on = a.clothing === l.look.clothing && a.clothingColor === l.look.clothingColor;
          return (
            <button key={l.name} className={`btn ${on ? 'on' : ''}`} onClick={() => void dress(l.look, `The Doctor changes into the ${l.name.toLowerCase()}`)}>
              {l.name}
            </button>
          );
        })}
      </div>

      <SectionTitle>Mask</SectionTitle>
      <div className="chips">
        {MASK_STYLES.map((m) => (
          <button key={m} className={`chip ${(a.mask ?? 'none') === m ? 'on' : ''}`} onClick={() => void dress({ mask: m }, m === 'none' ? 'Mask off' : `The Doctor puts on the ${m} mask`)}>
            {m === 'none' ? 'No mask' : m}
          </button>
        ))}
      </div>

      <SectionTitle>Direct him</SectionTitle>
      <div className="btn-row">
        <button className={`btn ${controlled ? 'on' : ''}`} onClick={() => run({ type: 'setAutonomy', id: head.id, mode: controlled ? 'autonomous' : 'controlled' })}>
          {controlled ? 'Let him act on his own' : 'Take control of him'}
        </button>
        <button
          className="btn"
          onClick={() => openStreamCam()}
        >
          Go live on his stream cam
        </button>
      </div>
      <p className="small muted">{controlled ? 'He waits for your orders: tap a room or a person on the map to send him there.' : 'He runs the facility on his own until you take control.'}</p>
    </>
  );
}
