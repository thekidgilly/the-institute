import { formatSimTime, type Incident } from '@institute/shared';
import type { ReactNode } from 'react';
import { focusMap } from '../game/PhaserGame';
import { useStore, type SectionId } from '../store/store';
import { BRAND } from '../brand/assets';
import { MapMenu } from './MapMenu';

const ICONS: Record<SectionId, ReactNode> = {
  facility: <path d="M3 21V8l9-5 9 5v13M7 21v-6h4v6M13 12h4v4h-4z" />,
  people: <path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a7 7 0 0 1 14 0v1M17 11a3 3 0 1 0 0-6M22 21v-1a5 5 0 0 0-4-4.9" />,
  experiments: <path d="M9 3h6M10 3v6L4 19a1.5 1.5 0 0 0 1.3 2h13.4a1.5 1.5 0 0 0 1.3-2L14 9V3M7 15h10" />,
  // Proctor: a speech bubble with a flask's line inside (talk an experiment through).
  proctor: <path d="M4 5h16v11H11l-5 4v-4H4zM10 8h4M11 8v2.5L8.5 14h7L13 10.5V8" />,
  cameras: <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v2M4.9 4.9l1.4 1.4M19.1 4.9l-1.4 1.4" />,
  editor: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6M14 17h6" />,
  log: <path d="M3 4h18v4H3zM5 8v12h14V8M10 12h4" />,
  settings: <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />,
};

/** Five sections: the map, Proctor (the research assistant; the experiments open from it), the Command Center (the Doctor's god mode: cameras, log, his looks, controls), the Library (everything to add) and settings. */
export const SECTIONS: { id: SectionId; label: string }[] = [
  { id: 'facility', label: 'Facility' },
  { id: 'proctor', label: 'Proctor' },
  { id: 'cameras', label: 'Command Center' },
  { id: 'editor', label: 'Library' },
  { id: 'settings', label: 'Settings' },
];

export function NavRail() {
  const section = useStore((s) => s.section);
  const setSection = useStore((s) => s.setSection);
  return (
    <nav className="rail" aria-label="Sections">
      {SECTIONS.map((s) => (
        <button key={s.id} className={section === s.id || (s.id === 'proctor' && section === 'experiments') ? 'on' : ''} onClick={() => setSection(s.id)} title={s.label}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            {ICONS[s.id]}
          </svg>
          <span>{s.label}</span>
        </button>
      ))}
    </nav>
  );
}

export function TopBar() {
  const world = useStore((s) => s.world);
  const settings = world?.settings;
  const events = world?.activeEvents ?? [];
  // The clock lives in the menu now; the header is the logo.
  return (
    <header className="topbar">
      <div className="brand-lockup">
        <img src={BRAND.header} alt="Artificial Kontrol — Behavioral Research System" />
      </div>
      <div className="spacer" />
      {events.map((e) => (
        <span key={e.kind} className="badge red hide-sm">
          {e.kind.replace('-', ' ')}
        </span>
      ))}
      {settings?.facilityFrozen && <span className="badge blue hide-sm">Facility frozen</span>}
      <MapMenu />
    </header>
  );
}

export function Ticker() {
  const incidents = useStore((s) => s.incidents);
  const setSection = useStore((s) => s.setSection);
  const section = useStore((s) => s.section);
  const shown = incidents.filter((i) => i.severity >= 1).slice(-8).reverse();
  return (
    <footer className="ticker">
      <span className="lbl">● LIVE</span>
      <div className="items">
        {shown.length === 0 && <span className="muted">No incidents logged yet.</span>}
        {shown.map((i) => (
          <span key={i.id} className="item" onClick={() => section !== 'log' && setSection('log')}>
            <span className="num">#{String(i.number).padStart(4, '0')}</span>
            {formatSimTime(i.simTime)} · {i.summary}
          </span>
        ))}
      </div>
    </footer>
  );
}

export function focusIncident(i: Incident) {
  const w = useStore.getState().world;
  const room = w?.facility.rooms.find((r) => r.id === i.roomId);
  if (room) focusMap(room.bounds.x + room.bounds.w / 2, room.bounds.y + room.bounds.h / 2, 2.2);
}
