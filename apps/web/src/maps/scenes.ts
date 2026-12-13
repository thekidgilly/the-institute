/**
 * Ready-made maps (Maps → Load): each opens as its own map and stays fully editable.
 */
import type { Facility } from '@institute/shared';
import { forest, MapBuilder } from './builder';

export interface SceneDef {
  id: string;
  name: string;
  sub: string;
  build: () => { facility: Facility; problems: string[] };
}

// ------------------------------------------------------------------------------ 1. Bonfire rite
/** A forest clearing at night, ready to make your own: a dirt clearing with a round stone floor in
 * the middle and space for an altar to the north, ringed by glowing mushrooms and ferns, a moon
 * pond, a stepping-stone path, and dark woods with fireflies and mist. The pieces that dressed it
 * (bonfire, torches, standing stones, log benches, hooded figures, altar, totem, drums, cauldron)
 * are all in the Library. */
function bonfireRite() {
  // Odd sizes, so the centre of the map is the centre of a tile and the fire sits dead centre.
  const W = 57;
  const H = 43;
  const b = new MapBuilder(W, H, 11);
  b.ambient('night');
  const cx = W / 2;
  const cy = H / 2;
  const RX = 17;
  const RY = 12;
  // How far (x, y) is from the centre, in clearing radii, with a ragged edge.
  const altarLobe = (x: number, y: number) => Math.hypot((x - cx) / 8, (y - (cy - 12.5)) / 4.6) < 1;
  const edge = (x: number, y: number) => {
    if (altarLobe(x, y)) return 0.9;
    const dx = (x - cx) / RX;
    const dy = (y - cy) / RY;
    const a = Math.atan2(dy, dx);
    return Math.hypot(dx, dy) / (1 + 0.1 * Math.sin(a * 5 + 1.3) + 0.06 * Math.sin(a * 11));
  };
  // Packed earth in the clearing.
  const earth: { x: number; y: number }[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (edge(x + 0.5, y + 0.5) < 1) earth.push({ x, y });
  b.paintCells(earth, 'packed-earth');

  // The round stone floor in the middle. Everything inside the clearing is left for you to place
  // from the Library (bonfire, torches, stones, benches...).
  b.putAt('stonering', cx, cy);

  // A moon pond to the south-east.
  b.put('pond', 39, 30, { w: 9, h: 5, blocking: true });
  b.putAt('ripple', 43.5, 32.5, { fx: { mode: 'always', speed: 0.6 } });
  // Stepping stones up from the south edge of the woods.
  for (let i = 0; i < 5; i++) b.put('stones', cx - 1 + Math.round(Math.sin(i * 1.3) * 1.5), H - 3 - i * 2);

  // Glowing mushrooms and ferns along the edge of the clearing, logs in the woods.
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + b.rnd() * 0.2;
    const r = 1.02 + b.rnd() * 0.12;
    b.putAt(i % 3 === 0 ? 'shrooms' : `fern:${i % 2}`, cx + Math.cos(a) * RX * r, cy + Math.sin(a) * RY * r);
  }
  b.put('deadlog', 6, 30);
  b.put('deadlog', 44, 7);
  b.put('deadlog', 9, 9);

  // Woods all round, dark, with fireflies, mist and wisps.
  const path = (x: number, y: number) => y > cy + RY - 1 && Math.abs(x - cx) < 3.2;
  const pondArea = (x: number, y: number) => x > 37.5 && x < 49.5 && y > 28.5 && y < 36.5;
  forest(b, (x, y) => edge(x, y) < 1.08 || path(x, y) || pondArea(x, y), { stepX: 3, stepY: 2, dark: 0.6 });
  for (let i = 0; i < 26; i++) {
    const x = 2 + b.rnd() * (W - 4);
    const y = 2 + b.rnd() * (H - 4);
    if (edge(x, y) > 1.15) b.putAt(i % 2 ? 'fern:0' : 'fern:1', x, y);
  }
  for (const [x, y] of [[6, 6], [48, 10], [8, 34], [50, 36], [18, 4], [38, 38]]) b.putAt('fireflies', x, y, { fx: { mode: 'night', speed: 0.8 } });
  for (const [x, y] of [[4, 18], [52, 24], [28, 3], [14, 38]]) b.putAt('dark-mist', x, y, { fx: { mode: 'always', speed: 0.5 } });
  for (const [x, y] of [[10, 22], [46, 18]]) b.putAt('ghost-wisp', x, y, { fx: { mode: 'night', speed: 0.6 } });
  return { facility: b.f, problems: b.problems };
}

export const SCENES: SceneDef[] = [{ id: 'bonfire', name: 'Bonfire clearing', sub: 'Night · forest clearing to make your own', build: bonfireRite }];
