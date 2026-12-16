/**
 * Places in a room for an experiment's people: the seats (an audience, a jury, a class) and the
 * podium (a speaker), read from the furniture. Proctor gives each participant a post from these,
 * and the run keeps them there (see ParticipantPost and the experiment's "hold" and "address").
 */
import { TILE, type Facing, type FacilityObject, type ParticipantPost, type WorldView } from '@institute/shared';

export interface Place extends ParticipantPost {
  facing: Facing;
  label: string;
}

/** Open floor of the room: no furniture on it and no art over it. */
function openAt(world: WorldView, roomId: string, x: number, y: number): boolean {
  const fl = world.facility.floors[0];
  if (x < 0 || y < 0 || x >= fl.width || y >= fl.height) return false;
  const i = y * fl.width + x;
  if (fl.areas[i] !== roomId || (fl.tiles[i] !== TILE.FLOOR && fl.tiles[i] !== TILE.HALL)) return false;
  return !world.facility.objects.some(
    (o) =>
      o.floorId === fl.id &&
      ((o.blocking && x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h) || (o.blocks ?? []).some(([dx, dy, w, h]) => x >= o.x + dx && x < o.x + dx + w && y >= o.y + dy && y < o.y + dy + h)),
  );
}

const SEAT_TYPES = new Set(['chair', 'office-chair', 'armchair', 'sofa', 'bench', 'seat-row', 'gaming-chair']);
const PODIUM_TYPES = new Set(['lectern', 'podium', 'altar', 'mic-stand']);
const SEAT_WORDS = /\b(seats?|chairs?|pews?|benches|bench|stools?|thrones?|sofas?|armchairs?)\b/i;
const PODIUM_WORDS = /\b(podium|lectern|pulpit|altar|dais|rostrum)\b/i;

const isSeat = (o: FacilityObject) => SEAT_TYPES.has(o.type) || (o.type === 'prop' && SEAT_WORDS.test(o.label ?? ''));
const isPodium = (o: FacilityObject) => PODIUM_TYPES.has(o.type) || (o.type === 'prop' && PODIUM_WORDS.test(o.label ?? ''));

/** Seats (front rows first, middle out) and podiums (a place behind them, facing the room). */
export function placesIn(world: WorldView, roomId: string): { seats: Place[]; podiums: Place[] } {
  const objects = world.facility.objects.filter((o) => o.roomId === roomId);
  const seats: Place[] = [];
  for (const o of objects) {
    if (!isSeat(o)) continue;
    o.spots.forEach((s, i) => {
      if (s.activities.includes('rest')) seats.push({ tile: { ...s.tile }, facing: s.facing, objectId: o.id, spotIndex: i, label: o.label ?? o.type.replace(/-/g, ' ') });
    });
  }
  // The front is where the seats face (a stage, a screen): rows nearest it first, then from the
  // middle of the row out, so a small audience sits together near the front.
  const ys = seats.map((s) => s.tile.y);
  const xs = seats.map((s) => s.tile.x);
  const mid = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0;
  const top = ys.length ? Math.min(...ys) : 0;
  const bottom = ys.length ? Math.max(...ys) : 0;
  const facesUp = seats.filter((s) => s.facing === 'up').length >= seats.length / 2;
  const front = (s: Place) => (facesUp ? s.tile.y - top : bottom - s.tile.y);
  seats.sort((a, b) => front(a) - front(b) || Math.abs(a.tile.x - mid) - Math.abs(b.tile.x - mid) || a.tile.x - b.tile.x);
  const podiums: Place[] = [];
  for (const o of objects) {
    if (!isPodium(o)) continue;
    const label = o.label ?? o.type.replace(/-/g, ' ');
    // A spot facing the room (behind the lectern) if it has one; else the floor behind it, facing
    // the room; else its first spot (in front of it), turned to the room.
    const i = o.spots.findIndex((s) => s.facing === 'down');
    const behind = { x: o.x + Math.floor((o.w - 1) / 2), y: o.y - 1 };
    if (i >= 0) podiums.push({ tile: { ...o.spots[i].tile }, facing: 'down', objectId: o.id, spotIndex: i, label });
    else if (openAt(world, roomId, behind.x, behind.y)) podiums.push({ tile: behind, facing: 'down', label });
    else if (o.spots[0]) podiums.push({ tile: { ...o.spots[0].tile }, facing: 'down', label });
  }
  return { seats, podiums };
}

/** Places someone already has: people standing on them, and other experiments' posts. */
export function takenPlaces(world: WorldView): Set<string> {
  const out = new Set<string>();
  for (const c of world.characters) if (c.status === 'active') out.add(`${c.position.x},${c.position.y}`);
  for (const e of world.experiments) if (e.status !== 'completed' && e.status !== 'aborted') for (const p of e.participants) if (p.post) out.add(`${p.post.tile.x},${p.post.tile.y}`);
  return out;
}

/** What a room offers people, in a few words for Proctor ("112 seats, a podium"). */
export function furnitureOf(world: WorldView, roomId: string): string {
  const { seats, podiums } = placesIn(world, roomId);
  const parts: string[] = [];
  if (seats.length) parts.push(`${seats.length} seat${seats.length === 1 ? '' : 's'}${seats.length > 6 ? ` in rows facing ${seats[0].facing === 'up' ? 'the front' : seats[0].facing}` : ''}`);
  if (podiums.length) parts.push(podiums.length === 1 ? `a ${PODIUM_WORDS.exec(podiums[0].label)?.[0].toLowerCase() ?? 'podium'} to speak from` : `${podiums.length} podiums`);
  return parts.join(', ');
}
