/**
 * The boot screen: the full Artificial Kontrol logo on matte black with a short loading bar, shown while
 * the facility starts up (and for at least a moment, so it never just flickers), then fading out.
 * The logo is sharp from the first frame (no blur-in): index.html paints the same splash before
 * any script loads, and this screen replaces it.
 */
import { useEffect, useState } from 'react';
import { BRAND } from '../brand/assets';
import { started } from '../cloud/updates';
import { useStore } from '../store/store';

const MIN_MS = 1800;

export function BootScreen() {
  const ready = useStore((s) => !!s.world);
  const [minDone, setMinDone] = useState(false);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    // The page's static splash (index.html) was showing until now: this screen looks the same.
    document.getElementById('boot-static')?.remove();
    const t = setTimeout(() => setMinDone(true), MIN_MS);
    return () => clearTimeout(t);
  }, []);
  const leaving = ready && minDone;
  useEffect(() => {
    if (!leaving) return;
    // The app is up: a newly downloaded version now becomes the one the app opens with.
    void started();
    const t = setTimeout(() => setGone(true), 600);
    return () => clearTimeout(t);
  }, [leaving]);
  if (gone) return null;
  return (
    <div className={`boot ${leaving ? 'out' : ''}`} role="status" aria-label="Artificial Kontrol is starting">
      <img src={BRAND.logo} alt="Artificial Kontrol" className="boot-logo" />
      <div className="boot-bar">
        <i />
      </div>
      <div className="boot-text">{ready ? 'SYSTEM READY' : 'INITIALISING LEVEL B-3'}</div>
    </div>
  );
}
