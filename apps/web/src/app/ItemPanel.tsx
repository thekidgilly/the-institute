/**
 * Settings for a piece of furniture tapped on the map: move it (drag it on the map, or the arrows),
 * replace it with something from the Library, duplicate it or delete it.
 */
import { getScene } from '../game/PhaserGame';
import { fxEffect } from '../game/fx';
import { useState } from 'react';
import type { FacilityObject, FxSettings } from '@institute/shared';
import { useEditor } from '../store/editor';
import { useStore } from '../store/store';
import { Panel } from './components/ui';
import { thumbOf } from './sections/LibrarySection';

const DOOR_KINDS: { id: 'standard' | 'security' | 'blast'; label: string }[] = [
  { id: 'standard', label: 'Standard' },
  { id: 'security', label: 'Security' },
  { id: 'blast', label: 'Blast door' },
];

/** Settings for a door tapped on the map: lock it, change its kind, move it or take it out. */
export function DoorPanel() {
  const id = useEditor((s) => s.doorId);
  const world = useStore((s) => s.world);
  const run = useStore((s) => s.run);
  const d = id ? world?.facility.doors.find((x) => x.id === id) : undefined;
  if (!world || !d) return null;
  const name = (a: string) => world.facility.rooms.find((r) => r.id === a)?.name ?? world.facility.hallways.find((h) => h.id === a)?.name ?? a;
  const close = () => useEditor.getState().selectDoor(null);
  const edit = (e: Parameters<typeof run>[0], ok?: string) => run(e, ok);
  return (
    <Panel side="right" title={`Door · ${name(d.areaA)}`} code={`TO ${name(d.areaB).toUpperCase()} · ${d.tiles.length} WIDE`} onClose={close}>
      <div className="btn-row">
        <button className={`btn ${d.locked ? 'danger' : ''}`} onClick={() => void edit({ type: 'setDoorLocked', doorId: d.id, locked: !d.locked })}>
          {d.locked ? '🔒 Locked' : '🔓 Unlocked'}
        </button>
      </div>
      <div className="chips" style={{ marginTop: 8 }}>
        {DOOR_KINDS.map((k) => (
          <button key={k.id} className={`chip ${d.kind === k.id ? 'on' : ''}`} onClick={() => d.kind !== k.id && void edit({ type: 'editFacility', edit: { op: 'setDoorKind', id: d.id, kind: k.id } })}>
            {k.label}
          </button>
        ))}
      </div>
      <div className="btn-row" style={{ marginTop: 10 }}>
        <button className="btn" onClick={() => useEditor.getState().setTool('door-move')}>
          Move
        </button>
        <button
          className="btn danger"
          onClick={() => void edit({ type: 'editFacility', edit: { op: 'removeDoor', id: d.id } }, 'Door removed').then((r) => r.ok && close())}
        >
          Remove door
        </button>
        <button className="btn" onClick={() => void run({ type: 'undo' }, 'Undone')}>
          Undo
        </button>
      </div>
    </Panel>
  );
}

const FX_MODES: { id: FxSettings['mode']; label: string }[] = [
  { id: 'always', label: 'Always' },
  { id: 'every', label: 'Every…' },
  { id: 'night', label: 'At night' },
  { id: 'events', label: 'During events' },
  { id: 'experiment', label: 'During experiments' },
  { id: 'manual', label: 'Only when I play it' },
];
const FX_EVENTS: { id: NonNullable<FxSettings['events']>[number]; label: string }[] = [
  { id: 'alarm', label: 'Alarm' },
  { id: 'lockdown', label: 'Lockdown' },
  { id: 'blackout', label: 'Blackout' },
  { id: 'power-flicker', label: 'Power flicker' },
  { id: 'strange-noise', label: 'Strange noise' },
  { id: 'announcement', label: 'Announcement' },
];

