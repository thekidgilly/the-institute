/**
 * Surveillance section: controls for the monitor wall (layout, which camera on which monitor,
 * zoom, camera names, tracking a person across cameras) and the latest flagged events.
 */
import { formatSimTime, type SurveillanceCamera } from '@institute/shared';
import { useEffect, useMemo, useState } from 'react';
import { cameraCode } from '../../game/camera/surveillance';
import { useCamera } from '../../store/camera';
import { useStore } from '../../store/store';
import { useSurveillance } from '../../store/surveillance';
import { SectionTitle } from '../components/ui';
import { cameraLabel, EVENT_WINDOW_MS, personName } from '../SurveillanceWall';
import { useStudio } from '../../store/studio';
import { startRecording, stopRecording } from '../../studio/controller';

const LAYOUTS = [1, 4, 9] as const;

function group(c: SurveillanceCamera): 'Rooms' | 'Corridors' | 'Exterior' {
  return c.roomId ? 'Rooms' : c.id.startsWith('cam-ext') ? 'Exterior' : 'Corridors';
}

export function SurveillanceSection() {
  const s = useSurveillance();
  const cams = useStore((st) => st.world?.facility.cameras);
  const chars = useStore((st) => st.world?.characters);
  const incidents = useStore((st) => st.incidents);
  const setSection = useStore((st) => st.setSection);
  const slot = s.selected;
  const current = cams?.find((c) => c.id === s.feeds[slot]);
  const [name, setName] = useState('');
  useEffect(() => setName(current ? (s.names[current.id] ?? '') : ''), [current, s.names]);
  const active = useMemo(() => (chars ?? []).filter((c) => c.status === 'active'), [chars]);
  const groups = useMemo(() => {
    const g: Record<string, SurveillanceCamera[]> = { Rooms: [], Corridors: [], Exterior: [] };
    for (const c of cams ?? []) g[group(c)].push(c);
    return g;
  }, [cams]);
  const flagged = incidents.filter((i) => i.roomId && i.severity >= 1).slice(-6).reverse();
  const now = Date.now();

  return (
    <>
      <SectionTitle>Monitor wall</SectionTitle>
      <div className="btn-row">
        {LAYOUTS.map((n) => (
          <button key={n} className={`btn ${s.layout === n ? 'on' : ''}`} onClick={() => s.setLayout(n)}>
            {n === 1 ? 'Single' : n === 4 ? '2 × 2' : '3 × 3'}
          </button>
        ))}
      </div>
      <p className="small muted">Click a monitor to select it, scroll over it to zoom. Cameras below go to the selected monitor.</p>

      <SectionTitle>Monitor {slot + 1}</SectionTitle>
      <label className="field">
        <span>Camera</span>
        <select value={s.feeds[slot] ?? ''} onChange={(e) => s.setFeed(slot, e.target.value)}>
          {(['Rooms', 'Corridors', 'Exterior'] as const).map((g) => (
            <optgroup key={g} label={g}>
              {groups[g].map((c) => (
                <option key={c.id} value={c.id}>
                  {cameraLabel(c, s.names)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      {current && (
        <>
          <div className="grid2">
            <label className="field">
              <span>Name on the bezel</span>
              <input
                className="text"
                value={name}
                placeholder={current.name.split('·')[1]?.trim()}
                onChange={(e) => setName(e.target.value)}
                onBlur={() => s.rename(current.id, name)}
                onKeyDown={(e) => e.key === 'Enter' && s.rename(current.id, name)}
                aria-label="Camera name"
              />
            </label>
            <label className="field">
              <span>Zoom ×{(s.zoom[slot] ?? 1).toFixed(1)}</span>
              <input type="range" min={0.5} max={4} step={0.1} value={s.zoom[slot] ?? 1} onChange={(e) => s.setZoom(slot, Number(e.target.value))} aria-label="Zoom" />
            </label>
          </div>
          <div className="btn-row" style={{ marginBottom: 6 }}>
            <RecordMonitor slot={slot} />
          </div>
          {current.roomId && (
            <button
              className="btn"
              onClick={() => {
                useCamera.getState().play(`room:${current.roomId}:security`);
                useStudio.getState().setTab('camera');
              }}
            >
              Open in the cinematic camera
            </button>
          )}
        </>
      )}

      <SectionTitle>Track a person</SectionTitle>
      <label className="field">
        <span>Follow across cameras on monitor 1</span>
        <select value={s.trackId ?? ''} onChange={(e) => s.track(e.target.value || null)} aria-label="Track a person">
          <option value="">Nobody</option>
          {active.map((c) => (
            <option key={c.id} value={c.id}>
              {personName(c)}
            </option>
          ))}
        </select>
      </label>

      <SectionTitle>Cameras · {cams?.length ?? 0}</SectionTitle>
      {(['Rooms', 'Corridors', 'Exterior'] as const).map((g) => (
        <div key={g}>
          <div className="small muted mono" style={{ margin: '8px 0 4px' }}>
            {g.toUpperCase()}
          </div>
          <div className="list">
            {groups[g].map((c) => {
              const on = s.feeds.slice(0, s.layout).indexOf(c.id);
              const hot = c.roomId && incidents.some((i) => i.roomId === c.roomId && i.severity >= 1 && now - Date.parse(i.realTime) < EVENT_WINDOW_MS);
              return (
                <button key={c.id} className={`row ${on === slot ? 'on' : ''}`} onClick={() => s.setFeed(slot, c.id)}>
                  <span className="mono small muted">{cameraCode(c)}</span>
                  <span className="grow name">{(s.names[c.id] ?? c.name.split('·')[1] ?? c.name).trim()}</span>
                  {hot && <span className="tag red">EVENT</span>}
                  {on >= 0 && <span className="tag director">MON {on + 1}</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      <SectionTitle>Flagged events</SectionTitle>
      {flagged.length === 0 && <p className="small muted">Nothing flagged yet.</p>}
      {flagged.map((i) => {
        const cam = cams?.find((c) => c.roomId === i.roomId);
        return (
          <div key={i.id} className="entry">
            <div className="meta">
              #{String(i.number).padStart(4, '0')} · {formatSimTime(i.simTime)} · {i.category}
            </div>
            <div>{i.summary}</div>
            {cam && (
              <button className="btn" style={{ marginTop: 4 }} onClick={() => s.setFeed(slot, cam.id)}>
                Show on monitor {slot + 1}
              </button>
            )}
          </div>
        );
      })}
    </>
  );
}

function RecordMonitor({ slot }: { slot: number }) {
  const status = useStudio((s) => s.status);
  const mode = useStudio((s) => s.settings.mode);
  const recSlot = useStudio((s) => s.slot);
  const mine = status !== 'idle' && mode === 'surveillance' && recSlot === slot;
  if (mine)
    return (
      <button className="btn danger" onClick={() => void stopRecording()}>
        ● Stop recording monitor {slot + 1}
      </button>
    );
  return (
    <button className="btn" disabled={status !== 'idle'} onClick={() => void startRecording({ mode: 'surveillance', slot })}>
      Record monitor {slot + 1}
    </button>
  );
}
