/**
 * The room behind the Head Doctor, seen from the webcam on his streaming desk. The camera sits
 * on top of his monitors at the north side of the Director's Command and looks south, so the
 * frame shows what is really behind his chair: the lounge (sectional, coffee table, rug, lamps),
 * the bar, the ceiling panels and the glass gallery over the Training Hall. It is built from the
 * facility layout, so moving furniture in the layout moves it here too.
 *
 * Projection: x runs east, y south, z up (tiles). Facing south, east is on the left of the frame.
 */
import type { Facility, FacilityObject } from '@institute/shared';
import { shade } from '../game/art/palette';

export interface SetView {
  W: number;
  H: number;
  /** Eye line in frame pixels (the horizon). */
  horizon: number;
}

interface Cam {
  x: number;
  y: number;
  z: number;
  f: number;
  cx: number;
  hz: number;
}

const ROOM_H = 2.8;
const NEAR = 0.35;

export interface SetLight {
  /** 0..1 overall level (blackout drops it). */
  level: number;
  night: boolean;
}

export function paintSet(ctx: CanvasRenderingContext2D, facility: Facility, view: SetView, light: SetLight): void {
  const room = facility.rooms.find((r) => r.id === 'command');
  const b = room?.bounds ?? { x: 55, y: 2, w: 18, h: 9 };
  const desk = facility.objects.find((o) => o.roomId === 'command' && o.type === 'stream-desk');
  const camX = desk ? desk.x + desk.w / 2 : b.x + b.w / 2;
  const camY = desk ? desk.y + 0.4 : b.y + 2;
  const { W, H } = view;
  const cam: Cam = { x: camX, y: camY, z: 1.3, f: Math.min(W, H) * 0.78, cx: W / 2, hz: view.horizon };
  const P = (x: number, y: number, z: number): [number, number] => {
    const dz = Math.max(NEAR, y - cam.y);
    return [cam.cx + ((cam.x - x) * cam.f) / dz, cam.hz - ((z - cam.z) * cam.f) / dz];
  };
  const poly = (pts: [number, number][], fill: string | CanvasGradient) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  /** Quad on a plane of constant y (facing the camera). */
  const front = (x0: number, x1: number, y: number, z0: number, z1: number, fill: string | CanvasGradient) => poly([P(x0, y, z0), P(x1, y, z0), P(x1, y, z1), P(x0, y, z1)], fill);
  const flat = (x0: number, x1: number, y0: number, y1: number, z: number, fill: string) => poly([P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], fill);
  const side = (x: number, y0: number, y1: number, z0: number, z1: number, fill: string) => poly([P(x, y0, z0), P(x, y1, z0), P(x, y1, z1), P(x, y0, z1)], fill);
  /** A box: the faces the camera can see, far ones first. */
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: { top: string; front: string; side?: string }) => {
    const sideC = c.side ?? shade(c.front, -0.2);
    if (cam.x > x1) side(x1, y0, y1, z0, z1, sideC);
    if (cam.x < x0) side(x0, y0, y1, z0, z1, sideC);
    if (z1 < cam.z) flat(x0, x1, y0, y1, z1, c.top);
    else if (z0 > cam.z) flat(x0, x1, y0, y1, z0, shade(c.front, -0.3));
    front(x0, x1, y0, z0, z1, c.front);
  };

  const wallY = b.y + b.h;
  const west = b.x;
  const east = b.x + b.w;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  // Ceiling and floor fill the frame; the walls go over them.
  ctx.fillStyle = '#16181d';
  ctx.fillRect(0, 0, W, H);
  flat(west, east, camY + NEAR, wallY, ROOM_H, '#1b1e24');
  for (let y = Math.ceil(camY + 1); y < wallY; y++) {
    const [ax, ay] = P(west, y, ROOM_H);
    const [bx2, by2] = P(east, y, ROOM_H);
    ctx.strokeStyle = '#121418';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx2, by2);
    ctx.stroke();
  }
  // Recessed light panels.
  for (const [lx, ly] of [
    [b.x + 3, b.y + 5.2],
    [b.x + 9, b.y + 5.2],
    [b.x + 15, b.y + 5.2],
    [b.x + 3, b.y + 7.8],
    [b.x + 9, b.y + 7.8],
    [b.x + 15, b.y + 7.8],
  ])
    flat(lx - 0.9, lx + 0.9, ly - 0.35, ly + 0.35, ROOM_H - 0.01, light.night ? '#c8a878' : '#f4ead0');

  // Floor with tile seams.
  flat(west, east, camY + NEAR, wallY, 0, '#22282a');
  ctx.strokeStyle = '#1a1e20';
  for (let y = Math.ceil(camY + 1); y < wallY; y++) {
    const [ax, ay] = P(west, y, 0);
    const [bx2, by2] = P(east, y, 0);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx2, by2);
    ctx.stroke();
  }
  for (let x = west; x <= east; x++) {
    const [ax, ay] = P(x, camY + 1, 0);
    const [bx2, by2] = P(x, wallY, 0);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx2, by2);
    ctx.stroke();
  }

  // South wall: concrete skirting, a run of gallery glass over the Training Hall, a top band.
  front(west, east, wallY, 0, ROOM_H, '#3a3f42');
  front(west, east, wallY, 0, 0.32, '#2c3134');
  const g0 = 0.42;
  const g1 = 2.25;
  // The hall beyond the glass: dark, with the cyan training grid falling away below.
  const [, gTop] = P(0, wallY, g1);
  const [, gBot] = P(0, wallY, g0);
  const hall = ctx.createLinearGradient(0, gTop, 0, gBot);
  hall.addColorStop(0, '#0c1424');
  hall.addColorStop(0.55, '#10203a');
  hall.addColorStop(1, '#1a3a5a');
  front(west + 0.2, east - 0.2, wallY, g0, g1, hall);
  ctx.save();
  ctx.beginPath();
  {
    const pts = [P(west + 0.2, wallY, g0), P(east - 0.2, wallY, g0), P(east - 0.2, wallY, g1), P(west + 0.2, wallY, g1)];
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }
  ctx.clip();
  const [lx0] = P(east, wallY, 0);
  const [lx1] = P(west, wallY, 0);
  const span = gBot - gTop;
  ctx.strokeStyle = 'rgba(80,220,255,0.55)';
  for (let i = 1; i < 7; i++) {
    const y = gBot - span * 0.5 * Math.pow(i / 7, 1.6);
    ctx.beginPath();
    ctx.moveTo(lx0, y);
    ctx.lineTo(lx1, y);
    ctx.stroke();
  }
  const vp = (lx0 + lx1) / 2;
  for (let i = -8; i <= 8; i++) {
    ctx.beginPath();
    ctx.moveTo(vp + i * 6, gBot - span * 0.5);
    ctx.lineTo(vp + i * 26, gBot + 2);
    ctx.stroke();
  }
  // Targets and a striped training block down in the hall.
  for (const [fx, fy, r] of [
    [0.22, 0.82, 3],
    [0.68, 0.74, 2.4],
    [0.86, 0.88, 3.2],
  ]) {
    const x = lx0 + (lx1 - lx0) * fx;
    const y = gTop + span * fy;
    for (const [rr, c] of [
      [r, '#c8392b'],
      [r * 0.66, '#e8e4d8'],
      [r * 0.33, '#c8392b'],
    ] as [number, string][]) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.6, rr), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#c89a2a';
  ctx.fillRect(lx0 + (lx1 - lx0) * 0.42, gTop + span * 0.86, Math.max(3, (lx1 - lx0) * 0.06), Math.max(2, span * 0.08));
  // Reflections on the glass.
  ctx.fillStyle = 'rgba(200,230,255,0.06)';
  for (let i = 0; i < 6; i++) {
    const x = lx0 + (lx1 - lx0) * (0.08 + i * 0.17);
    ctx.beginPath();
    ctx.moveTo(x, gTop);
    ctx.lineTo(x + span * 0.35, gTop);
    ctx.lineTo(x + span * 0.05, gBot);
    ctx.lineTo(x - span * 0.3, gBot);
    ctx.fill();
  }
  ctx.restore();
  // Mullions and the sill.
  for (let x = west + 0.2; x <= east - 0.1; x += 1.6) front(x - 0.06, x + 0.06, wallY - 0.01, g0, g1, '#2a2e30');
  front(west, east, wallY - 0.02, g0 - 0.06, g0, '#4a5054');
  front(west, east, wallY - 0.02, g1, g1 + 0.06, '#4a5054');
  // Warm strip light under the top band and a small security camera in the corner.
  front(west + 0.5, east - 0.5, wallY - 0.03, g1 + 0.12, g1 + 0.16, light.night ? '#c89a5a' : '#ffe0a8');
  box(east - 1.4, east - 1.1, wallY - 0.35, wallY - 0.05, 2.45, 2.6, { top: '#c8c8c0', front: '#9a9a90' });

  // Furniture behind the chair, far to near.
  const objs = facility.objects
    .filter((o) => o.roomId === 'command' && o.y >= (desk ? desk.y + desk.h + 1 : b.y + 4))
    .sort((a, c) => c.y + c.h - (a.y + a.h) || c.y - a.y);
  // Rugs first: they lie under everything.
  for (const o of objs) if (o.type === 'rug') paintRug(o);
  for (const o of objs) if (o.type !== 'rug' && o.type !== 'gaming-chair') paintObject(o);

  // Lighting: the room sits a stop darker than the doctor, so he stands out.
  ctx.globalCompositeOperation = 'multiply';
  const k = Math.round(255 * Math.max(0.12, Math.min(1, light.level * (light.night ? 0.62 : 0.78))));
  ctx.fillStyle = `rgb(${k},${k},${Math.min(255, k + 10)})`;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';
  // Lamp pools and the bar fridge glow.
  for (const o of objs) {
    const [x, y] = o.type === 'floor-lamp' ? P(o.x + 0.5, o.y + 0.5, 1.9) : o.type === 'mini-bar' ? P(o.x + o.w - 0.45, o.y, 0.5) : [NaN, NaN];
    if (Number.isNaN(x)) continue;
    const r = o.type === 'floor-lamp' ? H * 0.22 : H * 0.1;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const col = o.type === 'floor-lamp' ? '255,190,110' : '120,220,255';
    g.addColorStop(0, `rgba(${col},${0.32 * light.level})`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();

  function paintRug(o: FacilityObject) {
    const c = ['#6a2a24', '#2e4a5a', '#5a4a2a'][(o.variant ?? 0) % 3];
    flat(o.x, o.x + o.w, o.y, o.y + o.h, 0.01, shade(c, -0.25));
    flat(o.x + 0.15, o.x + o.w - 0.15, o.y + 0.15, o.y + o.h - 0.15, 0.012, c);
    flat(o.x + 0.4, o.x + o.w - 0.4, o.y + 0.4, o.y + o.h - 0.4, 0.014, shade(c, 0.1));
  }

  function paintObject(o: FacilityObject) {
    const x0 = o.x;
    const x1 = o.x + o.w;
    const y0 = o.y;
    const y1 = o.y + o.h;
    switch (o.type) {
      case 'sectional': {
        const c = '#3a3f4c';
        // Backrest along the wall, then the west return, seats and cushions facing the camera.
        box(x0 + 0.05, x1 - 0.05, y1 - 0.32, y1 - 0.05, 0, 1.05, { top: shade(c, 0.22), front: shade(c, 0.05) });
        box(x0 + 0.05, x0 + 0.32, y0 + 0.05, y1 - 0.32, 0, 1.05, { top: shade(c, 0.22), front: shade(c, 0.05) });
        box(x0 + 0.05, x1 - 0.05, y1 - 0.95, y1 - 0.32, 0, 0.5, { top: shade(c, 0.14), front: shade(c, -0.1) });
        box(x0 + 0.05, x0 + 1, y0 + 0.05, y1 - 0.95, 0, 0.5, { top: shade(c, 0.14), front: shade(c, -0.1) });
        box(x1 - 0.3, x1 - 0.05, y1 - 0.95, y1 - 0.3, 0, 0.75, { top: shade(c, 0.2), front: c });
        for (let i = 0; i < Math.floor(o.w) - 1; i++) box(x0 + 0.4 + i, x0 + 1.25 + i, y1 - 0.9, y1 - 0.35, 0.5, 0.62, { top: shade(c, 0.24), front: shade(c, 0.02) });
        box(x0 + 0.45, x0 + 0.78, y1 - 0.55, y1 - 0.4, 0.6, 0.95, { top: '#d85a48', front: '#c84a3a' });
        box(x1 - 0.95, x1 - 0.62, y1 - 0.55, y1 - 0.4, 0.6, 0.95, { top: '#3ab8b8', front: '#2aa8a8' });
        return;
      }
      case 'coffee-table': {
        for (const [lx, ly] of [
          [x0 + 0.25, y1 - 0.4],
          [x1 - 0.4, y1 - 0.4],
          [x0 + 0.25, y0 + 0.2],
          [x1 - 0.4, y0 + 0.2],
        ])
          box(lx, lx + 0.12, ly, ly + 0.12, 0, 0.42, { top: '#2a2e30', front: '#1a1c1e' });
        box(x0 + 0.15, x1 - 0.15, y0 + 0.1, y1 - 0.1, 0.42, 0.5, { top: '#5a3a24', front: '#3e2818' });
        box(x0 + 0.5, x0 + 1.2, y0 + 0.4, y0 + 0.9, 0.5, 0.54, { top: '#9a9ea8', front: '#5a5e68' });
        box(x1 - 1.0, x1 - 0.6, y1 - 0.9, y1 - 0.7, 0.5, 0.56, { top: '#1a1c22', front: '#0c0d12' });
        box(x0 + 1.3, x0 + 1.5, y1 - 0.8, y1 - 0.6, 0.5, 0.66, { top: '#3a2a1c', front: '#e8e4dc' });
        return;
      }
      case 'mini-bar': {
        const fw = 0.9;
        box(x0 + 0.05, x1 - fw - 0.05, y0 + 0.1, y1 - 0.15, 0, 0.9, { top: '#2a2420', front: '#5a3a24' });
        front(x0 + 0.05, x1 - fw - 0.05, y0 + 0.099, 0.82, 0.85, '#c8a24a');
        const cols = ['#5a8a3a', '#8a5a2a', '#c8c8b0', '#6a2a2a', '#3a6a8a', '#c8a24a'];
        for (let i = 0; i < 6; i++) {
          const bx = x0 + 0.3 + i * ((o.w - fw - 0.6) / 6);
          box(bx, bx + 0.1, y0 + 0.3, y0 + 0.4, 0.9, 1.25 + (i % 3) * 0.08, { top: shade(cols[i], 0.2), front: cols[i] });
        }
        box(x1 - fw, x1 - 0.05, y0 + 0.1, y1 - 0.15, 0, 1.15, { top: '#3a3e48', front: '#1a1c22' });
        front(x1 - fw + 0.08, x1 - 0.13, y0 + 0.099, 0.1, 1.05, '#9ee4f6');
        for (let s = 0; s < 4; s++) front(x1 - fw + 0.08, x1 - 0.13, y0 + 0.098, 0.3 + s * 0.22, 0.32 + s * 0.22, '#5ab0c8');
        return;
      }
      case 'floor-lamp': {
        const cx = x0 + 0.5;
        const cy = y0 + 0.5;
        box(cx - 0.2, cx + 0.2, cy - 0.2, cy + 0.2, 0, 0.05, { top: '#c8c4b8', front: '#8a867c' });
        const [ax, ay] = P(cx, cy, 0.05);
        const [bx2, by2] = P(cx, cy, 1.85);
        ctx.strokeStyle = '#2a2d35';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx2, by2);
        ctx.stroke();
        box(cx - 0.28, cx + 0.28, cy - 0.28, cy + 0.28, 1.75, 2.05, { top: '#f0d8a8', front: '#e8c890' });
        return;
      }
      case 'plant': {
        box(x0 + 0.3, x1 - 0.3, y0 + 0.3, y1 - 0.3, 0, 0.45, { top: '#3a2e22', front: '#9a5a3a' });
        const [px, py] = P(x0 + 0.5, y0 + 0.5, 0.95);
        const [, pr] = P(x0 + 0.5, y0 + 0.5, 0.45);
        const r = Math.max(2, (pr - py) * 0.9);
        ctx.fillStyle = '#2e6a34';
        ctx.beginPath();
        ctx.ellipse(px, py, r * 1.1, r, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4a8a44';
        ctx.beginPath();
        ctx.ellipse(px - r * 0.3, py - r * 0.3, r * 0.6, r * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      case 'globe': {
        box(x0 + 0.4, x1 - 0.4, y0 + 0.4, y1 - 0.4, 0, 0.6, { top: '#5a3a24', front: '#4a2c1a' });
        const [gx, gy] = P(x0 + 0.5, y0 + 0.5, 0.85);
        const [, gb] = P(x0 + 0.5, y0 + 0.5, 0.6);
        ctx.fillStyle = '#3a6a8a';
        ctx.beginPath();
        ctx.arc(gx, gy, Math.max(1.5, gb - gy), 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      case 'console':
        box(x0 + 0.1, x1 - 0.1, y0 + 0.1, y1 - 0.1, 0, 0.8, { top: '#5a6460', front: '#3e4846' });
        return;
      // Set dressing added along the walls (decor.ts): tall storage, low clutter, desks.
      case 'shelf':
      case 'cabinet':
      case 'wardrobe':
      case 'equipment-rack':
      case 'specimen-tank':
        box(x0 + 0.08, x1 - 0.08, y0 + 0.1, y1 - 0.1, 0, 1.6, { top: '#cfd3d8', front: o.type === 'equipment-rack' ? '#2a3244' : '#8e96a0' });
        return;
      case 'boxes':
      case 'bin':
        box(x0 + 0.2, x1 - 0.2, y0 + 0.2, y1 - 0.2, 0, 0.4, { top: '#b89a6a', front: '#8a7048' });
        return;
      case 'printer':
      case 'side-table':
      case 'lab-bench':
      case 'workstation':
        box(x0 + 0.1, x1 - 0.1, y0 + 0.1, y1 - 0.1, 0, 0.75, { top: '#e4dfcf', front: '#33405a' });
        return;
      default:
        box(x0 + 0.1, x1 - 0.1, y0 + 0.1, y1 - 0.1, 0, 0.6, { top: '#5a6260', front: '#3e4644' });
    }
  }
}
