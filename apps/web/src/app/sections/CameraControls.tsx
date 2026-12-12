/**
 * Cinematic camera controls (Institute Studios → Camera). Presets, character shots, free camera
 * and saved positions. All of it drives the renderer only.
 */
import { siteOf } from '@institute/shared';
import { useEffect, useMemo, useState } from 'react';
import { buildPresets, PITCH_MAX, SPAN_MAX, SPAN_MIN, type CameraPreset, type CamPose, type TrackKind } from '../../game/camera/shots';
import { liveCamera, useCamera } from '../../store/camera';
import { useStore } from '../../store/store';
import { SectionTitle } from '../components/ui';

/** Re-render a few times a second while mounted, to show the live camera pose. */
function useLivePose(): CamPose | null {
  const [pose, setPose] = useState<CamPose | null>(liveCamera.pose);
  useEffect(() => {
    const id = setInterval(() => setPose(liveCamera.pose ? { ...liveCamera.pose } : null), 250);
    return () => clearInterval(id);
  }, []);
  return pose;
}

export function usePresets(): CameraPreset[] {
  const facility = useStore((s) => s.world?.facility);
  return useMemo(() => (facility ? buildPresets(facility, siteOf(facility), { w: facility.floors[0].width, h: facility.floors[0].height }) : []), [facility]);
}

const NO_ROOMS: never[] = [];
const deg = (r: number) => Math.round((((r * 180) / Math.PI + 540) % 360) - 180);

function PresetButtons({ list }: { list: CameraPreset[] }) {
  const presetId = useCamera((s) => s.presetId);
  const play = useCamera((s) => s.play);
  return (
    <div className="shot-grid">
      {list.map((p) => (
        <button key={p.id} className={`btn shot ${presetId === p.id ? 'on' : ''}`} onClick={() => play(p.id)} title={p.name}>
          {p.name}
        </button>
      ))}
    </div>
  );
}

const TRACKS: { kind: TrackKind; label: string; two: boolean }[] = [
  { kind: 'follow', label: 'Follow', two: false },
  { kind: 'ots', label: 'Over the shoulder', two: true },
  { kind: 'reverse', label: 'Reverse shot', two: true },
  { kind: 'two-shot', label: 'Two shot', two: true },
];

