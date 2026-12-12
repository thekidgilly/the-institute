/**
 * Art preview for THE INSTITUTE. Runs the real simulation engine and local brain, and draws the
 * facility with the same procedural art and lighting modules the Phaser scene uses, composited
 * with Canvas 2D plus the same cinematic WebGL shader. Used for screenshots and as a shareable
 * look-dev page. Not part of the app.
 */
import { LocalBrain } from '@institute/ai/local';
import { createSeedWorld, SITE, type CharacterFrame, type RenderFrame, type WorldState } from '@institute/shared';
import { Simulation } from '@institute/sim';
import * as PORTRAIT from '../../apps/web/src/game/art/characterArt';
import { drawCharacterSheet, FACINGS, FRAMES_PER_FACING, SPRITE_H, SPRITE_W } from '../../apps/web/src/game/art/characterArt';
import { CINEMATIC_FRAG } from '../../apps/web/src/game/art/cinematicShader';
import { OBJECT_HEADROOM, paintDoorPanel, paintFloorLayers, paintLight, paintObjectLayers, T } from '../../apps/web/src/game/art/facilityArt';
import { FacilityLighting, LIGHTMAP_SCALE } from '../../apps/web/src/game/art/lighting';
import { numToHex } from '../../apps/web/src/game/art/palette';
import { paintSiteLayers } from '../../apps/web/src/game/art/siteArt';

const world: WorldState = createSeedWorld();
const brain = new LocalBrain(world.settings.seed);
const sim = new Simulation(world, { brain, fallback: brain, maxIncidents: 500 });
const facility = world.facility;
const floor = facility.floors[0];
const W = SITE.bounds.w * T;
const H = SITE.bounds.h * T;
/** Grid origin inside the site canvas (px). */
const GX = -SITE.bounds.x * T;
const GY = -SITE.bounds.y * T;
const t0 = performance.now();
const site = paintSiteLayers(facility, floor);
const layers = paintFloorLayers(facility, floor);
(window as unknown as { paintMs: number }).paintMs = performance.now() - t0;
const outdoorRooms = new Set(facility.rooms.filter((r) => r.outdoor).map((r) => r.id));
const lighting = new FacilityLighting(facility, floor);
const glowBrush = paintLight(128);
const tintCache = new Map<number, HTMLCanvasElement>();
function tinted(color: number) {
  let c = tintCache.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    x.drawImage(glowBrush, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = numToHex(color);
    x.fillRect(0, 0, 128, 128);
    tintCache.set(color, c);
  }
  return c;
}
const sheets = new Map<string, HTMLCanvasElement>();
function sheet(id: string) {
  let s = sheets.get(id);
  if (!s) {
    const c = sim.world.characters.find((x) => x.id === id)!;
    s = drawCharacterSheet(c.appearance, c.kind);
    sheets.set(id, s);
  }
  return s;
}
const doorTex = new Map<string, HTMLCanvasElement>();

const worldCanvas = document.createElement('canvas');
worldCanvas.width = W;
worldCanvas.height = H;
const wctx = worldCanvas.getContext('2d')!;
wctx.imageSmoothingEnabled = false;

const screen = document.getElementById('screen') as HTMLCanvasElement;


interface Cam { x: number; y: number; zoom: number }
const cam: Cam = { x: W / 2, y: H / 2, zoom: 1 };
let frame: RenderFrame = sim.frame(1);
let prev: RenderFrame = frame;
let lastTick = performance.now();
let fx = true;
let simOverride: number | null = null;

