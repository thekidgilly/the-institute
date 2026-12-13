/**
 * The burger menu in the top bar: maps, the map editor lock, the in-game clock (day or night; time
 * always runs at normal speed), the map display options and quick camera moves.
 */
import { useShare } from '../share/store';
import { sanctumFacility } from '../maps/sanctum';
import { SCENES } from '../maps/scenes';
import { startSharing, stopSharing } from '../share/host';
import { roomLink } from '../share/wire';
import { formatSimTime, MAP_MAX, MAP_MIN, MAP_SIZES } from '@institute/shared';
import { useEffect, useRef, useState } from 'react';
import { focusMap, getScene } from '../game/PhaserGame';
import { skyAt } from '../game/art/lighting';
import { useStore } from '../store/store';
import { useEditor } from '../store/editor';
import { newBlankMap, originalFacility, loadMap, useMaps } from '../store/maps';
import { confirmAction } from './components/ui';

/** Night when the map's own sky is dark (the same sky the lighting draws). */
function isNight(simMinutes: number): boolean {
  return skyAt((simMinutes % 1440) / 60).daylight < 0.3;
}

const DISPLAY: { key: 'labels' | 'cinematic' | 'motes'; label: string }[] = [
  { key: 'cinematic', label: 'Cinematic look' },
  { key: 'motes', label: 'Dust in the light' },
];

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

