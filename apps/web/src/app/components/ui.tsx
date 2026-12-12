import type { Character, DecisionSource } from '@institute/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { portraitDataUrl } from '../../game/art/characterArt';
import { useStore } from '../../store/store';

export function Panel({ title, code, onClose, children, side = 'left' }: { title: string; code?: string; onClose: () => void; children: ReactNode; side?: 'left' | 'right' }) {
  // On a phone the inspector is a half-height sheet; its handle pulls it up to full height.
  const [full, setFull] = useState(false);
  return (
    <aside className={side === 'right' ? `panel inspector ${full ? 'expanded' : ''}` : 'panel'} aria-label={title}>
      {side === 'right' && (
        <button className="sheet-handle" onClick={() => setFull((f) => !f)} aria-label={full ? 'Show more of the map' : 'Show more details'}>
          <i />
        </button>
      )}
      <div className="panel-head">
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

export function Portrait({ c, large }: { c: Character; large?: boolean }) {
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
