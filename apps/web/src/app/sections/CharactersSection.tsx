import { CHARACTER_PRESETS, displayName, type CharacterDraft } from '@institute/shared';
import { useState } from 'react';
import { focusMap } from '../../game/PhaserGame';
import { useStore } from '../../store/store';
import { Portrait, SectionTitle } from '../components/ui';
import { create } from 'zustand';
import { CharacterEditor, LookGallery } from '../CharacterEditor';

/** Which character the editor is open for: 'new', an id, or null. */
const useEditing = create<{ id: string | null; preset?: CharacterDraft; gallery: boolean }>(() => ({ id: null, gallery: false }));
export function openEditor(id: string | 'new', preset?: CharacterDraft): void {
  useEditing.setState({ id, preset, gallery: false });
  // The editor takes the screen; the person's details come back when it is saved.
  useStore.getState().select(null);
  useStore.getState().openSection('people');
}

export const MODE_TAG: Record<string, string> = { autonomous: '', directed: 'ok', frozen: 'ai', controlled: 'director' };

export function CharactersSection() {
  const world = useStore((s) => s.world);
  const selection = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  const run = useStore((s) => s.run);
  const [showArchived, setShowArchived] = useState(false);
  const editing = useEditing((s) => s.id);
  const preset = useEditing((s) => s.preset);
  const gallery = useEditing((s) => s.gallery);
  if (!world) return null;
  if (editing) {
    const ch = editing === 'new' ? undefined : world.characters.find((c) => c.id === editing);
    return (
      <CharacterEditor
        key={editing + (preset?.firstName ?? '')}
        character={ch}
        preset={preset}
        onDone={(id) => {
          useEditing.setState({ id: null, preset: undefined });
          useStore.getState().openSection(null);
          if (id) select({ kind: 'character', id });
        }}
      />
    );
  }
  if (gallery)
    return (
      <>
        <div className="btn-row" style={{ marginBottom: 8, alignItems: 'center' }}>
          <button className="btn" onClick={() => useEditing.setState({ gallery: false })}>
            ← People
          </button>
          <span className="small muted">Pick someone to add. You can change their name, bio and look before they arrive.</span>
        </div>
        <LookGallery withNames onPick={(d) => openEditor('new', d)} />
        <p className="small muted" style={{ marginTop: 8 }}>
          {CHARACTER_PRESETS.length} characters. Want your own art? Open any character and use “Upload a custom sprite”.
        </p>
      </>
    );
  const head = world.characters.find((c) => c.kind === 'director');
  const list = world.characters.filter((c) => (showArchived ? c.status === 'archived' : c.status === 'active'));
  const archivedCount = world.characters.filter((c) => c.status === 'archived').length;
  return (
    <>
      {head && (
        <div className="head-card">
          <Portrait c={head} large />
          <div className="grow">
            <div className="small mono muted">HEAD DOCTOR</div>
            <b>{displayName(head)}</b>
            <div className="small muted bio">{head.background || 'No bio yet.'}</div>
            <button className="btn" onClick={() => openEditor(head.id)}>
              Edit name, bio &amp; look
            </button>
          </div>
        </div>
      )}
      <div className="btn-row" style={{ marginBottom: 8 }}>
        <button className="btn primary" onClick={() => useEditing.setState({ gallery: true })}>
          + Add from the gallery
        </button>
        <button className="btn" onClick={() => openEditor('new')}>
          + Design from scratch
        </button>
      </div>
      <div className="btn-row" style={{ marginBottom: 10 }}>
        <button className={`btn ${!showArchived ? 'on' : ''}`} onClick={() => setShowArchived(false)}>
          In facility ({world.characters.length - archivedCount})
        </button>
        <button className={`btn ${showArchived ? 'on' : ''}`} onClick={() => setShowArchived(true)}>
          Archived ({archivedCount})
        </button>
      </div>
      <div className="list">
        {list.map((c) => (
          <button
            key={c.id}
            className={`row ${selection?.kind === 'character' && selection.id === c.id ? 'on' : ''}`}
            onClick={() => {
              select({ kind: 'character', id: c.id });
              if (c.status === 'active') focusMap(c.position.x, c.position.y, 2.6);
            }}
          >
            <Portrait c={c} />
            <span className="grow">
              <div className="name">
                {displayName(c)} <span className="mono small muted">{c.subjectNumber}</span>
              </div>
              <div className="sub">
                {c.status === 'archived' ? 'Archived' : c.autonomy === 'frozen' ? 'Frozen in place' : c.activity?.label ?? 'Deciding what to do'}
              </div>
              <div className="sub">
                {c.kind === 'director' ? 'Head Doctor' : c.occupation} · {c.emotion.mood}
                {c.isDemo && ' · demo'}
              </div>
            </span>
            {c.status === 'archived' ? (
              <span
                className="btn"
                role="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void run({ type: 'restoreCharacter', id: c.id }, `${displayName(c)} restored`);
                }}
              >
                Restore
              </span>
            ) : (
              <span className={`tag ${MODE_TAG[c.autonomy]}`}>{c.autonomy}</span>
            )}
          </button>
        ))}
        {list.length === 0 && <p className="muted">Nobody here.</p>}
      </div>
    </>
  );
}