/** When a special effect plays. */
function FxControls({ o }: { o: FacilityObject }) {
  const run = useStore((s) => s.run);
  const set: FxSettings = o.fx ?? { mode: 'always' };
  const [every, setEvery] = useState(set.every ?? 10);
  const save = (patch: Partial<FxSettings>) => void run({ type: 'editFacility', edit: { op: 'setObject', id: o.id, patch: { fx: { ...set, ...patch } } } });
  return (
    <div className="fx-controls">
      <div className="lib-sub">Animation</div>
      <div className="chips">
        {FX_MODES.map((m) => (
          <button key={m.id} className={`chip ${set.mode === m.id ? 'on' : ''}`} onClick={() => save({ mode: m.id, ...(m.id === 'every' && !set.every ? { every: 10 } : {}) })}>
            {m.label}
          </button>
        ))}
      </div>
      {set.mode === 'every' && (
        <label className="fx-row">
          <span>Every {every < 60 ? `${every} s` : `${Math.round(every / 6) / 10} min`}</span>
          <input type="range" min={2} max={300} step={1} value={every} onChange={(e) => setEvery(Number(e.target.value))} onPointerUp={() => save({ every })} onKeyUp={() => save({ every })} />
        </label>
      )}
      {set.mode === 'events' && (
        <div className="chips">
          {FX_EVENTS.map((ev) => {
            const on = set.events?.includes(ev.id) ?? false;
            return (
              <button key={ev.id} className={`chip ${on ? 'on' : ''}`} onClick={() => save({ events: on ? (set.events ?? []).filter((x) => x !== ev.id) : [...(set.events ?? []), ev.id] })}>
                {ev.label}
              </button>
            );
          })}
          {!set.events?.length && <span className="small muted">Any event in this room or the whole facility</span>}
        </div>
      )}
      <div className="fx-row">
        <span>Speed</span>
        <div className="chips">
          {[0.5, 1, 1.5, 2].map((k) => (
            <button key={k} className={`chip ${(set.speed ?? 1) === k ? 'on' : ''}`} onClick={() => save({ speed: k })}>
              {k}×
            </button>
          ))}
        </div>
      </div>
      <button className="btn primary" onClick={() => (getScene() as unknown as { playFx?: (id: string) => void } | null)?.playFx?.(o.id)}>
        ▶ Play now
      </button>
    </div>
  );
}

export function ItemPanel() {
  const id = useEditor((s) => s.selectedId);
  const objects = useStore((s) => s.world?.facility.objects);
  const rooms = useStore((s) => s.world?.facility.rooms);
  const run = useStore((s) => s.run);
  const o = id ? objects?.find((x) => x.id === id) : undefined;
  if (!o) return null;
  const ed = getScene()?.mapEditor;
  const name = o.label ?? (o.type === 'fx' ? (fxEffect((o.sprite ?? '').slice(3))?.name ?? 'Effect') : o.type.replace(/-/g, ' '));
  const room = o.roomId === 'grounds' ? 'Grounds' : (rooms?.find((r) => r.id === o.roomId)?.name ?? 'Corridor');
  const close = () => useEditor.getState().select(null);
  return (
    <Panel side="right" compact title={name} code={`${room.toUpperCase()} · ${o.w}×${o.h} TILES`} onClose={close}>
      <div className="item-head">
        <img src={thumbOf({ id: `sel-${o.type}-${o.w}x${o.h}-${o.variant ?? 0}-${o.sprite ?? ''}`, type: o.type, w: o.w, h: o.h, variant: o.variant, sprite: o.sprite })} alt="" />
        <p className="small muted">
          {o.spots.length ? `Used to ${[...new Set(o.spots.flatMap((s) => s.activities))].join(', ')}` : ''}
        </p>
      </div>
      <form key={o.id + name} onSubmit={event => {
        event.preventDefault();
        const label = String(new FormData(event.currentTarget).get('label') ?? '').trim();
        if (label && label !== name) void run({ type: 'editFacility', edit: { op: 'setObject', id: o.id, patch: { label } } });
      }}>
        <input name="label" aria-label="Item name" defaultValue={name} maxLength={80} required />
        <button className="btn">Rename</button>
      </form>
      <div className="btn-row" aria-label="Move item">
        {([['←', -1, 0], ['↑', 0, -1], ['↓', 0, 1], ['→', 1, 0]] as const).map(([arrow, dx, dy]) =>
          <button key={arrow} className="btn" aria-label={`Move ${arrow}`} onClick={() => ed?.nudge(dx, dy)}>{arrow}</button>)}
      </div>
      {o.type === 'fx' && <FxControls o={o} />}
      <div className="btn-row" style={{ marginTop: 10 }}>
        <button
          className="btn"
          onClick={() => {
            useEditor.getState().setReplacing(true);
            useStore.getState().openSection('editor');
          }}
        >
          Replace
        </button>
        <button className="btn" onClick={() => useEditor.getState().pick({ id: `dup-${o.id}`, name, category: 'Decor & plants', type: o.type, w: o.w, h: o.h, variant: o.variant, sprite: o.sprite, licensed: o.type === 'prop', blocking: o.blocking })}>
          Duplicate
        </button>
        <button className="btn danger" onClick={() => ed?.removeSelected()}>
          Delete
        </button>
        <button className="btn" onClick={() => void run({ type: 'undo' }, 'Undone')}>
          Undo
        </button>
      </div>
    </Panel>
  );
}

