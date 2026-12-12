/**
 * Settings for a piece of furniture tapped on the map: move it (drag it on the map, or the arrows),
 * replace it with something from the Library, duplicate it or delete it.
 */
import { getScene } from '../game/PhaserGame';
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

export function ItemPanel() {
  const id = useEditor((s) => s.selectedId);
  const objects = useStore((s) => s.world?.facility.objects);
  const rooms = useStore((s) => s.world?.facility.rooms);
  const run = useStore((s) => s.run);
  const o = id ? objects?.find((x) => x.id === id) : undefined;
  if (!o) return null;
  const ed = getScene()?.mapEditor;
  const name = o.label ?? o.type.replace(/-/g, ' ');
  const room = o.roomId === 'grounds' ? 'Grounds' : (rooms?.find((r) => r.id === o.roomId)?.name ?? 'Corridor');
  const close = () => useEditor.getState().select(null);
  return (
    <Panel side="right" title={name} code={`${room.toUpperCase()} · ${o.w}×${o.h} TILES`} onClose={close}>
      <div className="item-head">
        <img src={thumbOf({ id: `sel-${o.type}-${o.w}x${o.h}-${o.variant ?? 0}-${o.sprite ?? ''}`, type: o.type, w: o.w, h: o.h, variant: o.variant, sprite: o.sprite })} alt="" />
        <p className="small muted">
          Press and drag it on the map to move it. It snaps to the floor tiles and turns red where it can't go.
          {o.spots.length ? ` People use it to ${[...new Set(o.spots.flatMap((s) => s.activities))].join(', ')}.` : ''}
        </p>
      </div>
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
        <button className="btn" onClick={() => useEditor.getState().pick({ id: `dup-${o.id}`, name, category: 'Decor & plants', type: o.type, w: o.w, h: o.h, variant: o.variant, sprite: o.sprite, licensed: o.type === 'prop' })}>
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
  const furnish = useEditor((s) => s.furnish);
  const lastLaid = useEditor((s) => s.lastLaid);
  const roomName = useStore((s) => {
    const fl = s.world?.facility.floors[0];
    if (!lastLaid || !fl) return '';
    const a = fl.areas[lastLaid.y * fl.width + lastLaid.x];
    return s.world!.facility.rooms.find((r) => r.id === a)?.name ?? s.world!.facility.hallways.find((h) => h.id === a)?.name ?? '';
  });
  if (tool === 'select') return null;
  const what = roomTpl
    ? `${roomTpl.name}: drag across open ground to draw it, or tap to drop it at ${roomTpl.w}×${roomTpl.h}`
    : character
    ? `Tap a room to bring in ${character.name}`
    : item
      ? `Tap the map to place: ${item.name}`
      : finish
        ? `${finish.name}: tap or drag over floor tiles`
        : tool === 'door'
          ? 'Tap a wall between two rooms to put a door in it'
          : tool === 'door-move'
            ? 'Tap a wall to move the door there'
            : tool === 'wall'
          ? 'Tap or drag over floor to build walls'
          : 'Tap or drag over walls to open them';
  const painting = tool === 'wall' || tool === 'floor' || tool === 'finish';
  return (
    <div className="place-bar">
      <span className="grow">
        {what}
        {hint && <b className="warn"> · {hint}</b>}
      </span>
      {roomTpl && (
        <button className={`btn ${furnish ? 'on' : ''}`} onClick={() => useEditor.getState().setFurnish(!furnish)}>
          {furnish ? '✓ Furnished' : 'Empty'}
        </button>
      )}
      {finish && lastLaid && (
        <button className="btn primary" onClick={() => getScene()?.mapEditor?.layWholeRoom()}>
          Apply to entire room{roomName ? ` · ${roomName}` : ''}
        </button>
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
