/**
 * Proctor: the facility's research assistant. Talk through an experiment; it answers with a setup
 * card (who takes part, their story, what they know, the model each thinks with, the room) that
 * you can adjust and then set up in one tap, and it fine-tunes characters afterwards.
 */
import { displayName } from '@institute/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { focusRoom } from '../../game/PhaserGame';
import { sprite } from '../../game/licensed';
import { useStore } from '../../store/store';
import { drawnAppearance, GOAT_LOOK, type PlanCharacter, type ProctorPlan } from '../../proctor/plan';
import type { CharacterAppearance } from '@institute/shared';
import { brainLabel, context, looks, useProctor, type Msg } from '../../proctor/store';
import { Portrait } from '../components/ui';
import { lookThumb } from './LibrarySection';
import { openExperiment, startAndWatch } from './ExperimentsSection';
import { ExperimentBoard } from './ExperimentBoard';
import { create } from 'zustand';

/** Proctor's two tabs: the chat, and the experiments it has set up. */
export const useProctorTab = create<{ tab: 'chat' | 'board' }>(() => ({ tab: 'chat' }));

let goatUrl = '';
function portraitOf(look: string): string {
  if (look === GOAT_LOOK) {
    if (!goatUrl) {
      const c = sprite('ak_goat_experiment_goat');
      if (c) goatUrl = c.toDataURL();
    }
    return goatUrl;
  }
  const l = looks().find((x) => x.id === look);
  return l ? lookThumb(l) : '';
}

/** A person's picture on the card: their sprite, or for the facility's drawn looks their own face. */
/** Where someone is for the run and what they do there (the plan's post and conduct as one choice). */
const PLACES: { value: string; label: string; post?: PlanCharacter['post']; conduct?: PlanCharacter['conduct'] }[] = [
  { value: 'free', label: 'Moves about, talks' },
  { value: 'seat', label: 'Seated, listens', post: 'seat', conduct: 'hold' },
  { value: 'podium', label: 'At the podium, speaks', post: 'podium', conduct: 'address' },
  { value: 'front', label: 'At the front, speaks', post: 'front', conduct: 'address' },
  { value: 'stay', label: 'Stays in place, watches', post: 'any', conduct: 'hold' },
];
const placeValue = (c: PlanCharacter) => (c.conduct === 'address' ? (c.post === 'front' ? 'front' : 'podium') : c.conduct === 'hold' ? (c.post === 'seat' ? 'seat' : 'stay') : 'free');
const placeOf = (v: string): Partial<PlanCharacter> => {
  const o = PLACES.find((p) => p.value === v) ?? PLACES[0];
  return { post: o.post, conduct: o.conduct };
};

function faceOf(plan: ProctorPlan, c: PlanCharacter): string {
  const l = looks().find((x) => x.id === c.look);
  if (!l?.drawn || !l.draft.appearance) return portraitOf(c.look);
  const n = plan.characters.filter((x) => x.look === c.look).indexOf(c);
  const appearance = drawnAppearance(l.draft.appearance as CharacterAppearance, c, Math.max(0, n));
  return lookThumb({ ...l, id: `${l.id}:${JSON.stringify(appearance)}`, draft: { ...l.draft, appearance } });
}

/** Every model the account can use, for the pickers on a card. */
function useModelOptions() {
  const providers = useStore((s) => s.providers);
  return useMemo(() => {
    const out: { value: string; label: string }[] = [];
    for (const p of providers) {
      if (p.id === 'local') continue;
      for (const m of p.models) if (m.id !== 'auto') out.push({ value: `${p.id}|${m.id}`, label: `${m.name}${p.configured ? '' : ' (sign in)'}` });
    }
    out.push({ value: 'local|local', label: 'Built-in behaviour (no model)' });
    return out;
  }, [providers]);
}

