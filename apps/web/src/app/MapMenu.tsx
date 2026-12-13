/**
 * The menu in the top bar: a plain list of tools. New map, Load map, Save map and Meeting room open
 * in place; Night and Map editor are switches.
 */
import { useEffect, useRef, useState } from 'react';
import { focusMap, getScene } from '../game/PhaserGame';
import { startSharing, stopSharing } from '../share/host';
import { useShare } from '../share/store';
import { roomLink } from '../share/wire';
import { useEditor } from '../store/editor';
import { loadMap, newBlankMap, useMaps } from '../store/maps';
import { useStore } from '../store/store';
import { confirmAction } from './components/ui';

/** Frame the whole building (every indoor room) in the view. */
export function showWholeFacility(): void {
  const w = useStore.getState().world;
  const scene = getScene();
  if (!w || !scene) return;
  const rooms = w.facility.rooms.filter((r) => !r.outdoor);
  if (!rooms.length) return;
  const x0 = Math.min(...rooms.map((r) => r.bounds.x));
  const y0 = Math.min(...rooms.map((r) => r.bounds.y));
  const x1 = Math.max(...rooms.map((r) => r.bounds.x + r.bounds.w));
  const y1 = Math.max(...rooms.map((r) => r.bounds.y + r.bounds.h));
  const cam = scene.cameras.main;
  const zoom = Math.min(cam.width / ((x1 - x0) * 16 + 48), cam.height / ((y1 - y0) * 16 + 48));
  focusMap((x0 + x1) / 2, (y0 + y1) / 2, Math.max(0.25, zoom));
}

type Panel = '' | 'load' | 'save' | 'share';

export function MapMenu() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', key);
    };
  }, [open]);

  const close = () => setOpen(false);
  const [panel, setPanel] = useState<Panel>('');
  const toggle = (p: Panel) => setPanel((x) => (x === p ? '' : p));
  const unlocked = useEditor((s) => s.unlocked);
  const setUnlocked = useEditor((s) => s.setUnlocked);
  const night = useStore((s) => s.world?.facility.ambient === 'night');
  const run = useStore((s) => s.run);
  const hosting = useShare((s) => s.role === 'host');

  return (
    <div className="map-menu" ref={box}>
      <button className={`burger ${open ? 'on' : ''}`} aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span />
        <span />
        <span />
      </button>
      {open && (
        <div className="menu-pop tools" role="menu">
          <MenuRow
            icon="✚"
            label="New map"
            open={false}
            onClick={() =>
              confirmAction({
                title: 'Start a new map?',
                body: 'Save this map first if you want to keep it.',
                confirmLabel: 'New map',
                onConfirm: () => {
                  void newBlankMap();
                  close();
                },
              })
            }
          />
          <MenuRow icon="⤒" label="Load map" open={panel === 'load'} onClick={() => toggle('load')} />
          {panel === 'load' && <LoadMap onDone={close} />}
          <MenuRow icon="⤓" label="Save map" open={panel === 'save'} onClick={() => toggle('save')} />
          {panel === 'save' && <SaveMap onDone={() => setPanel('')} />}
          <MenuRow icon="⇪" label="Meeting room" note={hosting ? 'Live' : undefined} open={panel === 'share'} onClick={() => toggle('share')} />
          {panel === 'share' && <ShareSection />}
          <div className="menu-line" />
          <Switch label="Night" on={night} onChange={(v) => void run({ type: 'editFacility', edit: { op: 'setAmbient', ambient: v ? 'night' : 'day' } })} />
          <Switch label="Map editor" on={unlocked} onChange={setUnlocked} />
        </div>
      )}
    </div>
  );
}

function MenuRow({ icon, label, note, open, onClick }: { icon: string; label: string; note?: string; open: boolean; onClick: () => void }) {
  return (
    <button className={`menu-row ${open ? 'open' : ''}`} aria-expanded={open} onClick={onClick}>
      <span className="menu-row-icon" aria-hidden>
        {icon}
      </span>
      <span className="grow">{label}</span>
      {note && <span className="menu-row-note">{note}</span>}
      <span className="chev" aria-hidden>
        ›
      </span>
    </button>
  );
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button className="menu-row menu-switch" role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span className="grow">{label}</span>
      <span className={`switch ${on ? 'on' : ''}`} aria-hidden>
        <span />
      </span>
    </button>
  );
}

/** Share this map as a meeting room: a link guests open on the web to join and chat. */
function ShareSection() {
  const code = useShare((s) => s.code);
  const role = useShare((s) => s.role);
  const guests = useShare((s) => s.guests.length);
  const toast = useStore((s) => s.toast);
  const link = code ? roomLink(code) : '';
  const copy = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Join my meeting room', text: 'Join my Artificial Kontrol meeting room', url: link });
      else {
        await navigator.clipboard.writeText(link);
        toast('Link copied', 'ok');
      }
    } catch {
      /* cancelled */
    }
  };
  return (
    <div className="menu-panel">
      {role !== 'host' ? (
        <button className="btn primary wide" onClick={() => startSharing()}>
          Start sharing
        </button>
      ) : (
        <div className="share-box">
          <div className="small muted">
            {guests} guest{guests === 1 ? '' : 's'}
          </div>
          <input className="text mono" readOnly value={link} onFocus={(e) => e.target.select()} />
          <div className="menu-grid">
            <button className="btn primary" onClick={() => void copy()}>
              Send link
            </button>
            <button
              className="btn"
              onClick={() =>
                confirmAction({ title: 'Stop sharing?', body: 'The link stops working and guests leave.', confirmLabel: 'Stop sharing', onConfirm: () => void stopSharing() })
              }
            >
              Stop sharing
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const loadAsk = (title: string, go: () => void) => confirmAction({ title, body: 'This replaces the map on screen.', confirmLabel: 'Load', onConfirm: go });

function SaveMap({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('');
  return (
    <form
      className="menu-panel map-save"
      onSubmit={(e) => {
        e.preventDefault();
        if (useMaps.getState().save(name)) {
          setName('');
          onDone();
        }
      }}
    >
      <input className="text" autoFocus placeholder="Map name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
      <button className="btn primary" type="submit">
        Save
      </button>
    </form>
  );
}

function LoadMap({ onDone }: { onDone: () => void }) {
  const maps = useMaps((s) => s.maps);
  return (
    <div className="menu-panel map-list">
      {maps.map((m) => (
        <div key={m.id} className="map-row">
          <button
            className="grow map-open"
            onClick={() =>
              loadAsk(`Load “${m.name}”?`, () => {
                void loadMap(m.facility, `“${m.name}”`);
                onDone();
              })
            }
          >
            <b>{m.name}</b>
            <small>{new Date(m.savedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small>
          </button>
          <button
            className="btn icon"
            aria-label={`Delete ${m.name}`}
            onClick={() => confirmAction({ title: `Delete “${m.name}”?`, body: 'This can’t be undone.', confirmLabel: 'Delete', danger: true, onConfirm: () => useMaps.getState().remove(m.id) })}
          >
            ✕
          </button>
        </div>
      ))}
      {maps.length > 0 && <button className="btn" onClick={() => confirmAction({ title: "Delete all saved maps on this device?", body: "This permanently removes the saved layouts.", confirmLabel: "Delete maps", danger: true, onConfirm: () => useMaps.getState().clear() })}>Delete all saved maps</button>}
      {maps.length === 0 && <p className="small muted">No saved maps.</p>}
    </div>
  );
}
