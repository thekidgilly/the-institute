/**
 * Library: everything that can be added to the map, in one simple catalog. Tap a piece (or a
 * character) and then tap the map where it should go. Pieces already on the map are edited by
 * tapping them on the map (ItemPanel); people by tapping them (the inspector).
 */
import { DOOR_STYLES, FLOOR_FINISHES, LIBRARY_WALL_STYLES, WINDOW_STYLES, type Facility, type FacilityObject } from '@institute/shared';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { facilityCollection, fxCatalog, GROUPS, searchCatalog, type CatalogItem } from '../../editor/catalog';
import { lookPresets, type LookPreset } from '../../editor/looks';
import { cellOf, characterPreview, drawIsoCharacterSheet } from '../../game/iso/isoCharacters';
import { paintFrontObject } from '../../game/front/furniture';
import { finishSwatch } from '../../game/front/finishes';
import { wallSwatch } from '../../game/front/building';
import { doorSwatch } from '../../game/front/doors';
import { windowSwatch } from '../../game/front/windows';
import { getScene } from '../../game/PhaserGame';
import { installHallPack } from '../../game/hallPack';
import { refreshHallPack, refreshOperationsPack, operationsMap } from '../../game/licensed';
import { installOperationsPack, OPERATIONS_NAME } from '../../game/operationsPack';
import { BIODOME_NAME, biodomeFacility } from '../../maps/biodome';
import { HALL_NAME, obsidianHall } from '../../maps/obsidianHall';
import { loadMap } from '../../store/maps';
import { confirmAction } from '../components/ui';
import { showWholeFacility } from '../MapMenu';
import { useEditor } from '../../store/editor';
import { useStore } from '../../store/store';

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

const swatches = new Map<string, string>();
const swatch = (id: string) => {
  let src = swatches.get(id);
  if (!src) swatches.set(id, (src = finishSwatch(id)));
  return src;
};

