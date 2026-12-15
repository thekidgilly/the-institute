/**
 * Session capture and replay. While capturing, every live render frame is kept with its time,
 * plus the incidents logged and everyone who appears. A replay feeds those frames back through
 * the frame bus, so the renderer, the cinematic camera, the director and the recorder all work on
 * it exactly as they do live: new angles can be shot later without asking any AI again.
 */
import { newId, type Incident, type RenderFrame } from '@institute/shared';
import { castMember, frameBus, replayCast, useStore } from '../store/store';
import type { SessionData } from './library';

/** Sessions stop capturing on their own after this long. */
export const MAX_SESSION_MS = 20 * 60 * 1000;

const clone = <T,>(v: T): T => (typeof structuredClone === 'function' ? structuredClone(v) : (JSON.parse(JSON.stringify(v)) as T));

export class SessionCapture {
  private frames: { t: number; f: RenderFrame }[] = [];
  private start = 0;
  private incidents: Incident[] = [];
  private seen = new Set<string>();
  private unsubs: (() => void)[] = [];
  private stopped = false;

  constructor(private now: () => number = () => performance.now()) {}

  begin(): void {
    this.start = this.now();
    const st = useStore.getState();
    const known = new Set(st.incidents.map((i) => i.id));
    if (frameBus.live) this.push(frameBus.live);
    this.unsubs.push(frameBus.subscribeLive((f) => this.push(f)));
    this.unsubs.push(
      useStore.subscribe((s, prev) => {
        if (s.incidents === prev.incidents) return;
        for (const i of s.incidents) if (!known.has(i.id) && !this.incidents.some((x) => x.id === i.id)) this.incidents.push(i);
      }),
    );
  }

  get elapsed(): number {
    return this.now() - this.start;
  }

  push(f: RenderFrame): void {
    if (this.stopped) return;
    const t = this.now() - this.start;
    if (t > MAX_SESSION_MS) return;
    this.frames.push({ t, f: clone(f) });
    for (const c of f.characters) this.seen.add(c.id);
  }

  end(name: string): SessionData | null {
    this.stopped = true;
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
    if (this.frames.length < 2) return null;
    const cast = [...this.seen]
      .map((id) => castMember(id))
      .filter((c): c is NonNullable<typeof c> => !!c)
      .map((c) => clone({ id: c.id, firstName: c.firstName, lastName: c.lastName, title: c.title, kind: c.kind, subjectNumber: c.subjectNumber, appearance: c.appearance, species: c.species, leashAnchor: c.leashAnchor }));
    const first = this.frames[0].f;
    const last = this.frames[this.frames.length - 1];
    return {
      id: newId(),
      name,
      createdAt: Date.now(),
      durationMs: last.t,
      simFrom: first.simMinutes,
      simTo: last.f.simMinutes,
      frames: this.frames,
      cast,
      incidents: this.incidents,
    };
  }
}

/** Index of the last frame at or before t (frames sorted by t). */
export function frameIndexAt(frames: { t: number }[], t: number): number {
  let lo = 0;
  let hi = frames.length - 1;
  if (hi < 0 || t <= frames[0].t) return 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (frames[mid].t <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export interface ReplayStatus {
  sessionId: string;
  name: string;
  t: number;
  duration: number;
  playing: boolean;
  speed: number;
  loop: boolean;
  simMinutes: number;
}

/** Plays a session back through the frame bus. One at a time. */
export class ReplayPlayer {
  private t = 0;
  private playing = false;
  private last = 0;
  private raf = 0;
  private index = -1;
  speed = 1;
  loop = false;

  constructor(
    readonly session: SessionData,
    private onStatus: (s: ReplayStatus) => void,
  ) {}

  start(): void {
    replayCast.clear();
    for (const c of this.session.cast) replayCast.set(c.id, c);
    frameBus.setReplaying(true);
    this.publish(true);
    this.play();
  }

  play(): void {
    if (this.playing) return;
    if (this.t >= this.duration) this.t = 0;
    this.playing = true;
    this.last = performance.now();
    const step = () => {
      if (!this.playing) return;
      const now = performance.now();
      this.t += (now - this.last) * this.speed;
      this.last = now;
      if (this.t >= this.duration) {
        if (this.loop) this.t = 0;
        else {
          this.t = this.duration;
          this.playing = false;
        }
      }
      this.publish();
      if (this.playing) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
    this.status();
  }

  pause(): void {
    this.playing = false;
    cancelAnimationFrame(this.raf);
    this.status();
  }

  seek(t: number): void {
    this.t = Math.max(0, Math.min(this.duration, t));
    this.publish(true);
  }

  get time(): number {
    return this.t;
  }
  get duration(): number {
    return this.session.durationMs;
  }
  get isPlaying(): boolean {
    return this.playing;
  }

  /** Recorded incidents up to the current moment (for the director and captions). */
  incidentsSoFar(): Incident[] {
    const sim = this.session.frames[Math.max(0, this.index)]?.f.simMinutes ?? 0;
    return this.session.incidents.filter((i) => i.simTime <= sim);
  }

  stop(): void {
    this.pause();
    frameBus.setReplaying(false);
    replayCast.clear();
  }

  private lastStatus = 0;
  private publish(force = false): void {
    const i = frameIndexAt(this.session.frames, this.t);
    if (i !== this.index || force) {
      this.index = i;
      const fr = this.session.frames[i];
      if (fr) frameBus.publishReplay({ ...fr.f, paused: !this.playing && fr.f.paused });
    }
    const now = performance.now();
    if (force || now - this.lastStatus > 200) {
      this.lastStatus = now;
      this.status();
    }
  }

  private status(): void {
    this.onStatus({
      sessionId: this.session.id,
      name: this.session.name,
      t: this.t,
      duration: this.duration,
      playing: this.playing,
      speed: this.speed,
      loop: this.loop,
      simMinutes: this.session.frames[Math.max(0, this.index)]?.f.simMinutes ?? this.session.simFrom,
    });
  }
}
