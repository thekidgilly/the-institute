/** A small switch on the map for the building view (also V to cycle). */
import { BUILDING_VIEWS, useStore } from '../store/store';
import { openStreamCam } from '../store/streamcam';

export function cycleBuildingView(): void {
  const st = useStore.getState();
  const i = BUILDING_VIEWS.findIndex((v) => v.id === st.visuals.building);
  st.setVisual('building', BUILDING_VIEWS[(i + 1) % BUILDING_VIEWS.length].id);
  st.toast(`View: ${BUILDING_VIEWS[(i + 1) % BUILDING_VIEWS.length].label}`, 'info');
}

export function ViewSwitch({ shifted }: { shifted: boolean }) {
  const view = useStore((s) => s.visuals.building);
  const setVisual = useStore((s) => s.setVisual);
  // The streaming camera is offered while the Director's Command or the Head Doctor is selected.
  const camOn = useStore((s) => {
    const sel = s.selection;
    if (!sel || !s.world) return false;
    if (sel.kind === 'room') return s.world.facility.objects.some((o) => o.roomId === sel.id && o.type === 'stream-desk');
    if (sel.kind === 'character') return s.world.characters.find((c) => c.id === sel.id)?.kind === 'director';
    return false;
  });
  return (
    <div className={`view-switch seg ${shifted ? 'shifted' : ''}`} role="group" aria-label="Building view">
      {BUILDING_VIEWS.map((v) => (
        <button key={v.id} className={view === v.id ? 'on' : ''} title={v.sub} onClick={() => setVisual('building', v.id)}>
          {v.label}
        </button>
      ))}
      <button className="view-cycle" title="Change the building view" onClick={cycleBuildingView}>
        View · {BUILDING_VIEWS.find((v) => v.id === view)?.label ?? 'Auto'}
      </button>
      {camOn && (
        <button className="stream-btn" title="Front-facing webcam view of the Head Doctor at his streaming desk" onClick={() => openStreamCam()}>
          ● Stream cam
        </button>
      )}
    </div>
  );
}
