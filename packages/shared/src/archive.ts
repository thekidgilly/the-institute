/**
 * Incident archive: search, export and automatic reports. Pure functions shared by the server
 * (searching SQLite rows) and the browser (preview mode and downloads).
 */
import { displayName, type Character } from './types/character';
import type { Room } from './types/facility';
import type { Incident, IncidentCategory } from './types/records';
import { formatSimTime } from './util';

export interface IncidentQuery {
  /** Free text: summary, dialogue, participant names. */
  text?: string;
  category?: IncidentCategory | 'notable';
  characterId?: string;
  roomId?: string;
  experimentId?: string;
  /** Simulation minutes, inclusive. */
  fromSim?: number;
  toSim?: number;
  minSeverity?: number;
  limit?: number;
  /** Only incidents numbered below this (paging, newest first). */
  before?: number;
}

export interface ArchiveContext {
  characters: Pick<Character, 'id' | 'firstName' | 'lastName' | 'title'>[];
  rooms: Pick<Room, 'id' | 'name' | 'code'>[];
}

function nameOf(ctx: ArchiveContext | undefined, id: string): string {
  const c = ctx?.characters.find((x) => x.id === id);
  return c ? displayName(c) : id;
}

export function matchIncident(i: Incident, q: IncidentQuery, ctx?: ArchiveContext): boolean {
  if (q.before !== undefined && i.number >= q.before) return false;
  if (q.category === 'notable') {
    if (i.severity < 1) return false;
  } else if (q.category && i.category !== q.category) return false;
  if (q.characterId && !i.participants.includes(q.characterId) && !i.dialogue.some((d) => d.speakerId === q.characterId)) return false;
  if (q.roomId && i.roomId !== q.roomId) return false;
  if (q.experimentId && i.experimentId !== q.experimentId) return false;
  if (q.fromSim !== undefined && i.simTime < q.fromSim) return false;
  if (q.toSim !== undefined && i.simTime > q.toSim) return false;
  if (q.minSeverity !== undefined && i.severity < q.minSeverity) return false;
  const text = q.text?.trim().toLowerCase();
  if (text) {
    const hay = [i.summary, i.category, ...i.dialogue.map((d) => d.text), ...i.participants.map((p) => nameOf(ctx, p))].join(' \n ').toLowerCase();
    // Every word must appear somewhere.
    if (!text.split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  return true;
}

/** Newest first. */
export function searchIncidents(list: Incident[], q: IncidentQuery, ctx?: ArchiveContext): Incident[] {
  const out: Incident[] = [];
  const limit = q.limit ?? 200;
  for (let k = list.length - 1; k >= 0 && out.length < limit; k--) if (matchIncident(list[k], q, ctx)) out.push(list[k]);
  return out.sort((a, b) => b.number - a.number);
}

const csvCell = (v: string | number | undefined): string => {
  const s = v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function incidentsToCsv(list: Incident[], ctx?: ArchiveContext): string {
  const head = ['number', 'sim_time', 'real_time', 'category', 'severity', 'room', 'participants', 'summary', 'dialogue', 'experiment', 'recording', 'source'];
  const rows = list.map((i) =>
    [
      i.number,
      formatSimTime(i.simTime),
      i.realTime,
      i.category,
      i.severity,
      ctx?.rooms.find((r) => r.id === i.roomId)?.name ?? i.roomId ?? '',
      i.participants.map((p) => nameOf(ctx, p)).join('; '),
      i.summary,
      i.dialogue.map((d) => `${nameOf(ctx, d.speakerId)}: ${d.text}`).join(' | '),
      i.experimentId ?? '',
      i.recordingId ?? '',
      i.source,
    ]
      .map(csvCell)
      .join(','),
  );
  return [head.join(','), ...rows].join('\n');
}

/**
 * A readable report over a set of incidents: totals, who was most involved, the notable
 * moments with their dialogue, and every conversation's first lines.
 */
export function incidentReport(list: Incident[], ctx: ArchiveContext, title = 'Incident report'): string {
  const sorted = [...list].sort((a, b) => a.number - b.number);
  const lines: string[] = [`# ${title}`, ''];
  if (!sorted.length) return [...lines, 'No incidents match.'].join('\n');
  lines.push(`Period: ${formatSimTime(sorted[0].simTime)} to ${formatSimTime(sorted[sorted.length - 1].simTime)} · ${sorted.length} incidents`, '');

  const byCat = new Map<string, number>();
  const byPerson = new Map<string, number>();
  const byRoom = new Map<string, number>();
  for (const i of sorted) {
    byCat.set(i.category, (byCat.get(i.category) ?? 0) + 1);
    for (const p of i.participants) byPerson.set(p, (byPerson.get(p) ?? 0) + 1);
    if (i.roomId) byRoom.set(i.roomId, (byRoom.get(i.roomId) ?? 0) + 1);
  }
  const top = <K,>(m: Map<K, number>, n = 5) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
  lines.push('## Summary', '');
  for (const [c, n] of top(byCat, 20)) lines.push(`- ${c}: ${n}`);
  lines.push('', '## Most involved', '');
  for (const [p, n] of top(byPerson)) lines.push(`- ${nameOf(ctx, p)}: ${n}`);
  lines.push('', '## Busiest locations', '');
  for (const [r, n] of top(byRoom)) lines.push(`- ${ctx.rooms.find((x) => x.id === r)?.name ?? r}: ${n}`);

  const notable = sorted.filter((i) => i.severity >= 2 || i.category === 'experiment' || i.category === 'director');
  if (notable.length) {
    lines.push('', '## Notable moments', '');
    for (const i of notable.slice(-25)) {
      lines.push(`### #${String(i.number).padStart(4, '0')} · ${formatSimTime(i.simTime)} · ${i.category}`, '', i.summary);
      for (const d of i.dialogue) lines.push(`> **${nameOf(ctx, d.speakerId)}:** ${d.text}`);
      lines.push('');
    }
  }
  const convos = sorted.filter((i) => i.category === 'conversation' && i.dialogue.length);
  if (convos.length) {
    lines.push('', '## Conversations', '');
    for (const i of convos.slice(-30)) {
      lines.push(`- ${formatSimTime(i.simTime)} · ${i.summary}`);
      for (const d of i.dialogue.slice(0, 3)) lines.push(`  - ${nameOf(ctx, d.speakerId)}: "${d.text}"`);
    }
  }
  return lines.join('\n');
}
