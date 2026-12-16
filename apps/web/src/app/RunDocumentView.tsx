/**
 * The experiment report document: a finished run written up on Artificial Kontrol letterhead
 * (summary, overview, participants, results, findings, highlights, turning points, relationships,
 * recommendations), opened over everything. It can be exported as a standalone HTML page.
 */
import { displayName, formatSimTime, type Character, type Experiment, type ExperimentRun, type RunDocument, type WorldView } from '@institute/shared';
import { useRef } from 'react';
import { BRAND } from '../brand/assets';
import { runKey, useReports, writeRunDocument } from '../proctor/report';
import { useStore } from '../store/store';
import { download } from './download';
import { characterThumb, VERDICT } from './sections/ExperimentBoard';

export function RunDocumentView() {
  const open = useReports((s) => s.open);
  const writing = useReports((s) => s.writing);
  const world = useStore((s) => s.world);
  const article = useRef<HTMLElement>(null);
  if (!open || !world) return null;
  const ex = world.experiments.find((e) => e.id === open.experimentId);
  const run = ex?.runs?.find((r) => r.runNumber === open.runNumber);
  const close = () => useReports.setState({ open: null });
  if (!ex || !run) return null;
  const doc = run.document;
  const busy = writing.includes(runKey(ex.id, run.runNumber));
  return (
    <div className="rdoc-backdrop" role="dialog" aria-label={`Report: ${ex.name}`}>
      <div className="rdoc-bar">
        <button className="btn" onClick={close}>
          ✕ Close
        </button>
        <span className="grow" />
        {doc && (
          <>
            <button className="btn" disabled={busy} onClick={() => void writeRunDocument(ex.id, run.runNumber)}>
              {busy ? 'Rewriting…' : 'Rewrite'}
            </button>
            <button className="btn primary" onClick={() => void exportDocument(article.current, `${ex.name} run ${run.runNumber} report`)}>
              Export
            </button>
          </>
        )}
      </div>
      <div className="rdoc-scroll">
        {doc ? (
          <Document ref={article} world={world} ex={ex} run={run} doc={doc} />
        ) : (
          <div className="rdoc rdoc-pending">
            <Letterhead docNo={docNumber(ex, run)} />
            <div className="rdoc-wait">
              {busy ? (
                <>
                  <i className="rdoc-spinner" />
                  <b>Proctor is writing the report</b>
                  <p className="small muted">Reading the run’s dialogue, events and results. This takes about half a minute.</p>
                </>
              ) : (
                <>
                  <b>No report for this run yet</b>
                  <button className="btn primary" onClick={() => void writeRunDocument(ex.id, run.runNumber, { quiet: true })}>
                    Write the report
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function docNumber(ex: Experiment, run: ExperimentRun): string {
  let h = 0;
  for (const ch of ex.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `AK-EXP-${String(h % 10000).padStart(4, '0')}-R${String(run.runNumber).padStart(2, '0')}`;
}

function Letterhead({ docNo, date }: { docNo: string; date?: string }) {
  return (
    <header className="rdoc-letterhead">
      <div className="rdoc-lh-row">
        <img className="rdoc-logo" src={BRAND.header} alt="Artificial Kontrol — Behavioral Research System" />
        <div className="rdoc-lh-right">
          <span>Experiment report</span>
          <b>{docNo}</b>
        </div>
      </div>
      <div className="rdoc-rule" />
      <div className="rdoc-lh-meta">
        <span>Level B-3 · Research Division</span>
        <span>Director’s eyes only</span>
        {date && <span>{date}</span>}
      </div>
    </header>
  );
}

const SECTION = (n: number, title: string) => (
  <h2 className="rdoc-h2">
    <span>{String(n).padStart(2, '0')}</span>
    {title}
  </h2>
);

function Document({ ref, world, ex, run, doc }: { ref: React.Ref<HTMLElement>; world: WorldView; ex: Experiment; run: ExperimentRun; doc: RunDocument }) {
  const room = world.facility.rooms.find((r) => r.id === ex.roomId)?.name ?? '—';
  const who = (id?: string) => (id ? world.characters.find((c) => c.id === id) : undefined);
  const name = (id: string) => {
    const c = who(id);
    return c ? displayName(c) : 'Removed participant';
  };
  const date = new Date(doc.writtenAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  const m = run.metrics;
  const verdict = VERDICT[doc.verdict];
  const rel = Object.entries(m.relationshipDelta).filter(([, d]) => Object.keys(d).length);
  const ran = Math.round(run.endedAt - run.startedAt);
  const facts: [string, string][] = [
    ['Location', room],
    ['Run', `${run.runNumber} · ${run.status === 'aborted' ? 'stopped early' : 'completed'}`],
    ['Sim time', `${formatSimTime(run.startedAt)} → ${formatSimTime(run.endedAt)}`],
    ['Duration', `${ran} min of ${ex.durationMin} planned`],
    ['Participants', String(run.participants.length)],
    ['Category', ex.category || 'Custom'],
  ];
  let n = 0;
  return (
    <article className="rdoc" ref={ref}>
      <Letterhead docNo={docNumber(ex, run)} date={date} />

      <div className="rdoc-title">
        <div className="rdoc-kicker">Final report · Run {String(run.runNumber).padStart(2, '0')}</div>
        <h1>{ex.name}</h1>
        <div className={`rdoc-verdict ${verdict.tone}`}>
          <span className="rdoc-stamp">{verdict.label}</span>
          <p>{doc.verdictNote}</p>
        </div>
      </div>

      <section>
        {SECTION(++n, 'Executive summary')}
        <p className="rdoc-lead">{doc.summary}</p>
      </section>

      <section>
        {SECTION(++n, 'Experiment overview')}
        <p>{doc.overview}</p>
        <dl className="rdoc-facts">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {ex.scenario && (
          <div className="rdoc-block">
            <h4>Scenario</h4>
            <p>{ex.scenario}</p>
          </div>
        )}
        {ex.startingConditions && (
          <div className="rdoc-block">
            <h4>Starting conditions</h4>
            <p>{ex.startingConditions}</p>
          </div>
        )}
        {ex.successCriteria && (
          <div className="rdoc-block">
            <h4>Success criteria</h4>
            <p>{ex.successCriteria}</p>
          </div>
        )}
      </section>

      <section>
        {SECTION(++n, 'Results at a glance')}
        <div className="rdoc-stats">
          <Stat v={m.conversations} l="Conversations" />
          <Stat v={m.lines} l="Lines spoken" />
          <Stat v={m.aiDecisions} l="AI decisions" />
          <Stat v={m.memoriesFormed} l="Memories formed" />
          <Stat v={m.incidents} l="Events logged" />
        </div>
      </section>

      {doc.findings.length > 0 && (
        <section>
          {SECTION(++n, 'Key findings')}
          <ol className="rdoc-findings">
            {doc.findings.map((f, i) => (
              <li key={i}>
                <b>{f.title}</b>
                <p>{f.detail}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {doc.highlights.length > 0 && (
        <section>
          {SECTION(++n, 'Highlights')}
          {doc.highlights.map((h, i) => {
            const c = who(h.speakerId);
            return (
              <figure key={i} className="rdoc-quote">
                <blockquote>“{h.quote}”</blockquote>
                <figcaption>
                  {c && <img src={characterThumb(c)} alt="" />}
                  <span>
                    <b>{h.speaker}</b>
                    {h.note && <em>{h.note}</em>}
                  </span>
                </figcaption>
              </figure>
            );
          })}
        </section>
      )}

      <section>
        {SECTION(++n, 'Participants')}
        <div className="rdoc-people">
          {run.participants.map((p) => {
            const c = who(p.characterId);
            const a = doc.participants.find((x) => x.characterId === p.characterId);
            return (
              <div key={p.characterId} className="rdoc-person">
                <div className="rdoc-person-head">
                  {c && <PersonPic c={c} />}
                  <div>
                    <b>{name(p.characterId)}</b>
                    <span>{p.role || c?.occupation || 'Participant'}</span>
                    <span className="mono">{p.modelId || p.providerId}</span>
                  </div>
                </div>
                {a?.assessment && <p>{a.assessment}</p>}
              </div>
            );
          })}
        </div>
      </section>

      {doc.turningPoints.length > 0 && (
        <section>
          {SECTION(++n, 'Turning points')}
          <ol className="rdoc-timeline">
            {doc.turningPoints.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ol>
        </section>
      )}

      {rel.length > 0 && (
        <section>
          {SECTION(++n, 'Relationship shifts')}
          <table className="rdoc-table">
            <thead>
              <tr>
                <th>From → to</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody>
              {rel.map(([k, d]) => {
                const [a, b] = k.split('>');
                return (
                  <tr key={k}>
                    <td>
                      {name(a)} → {name(b)}
                    </td>
                    <td>
                      {Object.entries(d).map(([kk, v]) => (
                        <span key={kk} className={`rdoc-delta ${v > 0 ? 'up' : 'down'}`}>
                          {kk} {v > 0 ? '+' : ''}
                          {v}
                        </span>
                      ))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {doc.recommendations.length > 0 && (
        <section>
          {SECTION(++n, 'Recommendations')}
          <ul className="rdoc-recs">
            {doc.recommendations.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </section>
      )}

      <footer className="rdoc-sign">
        <div>
          <span className="rdoc-sig">Proctor</span>
          <span>Research Assistant · {doc.by === 'ai' ? `Kimi${doc.model ? ` (${doc.model})` : ''}` : 'built-in summary'}</span>
        </div>
        <div>
          <span className="rdoc-sig-line" />
          <span>Reviewed · The Director</span>
        </div>
      </footer>
      <div className="rdoc-foot">
        <span>Artificial Kontrol · Behavioral Research System</span>
        <span>{docNumber(ex, run)} · Confidential</span>
      </div>
    </article>
  );
}

function PersonPic({ c }: { c: Character }) {
  return <img className="rdoc-face" src={characterThumb(c)} alt="" />;
}

function Stat({ v, l }: { v: number; l: string }) {
  return (
    <div className="rdoc-stat">
      <b>{v}</b>
      <span>{l}</span>
    </div>
  );
}

/** The document as one standalone HTML page (its styles and pictures inside). */
async function exportDocument(el: HTMLElement | null, title: string): Promise<void> {
  if (!el) return;
  const css: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const r of Array.from(rules)) {
      const t = r.cssText;
      if (t.startsWith(':root') || t.includes('.rdoc') || t.startsWith('@font-face')) css.push(t);
    }
  }
  const copy = el.cloneNode(true) as HTMLElement;
  // Pictures that aren't already inline become data URLs.
  await Promise.all(
    Array.from(copy.querySelectorAll('img')).map(async (img) => {
      if (img.src.startsWith('data:')) return;
      try {
        const blob = await (await fetch(img.src)).blob();
        img.src = await new Promise<string>((res) => {
          const fr = new FileReader();
          fr.onload = () => res(String(fr.result));
          fr.readAsDataURL(blob);
        });
      } catch {
        /* keep the link */
      }
    }),
  );
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title.replace(/</g, '')}</title><style>${css.join('\n')}
body{margin:0;background:#050607;font-family:var(--font-body);color:var(--text);padding:24px 12px}.rdoc{margin:0 auto}</style></head><body>${copy.outerHTML}</body></html>`;
  download(`${title.replace(/[^\p{L}\p{N} _-]+/gu, '')}.html`, html, 'text/html');
  useStore.getState().toast('Report exported', 'ok');
}