function Flooring() {
  const pickFinish = useEditor((s) => s.pickFinish);
  return (
    <>
      <div className="lib-grid">
        {FLOOR_FINISHES.map((f) => (
          <button
            key={f.id}
            className="lib-item"
            title={f.note}
            onClick={() => {
              pickFinish({ id: f.id, name: f.name, whole: false });
              closeLibrary();
            }}
          >
            <img src={swatch(f.id)} alt="" style={{ imageRendering: 'pixelated' }} />
            <span>{f.name}</span>
          </button>
        ))}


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

/** Little drawings for the wall tools (a room outline, a single wall, the eraser). */
export const WALL_ICONS: Record<'room' | 'wall' | 'erase', ReactNode> = {
  room: (
    <svg viewBox="0 0 48 48" aria-hidden>
      <rect x="7" y="9" width="34" height="30" fill="#1c2a3a" stroke="#c9ced6" strokeWidth="4" />
      <rect x="9" y="11" width="30" height="5" fill="#e6dfcb" />
      <path d="M36 34 l6 6" stroke="#8cc4ff" strokeWidth="3" strokeLinecap="round" />
      <circle cx="9" cy="11" r="3" fill="#8cc4ff" />
    </svg>
  ),
  wall: (
    <svg viewBox="0 0 48 48" aria-hidden>
      <rect x="6" y="18" width="36" height="6" fill="#c9ced6" />
      <rect x="6" y="24" width="36" height="7" fill="#e6dfcb" />
      <rect x="6" y="31" width="36" height="2" fill="#2a3a52" />
    </svg>
  ),
  erase: (
    <svg viewBox="0 0 48 48" aria-hidden>
      <rect x="6" y="30" width="36" height="8" fill="#050607" stroke="#3a3f46" strokeWidth="1" />
      <g transform="rotate(-35 26 22)">
        <rect x="12" y="15" width="28" height="13" rx="2" fill="#f0e6e0" />
        <rect x="12" y="15" width="11" height="13" rx="2" fill="#ff7a6a" />
      </g>
    </svg>
  ),
};

const wallSwatches = new Map<string, string>();
/** A wall type's picture (a stretch of its back wall), made once. */
export const wallPic = (id: string) => {
  let src = wallSwatches.get(id);
  if (!src) wallSwatches.set(id, (src = wallSwatch(id)));
  return src;
};

/**
 * Walls: the wall types. With one in hand, drag along a row for a straight wall, or drag out both
 * ways for a room with walls all round; a tap on a room gives it that wall type. The eraser and
 * Fill are on the floating edit toolbar (top right of the map). Doors and windows have their own tab.
 */
function Walls() {
  const pickRoom = useEditor((s) => s.pickRoom);
  return (
    <>
      <div className="lib-grid wall-grid">
        {LIBRARY_WALL_STYLES.map((w) => (
          <button
            key={w.id}
            className="lib-item"
            title={w.note}
            onClick={() => {
              pickRoom({ id: 'empty', name: w.name, w: 1, h: 1, wall: w.id });
              closeLibrary();
            }}
          >
            <img src={wallPic(w.id)} alt="" style={{ imageRendering: 'pixelated' }} />
            <span>{w.name}</span>
          </button>
        ))}
      </div>
      <p className="small muted">Drag along a row for a wall. Drag out both ways for a room. Tap a room to give it these walls. Doors and windows are in Doors &amp; windows.</p>
    </>
  );
}

/**
 * Doors: all 25 door styles. Pick one: it drops into the middle of the map, glowing, ready to drag
 * onto any wall (it turns to that wall's view as it snaps in). A tap on a wall puts it straight in.
 */
function Doors() {
  const pickDoor = useEditor((s) => s.pickDoor);
  const drop = (id: string) => {
    // Close first, so the door drops into the middle of the whole map you can see.
    closeLibrary();
    const ed = getScene()?.mapEditor;
    if (ed) ed.dropDoor(id);
    else pickDoor(id);
  };
  return (
    <>
      <div className="lib-grid door-grid">
        {DOOR_STYLES.map((d) => (
          <button key={d.id} className="lib-item" onClick={() => drop(d.id)}>
            <img src={doorSwatch(d.id)} alt="" style={{ imageRendering: 'pixelated' }} />
            <span>{d.name}</span>
          </button>
        ))}
      </div>
      <p className="small muted">Pick a door and drag it onto any wall: it turns to face the way that wall does. Tap a door on the map to pick it: drag it to another wall to move it, or use the edit toolbar to change it or take it out.</p>
    </>
  );
}

/** Windows: all 25 window styles, placed and moved exactly like doors. */
function Windows() {
  const pickWindow = useEditor((s) => s.pickWindow);
  const drop = (id: string) => {
    closeLibrary();
    const ed = getScene()?.mapEditor;
    if (ed) ed.dropWindow(id);
    else pickWindow(id);
  };
  return (
    <>
      <div className="lib-grid door-grid">
        {WINDOW_STYLES.map((w) => (
          <button key={w.id} className="lib-item" onClick={() => drop(w.id)}>
            <img src={windowSwatch(w.id)} alt="" style={{ imageRendering: 'pixelated' }} />
            <span>{w.name}</span>
          </button>
        ))}
      </div>
      <p className="small muted">Pick a window and drag it onto any wall: it turns to face the way that wall does. Tap a window on the map to pick it: drag it to another wall to move it, or use the edit toolbar to change it or take it out.</p>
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
  { id: 'Packs', icon: '▤' },
  { id: 'Walls', icon: '▦' },
  { id: 'Flooring', icon: '⌗' },
  { id: 'Doors', icon: '▥' },
  { id: 'Windows', icon: '⊞' },
  ...GROUPS.map((g) => ({ id: g.id, icon: g.icon })),
  { id: 'Characters', icon: '☺' },
];

/**
 * Every piece in the list, all at once (no "Show more"): the tiles are cheap, and each one paints
 * its picture only as it scrolls near the screen (LazyThumb), so long lists open instantly.
 */
function PieceGrid({ items, tile }: { items: CatalogItem[]; tile: (it: CatalogItem) => ReactNode }) {
  return <div className="lib-grid">{items.map(tile)}</div>;
}

/** One shared watcher for every tile's picture (painted when within a screen of view). */
let thumbWatch: IntersectionObserver | null = null;
const thumbWake = new Map<Element, () => void>();
function watchThumb(el: Element, wake: () => void): () => void {
  if (typeof IntersectionObserver === 'undefined') {
    wake();
    return () => {};
  }
  thumbWatch ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries)
        if (e.isIntersecting) {
          thumbWake.get(e.target)?.();
          thumbWake.delete(e.target);
          thumbWatch!.unobserve(e.target);
        }
    },
    { rootMargin: '600px 0px' },
  );
  thumbWake.set(el, wake);
  thumbWatch.observe(el);
  return () => {
    thumbWake.delete(el);
    thumbWatch?.unobserve(el);
  };
}

