/**
 * The floating edit toolbar: a thin strip snapped to the top-right edge of the map while the map is
 * being edited (the map editor unlocked). Pull it out (tap the tab, or drag it left) for the tools;
 * push it back (or tap) to tuck it away to a slim tab.
 *
 *   Eraser  tap or drag over walls to open them, or over laid floor to take it up
 *   Fill    with a floor picked in the Library, a tap on a room lays it over the whole room
 *
 *   With a piece selected (like Canva's item tools): Copy, Flip and Delete. Always: Undo, and
 *   Done to put down whatever is in hand.
 *
 * Tapping a piece on the map no longer raises its settings sheet: the piece's picture appears at
 * the top of the strip, and tapping that picture opens the full settings (name and the rest).
 *
 * The piece, floor or wall tool in hand shows at the top of the strip, and as a small picture on
 * the tab when the strip is tucked away.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { finishSwatch } from '../game/front/finishes';
import { doorSwatch } from '../game/front/doors';
import { windowSwatch } from '../game/front/windows';
import { DOOR_STYLES, WINDOW_STYLES } from '@institute/shared';
import { useEditor } from '../store/editor';
import { useStore } from '../store/store';
import { getScene } from '../game/PhaserGame';
import { thumbOf, wallPic, WALL_ICONS } from './sections/LibrarySection';

const swatches = new Map<string, string>();
const swatch = (id: string) => {
  let s = swatches.get(id);
  if (!s) swatches.set(id, (s = finishSwatch(id)));
  return s;
};

/** What is in hand: the piece, floor or wall tool being used (null when just tapping pieces). */
function useCurrent(): { pic: ReactNode; name: string; piece?: boolean; room?: string; door?: string; window?: string } | null {
  const tool = useEditor((s) => s.tool);
  const item = useEditor((s) => s.item);
  const character = useEditor((s) => s.character);
  const finish = useEditor((s) => s.finish);
  const room = useEditor((s) => s.room);
  const selectedId = useEditor((s) => s.selectedId);
  const sel = useStore((s) => (selectedId ? s.world?.facility.objects.find((o) => o.id === selectedId) ?? null : null));
  const roomEdit = useEditor((s) => s.roomEdit);
  const picked = useStore((s) => (roomEdit ? s.world?.facility.rooms.find((r) => r.id === roomEdit) ?? null : null));
  const doorId = useEditor((s) => s.doorId);
  const doorKind = useEditor((s) => s.doorKind);
  const door = useStore((s) => (doorId ? s.world?.facility.doors.find((d) => d.id === doorId) ?? null : null));
  const windowId = useEditor((s) => s.windowId);
  const windowKind = useEditor((s) => s.windowKind);
  const win = useStore((s) => (windowId ? (s.world?.facility.windows ?? []).find((w) => w.id === windowId) ?? null : null));
  const doorPic = (kind: string) => <img src={doorSwatch(kind)} alt="" style={{ imageRendering: 'pixelated', objectFit: 'cover' }} />;
  const doorName = (kind: string) => DOOR_STYLES.find((d) => d.id === kind)?.name ?? 'Door';
  const windowPic = (kind: string) => <img src={windowSwatch(kind)} alt="" style={{ imageRendering: 'pixelated', objectFit: 'cover' }} />;
  const windowName = (kind: string) => WINDOW_STYLES.find((w) => w.id === kind)?.name ?? 'Window';
  if (tool === 'select' && door) return { pic: doorPic(door.kind), name: doorName(door.kind), door: door.id };
  if (tool === 'door' && doorKind) return { pic: doorPic(doorKind), name: doorName(doorKind) };
  if (tool === 'select' && win) return { pic: windowPic(win.kind), name: windowName(win.kind), window: win.id };
  if (tool === 'window' && windowKind) return { pic: windowPic(windowKind), name: windowName(windowKind) };
  if (tool === 'select' && picked) return { pic: WALL_ICONS.room, name: picked.name, room: picked.id };
  if (tool === 'select' && sel) {
    const pic = thumbOf({ id: `sel-${sel.type}-${sel.sprite ?? ''}-${sel.variant ?? ''}-${sel.w}x${sel.h}`, type: sel.type, w: sel.w, h: sel.h, variant: sel.variant, sprite: sel.sprite });
    return { pic: <img src={pic} alt="" />, name: sel.label ?? sel.type.replace(/-/g, ' '), piece: true };
  }
  if (tool === 'place' && item) return { pic: <img src={thumbOf(item)} alt="" />, name: item.name };
  if (tool === 'place' && character) return { pic: <span className="glyph">☺</span>, name: character.name };
  if (tool === 'finish' && finish) return { pic: finish.id ? <img src={swatch(finish.id)} alt="" /> : <span className="glyph">↺</span>, name: finish.name };
  if (tool === 'room') return { pic: room?.wall ? <img src={wallPic(room.wall)} alt="" style={{ imageRendering: 'pixelated' }} /> : WALL_ICONS.room, name: room?.name ?? 'Room' };
  if (tool === 'wall') return { pic: WALL_ICONS.wall, name: 'Wall' };
  if (tool === 'erase') return { pic: WALL_ICONS.erase, name: 'Eraser' };
  if (tool === 'door' || tool === 'door-move') return { pic: <span className="glyph">▯</span>, name: 'Door' };
  if (tool === 'window' || tool === 'window-move') return { pic: <span className="glyph">▭</span>, name: 'Window' };
  return null;
}

