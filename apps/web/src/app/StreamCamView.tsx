/**
 * The Head Doctor's streaming camera, over the map: a front-facing webcam shot of him at his
 * streaming desk in the Director's Command. He says his live in-game lines and anything typed
 * into the script box, with subtitles. Institute Studios can record it like any other view.
 */
import { areaAt, HEAD_DOCTOR_ID } from '@institute/shared';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { drawStreamCam, startRecording, stopRecording } from '../studio/controller';
import { StreamCamRenderer } from '../streamcam/render';
import { frameBus, useStore } from '../store/store';
import { useStreamCam, type CamAspect } from '../store/streamcam';
import { useStudio } from '../store/studio';

const ASPECTS: { id: CamAspect; ratio: number }[] = [
  { id: '16:9', ratio: 16 / 9 },
  { id: '9:16', ratio: 9 / 16 },
  { id: '1:1', ratio: 1 },
];

/** Feed the Head Doctor's live speech into the camera's queue while the view is open. */
function useLiveSpeech(doctorId: string | undefined) {
  useEffect(() => {
    if (!doctorId) return;
    let seen = Date.now();
    return useStore.subscribe((s, prev) => {
      if (s.speech === prev.speech) return;
      for (const e of s.speech) {
        if (e.at <= seen) continue;
        seen = e.at;
        if (e.characterId === doctorId) useStreamCam.getState().sayLive(e.text);
      }
    });
  }, [doctorId]);
}

