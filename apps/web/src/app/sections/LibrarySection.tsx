/**
 * Library: everything that can be added to the map, in one simple catalog. Tap a piece (or a
 * person) and then tap the map where it should go. Pieces already on the map are edited by tapping
 * them on the map (ItemPanel); people by tapping them (the inspector).
 */
import { CHARACTER_PRESETS, FLOOR_FINISHES, displayName, type FacilityObject } from '@institute/shared';
import { useEffect, useMemo, useState } from 'react';
import { CATEGORIES, catalog, searchCatalog, type CatalogCategory, type CatalogItem } from '../../editor/catalog';
import { paintFrontObject } from '../../game/front/furniture';
import { finishSwatch } from '../../game/front/finishes';
import { getScene } from '../../game/PhaserGame';
import { useEditor } from '../../store/editor';
import { useStore } from '../../store/store';
import { Portrait } from '../components/ui';
import { LookGallery } from '../CharacterEditor';
import { openEditor } from './CharactersSection';

const thumbs = new Map<string, string>();

/** A picture of a library piece, painted the same way as on the map. */
export function thumbOf(item: Pick<CatalogItem, 'id' | 'type' | 'w' | 'h' | 'variant' | 'sprite'>): string {
  const hit = thumbs.get(item.id);
  if (hit) return hit;
  const o: FacilityObject = { id: `thumb-${item.id}`, floorId: '', roomId: '', type: item.type, x: 0, y: 0, w: item.w, h: item.h, blocking: true, spots: [], variant: item.variant, sprite: item.sprite };
  const art = paintFrontObject(o).base;
  const S = 64;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const k = Math.min(S / art.width, S / art.height, 3);
  const w = Math.round(art.width * k);
  const h = Math.round(art.height * k);
  g.drawImage(art, Math.round((S - w) / 2), Math.round((S - h) / 2), w, h);
  const url = c.toDataURL();
  thumbs.set(item.id, url);
  return url;
}

type Tab = 'Characters' | 'Walls' | 'Flooring' | CatalogCategory | 'All';

/** Close the library so the map is free for the tap that places the choice. */
const closeLibrary = () => useStore.getState().openSection(null);

