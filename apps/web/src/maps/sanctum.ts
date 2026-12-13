/**
 * "The Sanctum": a designed layout for the secret facility, built only from the Library's room
 * templates and pieces, so every wall, room and piece can be edited afterwards like any map.
 *
 * A symmetric campus on a north-south axis inside a forest. North: the ritual glade in the woods
 * (bonfire pit, standing stones) under the great owl statue. Then four rows of pavilions joined by
 * terrazzo walkways: Library · Speech Hall · Command Suite; Ritual Chamber + Infirmary · Rally
 * Square · Doctor's Quarters + Security; two Labs · Garden Court · Lab and Observation; Bunk Room ·
 * Entrance Plaza · Mess Hall and Kitchen. South: a long reflecting pond with the drive curving
 * round it to the gate, the glasshouse and the helipad on either side.
 */
import { applyFacilityEdit, blankFacility, type Facility, type FacilityEdit, type FxSettings } from '@institute/shared';
import { catalog, type CatalogItem } from '../editor/catalog';

export const SANCTUM_W = 128;
export const SANCTUM_H = 124;
const AXIS = SANCTUM_W / 2;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function sanctumFacility(): { facility: Facility; skipped: number; problems: string[] } {
  let f = blankFacility(SANCTUM_W, SANCTUM_H);
  let skipped = 0;
  const problems: string[] = [];
  const items = new Map<string, CatalogItem>();
  for (const it of catalog()) items.set(it.id, it);
  const item = (id: string) => items.get(id) ?? items.get(`lic-${id}`) ?? items.get(`grounds-${id}`) ?? items.get(`fx-${id}`);

  const apply = (e: FacilityEdit): boolean => {
    try {
      f = applyFacilityEdit(f, e).facility;
      return true;
    } catch (err) {
      skipped++;
      problems.push(`${e.op}${e.op === 'add' ? ' ' + (e.object.sprite ?? e.object.type) + '@' + e.object.x + ',' + e.object.y : e.op === 'buildRoom' ? ' ' + e.template : ''}: ${(err as Error).message}`);
      return false;
    }
  };
  /** Place a Library piece by its id with its top-left at (x, y). */
  const put = (id: string, x: number, y: number, extra: { blocking?: boolean; fx?: FxSettings; w?: number; h?: number; flip?: boolean } = {}): boolean => {
    const it = item(id);
    if (!it) {
      skipped++;
      problems.push(`missing ${id}`);
      return false;
    }
    return apply({
      op: 'add',
      object: {
        type: it.type,
        x,
        y,
        w: extra.w ?? it.w,
        h: extra.h ?? it.h,
        variant: it.variant,
        sprite: it.sprite,
        label: it.licensed || it.type === 'fx' || it.type === 'grounds' ? it.name : undefined,
        ...(extra.blocking !== undefined ? { blocking: extra.blocking } : it.blocking ? { blocking: true } : {}),
        ...(extra.fx ? { fx: extra.fx } : {}),
        ...(extra.flip ? { flip: true } : {}),
      },
    });
  };
  const room = (template: string, r: Rect, name: string): Rect => {
    apply({ op: 'buildRoom', template, x: r.x, y: r.y, w: r.w, h: r.h, name, furnish: false });
    const outdoor = /clearing|grounds|garden|yard/.test(template);
    return outdoor ? r : { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 };
  };
  const mirror = (r: Rect): Rect => ({ ...r, x: SANCTUM_W - r.x - r.w });
  const paint = (r: Rect, finish: string) => {
    const cells: { x: number; y: number; finish: string }[] = [];
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) cells.push({ x, y, finish });
    apply({ op: 'paintFloor', cells });
  };

  // ---- Rooms (built first, so walkways and trees go round them)
  const A = 26; // row A top
  const B = 46;
  const Cc = 66;
  const Dd = 84;
  const library = room('library', { x: 14, y: A, w: 26, h: 15 }, 'Grand Library');
  const hall = room('speech-hall', { x: 48, y: A, w: 32, h: 15 }, 'Hall of Address');
  const command = room('command', mirror({ x: 14, y: A, w: 26, h: 15 }), 'Command Suite');
  const ritual = room('ritual-chamber', { x: 14, y: B, w: 16, h: 15 }, 'Rite Chamber');
  const medical = room('medical', { x: 32, y: B, w: 11, h: 15 }, 'Infirmary');
  const rally = room('speech-grounds', { x: 48, y: B, w: 32, h: 15 }, 'Rally Square');
  const quarters = room('quarters', mirror({ x: 14, y: B, w: 16, h: 15 }), "Doctor's Quarters");
  const security = room('security', mirror({ x: 32, y: B, w: 11, h: 15 }), 'Security Post');
  const lab1 = room('lab', { x: 14, y: Cc, w: 15, h: 13 }, 'Experiment Lab I');
  const lab2 = room('lab', { x: 31, y: Cc, w: 15, h: 13 }, 'Experiment Lab II');
  const garden = room('garden', { x: 50, y: Cc, w: 28, h: 13 }, 'Garden Court');
  const lab3 = room('lab', mirror({ x: 14, y: Cc, w: 15, h: 13 }), 'Experiment Lab III');
  const observe = room('interview', mirror({ x: 31, y: Cc, w: 15, h: 13 }), 'Observation Room');
  const bunks = room('dorm', { x: 14, y: Dd, w: 28, h: 13 }, 'Bunk Room');
  const mess = room('mess', mirror({ x: 14, y: Dd, w: 28, h: 13 }), 'Mess Hall & Kitchen');
  const glade = room('ritual-clearing', { x: 50, y: 9, w: 28, h: 13 }, 'Owl Glade');

  // ---- Walkways: terrazzo between the rows and columns, a flagstone path to the glade
  const WALK = 'terrazzo';
  for (const y of [42, 62, 80]) paint({ x: 10, y, w: SANCTUM_W - 20, h: 3 }, WALK);
  paint({ x: 10, y: 22, w: SANCTUM_W - 20, h: 3 }, WALK);
  paint({ x: 10, y: 98, w: SANCTUM_W - 20, h: 2 }, WALK);
  for (const x of [10, 43, SANCTUM_W - 46, SANCTUM_W - 13]) paint({ x, y: 22, w: 3, h: 78 }, WALK);
  paint({ x: AXIS - 3, y: 79, w: 6, h: 21 }, WALK); // the promenade from the garden to the pond
  paint({ x: AXIS - 2, y: 18, w: 4, h: 5 }, 'flagstone');
  // Entrance plaza in front of the garden, between the bunk room and the mess.
  paint({ x: 46, y: Dd, w: 36, h: 13 }, 'flagstone');
  // The drive: down both sides of the pond to the gate.
  const POND: Rect = { x: 36, y: 101, w: 56, h: 13 };
  paint({ x: POND.x - 4, y: 100, w: 3, h: 18 }, 'bunker-concrete');
  paint({ x: POND.x + POND.w + 1, y: 100, w: 3, h: 18 }, 'bunker-concrete');
  paint({ x: POND.x - 4, y: 115, w: POND.w + 8, h: 3 }, 'bunker-concrete');
  paint({ x: AXIS - 3, y: 118, w: 6, h: 5 }, 'bunker-concrete');

  // ---- Furnishing
  const row = (id: string, xs: number[], y: number) => xs.forEach((x) => put(id, x, y));
  {
    // Grand Library: shelves along the back, stacks to either side, a reading room in the middle.
    const { x, y } = library;
    row('bookshelf', [x, x + 3, x + 6, x + 9, x + 14, x + 17, x + 20], y);
    put('globe', x + 12, y + 1);
    for (const dy of [3, 6, 9]) {
      row('bookshelf', [x, x + 3], y + dy);
      row('bookshelf', [x + 18, x + 21], y + dy);
    }
    put('rug', x + 9, y + 4);
    put('table', x + 8, y + 3);
    put('table', x + 13, y + 3);
    put('table', x + 8, y + 7);
    put('table', x + 13, y + 7);
    row('armchair', [x + 7, x + 16], y + 4);
    row('armchair', [x + 7, x + 16], y + 8);
    row('plant', [x + 6, x + 17], y + 11);
  }
  {
    // Hall of Address: the stage, lectern and flags at the back; two blocks of seats with an aisle.
    const { x, y } = hall;
    put('stage', x + 11, y);
    put('lectern', x + 14, y + 3);
    put('mic-stand', x + 15, y + 3);
    row('flag-stand', [x + 9, x + 20], y);
    row('eye-banner', [x + 8, x + 21], y);
    row('spotlight', [x, x + 29], y);
    row('candelabra', [x + 10, x + 19], y + 2);
    for (const dy of [5, 7, 9, 11]) row('seat-row', [x + 2, x + 20], y + dy);
  }
  {
    // Command Suite: the monitor wall, the Doctor's dais, terminals and the tactical table.
    const { x, y } = command;
    put('crt-bank', x, y);
    put('eye-banner', x + 4, y);
    put('server-rack', x + 5, y);
    put('monitor-wall', x + 7, y);
    put('server-rack', x + 17, y);
    put('eye-banner', x + 19, y);
    put('crt-bank', x + 20, y);
    put('command-dais', x + 9, y + 3);
    put('cyber_terminal_cyan', x + 1, y + 3) || put('console', x + 1, y + 3);
    put('cyber_terminal_orange', x + 19, y + 3) || put('console', x + 19, y + 3);
    put('console', x + 2, y + 7);
    put('console', x + 18, y + 7);
    put('map-table', x + 10, y + 8);
    put('radar-console', x, y + 10);
    put('lab_server', x + 22, y + 10) || put('server-rack', x + 22, y + 10);
    row('plant', [x + 6, x + 17], y + 11);
    put('lab_screen_b', x + 2, y + 11);
    put('lab_screen_a', x + 19, y + 11);
    put('cyber_fan_console', x + 3, y + 9) ;
    put('cyber_fan_console', x + 17, y + 9);
    put('crystal_blue_2', x + 8, y + 3);
    put('crystal_blue_2', x + 14, y + 3);
  }
  {
    // Rite Chamber: the circle, the altar between obelisks, braziers and hooded figures.
    const { x, y } = ritual;
    put('altar', x + 5, y);
    row('obelisk', [x + 3, x + 10], y);
    row('hooded-statue', [x, x + 13], y);
    row('eye-banner', [x + 2, x + 11], y);
    put('ritual-circle', x + 4, y + 4);
    row('brazier', [x, x + 13], y + 4);
    row('brazier', [x, x + 13], y + 8);
    row('candelabra', [x + 3, x + 10], y + 10);
    put('crystal_violet_2', x + 1, y + 11);
    put('crystal_violet_2', x + 11, y + 11);
  }
  {
    const { x, y } = medical;
    row('medical-bed', [x, x + 2, x + 6, x + 8], y);
    put('cabinet', x + 4, y);
    put('medical-cart', x + 4, y + 3);
    row('medical-bed', [x, x + 2, x + 6, x + 8], y + 6);
    put('specimen-tank', x, y + 10);
    put('cabinet', x + 4, y + 10);
    put('plant', x + 8, y + 11);
  }
  {
    // Rally Square: the podium facing rows of benches, braziers and obelisks at the corners.
    const { x, y } = rally;
    put('podium', x + 15, y + 1);
    put('lectern', x + 16, y + 2);
    put('mic-stand', x + 17, y + 2);
    row('flag-stand', [x + 12, x + 19], y + 1);
    row('brazier', [x + 13, x + 18], y + 2);
    row('spotlight', [x + 2, x + 29], y + 1);
    for (const dy of [5, 7, 9, 11]) row('bench', [x + 4, x + 8, x + 20, x + 24], y + dy);
    row('obelisk', [x, x + 31], y);
    row('obelisk', [x, x + 31], y + 14);
    row('lamp-post', [x + 1, x + 30], y + 7);
  }
  {
    // Doctor's Quarters (the suite's private rooms).
    const { x, y } = quarters;
    put('bed', x + 6, y);
    put('fireplace', x + 1, y);
    put('bookshelf', x + 10, y);
    put('rug', x + 5, y + 5);
    row('armchair', [x + 5, x + 8], y + 4);
    put('side-table', x + 9, y + 1);
    put('desk', x + 1, y + 8);
    put('office-chair', x + 2, y + 9);
    put('mn_candelabra', x + 13, y + 4) || put('candelabra', x + 13, y + 4);
    row('plant', [x, x + 13], y + 11);
  }
  {
    const { x, y } = security;
    row('weapon-locker', [x, x + 3, x + 6], y);
    put('security-desk', x + 2, y + 4);
    put('ammo-crate', x, y + 8);
    put('sandbags', x + 6, y + 10);
  }
  for (const lab of [lab1, lab2, lab3]) {
    const { x, y } = lab;
    row('lab-bench', [x, x + 3], y);
    put('fume-hood', x + 7, y);
    row('specimen-tank', [x + 10, x + 11], y);
    row('lab-bench', [x + 1, x + 8], y + 4);
    row('lab-bench', [x + 1, x + 8], y + 7);
    put('monitor-desk', x + 10, y + 9) || put('desk', x + 10, y + 9);
    put('equipment-rack', x, y + 9);
    put('lab_table', x + 4, y + 9);
    put('lab_screen_a', x + 4, y) ;
    put('specimen-tank', x + 12, y + 4);
    put('specimen-tank', x + 12, y + 6);
  }
  {
    const { x, y } = observe;
    put('interview-table', x + 4, y + 4);
    row('chair', [x + 5, x + 6], y + 3);
    row('chair', [x + 5, x + 6], y + 6);
    put('light-panel', x + 6, y);
    put('monitor-desk', x, y) || put('desk', x, y);
    put('plant', x + 12, y + 9);
  }
  {
    // Garden Court: a fountain on the axis, trees and planters in pairs, benches facing in.
    const { x, y } = garden;
    put('fountain', AXIS - 1, y + 5);
    row('tree', [x + 1, x + 25], y + 1);
    row('tree', [x + 1, x + 25], y + 9);
    row('planter', [x + 7, x + 20], y + 1);
    row('planter', [x + 7, x + 20], y + 11);
    row('bench', [x + 8, x + 17], y + 4);
    row('bench', [x + 8, x + 17], y + 8);
    row('lamp-post', [x + 5, x + 22], y + 6);
    row('wbf_62', [x + 11, x + 16], y + 1);
  }
  {
    // Bunk Room: two rows of bunks, lockers and a rug down the middle.
    const { x, y } = bunks;
    for (let i = 0; i < 13; i++) put('bunk', x + i * 2, y);
    for (let i = 0; i < 5; i++) put('bunk', x + i * 2, y + 5);
    for (let i = 0; i < 5; i++) put('bunk', x + 16 + i * 2, y + 5);
    put('rug', x + 11, y + 4);
    row('locker', [x, x + 23], y + 9);
  }
  {
    // Mess Hall & Kitchen: the cooking line along the back, the serving counters, the tables.
    const { x, y } = mess;
    put('kt_range', x, y) || put('counter', x, y);
    put('kt_flattop', x + 2, y) || put('counter', x + 2, y);
    put('kt_fryer', x + 5, y);
    put('kt_oven_tall', x + 7, y);
    put('kt_combi', x + 9, y);
    put('wb_233', x + 11, y);
    put('kt_charbroiler', x + 13, y);
    put('kt_stove_gas', x + 15, y);
    put('vending', x + 19, y);
    put('water-cooler', x + 22, y);
    put('kt_sink_double', x + 17, y);
    // The serving line, then the dining tables with chairs either side.
    put('kt_salad', x + 6, y + 2);
    put('kt_counter', x + 9, y + 2);
    put('kt_condiments', x + 12, y + 2);
    put('kt_counter', x + 14, y + 2);
    for (const tx of [x + 1, x + 6, x + 16, x + 21])
      for (const ty of [y + 5, y + 8]) {
        put('table', tx, ty);
        row('chair', [tx - 1, tx + 3], ty);
      }
  }
  {
    // Round the glade off: grass back at its corners so it reads as a clearing, not a slab.
    const g = glade;
    const corners: { x: number; y: number; finish: string }[] = [];
    for (let y = g.y; y < g.y + g.h; y++)
      for (let x = g.x; x < g.x + g.w; x++) {
        const dx = (x + 0.5 - (g.x + g.w / 2)) / (g.w / 2);
        const dy = (y + 0.5 - (g.y + g.h / 2)) / (g.h / 2);
        if (dx * dx + dy * dy > 1.05) corners.push({ x, y, finish: '' });
      }
    apply({ op: 'paintFloor', cells: corners });
  }
  {
    // The glade in the woods: the bonfire on the axis, standing stones round it, the owl above.
    const { x, y } = glade;
    put('firepit', AXIS - 1, y + 5);
    put('campfire', AXIS - 1, y + 5, { fx: { mode: 'always', speed: 1 } });
    put('rising-embers', AXIS - 1, y + 4, { fx: { mode: 'night', speed: 1 } });
    const stones = ['st_runestone_tall', 'st_runestone', 'st_pillar', 'st_runestone_tall', 'st_runestone', 'st_pillar_broken'];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      put(stones[i], Math.round(AXIS - 1 + Math.cos(a) * 7.5), Math.round(y + 5 + Math.sin(a) * 4.2));
    }
    row('brazier', [x + 3, x + 24], y + 2);
    row('brazier', [x + 3, x + 24], y + 10);
    row('hooded-statue', [x + 6, x + 21], y + 1);
    row('bench', [x + 4, x + 21], y + 6);
    put('fireflies', x + 2, y + 9, { fx: { mode: 'night', speed: 1 } });
    put('fireflies', x + 22, y + 8, { fx: { mode: 'night', speed: 1 } });
  }
  // The great owl in the woods, on the axis above the glade.
  put('owl', AXIS - 2, 7);

  // ---- The pond, its jetty and the gate
  put('pond', POND.x, POND.y, { w: POND.w, h: POND.h, blocking: true });
  put('jetty', AXIS - 1, POND.y - 1);
  row('booth', [AXIS - 6, AXIS + 4], 119);
  row('lamp:road', [POND.x - 4, POND.x - 4, POND.x + POND.w + 3], 104);
  for (const y of [100, 108]) row('lamp:road', [POND.x - 5, POND.x + POND.w + 4], y);
  for (let x = POND.x + 2; x < POND.x + POND.w; x += 9) put('lamp:path', x, POND.y + POND.h + 1);
  // Entrance forecourt: an avenue of hooded statues and obelisks to the granite marker.
  put('marker', AXIS - 2, 95);
  row('flag-stand', [AXIS - 4, AXIS + 3], 95);
  for (const y of [Dd + 1, Dd + 5, Dd + 9]) {
    row('hooded-statue', [AXIS - 6, AXIS + 5], y);
    row('obelisk', [AXIS - 10, AXIS + 9], y + 1);
  }
  row('planter', [48, 52, 74, 78], Dd + 1);
  row('planter', [48, 52, 74, 78], Dd + 11);
  row('bench', [48, 77], Dd + 6);
  row('lamp-post', [55, 72], Dd + 3);
  row('lamp-post', [55, 72], Dd + 10);
  row('st_statue', [AXIS - 8, AXIS + 6], Dd + 11);

  // ---- Outbuildings either side of the pond, towers at the corners of the campus
  put('greenhouse', 14, 102);
  put('helipad', SANCTUM_W - 24, 101);
  put('mast', SANCTUM_W - 8, 26);
  put('utility', 1, 26);
  for (const [x, y] of [[8, 20], [SANCTUM_W - 10, 20], [8, 99], [SANCTUM_W - 10, 99]]) put('tower', x, y);
  for (const [x, y] of [[13, 41], [SANCTUM_W - 14, 41], [13, 79], [SANCTUM_W - 14, 79]]) put('lamp:flood', x, y);
  // Path lamps along the promenade and the cross walks.
  for (let y = 84; y < 98; y += 5) row('lamp:path', [AXIS - 4, AXIS + 3], y);
  for (let x = 16; x < SANCTUM_W - 16; x += 8) if (Math.abs(x - AXIS) > 6) row('lamp:path', [x], 45);

  // ---- The forest: dense round the campus, thick in the north woods
  const reserved: Rect[] = [
    { x: 9, y: 22, w: SANCTUM_W - 18, h: 78 },
    { x: 46, y: 3, w: 36, h: 22 }, // glade and owl
    { x: POND.x - 6, y: 99, w: POND.w + 12, h: 25 },
    { x: 12, y: 100, w: 16, h: 10 },
    { x: SANCTUM_W - 26, y: 99, w: 14, h: 14 },
    { x: 0, y: 25, w: 11, h: 10 },
    { x: SANCTUM_W - 9, y: 25, w: 9, h: 6 },
  ];
  const free = (x: number, y: number, w: number, h: number) => !reserved.some((r) => x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y);
  const trees = ['tree:pine:l:1', 'tree:pine:m:1', 'tree:leaf:l:1', 'tree:moss:l:1', 'tree:leaf:m:1', 'tree:moss:m:1', 'wbt_1', 'wbt_3', 'tree_pine_l', 'tree_moss_l'];
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let y = 1; y < SANCTUM_H - 3; y += 3)
    for (let x = 1; x < SANCTUM_W - 4; x += 4) {
      const jx = x + Math.floor(rnd() * 2);
      const jy = y + Math.floor(rnd() * 2);
      const id = trees[Math.floor(rnd() * trees.length)];
      const it = item(id);
      if (!it || !free(jx, jy, it.w, it.h)) continue;
      put(id, jx, jy, { blocking: false });
    }
  // Shrubs and flowers along the inner edge of the woods.
  for (let x = 12; x < SANCTUM_W - 12; x += 5) {
    if (Math.abs(x - AXIS) < 4) continue;
    put(`bush:${x % 6}`, x, 21, { blocking: false });
  }
  return { facility: f, skipped, problems };
}
