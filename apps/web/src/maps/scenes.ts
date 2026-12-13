/**
 * Ready-made scenes (Maps → Load): each opens as its own map, fully dressed, and stays editable.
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
/** A forest clearing at night: the bonfire inside a painted circle, hooded figures and standing
 * stones round it, torches, log benches, the altar and owl totem to the north, a cauldron, a moon
 * pond, glowing mushrooms, ferns, fireflies and mist in the trees. */
function bonfireRite() {
  const W = 56;
  const H = 42;
  const b = new MapBuilder(W, H, 11);
  b.ambient('night');
  const cx = 28;
  const cy = 21;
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
  // Packed earth in the clearing, flagstones on the ritual floor round the fire.
  const earth: { x: number; y: number }[] = [];
  const stone: { x: number; y: number }[] = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const e = edge(x + 0.5, y + 0.5);
      if (Math.hypot((x + 0.5 - cx) / 6.5, (y + 0.5 - cy) / 4.8) < 1) stone.push({ x, y });
      else if (e < 1) earth.push({ x, y });
    }
  b.paintCells(earth, 'packed-earth');
  b.paintCells(stone, 'flagstone');

  // The fire: a painted circle under the pit, flames, embers and drifting sparks of magic.
  b.putAt('ritual-circle', cx, cy);
  b.putAt('firepit', cx, cy);
  b.putAt('campfire', cx, cy - 0.5, { fx: { mode: 'always', speed: 1 } });
  b.putAt('rising-embers', cx, cy - 1.5, { fx: { mode: 'always', speed: 0.8 } });
  b.putAt('magic-motes', cx, cy, { fx: { mode: 'night', speed: 0.6 } });

  // Hooded figures in a ring facing the fire.
  for (const p of b.ring(cx, cy, 4.4, 3.4, 8, Math.PI / 8)) b.putAt('hooded-statue', p.x, p.y);
  // Standing stones.
  const stones = ['st_runestone_tall', 'st_pillar', 'st_runestone', 'st_pillar_broken'];
  b.ring(cx, cy, 8.8, 6.6, 8).forEach((p, i) => b.putAt(stones[i % stones.length], p.x, p.y));
  // Log benches between the stones and the torches.
  for (const p of b.ring(cx, cy, 11.2, 7.9, 4, Math.PI / 4)) b.putAt('logbench', p.x, p.y);
  // Torches round the clearing.
  for (const p of b.ring(cx, cy, 13.6, 9.6, 12, Math.PI / 12)) b.putAt('torch', p.x, p.y);

  // Candles at the foot of each standing stone; rocks and tufts scattered on the earth.
  b.ring(cx, cy, 8.8, 6.6, 8).forEach((p, i) => b.putAt('candle-flame', p.x + (i % 2 ? 0.9 : -0.9), p.y + 0.9, { fx: { mode: 'always', speed: 0.9 } }));
  for (let i = 0; i < 30; i++) {
    const a = b.rnd() * Math.PI * 2;
    const rr = 0.42 + b.rnd() * 0.5;
    const x = cx + Math.cos(a) * RX * rr;
    const y = cy + Math.sin(a) * RY * rr;
    if (Math.hypot((x - cx) / 6.8, (y - cy) / 5.2) < 1) continue;
    b.putAt(i % 3 === 0 ? `rock:${i % 3}` : i % 3 === 1 ? 'fern:1' : `bush:${i % 6}`, x, y, { blocking: false });
  }
  // The altar to the north under the owl totem, drums and candles either side.
  b.putAt('st_sarcophagus', cx, cy - 11.5);
  b.putAt('totem', cx, cy - 14.3);
  b.putAt('drum', cx - 4, cy - 11.2);
  b.putAt('drum', cx + 4, cy - 11.2);
  b.putAt('candelabra', cx - 2.6, cy - 12.8);
  b.putAt('candelabra', cx + 2.6, cy - 12.8);
  b.putAt('crystal_violet_2', cx - 6.2, cy - 10.4);
  b.putAt('crystal_violet_2', cx + 6.2, cy - 10.4);
  b.putAt('candle-flame', cx - 2.6, cy - 13.4, { fx: { mode: 'always', speed: 1 } });
  b.putAt('candle-flame', cx + 2.6, cy - 13.4, { fx: { mode: 'always', speed: 1 } });

  // The cauldron to the west, bubbling, with supplies.
  b.putAt('cauldron', cx - 15.2, cy);
  b.putAt('alchemy-bubbles', cx - 15.2, cy - 1.2, { fx: { mode: 'always', speed: 0.7 } });
  b.putAt('drum', cx - 15.5, cy + 2.4);
  b.putAt('shrooms', cx - 13.2, cy + 2.2);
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

export const SCENES: SceneDef[] = [{ id: 'bonfire', name: 'Bonfire rite', sub: 'Night · forest clearing', build: bonfireRite }];
