/**
 * Composes the streaming-camera frame: the room behind the chair (cached), the Head Doctor in his
 * hooded robe seated behind his desk (repainted each frame: he breathes and his face is TV static that
 * flares while he talks), the desk and boom mic in the foreground, a webcam look (vignette, a little grain) and the stream overlays: LIVE badge,
 * timer, camera name, clock, name plate and subtitles.
 *
 * The scene is painted small (shortest side 180 px) and scaled up with hard pixels.
 */
import { formatSimTime, type Character, type Facility, type ScenarioEventState } from '@institute/shared';
import { robePalette, streamRobeGrid, STREAM_ROBE_H, STREAM_ROBE_W } from '../game/art/doctorRobe';
import { hash } from '../game/art/palette';
import { PixelBuffer } from '../game/art/pixelBuffer';
import type { CamOptions, Speaking } from '../store/streamcam';
import { paintSet } from './set';

const MONO = '"IBM Plex Mono", ui-monospace, monospace';
const SANS = '"Barlow Condensed", "Oswald", system-ui, sans-serif';
export const BASE = 180;

/** Mouth shapes: closed, slightly open, open with teeth, rounded. */
export type Viseme = 0 | 1 | 2 | 3;

export interface CamFrameData {
  doctor: Character | null;
  facility: Facility;
  simMinutes: number;
  events: ScenarioEventState[];
  speaking: Speaking | null;
  options: CamOptions;
  /** Seconds since the stream (or the recording) began, for the timer. */
  liveSeconds: number;
  /** When recording, show REC rather than LIVE. */
  recording?: boolean;
  /** Draw the stream overlays (off when the Studio draws its own). */
  overlays?: boolean;
}

export function baseSize(aspect: number): { w: number; h: number } {
  return aspect >= 1 ? { w: Math.round(BASE * aspect), h: BASE } : { w: BASE, h: Math.round(BASE / aspect) };
}

