import { CLEARANCE_LABELS, areaAt } from '@institute/shared';
import { useStore } from '../../store/store';
import { useState } from 'react';
import { focusRoom } from '../../game/PhaserGame';
import { SectionTitle } from '../components/ui';
import { FacilityControls } from './DirectorSection';

export function FacilitySection() {
  const world = useStore((s) => s.world);
  const selection = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  const [tab, setTab] = useState<'rooms' | 'controls'>('rooms');
  if (!world) return null;
  const tabs = (
    <div className="tabs">
      <button className={tab === 'rooms' ? 'on' : ''} onClick={() => setTab('rooms')}>
        Rooms
      </button>
      <button className={tab === 'controls' ? 'on' : ''} onClick={() => setTab('controls')}>
        Controls &amp; events
      </button>
    </div>
  );
  if (tab === 'controls')
    return (
      <>
        {tabs}
        <FacilityControls />
      </>
    );
  const floor = world.facility.floors[0];
  const occupants = (roomId: string) => world.characters.filter((c) => c.status === 'active' && areaAt(floor, c.position.x, c.position.y) === roomId);
  return (
    <>
      {tabs}
      <p className="muted small">
        {floor.name} · {world.facility.rooms.length} rooms · {world.facility.doors.length} doors. Pick a room to fly to it. On the map, tap a room once to light it up and again to open it.
      </p>
      <SectionTitle>Rooms</SectionTitle>
      <div className="list">
        {world.facility.rooms.map((r) => {
          const occ = occupants(r.id);
          const locked = world.facility.doors.filter((d) => (d.areaA === r.id || d.areaB === r.id) && d.locked).length;
          return (
            <button
              key={r.id}
              className={`row ${selection?.kind === 'room' && selection.id === r.id ? 'on' : ''}`}
              onClick={() => {
                select({ kind: 'room', id: r.id });
                // On a phone the list covers the map: close it so the room is in view.
                if (window.matchMedia('(max-width: 760px), (max-height: 520px)').matches) useStore.getState().openSection(null);
                focusRoom(r.id);
              }}
            >
              <span className="mono small muted" style={{ width: 44 }}>
                {r.code}
              </span>
              <span className="grow">
                <div className="name">{r.name}</div>
                <div className="sub">
                  {occ.length ? occ.map((c) => c.firstName).join(', ') : 'Empty'}
                </div>
              </span>
              {locked > 0 && <span className="tag red">{locked} locked</span>}
              <span className={`tag ${r.accessLevel >= 2 ? 'director' : ''}`} title={CLEARANCE_LABELS[r.accessLevel]}>
                L{r.accessLevel}
              </span>
            </button>
          );
        })}
      </div>
      <SectionTitle>Clearance levels</SectionTitle>
      <div className="kv">
        {([0, 1, 2, 3] as const).map((l) => (
          <div key={l} style={{ display: 'contents' }}>
            <dt>Level {l}</dt>
            <dd>{CLEARANCE_LABELS[l]}</dd>
          </div>
        ))}
      </div>
      <p className="muted small">Characters can only path through doors at or below their clearance. Locked doors stop everyone.</p>
    </>
  );
}