function drawWorld(time: number, alpha: number) {
  const ctx = wctx;
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(site.base, 0, 0);
  ctx.setTransform(1, 0, 0, 1, GX, GY);
  ctx.drawImage(layers.base, 0, 0);
  type D = { depth: number; draw: () => void };
  const list: D[] = [];
  for (const o of facility.objects) {
    const l = paintObjectLayers(o);
    const flat = o.type === 'rug' || o.type === 'drain';
    list.push({ depth: flat ? 1 : 10 + (o.y + o.h) * T - 2, draw: () => ctx.drawImage(l.base, o.x * T, o.y * T - OBJECT_HEADROOM) });
  }
  const prevById = new Map(prev.characters.map((c) => [c.id, c]));
  for (const cf of frame.characters) {
    const p = prevById.get(cf.id) ?? cf;
    const far = Math.abs(p.x - cf.x) > 3 || Math.abs(p.y - cf.y) > 3;
    const x = (far ? cf.x : p.x + (cf.x - p.x) * alpha) * T + 8;
    const y = (far ? cf.y : p.y + (cf.y - p.y) * alpha) * T + 14;
    list.push({ depth: 10 + y, draw: () => drawChar(ctx, cf, Math.round(x), Math.round(y), time) });
  }
  list.sort((a, b) => a.depth - b.depth);
  for (const d of list) d.draw();
  // Doors
  for (const d of facility.doors) {
    const vertical = d.orientation === 'vertical';
    const key = d.kind + vertical;
    let tex = doorTex.get(key);
    if (!tex) doorTex.set(key, (tex = paintDoorPanel(d.kind, vertical)));
    const open = frame.doors[d.id] ?? 0;
    const xs = d.tiles.map((t) => t.x);
    const ys = d.tiles.map((t) => t.y);
    const x0 = Math.min(...xs) * T;
    const y0 = Math.min(...ys) * T;
    const x1 = (Math.max(...xs) + 1) * T;
    const y1 = (Math.max(...ys) + 1) * T;
    const s = 1 - open * 0.92;
    if (vertical) {
      const half = ((y1 - y0) / 2) * s;
      const cx = (x0 + x1) / 2 - 3;
      ctx.drawImage(tex, cx, y0, 6, half);
      ctx.drawImage(tex, cx, y1 - half, 6, half);
    } else {
      const half = ((x1 - x0) / 2) * s;
      ctx.drawImage(tex, x0, y0 - 4, half, T + 4);
      ctx.drawImage(tex, x1 - half, y0 - 4, half, T + 4);
    }
    const locked = frame.lockedDoors.includes(d.id);
    ctx.fillStyle = locked ? '#ff4a3a' : '#7dffb0';
    ctx.fillRect(vertical ? (x0 + x1) / 2 - 2 : (x0 + x1) / 2 - 3, vertical ? y0 - 3 : y0 - 6, vertical ? 4 : 6, 2);
  }
  // Lighting
  lighting.paint({ time, simMinutes: simOverride ?? frame.simMinutes, events: frame.events, doors: frame.doors });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(lighting.canvas, 0, 0, lighting.canvas.width * LIGHTMAP_SCALE, lighting.canvas.height * LIGHTMAP_SCALE);
  ctx.imageSmoothingEnabled = false;
  ctx.globalCompositeOperation = 'lighter';
  const nightA = Math.max(0, Math.min(1, (1 - lighting.mood.daylight - 0.25) / 0.45));
  ctx.globalAlpha = nightA * 0.9;
  ctx.drawImage(site.night, 0, 0);
  ctx.setTransform(1, 0, 0, 1, GX, GY);
  ctx.drawImage(layers.night, 0, 0);
  ctx.globalAlpha = lighting.mood.blackout ? 0.25 : 0.9;
  ctx.drawImage(layers.emissive, 0, 0);
  for (const o of facility.objects) {
    const l = paintObjectLayers(o);
    ctx.globalAlpha = outdoorRooms.has(o.roomId) ? nightA * 0.85 : lighting.mood.blackout ? 0.5 : 0.85;
    if (l.emissive) ctx.drawImage(l.emissive, o.x * T, o.y * T - OBJECT_HEADROOM);
  }
  ctx.imageSmoothingEnabled = true;
  lighting.sources.forEach((l, i) => {
    const k = lighting.level[i];
    if (k < 0.02) return;
    const r = l.radius * T * (l.kind === 'object' ? 1.4 : 1.1);
    ctx.globalAlpha = Math.min(1, (l.kind === 'object' || l.kind === 'fixture' ? 0.28 : l.kind === 'site' ? 0.16 : 0.08) * l.intensity * k);
    ctx.drawImage(tinted(l.color), (l.x) * T - r, (l.y) * T - r, r * 2, r * 2);
  });
  for (const g of lighting.emergencyGlows(time)) {
    const r = g.radius * T * 1.2;
    ctx.globalAlpha = 0.35 * g.alpha;
    ctx.drawImage(tinted(0xff3b2f), g.x * T - r, g.y * T - r, r * 2, r * 2);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function drawChar(ctx: CanvasRenderingContext2D, cf: CharacterFrame, x: number, y: number, time: number) {
  const s = sheet(cf.id);
  const row = FACINGS.indexOf(cf.facing);
  const moving = cf.moving && cf.autonomy !== 'frozen';
  const col = moving ? 1 + (Math.floor(time / 160) % 2) : 0;
  const bob = moving && col === 1 ? -1 : 0;
  ctx.drawImage(s, col * SPRITE_W, row * SPRITE_H, SPRITE_W, SPRITE_H, x - 8, y - 22 + bob, SPRITE_W, SPRITE_H);
}

// ---------------------------------------------------------------- screen + post

let gl: WebGLRenderingContext | null = null;
let prog: WebGLProgram | null = null;
let texGL: WebGLTexture | null = null;
const offscreen = document.createElement('canvas');
const octx = offscreen.getContext('2d')!;

function setupGL() {
  gl = screen.getContext('webgl', { preserveDrawingBuffer: true });
  if (!gl) return;
  const vs = `attribute vec2 p; varying vec2 outTexCoord; void main(){ outTexCoord = vec2(p.x*0.5+0.5, 0.5-p.y*0.5); gl_Position = vec4(p,0.,1.); }`;
  const mk = (type: number, src: string) => {
    const s = gl!.createShader(type)!;
    gl!.shaderSource(s, src);
    gl!.compileShader(s);
    if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) throw new Error(gl!.getShaderInfoLog(s) ?? 'shader');
    return s;
  };
  prog = gl.createProgram()!;
  gl.attachShader(prog, mk(gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, mk(gl.FRAGMENT_SHADER, CINEMATIC_FRAG));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  texGL = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texGL);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

function labels(ctx: CanvasRenderingContext2D) {
  const z = cam.zoom;
  ctx.textBaseline = 'top';
  if (z < 0.8) return;
  for (const r of facility.rooms) {
    const sx = (r.bounds.x * T + GX - cam.x) * z + offscreen.width / 2 + 4;
    const sy = (r.bounds.y * T + GY - cam.y) * z + offscreen.height / 2 + 4;
    ctx.font = `600 ${Math.max(9, Math.round(4.2 * z))}px "IBM Plex Mono", monospace`;
    const code = r.code;
    ctx.font = `700 ${Math.max(10, Math.round(5 * z))}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    const name = r.name.toUpperCase();
    const wName = ctx.measureText(name).width;
    ctx.font = `500 ${Math.max(8, Math.round(3.6 * z))}px "IBM Plex Mono", monospace`;
    const wCode = ctx.measureText(code).width;
    const h = Math.max(14, Math.round(7.5 * z));
    const w = wCode + wName + 22;
    ctx.fillStyle = 'rgba(10,11,9,0.72)';
    ctx.fillRect(sx, sy, w, h);
    ctx.fillStyle = '#e6a93c';
    ctx.fillRect(sx, sy, 2, h);
    ctx.fillStyle = '#b88a3e';
    ctx.fillText(code, sx + 7, sy + h * 0.24);
    ctx.font = `700 ${Math.max(10, Math.round(5 * z))}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    ctx.fillStyle = '#ece4c8';
    ctx.fillText(name, sx + 13 + wCode, sy + h * 0.14);
  }
}

function render(time: number) {
  const now = performance.now();
  const alpha = Math.min(1, (now - lastTick) / 100);
  drawWorld(time, alpha);
  const cw = screen.width;
  const ch = screen.height;
  if (offscreen.width !== cw || offscreen.height !== ch) {
    offscreen.width = cw;
    offscreen.height = ch;
  }
  octx.imageSmoothingEnabled = false;
  octx.fillStyle = '#060708';
  octx.fillRect(0, 0, cw, ch);
  const z = cam.zoom;
  octx.drawImage(worldCanvas, cw / 2 - cam.x * z, ch / 2 - cam.y * z, W * z, H * z);
  labels(octx);
  if (gl && prog) {
    gl.viewport(0, 0, cw, ch);
    gl.bindTexture(gl.TEXTURE_2D, texGL);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, offscreen);
    gl.uniform2f(gl.getUniformLocation(prog, 'uResolution'), cw, ch);
    gl.uniform1f(gl.getUniformLocation(prog, 'uTime'), time / 1000);
    gl.uniform1f(gl.getUniformLocation(prog, 'uStrength'), fx ? 1 : 0);
    gl.uniform1f(gl.getUniformLocation(prog, 'uAlarm'), lighting.mood.alarm ? 0.5 + 0.5 * Math.sin(time / 160) : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

function step(n = 1) {
  for (let i = 0; i < n; i++) sim.tick();
  prev = frame;
  frame = sim.frame(1);
  lastTick = performance.now();
}

function fit(all = false) {
  const w = all ? W : floor.width * T;
  const h = all ? H : floor.height * T;
  cam.zoom = all ? Math.max(screen.width / w, screen.height / h) : Math.min(screen.width / w, screen.height / h);
  cam.x = all ? W / 2 : GX + w / 2;
  cam.y = all ? H / 2 : GY + h / 2;
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  screen.width = Math.floor(screen.clientWidth * dpr);
  screen.height = Math.floor(screen.clientHeight * dpr);
}

declare global {
  interface Window {
    shot: (o: { ticks?: number; zoom?: number; x?: number; y?: number; event?: string; minutes?: number; fx?: boolean; t?: number; hour?: number; all?: boolean; follow?: number }) => void;
    live: () => void;
    ready: boolean;
  }
}

window.shot = (o) => {
  resize();
  if (o.minutes) for (let m = o.minutes; m > 0; m -= 60) sim.apply({ type: 'advanceTime', minutes: Math.min(60, m) });
  if (o.event) sim.apply({ type: 'triggerEvent', kind: o.event as never, durationMin: 600 });
  step(o.ticks ?? 1);
  fx = o.fx ?? true;
  simOverride = o.hour !== undefined ? o.hour * 60 : null;
  const fo = o.follow;
  if (fo !== undefined) {
    const c = frame.characters[fo];
    cam.zoom = o.zoom ?? 4;
    cam.x = c.x * T + 8 + GX;
    cam.y = c.y * T + 8 + GY;
  } else if (o.zoom) {
    cam.zoom = o.zoom;
    cam.x = (o.x ?? floor.width / 2) * T + GX;
    cam.y = (o.y ?? floor.height / 2) * T + GY;
  } else fit((o as { all?: boolean }).all);
  lastTick = performance.now() - 1000;
  render(o.t ?? 5000);
};

window.live = () => {
  resize();
  fit();
  window.addEventListener('resize', () => resize());
  let acc = 0;
  let last = performance.now();
  sim.world.settings.paused = false;
  const loop = (t: number) => {
    acc += t - last;
    last = t;
    let n = 0;
    while (acc >= 100 && n < 5) {
      step(1);
      acc -= 100;
      n++;
    }
    if (acc > 500) acc = 0;
    render(t);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  // Pan and zoom (mouse, wheel, touch, pinch).
  const pts = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  screen.addEventListener('pointerdown', (e) => {
    screen.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  screen.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    const dpr = screen.width / screen.clientWidth;
    if (pts.size === 1) {
      cam.x -= ((e.clientX - p.x) * dpr) / cam.zoom;
      cam.y -= ((e.clientY - p.y) * dpr) / cam.zoom;
    } else if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d0 = Math.hypot(a.x - b.x, a.y - b.y);
      p.x = e.clientX;
      p.y = e.clientY;
      const [c, d] = [...pts.values()];
      const d1 = Math.hypot(c.x - d.x, c.y - d.y);
      if (pinch && d0 > 0) cam.zoom = Math.min(8, Math.max(0.15, cam.zoom * (d1 / d0)));
      pinch = 1;
      return;
    }
    p.x = e.clientX;
    p.y = e.clientY;
  });
  const up = (e: PointerEvent) => {
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = 0;
  };
  screen.addEventListener('pointerup', up);
  screen.addEventListener('pointercancel', up);
  screen.addEventListener('wheel', (e) => {
    e.preventDefault();
    cam.zoom = Math.min(8, Math.max(0.15, cam.zoom * (e.deltaY > 0 ? 0.88 : 1.14)));
  }, { passive: false });
  document.querySelectorAll<HTMLButtonElement>('[data-ev]').forEach((b) =>
    b.addEventListener('click', () => {
      const ev = b.dataset.ev!;
      if (ev === 'clear') sim.apply({ type: 'clearEvents' });
      else if (ev === 'fx') fx = !fx;
      else if (ev === 'night') sim.apply({ type: 'advanceTime', minutes: 60 * 6 });
      else if (ev === 'fit') fit();
      else if (ev === 'aerial') {
        // Whole property in view, whatever the screen shape.
        cam.zoom = Math.min(screen.width / W, screen.height / H);
        cam.x = W / 2;
        cam.y = H / 2;
      }
      else if (ev === 'zoom') { cam.zoom = 3.2; const c = sim.world.characters[1]; cam.x = c.position.x * T + GX; cam.y = c.position.y * T + GY; }
      else sim.apply({ type: 'triggerEvent', kind: ev as never, durationMin: 90 });
    }),
  );
};

setupGL();
window.ready = true;

(window as unknown as { sheets: () => void }).sheets = () => {
  const { drawPortrait } = PORTRAIT;
  const cs = sim.world.characters;
  const sc = 6;
  screen.width = 1400;
  screen.height = 860;
  const out = document.createElement('canvas');
  out.width = 1400;
  out.height = 860;
  const o = out.getContext('2d')!;
  o.imageSmoothingEnabled = false;
  o.fillStyle = '#3a3c36';
  o.fillRect(0, 0, 1400, 860);
  cs.forEach((c, i) => {
    const s = sheet(c.id);
    const x = 10 + (i % 4) * 345;
    const y = 10 + Math.floor(i / 4) * 430;
    o.drawImage(s, 0, 0, s.width, s.height, x, y, (s.width * sc) / 1.5, (s.height * sc) / 1.5);
    o.drawImage(drawPortrait(c.appearance, c.kind, 6), x + 200, y);
  });
  octx.canvas.width = 1400; octx.canvas.height = 860;
  octx.drawImage(out, 0, 0);
  if (gl && prog) {
    gl.viewport(0, 0, 1400, 860);
    gl.bindTexture(gl.TEXTURE_2D, texGL);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, offscreen);
    gl.uniform2f(gl.getUniformLocation(prog, 'uResolution'), 1400, 860);
    gl.uniform1f(gl.getUniformLocation(prog, 'uStrength'), 0);
    gl.uniform1f(gl.getUniformLocation(prog, 'uAlarm'), 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
};
