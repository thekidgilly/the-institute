/**
 * The surveillance wall: a grid of monitor bezels over the stage. The middle of every bezel is
 * transparent; the Phaser scene draws a live CCTV camera into exactly that rectangle (see
 * game/SurveillanceRig.ts). This component measures the rectangles, draws the on-screen
 * captions (camera name, timestamp, REC, people in view, speech, event badges) and handles
 * selection, zoom and tracking.
 */
import { formatSimTime, type Character, type Incident, type SurveillanceCamera } from '@institute/shared';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cameraCode, cameraFor, defaultFeeds, inView } from '../game/camera/surveillance';
import { getScene } from '../game/PhaserGame';
import { frameBus, useStore } from '../store/store';
import { setTrackedFeed, useSurveillance } from '../store/surveillance';

/** Incidents in a room within this many real seconds light up that room's monitors. */
export const EVENT_WINDOW_MS = 30_000;

export function cameraLabel(cam: SurveillanceCamera | undefined, names: Record<string, string>): string {
  if (!cam) return 'NO SIGNAL';
  const custom = names[cam.id];
  return custom ? `${cameraCode(cam)} · ${custom}` : cam.name;
}

export const personName = (c: Character) => (c.kind === 'subject' ? `${c.firstName} ${c.subjectNumber ?? ''}`.trim() : `${c.title ? c.title + ' ' : ''}${c.lastName}`);

interface FeedInfo {
  people: string[];
  speech?: { who: string; text: string };
  events: Incident[];
}

function useTick(ms: number): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((x) => x + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
  return n;
}

export function SurveillanceWall({ withInspector }: { withInspector: boolean }) {
  const s = useSurveillance();
  const world = useStore((st) => st.world);
  const incidents = useStore((st) => st.incidents);
  const select = useStore((st) => st.select);
  const tick = useTick(250);
  const cells = useRef<(HTMLDivElement | null)[]>([]);
  const facility = world?.facility;
  const floor = facility?.floors[0];
  const cams = facility?.cameras;

  useEffect(() => {
    if (cams) useSurveillance.getState().ensureFeeds(defaultFeeds(cams, 9));
  }, [cams]);

  // Measure each monitor's window relative to the canvas, whenever anything could move it.
  useLayoutEffect(() => {
    const measure = () => {
      const canvas = document.querySelector('.canvas-host canvas');
      const cr = canvas?.getBoundingClientRect();
      const st = useSurveillance.getState();
      for (let i = 0; i < 9; i++) {
        const el = cells.current[i];
        const win = el?.querySelector('.mon-window') as HTMLElement | null;
        if (!cr || !win || i >= st.layout) {
          st.setRect(i, null);
          continue;
        }
        const r = win.getBoundingClientRect();
        st.setRect(i, { x: Math.round(r.left - cr.left), y: Math.round(r.top - cr.top), w: Math.round(r.width), h: Math.round(r.height) });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    for (const el of cells.current) if (el) ro.observe(el);
    const canvas = document.querySelector('.canvas-host');
    if (canvas) ro.observe(canvas);
    window.addEventListener('resize', measure);
    // Panels slide in with an animation; measure again once it has settled.
    const t = setTimeout(measure, 300);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
      clearTimeout(t);
    };
  }, [s.layout, withInspector]);

  // Tracking: keep monitor 1 on whichever camera sees the tracked person.
  useEffect(() => {
    if (!s.trackId || !cams || !floor) return;
    const p = getScene()?.characterPositions().find((c) => c.id === s.trackId);
    if (!p) return;
    const cam = cameraFor(cams, floor, p);
    if (cam) setTrackedFeed(cam.id);
  }, [tick, s.trackId, cams, floor]);

  const info = useMemo(() => {
    const out = new Map<string, FeedInfo>();
    if (!facility || !floor || !world) return out;
    const pos = getScene()?.characterPositions() ?? [];
    const byId = new Map(world.characters.map((c) => [c.id, c]));
    const now = Date.now();
    const recent = incidents.filter((i) => i.roomId && now - Date.parse(i.realTime) < EVENT_WINDOW_MS);
    for (const id of new Set(s.feeds.slice(0, s.layout))) {
      const cam = facility.cameras.find((c) => c.id === id);
      if (!cam) continue;
      const seen = pos.filter((p) => inView(cam, facility, floor, p));
      const talker = seen.find((p) => p.speech);
      const tc = talker ? byId.get(talker.id) : undefined;
      out.set(id, {
        people: seen.map((p) => p.id),
        speech: talker?.speech && tc ? { who: personName(tc), text: talker.speech } : undefined,
        events: cam.roomId ? recent.filter((i) => i.roomId === cam.roomId).slice(-3) : [],
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, facility, floor, world, incidents, s.feeds, s.layout]);

  const simMinutes = frameBus.latest?.simMinutes ?? world?.clock.simMinutes ?? 0;
  const secs = Math.floor((simMinutes % 1) * 60);
  const stamp = `${formatSimTime(simMinutes)}:${String(secs).padStart(2, '0')}`;
  const tracked = s.trackId ? world?.characters.find((c) => c.id === s.trackId) : undefined;
  const cols = s.layout === 1 ? 1 : s.layout === 4 ? 2 : 3;

  return (
    <div className={`wall ${withInspector ? 'with-inspector' : ''}`} style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${cols}, 1fr)` }} data-layout={s.layout}>
      {Array.from({ length: s.layout }, (_, i) => {
        const cam = facility?.cameras.find((c) => c.id === s.feeds[i]);
        const fi = cam ? info.get(cam.id) : undefined;
        const severity = Math.max(0, ...(fi?.events.map((e) => e.severity) ?? [0]));
        return (
          <div
            key={i}
            ref={(el) => {
              cells.current[i] = el;
            }}
            className={`monitor ${s.selected === i ? 'on' : ''} ${severity >= 2 ? 'alert' : ''}`}
            onClick={() => s.select(i)}
            onWheel={(e) => s.setZoom(i, (s.zoom[i] ?? 1) * (e.deltaY > 0 ? 0.9 : 1.1))}
            data-slot={i}
            data-camera={cam?.id ?? ''}
          >
            <div className="mon-window">
              <div className="mon-top">
                <span className="rec">● REC</span>
                <span className="mon-name">{cameraLabel(cam, s.names)}</span>
                <span className="mon-time">{stamp}</span>
              </div>
              {fi?.speech && (
                <div className="mon-caption">
                  <b>{fi.speech.who}:</b> {fi.speech.text}
                </div>
              )}
              <div className="mon-bottom">
                <span className="mon-count">{cam ? `${fi?.people.length ?? 0} IN VIEW` : ''}</span>
                {i === 0 && tracked && (
                  <button
                    className="mon-track"
                    onClick={(e) => {
                      e.stopPropagation();
                      select({ kind: 'character', id: tracked.id });
                    }}
                  >
                    ◎ TRACKING {personName(tracked).toUpperCase()}
                  </button>
                )}
                <span className="grow" />
                {fi?.events.map((ev) => (
                  <span key={ev.id} className={`mon-event sev${ev.severity}`} title={ev.summary}>
                    {ev.category.toUpperCase()}
                  </span>
                ))}
                {(s.zoom[i] ?? 1) !== 1 && <span className="mon-zoom">×{(s.zoom[i] ?? 1).toFixed(1)}</span>}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