/** Keyboard: Delete removes the selected piece, arrows move it, Escape cancels. */
export function useEditorKeys(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') return;
      const ed = getScene()?.mapEditor;
      const st = useEditor.getState();
      if (!ed) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && st.selectedId) {
        e.preventDefault();
        ed.removeSelected();
      } else if (st.selectedId && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] as [number, number];
        ed.nudge(d[0], d[1]);
      } else if (e.key === 'Escape' && (st.selectedId || st.tool !== 'select')) {
        st.select(null);
        st.cancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

function Characters() {
  const world = useStore((s) => s.world);
  const run = useStore((s) => s.run);
  const pickCharacter = useEditor((s) => s.pickCharacter);
  const archived = world?.characters.filter((c) => c.status === 'archived') ?? [];
  return (
    <>
      <p className="small muted">Tap someone, then tap a room on the map to bring them in.</p>
      <LookGallery
        withNames
        onPick={(d) => {
          pickCharacter({ draft: d, name: `${d.firstName} ${d.lastName}` });
          closeLibrary();
        }}
      />
      <div className="btn-row" style={{ marginTop: 8 }}>
        <button className="btn" onClick={() => openEditor('new')}>
          + Design your own
        </button>
      </div>
      {archived.length > 0 && (
        <>
          <p className="small muted" style={{ marginTop: 10 }}>
            Archived ({archived.length})
          </p>
          <div className="list">
            {archived.map((c) => (
              <div key={c.id} className="row">
                <Portrait c={c} />
                <span className="grow">
                  <div className="name">{displayName(c)}</div>
                  <div className="sub">{c.occupation}</div>
                </span>
                <button className="btn" onClick={() => void run({ type: 'restoreCharacter', id: c.id }, `${displayName(c)} restored`)}>
                  Bring back
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      <p className="small muted" style={{ marginTop: 8 }}>
        {CHARACTER_PRESETS.length} characters. To change someone already in the facility, tap them on the map.
      </p>
    </>
  );
}

function Walls() {
  const setTool = useEditor((s) => s.setTool);
  return (
    <>
      <p className="small muted">Pick one, then tap or drag across the map. Tap Done at the top when finished.</p>
      <div className="lib-grid">
        <button
          className="lib-item"
          onClick={() => {
            setTool('wall');
            closeLibrary();
          }}
        >
          <span style={{ fontSize: 26 }}>▦</span>
          <span>Build wall</span>
        </button>
        <button
          className="lib-item"
          onClick={() => {
            setTool('floor');
            closeLibrary();
          }}
        >
          <span style={{ fontSize: 26 }}>▢</span>
          <span>Open wall</span>
        </button>
        <button
          className="lib-item"
          onClick={() => {
            setTool('door');
            closeLibrary();
          }}
        >
          <span style={{ fontSize: 26 }}>🚪</span>
          <span>Add door</span>
        </button>
      </div>
    </>
  );
}

const swatches = new Map<string, string>();
function Flooring() {
  const pickFinish = useEditor((s) => s.pickFinish);
  return (
    <>
      <p className="small muted">Pick a floor, then tap or drag over floor tiles. After the first tile, Apply to entire room lays it across that whole room.</p>
      <div className="lib-grid">
        {FLOOR_FINISHES.map((f) => {
          let src = swatches.get(f.id);
          if (!src) swatches.set(f.id, (src = finishSwatch(f.id)));
          return (
            <button
              key={f.id}
              className="lib-item"
              title={f.note}
              onClick={() => {
                pickFinish({ id: f.id, name: f.name, whole: false });
                closeLibrary();
              }}
            >
              <img src={src} alt="" style={{ imageRendering: 'pixelated' }} />
              <span>{f.name}</span>
            </button>
          );
        })}
        <button
          className="lib-item"
          onClick={() => {
            pickFinish({ id: '', name: 'Original floor', whole: false });
            closeLibrary();
          }}
        >
          <span style={{ fontSize: 26 }}>↺</span>
          <span>Original floor</span>
        </button>
      </div>
    </>
  );
}

const HIDDEN_KEY = 'institute.library.hidden.v1';
function readHidden(): string[] {
  try {
    return JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}
function writeHidden(ids: string[]): void {
  try {
    localStorage.setItem(HIDDEN_KEY, JSON.stringify(ids));
  } catch {
    /* private mode */
  }
}

export function LibrarySection() {
  const replacing = useEditor((s) => s.replacing);
  const selectedId = useEditor((s) => s.selectedId);
  const pick = useEditor((s) => s.pick);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<Tab>(replacing ? 'All' : 'Characters');
  // Pieces removed from the library (Manage → ✕); they can be put back at the bottom.
  const [hidden, setHidden] = useState<string[]>(readHidden);
  const [manage, setManage] = useState(false);
  const all = useMemo(() => catalog(), []);
  const items = useMemo(() => all.filter((i) => !hidden.includes(i.id)), [all, hidden]);
  const hide = (it: CatalogItem) => {
    const next = [...hidden, it.id];
    setHidden(next);
    writeHidden(next);
    useStore.getState().toast(`${it.name} removed from the library`, 'info');
  };
  const restore = () => {
    setHidden([]);
    writeHidden([]);
  };
  const shown = useMemo(() => searchCatalog(items, q, tab === 'Characters' || tab === 'Walls' || tab === 'Flooring' ? 'All' : tab), [items, q, tab]);
  const tabs: Tab[] = replacing ? ['All', ...CATEGORIES.filter((k) => items.some((i) => i.category === k))] : ['Characters', 'All', ...CATEGORIES.filter((k) => items.some((i) => i.category === k)), 'Flooring', 'Walls'];
  const choose = (it: CatalogItem) => {
    if (replacing && selectedId) void getScene()?.mapEditor?.replaceSelected(it);
    else pick(it);
    closeLibrary();
  };
  const searching = q.trim().length > 0;
  return (
    <div className="library">
      {replacing && <p className="small">Pick what should stand there instead.</p>}
      <input className="text" style={{ width: '100%', marginBottom: 6 }} placeholder="Search: desk, plant, monitor, car…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips">
        {!replacing && (
          <button className={`chip manage ${manage ? 'on' : ''}`} onClick={() => setManage(!manage)}>
            {manage ? '✓ Done' : '✎ Manage'}
          </button>
        )}
        {tabs.map((c) => (
          <button key={c} className={`chip ${tab === c ? 'on' : ''}`} onClick={() => setTab(c)}>
            {c}
          </button>
        ))}
      </div>
      {tab === 'Characters' && !searching ? (
        <Characters />
      ) : tab === 'Walls' && !searching ? (
        <Walls />
      ) : tab === 'Flooring' && !searching ? (
        <Flooring />
      ) : (
        <div className="lib-grid">
          {shown.map((it) => (
            <button
              key={it.id}
              className={`lib-item ${manage ? 'managing' : ''}`}
              onClick={() => (manage ? hide(it) : choose(it))}
              title={manage ? `Remove ${it.name} from the library` : `${it.name} · ${it.w}×${it.h} tiles`}
            >
              {manage && <b className="lib-x" aria-hidden>✕</b>}
              <img src={thumbOf(it)} alt="" />
              <span>{it.name}</span>
            </button>
          ))}
          {shown.length === 0 && <p className="muted small">Nothing matches.</p>}
        </div>
      )}
      {manage && <p className="small muted">Tap a piece to remove it from the library. Pieces already on the map stay where they are.</p>}
      {hidden.length > 0 && (
        <button className="btn menu-wide" style={{ marginTop: 8 }} onClick={restore}>
          Restore {hidden.length} removed piece{hidden.length === 1 ? '' : 's'}
        </button>
      )}
    </div>
  );
}

