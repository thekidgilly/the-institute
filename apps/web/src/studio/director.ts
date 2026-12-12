/**
 * The automatic camera director (pure, rules based). It watches who is speaking and what the
 * archive just logged, and cuts like a reality-TV editor:
 *
 * 1. Somebody speaks: cut to the conversation (over the shoulder, reverse, two shot, in turn).
 * 2. An incident is logged: cut to the room it happened in (sooner for serious ones).
 * 3. Nothing happening: hold, then move on to an occupied room or a piece of B-roll.
 *
 * Every shot lasts at least MIN_SHOT seconds (serious incidents may cut after URGENT_SHOT), and
 * no shot outstays MAX_SHOT.
 */
import type { TrackKind } from '../game/camera/shots';

export const MIN_SHOT = 3;
export const URGENT_SHOT = 1.5;
export const MAX_SHOT = 11;

export type Shot = { kind: 'preset'; presetId: string; reason: string } | { kind: 'track'; track: TrackKind; ids: string[]; reason: string };

export interface DirectorInput {
  /** Seconds (any clock that only moves forward). */
  now: number;
  people: { id: string; x: number; y: number; roomId: string; speaking: boolean }[];
  /** Incidents not yet shown to the director, newest last. */
  incidents: { id: string; roomId?: string; severity: number }[];
  /** Preset ids that exist (so the director never asks for a missing one). */
  presets: Set<string>;
  broll: string[];
}

/** Small deterministic generator so the same input gives the same cut list (tests, replays). */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

const ROOM_SHOTS = ['medium', 'high', 'low', 'close', 'establishing'];
const CONVO: TrackKind[] = ['two-shot', 'ots', 'reverse'];

export class CameraDirector {
  private current: Shot | null = null;
  private since = -Infinity;
  private convo = 0;
  private seen = new Set<string>();
  private broll = 0;
  private rand: () => number;
  /** Shots cut so far (newest last), for the Studio's shot log. */
  readonly log: { at: number; shot: Shot }[] = [];

  constructor(seed = 7) {
    this.rand = rng(seed);
  }

  get shot(): Shot | null {
    return this.current;
  }

  /** Decide whether to cut. Returns the new shot, or null to hold. */
  update(inp: DirectorInput): Shot | null {
    const age = inp.now - this.since;
    const next = this.decide(inp, age);
    for (const i of inp.incidents) this.seen.add(i.id);
    if (!next || this.same(next, this.current)) return null;
    this.current = next;
    this.since = inp.now;
    this.log.push({ at: inp.now, shot: next });
    if (this.log.length > 200) this.log.shift();
    return next;
  }

  private same(a: Shot | null, b: Shot | null): boolean {
    if (!a || !b || a.kind !== b.kind) return false;
    if (a.kind === 'preset' && b.kind === 'preset') return a.presetId === b.presetId;
    if (a.kind === 'track' && b.kind === 'track') return a.track === b.track && a.ids.join() === b.ids.join();
    return false;
  }

  private decide(inp: DirectorInput, age: number): Shot | null {
    // Serious incidents cut in sooner.
    const fresh = inp.incidents.filter((i) => !this.seen.has(i.id) && i.roomId && i.severity >= 1);
    const urgent = fresh.find((i) => i.severity >= 2);
    if (urgent && age >= URGENT_SHOT) {
      const s = this.roomShot(urgent.roomId!, inp, 'establishing', 'incident');
      if (s) return s;
    }
    if (age < MIN_SHOT) return null;

    // Dialogue: frame the speaker with the nearest person.
    const speaker = inp.people.find((p) => p.speaking);
    if (speaker) {
      let partner: (typeof inp.people)[number] | undefined;
      let d = 4.5;
      for (const p of inp.people) {
        if (p.id === speaker.id) continue;
        const dd = Math.hypot(p.x - speaker.x, p.y - speaker.y);
        if (dd < d) {
          d = dd;
          partner = p;
        }
      }
      const onIt = this.current?.kind === 'track' && this.current.ids.includes(speaker.id);
      // Stay on a conversation for a while, alternating angles, rather than cutting every line.
      if (!onIt || age >= MIN_SHOT * 1.6) {
        if (partner) {
          const kind = CONVO[this.convo++ % CONVO.length];
          return { kind: 'track', track: kind, ids: [speaker.id, partner.id], reason: 'dialogue' };
        }
        return { kind: 'track', track: 'follow', ids: [speaker.id], reason: 'dialogue' };
      }
      return null;
    }

    if (fresh.length) {
      const s = this.roomShot(fresh[fresh.length - 1].roomId!, inp, 'medium', 'incident');
      if (s) return s;
    }

    if (age < MAX_SHOT) return null;

    // Quiet: every third quiet cut is B-roll, otherwise a room with people in it.
    const occupied = [...new Set(inp.people.map((p) => p.roomId).filter(Boolean))];
    if ((this.broll++ % 3 === 2 || !occupied.length) && inp.broll.length) {
      const id = inp.broll[Math.floor(this.rand() * inp.broll.length)];
      return { kind: 'preset', presetId: id, reason: 'b-roll' };
    }
    if (occupied.length) {
      const room = occupied[Math.floor(this.rand() * occupied.length)];
      if (this.rand() < 0.3) {
        const who = inp.people.filter((p) => p.roomId === room);
        const p = who[Math.floor(this.rand() * who.length)];
        if (p) return { kind: 'track', track: 'follow', ids: [p.id], reason: 'character' };
      }
      return this.roomShot(room, inp, ROOM_SHOTS[Math.floor(this.rand() * ROOM_SHOTS.length)], 'room');
    }
    return null;
  }

  private roomShot(roomId: string, inp: DirectorInput, kind: string, reason: string): Shot | null {
    const id = `room:${roomId}:${kind}`;
    if (inp.presets.has(id)) return { kind: 'preset', presetId: id, reason };
    const any = `room:${roomId}:overview`;
    return inp.presets.has(any) ? { kind: 'preset', presetId: any, reason } : null;
  }
}
