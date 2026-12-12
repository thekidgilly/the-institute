/**
 * Institute Studios controller: records the rendered simulation with canvas captureStream and
 * MediaRecorder, draws overlays onto the recording (never onto the game), keeps the clip and
 * session libraries, runs the automatic camera director and plays sessions back.
 *
 * Every frame the game draws, the chosen part of the game canvas (the composition frame, or one
 * surveillance monitor) is copied into an output canvas at the format's size, overlays are drawn
 * on top, and that output canvas is what MediaRecorder encodes. The Head Doctor's streaming
 * camera is the exception: it is painted straight into the output canvas at full size.
 */
import { areaAt, formatSimTime, HEAD_DOCTOR_ID, newId, siteOf } from '@institute/shared';
import { buildPresets, type CameraPreset } from '../game/camera/shots';
import { inView } from '../game/camera/surveillance';
import { getScene } from '../game/PhaserGame';
import { useCamera } from '../store/camera';
import { castMember, frameBus, useStore } from '../store/store';
import { useStudio } from '../store/studio';
import { useSurveillance } from '../store/surveillance';
import { useStreamCam } from '../store/streamcam';
import { StreamCamRenderer } from '../streamcam/render';
import { CameraDirector } from './director';
import { aspectRatio, bitrate, coverCrop, outputSize, supportedMimeTypes } from './formats';
import { library, type ClipMeta } from './library';
import { drawOverlays } from './overlays';
import { ReplayPlayer, SessionCapture } from './session';

// ------------------------------------------------------------------ capability

export interface Capability {
  ok: boolean;
  reason?: string;
  types: ReturnType<typeof supportedMimeTypes>;
}

export function capability(): Capability {
  if (typeof document === 'undefined') return { ok: false, reason: 'No browser document.', types: [] };
  const canvas = document.createElement('canvas') as HTMLCanvasElement & { captureStream?: unknown };
  if (typeof canvas.captureStream !== 'function') return { ok: false, reason: 'This browser cannot capture a canvas as video (canvas.captureStream is missing). Use a current Chrome, Edge or Firefox.', types: [] };
  if (typeof MediaRecorder === 'undefined') return { ok: false, reason: 'This browser has no MediaRecorder, so it cannot encode video. Use a current Chrome, Edge, Firefox or Safari.', types: [] };
  const types = supportedMimeTypes((t) => MediaRecorder.isTypeSupported(t));
  if (!types.length) return { ok: false, reason: 'This browser cannot record WebM or MP4 video.', types };
  return { ok: true, types };
}

/** Title for overlays: the Director's title, or the running experiment's name (Stage 5 hook). */
export const titleSources: { experiment: () => string | undefined } = {
  experiment: () => useStore.getState().world?.experiments.find((e) => e.status === 'running')?.name,
};

// ------------------------------------------------------------------ presets cache

let presetCache: { key: unknown; list: CameraPreset[]; ids: Set<string>; broll: string[] } | null = null;
function presets() {
  const facility = useStore.getState().world?.facility;
  if (!facility) return { list: [] as CameraPreset[], ids: new Set<string>(), broll: [] as string[] };
  if (presetCache?.key !== facility) {
    const list = buildPresets(facility, siteOf(facility), { w: facility.floors[0].width, h: facility.floors[0].height });
    presetCache = { key: facility, list, ids: new Set(list.map((p) => p.id)), broll: list.filter((p) => p.group === 'broll').map((p) => p.id) };
  }
  return presetCache;
}

// ------------------------------------------------------------------ recorder

interface Active {
  rec: MediaRecorder;
  out: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  chunks: Blob[];
  started: number;
  pausedTotal: number;
  pausedAt: number;
  draw: () => void;
  session: SessionCapture | null;
  simFrom: number;
  replayOf?: string;
  mime: string;
  ext: 'webm' | 'mp4';
  timer: number;
  mode: ClipMeta['mode'];
  slot: number;
  experimentId?: string;
  runNumber?: number;
  name?: string;
}

let active: Active | null = null;
let replay: ReplayPlayer | null = null;

function activeMs(a: Active): number {
  const now = performance.now();
  return now - a.started - a.pausedTotal - (a.pausedAt ? now - a.pausedAt : 0);
}

