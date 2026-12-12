/**
 * The burger menu in the top bar: time (pause and speed), the building view and the map display
 * options, plus quick camera moves. Everything that used to sit on the header and the map.
 */
import { SPEED_LABELS, SPEED_MULTIPLIER, formatSimTime } from '@institute/shared';
import { useEffect, useRef, useState } from 'react';
import { focusMap, getScene } from '../game/PhaserGame';
import { BUILDING_VIEWS, useStore } from '../store/store';
import { useEditor } from '../store/editor';

const DISPLAY: { key: 'labels' | 'cinematic' | 'motes'; label: string }[] = [
  { key: 'labels', label: 'Room name plates' },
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
          <div className="menu-sec">
            <button className={`btn menu-wide build-lock ${unlocked ? 'on' : ''}`} aria-pressed={unlocked} onClick={() => setUnlocked(!unlocked)}>
              <span aria-hidden>{unlocked ? '🔓' : '🔒'}</span> Build {unlocked ? 'unlocked: tap furniture to edit' : 'locked: furniture ignores taps'}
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
            <div className="menu-h">Building view</div>
            <div className="menu-grid">
              {BUILDING_VIEWS.map((v) => (
                <button key={v.id} className={`btn ${visuals.building === v.id ? 'on' : ''}`} title={v.sub} onClick={() => setVisual('building', v.id)}>
                  {v.label}
                </button>
              ))}
            </div>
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