/** While placing or painting: what the next tap does, why it cannot go there, and a way out. */
export function PlaceBar() {
  const tool = useEditor((s) => s.tool);
  const item = useEditor((s) => s.item);
  const character = useEditor((s) => s.character);
  const hint = useEditor((s) => s.hint);
  const run = useStore((s) => s.run);
  const finish = useEditor((s) => s.finish);
  const roomTpl = useEditor((s) => s.room);
  const finishMode = useEditor((s) => s.finishMode);
  const ringWidth = useEditor((s) => s.ringWidth);
  const setFinishMode = useEditor((s) => s.setFinishMode);
  if (tool === 'select') return null;
  const what = roomTpl
    ? 'Room · drag corner to corner'
    : character
    ? `Tap a room to bring in ${character.name}`
    : item
      ? `Place · ${item.name}`
      : finish
        ? finishMode === 'around'
          ? `${finish.name} · tap a room for a hallway round it`
          : `${finish.name} · drag to lay flooring`
        : tool === 'window' ? 'Tap a wall to add glass, or glass to remove it'
        : tool === 'door'
          ? 'Tap a wall for a door'
          : tool === 'door-move'
            ? 'Tap a wall to move the door'
            : tool === 'wall'
          ? 'Wall · drag to draw'
          : tool === 'erase'
            ? 'Eraser · tap or drag over walls and floors'
            : 'Remove wall · drag over walls';
  // Drawing tools stay ready for the next stroke or room: Undo, and Done to finish.
  const painting = tool === 'wall' || tool === 'floor' || tool === 'finish' || tool === 'erase' || !!roomTpl;
  return (
    <div className="place-bar">
      <span className="grow">
        {what}
        {hint && <b className="warn"> · {hint}</b>}
      </span>
      {finish && (
        <span className="seg place-seg" role="group" aria-label="How to lay the floor">
          <button className={finishMode === 'drag' ? 'on' : ''} onClick={() => setFinishMode('drag')}>
            Drag
          </button>
          {[1, 2, 3].map((w) => (
            <button key={w} className={finishMode === 'around' && ringWidth === w ? 'on' : ''} title={`Hallway ${w} tile${w === 1 ? '' : 's'} wide round a room`} onClick={() => setFinishMode('around', w)}>
              {w === 1 ? 'Around ×1' : `×${w}`}
            </button>
          ))}
        </span>
      )}
      {painting && (
        <button className="btn" onClick={() => void run({ type: 'undo' }, 'Undone')}>
          Undo
        </button>
      )}
      <button className="btn" onClick={() => useEditor.getState().cancel()}>
        {painting ? 'Done' : 'Cancel'}
      </button>
    </div>
  );
}