export function ProctorSection() {
  const lines = useProctor((s) => s.lines);
  const busy = useProctor((s) => s.busy);
  const busyText = useProctor((s) => s.busyText);
  const send = useProctor((s) => s.send);
  const tab = useProctorTab((s) => s.tab);
  const liveCount = useStore((s) => s.world?.experiments.filter((e) => e.status === 'running' || e.status === 'paused').length ?? 0);
  const total = useStore((s) => s.world?.experiments.length ?? 0);
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  // The Library art loads after start: draw the cards' portraits again when it arrives.
  const [, setArt] = useState(0);
  useEffect(() => {
    const ready = () => {
      goatUrl = '';
      setArt((n) => n + 1);
    };
    window.addEventListener('facility-art-ready', ready);
    return () => window.removeEventListener('facility-art-ready', ready);
  }, []);
  // Keep the newest message in view, above the message box (which stays at the bottom).
  useEffect(() => {
    const box = end.current?.closest('.panel-body');
    if (box && typeof box.scrollTo === 'function') box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
    else if (box) box.scrollTop = box.scrollHeight;
  }, [lines.length, busy]);
  const last = lines[lines.length - 1];
  const submit = (t = text) => {
    if (!t.trim() || busy) return;
    setText('');
    void send(t);
  };
  return (
    <div className="proctor">
      <div className="proctor-head">
        <div className="grow">
          <div className="proctor-name">PROCTOR</div>
          <div className="small mono muted">{brainLabel()}</div>
        </div>
        {tab === 'chat' && lines.length > 0 && (
          <button className="btn ghost" onClick={() => useProctor.getState().clear()} title="Start a new conversation">
            New
          </button>
        )}
      </div>
      <div className="proctor-tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'chat'} className={tab === 'chat' ? 'on' : ''} onClick={() => useProctorTab.setState({ tab: 'chat' })}>
          Chat
        </button>
        <button role="tab" aria-selected={tab === 'board'} className={tab === 'board' ? 'on' : ''} onClick={() => useProctorTab.setState({ tab: 'board' })}>
          My experiments
          {liveCount > 0 ? <span className="proctor-tab-live"><i className="xpulse" />{liveCount} live</span> : total > 0 ? <span className="proctor-tab-n">{total}</span> : null}
        </button>
      </div>
      {tab === 'board' ? (
        <>
          <ExperimentBoard onChat={() => useProctorTab.setState({ tab: 'chat' })} />
          <button className="btn ghost wide xboard-all" onClick={() => useStore.getState().openSection('experiments')}>
            All experiments and templates ›
          </button>
        </>
      ) : (
      <>
      <div className="proctor-log">
        {/* A new chat starts with a plain hello and a question. */}
        <div className="proctor-msg proctor-them">Hello, I’m Proctor. What do you need set up today?</div>
        {lines.map((m) => (
          <Line key={m.id} m={m} last={m === last} onChip={submit} />
        ))}
        {busy && (
          <div className="proctor-msg proctor-them proctor-typing" aria-label="Proctor is working">
            <i />
            <i />
            <i />
            {busyText && <span className="proctor-busy">{busyText}</span>}
          </div>
        )}
        <div ref={end} />
      </div>
      <form
        className="proctor-input"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <textarea
          value={text}
          rows={1}
          placeholder="Message Proctor…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          aria-label="Message to Proctor"
        />
        <button className="btn primary" disabled={!text.trim() || busy} aria-label="Send">
          Send
        </button>
      </form>
      </>
      )}
    </div>
  );
}

