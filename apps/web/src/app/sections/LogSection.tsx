/** The record: incidents the facility logged, and every action you took (with undo). */
import { useState } from 'react';
import { ArchiveSection } from './ArchiveSection';
import { DirectorLog } from './DirectorSection';

export function LogSection() {
  const [tab, setTab] = useState<'incidents' | 'actions'>('incidents');
  return (
    <>
      <div className="tabs">
        <button className={tab === 'incidents' ? 'on' : ''} onClick={() => setTab('incidents')}>
          Incidents
        </button>
        <button className={tab === 'actions' ? 'on' : ''} onClick={() => setTab('actions')}>
          Your actions
        </button>
      </div>
      {tab === 'incidents' ? <ArchiveSection /> : <DirectorLog />}
    </>
  );
}