function CharacterShots() {
  const all = useStore((s) => s.world?.characters);
  const chars = useMemo(() => (all ?? []).filter((c) => c.status === 'active'), [all]);
  const track = useCamera((s) => s.track);
  const setTrack = useCamera((s) => s.setTrack);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const first = a || chars[0]?.id || '';
  const second = b || chars.find((c) => c.id !== first)?.id || '';
  const name = (c: (typeof chars)[number]) => (c.title ? `${c.title} ${c.lastName}` : `${c.firstName} ${c.lastName}`);
  return (
    <>
      <div className="grid2">
        <label className="field">
          <span>Subject</span>
          <select value={first} onChange={(e) => setA(e.target.value)}>
            {chars.map((c) => (
              <option key={c.id} value={c.id}>
                {name(c)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Second person</span>
          <select value={second} onChange={(e) => setB(e.target.value)}>
            {chars
              .filter((c) => c.id !== first)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {name(c)}
                </option>
              ))}
          </select>
        </label>
      </div>
      <div className="btn-row">
        {TRACKS.map((t) => (
          <button
            key={t.kind}
            className={`btn ${track?.kind === t.kind ? 'on' : ''}`}
            disabled={!first || (t.two && !second)}
            onClick={() => setTrack(t.kind, t.two ? [first, second] : [first])}
          >
            {t.label}
          </button>
        ))}
      </div>
    </>
  );
}

function FreeCamera({ pose }: { pose: CamPose | null }) {
  const setPose = useCamera((s) => s.setPose);
  if (!pose) return null;
  const logSpan = Math.log(pose.span);
  return (
    <div className="sliders">
      <label className="slider">
        <span>Zoom</span>
        <input
          type="range"
          min={Math.log(SPAN_MIN)}
          max={Math.log(SPAN_MAX)}
          step={0.01}
          value={Math.log(SPAN_MAX) + Math.log(SPAN_MIN) - logSpan}
          onChange={(e) => setPose({ ...pose, span: Math.exp(Math.log(SPAN_MAX) + Math.log(SPAN_MIN) - Number(e.target.value)) })}
        />
        <b className="mono">{Math.round(pose.span)}</b>
      </label>
      <p className="muted small">
        Drag to move · scroll to zoom · <span className="mono">W A S D</span> fly · <span className="mono">Z X</span> zoom · <span className="mono">H</span> hide interface
      </p>
    </div>
  );
}

function SavedPositions({ pose }: { pose: CamPose | null }) {
  const saved = useCamera((s) => s.saved);
  const save = useCamera((s) => s.save);
  const remove = useCamera((s) => s.remove);
  const setPose = useCamera((s) => s.setPose);
  const toast = useStore((s) => s.toast);
  const [name, setName] = useState('');
  return (
    <>
      <div className="btn-row">
        <input className="text grow" placeholder="Name this position" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        <button
          className="btn"
          disabled={!pose}
          onClick={() => {
            if (!pose) return;
            const s = save(name, pose);
            setName('');
            toast(`Saved "${s.name}"`, 'ok');
          }}
        >
          Save position
        </button>
      </div>
      {saved.length === 0 ? (
        <p className="muted small">No saved positions yet. Frame a shot and save it to come back to it later.</p>
      ) : (
        <div className="list">
          {saved.map((s) => (
            <div key={s.id} className="row" onClick={() => setPose(s)}>
              <span className="grow">
                <div className="name">{s.name}</div>
                <div className="sub mono">
                  zoom {Math.round(s.span)} tiles
                </div>
              </span>
              <button
                className="btn"
                onClick={(e) => {
                  e.stopPropagation();
                  remove(s.id);
                }}
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export function CameraControls() {
  const cam = useCamera();
  const presets = usePresets();
  const rooms = useStore((s) => s.world?.facility.rooms) ?? NO_ROOMS;
  const [roomId, setRoomId] = useState('');
  const pose = useLivePose();
  const room = roomId || rooms[0]?.id || '';
  const broll = presets.filter((p) => p.group === 'broll');
  const details = presets.filter((p) => p.group === 'detail');
  const roomShots = presets.filter((p) => p.roomId === room);

  if (!cam.active) {
    return (
      <>
        <p>
          The cinematic camera is separate from the management view. It glides, pans and zooms through the isometric property for establishing shots and B-roll, with or without
          anyone in frame.
        </p>
        <div className="btn-row">
          <button className="btn primary" onClick={() => cam.play('broll:aerial')}>
            Enter cinematic camera
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="btn-row">
        <button className="btn" disabled={!cam.presetId} onClick={cam.togglePause}>
          {cam.paused ? 'Resume move' : 'Pause move'}
        </button>
        <span className="seg">
          {[0.5, 1, 2].map((v) => (
            <button key={v} className={cam.speed === v ? 'on' : ''} onClick={() => cam.set({ speed: v })}>
              ×{v}
            </button>
          ))}
        </span>
        <span className="spacer" />
        <button className="btn" onClick={cam.exit}>
          Exit camera
        </button>
      </div>
      <div className="list">
        <label className="toggle">
          <input type="checkbox" checked={cam.letterbox} onChange={(e) => cam.set({ letterbox: e.target.checked })} />
          <span className="grow">
            Letterbox
            <span className="sub">Widescreen bars for framing. Recordings compose their own frame.</span>
          </span>
        </label>
        <label className="toggle">
          <input type="checkbox" checked={cam.focus} onChange={(e) => cam.set({ focus: e.target.checked })} />
          <span className="grow">
            Soft focus
            <span className="sub">Distance blur in tilted shots, like a long lens.</span>
          </span>
        </label>
        <label className="toggle">
          <input type="checkbox" checked={cam.hideUi} onChange={(e) => cam.set({ hideUi: e.target.checked })} />
          <span className="grow">
            Hide interface
            <span className="sub">Only the picture. Press H or Esc to bring the interface back.</span>
          </span>
        </label>
      </div>

      <SectionTitle>B-roll</SectionTitle>
      <PresetButtons list={broll} />

      <SectionTitle>Rooms</SectionTitle>
      <label className="field">
        <span>Room</span>
        <select value={room} onChange={(e) => setRoomId(e.target.value)}>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.code} · {r.name}
            </option>
          ))}
        </select>
      </label>
      <PresetButtons list={roomShots} />

      <SectionTitle>Details</SectionTitle>
      <PresetButtons list={details} />

      <SectionTitle>Characters</SectionTitle>
      <CharacterShots />

      <SectionTitle>Free camera</SectionTitle>
      <FreeCamera pose={pose} />

      <SectionTitle>Saved positions</SectionTitle>
      <SavedPositions pose={pose} />
    </>
  );
}
