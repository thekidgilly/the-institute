/** Building view cycling (V) and the stream-camera shortcut on the map. */
import { BUILDING_VIEWS, useStore } from '../store/store';
import { openStreamCam } from '../store/streamcam';

export function cycleBuildingView(): void {
  const st = useStore.getState();
  const i = BUILDING_VIEWS.findIndex((v) => v.id === st.visuals.building);
  st.setVisual('building', BUILDING_VIEWS[(i + 1) % BUILDING_VIEWS.length].id);
  st.toast(`View: ${BUILDING_VIEWS[(i + 1) % BUILDING_VIEWS.length].label}`, 'info');
}

/** The streaming-camera shortcut on the map, offered while the Director's Command or the Head
 * Doctor is selected. (The building view itself is in the top bar's menu, or V.) */
export function ViewSwitch({ shifted }: { shifted: boolean }) {
  const camOn = useStore((s) => {
    const sel = s.selection;
    if (!sel || !s.world) return false;
    if (sel.kind === 'room') return s.world.facility.objects.some((o) => o.roomId === sel.id && o.type === 'stream-desk');
    if (sel.kind === 'character') return s.world.characters.find((c) => c.id === sel.id)?.kind === 'director';
    return false;
  });
  if (!camOn) return null;
  return (
    <div className={`view-switch ${shifted ? 'shifted' : ''}`}>
      <button className="stream-btn" title="Front-facing webcam view of the Head Doctor at his streaming desk" onClick={() => openStreamCam()}>
        ● Stream cam
      </button>
    </div>
  );
}