function LazyThumb({ it }: { it: CatalogItem }) {
  const ref = useRef<HTMLImageElement>(null);
  const [src, setSrc] = useState(() => thumbs.get(it.id) ?? '');
  useEffect(() => {
    if (src || !ref.current) return;
    return watchThumb(ref.current, () => setSrc(thumbOf(it)));
  }, [it, src]);
  return <img ref={ref} src={src || BLANK} alt="" />;
}
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

const lookThumbs = new Map<string, string>();
/** The character standing, facing you, cropped to the figure so every card is filled the same way. */
export const lookThumb = (p: LookPreset) => {
  let src = lookThumbs.get(p.id);
  if (src) return src;
  const sheet = drawIsoCharacterSheet(p.draft.appearance!, p.draft.kind ?? 'subject');
  const { w, h } = cellOf(sheet);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(sheet, 0, 0, w, h, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3] > 20) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x + 1);
        y1 = Math.max(y1, y + 1);
      }
  if (x1 <= x0) src = characterPreview(p.draft.appearance!, p.draft.kind ?? 'subject', 'down', 0, 2);
  else {
    const o = document.createElement('canvas');
    o.width = x1 - x0;
    o.height = y1 - y0;
    o.getContext('2d')!.drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
    src = o.toDataURL();
  }
  lookThumbs.set(p.id, src);
  return src;
};

/** Characters: the ready-made characters, front view. Tap one, then tap a room to bring them in. */
function Characters() {
  const pickCharacter = useEditor((s) => s.pickCharacter);
  const [looks, setLooks] = useState(lookPresets);
  useEffect(() => {
    const refresh = () => setLooks(lookPresets());
    window.addEventListener('facility-art-ready', refresh);
    return () => window.removeEventListener('facility-art-ready', refresh);
  }, []);
  if (!looks.length) return <p className="muted small">The character art is not in this build.</p>;
  const packs = [...new Set(looks.map((l) => l.pack))];
  return (
    <>
      {packs.map((pack) => (
        <div key={pack}>
          <div className="lib-sub">
            {pack} <span className="muted">{looks.filter((l) => l.pack === pack).length}</span>
          </div>
          <div className="look-grid">
            {looks
              .filter((l) => l.pack === pack)
              .map((l) => (
                <button
                  key={l.id}
                  className="look-card"
                  onClick={() => {
                    const d = l.draft;
                    const name = `${d.title ? d.title + ' ' : ''}${d.firstName} ${d.lastName}`.trim();
                    // Close first, so they come in where you are looking at the map.
                    closeLibrary();
                    const ed = getScene()?.mapEditor;
                    if (ed) void ed.dropCharacter(d, name);
                    else pickCharacter({ draft: d, name });
                  }}
                >
                  <span className="look-art">
                    <img src={lookThumb(l)} alt="" />
                  </span>
                  <span className="look-name">{l.label}</span>
                  <span className="look-sub">
                    {l.draft.firstName} {l.draft.lastName}
                    {l.draft.autonomy === 'frozen' ? ' · stays put' : ''}
                  </span>
                </button>
              ))}
          </div>
        </div>
      ))}
      <p className="small muted">Tap a character: they come onto the map where you are looking, glowing, ready to drag to another spot. Tap them on the map for their settings: name, story, mind and model.</p>
    </>
  );
}

