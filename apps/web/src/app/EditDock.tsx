/**
 * The floating edit toolbar: a thin strip snapped to the top-right edge of the map while the map is
 * being edited (the map editor unlocked). Pull it out (tap the tab, or drag it left) for the tools;
 * push it back (or tap) to tuck it away to a slim tab.
 *
 *   Eraser  tap or drag over walls to open them, or over laid floor to take it up
 *   Fill    with a floor picked in the Library, a tap on a room lays it over the whole room
 *           (with the eraser, takes the whole room's laid floor up)
 */
import { useRef, useState } from 'react';
import { useEditor } from '../store/editor';
import { useStore } from '../store/store';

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
  const [open, setOpenState] = useState(readOpen);
  const drag = useRef<{ x: number; moved: boolean } | null>(null);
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
    <div className={`edit-dock ${open ? 'open' : ''}`} role="toolbar" aria-label="Edit tools">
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
        <button className={`edit-dock-btn ${tool === 'erase' ? 'on' : ''}`} onClick={toggleEraser} title="Eraser" aria-pressed={tool === 'erase'} tabIndex={open ? 0 : -1}>
          <EraserIcon />
          <span>Erase</span>
        </button>
        <button className={`edit-dock-btn ${fill ? 'on' : ''}`} onClick={toggleFill} title="Fill a room" aria-pressed={fill} tabIndex={open ? 0 : -1}>
          <FillIcon />
          <span>Fill</span>
        </button>
      </div>
    </div>
  );
}
