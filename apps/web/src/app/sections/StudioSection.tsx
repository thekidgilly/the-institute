/**
 * Institute Studios: record the rendered simulation, steer the camera, browse the clip library
 * and re-shoot recorded sessions from new angles.
 */
import { formatSimTime } from '@institute/shared';
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../../store/store';
import { useStudio, type StudioMode, type StudioTab } from '../../store/studio';
import { useSurveillance } from '../../store/surveillance';
import {
  capability,
  exitReplay,
  isRecording,
  loadReplay,
  pauseRecording,
  refreshLibrary,
  replayControl,
  resumeRecording,
  startCapture,
  startDirector,
  startRecording,
  stopCapture,
  stopDirector,
  stopRecording,
  titleSources,
} from '../../studio/controller';
import { ASPECTS, formatBytes, formatDuration, outputSize, QUALITIES } from '../../studio/formats';
import { library, type ClipMeta } from '../../studio/library';
import { download } from '../download';
import { confirmAction, SectionTitle } from '../components/ui';
import { CameraControls } from './CameraControls';
import { SurveillanceSection } from './SurveillanceSection';

const TABS: { id: StudioTab; label: string }[] = [
  { id: 'monitors', label: 'Monitors' },
  { id: 'record', label: 'Record' },
  { id: 'camera', label: 'Camera' },
  { id: 'library', label: 'Library' },
  { id: 'replay', label: 'Replay' },
];

const MODES: { id: StudioMode; label: string; sub: string }[] = [
  { id: 'manual', label: 'Manual camera', sub: 'Record what the cinematic camera shows. Steer it in the Camera tab.' },
  { id: 'auto', label: 'Automatic director', sub: 'Cuts to whoever is talking and to new events; B-roll when it is quiet.' },
  { id: 'surveillance', label: 'Surveillance monitor', sub: 'Record one monitor of the wall, CCTV look included.' },
  { id: 'streamcam', label: "Head Doctor's stream camera", sub: 'Front-facing webcam shot of the Head Doctor at his desk, saying his live lines or your script.' },
];

export function StudioSection() {
  const tab = useStudio((s) => s.tab);
  const setTab = useStudio((s) => s.setTab);
  useEffect(() => {
    void refreshLibrary();
  }, []);
  return (
    <>
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'monitors' && <SurveillanceSection />}
      {tab === 'record' && <RecordTab />}
      {tab === 'camera' && <CameraControls />}
      {tab === 'library' && <LibraryTab />}
      {tab === 'replay' && <ReplayTab />}
    </>
  );
}