/** Pieces that show what a pack is (furniture and props first; tiles and terrain last). */
const PLAIN = new Set(['Terrain', 'Water', 'Building modules', 'Signs & icons', 'Fences & memorials']);
function packPreview(list: CatalogItem[]): CatalogItem[] {
  const props = list.filter((i) => !PLAIN.has(i.category) && i.w * i.h > 1);
  const pool = props.length >= 4 ? props : list;
  const n = Math.min(4, pool.length);
  return Array.from({ length: n }, (_, k) => pool[Math.floor((k * pool.length) / n)]);
}

/** The Packs tab: one card per asset pack (a few of its pieces, its name, how many assets); tap to open it. */
function PackCards({ items, packs, onOpen }: { items: CatalogItem[]; packs: string[]; onOpen: (pack: string) => void }) {
  if (!packs.length) return <p className="muted small">No packs in this build.</p>;
  return (
    <div className="pack-grid">
      {packs.map((name) => {
        const list = items.filter((i) => i.tags === name);
        return (
          <button key={name} className="pack-card" onClick={() => onOpen(name)}>
            <span className="pack-art" aria-hidden>
              {packPreview(list).map((it) => (
                <img key={it.id} src={thumbOf(it)} alt="" />
              ))}
            </span>
            <span className="pack-name">{name}</span>
            <span className="pack-count">
              {list.length.toLocaleString()} asset{list.length === 1 ? '' : 's'}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function LibrarySection() {
  const replacing = useEditor((s) => s.replacing);
  const selectedId = useEditor((s) => s.selectedId);
  const pick = useEditor((s) => s.pick);
  const [pack, setPack] = useState<string | null>(null);
  // Opening a pack starts at the top of its pieces, wherever the list of packs was scrolled to.
  const packHead = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const head = packHead.current;
    if (!head) return;
    let box: HTMLElement | null = head.parentElement;
    while (box && !(box.scrollHeight > box.clientHeight && /(auto|scroll)/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    if (box) box.scrollTop += head.parentElement!.getBoundingClientRect().top - box.getBoundingClientRect().top;
  }, [pack]);
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<string>(replacing ? 'Furniture' : 'Packs');
  // Pieces removed from the library (Manage → ✕); they can be put back at the bottom.
  const [hidden, setHidden] = useState<string[]>(readHidden);
  const [manage, setManage] = useState(false);
  // The packs' pieces and the special effects (the effects come in their own sheet, public/fx).
  const collect = () => [...facilityCollection(), ...fxCatalog()];
  const [all, setAll] = useState(collect);
  useEffect(() => {
    const refresh = () => setAll(collect());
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
    const ed = getScene()?.mapEditor;
    if (it.sprite === 'ak_goat_experiment_goat') {
      closeLibrary();
      void ed?.dropCharacter({
        species: 'goat', firstName: 'Experiment', lastName: 'Goat', occupation: 'Goat communication subject',
        background: 'A curious tethered goat. Communicate with bleats, pauses, gaze and body language. Respond consistently to learned cues.',
        ai: { providerId:'local', modelId:'', customInstructions:'Respond as a goat using observable signals.', memoryDepth:8, responseStyle:'conversational', decisionFrequency:'normal' }
      }, 'Experiment goat');
      return;
    }
    if (replacing && selectedId) {
      void ed?.replaceSelected(it);
      closeLibrary();
      return;
    }
    // Close first, so the piece drops into the middle of the whole map you can see.
    closeLibrary();
    if (ed) void ed.dropIn(it);
    else pick(it);
  };
  const tile = (it: CatalogItem) => (
    <button
      key={it.id}
      className={`lib-item ${manage ? 'managing' : ''}`}
      onClick={() => (manage ? hide(it) : choose(it))}
      title={manage ? `Remove ${it.name} from the library` : `${it.name} · ${it.w}×${it.h} tiles`}
    >
      {manage && <b className="lib-x" aria-hidden>✕</b>}
      <LazyThumb it={it} />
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
        pack && packs.includes(pack) ? (
          <div>
            <div className="pack-head" ref={packHead}>
              <button className="btn" onClick={() => setPack(null)}>
                ← All packs
              </button>
              <b>{pack}</b>
              <span className="muted small">{items.filter((i) => i.tags === pack).length} assets</span>
            </div>
            {(pack === HALL_NAME || pack === BIODOME_NAME || pack === OPERATIONS_NAME) && (() => {
              const what = pack === BIODOME_NAME ? 'biodome' : pack === OPERATIONS_NAME ? 'computer lab' : 'hall';
              const build = (): Facility | null => {
                try {
                  return pack === BIODOME_NAME ? biodomeFacility() : pack === OPERATIONS_NAME ? operationsMap() : obsidianHall();
                } catch {
                  return null;
                }
              };
              const missing = () => useStore.getState().toast(pack === OPERATIONS_NAME ? 'Import the Digital Operations pack first.' : 'The artwork has not loaded yet.', 'error');
              return (
                <div className="lib-pack-actions">
                  {/* Set down on the map you are on, like a piece: then drag it where you want it. */}
                  <button className="btn primary" onClick={() => {
                    const facility = build();
                    if (!facility) return missing();
                    const ed = getScene()?.mapEditor;
                    if (!ed) return;
                    closeLibrary();
                    void ed.placeLayout(facility, pack);
                  }}>Place the {what} on this map</button>
                  <button className="btn" onClick={() => confirmAction({
                    title: `Open the ${what} as its own map?`,
                    body: 'Save the current map first if you want to keep it. This opens the furnished layout as a map of its own.',
                    confirmLabel: 'Open as its own map',
                    onConfirm: async () => {
                      const facility = build();
                      if (!facility) return missing();
                      if (await loadMap(facility, pack)) {
                        closeLibrary();
                        requestAnimationFrame(showWholeFacility);
                      }
                    },
                  })}>Open as its own map</button>
                </div>
              );
            })()}
            <PieceGrid key={pack} items={items.filter((i) => i.tags === pack)} tile={tile} />
          </div>
        ) : (
          <>
            {!packs.includes(HALL_NAME) && <label className="btn">
              Import Obsidian Hall pack
              <input type="file" hidden onChange={async e => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  await installHallPack(file);
                  await refreshHallPack();
                  setPack(HALL_NAME);
                } catch (error) {
                  useStore.getState().toast(error instanceof Error ? error.message : 'Could not import pack.', 'error');
                }
              }} />
            </label>}
            {/* Once the pack is in, nothing to show here (a new phone still gets the button). */}
            {!packs.includes(OPERATIONS_NAME) && <label className="btn">
              Import Digital Operations pack
              <input type="file" accept=".akpack" hidden onChange={async e => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  await installOperationsPack(file);
                  await refreshOperationsPack();
                  setPack(OPERATIONS_NAME);
                } catch (error) {
                  useStore.getState().toast(error instanceof Error ? error.message : 'Could not import pack.', 'error');
                }
              }} />
            </label>}
            <PackCards items={items} packs={packs} onOpen={setPack} />
          </>
        )
      ) : tab === 'Characters' ? (
        <Characters />
      ) : tab === 'Walls' ? <Walls /> : tab === 'Flooring' ? <Flooring /> : tab === 'Doors' ? (
        <Doors />
      ) : tab === 'Windows' ? (
        <Windows />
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
