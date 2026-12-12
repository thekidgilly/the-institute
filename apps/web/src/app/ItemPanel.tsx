/**
 * Settings for a piece of furniture tapped on the map: move it (drag it on the map, or the arrows),
 * replace it with something from the Library, duplicate it or delete it.
 */
import { getScene } from '../game/PhaserGame';
import { useEditor } from '../store/editor';
import { useStore } from '../store/store';
import { Panel } from './components/ui';
import { thumbOf } from './sections/LibrarySection';

export function ItemPanel() {
  const id = useEditor((s) => s.selectedId);
  const objects = useStore((s) => s.world?.facility.objects);
  const rooms = useStore((s) => s.world?.facility.rooms);
  const run = useStore((s) => s.run);
  const o = id ? objects?.find((x) => x.id === id) : undefined;
  if (!o) return null;
  const ed = getScene()?.mapEditor;
  const name = o.label ?? o.type.replace(/-/g, ' ');
  const room = rooms?.find((r) => r.id === o.roomId)?.name ?? 'Corridor';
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
  if (tool === 'select') return null;
  const finish = useEditor((s) => s.finish);
  const lastLaid = useEditor((s) => s.lastLaid);
  const roomName = useStore((s) => {
    const fl = s.world?.facility.floors[0];
    if (!lastLaid || !fl) return '';
    const a = fl.areas[lastLaid.y * fl.width + lastLaid.x];
    return s.world!.facility.rooms.find((r) => r.id === a)?.name ?? s.world!.facility.hallways.find((h) => h.id === a)?.name ?? '';
  });
  const what = character
    ? `Tap a room to bring in ${character.name}`
    : item
      ? `Tap the map to place: ${item.name}`
      : finish
        ? `${finish.name}: tap or drag over floor tiles`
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
