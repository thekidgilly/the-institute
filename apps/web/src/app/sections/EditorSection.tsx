/**
 * Build: the map editor. Place anything from the library, select and drag furniture, nudge or
 * delete it, and build or open up walls. Every change is a Director command: validated by the
 * simulation, saved with the world and undoable.
 */
import type { FacilityObject } from '@institute/shared';
import { useEffect, useMemo, useState } from 'react';
import { CATEGORIES, catalog, searchCatalog, type CatalogCategory, type CatalogItem } from '../../editor/catalog';
import { paintFrontObject } from '../../game/front/furniture';
import { getScene } from '../../game/PhaserGame';
import { useEditor, type EditorTool } from '../../store/editor';
import { useStore } from '../../store/store';
import { SectionTitle } from '../components/ui';

const thumbs = new Map<string, string>();

/** A picture of a library piece, painted the same way as on the map. */
function thumbOf(item: CatalogItem): string {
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

const TOOLS: { id: EditorTool; label: string; tip: string }[] = [
  { id: 'select', label: 'Select & move', tip: 'Tap a piece to select it, then drag it' },
  { id: 'place', label: 'Place', tip: 'Pick a piece from the library, then tap the map' },
  { id: 'wall', label: 'Build wall', tip: 'Tap or drag over floor to build walls' },
  { id: 'floor', label: 'Open wall', tip: 'Tap or drag over walls to open them into floor' },
  { id: 'erase', label: 'Remove', tip: 'Tap a piece to remove it' },
];

function useKeys(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') return;
      const ed = getScene()?.mapEditor;
      if (!ed) return;
      const st = useEditor.getState();
      if ((e.key === 'Delete' || e.key === 'Backspace') && st.selectedId) {
        e.preventDefault();
        ed.removeSelected();
      } else if (st.selectedId && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] as [number, number];
        ed.nudge(d[0], d[1]);
      } else if (e.key === 'Escape') {
        st.select(null);
        st.setTool('select');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

function Selected() {
  const id = useEditor((s) => s.selectedId);
  const objects = useStore((s) => s.world?.facility.objects);
  const rooms = useStore((s) => s.world?.facility.rooms);
  const pick = useEditor((s) => s.pick);
  const replacing = useEditor((s) => s.replacing);
  const setReplacing = useEditor((s) => s.setReplacing);
  const o = id ? objects?.find((x) => x.id === id) : undefined;
  if (!o) return <p className="muted small">Nothing selected. With Select & move on, tap a piece on the map, then move it (drag or arrows), Replace it or Delete it.</p>;
  const ed = getScene()?.mapEditor;
  const name = o.label ?? o.type.replace(/-/g, ' ');
  const room = rooms?.find((r) => r.id === o.roomId)?.name ?? 'Corridor';
  return (
    <div className="card">
      <div className="name" style={{ textTransform: 'capitalize' }}>{name}</div>
      <div className="sub mono">
        {room} · tile {o.x},{o.y} · {o.w}×{o.h}
        {o.spots.length ? ` · used for ${[...new Set(o.spots.flatMap((s) => s.activities))].join(', ')}` : ''}
      </div>
      <div className="btn-row">
        <button className="btn" onClick={() => ed?.nudge(-1, 0)} aria-label="Move left">
          ◀
        </button>
        <button className="btn" onClick={() => ed?.nudge(0, -1)} aria-label="Move up">
          ▲
        </button>
        <button className="btn" onClick={() => ed?.nudge(0, 1)} aria-label="Move down">
          ▼
        </button>
        <button className="btn" onClick={() => ed?.nudge(1, 0)} aria-label="Move right">
          ▶
        </button>
        <button className="btn" onClick={() => pick({ id: `dup-${o.id}`, name, category: 'Decor & plants', type: o.type, w: o.w, h: o.h, variant: o.variant, sprite: o.sprite, licensed: o.type === 'prop' })}>
          Duplicate
        </button>
        <button className={`btn ${replacing ? 'on' : ''}`} onClick={() => setReplacing(!replacing)}>
          Replace
        </button>
        <button className="btn danger" onClick={() => ed?.removeSelected()}>
          Delete
        </button>
      </div>
      {replacing && <p className="small">Now tap a piece in the library below to put it here instead.</p>}
    </div>
  );
}

export function EditorSection() {
  const ed = useEditor();
  const run = useStore((s) => s.run);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<CatalogCategory | 'All'>('All');
  const items = useMemo(() => catalog(), []);
  const shown = useMemo(() => searchCatalog(items, q, cat), [items, q, cat]);
  useKeys();
  useEffect(() => {
    useEditor.getState().setActive(true);
    return () => useEditor.getState().setActive(false);
  }, []);

  return (
    <div className="editor-body">
      <p className="muted small">
        Edit the map: place pieces from the library, drag furniture, build walls. Changes save with the facility and people use the new furniture. Every change can be undone.
      </p>
      <div className="seg-wrap btn-row">
        {TOOLS.map((t) => (
          <button key={t.id} className={`btn ${ed.tool === t.id ? 'on' : ''}`} title={t.tip} disabled={t.id === 'place' && !ed.item} onClick={() => ed.setTool(t.id)}>
            {t.label}
          </button>
        ))}
        <button className="btn" onClick={() => void run({ type: 'undo' }, 'Undone')} title="Undo the last change">
          Undo
        </button>
      </div>
      {ed.tool === 'place' && ed.item && (
        <p className="small">
          Placing <b>{ed.item.name}</b> ({ed.item.w}×{ed.item.h}). Tap the map to place it; it stands on the tile you tap.
        </p>
      )}
      {ed.hint && <p className="small" style={{ color: 'var(--red-2)' }}>{ed.hint}</p>}

      <SectionTitle>Selected</SectionTitle>
      <Selected />

      <SectionTitle>Library · {shown.length} pieces</SectionTitle>
      <input className="text" style={{ width: '100%', marginBottom: 6 }} placeholder="Search: monitor, altar, ventilator, chair…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips">
        {(['All', ...CATEGORIES.filter((k) => items.some((i) => i.category === k))] as const).map((c) => (
          <button key={c} className={`chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="lib-grid">
        {shown.map((it) => (
          <button key={it.id} className={`lib-item ${ed.item?.id === it.id ? 'on' : ''}`} onClick={() => (ed.replacing && ed.selectedId ? void getScene()?.mapEditor?.replaceSelected(it) : ed.pick(ed.item?.id === it.id ? null : it))} title={`${it.name} · ${it.w}×${it.h} tiles`}>
            <img src={thumbOf(it)} alt="" />
            <span>{it.name}</span>
          </button>
        ))}
      </div>
      {!items.some((i) => i.licensed) && <p className="muted small">The licensed art pieces appear in builds that include the licensed art pack.</p>}
    </div>
  );
}
