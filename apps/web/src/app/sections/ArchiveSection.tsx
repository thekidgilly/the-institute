import { displayName, formatSimTime, INCIDENT_CATEGORIES, incidentReport, incidentsToCsv, type Incident, type IncidentQuery } from '@institute/shared';
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../../store/store';
import { focusIncident } from '../Chrome';
import { SectionTitle, SourceTag } from '../components/ui';
import { download } from '../download';

const PERIODS: { id: string; label: string; minutes?: number }[] = [
  { id: 'all', label: 'All time' },
  { id: 'hour', label: 'Last sim hour', minutes: 60 },
  { id: 'day', label: 'Last sim day', minutes: 1440 },
  { id: 'week', label: 'Last 7 sim days', minutes: 1440 * 7 },
];

export function ArchiveSection() {
  const host = useStore((s) => s.host);
  const world = useStore((s) => s.world);
  const live = useStore((s) => s.incidents);
  const toast = useStore((s) => s.toast);
  const [text, setText] = useState('');
  const [cat, setCat] = useState<string>('notable');
  const [person, setPerson] = useState('');
  const [room, setRoom] = useState('');
  const [period, setPeriod] = useState('all');
  const [open, setOpen] = useState<string | null>(null);
  const [results, setResults] = useState<Incident[] | null>(null);
  const [busy, setBusy] = useState(false);
  const now = useStore((s) => s.lastFrameSim) || world?.clock.simMinutes || 0;

  const query = useMemo<IncidentQuery>(() => {
    const p = PERIODS.find((x) => x.id === period);
    return {
      text: text || undefined,
      category: (cat === 'all' ? undefined : cat) as IncidentQuery['category'],
      characterId: person || undefined,
      roomId: room || undefined,
      fromSim: p?.minutes ? Math.max(0, now - p.minutes) : undefined,
      limit: 300,
    };
    // The period is relative to "now" when the filters change, not on every tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, cat, person, room, period]);

  // Search the full archive (debounced). New incidents arriving live trigger a refresh too.
  const newest = live.length ? live[live.length - 1].number : 0;
  useEffect(() => {
    if (!host) return;
    let cancelled = false;
    const t = setTimeout(() => {
      setBusy(true);
      host
        .searchIncidents(query)
        .then((r) => !cancelled && setResults(r))
        .catch(() => !cancelled && setResults(null))
        .finally(() => !cancelled && setBusy(false));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [host, query, Math.floor(newest / 10)]);

  const list = results ?? [...live].reverse().filter((i) => (cat === 'notable' ? i.severity >= 1 : cat === 'all' || i.category === cat));
  const ctx = useMemo(() => ({ characters: world?.characters ?? [], rooms: world?.facility.rooms ?? [] }), [world?.characters, world?.facility.rooms]);
  const name = (id: string) => {
    const c = world?.characters.find((x) => x.id === id);
    return c ? displayName(c) : 'Unknown';
  };
  const roomName = (i: Incident) => world?.facility.rooms.find((r) => r.id === i.roomId)?.name;
  const stamp = () => formatSimTime(now).replace(/[^A-Za-z0-9]+/g, '-');

  const exportAll = async (kind: 'csv' | 'json' | 'report') => {
    if (!host) return;
    // Exports cover everything that matches, not just the 300 on screen.
    const all = await host.searchIncidents({ ...query, limit: 2000 }).catch(() => list);
    if (kind === 'csv') download(`institute-incidents-${stamp()}.csv`, incidentsToCsv(all, ctx), 'text/csv');
    else if (kind === 'json') download(`institute-incidents-${stamp()}.json`, JSON.stringify(all, null, 2), 'application/json');
    else download(`institute-report-${stamp()}.md`, incidentReport(all, ctx, 'Incident report · The Institute'), 'text/markdown');
    toast(`Exported ${all.length} incidents`, 'ok');
  };

  const dailyReport = async () => {
    if (!host) return;
    const all = await host.searchIncidents({ fromSim: Math.max(0, now - 1440), limit: 2000 });
    download(`institute-daily-report-${stamp()}.md`, incidentReport(all, ctx, `Daily report · ${formatSimTime(now)}`), 'text/markdown');
    toast('Daily report generated', 'ok');
  };

  return (
    <>
      <input className="text" style={{ width: '100%', marginBottom: 8 }} placeholder="Search summaries, dialogue and names" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="grid2">
        <label className="field">
          <span>Category</span>
          <select value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="notable">Notable</option>
            <option value="all">Everything</option>
            {INCIDENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>When</span>
          <select value={period} onChange={(e) => setPeriod(e.target.value)}>
            {PERIODS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Person</span>
          <select value={person} onChange={(e) => setPerson(e.target.value)}>
            <option value="">Anyone</option>
            {world?.characters.map((c) => (
              <option key={c.id} value={c.id}>
                {displayName(c)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Location</span>
          <select value={room} onChange={(e) => setRoom(e.target.value)}>
            <option value="">Anywhere</option>
            {world?.facility.rooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="btn-row">
        <button className="btn" onClick={() => void exportAll('csv')}>
          Export CSV
        </button>
        <button className="btn" onClick={() => void exportAll('json')}>
          Export JSON
        </button>
        <button className="btn" onClick={() => void exportAll('report')}>
          Report
        </button>
        <button className="btn primary" onClick={() => void dailyReport()}>
          Daily report
        </button>
      </div>
      <SectionTitle>
        {busy ? 'Searching…' : `Matches · ${list.length}${list.length >= 300 ? '+' : ''}`}
      </SectionTitle>
      {list.length === 0 && <p className="muted">Nothing matches these filters.</p>}
      {list.map((i) => (
        <div key={i.id} className="entry" style={{ cursor: 'pointer' }} onClick={() => (setOpen(open === i.id ? null : i.id), focusIncident(i))}>
          <div className="meta">
            #{String(i.number).padStart(4, '0')} · {formatSimTime(i.simTime)} · {i.category}
            {roomName(i) ? ` · ${roomName(i)}` : ''} <SourceTag source={i.source} />
          </div>
          <div>{i.summary}</div>
          {open === i.id && (
            <>
              {i.participants.length > 0 && <div className="small muted">Participants: {i.participants.map(name).join(', ')}</div>}
              {i.dialogue.length > 0 && (
                <ul className="dialogue">
                  {i.dialogue.map((d, k) => (
                    <li key={k}>
                      <b>{name(d.speakerId).split(' ').slice(-1)[0]}:</b> {d.text}
                    </li>
                  ))}
                </ul>
              )}
              {i.experimentId && <div className="small muted">Experiment: {world?.experiments?.find((e) => e.id === i.experimentId)?.name ?? i.experimentId}</div>}
              {i.recordingId && <div className="small muted">Recording: {i.recordingId}</div>}
              <div className="small muted">Logged {new Date(i.realTime).toLocaleString()}</div>
            </>
          )}
        </div>
      ))}
    </>
  );
}
