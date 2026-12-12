/**
 * The composition frame for Institute Studios: the largest rectangle of the chosen aspect that
 * fits in the visible stage. The main camera renders only inside it while it is shown (see
 * FacilityScene.applyFrame), so what you see is exactly what is recorded.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { aspectRatio, fitRect, formatDuration, outputSize } from '../studio/formats';
import { useStudio } from '../store/studio';

export function StudioFrame({ left, right }: { left: boolean; right: boolean }) {
  const area = useRef<HTMLDivElement>(null);
  const aspect = useStudio((s) => s.settings.aspect);
  const quality = useStudio((s) => s.settings.quality);
  const status = useStudio((s) => s.status);
  const elapsed = useStudio((s) => s.elapsedMs);
  const replay = useStudio((s) => s.replay);
  const cut = useStudio((s) => s.lastCut);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      const el = area.current;
      const canvas = document.querySelector('.canvas-host canvas');
      if (!el || !canvas) return;
      const a = el.getBoundingClientRect();
      const c = canvas.getBoundingClientRect();
      const inner = { x: a.left - c.left + 16, y: a.top - c.top + 16, w: a.width - 32, h: a.height - 32 };
      const r = fitRect(inner, aspectRatio(aspect));
      setBox({ x: r.x - (a.left - c.left), y: r.y - (a.top - c.top), w: r.w, h: r.h });
      const prev = useStudio.getState().frameRect;
      if (!prev || prev.x !== r.x || prev.y !== r.y || prev.w !== r.w || prev.h !== r.h) useStudio.setState({ frameRect: r });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (area.current) ro.observe(area.current);
    window.addEventListener('resize', measure);
    const t = setTimeout(measure, 300);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
      clearTimeout(t);
    };
  }, [aspect, left, right]);

  const out = outputSize(aspect, quality);
  const rec = status === 'recording' || status === 'paused';
  return (
    <div ref={area} className={`studio-area ${left ? 'l' : ''} ${right ? 'r' : ''}`} aria-hidden="true">
      {box && (
        <div className={`studio-frame ${rec ? 'rec' : ''}`} style={{ left: box.x, top: box.y, width: box.w, height: box.h }}>
          <span className="sf-tl">
            {rec ? (
              <>
                <b className={status === 'paused' ? 'paused' : ''}>●</b> {status === 'paused' ? 'PAUSED' : 'REC'} {formatDuration(elapsed)}
              </>
            ) : (
              'FRAME'
            )}
            {replay && <i> · REPLAY</i>}
          </span>
          <span className="sf-tr">
            {aspect} · {out.w}×{out.h}
          </span>
          {cut && <span className="sf-bl">DIRECTOR · {cut}</span>}
        </div>
      )}
    </div>
  );
}