function Toggle({ label, sub, checked, onChange }: { label: string; sub?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <span className="grow">
        {label}
        {sub && <span className="sub">{sub}</span>}
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function RecordTab() {
  const s = useStudio((x) => x.settings);
  const set = useStudio((x) => x.setSettings);
  const setOverlay = useStudio((x) => x.setOverlay);
  const status = useStudio((x) => x.status);
  const elapsed = useStudio((x) => x.elapsedMs);
  const error = useStudio((x) => x.error);
  const directing = useStudio((x) => x.directing);
  const lastCut = useStudio((x) => x.lastCut);
  const replay = useStudio((x) => x.replay);
  const slot = useSurveillance((x) => x.selected);
  const cap = useMemo(() => capability(), []);
  const [name, setName] = useState('');
  const busy = status !== 'idle';
  const out = outputSize(s.aspect, s.quality);
  const expTitle = titleSources.experiment();

  return (
    <>
      {!cap.ok && (
        <div className="note">
          <b>Recording is not available in this browser.</b> {cap.reason}
        </div>
      )}
      {error && (
        <div className="note" style={{ borderLeftColor: 'var(--red)' }}>
          <b>Problem.</b> {error}{' '}
          <button className="btn" onClick={() => useStudio.setState({ error: null })}>
            Dismiss
          </button>
        </div>
      )}
      {replay && (
        <div className="note">
          <b>Replay loaded.</b> Recording now shoots “{replay.name}” instead of the live feed. Control it in the Replay tab.
        </div>
      )}

      <SectionTitle>Mode</SectionTitle>
      <div className="list">
        {MODES.map((m) => (
          <button key={m.id} className={`row ${s.mode === m.id ? 'on' : ''}`} disabled={busy} onClick={() => set({ mode: m.id })}>
            <span className="grow">
              <span className="name">{m.label}</span>
              <span className="sub" style={{ whiteSpace: 'normal' }}>
                {m.sub}
              </span>
            </span>
          </button>
        ))}
      </div>
      {s.mode === 'streamcam' && <p className="small muted">The streaming camera opens over the map. Type his script there; subtitles and the name plate follow the camera's own settings.</p>}
      {s.mode === 'surveillance' && <p className="small muted">Recording monitor {slot + 1}. Choose monitors and cameras in the Surveillance section; the wall stays up while you record.</p>}
      {s.mode === 'auto' && (
        <div className="btn-row" style={{ marginTop: 6 }}>
          <button className={`btn ${directing ? 'on' : ''}`} disabled={busy} onClick={() => (directing ? stopDirector() : startDirector(true))}>
            {directing ? 'Stop director preview' : 'Preview the director'}
          </button>
          {lastCut && <span className="small muted mono">{lastCut}</span>}
        </div>
      )}

      <SectionTitle>Format</SectionTitle>
      <div className="btn-row">
        {ASPECTS.map((a) => (
          <button key={a.id} className={`btn ${s.aspect === a.id ? 'on' : ''}`} disabled={busy} title={a.use} onClick={() => set({ aspect: a.id })}>
            {a.label}
          </button>
        ))}
      </div>
      <div className="btn-row" style={{ marginTop: 6 }}>
        {QUALITIES.map((q) => (
          <button key={q.id} className={`btn ${s.quality === q.id ? 'on' : ''}`} disabled={busy} onClick={() => set({ quality: q.id })}>
            {q.label}
          </button>
        ))}
        {cap.types.length > 1 &&
          cap.types.map((t) => (
            <button key={t.ext} className={`btn ${s.container === t.ext ? 'on' : ''}`} disabled={busy} onClick={() => set({ container: t.ext })}>
              {t.label}
            </button>
          ))}
      </div>
      <p className="small muted">
        {ASPECTS.find((a) => a.id === s.aspect)?.use} · output {out.w}×{out.h} · {cap.types.find((t) => t.ext === s.container)?.label ?? cap.types[0]?.label ?? 'WebM'}
      </p>
      <Toggle label="Show the frame on screen" sub="The camera composes inside it, so what you see is what is recorded." checked={s.framing} onChange={(v) => set({ framing: v })} />

      <SectionTitle>Overlays</SectionTitle>
      <div className="grid2">
        <Toggle label="Subtitles" checked={s.overlays.subtitles} onChange={(v) => setOverlay('subtitles', v)} />
        <Toggle label="Names" checked={s.overlays.names} onChange={(v) => setOverlay('names', v)} />
        <Toggle label="Timestamp" checked={s.overlays.timestamp} onChange={(v) => setOverlay('timestamp', v)} />
        <Toggle label="Title" checked={s.overlays.title} onChange={(v) => setOverlay('title', v)} />
      </div>
      <label className="field" style={{ marginTop: 6 }}>
        <span>Title</span>
        <input className="text" value={s.title} placeholder="e.g. Subject 412 · Day one" onChange={(e) => set({ title: e.target.value })} />
      </label>
      <Toggle label="Use the running experiment's name" sub={expTitle ? `Now: ${expTitle}` : 'No experiment is running.'} checked={s.experimentTitle} onChange={(v) => set({ experimentTitle: v })} />
      <Toggle label="Keep the session for replay" sub="Saves the render frames with the clip so it can be re-shot from new angles later." checked={s.captureSession} onChange={(v) => set({ captureSession: v })} />

      <SectionTitle>Recorder</SectionTitle>
      <label className="field">
        <span>Clip name</span>
        <input className="text" value={name} placeholder="Named automatically if empty" onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="recorder">
        <span className={`rec-time ${status}`}>
          <b>●</b> {formatDuration(elapsed)}
        </span>
        {status === 'idle' && (
          <button className="btn primary rec-btn" disabled={!cap.ok} onClick={() => void startRecording()}>
            Record
          </button>
        )}
        {status === 'recording' && (
          <button className="btn" onClick={pauseRecording}>
            Pause
          </button>
        )}
        {status === 'paused' && (
          <button className="btn" onClick={resumeRecording}>
            Resume
          </button>
        )}
        {(status === 'recording' || status === 'paused') && (
          <button
            className="btn danger"
            onClick={() => {
              void stopRecording(name).then(() => setName(''));
            }}
          >
            Stop and save
          </button>
        )}
        {status === 'saving' && <span className="small muted">Saving…</span>}
      </div>
      <p className="small muted">Tip: H hides the interface for clean framing; the recording itself never includes the interface.</p>
    </>
  );
}

function ClipPlayer({ clip, onClose }: { clip: ClipMeta; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    void library.getBlob(clip.id).then((b) => {
      if (b) {
        u = URL.createObjectURL(b);
        setUrl(u);
      }
    });
    return () => {
      if (u) URL.revokeObjectURL(u);
    };
  }, [clip.id]);
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal player" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h3>{clip.name}</h3>
        <div className="body">
          {url ? <video src={url} controls autoPlay playsInline className="clip-video" /> : <p>Loading…</p>}
          <p className="small muted mono">
            {clip.width}×{clip.height} · {formatDuration(clip.durationMs)} · {formatBytes(clip.size)} · {clip.ext.toUpperCase()}
          </p>
        </div>
        <div className="actions">
          <button className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

const fileName = (c: ClipMeta) => `${c.name.replace(/[^\p{L}\p{N} ._-]+/gu, '').trim() || 'clip'}.${c.ext}`;

function LibraryTab() {
  const clips = useStudio((s) => s.clips);
  const [playing, setPlaying] = useState<ClipMeta | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const setTab = useStudio((s) => s.setTab);
  const save = async (id: string) => {
    if (draft.trim()) await library.renameClip(id, draft.trim());
    setEditing(null);
    await refreshLibrary();
  };
  return (
    <>
      <SectionTitle>Clips · {clips.length}</SectionTitle>
      {clips.length === 0 && <p className="small muted">No clips yet. Record one in the Record tab.</p>}
      <div className="clips">
        {clips.map((c) => (
          <div key={c.id} className="clip">
            <button className="thumb" onClick={() => setPlaying(c)} aria-label={`Play ${c.name}`}>
              <img src={c.thumb} alt="" />
              <span>{formatDuration(c.durationMs)}</span>
            </button>
            <div className="grow">
              {editing === c.id ? (
                <input
                  className="text"
                  autoFocus
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={() => void save(c.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void save(c.id);
                    if (e.key === 'Escape') setEditing(null);
                  }}
                  aria-label="Clip name"
                />
              ) : (
                <div className="name">{c.name}</div>
              )}
              <div className="sub mono">
                {c.aspect} · {c.width}×{c.height} · {formatBytes(c.size)} · {c.mode === 'auto' ? 'director' : c.mode === 'streamcam' ? 'stream camera' : c.mode}
                {c.replayOf ? ' · from replay' : ''}
              </div>
              <div className="sub mono">
                {formatSimTime(c.simFrom)} → {formatSimTime(c.simTo, false)}
              </div>
              <div className="btn-row" style={{ marginTop: 4 }}>
                <button className="btn" onClick={() => setPlaying(c)}>
                  Play
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    setDraft(c.name);
                    setEditing(c.id);
                  }}
                >
                  Rename
                </button>
                <button className="btn" onClick={() => void library.getBlob(c.id).then((b) => b && download(fileName(c), b))}>
                  Export {c.ext.toUpperCase()}
                </button>
                {c.sessionId && (
                  <button
                    className="btn"
                    disabled={isRecording()}
                    onClick={() => {
                      void loadReplay(c.sessionId!).then((ok) => ok && setTab('replay'));
                    }}
                  >
                    Re-shoot
                  </button>
                )}
                <button
                  className="btn danger"
                  onClick={() =>
                    confirmAction({
                      title: 'Delete clip',
                      body: `Delete “${c.name}”? The video file is removed from this browser.`,
                      confirmLabel: 'Delete',
                      danger: true,
                      onConfirm: () => void library.deleteClip(c.id).then(refreshLibrary),
                    })
                  }
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <p className="small muted">Clips are stored in this browser. Export saves the file to your computer.</p>
      {playing && <ClipPlayer clip={playing} onClose={() => setPlaying(null)} />}
    </>
  );
}

function ReplayTab() {
  const sessions = useStudio((s) => s.sessions);
  const replay = useStudio((s) => s.replay);
  const capturing = useStudio((s) => s.capturing);
  const status = useStudio((s) => s.status);
  const setTab = useStudio((s) => s.setTab);
  const toast = useStore((s) => s.toast);
  const player = replayControl();
  return (
    <>
      <p className="small muted">A session keeps the simulation's render frames. Playing it back drives the map exactly as it happened, so you can record it again with other cameras, formats or the director, with no new AI calls.</p>
      {replay && player ? (
        <>
          <SectionTitle>Now playing</SectionTitle>
          <div className="entry">
            <div className="meta">
              {formatSimTime(replay.simMinutes)} · {formatDuration(replay.t)} / {formatDuration(replay.duration)}
            </div>
            <b>{replay.name}</b>
          </div>
          <input type="range" min={0} max={Math.max(1, replay.duration)} step={100} value={replay.t} onChange={(e) => player.seek(Number(e.target.value))} style={{ width: '100%' }} aria-label="Position" />
          <div className="btn-row" style={{ marginTop: 6 }}>
            <button className="btn" onClick={() => (replay.playing ? player.pause() : player.play())}>
              {replay.playing ? 'Pause' : 'Play'}
            </button>
            <button className="btn" onClick={() => player.seek(0)}>
              From the start
            </button>
            {[0.5, 1, 2].map((sp) => (
              <button
                key={sp}
                className={`btn ${replay.speed === sp ? 'on' : ''}`}
                onClick={() => {
                  player.speed = sp;
                  player.pause();
                  player.play();
                }}
              >
                ×{sp}
              </button>
            ))}
            <button
              className={`btn ${replay.loop ? 'on' : ''}`}
              onClick={() => {
                player.loop = !player.loop;
                player.pause();
                player.play();
              }}
            >
              Loop
            </button>
          </div>
          <div className="btn-row" style={{ marginTop: 6 }}>
            <button
              className="btn primary"
              disabled={status !== 'idle'}
              onClick={() => {
                player.seek(0);
                player.play();
                setTab('record');
              }}
            >
              Shoot a new take
            </button>
            <button className="btn danger" disabled={status !== 'idle'} onClick={exitReplay}>
              Back to live
            </button>
          </div>
        </>
      ) : (
        <>
          <SectionTitle>Capture</SectionTitle>
          <div className="btn-row">
            {!capturing ? (
              <button className="btn" onClick={startCapture}>
                Start capturing a session
              </button>
            ) : (
              <button className="btn on" onClick={() => void stopCapture()}>
                ● Stop and save session
              </button>
            )}
          </div>
        </>
      )}
      <SectionTitle>Sessions · {sessions.length}</SectionTitle>
      {sessions.length === 0 && <p className="small muted">No sessions yet. Every recording keeps one when “Keep the session for replay” is on.</p>}
      <div className="list">
        {sessions.map((s) => (
          <div key={s.id} className={`row ${replay?.sessionId === s.id ? 'on' : ''}`} style={{ cursor: 'default' }}>
            <span className="grow">
              <span className="name">{s.name}</span>
              <span className="sub mono">
                {formatSimTime(s.simFrom)} · {formatDuration(s.durationMs)} · {s.frameCount} frames · {s.incidentCount} events
              </span>
            </span>
            <button
              className="btn"
              disabled={status !== 'idle' || replay?.sessionId === s.id}
              onClick={() => {
                void loadReplay(s.id).then((ok) => ok && toast('Replay loaded', 'ok'));
              }}
            >
              Load
            </button>
            <button
              className="btn danger"
              disabled={replay?.sessionId === s.id}
              onClick={() =>
                confirmAction({
                  title: 'Delete session',
                  body: `Delete the replay session “${s.name}”? Clips recorded from it are kept.`,
                  confirmLabel: 'Delete',
                  danger: true,
                  onConfirm: () => void library.deleteSession(s.id).then(refreshLibrary),
                })
              }
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