function Line({ m, last, onChip }: { m: Msg; last: boolean; onChip: (t: string) => void }) {
  if (m.role === 'user') return <div className="proctor-msg proctor-me">{m.text}</div>;
  return (
    <div className="proctor-msg proctor-them">
      {m.text}
      {m.plan && <PlanCard m={m} plan={m.plan} />}
      {m.tune && <TuneCard m={m} />}
      {m.start && <StartCard id={m.start} />}
      {last && m.chips && m.chips.length > 0 && (
        <div className="chips proctor-chips">
          {m.chips.map((c) => (
            <button key={c} className="chip" onClick={() => onChip(c)}>
              {c}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function PlanCard({ m, plan }: { m: Msg; plan: ProctorPlan }) {
  const world = useStore((s) => s.world);
  const providers = useStore((s) => s.providers);
  const options = useModelOptions();
  const [open, setOpen] = useState<string | null>(null);
  const ctx = useMemo(() => context(), [world?.facility.rooms.length]);
  const locked = m.applied || m.running;
  const edit = (p: Partial<ProctorPlan>) => useProctor.getState().editPlan(m.id, { ...plan, ...p });
  const editChar = (key: string, p: Partial<PlanCharacter>) => edit({ characters: plan.characters.map((c) => (c.key === key ? { ...c, ...p } : c)) });
  const notReady = plan.characters.some((c) => c.model.providerId !== 'local' && !providers.find((p) => p.id === c.model.providerId)?.configured);
  const ex = world?.experiments.find((e) => e.id === m.experimentId);
  const addTo = plan.experimentId ? world?.experiments.find((e) => e.id === plan.experimentId) : undefined;
  return (
    <div className={`plan-card ${m.applied ? 'done' : ''}`}>
      <div className="plan-title">{plan.title}</div>
      {plan.summary && <div className="small muted">{plan.summary}</div>}
      {addTo && <div className="small plan-goal">Adds {plan.characters.length === 1 ? 'this person' : `these ${plan.characters.length} people`} to “{addTo.name}”.</div>}
      <div className="grid2 plan-where">
        <label className="field">
          <span>Room</span>
          <select value={plan.roomId} disabled={locked} onChange={(e) => edit({ roomId: e.target.value })} aria-label="Room">
            {!plan.roomId && <option value="">Choose a room…</option>}
            {(ctx?.rooms ?? []).map((r) => (
              <option key={r.id} value={r.id}>
                {r.name || r.code}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Run length</span>
          <select value={plan.durationMin} disabled={locked} onChange={(e) => edit({ durationMin: Number(e.target.value) })} aria-label="Run length">
            {[...new Set([15, 30, 60, 120, 240, plan.durationMin])].sort((a, b) => a - b).map((d) => (
              <option key={d} value={d}>
                {d < 60 ? `${d} min` : `${d / 60} h`}
              </option>
            ))}
          </select>
        </label>
      </div>
      {plan.characters.map((c) => (
        <div key={c.key} className="plan-person">
          <div className="plan-row">
            <span className="plan-face">{faceOf(plan, c) ? <img src={faceOf(plan, c)} alt="" /> : null}</span>
            <div className="grow">
              <div className="plan-name">
                {c.firstName} {c.lastName}
              </div>
              <div className="small muted">{c.role}</div>
            </div>
            <button className="btn ghost plan-more" onClick={() => setOpen(open === c.key ? null : c.key)} aria-expanded={open === c.key}>
              {open === c.key ? 'Less' : 'Profile'}
            </button>
          </div>
          <label className="field plan-model">
            <span>Model</span>
            <select
              value={`${c.model.providerId}|${c.model.modelId}`}
              disabled={locked}
              onChange={(e) => {
                const [providerId, modelId] = e.target.value.split('|');
                editChar(c.key, { model: { providerId, modelId } });
              }}
              aria-label={`Model for ${c.firstName}`}
            >
              {!options.some((o) => o.value === `${c.model.providerId}|${c.model.modelId}`) && <option value={`${c.model.providerId}|${c.model.modelId}`}>{c.model.modelId}</option>}
              {options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field plan-model">
            <span>Place</span>
            <select value={placeValue(c)} disabled={locked} onChange={(e) => editChar(c.key, placeOf(e.target.value))} aria-label={`Place for ${c.firstName}`}>
              {PLACES.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          {c.brief && open !== c.key && <div className="small plan-brief">{c.brief}</div>}
          {open === c.key && (
            <div className="plan-detail">
              <label className="field">
                <span>Backstory</span>
                <textarea rows={4} value={c.background} disabled={locked} onChange={(e) => editChar(c.key, { background: e.target.value })} />
              </label>
              <label className="field">
                <span>Mission prompt · what their AI is told</span>
                <textarea rows={6} value={c.instructions} disabled={locked} onChange={(e) => editChar(c.key, { instructions: e.target.value })} />
              </label>
              <label className="field">
                <span>Briefing · one per line</span>
                <textarea
                  rows={5}
                  value={c.knowledge.join('\n')}
                  disabled={locked}
                  onChange={(e) =>
                    editChar(c.key, {
                      knowledge: e.target.value
                        .split('\n')
                        .map((s) => s.trimStart())
                        .filter((s, i, a) => s || i === a.length - 1),
                    })
                  }
                />
              </label>
              <label className="field">
                <span>Secret · only they know</span>
                <textarea rows={2} value={c.secret ?? ''} disabled={locked} placeholder="None" onChange={(e) => editChar(c.key, { secret: e.target.value || undefined })} />
              </label>
              {!!c.relationships?.length && (
                <div className="field">
                  <span>Knows</span>
                  <ul className="plan-rels">
                    {c.relationships.map((r) => {
                      const o = plan.characters.find((x) => x.key === r.key);
                      return (
                        <li key={r.key}>
                          <b>{o ? `${o.firstName} ${o.lastName}` : r.key}</b>: {r.note}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
      {plan.successCriteria && (
        <div className="small plan-goal">
          <span className="mono muted">SUCCESS · </span>
          {plan.successCriteria}
        </div>
      )}
      {m.problems?.map((p) => (
        <div key={p} className="small warn">
          {p}
        </div>
      ))}
      {notReady && !m.applied && <div className="small warn">Sign in to give them their models. Until then they run on built-in behaviour.</div>}
      {!m.applied && !addTo && (
        <label className="plan-start">
          <input type="checkbox" checked={!!plan.startNow} disabled={locked} onChange={(e) => edit({ startNow: e.target.checked || undefined })} />
          <span>Start the run as soon as they’re set up</span>
        </label>
      )}
      {!m.applied && !plan.startNow && !addTo && <div className="small muted">They wait where they are placed until the run starts.</div>}
      {m.steps && (
        <ul className="plan-steps">
          {m.steps.map((s) => (
            <li key={s.label} className={s.state}>
              {s.label}
              {s.error ? ` — ${s.error}` : ''}
            </li>
          ))}
        </ul>
      )}
      {m.error && <div className="small warn">{m.error}</div>}
      <div className="btn-row plan-actions">
        {!m.applied ? (
          <button className="btn primary" disabled={!!m.running || !plan.roomId} onClick={() => void useProctor.getState().apply(m.id)}>
            {m.running ? 'Setting up…' : m.steps ? 'Try again' : 'Set it up'}
          </button>
        ) : (
          <>
            <button
              className="btn"
              onClick={() => {
                useStore.getState().openSection(null);
                setTimeout(() => focusRoom(plan.roomId), 60);
              }}
            >
              Show on map
            </button>
            {ex && (
              <button className="btn" onClick={() => openExperiment(ex.id, 'setup')}>
                Open experiment
              </button>
            )}
            {ex && (ex.status === 'draft' || ex.status === 'completed') && (
              <button className="btn primary" onClick={() => void startAndWatch(ex)}>
                Start run
              </button>
            )}
            {ex && ex.status === 'running' && <span className="small plan-live">● Running</span>}
          </>
        )}
      </div>
    </div>
  );
}

function TuneCard({ m }: { m: Msg }) {
  const world = useStore((s) => s.world);
  const ops = m.tune ?? [];
  return (
    <div className={`plan-card ${m.applied ? 'done' : ''}`}>
      {ops.map((op) => {
        const c = world?.characters.find((x) => x.id === op.characterId);
        if (!c) return null;
        const what = [
          op.instructions !== undefined && 'new mission prompt',
          op.addInstructions && `“${op.addInstructions.slice(0, 70)}${op.addInstructions.length > 70 ? '…' : ''}”`,
          op.remove && 'leaves the map',
          op.background !== undefined && 'background',
          op.personality && 'personality',
          op.model && `model → ${op.model.modelId}`,
          op.addKnowledge && `+${op.addKnowledge.length} briefing`,
          op.moveToRoom && `move → ${world?.facility.rooms.find((r) => r.id === op.moveToRoom)?.name ?? 'room'}`,
          (op.post || op.conduct) && (PLACES.find((p) => p.value === placeValue({ post: op.post === 'none' ? undefined : op.post, conduct: op.conduct } as PlanCharacter))?.label ?? 'new place'),
        ].filter(Boolean);
        return (
          <div key={op.characterId} className="plan-row">
            <span className="plan-face">
              <Portrait c={c} />
            </span>
            <div className="grow">
              <div className="plan-name">{displayName(c)}</div>
              <div className="small muted">{what.join(' · ')}</div>
            </div>
          </div>
        );
      })}
      {m.error && <div className="small warn">{m.error}</div>}
      <div className="btn-row plan-actions">
        <button className="btn primary" disabled={!!m.running || !!m.applied} onClick={() => void useProctor.getState().applyTune(m.id)}>
          {m.applied ? 'Applied' : m.running ? 'Applying…' : 'Apply changes'}
        </button>
      </div>
    </div>
  );
}

/** Proctor was asked to start a run: the experiment and its Start button. */
function StartCard({ id }: { id: string }) {
  const ex = useStore((s) => s.world?.experiments.find((e) => e.id === id));
  if (!ex) return null;
  return (
    <div className="plan-card">
      <div className="plan-title">{ex.name}</div>
      <div className="small muted">{ex.participants.length} taking part</div>
      <div className="btn-row plan-actions">
        {ex.status === 'running' ? (
          <span className="small plan-live">● Running</span>
        ) : (
          <button className="btn primary" onClick={() => void startAndWatch(ex)}>
            Start run
          </button>
        )}
      </div>
    </div>
  );
}