/** Mouth shape for the character being said at the cursor. */
export function visemeAt(text: string, i: number): Viseme {
  const c = (text[i] ?? ' ').toLowerCase();
  if (!/[a-z0-9']/.test(c)) return 0;
  if ('mbp'.includes(c)) return 0;
  if ('ou'.includes(c)) return 3;
  if ('aei'.includes(c)) return 2;
  return 1;
}

/** Progress through the current line: characters revealed and whether his mouth is moving. */
export function speechState(s: Speaking | null, now: number, pace: number): { shown: number; talking: boolean; cursor: number } {
  if (!s) return { shown: 0, talking: false, cursor: -1 };
  const t = (now - s.startedAt) / 1000;
  const cursor = Math.floor(t * pace);
  return { shown: Math.min(s.text.length, cursor), talking: cursor < s.text.length, cursor };
}

export class StreamCamRenderer {
  private low = document.createElement('canvas');
  private setCanvas = document.createElement('canvas');
  private bustCanvas = document.createElement('canvas');
  private setKey = '';
  private bust: PixelBuffer | null = null;
  private grain = document.createElement('canvas');

  constructor() {
    this.grain.width = 96;
    this.grain.height = 96;
    const g = this.grain.getContext('2d')!;
    const img = g.createImageData(96, 96);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.floor(hash(i, 3, 11) * 255);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }

  render(ctx: CanvasRenderingContext2D, W: number, H: number, now: number, d: CamFrameData): void {
    const { w: bw, h: bh } = baseSize(W / H);
    const portrait = bh > bw;
    const hy = Math.round(portrait ? bh * 0.54 : bh * 0.43);
    const cx = Math.round(bw / 2);
    const minuteOfDay = ((d.simMinutes % 1440) + 1440) % 1440;
    const night = minuteOfDay < 6 * 60 || minuteOfDay >= 21 * 60;
    const blackout = d.events.some((e) => e.kind === 'blackout');
    const alarmOn = d.events.some((e) => e.kind === 'alarm' || e.kind === 'lockdown');
    const flicker = d.events.some((e) => e.kind === 'power-flicker') && hash(Math.floor(now / 90), 1, 5) > 0.75;
    const level = blackout ? 0.32 : flicker ? 0.55 : 1;

    // Background, cached until the size, layout or lighting changes.
    const key = `${bw}x${bh}:${night}:${level}:${d.facility.objects.length}`;
    if (key !== this.setKey) {
      this.setCanvas.width = bw;
      this.setCanvas.height = bh;
      paintSet(this.setCanvas.getContext('2d')!, d.facility, { W: bw, H: bh, horizon: portrait ? hy - 3 - Math.round(bh * 0.2) : hy - 3 }, { level, night });
      this.setKey = key;
    }
    if (this.low.width !== bw || this.low.height !== bh) {
      this.low.width = bw;
      this.low.height = bh;
    }
    const lc = this.low.getContext('2d')!;
    lc.imageSmoothingEnabled = false;
    lc.globalCompositeOperation = 'source-over';
    lc.drawImage(this.setCanvas, 0, 0);

    // The doctor.
    const t = now / 1000;
    const text = d.speaking?.text ?? '';
    const talking = speechState(d.speaking, now, d.options.pace).talking;
    if (!this.bust || this.bust.w !== bw || this.bust.h !== bh) {
      this.bust = new PixelBuffer(bw, bh);
      this.bustCanvas.width = bw;
      this.bustCanvas.height = bh;
    }
    this.bust.data.fill(0);
    // The Head Doctor sits behind his desk: the hooded robe at twice its own pixels, the face a
    // block of TV static. The desk hides the lower part of the robe.
    const deskY = hy + 40;
    if (d.doctor) {
      const bob = Math.round(Math.sin((t * Math.PI * 2) / 4.2) * 0.6);
      paintSeatedRobe(this.bust, d.doctor.appearance.clothingColor, cx, deskY - 88 + bob, Math.floor(now / 80), talking, blackout ? 0.55 : flicker ? 0.75 : 1);
      this.bust.flush(this.bustCanvas.getContext('2d')!);
      lc.drawImage(this.bustCanvas, 0, 0);
    } else {
      lc.fillStyle = 'rgba(0,0,0,0.5)';
      lc.fillRect(0, 0, bw, bh);
    }
    drawDesk(lc, bw, bh, cx, deskY, t);

    // Foreground: the boom mic beside his face.
    // Boom arm reaching in from the top right, a broadcast mic just off his chin.
    const mx = cx + 42;
    const my = hy + 25;
    lc.strokeStyle = '#30343e';
    lc.lineWidth = 3;
    lc.beginPath();
    lc.moveTo(bw + 6, portrait ? hy - 46 : -4);
    lc.lineTo(mx + 22, my - 22);
    lc.lineTo(mx + 6, my - 13);
    lc.stroke();
    lc.strokeStyle = '#4a4e5a';
    lc.lineWidth = 1;
    lc.beginPath();
    lc.moveTo(bw + 6, portrait ? hy - 47 : -5);
    lc.lineTo(mx + 22, my - 23);
    lc.stroke();
    lc.fillStyle = '#0e0f14';
    lc.fillRect(mx - 7, my - 14, 16, 30);
    lc.fillStyle = '#1c1e26';
    lc.fillRect(mx - 6, my - 13, 14, 28);
    lc.fillStyle = '#2a2e3a';
    for (let yy = my - 11; yy < my + 2; yy += 2) for (let xx = mx - 5; xx < mx + 7; xx += 2) lc.fillRect(xx + ((yy >> 1) & 1), yy, 1, 1);
    lc.fillStyle = '#3e4250';
    lc.fillRect(mx - 6, my - 13, 14, 1);
    lc.fillStyle = '#c8a24a';
    lc.fillRect(mx - 6, my + 4, 14, 2);
    lc.fillStyle = '#121318';
    lc.fillRect(mx - 3, my + 15, 8, 4);

    // Alarm wash over the room.
    if (alarmOn) {
      lc.globalCompositeOperation = 'source-atop';
      lc.fillStyle = `rgba(255,30,40,${0.12 + 0.1 * Math.sin(t * 5)})`;
      lc.fillRect(0, 0, bw, bh);
      lc.globalCompositeOperation = 'source-over';
    }

    // Scale up with hard pixels, then the webcam look.
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const s = Math.max(W / bw, H / bh);
    const dw = bw * s;
    const dh = bh * s;
    ctx.drawImage(this.low, (W - dw) / 2, (H - dh) / 2, dw, dh);
    ctx.globalAlpha = 0.045;
    ctx.globalCompositeOperation = 'overlay';
    const pat = ctx.createPattern(this.grain, 'repeat');
    if (pat) {
      const ox = Math.floor(hash(Math.floor(now / 50), 1) * 96);
      ctx.translate(-ox, -ox);
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, W + 96, H + 96);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    const vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.6);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    if (d.overlays !== false) drawStreamOverlays(ctx, W, H, now, d);
    else if (d.options.subtitles) drawSubtitle(ctx, W, H, now, d);
  }
}

const docName = (c: Character | null) => (c ? `${c.title ? c.title + ' ' : ''}${c.firstName} ${c.lastName}`.trim() : 'Head Doctor');

function drawStreamOverlays(ctx: CanvasRenderingContext2D, W: number, H: number, now: number, d: CamFrameData) {
  const u = (Math.min(W, H) / 1080) * (H > W ? 1.3 : 1);
  const pad = Math.round(44 * u);
  ctx.save();
  ctx.textBaseline = 'middle';
  if (d.options.hud) {
    // LIVE / REC pill and the running time.
    const label = d.recording ? 'REC' : 'LIVE';
    ctx.font = `700 ${Math.round(28 * u)}px ${SANS}`;
    const lw = ctx.measureText(label).width + 50 * u;
    const ph = 46 * u;
    ctx.fillStyle = d.recording ? '#c8242e' : '#e0242e';
    roundRect(ctx, pad, pad, lw, ph, 6 * u);
    ctx.fill();
    ctx.fillStyle = Math.floor(now / 600) % 2 ? 'rgba(255,255,255,0.45)' : '#fff';
    ctx.beginPath();
    ctx.arc(pad + 20 * u, pad + ph / 2, 7 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.fillText(label, pad + 34 * u, pad + ph / 2 + 1 * u);
    const secs = Math.max(0, Math.floor(d.liveSeconds));
    const tm = `${String(Math.floor(secs / 3600)).padStart(2, '0')}:${String(Math.floor((secs % 3600) / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
    ctx.font = `600 ${Math.round(24 * u)}px ${MONO}`;
    const tw = ctx.measureText(tm).width + 28 * u;
    ctx.fillStyle = 'rgba(8,9,12,0.62)';
    roundRect(ctx, pad + lw + 10 * u, pad, tw, ph, 6 * u);
    ctx.fill();
    ctx.fillStyle = '#ece4c8';
    ctx.fillText(tm, pad + lw + 24 * u, pad + ph / 2 + 1 * u);
    // Camera and clock, top right.
    ctx.textAlign = 'right';
    ctx.font = `600 ${Math.round(22 * u)}px ${MONO}`;
    ctx.fillStyle = 'rgba(236,228,200,0.85)';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 6 * u;
    ctx.fillText("CAM 01 · B3-04 DIRECTOR'S COMMAND", W - pad, pad + 14 * u);
    ctx.fillStyle = '#ffd27a';
    ctx.fillText(formatSimTime(d.simMinutes), W - pad, pad + 46 * u);
    ctx.shadowBlur = 0;
  }
  if (d.options.nameplate) {
    // Lower-third name plate.
    const name = docName(d.doctor).toUpperCase();
    const role = `${d.doctor?.occupation ?? 'Head Doctor'} · The Institute`.toUpperCase();
    ctx.textAlign = 'left';
    ctx.font = `700 ${Math.round(40 * u)}px ${SANS}`;
    const nw = ctx.measureText(name).width;
    ctx.font = `500 ${Math.round(20 * u)}px ${MONO}`;
    const rw = ctx.measureText(role).width;
    const bw = Math.max(nw, rw) + 64 * u;
    const x = pad;
    const y = H - 300 * u;
    ctx.fillStyle = 'rgba(10,11,16,0.78)';
    ctx.fillRect(x, y, bw, 92 * u);
    const grad = ctx.createLinearGradient(x, 0, x + bw, 0);
    grad.addColorStop(0, '#ff4ad5');
    grad.addColorStop(1, '#4ae0ff');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, 6 * u, 92 * u);
    ctx.fillRect(x, y + 92 * u, bw, 3 * u);
    ctx.fillStyle = '#f4f0e4';
    ctx.font = `700 ${Math.round(40 * u)}px ${SANS}`;
    ctx.fillText(name, x + 26 * u, y + 32 * u);
    ctx.fillStyle = '#c8a24a';
    ctx.font = `500 ${Math.round(20 * u)}px ${MONO}`;
    ctx.fillText(role, x + 26 * u, y + 68 * u);
  }
  ctx.restore();
  if (d.options.subtitles) drawSubtitle(ctx, W, H, now, d);
}

function drawSubtitle(ctx: CanvasRenderingContext2D, W: number, H: number, now: number, d: CamFrameData) {
  if (!d.speaking) return;
  const u = (Math.min(W, H) / 1080) * (H > W ? 1.3 : 1);
  const { shown } = speechState(d.speaking, now, d.options.pace);
  // Reveal whole words as he reaches them.
  const full = d.speaking.text;
  let cut = full.indexOf(' ', shown);
  if (cut < 0) cut = full.length;
  const text = full.slice(0, Math.max(shown, cut));
  if (!text.trim()) return;
  ctx.save();
  ctx.font = `600 ${Math.round(38 * u)}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const maxW = W * 0.82;
  const lines = wrap(ctx, text, maxW).slice(-2);
  const lh = 50 * u;
  const bottom = H - 58 * u;
  lines.forEach((ln, i) => {
    const y = bottom - (lines.length - 1 - i) * lh;
    const w = ctx.measureText(ln).width + 32 * u;
    ctx.fillStyle = 'rgba(6,7,10,0.72)';
    ctx.fillRect(W / 2 - w / 2, y - 38 * u, w, 50 * u);
    ctx.fillStyle = '#fbf7ea';
    ctx.fillText(ln, W / 2, y);
  });
  ctx.restore();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width > maxW && cur) {
      out.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Face pixels of the stream robe and how deep each one sits inside the face (for shading). */
let faceCache: { x: number; y: number; depth: number }[] | null = null;
function robeFace(): { x: number; y: number; depth: number }[] {
  if (faceCache) return faceCache;
  const g = streamRobeGrid();
  const isFace = (x: number, y: number) => g[y]?.[x] === 'f';
  const out: { x: number; y: number; depth: number }[] = [];
  for (let y = 0; y < STREAM_ROBE_H; y++)
    for (let x = 0; x < STREAM_ROBE_W; x++) {
      if (!isFace(x, y)) continue;
      let depth = 1;
      while (depth < 4 && isFace(x - depth, y) && isFace(x + depth, y) && isFace(x, y - depth) && isFace(x, y + depth)) depth++;
      out.push({ x, y, depth });
    }
  faceCache = out;
  return out;
}

const SNOW = [10, 26, 48, 74, 104, 140, 180, 226];

/**
 * The Head Doctor's hooded robe on camera, its pixels drawn 2x2, top-left at (cx - 40, top). The face
 * is TV static: grey snow, a bright bar rolling down and now and then a torn line. It flares while he
 * talks.
 */
export function paintSeatedRobe(buf: PixelBuffer, color: string | undefined, cx: number, top: number, frame: number, talking: boolean, light = 1): void {
  const pal = robePalette(color);
  const g = streamRobeGrid();
  const x0 = cx - STREAM_ROBE_W;
  const put = (x: number, y: number, c: [number, number, number]) => {
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) buf.set(x0 + x * 2 + i, top + y * 2 + j, c, light);
  };
  for (let y = 0; y < STREAM_ROBE_H; y++)
    for (let x = 0; x < STREAM_ROBE_W; x++) {
      const k = g[y][x];
      if (k !== '.' && k !== 'f') put(x, y, pal[k]);
    }
  const face = robeFace();
  if (!face.length) return;
  const fy0 = face[0].y;
  const fy1 = face[face.length - 1].y;
  const band = fy0 + ((frame * 3) % (fy1 - fy0 + 6)) - 3;
  const tear = hash(frame, 7, 3) < (talking ? 0.7 : 0.4) ? fy0 + Math.floor(hash(frame, 8, 5) * (fy1 - fy0)) : -1;
  const shift = hash(frame, 9, 2) < 0.5 ? 1 : 2;
  for (const p of face) {
    let v = SNOW[Math.floor(hash(frame * 131 + p.x, p.y, 17) * SNOW.length)];
    if (Math.abs(p.y - band) <= 1) v = Math.min(255, v + 70);
    if (p.y === tear) v = ((p.x + shift + frame) >> 1) & 1 ? 235 : 20;
    if (talking) v = Math.min(255, v + 24);
    v = Math.round(v * Math.min(1, 0.45 + p.depth * 0.22));
    put(p.x, p.y, [v, v, Math.min(255, v + 10)]);
  }
}

/** His desk across the frame: the top seen from a little above, a keyboard, a mug and a notebook,
 * the LED strip along the front edge, then the dark front panel. */
function drawDesk(lc: CanvasRenderingContext2D, bw: number, bh: number, cx: number, deskY: number, t: number): void {
  lc.fillStyle = '#2b2f3b';
  lc.fillRect(0, deskY, bw, 11);
  lc.fillStyle = '#3d4352';
  lc.fillRect(0, deskY, bw, 1);
  lc.fillStyle = '#252833';
  lc.fillRect(0, deskY + 6, bw, 5);
  lc.fillStyle = '#121419';
  lc.fillRect(cx - 34, deskY + 3, 46, 6);
  lc.fillStyle = '#2a2e3a';
  for (let i = 0; i < 11; i++) {
    lc.fillRect(cx - 32 + i * 4, deskY + 4, 3, 1);
    lc.fillRect(cx - 31 + i * 4, deskY + 6, 3, 1);
  }
  lc.fillStyle = '#d9d4c8';
  lc.fillRect(cx - 70, deskY - 4, 7, 9);
  lc.fillStyle = '#b9b3a6';
  lc.fillRect(cx - 64, deskY - 4, 1, 9);
  lc.fillRect(cx - 62, deskY - 2, 2, 4);
  lc.fillStyle = '#3a1c24';
  lc.fillRect(cx + 24, deskY + 2, 16, 7);
  lc.fillStyle = '#d8b44a';
  lc.fillRect(cx + 26, deskY + 3, 1, 5);
  for (let x = 0; x < bw; x++) {
    const k = (x / bw + t * 0.05) % 1;
    lc.fillStyle = k < 0.25 ? '#ff4ad5' : k < 0.5 ? '#b05aff' : k < 0.75 ? '#5a8aff' : '#4ae0ff';
    lc.fillRect(x, deskY + 11, 1, 1);
  }
  lc.fillStyle = '#15161c';
  lc.fillRect(0, deskY + 12, bw, bh - deskY - 12);
  lc.fillStyle = '#1b1d25';
  for (let x = 20; x < bw; x += 64) lc.fillRect(x, deskY + 14, 1, bh - deskY - 14);
}