export function MapMenu() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const world = useStore((s) => s.world);
  const sim = useStore((s) => s.lastFrameSim);
  const visuals = useStore((s) => s.visuals);
  const setVisual = useStore((s) => s.setVisual);
  const mode = useStore((s) => s.mode);
  const connection = useStore((s) => s.connection);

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

  const settings = world?.settings;
  const doctor = world?.characters.find((c) => c.kind === 'director' && c.status === 'active');
  const events = world?.activeEvents ?? [];
  const minutes = sim || world?.clock.simMinutes || 0;
  const close = () => setOpen(false);
  const unlocked = useEditor((s) => s.unlocked);
  const setUnlocked = useEditor((s) => s.setUnlocked);

  return (
    <div className="map-menu" ref={box}>
      <button className={`burger ${open ? 'on' : ''}`} aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span />
        <span />
        <span />
      </button>
      {open && (
        <div className="menu-pop" role="menu">
          <MapsSection onDone={close} />
          <ShareSection />
          <div className="menu-sec">
            <button className={`btn menu-wide build-lock ${unlocked ? 'on' : ''}`} aria-pressed={unlocked} onClick={() => setUnlocked(!unlocked)}>
              <span className="grow">Map editor</span>
              <span aria-hidden>{unlocked ? '🔓' : '🔒'}</span> {unlocked ? 'Unlocked' : 'Locked'}
            </button>
          </div>
          <div className="menu-sec">
            <div className="menu-clock">
              <span className="menu-clock-icon" aria-hidden>
                {isNight(minutes) ? '☾' : '☀'}
              </span>
              <span className="grow">
                <span className="menu-clock-time mono">{formatSimTime(minutes)}</span>
                <span className="menu-clock-sub">{isNight(minutes) ? 'Night in the facility' : 'Day in the facility'}</span>
              </span>
            </div>
            <AmbientChips />
          </div>

          <div className="menu-sec">
            <div className="menu-h">Map</div>
            <div className="menu-grid">
              <button
                className="btn"
                onClick={() => {
                  showWholeFacility();
                  close();
                }}
              >
                Whole facility
              </button>
              <button
                className="btn"
                disabled={!doctor}
                onClick={() => {
                  if (!doctor) return;
                  useStore.getState().select({ kind: 'character', id: doctor.id });
                  focusMap(doctor.position.x, doctor.position.y, 2.6);
                  close();
                }}
              >
                Find the Doctor
              </button>
            </div>
            {DISPLAY.map((d) => (
              <label key={d.key} className="menu-toggle">
                <input type="checkbox" checked={visuals[d.key]} onChange={(e) => setVisual(d.key, e.target.checked)} />
                <span>{d.label}</span>
              </label>
            ))}
            <div className="menu-sub">Thought bubbles</div>
            <div className="menu-grid three">
              {(
                [
                  ['experiments', 'Experiments'],
                  ['all', 'Everyone'],
                  ['off', 'Off'],
                ] as const
              ).map(([k, label]) => (
                <button key={k} className={`btn ${visuals.thoughts === k ? 'on' : ''}`} onClick={() => setVisual('thoughts', k)}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="menu-status">
            {events.map((e) => (
              <span key={e.kind} className="badge red">
                {e.kind.replace('-', ' ')}
              </span>
            ))}
            {settings?.facilityFrozen && <span className="badge blue">Facility frozen</span>}
            {settings && !settings.aiEnabled && <span className="badge">AI off</span>}
            <span className={`badge ${mode === 'browser' ? 'amber' : connection === 'online' ? 'ok' : 'red'}`}>{mode === 'browser' ? 'On this device' : connection === 'online' ? 'Server online' : 'Server offline'}</span>
          </div>
        </div>
      )}
    </div>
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
    <div className="menu-sec">
      <div className="menu-h">Meeting room</div>
      {role !== 'host' ? (
        <button className="btn wide" onClick={() => startSharing()}>
          ⇪ Share this map as a meeting room
        </button>
      ) : (
        <div className="share-box">
          <div className="small muted">
            Live while your app is open · {guests} guest{guests === 1 ? '' : 's'}
          </div>
          <input className="text mono" readOnly value={link} onFocus={(e) => e.target.select()} />
          <div className="menu-grid">
            <button className="btn primary" onClick={() => void copy()}>
              Send link
            </button>
            <button
              className="btn"
              onClick={() =>
                confirmAction({ title: 'Stop sharing?', body: 'Guests are told the meeting ended, their characters leave, and this link stops working.', confirmLabel: 'Stop sharing', onConfirm: () => void stopSharing() })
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

/** This map's light: follow the clock, or stay day, dusk or night (scenes set their own). */
function AmbientChips() {
  const ambient = useStore((s) => s.world?.facility.ambient ?? null);
  const run = useStore((s) => s.run);
  const opts: [string, 'day' | 'dusk' | 'night' | null][] = [
    ['Clock', null],
    ['Day', 'day'],
    ['Dusk', 'dusk'],
    ['Night', 'night'],
  ];
  return (
    <div className="seg menu-ambient" role="group" aria-label="Light on this map">
      {opts.map(([label, v]) => (
        <button key={label} className={ambient === v ? 'on' : ''} onClick={() => void run({ type: 'editFacility', edit: { op: 'setAmbient', ambient: v } })}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** Maps: start a blank one, save this one, load a saved one (or the original facility). */
function MapsSection({ onDone }: { onDone: () => void }) {
  const maps = useMaps((s) => s.maps);
  const [mode, setMode] = useState<'' | 'new' | 'save' | 'load'>('');
  const [size, setSize] = useState<string>('building');
  const [cw, setCw] = useState(48);
  const [ground, setGround] = useState<'void' | 'grass'>('void');
  const [chh, setChh] = useState(40);
  const [name, setName] = useState('');
  const ask = (title: string, body: string, label: string, go: () => void) =>
    confirmAction({ title, body: `${body} People stay where they are. You can undo this.`, confirmLabel: label, onConfirm: go });
  return (
    <div className="menu-sec">
      <div className="menu-h">Maps</div>
      <div className="menu-grid three">
        <button className={`btn ${mode === 'new' ? 'on' : ''}`} onClick={() => setMode(mode === 'new' ? '' : 'new')}>
          ✚ New
        </button>
        <button className={`btn ${mode === 'save' ? 'on' : ''}`} onClick={() => setMode(mode === 'save' ? '' : 'save')}>
          ⤓ Save
        </button>
        <button className={`btn ${mode === 'load' ? 'on' : ''}`} onClick={() => setMode(mode === 'load' ? '' : 'load')}>
          ⤒ Load
        </button>
      </div>
      {mode === 'new' && (
        <div className="map-new">
          <div className="small muted">Map size</div>
          {MAP_SIZES.map((m) => (
            <button key={m.id} className={`row map-size ${size === m.id ? 'on' : ''}`} onClick={() => setSize(m.id)}>
              <span className="grow">
                <span className="name">{m.label}</span>
                <span className="sub">{m.sub}</span>
              </span>
              <span className="mono small">
                {m.w}×{m.h}
              </span>
            </button>
          ))}
          <button className={`row map-size ${size === 'custom' ? 'on' : ''}`} onClick={() => setSize('custom')}>
            <span className="grow">
              <span className="name">Custom</span>
              <span className="sub">Your own width and height in tiles</span>
            </span>
          </button>
          {size === 'custom' && (
            <div className="btn-row">
              <input className="text grow" type="number" inputMode="numeric" min={MAP_MIN} max={MAP_MAX} value={cw} onChange={(e) => setCw(Number(e.target.value))} aria-label="Width in tiles" />
              <span className="muted">×</span>
              <input className="text grow" type="number" inputMode="numeric" min={MAP_MIN} max={MAP_MAX} value={chh} onChange={(e) => setChh(Number(e.target.value))} aria-label="Height in tiles" />
            </div>
          )}
          <div className="small muted">Start with</div>
          <div className="seg">
            <button className={ground === 'void' ? 'on' : ''} onClick={() => setGround('void')}>
              Black (add grass as a floor)
            </button>
            <button className={ground === 'grass' ? 'on' : ''} onClick={() => setGround('grass')}>
              Grass everywhere
            </button>
          </div>
          <button
            className="btn primary"
            onClick={() => {
              const p = MAP_SIZES.find((m) => m.id === size);
              const w = p ? p.w : Math.max(MAP_MIN, Math.min(MAP_MAX, cw || MAP_MIN));
              const h = p ? p.h : Math.max(MAP_MIN, Math.min(MAP_MAX, chh || MAP_MIN));
              confirmAction({
                title: 'Start a new map?',
                body: `A clean ${w}×${h} slate${ground === 'void' ? ' on black: lay Grass or any floor from Library → Rooms where you want ground' : ' of open grass'}, nobody on it. Your people step off the map and can be brought back from the Library. Save this map first if you want to keep it.`,
                confirmLabel: 'New map',
                onConfirm: () => {
                  void newBlankMap(w, h, ground);
                  setMode('');
                  onDone();
                },
              });
            }}
          >
            Create map
          </button>
        </div>
      )}
      {mode === 'save' && (
        <form
          className="map-save"
          onSubmit={(e) => {
            e.preventDefault();
            if (useMaps.getState().save(name)) {
              setName('');
              setMode('');
            }
          }}
        >
          <input className="text" autoFocus placeholder="Name this map" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          <button className="btn primary" type="submit">
            Save
          </button>
        </form>
      )}
      {mode === 'load' && (
        <div className="map-list">
          <button
            className="map-row"
            onClick={() =>
              ask('Load the original facility?', 'The Institute as first built: the building, its rooms and the grounds.', 'Load', () => {
                void originalFacility();
                onDone();
              })
            }
          >
            <span className="grow">
              <b>The Institute</b>
              <small>The original facility</small>
            </span>
            <span className="chev">›</span>
          </button>
          <button
            className="map-row"
            onClick={() =>
              ask('Load The Sanctum?', 'A designed layout: a forest campus with the Hall of Address, the Command Suite, a grand library, three labs, the rite chamber, an owl glade with a bonfire and a pond. Every room and piece can be edited.', 'Load', () => {
                const { facility } = sanctumFacility();
                void loadMap(facility, 'The Sanctum');
                onDone();
              })
            }
          >
            <span className="grow">
              <b>The Sanctum</b>
              <small>Designed layout · forest campus</small>
            </span>
            <span className="chev">›</span>
          </button>
          {SCENES.map((sc) => (
            <button
              key={sc.id}
              className="map-row"
              onClick={() =>
                ask(`Load ${sc.name}?`, `A ready-made map (${sc.sub.toLowerCase()}). Every piece can be edited.`, 'Load', () => {
                  const { facility } = sc.build();
                  void loadMap(facility, sc.name);
                  onDone();
                })
              }
            >
              <span className="grow">
                <b>{sc.name}</b>
                <small>{sc.sub}</small>
              </span>
              <span className="chev">›</span>
            </button>
          ))}
          <div className="map-sub">Your maps</div>
          {maps.map((m) => (
            <div key={m.id} className="map-row">
              <button
                className="grow map-open"
                onClick={() =>
                  ask(`Load “${m.name}”?`, 'This map replaces the one on screen.', 'Load', () => {
                    void loadMap(m.facility, `“${m.name}”`);
                    onDone();
                  })
                }
              >
                <b>{m.name}</b>
                <small>
                  {m.rooms} rooms · {m.pieces} pieces · {new Date(m.savedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </small>
              </button>
              <button
                className="btn icon"
                aria-label={`Delete ${m.name}`}
                onClick={() => confirmAction({ title: `Delete “${m.name}”?`, body: 'The saved map is removed from this device. The map on screen is not affected.', confirmLabel: 'Delete', danger: true, onConfirm: () => useMaps.getState().remove(m.id) })}
              >
                ✕
              </button>
            </div>
          ))}
          {maps.length === 0 && <p className="small muted">No saved maps yet. Save this one to keep it.</p>}
        </div>
      )}
    </div>
  );
}
