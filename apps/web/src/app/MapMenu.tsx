/**
 * The burger menu in the top bar: time (pause and speed), the building view and the map display
 * options, plus quick camera moves. Everything that used to sit on the header and the map.
 */
import { SPEED_LABELS, SPEED_MULTIPLIER, formatSimTime } from '@institute/shared';
import { useEffect, useRef, useState } from 'react';
import { focusMap, getScene } from '../game/PhaserGame';
import { useStore } from '../store/store';
import { useEditor } from '../store/editor';
import { newBlankMap, originalFacility, loadMap, useMaps } from '../store/maps';
import { confirmAction } from './components/ui';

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
  const run = useStore((s) => s.run);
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
          <div className="menu-sec">
            <button className={`btn menu-wide build-lock ${unlocked ? 'on' : ''}`} aria-pressed={unlocked} onClick={() => setUnlocked(!unlocked)}>
              <span className="grow">Map editor</span>
              <span aria-hidden>{unlocked ? '🔓' : '🔒'}</span> {unlocked ? 'Unlocked' : 'Locked'}
            </button>
          </div>
          <div className="menu-sec">
            <div className="menu-h">
              Time <b className="mono">{formatSimTime(minutes)}</b>
            </div>
            {settings && (
              <div className="seg menu-seg" role="group" aria-label="Simulation speed">
                <button className={settings.paused ? 'on' : ''} onClick={() => run({ type: 'setPaused', paused: !settings.paused })}>
                  {settings.paused ? '▶ Play' : '❚❚ Pause'}
                </button>
                {([1, 2, 3] as const).map((sp) => (
                  <button
                    key={sp}
                    className={!settings.paused && settings.speed === sp ? 'on' : ''}
                    title={SPEED_LABELS[sp]}
                    onClick={() =>
                      void run({ type: 'setSpeed', speed: sp }).then(() => {
                        if (settings.paused) void run({ type: 'setPaused', paused: false });
                      })
                    }
                  >
                    ×{SPEED_MULTIPLIER[sp]}
                  </button>
                ))}
              </div>
            )}
            <button className="btn menu-wide" onClick={() => run({ type: 'advanceTime', minutes: 60 }, 'Skipped ahead 1 hour')}>
              Skip ahead 1 hour
            </button>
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

/** Maps: start a blank one, save this one, load a saved one (or the original facility). */
function MapsSection({ onDone }: { onDone: () => void }) {
  const maps = useMaps((s) => s.maps);
  const [mode, setMode] = useState<'' | 'save' | 'load'>('');
  const [name, setName] = useState('');
  const ask = (title: string, body: string, label: string, go: () => void) =>
    confirmAction({ title, body: `${body} People stay where they are. You can undo this.`, confirmLabel: label, onConfirm: go });
  return (
    <div className="menu-sec">
      <div className="menu-h">Maps</div>
      <div className="menu-grid three">
        <button
          className="btn"
          onClick={() =>
            confirmAction({ title: 'Start a new map?', body: 'A clean slate: open grass, 32×32 tiles, nobody on it. Your people step off the map and can be brought back from the Library. Save this map first if you want to keep it.', confirmLabel: 'New map', onConfirm: () => {
              void newBlankMap();
              onDone();
            } })
          }
        >
          ✚ New
        </button>
        <button className={`btn ${mode === 'save' ? 'on' : ''}`} onClick={() => setMode(mode === 'save' ? '' : 'save')}>
          ⤓ Save
        </button>
        <button className={`btn ${mode === 'load' ? 'on' : ''}`} onClick={() => setMode(mode === 'load' ? '' : 'load')}>
          ⤒ Load
        </button>
      </div>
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
