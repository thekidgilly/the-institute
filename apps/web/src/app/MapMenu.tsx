/**
 * The menu in the top bar: a plain list of tools. New map, Load map, Save map and Meeting room open
 * in place; Night and Map editor are switches.
 */
import { MAP_MAX, MAP_MIN, MAP_SIZES } from '@institute/shared';
import { useEffect, useRef, useState } from 'react';
import { focusMap, getScene } from '../game/PhaserGame';
import { sanctumFacility } from '../maps/sanctum';
import { SCENES } from '../maps/scenes';
import { startSharing, stopSharing } from '../share/host';
import { useShare } from '../share/store';
import { roomLink } from '../share/wire';
import { useEditor } from '../store/editor';
import { loadMap, newBlankMap, originalFacility, useMaps } from '../store/maps';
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

type Panel = '' | 'new' | 'load' | 'save' | 'share';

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
          <MenuRow icon="✚" label="New map" open={panel === 'new'} onClick={() => toggle('new')} />
          {panel === 'new' && <NewMap onDone={close} />}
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

function NewMap({ onDone }: { onDone: () => void }) {
  const [size, setSize] = useState<string>('building');
  const [cw, setCw] = useState(48);
  const [chh, setChh] = useState(40);
  const [ground, setGround] = useState<'void' | 'grass'>('void');
  return (
    <div className="menu-panel">
      {MAP_SIZES.map((m) => (
        <button key={m.id} className={`menu-opt ${size === m.id ? 'on' : ''}`} onClick={() => setSize(m.id)}>
          <span className="grow">{m.label}</span>
          <span className="mono small muted">
            {m.w}×{m.h}
          </span>
        </button>
      ))}
      <button className={`menu-opt ${size === 'custom' ? 'on' : ''}`} onClick={() => setSize('custom')}>
        <span className="grow">Custom</span>
      </button>
      {size === 'custom' && (
        <div className="btn-row">
          <input className="text grow" type="number" inputMode="numeric" min={MAP_MIN} max={MAP_MAX} value={cw} onChange={(e) => setCw(Number(e.target.value))} aria-label="Width" />
          <span className="muted">×</span>
          <input className="text grow" type="number" inputMode="numeric" min={MAP_MIN} max={MAP_MAX} value={chh} onChange={(e) => setChh(Number(e.target.value))} aria-label="Height" />
        </div>
      )}
      <div className="seg menu-seg">
        <button className={ground === 'void' ? 'on' : ''} onClick={() => setGround('void')}>
          Black
        </button>
        <button className={ground === 'grass' ? 'on' : ''} onClick={() => setGround('grass')}>
          Grass
        </button>
      </div>
      <button
        className="btn primary wide"
        onClick={() => {
          const p = MAP_SIZES.find((m) => m.id === size);
          const w = p ? p.w : Math.max(MAP_MIN, Math.min(MAP_MAX, cw || MAP_MIN));
          const h = p ? p.h : Math.max(MAP_MIN, Math.min(MAP_MAX, chh || MAP_MIN));
          confirmAction({
            title: 'Start a new map?',
            body: 'Save this map first if you want to keep it.',
            confirmLabel: 'New map',
            onConfirm: () => {
              void newBlankMap(w, h, ground);
              onDone();
            },
          });
        }}
      >
        Create
      </button>
    </div>
  );
}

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
  const builtIn: { name: string; open: () => void }[] = [
    { name: 'The Institute', open: () => void originalFacility() },
    { name: 'The Sanctum', open: () => void loadMap(sanctumFacility().facility, 'The Sanctum') },
    ...SCENES.map((sc) => ({ name: sc.name, open: () => void loadMap(sc.build().facility, sc.name) })),
  ];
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
      {maps.length === 0 && <p className="small muted">No saved maps.</p>}
      <div className="map-sub">Built-in</div>
      {builtIn.map((b) => (
        <div key={b.name} className="map-row">
          <button
            className="grow map-open"
            onClick={() =>
              loadAsk(`Load ${b.name}?`, () => {
                b.open();
                onDone();
              })
            }
          >
            <b>{b.name}</b>
          </button>
        </div>
      ))}
    </div>
  );
}
