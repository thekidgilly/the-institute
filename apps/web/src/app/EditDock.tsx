/**
 * The floating edit toolbar on the right edge of the map while the map is being edited. A short
 * handle sits on its top-left corner: tap it (or pull it left) for the tools, tap it (or push it
 * right) to tuck them away. The tools column never runs past the bottom of the map: it scrolls
 * (with a fade showing there is more), and on short screens (a phone on its side) the buttons sit
 * two to a row.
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
import { DOOR_STYLES, layoutOfRoom, WINDOW_STYLES } from '@institute/shared';
import { useEditor } from '../store/editor';
import { useStore } from '../store/store';
import { getScene } from '../game/PhaserGame';
import { thumbOf, wallPic, WALL_ICONS } from './sections/LibrarySection';
import { characterThumb } from './sections/ExperimentBoard';
import { displayName } from '@institute/shared';
import { focusMap } from '../game/PhaserGame';
import { openEditor } from './sections/CharactersSection';

const swatches = new Map<string, string>();
const swatch = (id: string) => {
  let s = swatches.get(id);
  if (!s) swatches.set(id, (s = finishSwatch(id)));
  return s;
};

/** What is in hand: the piece, floor or wall tool being used (null when just tapping pieces). */
function useCurrent(): { pic: ReactNode; name: string; piece?: boolean; room?: string; layout?: string; door?: string; window?: string; character?: string } | null {
  const tool = useEditor((s) => s.tool);
  const person = useStore((s) => (s.selection?.kind === 'character' ? s.world?.characters.find((c) => c.id === s.selection!.id && c.status === 'active') ?? null : null));
  const item = useEditor((s) => s.item);
  const character = useEditor((s) => s.character);
  const finish = useEditor((s) => s.finish);
  const room = useEditor((s) => s.room);
  const selectedId = useEditor((s) => s.selectedId);
  const sel = useStore((s) => (selectedId ? s.world?.facility.objects.find((o) => o.id === selectedId) ?? null : null));
  const roomEdit = useEditor((s) => s.roomEdit);
  const picked = useStore((s) => (roomEdit ? s.world?.facility.rooms.find((r) => r.id === roomEdit) ?? null : null));
  // A room of a placed layout stands for the whole layout (moved and taken up as one block).
  const block = useStore((s) => (roomEdit && s.world ? layoutOfRoom(s.world.facility, roomEdit) ?? null : null));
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
  // A tapped character (locked or not): their picture, with their tools.
  if (tool === 'select' && person && !sel && !picked && !door && !win) return { pic: <img src={characterThumb(person)} alt="" />, name: displayName(person), character: person.id };
  if (tool === 'select' && door) return { pic: doorPic(door.kind), name: doorName(door.kind), door: door.id };
  if (tool === 'door' && doorKind) return { pic: doorPic(doorKind), name: doorName(doorKind) };
  if (tool === 'select' && win) return { pic: windowPic(win.kind), name: windowName(win.kind), window: win.id };
  if (tool === 'window' && windowKind) return { pic: windowPic(windowKind), name: windowName(windowKind) };
  if (tool === 'select' && picked) return { pic: WALL_ICONS.room, name: block?.name ?? picked.name, room: picked.id, ...(block ? { layout: block.id } : {}) };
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
const DragIcon = () => svg(<><path d="M4 18c3-1 4-4 6-6s5-3 10-4" /><rect x="3" y="15" width="4" height="4" rx="1" /><rect x="17" y="5" width="4" height="4" rx="1" /></>);
const LockedIcon = () => svg(<><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V7.5a4 4 0 018 0v3" /><path d="M12 14.5v2.5" /></>);
const UnlockedIcon = () => svg(<><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V7.5a4 4 0 017.6-1.7" /><path d="M12 14.5v2.5" /></>);
const FollowIcon = () => svg(<><circle cx="12" cy="12" r="3.2" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3" /><circle cx="12" cy="12" r="7.5" /></>);
const AroundIcon = () => svg(<><rect x="8" y="8" width="8" height="8" rx="1" /><rect x="3.5" y="3.5" width="17" height="17" rx="2" strokeDasharray="2.4 2" /></>);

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
  // Whether the tools column has more above or below (it scrolls on short screens): drawn as fades.
  const toolsRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ up: false, down: false });
  const measure = () => {
    const el = toolsRef.current;
    if (!el) return;
    const up = el.scrollTop > 2;
    const down = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
    setMore((m) => (m.up === up && m.down === down ? m : { up, down }));
  };
  useEffect(() => {
    const el = toolsRef.current;
    if (!el) return;
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    for (const c of Array.from(el.children)) ro?.observe(c);
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  });
  const selectedId = useEditor((s) => s.selectedId);
  const roomEdit = useEditor((s) => s.roomEdit);
  const doorId = useEditor((s) => s.doorId);
  const windowId = useEditor((s) => s.windowId);
  // Tapping a piece, a room, a door or a window on the map brings the strip out, so its picture and tools are right there.
  const personId = useStore((s) => (s.selection?.kind === 'character' ? s.selection.id : null));
  const follow = useStore((s) => s.follow);
  useEffect(() => {
    if (selectedId || roomEdit || doorId || windowId || personId) setOpenState(true);
  }, [selectedId, roomEdit, doorId, windowId, personId]);
  const selected = useStore((s) => (selectedId ? s.world?.facility.objects.find((o) => o.id === selectedId) ?? null : null));
  // A sheet rising from the bottom (a character's card, a section) on a phone: the strip stops
  // above it, so neither covers the other (the sheet's close button stays in reach).
  const dockRef = useRef<HTMLDivElement>(null);
  const [lift, setLift] = useState(0);
  useEffect(() => {
    const t = setInterval(() => {
      const dock = dockRef.current;
      const stage = dock?.parentElement;
      if (!dock || !stage) return;
      const st = stage.getBoundingClientRect();
      let top = Infinity;
      for (const el of Array.from(stage.querySelectorAll<HTMLElement>('.panel'))) {
        const r = el.getBoundingClientRect();
        // Bottom sheets span the width; side panels on wide screens don't touch the strip.
        if (r.width >= st.width - 4 && r.top > st.top + 60) top = Math.min(top, r.top);
      }
      const next = top === Infinity ? 0 : Math.max(0, Math.round(st.bottom - top + 6));
      setLift((v) => (Math.abs(v - next) > 2 ? next : v));
    }, 250);
    return () => clearInterval(t);
  }, []);
  // Every hook above this line: the dock comes and goes (editing locked, a screen over the map),
  // and a hook after the early return crashed the whole app when it came back.
  const finishMode = useEditor((s) => s.finishMode);
  const ringWidth = useEditor((s) => s.ringWidth);
  // Shown whether the map editor is locked or not: the lock itself is its first button.
  if (!active) return null;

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
  const done = () => {
    useStore.getState().select(null);
    ed().cancel();
    ed().select(null);
    ed().editRoom(null);
    ed().selectDoor(null);
    ed().selectWindow(null);
    ed().pickChar(null);
  };
  const removePerson = (id: string) => {
    const c = useStore.getState().world?.characters.find((x) => x.id === id);
    void useStore
      .getState()
      .run({ type: 'archiveCharacter', id }, `${c ? displayName(c) : 'Character'} removed from the map · Undo brings them back`)
      .then((r) => {
        if (!r.ok) return;
        useStore.getState().select(null);
        ed().pickChar(null);
      });
  };
  const toggleFill = () => {
    const on = !fill;
    ed().setFill(on);
    if (on && !finish && tool !== 'erase') useStore.getState().toast('Fill is on: pick a floor in the Library, then tap a room', 'info');
  };

  return (
    <div ref={dockRef} className={`edit-dock ${open ? 'open' : ''} ${gesture ? 'aside' : ''}`} role="toolbar" aria-label="Edit tools" style={lift ? { bottom: lift } : undefined}>
      <button
        className={`edit-dock-tab ${current ? '' : 'bare'}`}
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
        {/* What is in hand, as a small picture; with nothing in hand, just the arrow. */}
        {current && (
          <span className="edit-dock-cur-mini" title={current.name} aria-hidden>
            {current.pic}
          </span>
        )}
        <svg className={`edit-dock-chev ${open ? 'in' : ''}`} viewBox="0 0 12 12" width="12" height="12" aria-hidden>
          <path d="M7.5 2.5 4 6l3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div ref={toolsRef} className={`edit-dock-tools ${more.up ? 'more-up' : ''} ${more.down ? 'more-down' : ''}`} aria-hidden={!open} onScroll={measure}>
        {/* Put down what is in hand (stop drawing or placing, let go of the piece): a small x on
            the corner of its picture, or at the top when nothing is pictured. */}
        {(tool !== 'select' || selected || roomEdit || current?.door || current?.window || current?.character) && (
          <button className={`edit-dock-x ${current ? 'on-pic' : ''}`} title="Done: put it down" aria-label="Done: put it down" tabIndex={open ? 0 : -1} onClick={done}>
            <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden>
              <path d="M3 3l6 6M9 3L3 9" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
            </svg>
          </button>
        )}
        <button
          className={`edit-dock-btn lock ${unlocked ? 'on' : ''}`}
          title={unlocked ? 'Map editor on: tap to lock the map' : 'Map locked: tap to edit the map'}
          aria-pressed={unlocked}
          tabIndex={open ? 0 : -1}
          onClick={() => ed().setUnlocked(!unlocked)}
        >
          {unlocked ? <UnlockedIcon /> : <LockedIcon />}
          <span>{unlocked ? 'Editing' : 'Locked'}</span>
        </button>
        <div className="edit-dock-sep" />
        {current &&
          (current.character ? (
            // A tapped character: their picture opens their full settings.
            <button className="edit-dock-cur tap" title={`${current.name}: edit`} tabIndex={open ? 0 : -1} onClick={() => openEditor(current.character!)}>
              <span className="pic">{current.pic}</span>
              <span className="nm">{current.name}</span>
              <span className="more">Edit</span>
            </button>
          ) : current.room ? (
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
        {current?.character && (
          <>
            <button
              className={`edit-dock-btn ${follow ? 'on' : ''}`}
              title="Follow with the camera"
              tabIndex={open ? 0 : -1}
              onClick={() => {
                const st = useStore.getState();
                st.setFollow(!st.follow);
                const c = st.world?.characters.find((x) => x.id === current.character);
                if (!st.follow && c) focusMap(c.position.x, c.position.y, 3);
              }}
            >
              <FollowIcon />
              <span>Follow</span>
            </button>
            <button className="edit-dock-btn danger" title="Remove from the map (Undo brings them back)" tabIndex={open ? 0 : -1} onClick={() => removePerson(current.character!)}>
              <DeleteIcon />
              <span>Remove</span>
            </button>
            <div className="edit-dock-sep" />
          </>
        )}
        {unlocked && (
          <>
        {/* Laying a floor: drag it tile by tile, or lay a hallway round a room (1 to 3 wide). */}
        {finish && (
          <>
            <button className={`edit-dock-btn ${finishMode === 'drag' ? 'on' : ''}`} title="Drag to lay the floor" tabIndex={open ? 0 : -1} onClick={() => ed().setFinishMode('drag')}>
              <DragIcon />
              <span>Drag</span>
            </button>
            <button
              className={`edit-dock-btn ${finishMode === 'around' ? 'on' : ''}`}
              title="A hallway round a room: tap again for wider"
              tabIndex={open ? 0 : -1}
              onClick={() => ed().setFinishMode('around', finishMode === 'around' ? (ringWidth % 3) + 1 : ringWidth || 1)}
            >
              <AroundIcon />
              <span>{finishMode === 'around' ? `Around ×${ringWidth}` : 'Around'}</span>
            </button>
          </>
        )}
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
              title={current.layout ? 'Take the whole layout up (Undo puts it back)' : 'Take the room down (its furniture stays)'}
              tabIndex={open ? 0 : -1}
              onClick={() =>
                void useStore
                  .getState()
                  .run({ type: 'editFacility', edit: current.layout ? { op: 'removeLayout', id: current.layout } : { op: 'removeRoom', id: current.room! } })
                  .then((r) => r.ok && ed().editRoom(null))
              }
            >
              <DeleteIcon />
              <span>Delete</span>
            </button>
          </>
        )}
          <div className="edit-dock-sep" />
          </>
        )}
        <button className="edit-dock-btn" title="Undo" tabIndex={open ? 0 : -1} onClick={() => void useStore.getState().run({ type: 'undo' }, 'Undone')}>
          <UndoIcon />
          <span>Undo</span>
        </button>
      </div>
    </div>
  );
}
