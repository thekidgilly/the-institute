/**
 * Map editing state (interface only: every change to the map goes through the simulation as an
 * `editFacility` Director command, so it is validated, saved, logged and can be undone).
 *
 * Editing is always on: tap a piece on the map to select it (its settings open), drag it to move
 * it. The Library tab picks something to add; the next tap on the map places it.
 */
import type { CharacterDraft } from '@institute/shared';
import { create } from 'zustand';
import type { CatalogItem } from '../editor/catalog';

/** select: tap pieces. place: the next tap adds `item` or `character`. wall/floor: paint walls. */
export type EditorTool = 'select' | 'place' | 'wall' | 'floor';

interface EditorState {
  /** Off only while the cinematic camera or a full-screen view owns the map. */
  active: boolean;
  tool: EditorTool;
  item: CatalogItem | null;
  /** A character from the library waiting to be placed. */
  character: { draft: CharacterDraft; name: string } | null;
  selectedId: string | null;
  /** Choosing a library piece swaps out the selected piece instead of placing a new one. */
  replacing: boolean;
  /** Last problem shown under the pointer (why a placement is not allowed). */
  hint: string;
  setActive(on: boolean): void;
  setTool(t: EditorTool): void;
  pick(item: CatalogItem | null): void;
  pickCharacter(c: { draft: CharacterDraft; name: string } | null): void;
  select(id: string | null): void;
  setHint(h: string): void;
  setReplacing(on: boolean): void;
  /** Back to tapping pieces: drop whatever was being placed or painted. */
  cancel(): void;
}

export const useEditor = create<EditorState>((set) => ({
  active: true,
  tool: 'select',
  item: null,
  character: null,
  selectedId: null,
  replacing: false,
  hint: '',
  setActive: (active) => set({ active, hint: '', ...(active ? {} : { item: null, character: null, tool: 'select' as EditorTool, selectedId: null }) }),
  setTool: (tool) => set({ tool, ...(tool !== 'place' ? { item: null, character: null } : {}), hint: '', selectedId: null }),
  pick: (item) => set({ item, character: null, tool: item ? 'place' : 'select', selectedId: null, replacing: false, hint: '' }),
  pickCharacter: (character) => set({ character, item: null, tool: character ? 'place' : 'select', selectedId: null, replacing: false, hint: '' }),
  select: (selectedId) => set({ selectedId, replacing: false }),
  setReplacing: (replacing) => set({ replacing }),
  setHint: (hint) => set({ hint }),
  cancel: () => set({ tool: 'select', item: null, character: null, hint: '' }),
}));
