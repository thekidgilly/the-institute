/**
 * Omniscient editors for the inspector: why the latest decision was made (with the memories most
 * likely to have weighed on it), memory editing (add, edit, delete; each change is a logged and
 * undoable Director command) and relationship editing.
 */
import {
  displayName,
  formatSimTime,
  MEMORY_CATEGORIES,
  MEMORY_EPISTEMICS,
  RELATIONSHIP_KEYS,
  type Character,
  type CharacterMemory,
  type CharacterRelationship,
  type MemoryCategory,
  type MemoryEpistemic,
} from '@institute/shared';
import { useEffect, useState } from 'react';
import { useStore } from '../store/store';
import { SectionTitle, SourceTag } from './components/ui';

/** The memories a decision most likely drew on: important, recent, and about the people involved. */
function relevant(c: Character, memories: CharacterMemory[], targetId?: string): CharacterMemory[] {
  const now = Math.max(0, ...memories.map((m) => m.simTime));
  return [...memories]
    .map((m) => ({ m, s: m.importance * 2 + Math.max(0, 10 - (now - m.simTime) / 120) + (targetId && m.aboutCharacterIds.includes(targetId) ? 8 : 0) + (m.category === 'personal_history' ? 1 : 0) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 5)
    .map((x) => x.m);
}

export function WhyPanel({ c, memories }: { c: Character; memories: CharacterMemory[] }) {
  const d = c.decisions[0];
  if (!d) return null;
  const target = c.activity?.targetCharacterId;
  return (
    <>
      <SectionTitle>Why</SectionTitle>
      <div className="entry">
        <div className="meta">
          {formatSimTime(d.at)} <SourceTag source={d.source} model={d.model} /> {!d.accepted && <span className="tag red">overruled</span>}
        </div>
        <div>
          <b>{d.intent}</b> — {d.reason}
        </div>
        {d.thought && <div className="small" style={{ fontStyle: 'italic' }}>“{d.thought}”</div>}
        {d.rejectionReason && <div className="small muted">The engine refused it: {d.rejectionReason}</div>}
      </div>
      <div className="small muted" style={{ margin: '4px 0' }}>
        On their mind:
      </div>
      {relevant(c, memories, target).map((m) => (
        <div key={m.id} className={`entry ${m.private ? 'private' : ''}`} style={{ fontSize: 11.5 }}>
          <span className="tag">{m.epistemic}</span> {m.content}
        </div>
      ))}
    </>
  );
}

function MemoryRow({ m, nameOf }: { m: CharacterMemory; nameOf: (id?: string) => string }) {
  const run = useStore((s) => s.run);
  const [edit, setEdit] = useState(false);
  const [d, setD] = useState(m);
  useEffect(() => setD(m), [m]);
  if (!edit)
    return (
      <div className={`entry ${m.private ? 'private' : ''}`}>
        <div className="meta">
          {formatSimTime(m.simTime)} · {m.category.replace('_', ' ')} <span className="tag">{m.epistemic}</span>
          {m.private && <span className="tag director">private</span>} <span className="mono">★{m.importance}</span>
          <button className="link" onClick={() => setEdit(true)}>
            edit
          </button>
        </div>
        <div>{m.content}</div>
        {m.sourceCharacterId && <div className="small muted">Heard from {nameOf(m.sourceCharacterId)}</div>}
      </div>
    );
  return (
    <div className="entry">
      <textarea rows={2} value={d.content} onChange={(e) => setD({ ...d, content: e.target.value })} />
      <div className="grid2" style={{ marginTop: 4 }}>
        <select value={d.epistemic} onChange={(e) => setD({ ...d, epistemic: e.target.value as MemoryEpistemic })}>
          {MEMORY_EPISTEMICS.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select value={d.category} onChange={(e) => setD({ ...d, category: e.target.value as MemoryCategory })}>
          {MEMORY_CATEGORIES.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <label className="slider" style={{ gridTemplateColumns: '52px 1fr 24px' }}>
          <span>★</span>
          <input type="range" min={0} max={10} value={d.importance} onChange={(e) => setD({ ...d, importance: Number(e.target.value) })} />
          <b className="mono">{d.importance}</b>
        </label>
        <label className="toggle">
          <span className="grow">Private</span>
          <input type="checkbox" checked={d.private} onChange={(e) => setD({ ...d, private: e.target.checked })} />
        </label>
      </div>
      <div className="btn-row" style={{ marginTop: 4 }}>
        <button
          className="btn primary"
          onClick={() => {
            void run({ type: 'updateMemory', id: m.id, patch: { content: d.content, epistemic: d.epistemic, category: d.category, importance: d.importance, private: d.private } }, 'Memory changed');
            setEdit(false);
          }}
        >
          Save
        </button>
        <button className="btn danger" onClick={() => void run({ type: 'deleteMemory', id: m.id }, 'Memory erased (undo in Director Control)')}>
          Erase
        </button>
        <button className="btn" onClick={() => setEdit(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}

export function MemoryEditor({ c, memories, nameOf }: { c: Character; memories: CharacterMemory[]; nameOf: (id?: string) => string }) {
  const run = useStore((s) => s.run);
  const [text, setText] = useState('');
  const [epistemic, setEpistemic] = useState<MemoryEpistemic>('told');
  const [priv, setPriv] = useState(false);
  const [importance, setImportance] = useState(6);
  const [filter, setFilter] = useState('');
  const shown = memories.filter((m) => !filter || m.content.toLowerCase().includes(filter.toLowerCase()));
  return (
    <>
      <p className="small muted">What this character knows: things they experienced, were told, believe or only half recall. Private memories are kept to themselves unless they trust someone. Every change is logged and can be undone.</p>
      <SectionTitle>Plant a memory</SectionTitle>
      <textarea rows={2} value={text} placeholder={`Something ${c.firstName} will now remember…`} onChange={(e) => setText(e.target.value)} />
      <div className="btn-row" style={{ marginTop: 4, alignItems: 'center' }}>
        <select value={epistemic} onChange={(e) => setEpistemic(e.target.value as MemoryEpistemic)} aria-label="How they know it">
          {MEMORY_EPISTEMICS.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select value={importance} onChange={(e) => setImportance(Number(e.target.value))} aria-label="Importance">
          {[2, 4, 6, 8, 10].map((n) => (
            <option key={n} value={n}>
              ★{n}
            </option>
          ))}
        </select>
        <label className="toggle" style={{ padding: '4px 8px' }}>
          <span>Private</span>
          <input type="checkbox" checked={priv} onChange={(e) => setPriv(e.target.checked)} />
        </label>
        <button
          className="btn primary"
          disabled={!text.trim()}
          onClick={() => {
            void run({ type: 'addMemory', memory: { characterId: c.id, content: text, epistemic, importance, private: priv, category: 'important_event', aboutCharacterIds: [], tags: ['director'] } }, 'Memory planted');
            setText('');
          }}
        >
          Plant
        </button>
      </div>
      <SectionTitle>Memories · {memories.length}</SectionTitle>
      <input className="text" placeholder="Search memories" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ width: '100%', marginBottom: 6 }} />
      {shown.slice(0, 80).map((m) => (
        <MemoryRow key={m.id} m={m} nameOf={nameOf} />
      ))}
      {memories.length === 0 && <p className="muted">No memories.</p>}
    </>
  );
}

export function RelationshipSliders({ fromId, r }: { fromId: string; r: CharacterRelationship }) {
  const run = useStore((s) => s.run);
  const [v, setV] = useState<Record<string, number>>(() => Object.fromEntries(RELATIONSHIP_KEYS.map((k) => [k, r[k]])));
  useEffect(() => setV(Object.fromEntries(RELATIONSHIP_KEYS.map((k) => [k, r[k]]))), [r]);
  return (
    <div className="sliders" style={{ marginTop: 4 }}>
      {RELATIONSHIP_KEYS.map((k) => (
        <label key={k} className="slider">
          <span>{k}</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(v[k])}
            onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })}
            onPointerUp={() => void run({ type: 'setRelationship', fromId, toId: r.toId, values: { [k]: v[k] } })}
            onKeyUp={() => void run({ type: 'setRelationship', fromId, toId: r.toId, values: { [k]: v[k] } })}
          />
          <b className="mono">{Math.round(v[k])}</b>
        </label>
      ))}
    </div>
  );
}

export function AddRelationship({ c, known }: { c: Character; known: string[] }) {
  const world = useStore((s) => s.world)!;
  const run = useStore((s) => s.run);
  const others = world.characters.filter((o) => o.id !== c.id && o.status === 'active' && !known.includes(o.id));
  if (!others.length) return null;
  return (
    <select
      value=""
      onChange={(e) => e.target.value && void run({ type: 'setRelationship', fromId: c.id, toId: e.target.value, values: { familiarity: 20 } }, 'Relationship added')}
      aria-label="Introduce someone"
      style={{ marginBottom: 8 }}
    >
      <option value="">+ Make {c.firstName} know someone…</option>
      {others.map((o) => (
        <option key={o.id} value={o.id}>
          {displayName(o)}
        </option>
      ))}
    </select>
  );
}