function stamp(): string {
  const m = frameBus.latest?.simMinutes ?? 0;
  return `${formatSimTime(m)}:${String(Math.floor((m % 1) * 60)).padStart(2, '0')}`;
}

function latestEvent(): string | undefined {
  if (replay) {
    const list = replay.incidentsSoFar();
    const i = list[list.length - 1];
    const now = frameBus.latest?.simMinutes ?? 0;
    return i && now - i.simTime < 3 ? `#${String(i.number).padStart(4, '0')} · ${i.summary}` : undefined;
  }
  const inc = useStore.getState().incidents;
  const i = inc[inc.length - 1];
  return i && i.severity >= 1 && Date.now() - Date.parse(i.realTime) < 15_000 ? `#${String(i.number).padStart(4, '0')} · ${i.summary}` : undefined;
}

/** The Head Doctor's stream camera renders its own frames rather than copying the game canvas. */
let camRenderer: StreamCamRenderer | null = null;
function headDoctor() {
  const chars = useStore.getState().world?.characters ?? [];
  return chars.find((c) => c.id === HEAD_DOCTOR_ID && c.status === 'active') ?? chars.find((c) => c.kind === 'director' && c.status === 'active') ?? null;
}

/** Draw one streaming-camera frame into a context (used by the recorder and the on-screen view). */
export function drawStreamCam(ctx: CanvasRenderingContext2D, w: number, h: number, opts: { recording?: boolean; overlays?: boolean; liveSeconds: number; renderer?: StreamCamRenderer }): boolean {
  const world = useStore.getState().world;
  if (!world) return false;
  const cam = useStreamCam.getState();
  const now = performance.now();
  const speaking = cam.tick(now);
  const r = opts.renderer ?? (camRenderer ??= new StreamCamRenderer());
  r.render(ctx, w, h, now, {
    doctor: headDoctor(),
    facility: world.facility,
    simMinutes: frameBus.latest?.simMinutes ?? world.clock.simMinutes,
    events: frameBus.latest?.events ?? [],
    speaking,
    options: cam.options,
    liveSeconds: opts.liveSeconds,
    recording: opts.recording,
    overlays: opts.overlays,
  });
  return true;
}

const displayName = (id: string) => {
  const c = castMember(id);
  return c ? (c.kind === 'subject' ? `${c.firstName} ${c.subjectNumber ?? ''}`.trim() : `${c.title ? c.title + ' ' : ''}${c.lastName}`) : '';
};

/** The canvas rectangle being recorded, in canvas pixels. */
function sourceRect(mode: ClipMeta['mode'], slot: number): { x: number; y: number; w: number; h: number } | null {
  const scene = getScene();
  if (!scene) return null;
  if (mode === 'surveillance') return scene.wall?.viewport(slot) ?? null;
  const cam = scene.cameras.main;
  return { x: cam.x, y: cam.y, w: cam.width, h: cam.height };
}

