import { ModelPicker } from './components/ModelPicker';
import { MemoryEditor, RelationshipSliders, WhyPanel, AddRelationship } from './MindEditors';
import { openEditor } from './sections/CharactersSection';
import { AUTONOMY_MODES, CLEARANCE_LABELS, FLOOR_FINISHES, areaAt, displayName, formatSimTime, type AutonomyMode, type Character, type Clearance } from '@institute/shared';
import { useState } from 'react';
import { focusMap } from '../game/PhaserGame';
import { useStore } from '../store/store';
import { openStreamCam } from '../store/streamcam';
import { Bar, confirmAction, Panel, Portrait, SectionTitle, SourceTag } from './components/ui';

const MODE_HELP: Record<AutonomyMode, string> = {
  autonomous: 'Lives on their own: needs, schedule and personality decide.',
  directed: 'Pursues the objective you give them, then returns to autonomy.',
  frozen: 'Stops in place. Time stands still for them.',
  controlled: 'You move them by hand: select them, then click a tile.',
};

export function Inspector() {
  const selection = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  if (!selection) return null;
  if (selection.kind === 'character') return <CharacterInspector id={selection.id} onClose={() => select(null)} />;
  return <RoomInspector id={selection.id} onClose={() => select(null)} />;
}

function CharacterInspector({ id, onClose }: { id: string; onClose: () => void }) {
  const world = useStore((s) => s.world);
  const run = useStore((s) => s.run);
  const follow = useStore((s) => s.follow);
  const setFollow = useStore((s) => s.setFollow);
  const providers = useStore((s) => s.providers);
  const [tab, setTab] = useState<'status' | 'mind' | 'people'>('status');
  const [teleportRoom, setTeleportRoom] = useState('');
  const c = world?.characters.find((x) => x.id === id);
  if (!world || !c) return null;
  const floor = world.facility.floors[0];
  const where = world.facility.rooms.find((r) => r.id === areaAt(floor, c.position.x, c.position.y))?.name ?? world.facility.hallways.find((h) => h.id === areaAt(floor, c.position.x, c.position.y))?.name ?? 'Corridor';
  const provider = providers.find((p) => p.id === c.ai.providerId);
  const memories = world.memories.filter((m) => m.characterId === c.id).sort((a, b) => b.simTime - a.simTime);
  const rels = world.relationships.filter((r) => r.fromId === c.id);
  const nameOf = (cid?: string) => {
    const o = world.characters.find((x) => x.id === cid);
    return o ? displayName(o) : 'someone';
  };
  const active = c.status === 'active';
  return (
    <Panel side="right" title={displayName(c)} code={`${c.subjectNumber} · ${c.kind === 'director' ? 'HEAD DOCTOR' : c.kind.toUpperCase()}${c.isDemo ? ' · DEMO' : ''}`} onClose={onClose}>
      <div style={{ display: 'flex', gap: 12, marginBottom: 10 }}>
        <Portrait c={c} large />
        <dl className="kv" style={{ gridTemplateColumns: '80px 1fr', flex: 1 }}>
          <dt>Role</dt>
          <dd>{c.occupation}</dd>
          <dt>Age</dt>
          <dd>{c.age}</dd>
          <dt>Where</dt>
          <dd>{active ? where : 'Archived'}</dd>
          <dt>Clearance</dt>
          <dd title={CLEARANCE_LABELS[c.clearance as Clearance]}>L{c.clearance}</dd>
          <dt>Mind</dt>
          <dd>
            {provider?.name ?? c.ai.providerId}
            {c.ai.modelId ? ` · ${c.ai.modelId}` : ''}
          </dd>
        </dl>
      </div>
      {active && (
        <>
          <SectionTitle>Mind</SectionTitle>
          <ModelPicker providerId={c.ai.providerId} modelId={c.ai.modelId} onChange={(providerId, modelId) => void run({ type: 'updateCharacter', id: c.id, patch: { ai: { ...c.ai, providerId, modelId } } }, `${displayName(c)} now thinks with ${modelId || providerId}`)} />
          <div className="grid2">
            <label className="field">
              <span>How often the model decides</span>
              <select value={c.ai.decisionFrequency} onChange={(e) => void run({ type: 'updateCharacter', id: c.id, patch: { ai: { ...c.ai, decisionFrequency: e.target.value as typeof c.ai.decisionFrequency } } })}>
                <option value="low">Low (1 in 3)</option>
                <option value="normal">Normal (1 in 2)</option>
                <option value="high">High (every time)</option>
              </select>
            </label>
            <label className="field">
              <span>Speech</span>
              <select value={c.ai.responseStyle} onChange={(e) => void run({ type: 'updateCharacter', id: c.id, patch: { ai: { ...c.ai, responseStyle: e.target.value as typeof c.ai.responseStyle } } })}>
                <option value="terse">Terse</option>
                <option value="conversational">Conversational</option>
                <option value="expressive">Expressive</option>
              </select>
            </label>
          </div>
        </>
      )}

      {active && (
        <>
          <div className="btn-row" style={{ margin: '8px 0' }}>
            <button className="btn" onClick={() => openEditor(c.id)}>
              {c.kind === 'director' ? 'Customise the Head Doctor' : 'Edit character'}
            </button>
            {c.kind === 'director' && (
              <button className="btn" onClick={() => openStreamCam()}>
                ● Streaming camera
              </button>
            )}
          </div>
          <SectionTitle>Autonomy</SectionTitle>
          <div className="grid2">
            {AUTONOMY_MODES.map((m) => (
              <button key={m} className={`btn ${c.autonomy === m ? 'on' : ''}`} onClick={() => run({ type: 'setAutonomy', id: c.id, mode: m })} disabled={world.settings.facilityFrozen && m !== 'frozen'}>
                {m}
              </button>
            ))}
          </div>
          <p className="small muted">{MODE_HELP[c.autonomy]}</p>
          <div className="btn-row">
            <button
              className={`btn ${follow ? 'on' : ''}`}
              onClick={() => {
                setFollow(!follow);
                if (!follow) focusMap(c.position.x, c.position.y, 3);
              }}
            >
              {follow ? 'Stop following' : 'Follow with camera'}
            </button>
          </div>
        </>
      )}

      <div className="btn-row" style={{ marginTop: 14 }}>
        {(['status', 'mind', 'people'] as const).map((t) => (
          <button key={t} className={`btn ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)}>
            {t === 'status' ? 'Status' : t === 'mind' ? `Memories (${memories.length})` : `People (${rels.length})`}
          </button>
        ))}
      </div>

      {tab === 'status' && (
        <>
          <SectionTitle>Now</SectionTitle>
          <p>
            <b>{c.autonomy === 'frozen' ? 'Frozen' : c.activity?.label ?? 'Deciding what to do'}</b>
            {c.activity && c.autonomy !== 'frozen' && (
              <>
                {' '}
                <SourceTag source={c.activity.source === 'ai' ? 'ai' : c.activity.source === 'director' || c.activity.source === 'controlled' ? 'director' : c.activity.source === 'experiment' ? 'experiment' : 'local'} />
              </>
            )}
          </p>
          {c.objective && (
            <p className="small">
              Objective: {c.objective.description} <span className="tag ok">{c.objective.status}</span>
            </p>
          )}
          <p className="small muted">
            Mood {c.emotion.mood} · stress {Math.round(c.emotion.stress)}
          </p>
          <WhyPanel c={c} memories={memories} />
          <SectionTitle>Needs</SectionTitle>
          <Bar label="Hunger" value={c.needs.hunger} />
          <Bar label="Energy" value={c.needs.energy} />
          <Bar label="Social" value={c.needs.social} />
          <Bar label="Focus" value={c.needs.focus} />
          <Bar label="Comfort" value={c.needs.comfort} />
          <SectionTitle>Decisions</SectionTitle>
          {c.decisions.length === 0 && <p className="muted small">No decisions recorded yet.</p>}
          {c.decisions.slice(0, 12).map((d) => (
            <div key={d.id} className={`entry ${d.accepted ? '' : 'rejected'}`}>
              <div className="meta">
                {formatSimTime(d.at)} <SourceTag source={d.source} model={d.model} /> {!d.accepted && <span className="tag red">rejected</span>}
              </div>
              <div>
                {d.intent} — {d.reason}
              </div>
              {d.rejectionReason && <div className="small muted">Why rejected: {d.rejectionReason}</div>}
            </div>
          ))}
          <SectionTitle>Background</SectionTitle>
          <p className="small">{c.background || 'No background written.'}</p>
          <p className="small muted">{c.personality.decisionTendencies}</p>
        </>
      )}

      {tab === 'mind' && (
        <>
          <p className="small muted">What this character knows: things they experienced, were told, believe or only half recall. Private memories are kept to themselves unless they trust someone.</p>
          <MemoryEditor c={c} memories={memories} nameOf={nameOf} />
        </>
      )}

      {tab === 'people' && (
        <>
          <p className="small muted">How {c.firstName} feels about others (each side has their own view).</p>
          {rels.length === 0 && <p className="muted">Has not met anyone yet.</p>}
          <AddRelationship c={c} known={rels.map((r) => r.toId)} />
          {rels
            .sort((a, b) => b.familiarity - a.familiarity)
            .map((r) => (
              <div key={r.toId} className="entry">
                <div>
                  <b>{nameOf(r.toId)}</b> <span className="small muted">· {r.interactions} interactions</span>
                </div>
                <RelationshipSliders fromId={c.id} r={r} />
              </div>
            ))}
        </>
      )}

      {active && c.kind !== 'director' && (
        <>
          <SectionTitle>Director actions</SectionTitle>
          <div className="grid2">
            <select value={teleportRoom} onChange={(e) => setTeleportRoom(e.target.value)}>
              <option value="">Teleport to…</option>
              {world.facility.rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <button className="btn" disabled={!teleportRoom} onClick={() => run({ type: 'teleport', id: c.id, roomId: teleportRoom }).then((r) => r.ok && setTeleportRoom(''))}>
              Teleport
            </button>
          </div>
          <p className="small muted">They will remember suddenly finding themselves somewhere else.</p>
          <div className="btn-row" style={{ marginTop: 8 }}>
            <button
              className="btn danger"
              onClick={() =>
                confirmAction({
                  title: 'Archive character',
                  body: `${displayName(c)} will be removed from the facility. Their memories and relationships are kept and you can restore them from the Characters panel.`,
                  confirmLabel: 'Archive',
                  danger: true,
                  onConfirm: () => void run({ type: 'archiveCharacter', id: c.id }, `${displayName(c)} archived`).then((r) => r.ok && onClose()),
                })
              }
            >
              Archive
            </button>
          </div>
        </>
      )}
    </Panel>
  );
}

const LIGHT_COLOURS: { label: string; color?: number }[] = [
  { label: 'As built' },
  { label: 'Warm', color: 0xffc98a },
  { label: 'Daylight', color: 0xf4f6ff },
  { label: 'Cool blue', color: 0x7fb8ff },
  { label: 'Cyan', color: 0x64ece2 },
  { label: 'Red alert', color: 0xff3b30 },
  { label: 'Violet', color: 0xa070ff },
];
const ROOM_EVENTS: { kind: 'alarm' | 'lockdown' | 'announcement' | 'strange-noise' | 'power-flicker' | 'blackout'; label: string }[] = [
  { kind: 'alarm', label: 'Alarm' },
  { kind: 'lockdown', label: 'Lockdown' },
  { kind: 'announcement', label: 'Announcement' },
  { kind: 'strange-noise', label: 'Strange noise' },
  { kind: 'power-flicker', label: 'Lights flicker' },
  { kind: 'blackout', label: 'Blackout' },
];

function RoomInspector({ id, onClose }: { id: string; onClose: () => void }) {
  const world = useStore((s) => s.world);
  const run = useStore((s) => s.run);
  const select = useStore((s) => s.select);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [send, setSend] = useState<string[]>([]);
  const [level, setLevel] = useState<number | null>(null);
  const room = world?.facility.rooms.find((r) => r.id === id);
  if (!world || !room) return null;
  const floor = world.facility.floors[0];
  const occ = world.characters.filter((c) => c.status === 'active' && areaAt(floor, c.position.x, c.position.y) === room.id);
  const away = world.characters.filter((c) => c.status === 'active' && c.kind !== 'director' && !occ.includes(c));
  const doors = world.facility.doors.filter((d) => d.areaA === room.id || d.areaB === room.id);
  const allLocked = doors.length > 0 && doors.every((d) => d.locked);
  const lighting = room.lighting ?? {};
  const setLighting = (patch: { off?: boolean; level?: number; color?: number | undefined }) => {
    const next = { ...lighting, ...patch };
    if (patch.color === undefined && 'color' in patch) delete next.color;
    const empty = !next.off && (next.level ?? 1) === 1 && next.color === undefined;
    void run({ type: 'editFacility', edit: { op: 'setRoom', id: room.id, patch: { lighting: empty ? null : next } } });
  };
  const other = (a: string, b: string) => {
    const o = a === room.id ? b : a;
    return world.facility.rooms.find((r) => r.id === o)?.name ?? world.facility.hallways.find((h) => h.id === o)?.name ?? o;
  };
  const roomCells = () => {
    const cells: { x: number; y: number; finish: string }[] = [];
    for (let y = 0; y < floor.height; y++) for (let x = 0; x < floor.width; x++) if (floor.areas[y * floor.width + x] === room.id) cells.push({ x, y, finish: '' });
    return cells;
  };
  const currentFinish = (() => {
    const f = floor.finish;
    if (!f) return '';
    const b = room.bounds;
    return f[(b.y + Math.floor(b.h / 2)) * floor.width + b.x + Math.floor(b.w / 2)] ?? '';
  })();
  const sendAll = async (now: boolean) => {
    for (const cid of send) {
      if (now) await run({ type: 'teleport', id: cid, roomId: room.id });
      else await run({ type: 'overrideActivity', id: cid, activity: 'idle', roomId: room.id });
    }
    setSend([]);
  };
  return (
    <Panel side="right" title={room.name} code={`${room.code} · ${room.theme.toUpperCase()}`} onClose={onClose}>
      {editing ? (
        <div className="room-rename">
          <label className="small muted">Name</label>
          <input className="text" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          <label className="small muted">Code</label>
          <input className="text mono" value={code} maxLength={8} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          <div className="btn-row">
            <button
              className="btn primary"
              onClick={() =>
                void run({ type: 'editFacility', edit: { op: 'setRoom', id: room.id, patch: { name, code } } }, 'Room renamed').then((r) => r.ok && setEditing(false))
              }
            >
              Save
            </button>
            <button className="btn" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="btn-row" style={{ marginBottom: 6 }}>
          <button
            className="btn"
            onClick={() => {
              setName(room.name);
              setCode(room.code);
              setEditing(true);
            }}
          >
            ✎ Rename room
          </button>
          {world.facility.objects.some((o) => o.roomId === room.id && o.type === 'stream-desk') && (
            <button className="btn primary" onClick={() => openStreamCam()}>
              ● Streaming camera
            </button>
          )}
        </div>
      )}
      <p className="small">{room.description}</p>

      <SectionTitle>Inside now · {occ.length}</SectionTitle>
      {occ.length === 0 && <p className="muted small">Empty.</p>}
      <div className="list">
        {occ.map((c) => (
          <button key={c.id} className="row" onClick={() => select({ kind: 'character', id: c.id })}>
            <Portrait c={c} />
            <span className="grow">
              <div className="name">{displayName(c)}</div>
              <div className="sub">{c.activity?.label ?? (c.autonomy === 'frozen' ? 'Frozen' : 'Standing by')}</div>
            </span>
          </button>
        ))}
      </div>

      <SectionTitle>Send people here</SectionTitle>
      <div className="chips">
        {away.map((c) => (
          <button key={c.id} className={`chip ${send.includes(c.id) ? 'on' : ''}`} onClick={() => setSend(send.includes(c.id) ? send.filter((x) => x !== c.id) : [...send, c.id])}>
            {displayName(c)}
          </button>
        ))}
      </div>
      <div className="btn-row">
        <button className="btn primary" disabled={!send.length} onClick={() => void sendAll(false)}>
          Walk here{send.length ? ` (${send.length})` : ''}
        </button>
        <button className="btn" disabled={!send.length} onClick={() => void sendAll(true)}>
          Bring here now
        </button>
      </div>

      <SectionTitle>Doors · {doors.length}</SectionTitle>
      {doors.length > 0 && (
        <div className="btn-row">
          <button className={`btn ${allLocked ? '' : 'danger'}`} onClick={() => doors.forEach((d) => d.locked === allLocked && void run({ type: 'setDoorLocked', doorId: d.id, locked: !allLocked }))}>
            {allLocked ? '🔓 Unlock all doors' : '🔒 Lock all doors'}
          </button>
        </div>
      )}
      <div className="list">
        {doors.map((d) => (
          <div key={d.id} className="row" style={{ cursor: 'default' }}>
            <span className="grow">
              <div className="name">To {other(d.areaA, d.areaB)}</div>
              <div className="sub">
                {d.kind} door · needs L{d.accessLevel}
              </div>
            </span>
            <button className={`btn ${d.locked ? 'danger' : ''}`} onClick={() => run({ type: 'setDoorLocked', doorId: d.id, locked: !d.locked })}>
              {d.locked ? 'Unlock' : 'Lock'}
            </button>
          </div>
        ))}
      </div>
      <SectionTitle>Clearance required</SectionTitle>
      <select value={room.accessLevel} onChange={(e) => run({ type: 'setRoomAccess', roomId: room.id, accessLevel: Number(e.target.value) as Clearance })}>
        {([0, 1, 2, 3] as const).map((l) => (
          <option key={l} value={l}>
            Level {l} · {CLEARANCE_LABELS[l]}
          </option>
        ))}
      </select>

      <SectionTitle>Lights</SectionTitle>
      <div className="btn-row">
        <button className={`btn ${lighting.off ? '' : 'on'}`} onClick={() => setLighting({ off: !lighting.off })}>
          {lighting.off ? '○ Lights off' : '● Lights on'}
        </button>
      </div>
      <label className="small muted">Brightness · {Math.round((level ?? lighting.level ?? 1) * 100)}%</label>
      <input
        type="range"
        min={0.2}
        max={1.6}
        step={0.05}
        disabled={lighting.off}
        value={level ?? lighting.level ?? 1}
        onChange={(e) => setLevel(Number(e.target.value))}
        onPointerUp={() => {
          if (level !== null) setLighting({ level });
          setLevel(null);
        }}
        onKeyUp={() => {
          if (level !== null) setLighting({ level });
          setLevel(null);
        }}
        style={{ width: '100%' }}
      />
      <div className="chips">
        {LIGHT_COLOURS.map((l) => (
          <button key={l.label} className={`chip ${lighting.color === l.color ? 'on' : ''}`} disabled={lighting.off} onClick={() => setLighting({ color: l.color })}>
            {l.color !== undefined && <span className="swatch" style={{ background: `#${l.color.toString(16).padStart(6, '0')}` }} />}
            {l.label}
          </button>
        ))}
      </div>

      <SectionTitle>Floor</SectionTitle>
      <select
        value={currentFinish}
        onChange={(e) =>
          void run({ type: 'editFacility', edit: { op: 'paintFloor', cells: roomCells().map((c) => ({ ...c, finish: e.target.value })) } }, 'New floor laid')
        }
      >
        <option value="">Original floor</option>
        {FLOOR_FINISHES.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>

      <SectionTitle>Room events</SectionTitle>
      <div className="chips">
        {ROOM_EVENTS.map((ev) => (
          <button key={ev.kind} className="chip" onClick={() => run({ type: 'triggerEvent', kind: ev.kind, roomId: room.id }, `${ev.label}: ${room.name}`)}>
            {ev.label}
          </button>
        ))}
      </div>

      {room.id !== 'open-ground' && (
        <>
          <SectionTitle>Building</SectionTitle>
          <button
            className="btn danger"
            onClick={() =>
              confirmAction({
                title: `Take down ${room.name}?`,
                body: 'Its walls and doors come down and it becomes open ground again. The furniture stays where it is. You can undo this.',
                confirmLabel: 'Take down',
                danger: true,
                onConfirm: () =>
                  void run({ type: 'editFacility', edit: { op: 'removeRoom', id: room.id } }, `${room.name} taken down`).then((r) => {
                    if (r.ok) onClose();
                  }),
              })
            }
          >
            Take down this room
          </button>
        </>
      )}

      <SectionTitle>About</SectionTitle>
      <dl className="kv">
        <dt>Used for</dt>
        <dd>{room.purposes.join(', ')}</dd>
        <dt>Capacity</dt>
        <dd>{room.capacity}</dd>
      </dl>
    </Panel>
  );
}
