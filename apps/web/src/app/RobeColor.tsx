/**
 * The Head Doctor's one customisation: the colour of his hooded robe. Quick swatches plus a free
 * colour picker (committed when the picker closes, so dragging it doesn't flood the undo history).
 */
import { useEffect, useRef } from 'react';
import { ROBE_DEFAULT, ROBE_SWATCHES } from '../game/art/doctorRobe';

export function RobeColor({ value, onPick }: { value: string | undefined; onPick: (color: string) => void }) {
  const current = (value ?? ROBE_DEFAULT).toLowerCase();
  const ref = useRef<HTMLInputElement>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const done = () => pick.current(el.value);
    el.addEventListener('change', done);
    return () => el.removeEventListener('change', done);
  }, []);
  return (
    <div className="robe-colors">
      {ROBE_SWATCHES.map((s) => (
        <button key={s.color} className={`robe-swatch ${current === s.color ? 'on' : ''}`} title={s.name} aria-label={`${s.name} robe`} onClick={() => onPick(s.color)}>
          <span style={{ background: s.color }} />
          <small>{s.name}</small>
        </button>
      ))}
      <label className={`robe-swatch custom ${ROBE_SWATCHES.some((s) => s.color === current) ? '' : 'on'}`} title="Any colour">
        <input ref={ref} type="color" defaultValue={current} aria-label="Any robe colour" />
        <small>Custom</small>
      </label>
    </div>
  );
}
