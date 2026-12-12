/**
 * Pieces from the licensed art packs added to the demonstration facility (Mike's pack review,
 * 2026-12-12): ritual statues and banners in the lecture hall, a stone circle in the garden, a
 * grandfather clock and candelabra in the Director's quarters, military stores in security and
 * training, first-aid kits in medical, footlockers in the dormitories. Each piece goes in the free
 * spot nearest its intended place, under the map editor's rules; a piece that does not fit is
 * skipped. Runs once per facility (worlds saved before it get the pieces on their next load).
 */
import type { Facility } from '../types/facility';
import { applyFacilityEdit, placementProblem, type NewObject } from './edit';

const EXTRAS_VERSION = 2;

interface Wish {
  /** Extras version that added this piece. */
  v?: number;
  /** Only along the wall row given by near.y. */
  wall?: boolean;
  room: string;
  near: { x: number; y: number };
  piece: Omit<NewObject, 'x' | 'y'>;
}

const prop = (sprite: string, w: number, h: number, label: string, blocking = true): Omit<NewObject, 'x' | 'y'> => ({ type: 'prop', sprite, w, h, label, blocking });

const WISHES: Wish[] = [
  // Lecture hall: the Doctor's speeches and mock rites.
  { room: 'lecture', near: { x: 30, y: 6 }, piece: prop('st_statue', 2, 1, 'Praying statue') },
  { room: 'lecture', near: { x: 41, y: 6 }, piece: prop('st_statue', 2, 1, 'Praying statue') },
  { room: 'lecture', near: { x: 33, y: 6 }, piece: { type: 'candelabra', w: 1, h: 1 } },
  { room: 'lecture', near: { x: 38, y: 6 }, piece: { type: 'candelabra', w: 1, h: 1 } },
  { room: 'lecture', near: { x: 27, y: 4 }, piece: { type: 'eye-banner', w: 1, h: 1 } },
  { room: 'lecture', near: { x: 44, y: 4 }, piece: { type: 'eye-banner', w: 1, h: 1 } },
  // The Director's quarters.
  { room: 'quarters', near: { x: 91, y: 2 }, piece: prop('mn_clock', 1, 1, 'Grandfather clock') },
  { room: 'quarters', near: { x: 84, y: 2 }, piece: prop('mn_candelabra', 1, 1, 'Gold candelabra') },
  { room: 'quarters', near: { x: 79, y: 6 }, piece: prop('mn_bookcase_glass', 3, 1, 'Glass-front bookcase') },
  // Garden: a stone circle for rites in the open air.
  { room: 'garden', near: { x: 68, y: 56 }, piece: prop('st_circle_ruin', 4, 3, 'Stone circle', false) },
  { room: 'garden', near: { x: 64, y: 53 }, piece: prop('st_runestone', 2, 1, 'Rune stone') },
  { room: 'garden', near: { x: 73, y: 59 }, piece: prop('st_runestone_small', 2, 1, 'Rune stone') },
  // Security and training: stores and supplies.
  { room: 'security', near: { x: 3, y: 20 }, piece: prop('sh_mil_chest_a', 2, 1, 'Military chest') },
  { room: 'security', near: { x: 6, y: 21 }, piece: prop('sh_ammo_a', 2, 1, 'Ammo crate') },
  { room: 'security', near: { x: 19, y: 15 }, piece: prop('sh_generator', 2, 1, 'Generator') },
  { room: 'training', near: { x: 71, y: 21 }, piece: prop('sh_barrel_green', 1, 1, 'Drum') },
  { room: 'training', near: { x: 72, y: 20 }, piece: prop('sh_barrel_grey', 1, 1, 'Drum') },
  { room: 'training', near: { x: 47, y: 13 }, piece: prop('sh_footlocker', 2, 1, 'Footlocker') },
  // Medical: first-aid kits.
  { room: 'medical', near: { x: 120, y: 29 }, piece: prop('sh_firstaid_red', 1, 1, 'First-aid kit') },
  { room: 'medical', near: { x: 120, y: 36 }, piece: prop('sh_firstaid_green', 1, 1, 'First-aid kit') },
  // Dormitories: footlockers.
  { room: 'res-a', near: { x: 10, y: 30 }, piece: prop('sh_footlocker', 2, 1, 'Footlocker') },
  { room: 'res-b', near: { x: 15, y: 46 }, piece: prop('sh_footlocker', 2, 1, 'Footlocker') },
  // Version 2: kitchen and vehicles.
  { v: 2, wall: true, room: 'cafeteria', near: { x: 37, y: 28 }, piece: prop('kt_fridge_stocked', 3, 1, 'Stocked fridge') },
  { v: 2, wall: true, room: 'cafeteria', near: { x: 40, y: 28 }, piece: prop('kt_sink_double', 3, 1, 'Double sink') },
  { v: 2, wall: true, room: 'cafeteria', near: { x: 43, y: 28 }, piece: prop('kt_espresso', 2, 1, 'Espresso machines') },
];

export function withExtras<F extends Facility>(facility: F, occupied: { x: number; y: number }[] = []): F {
  const done = facility.extras ?? 0;
  if (done >= EXTRAS_VERSION) return facility;
  let f: Facility = facility;
  const busy = new Set(occupied.map((t) => `${Math.floor(t.x)},${Math.floor(t.y)}`));
  const floor = facility.floors[0];
  for (const wish of WISHES) {
    if ((wish.v ?? 1) <= done) continue;
    const room = f.rooms.find((r) => r.id === wish.room);
    if (!room) continue;
    let placed = false;
    for (let r = 0; r <= 6 && !placed; r++)
      for (let dy = -r; dy <= r && !placed; dy++)
        for (let dx = -r; dx <= r && !placed; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = wish.near.x + dx;
          const y = wish.near.y + dy;
          if (wish.wall && y !== wish.near.y) continue;
          if (floor.areas[y * floor.width + x] !== room.id) continue;
          const o = { ...wish.piece, x, y };
          let clash = false;
          for (let yy = y; yy < y + o.h && !clash; yy++) for (let xx = x; xx < x + o.w; xx++) if (busy.has(`${xx},${yy}`)) clash = true;
          if (clash || placementProblem(f, { ...o, blocking: o.blocking ?? true })) continue;
          f = applyFacilityEdit(f, { op: 'add', object: { ...o, id: `extra-${wish.room}-${wish.piece.sprite ?? wish.piece.type}-${wish.near.x}` } }).facility;
          placed = true;
        }
  }
  // Keep the facility "unedited" so the automatic set dressing still applies to old saves.
  return { ...f, edited: facility.edited, rev: facility.rev, extras: EXTRAS_VERSION } as F;
}