export function StreamCamView({ left, right }: { left: boolean; right: boolean }) {
  const world = useStore((s) => s.world);
  const run = useStore((s) => s.run);
  const options = useStreamCam((s) => s.options);
  const setOptions = useStreamCam((s) => s.setOptions);
  const queue = useStreamCam((s) => s.queue);
  const speaking = useStreamCam((s) => s.speaking);
  const draft = useStreamCam((s) => s.draft);
  const setDraft = useStreamCam((s) => s.setDraft);
  const studioStatus = useStudio((s) => s.status);
  const studioMode = useStudio((s) => s.settings.mode);
  const studioAspect = useStudio((s) => s.settings.aspect);
  const elapsed = useStudio((s) => s.elapsedMs);
  const recordingCam = studioStatus !== 'idle' && studioMode === 'streamcam';
  const busyElsewhere = studioStatus !== 'idle' && studioMode !== 'streamcam';
  const doctor = world?.characters.find((c) => c.id === HEAD_DOCTOR_ID && c.status === 'active') ?? world?.characters.find((c) => c.kind === 'director' && c.status === 'active');
  useLiveSpeech(doctor?.id);

  // While recording, the on-screen frame follows the recording's format.
  const aspect: CamAspect = recordingCam ? (studioAspect as CamAspect) : options.aspect;
  const ratio = ASPECTS.find((a) => a.id === aspect)?.ratio ?? 16 / 9;

  const boxRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<() => void>(() => undefined);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 640, h: 360 });
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      let w = r.width;
      let h = w / ratio;
      if (h > r.height) {
        h = r.height;
        w = h * ratio;
      }
      setSize({ w: Math.max(80, Math.floor(w)), h: Math.max(80, Math.floor(h)) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ratio]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(size.w * dpr);
    const H = Math.round(size.h * dpr);
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    const renderer = new StreamCamRenderer();
    let raf = 0;
    const loop = () => {
      const st = useStudio.getState();
      const rec = st.status !== 'idle' && st.settings.mode === 'streamcam';
      const opened = useStreamCam.getState().openedAt;
      drawStreamCam(ctx, W, H, { renderer, recording: rec, liveSeconds: rec ? st.elapsedMs / 1000 : (performance.now() - opened) / 1000 });
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [size.w, size.h]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === 'Escape' && t.tagName !== 'TEXTAREA' && !recordingCam) {
        e.stopImmediatePropagation();
        closeRef.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [recordingCam]);

  // Where he is in the simulation right now.
  const where = (() => {
    if (!world || !doctor) return null;
    const f = frameBus.latest?.characters.find((c) => c.id === doctor.id);
    const x = f?.x ?? doctor.position.x;
    const y = f?.y ?? doctor.position.y;
    const desk = world.facility.objects.find((o) => o.type === 'stream-desk');
    const seat = desk?.spots[0]?.tile;
    const atDesk = !!seat && Math.abs(x - seat.x) < 0.6 && Math.abs(y - seat.y) < 0.6;
    const area = areaAt(world.facility.floors[0], Math.floor(x), Math.floor(y));
    const name = world.facility.rooms.find((r) => r.id === area)?.name ?? world.facility.hallways.find((h) => h.id === area)?.name ?? 'the facility';
    return { atDesk, name, seat, inRoom: area === 'command' };
  })();

  const bringToDesk = async () => {
    if (!doctor || !where?.seat) return;
    // Into the room if he is elsewhere, then to work: his own chair at the desk is the spot he takes.
    if (!where.inRoom) await run({ type: 'teleport', id: doctor.id, roomId: 'command' });
    await run({ type: 'overrideActivity', id: doctor.id, activity: 'work', roomId: 'command' });
  };

  const close = () => {
    useStreamCam.getState().setActive(false);
    const st = useStudio.getState();
    if (st.settings.mode === 'streamcam' && st.status === 'idle') st.setSettings({ mode: 'manual' });
  };

  closeRef.current = close;

  const say = () => {
    const n = useStreamCam.getState().say(draft);
    if (n) setDraft('');
  };

  const toggleRecord = async () => {
    const st = useStudio.getState();
    if (recordingCam) {
      await stopRecording();
      return;
    }
    if (busyElsewhere) return;
    st.setSettings({ mode: 'streamcam', aspect: options.aspect });
    await startRecording({ mode: 'streamcam' });
  };

  const fmt = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor((ms / 1000) % 60)).padStart(2, '0')}`;

  return (
    <div className={`streamcam ${left ? 'l' : ''} ${right ? 'r' : ''}`} role="region" aria-label="Head Doctor streaming camera">
      <div className="sc-head">
        <span className="sc-title">
          <b>●</b> Streaming camera · Director&apos;s Command
        </span>
        <div className="seg" role="group" aria-label="Frame">
          {ASPECTS.map((a) => (
            <button key={a.id} className={aspect === a.id ? 'on' : ''} disabled={recordingCam} onClick={() => setOptions({ aspect: a.id })}>
              {a.id}
            </button>
          ))}
        </div>
        <button className="btn" disabled={recordingCam} onClick={close} title="Back to the map (Esc)">
          Close
        </button>
      </div>
      <div className="sc-stage" ref={boxRef}>
        <canvas ref={canvasRef} style={{ width: size.w, height: size.h }} />
      </div>
      <div className="sc-dock">
        <div className="sc-script">
          <textarea
            value={draft}
            placeholder={'Type what he says on camera. Each line is one subtitle; Ctrl+Enter to send.\nExample: Good evening. Tonight we begin Protocol Seven.'}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                say();
              }
            }}
            rows={3}
          />
          <div className="sc-actions">
            <button className="btn primary" disabled={!draft.trim()} onClick={say}>
              Say on camera
            </button>
            <button className="btn" disabled={!speaking} onClick={() => useStreamCam.getState().skip()}>
              Skip line
            </button>
            <button className="btn" disabled={!queue.length && !speaking} onClick={() => useStreamCam.getState().clear()}>
              Clear
            </button>
            <span className="small muted mono">{speaking ? `Saying (${speaking.source})` : 'Quiet'} · {queue.length} waiting</span>
          </div>
        </div>
        <div className="sc-side">
          <div className="sc-toggles">
            {(
              [
                ['live', 'Live speech'],
                ['subtitles', 'Subtitles'],
                ['nameplate', 'Name plate'],
                ['hud', 'LIVE badge'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="toggle">
                <input type="checkbox" checked={options[k]} onChange={(e) => setOptions({ [k]: e.target.checked })} />
                {label}
              </label>
            ))}
            <label className="toggle" title="How fast he talks (characters per second)">
              Pace
              <input type="range" min={8} max={24} value={options.pace} onChange={(e) => setOptions({ pace: Number(e.target.value) })} />
            </label>
          </div>
          <div className="sc-actions">
            <button className={`btn ${recordingCam ? 'rec' : ''}`} disabled={busyElsewhere || studioStatus === 'saving'} onClick={() => void toggleRecord()} title={busyElsewhere ? 'The Studio is recording another view' : 'Record this camera to the Studio library'}>
              {recordingCam ? `■ Stop recording ${fmt(elapsed)}` : '● Record'}
            </button>
            {where && !where.atDesk && (
              <button className="btn" onClick={() => void bringToDesk()} title="Moves him to his chair in the simulation">
                Seat him at the desk
              </button>
            )}
          </div>
          {where && <span className="small muted">{doctor ? `${doctor.title ?? ''} ${doctor.lastName}`.trim() : 'He'} is {where.atDesk ? 'at his desk' : `in ${where.name}`} in the simulation.</span>}
          {!doctor && <span className="small warn">There is no active Head Doctor. Restore or create one in Characters.</span>}
        </div>
      </div>
    </div>
  );
}