export async function startRecording(opts?: { mode?: ClipMeta['mode']; slot?: number; experimentId?: string; runNumber?: number; name?: string }): Promise<void> {
  const st = useStudio.getState();
  if (active) return;
  const cap = capability();
  if (!cap.ok) {
    useStudio.setState({ error: cap.reason ?? 'Recording is not supported here.' });
    return;
  }
  const scene = getScene();
  if (!scene) {
    useStudio.setState({ error: 'The facility view is not ready yet.' });
    return;
  }
  const mode = opts?.mode ?? st.settings.mode;
  const slot = opts?.slot ?? (mode === 'surveillance' ? useSurveillance.getState().selected : 0);
  if (mode !== st.settings.mode) st.setSettings({ mode });
  if (mode === 'streamcam') useStreamCam.getState().setActive(true);
  else if (mode !== 'surveillance' && !useCamera.getState().active) useCamera.getState().enter();
  const type = cap.types.find((t) => t.ext === st.settings.container) ?? cap.types[0];
  const { w, h } = outputSize(st.settings.aspect, st.settings.quality);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  const ratio = aspectRatio(st.settings.aspect);
  const game = scene.game;
  const overlays = st.settings.overlays;

  const draw = () => {
    if (mode === 'streamcam') {
      drawStreamCam(ctx, w, h, { recording: true, liveSeconds: activeMs(a) / 1000 });
      const s = useStudio.getState().settings;
      const title = (s.experimentTitle && titleSources.experiment()) || s.title.trim() || undefined;
      if (title) drawOverlays(ctx, w, h, { ...s.overlays, names: false, subtitles: false, timestamp: false }, { age: activeMs(a) / 1000, title, names: [], stamp: stamp() });
      return;
    }
    const src = sourceRect(mode, slot);
    if (!src || src.w < 2 || src.h < 2) return;
    const crop = coverCrop(src, ratio);
    const scale = w / crop.w;
    ctx.imageSmoothingEnabled = scale < 1.5;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(game.canvas, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
    const s = useStudio.getState().settings;
    const title = (s.experimentTitle && titleSources.experiment()) || s.title.trim() || undefined;
    const names: { x: number; y: number; text: string }[] = [];
    let subtitle: { who: string; text: string } | undefined;
    const people = scene.characterPositions();
    const facility = useStore.getState().world?.facility;
    const floor = facility?.floors[0];
    let cctv: string | undefined;
    let visible = people;
    if (mode === 'surveillance') {
      const camId = useSurveillance.getState().feeds[slot];
      const cam = facility?.cameras.find((c) => c.id === camId);
      const custom = cam ? useSurveillance.getState().names[cam.id] : undefined;
      cctv = cam ? (custom ? `${cam.name.split('·')[0].trim()} · ${custom}` : cam.name) : 'NO SIGNAL';
      visible = cam && facility && floor ? people.filter((p) => inView(cam, facility, floor, p)) : [];
    } else {
      visible = [];
      for (const p of people) {
        const q = scene.projectMain(p.x, p.y + 0.4);
        const ox = ((q.x - crop.x) / crop.w) * w;
        const oy = ((q.y - crop.y) / crop.h) * h;
        if (!q.inside || ox < 0 || oy < 0 || ox > w || oy > h) continue;
        visible.push(p);
        if (overlays.names) names.push({ x: ox, y: oy + 34 * (Math.min(w, h) / 1080), text: displayName(p.id) });
      }
    }
    const talker = visible.find((p) => p.speech);
    if (talker?.speech) subtitle = { who: displayName(talker.id), text: talker.speech };
    drawOverlays(ctx, w, h, s.overlays, {
      age: activeMs(a) / 1000,
      title,
      subtitle,
      names: s.overlays.names ? names : [],
      stamp: stamp(),
      event: latestEvent(),
      cctv,
    });
  };

  const stream = out.captureStream(30);
  let rec: MediaRecorder;
  try {
    rec = new MediaRecorder(stream, { mimeType: type.mime, videoBitsPerSecond: bitrate(st.settings.quality) });
  } catch (e) {
    useStudio.setState({ error: `The recorder could not start: ${(e as Error).message}` });
    return;
  }
  const session = st.settings.captureSession && !replay ? new SessionCapture() : null;
  const a: Active = {
    rec,
    out,
    ctx,
    chunks: [],
    started: performance.now(),
    pausedTotal: 0,
    pausedAt: 0,
    draw,
    session,
    simFrom: frameBus.latest?.simMinutes ?? 0,
    replayOf: replay?.session.id,
    mime: type.mime,
    ext: type.ext,
    timer: 0,
    mode,
    slot,
    experimentId: opts?.experimentId,
    runNumber: opts?.runNumber,
    name: opts?.name,
  };
  rec.ondataavailable = (e) => {
    if (e.data && e.data.size) a.chunks.push(e.data);
  };
  rec.onerror = (e) => useStudio.setState({ error: `Recording error: ${(e as unknown as { error?: Error }).error?.message ?? 'unknown'}` });
  game.events.on('postrender', draw);
  draw();
  session?.begin();
  rec.start(500);
  active = a;
  a.timer = window.setInterval(() => useStudio.setState({ elapsedMs: activeMs(a) }), 250);
  useStudio.setState({ status: 'recording', elapsedMs: 0, error: null, slot });
  if (mode === 'auto') startDirector();
}

export function pauseRecording(): void {
  const a = active;
  if (!a || a.rec.state !== 'recording') return;
  a.rec.pause();
  a.pausedAt = performance.now();
  useStudio.setState({ status: 'paused' });
}

export function resumeRecording(): void {
  const a = active;
  if (!a || a.rec.state !== 'paused') return;
  a.rec.resume();
  a.pausedTotal += performance.now() - a.pausedAt;
  a.pausedAt = 0;
  useStudio.setState({ status: 'recording' });
}

export async function stopRecording(name?: string): Promise<ClipMeta | null> {
  const a = active;
  if (!a) return null;
  if (a.pausedAt) resumeRecording();
  const durationMs = activeMs(a);
  useStudio.setState({ status: 'saving' });
  const blob = await new Promise<Blob>((resolve) => {
    a.rec.onstop = () => resolve(new Blob(a.chunks, { type: a.mime.split(';')[0] }));
    a.rec.stop();
  });
  getScene()?.game.events.off('postrender', a.draw);
  clearInterval(a.timer);
  active = null;
  if (a.mode === 'auto' && !previewing) stopDirector();
  const thumb = thumbnail(a.out);
  const s = useStudio.getState().settings;
  const when = new Date();
  const clipName = (name ?? '').trim() || (a.name ?? '').trim() || `${a.mode === 'surveillance' ? 'CCTV' : a.mode === 'auto' ? 'Director cut' : a.mode === 'streamcam' ? 'Head Doctor on camera' : 'Take'} · ${when.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
  let sessionId: string | undefined;
  if (a.session) {
    const data = a.session.end(clipName);
    if (data) {
      try {
        await library.saveSession(data);
        sessionId = data.id;
      } catch (e) {
        console.warn('Session not saved:', e);
      }
    }
  }
  const meta: ClipMeta = {
    id: newId(),
    name: clipName,
    createdAt: Date.now(),
    durationMs,
    width: a.out.width,
    height: a.out.height,
    aspect: s.aspect,
    mode: a.mode,
    mime: a.mime,
    ext: a.ext,
    size: blob.size,
    thumb,
    sessionId,
    replayOf: a.replayOf,
    experimentId: a.experimentId,
    runNumber: a.runNumber,
    simFrom: a.simFrom,
    simTo: frameBus.latest?.simMinutes ?? a.simFrom,
  };
  try {
    await library.saveClip(meta, blob);
  } catch (e) {
    useStudio.setState({ status: 'idle', error: `The clip was recorded but could not be saved: ${(e as Error).message}` });
    return meta;
  }
  await refreshLibrary();
  useStudio.setState({ status: 'idle', elapsedMs: 0 });
  useStore.getState().toast(`Saved “${clipName}” to the library`, 'ok');
  return meta;
}

function thumbnail(src: HTMLCanvasElement): string {
  const c = document.createElement('canvas');
  const w = 320;
  c.width = w;
  c.height = Math.round((w * src.height) / src.width);
  const x = c.getContext('2d')!;
  x.drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.78);
}

export function isRecording(): boolean {
  return !!active;
}

// ------------------------------------------------------------------ library

export async function refreshLibrary(): Promise<void> {
  const [clips, sessions] = await Promise.all([library.listClips(), library.listSessions()]);
  useStudio.setState({ clips, sessions });
}

// ------------------------------------------------------------------ session capture on its own

let standalone: SessionCapture | null = null;
export function startCapture(): void {
  if (standalone || replay) return;
  standalone = new SessionCapture();
  standalone.begin();
  useStudio.setState({ capturing: true });
}
export async function stopCapture(name?: string): Promise<void> {
  const c = standalone;
  standalone = null;
  useStudio.setState({ capturing: false });
  const data = c?.end((name ?? '').trim() || `Session · ${new Date().toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`);
  if (data) {
    await library.saveSession(data);
    await refreshLibrary();
    useStore.getState().toast('Session saved for replay', 'ok');
  }
}

// ------------------------------------------------------------------ replay

export async function loadReplay(id: string): Promise<boolean> {
  if (active) return false;
  const s = await library.getSession(id);
  if (!s) {
    useStudio.setState({ error: 'That session could not be found.' });
    return false;
  }
  replay?.stop();
  replay = new ReplayPlayer(s, (status) => useStudio.setState({ replay: status }));
  replay.start();
  return true;
}
export function replayControl(): ReplayPlayer | null {
  return replay;
}
export function exitReplay(): void {
  if (active) return;
  replay?.stop();
  replay = null;
  useStudio.setState({ replay: null });
}

// ------------------------------------------------------------------ automatic director

let director: CameraDirector | null = null;
let dirTimer = 0;
let previewing = false;
let seenIncidents = new Set<string>();

export function startDirector(preview = false): void {
  if (preview) previewing = true;
  if (director) return;
  director = new CameraDirector(Date.now() % 100000);
  // Incidents already logged are old news.
  seenIncidents = new Set(useStore.getState().incidents.map((i) => i.id));
  if (!useCamera.getState().active) useCamera.getState().enter();
  const tick = () => {
    const scene = getScene();
    const world = useStore.getState().world;
    if (!director || !scene || !world) return;
    const floor = world.facility.floors[0];
    const people = scene.characterPositions().map((p) => ({ id: p.id, x: p.x, y: p.y, roomId: areaAt(floor, Math.floor(p.x), Math.floor(p.y)), speaking: !!p.speech }));
    const source = replay ? replay.incidentsSoFar() : useStore.getState().incidents;
    const incidents = source.filter((i) => !seenIncidents.has(i.id)).map((i) => ({ id: i.id, roomId: i.roomId, severity: i.severity }));
    for (const i of incidents) seenIncidents.add(i.id);
    const p = presets();
    const shot = director.update({ now: performance.now() / 1000, people, incidents, presets: p.ids, broll: p.broll });
    if (!shot) return;
    const cam = useCamera.getState();
    if (shot.kind === 'preset') cam.play(shot.presetId);
    else cam.setTrack(shot.track, shot.ids);
    const label = shot.kind === 'preset' ? (p.list.find((x) => x.id === shot.presetId)?.name ?? shot.presetId) : `${shot.track} · ${shot.ids.map(displayName).join(' & ')}`;
    useStudio.setState({ lastCut: `${label} (${shot.reason})` });
  };
  tick();
  dirTimer = window.setInterval(tick, 250);
  useStudio.setState({ directing: true });
}

export function stopDirector(): void {
  previewing = false;
  clearInterval(dirTimer);
  director = null;
  useStudio.setState({ directing: false, lastCut: '' });
}

// ------------------------------------------------------------------ experiments

/**
 * Experiments with "record every run" start a recording when a run starts and stop it when the
 * run ends; the clip is linked to the run. The camera follows the experiment's setting.
 */
let expWatch: (() => void) | null = null;
let recordingFor: string | null = null;
export function watchExperiments(): void {
  if (expWatch) return;
  expWatch = useStore.subscribe((s, prev) => {
    if (s.world === prev.world || !s.world) return;
    for (const ex of s.world.experiments) {
      const was = prev.world?.experiments.find((e) => e.id === ex.id);
      const started = ex.status === 'running' && (!was || was.status !== 'running' && was.status !== 'paused' || was.runNumber !== ex.runNumber);
      if (started && ex.recording.autoRecord && !active && !replay) {
        const cam = useCamera.getState();
        if (ex.recording.camera === 'room' && ex.roomId) cam.play(`room:${ex.roomId}:establishing`);
        else if (ex.recording.camera === 'follow' && ex.participants[0]) cam.setTrack('follow', [ex.participants[0].characterId]);
        recordingFor = ex.id;
        void startRecording({ mode: ex.recording.camera === 'facility' ? 'auto' : 'manual', experimentId: ex.id, runNumber: ex.runNumber, name: `${ex.name} · run ${ex.runNumber}` });
      }
      const ended = was && (was.status === 'running' || was.status === 'paused') && ex.status !== 'running' && ex.status !== 'paused';
      if (ended && recordingFor === ex.id && active) {
        recordingFor = null;
        void stopRecording();
      }
    }
  });
}
