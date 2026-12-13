/**
 * Library: everything that can be added to the map, in one simple catalog. Tap a piece (or a
 * person) and then tap the map where it should go. Pieces already on the map are edited by tapping
 * them on the map (ItemPanel); people by tapping them (the inspector).
 */
import { CHARACTER_PRESETS, FLOOR_FINISHES, displayName, type FacilityObject } from '@institute/shared';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { facilityCollection, GROUPS, searchCatalog, type CatalogItem } from '../../editor/catalog';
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

const swatches = new Map<string, string>();
const swatch = (id: string) => {
  let src = swatches.get(id);
  if (!src) swatches.set(id, (src = finishSwatch(id)));
  return src;
};

/**
 * Rooms: pick a floor and drag out a room (just the floor, the standard wall and a door); or
 * relay a floor; build or open walls; add doors and windows. Furniture comes from the other tabs,
 * and the ready-made scenes are under Maps → Load.
 */
function Rooms({ tile, windows }: { tile: (it: CatalogItem) => ReactNode; windows: CatalogItem[] }) {
  const setTool = useEditor((s) => s.setTool);
  const pickRoom = useEditor((s) => s.pickRoom);
  const pickFinish = useEditor((s) => s.pickFinish);
  const [mode, setMode] = useState<'room' | 'floor'>('room');
  return (
    <>
      <div className="seg lib-seg">
        <button className={mode === 'room' ? 'on' : ''} onClick={() => setMode('room')}>
          New room
        </button>
        <button className={mode === 'floor' ? 'on' : ''} onClick={() => setMode('floor')}>
          Change a floor
        </button>
      </div>
      <div className="lib-grid">
        {FLOOR_FINISHES.map((f) => (
          <button
            key={f.id}
            className="lib-item"
            title={f.note}
            onClick={() => {
              if (mode === 'room') pickRoom({ id: 'empty', name: f.name, w: 8, h: 7, finish: f.id });
              else pickFinish({ id: f.id, name: f.name, whole: false });
              closeLibrary();
            }}
          >
            <img src={swatch(f.id)} alt="" style={{ imageRendering: 'pixelated' }} />
            <span>{f.name}</span>
          </button>
        ))}
        {mode === 'floor' && (
          <button
            className="lib-item"
            title="Open ground only: no grass, just black. People can't walk there."
            onClick={() => {
              pickFinish({ id: 'void', name: 'Empty (black)', whole: false });
              closeLibrary();
            }}
          >
            <span style={{ display: 'block', width: 40, height: 40, background: '#020304', border: '1px solid rgba(255,255,255,0.18)', borderRadius: 4, margin: '0 auto' }} />
            <span>Empty (black)</span>
          </button>
        )}
        {mode === 'floor' && (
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
        )}
      </div>
      <div className="lib-sub">Walls</div>
      <div className="lib-grid">
        {(
          [
            ['wall', '▦', 'Build wall'],
            ['floor', '▢', 'Open a wall'],
          ] as const
        ).map(([tool, icon, label]) => (
          <button
            key={tool}
            className="lib-item"
            onClick={() => {
              setTool(tool);
              closeLibrary();
            }}
          >
            <span style={{ fontSize: 26 }}>{icon}</span>
            <span>{label}</span>
          </button>
        ))}
      </div>
      <div className="lib-sub">Doors and windows</div>
      <div className="lib-grid">
        <button
          className="lib-item"
          onClick={() => {
            setTool('door');
            closeLibrary();
          }}
        >
          <span style={{ fontSize: 26 }}>🚪</span>
          <span>Add a door</span>
        </button>
      </div>
      <PieceGrid items={windows} tile={tile} />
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

const TOP: { id: string; icon: string }[] = [
  { id: 'Characters', icon: '☺' },
  { id: 'Rooms', icon: '⌗' },
  { id: 'Packs', icon: '▤' },
  ...GROUPS.map((g) => ({ id: g.id, icon: g.icon })),
];

function PieceGrid({ items, tile }: { items: CatalogItem[]; tile: (it: CatalogItem) => ReactNode }) {
  const [limit, setLimit] = useState(48);
  return <>
    <div className="lib-grid">{items.slice(0, limit).map(tile)}</div>
    {items.length > limit && <button className="btn menu-wide" onClick={() => setLimit(limit + 48)}>Show more ({items.length - limit})</button>}
  </>;
}

export function LibrarySection() {
  const replacing = useEditor((s) => s.replacing);
  const selectedId = useEditor((s) => s.selectedId);
  const pick = useEditor((s) => s.pick);
  const [pack, setPack] = useState('Coastal Furniture');
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<string>(replacing ? 'Furniture' : 'Characters');
  // Pieces removed from the library (Manage → ✕); they can be put back at the bottom.
  const [hidden, setHidden] = useState<string[]>(readHidden);
  const [manage, setManage] = useState(false);
  const [all, setAll] = useState(facilityCollection);
  useEffect(() => {
    const refresh = () => setAll(facilityCollection());
    window.addEventListener("facility-art-ready", refresh);
    refresh();
    return () => window.removeEventListener("facility-art-ready", refresh);
  }, []);
  const items = useMemo(() => all.filter((i) => !hidden.includes(i.id)), [all, hidden]);
  const packs = useMemo(() => [...new Set(items.map(i => i.tags).filter((s): s is string => !!s))].sort(), [items]);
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
  const searching = q.trim().length > 0;
  const group = GROUPS.find((g) => g.id === tab);
  const tabs = replacing ? TOP.filter((t) => GROUPS.some((g) => g.id === t.id)) : TOP;
  const choose = (it: CatalogItem) => {
    if (replacing && selectedId) void getScene()?.mapEditor?.replaceSelected(it);
    else pick(it);
    closeLibrary();
  };
  const tile = (it: CatalogItem) => (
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
  );
  const results = searching ? searchCatalog(items, q, 'All') : [];
  return (
    <div className="library">
      {replacing && <p className="small">Pick what should stand there instead.</p>}
      <div className="lib-search">
        <input className="text" placeholder="Search everything: desk, altar, monitor, car…" value={q} onChange={(e) => setQ(e.target.value)} />
        {!replacing && (
          <button className={`btn icon ${manage ? 'on' : ''}`} title={manage ? 'Done' : 'Manage: remove pieces from the library'} onClick={() => setManage(!manage)}>
            {manage ? '✓' : '✎'}
          </button>
        )}
      </div>
      {!searching && (
        <div className="lib-tabs" role="tablist">
          {tabs.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={`lib-tab ${tab === t.id ? 'on' : ''}`} onClick={() => setTab(t.id)}>
              <span className="ico" aria-hidden>
                {t.icon}
              </span>
              <span>{t.id}</span>
            </button>
          ))}
        </div>
      )}
      {searching ? (
        <div>
          <PieceGrid key={q} items={results} tile={tile} />
          {results.length === 0 && <p className="muted small">Nothing matches.</p>}
        </div>
      ) : tab === 'Packs' ? (
        <div><select aria-label="Asset pack" value={pack} onChange={e => setPack(e.target.value)}>
          {packs.map(name => <option key={name} value={name}>{name} ({items.filter(i => i.tags === name).length})</option>)}
        </select><PieceGrid key={pack} items={items.filter(i => i.tags === pack)} tile={tile} /></div>
      ) : tab === 'Characters' ? (
        <Characters />
      ) : tab === 'Rooms' ? (
        <Rooms tile={tile} windows={items.filter((i) => i.category === 'Doors & windows')} />
      ) : group ? (
        group.id === 'Effects' ? (
          [...new Set(items.filter((i) => i.category === 'Special effects').map((i) => i.group ?? ''))].map((g) => {
            const list = items.filter((i) => i.category === 'Special effects' && (i.group ?? '') === g);
            return (
              <div key={g}>
                <div className="lib-sub">
                  {g} <span className="muted">{list.length}</span>
                </div>
                <PieceGrid items={list} tile={tile} />
              </div>
            );
          })
        ) : (
        group.categories.map((c) => {
          const list = items.filter((i) => i.category === c);
          if (!list.length) return null;
          return (
            <div key={c}>
              {group.categories.length > 1 && (
                <div className="lib-sub">
                  {c} <span className="muted">{list.length}</span>
                </div>
              )}
              <PieceGrid items={list} tile={tile} />
            </div>
          );
        })
        )
      ) : null}
      {manage && <p className="small muted">Tap a piece to remove it from the library. Pieces already on the map stay where they are.</p>}
      {hidden.length > 0 && (
        <button className="btn menu-wide" style={{ marginTop: 8 }} onClick={restore}>
          Restore {hidden.length} removed piece{hidden.length === 1 ? '' : 's'}
        </button>
      )}
    </div>
  );
}