const OPEN_KEY = 'institute.editdock.open';
function readOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_KEY) !== '0';
  } catch {
    return true;
  }
}

function EraserIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d="M14.5 4.5l5 5-8.5 8.5H6.5L4 15.5a1.5 1.5 0 010-2.1z" />
      <path d="M9.5 9.5l5 5" />
      <path d="M11 18h9" />
    </svg>
  );
}

const svg = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
    {d}
  </svg>
);
const UndoIcon = () => svg(<><path d="M9 7L4.5 11.5 9 16" /><path d="M5 11.5h9a5 5 0 010 10h-2" /></>);
const DuplicateIcon = () => svg(<><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2" /></>);
const FlipIcon = () => svg(<><path d="M12 3v18" strokeDasharray="2 2.2" /><path d="M9 7L3.5 17H9z" /><path d="M15 7l5.5 10H15z" fill="currentColor" fillOpacity="0.25" /></>);
const DeleteIcon = () => svg(<><path d="M4.5 7h15" /><path d="M9.5 7V4.8h5V7" /><path d="M6.5 7l1 12.2h9l1-12.2" /><path d="M10.3 10.5v5.5M13.7 10.5v5.5" /></>);
const DoneIcon = () => svg(<path d="M5 12.5l4.5 4.5L19 7.5" />);

function FillIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d="M5 11.5L11.5 5l7 7-6.5 6.5a1.5 1.5 0 01-2.1 0L5 13.6a1.5 1.5 0 010-2.1z" />
      <path d="M5.2 12h13" />
      <path d="M9 3.5l2.5 1.5" />
      <path d="M20 15.5c.9 1.3 1.4 2.2 1.4 2.9a1.4 1.4 0 01-2.8 0c0-.7.5-1.6 1.4-2.9z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function EditDock() {
  const unlocked = useEditor((s) => s.unlocked);
  const active = useEditor((s) => s.active);
  const tool = useEditor((s) => s.tool);
  const fill = useEditor((s) => s.fill);
  const finish = useEditor((s) => s.finish);
  const gesture = useEditor((s) => s.gesture);
  const [open, setOpenState] = useState(readOpen);
  const drag = useRef<{ x: number; moved: boolean } | null>(null);
  const current = useCurrent();
  const selectedId = useEditor((s) => s.selectedId);
  const roomEdit = useEditor((s) => s.roomEdit);
  const doorId = useEditor((s) => s.doorId);
  const windowId = useEditor((s) => s.windowId);
  // Tapping a piece, a room, a door or a window on the map brings the strip out, so its picture and tools are right there.
  useEffect(() => {
    if (selectedId || roomEdit || doorId || windowId) setOpenState(true);
  }, [selectedId, roomEdit, doorId, windowId]);
  const selected = useStore((s) => (selectedId ? s.world?.facility.objects.find((o) => o.id === selectedId) ?? null : null));
  if (!unlocked || !active) return null;

  const setOpen = (v: boolean) => {
    setOpenState(v);
    try {
      localStorage.setItem(OPEN_KEY, v ? '1' : '0');
    } catch {
      /* private mode */
    }
  };
  const ed = () => useEditor.getState();
  const toggleEraser = () => ed().setTool(tool === 'erase' ? 'select' : 'erase');
  const toggleFill = () => {
    const on = !fill;
    ed().setFill(on);
    if (on && !finish && tool !== 'erase') useStore.getState().toast('Fill is on: pick a floor in the Library, then tap a room', 'info');
  };

  return (
    <div className={`edit-dock ${open ? 'open' : ''} ${gesture ? 'aside' : ''}`} role="toolbar" aria-label="Edit tools">
      <button
        className="edit-dock-tab"
        aria-label={open ? 'Tuck the edit tools away' : 'Show the edit tools'}
        aria-expanded={open}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, moved: false };
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x;
          // Pull left to bring the tools out, push right to tuck them away.
          if (dx < -16 && !open) {
            d.moved = true;
            setOpen(true);
          } else if (dx > 16 && open) {
            d.moved = true;
            setOpen(false);
          }
        }}
        onPointerUp={() => {
          const d = drag.current;
          drag.current = null;
          if (d && !d.moved) setOpen(!open);
        }}
        onPointerCancel={() => (drag.current = null)}
      >
        {current && (
          <span className="edit-dock-cur-mini" title={current.name} aria-hidden>
            {current.pic}
          </span>
        )}
        <span className="grip" aria-hidden>
          <i />
          <i />
          <i />
        </span>
        <span className="chev" aria-hidden>
          {open ? '›' : '‹'}
        </span>
      </button>
      <div className="edit-dock-tools" aria-hidden={!open}>
        {current &&
          (current.room ? (
            // A picked room: its picture opens the room's own sheet (name, lights, people).
            <button className="edit-dock-cur tap" title={`${current.name}: settings`} tabIndex={open ? 0 : -1} onClick={() => useStore.getState().select({ kind: 'room', id: current.room! })}>
              <span className="pic">{current.pic}</span>
              <span className="nm">{current.name}</span>
              <span className="more">Settings</span>
            </button>
          ) : current.window ? (
            // A picked window: its picture opens its settings (style, move, remove).
            <button className="edit-dock-cur tap" title={`${current.name}: settings`} tabIndex={open ? 0 : -1} onClick={() => ed().openWindowSheet(!useEditor.getState().windowSheet)}>
              <span className="pic">{current.pic}</span>
              <span className="nm">{current.name}</span>
              <span className="more">Settings</span>
            </button>
          ) : current.door ? (
            // A picked door: its picture opens its settings (style, lock, move, remove).
            <button className="edit-dock-cur tap" title={`${current.name}: settings`} tabIndex={open ? 0 : -1} onClick={() => ed().openDoorSheet(!useEditor.getState().doorSheet)}>
              <span className="pic">{current.pic}</span>
              <span className="nm">{current.name}</span>
              <span className="more">Settings</span>
            </button>
          ) : current.piece ? (
            // A tapped piece: its picture opens its full settings (name, effects, replace and more).
            <button className="edit-dock-cur tap" title={`${current.name}: settings`} tabIndex={open ? 0 : -1} onClick={() => ed().openItemSheet(!useEditor.getState().itemSheet)}>
              <span className="pic">{current.pic}</span>
              <span className="nm">{current.name}</span>
              <span className="more">Settings</span>
            </button>
          ) : (
            <div className="edit-dock-cur" title={current.name}>
              <span className="pic">{current.pic}</span>
              <span className="nm">{current.name}</span>
            </div>
          ))}
        <button className={`edit-dock-btn ${tool === 'erase' ? 'on' : ''}`} onClick={toggleEraser} title="Eraser" aria-pressed={tool === 'erase'} tabIndex={open ? 0 : -1}>
          <EraserIcon />
          <span>Erase</span>
        </button>
        <button className={`edit-dock-btn ${fill ? 'on' : ''}`} onClick={toggleFill} title="Fill a room" aria-pressed={fill} tabIndex={open ? 0 : -1}>
          <FillIcon />
          <span>Fill</span>
        </button>
        {selected && (
          <>
            <div className="edit-dock-sep" />
            <button
              className="edit-dock-btn"
              title="Duplicate: tap the map to place the copy"
              tabIndex={open ? 0 : -1}
              onClick={() => ed().pick({ id: `dup-${selected.id}`, name: selected.label ?? 'Copy', category: 'Decor & plants', type: selected.type, w: selected.w, h: selected.h, variant: selected.variant, sprite: selected.sprite, licensed: selected.type === 'prop', blocking: selected.blocking })}
            >
              <DuplicateIcon />
              <span>Copy</span>
            </button>
            <button
              className={`edit-dock-btn ${selected.flip ? 'on' : ''}`}
              title="Flip left to right"
              tabIndex={open ? 0 : -1}
              onClick={() => void useStore.getState().run({ type: 'editFacility', edit: { op: 'setObject', id: selected.id, patch: { flip: !selected.flip } } })}
            >
              <FlipIcon />
              <span>Flip</span>
            </button>
            <button className="edit-dock-btn danger" title="Delete" tabIndex={open ? 0 : -1} onClick={() => getScene()?.mapEditor?.removeSelected()}>
              <DeleteIcon />
              <span>Delete</span>
            </button>
          </>
        )}
        {current?.door && (
          <>
            <div className="edit-dock-sep" />
            <button
              className="edit-dock-btn danger"
              title="Take the door out (the wall closes)"
              tabIndex={open ? 0 : -1}
              onClick={() =>
                void useStore
                  .getState()
                  .run({ type: 'editFacility', edit: { op: 'removeDoor', id: current.door! } }, 'Door removed')
                  .then((r) => r.ok && ed().selectDoor(null))
              }
            >
              <DeleteIcon />
              <span>Delete</span>
            </button>
          </>
        )}
        {current?.window && (
          <>
            <div className="edit-dock-sep" />
            <button
              className="edit-dock-btn danger"
              title="Take the window out (the wall closes)"
              tabIndex={open ? 0 : -1}
              onClick={() =>
                void useStore
                  .getState()
                  .run({ type: 'editFacility', edit: { op: 'removeWindow', id: current.window! } }, 'Window removed')
                  .then((r) => r.ok && ed().selectWindow(null))
              }
            >
              <DeleteIcon />
              <span>Delete</span>
            </button>
          </>
        )}
        {current?.room && (
          <>
            <div className="edit-dock-sep" />
            <button
              className="edit-dock-btn danger"
              title="Take the room down (its furniture stays)"
              tabIndex={open ? 0 : -1}
              onClick={() =>
                void useStore
                  .getState()
                  .run({ type: 'editFacility', edit: { op: 'removeRoom', id: current.room! } })
                  .then((r) => r.ok && ed().editRoom(null))
              }
            >
              <DeleteIcon />
              <span>Delete</span>
            </button>
          </>
        )}
        <div className="edit-dock-sep" />
        <button className="edit-dock-btn" title="Undo" tabIndex={open ? 0 : -1} onClick={() => void useStore.getState().run({ type: 'undo' }, 'Undone')}>
          <UndoIcon />
          <span>Undo</span>
        </button>
        {(tool !== 'select' || selected || roomEdit || current?.door || current?.window) && (
          <button
            className="edit-dock-btn"
            title="Done: put down what is in hand"
            tabIndex={open ? 0 : -1}
            onClick={() => {
              ed().cancel();
              ed().select(null);
              ed().editRoom(null);
              ed().selectDoor(null);
              ed().selectWindow(null);
              ed().pickChar(null);
            }}
          >
            <DoneIcon />
            <span>Done</span>
          </button>
        )}
      </div>
    </div>
  );
}
