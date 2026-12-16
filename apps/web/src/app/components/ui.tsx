import { sprite as atlasSprite } from '../../game/licensed';
import type { Character, DecisionSource } from '@institute/shared';
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { portraitDataUrl } from '../../game/art/characterArt';
import { useStore } from '../../store/store';

/** True on a phone held upright, where panels become bottom sheets so the map stays in view. */
function usePortraitPhone(): boolean {
  const q = '(max-width: 760px) and (orientation: portrait)';
  const [on, setOn] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches);
  useEffect(() => {
    const m = window.matchMedia?.(q);
    if (!m) return;
    const f = () => setOn(m.matches);
    f();
    m.addEventListener?.('change', f);
    return () => m.removeEventListener?.('change', f);
  }, []);
  return on;
}

export function Panel({ title, code, onClose, children, side = 'left', compact = false }: { title: string; code?: string; onClose: () => void; children: ReactNode; side?: 'left' | 'right'; compact?: boolean }) {
  // On a phone held upright every panel is a sheet over the bottom of the map, so the map stays in
  // view. Drag its handle or title down to put it away, up to give it the whole screen; tap the
  // handle to switch sizes. (The inspector is always this kind of sheet on a phone.)
  const portrait = usePortraitPhone();
  const [full, setFull] = useState(false);
  const [drag, setDrag] = useState<{ y0: number; dy: number; moved: boolean } | null>(null);
  // A drag ends with a click on the handle: that click must not toggle the size again.
  const dragged = useRef(false);
  const sheet = side === 'right' || portrait;
  const grab = sheet
    ? {
        onPointerDown: (e: RPointerEvent) => {
          if ((e.target as HTMLElement).closest('.close')) return;
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          setDrag({ y0: e.clientY, dy: 0, moved: false });
        },
        onPointerMove: (e: RPointerEvent) => {
          if (!drag) return;
          const dy = e.clientY - drag.y0;
          setDrag({ ...drag, dy, moved: drag.moved || Math.abs(dy) > 6 });
        },
        onPointerUp: () => {
          if (!drag) return;
          const { dy, moved } = drag;
          setDrag(null);
          dragged.current = moved;
          if (!moved) return;
          // Closing waits until the finger's touch has ended: a sheet taken away under the finger
          // swallows the end of the touch, and the map went on thinking a finger was down (so
          // every later touch pinched and zoomed it).
          if (dy > 70) setTimeout(() => (full ? setFull(false) : onClose()), 0);
          else if (dy < -50) setFull(true);
        },
        onPointerCancel: () => setDrag(null),
      }
    : {};
  const style = drag && drag.moved ? { transform: `translateY(${Math.max(full ? 0 : -40, drag.dy)}px)`, transition: 'none' } : undefined;
  return (
    <aside className={sheet ? `panel ${side === 'right' ? 'inspector' : 'section-sheet'} sheet ${full ? 'expanded' : ''} ${compact && !full ? 'compact' : ''}` : 'panel'} aria-label={title} style={style}>
      {sheet && (
        <button
          className="sheet-handle"
          {...grab}
          onClick={() => {
            if (dragged.current) {
              dragged.current = false;
              return;
            }
            setFull((f) => !f);
          }}
          aria-label={full ? 'Show more of the map' : 'Show more details'}
        >
          <i />
          <span>{full ? 'Drag down or tap to shrink' : 'Drag down to close · up to expand'}</span>
        </button>
      )}
      <div className={`panel-head ${sheet ? 'grab' : ''}`} {...grab}>
        <div>
          <h2>{title}</h2>
          {code && <div className="code">{code}</div>}
        </div>
        <button className="close" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <div className="panel-body">{children}</div>
    </aside>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <div className="section-title">{children}</div>;
}

/** The goat's portrait: its sprite from the Goat communication pack, on the portrait's backing. */
let goatPortrait = '';
function goatFace(): string {
  if (goatPortrait) return goatPortrait;
  const g = atlasSprite('ak_goat_experiment_goat');
  if (!g) return '';
  const S = 48;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const x = c.getContext('2d')!;
  x.fillStyle = '#1a1d22';
  x.fillRect(0, 0, S, S);
  x.imageSmoothingEnabled = false;
  const k = Math.min((S - 6) / g.width, (S - 6) / g.height);
  x.drawImage(g, (S - g.width * k) / 2, (S - g.height * k) / 2, g.width * k, g.height * k);
  goatPortrait = c.toDataURL();
  return goatPortrait;
}

export function Portrait({ c, large }: { c: Character; large?: boolean }) {
  const goat = c.species === 'goat' ? goatFace() : '';
  if (goat) return <img className={large ? 'portrait lg' : 'portrait'} src={goat} alt="" />;
  const key = [c.appearance.skinTone, c.appearance.hairStyle, c.appearance.hairColor, c.appearance.face, c.appearance.facialHair, c.appearance.clothing, c.appearance.clothingColor, c.appearance.accentColor, c.appearance.accessories.join('+'), c.kind].join('|');
  return <img className={large ? 'portrait lg' : 'portrait'} src={portraitDataUrl(c.appearance, c.kind, key)} alt="" />;
}

export function Bar({ label, value }: { label: string; value: number }) {
  const v = Math.round(value);
  return (
    <div className="bar">
      <span className="label">{label}</span>
      <span className="track">
        <span className={`fill ${v < 25 ? 'low' : v < 50 ? 'mid' : ''}`} style={{ width: `${Math.max(0, Math.min(100, v))}%` }} />
      </span>
      <span className="val">{v}</span>
    </div>
  );
}

export function SourceTag({ source, model }: { source: DecisionSource | string; model?: string }) {
  const cls = source === 'ai' ? 'ai' : source === 'director' || source === 'experiment' ? 'director' : 'local';
  const label = source === 'ai' ? model || 'AI' : source === 'local' ? 'LOCAL' : source;
  return <span className={`tag ${cls}`}>{label}</span>;
}

/** In-app confirmation dialog (browser confirm() is not used: it is blocked in embedded previews). */
let openConfirm: ((o: ConfirmOptions) => void) | null = null;
interface ConfirmOptions {
  title: string;
  body: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}
export function confirmAction(o: ConfirmOptions): void {
  openConfirm?.(o);
}
export function ConfirmHost() {
  const [o, setO] = useState<ConfirmOptions | null>(null);
  useEffect(() => {
    openConfirm = setO;
    return () => {
      openConfirm = null;
    };
  }, []);
  useEffect(() => {
    if (!o) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setO(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [o]);
  if (!o) return null;
  return (
    <div className="modal-back" onClick={() => setO(null)}>
      <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h3>{o.title}</h3>
        <div className="body">{o.body}</div>
        <div className="actions">
          <button className="btn" onClick={() => setO(null)}>
            Cancel
          </button>
          <button
            className={o.danger ? 'btn danger' : 'btn primary'}
            onClick={() => {
              setO(null);
              o.onConfirm();
            }}
          >
            {o.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  const dismiss = useStore((s) => s.dismissToast);
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tone}`} onClick={() => dismiss(t.id)}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

/** Honest placeholder for a section whose engine arrives in a later phase. No inert controls. */
export function ComingInPhase({ phase, what, children }: { phase: number; what: string; children?: ReactNode }) {
  return (
    <div className="note">
      <b>Arrives in Phase {phase}.</b> {what}
      {children}
    </div>
  );
}
