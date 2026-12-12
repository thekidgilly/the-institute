/**
 * Map editor state (interface only: every change to the map goes through the simulation as an
 * `editFacility` Director command, so it is validated, saved, logged and can be undone).
 */
import { create } from 'zustand';
import type { CatalogItem } from '../editor/catalog';

export type EditorTool = 'select' | 'place' | 'wall' | 'floor' | 'erase';

interface EditorState {
  active: boolean;
  tool: EditorTool;
  item: CatalogItem | null;
  selectedId: string | null;
  /** Choosing a library piece swaps out the selected piece instead of placing a new one. */
  replacing: boolean;
  /** Last problem shown under the pointer (why a placement is not allowed). */
  hint: string;
  setActive(on: boolean): void;
  setTool(t: EditorTool): void;
  pick(item: CatalogItem | null): void;
  select(id: string | null): void;
  setHint(h: string): void;
  setReplacing(on: boolean): void;
}

export const useEditor = create<EditorState>((set) => ({
  active: false,
  tool: 'select',
  item: null,
  selectedId: null,
  replacing: false,
  hint: '',
  setActive: (active) => set({ active, selectedId: null, hint: '', ...(active ? {} : { item: null, tool: 'select' as EditorTool }) }),
  setTool: (tool) => set({ tool, ...(tool !== 'place' ? { item: null } : {}), hint: '' }),
  pick: (item) => set({ item, tool: item ? 'place' : 'select', selectedId: null, hint: '' }),
  select: (selectedId) => set({ selectedId, replacing: false }),
  setReplacing: (replacing) => set({ replacing }),
  setHint: (hint) => set({ hint }),
}));
