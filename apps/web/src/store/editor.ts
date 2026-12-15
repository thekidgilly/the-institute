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
export type EditorTool = 'select' | 'place' | 'wall' | 'floor' | 'finish' | 'door' | 'door-move' | 'room' | 'window' | 'erase';

interface EditorState {
  /** Off only while the cinematic camera or a full-screen view owns the map. */
  active: boolean;
  tool: EditorTool;
  item: CatalogItem | null;
  /** A character from the library waiting to be placed. */
  character: { draft: CharacterDraft; name: string } | null;
  selectedId: string | null;
  /** A room picked on the map to move or resize (its outline and handles show). */
  roomEdit: string | null;
  /** The room or area template being drawn, and whether it comes furnished. */
  room: { id: string; name: string; w: number; h: number; finish?: string; wall?: string } | null;
  furnish: boolean;
  pickRoom(r: { id: string; name: string; w: number; h: number; finish?: string; wall?: string } | null): void;
  setFurnish(on: boolean): void;
  /** A door tapped on the map (its settings are open). */
  doorId: string | null;
  selectDoor(id: string | null): void;
  /** The door style in hand (Library → Doors): the next tap on a wall puts it there. */
  doorKind: string | null;
  pickDoor(kind: string | null): void;
  /** The picked door's settings sheet (opened from its picture on the edit toolbar). */
  doorSheet: boolean;
  openDoorSheet(open: boolean): void;
  /** Building unlocked: furniture can be tapped, moved and changed. Locked by default. */
  unlocked: boolean;
  setUnlocked(on: boolean): void;
  /** Fill (the floating edit toolbar): with a floor picked, a tap lays it over the whole room. */
  fill: boolean;
  setFill(on: boolean): void;
  /** The selected piece's full settings sheet is open (opened from its picture on the edit toolbar). */
  itemSheet: boolean;
  openItemSheet(on: boolean): void;
  /** The floor finish being laid, and whether a tap covers the whole room or one tile. */
  finish: { id: string; name: string; whole: boolean } | null;
  /** The last tile a floor was laid on (for "Apply to entire room"). */
  lastLaid: { x: number; y: number } | null;
  /** Flooring: drag a rectangle, or tap a room to lay a hallway round it (`ringWidth` tiles wide). */
  finishMode: 'drag' | 'around';
  ringWidth: number;
  setFinishMode(m: 'drag' | 'around', width?: number): void;
  /** Choosing a library piece swaps out the selected piece instead of placing a new one. */
  replacing: boolean;
  /** Last problem shown under the pointer (why a placement is not allowed). */
  hint: string;
  setActive(on: boolean): void;
  setTool(t: EditorTool): void;
  pick(item: CatalogItem | null): void;
  /** A piece just put on the map from the Library: the tool goes down and the piece is picked. */
  hold(selectedId: string): void;
  pickCharacter(c: { draft: CharacterDraft; name: string } | null): void;
  select(id: string | null): void;
  editRoom(id: string | null): void;
  setHint(h: string): void;
  setReplacing(on: boolean): void;
  pickFinish(f: { id: string; name: string; whole: boolean } | null): void;
  /** Back to tapping pieces: drop whatever was being placed or painted. */
  cancel(): void;
}

const UNLOCK_KEY = 'institute.build.unlocked';
function readUnlocked(): boolean {
  try {
    return localStorage.getItem(UNLOCK_KEY) !== '0';
  } catch {
    return false;
  }
}

/** Picking something to place or paint means editing: unlock building. */
const unlock = (on: boolean) => (on ? { unlocked: true } : {});

export const useEditor = create<EditorState>((set) => ({
  active: true,
  tool: 'select',
  item: null,
  character: null,
  selectedId: null,
  roomEdit: null,
  room: null,
  furnish: true,
  pickRoom: (room) => set({ ...unlock(!!room), room, tool: room ? 'room' : 'select', item: null, character: null, finish: null, selectedId: null, doorId: null, hint: '', fill: false, roomEdit: null }),
  setFurnish: (furnish) => set({ furnish }),
  doorId: null,
  selectDoor: (doorId) => set((s) => ({ doorId, doorSheet: doorId !== null && doorId === s.doorId ? s.doorSheet : false, ...(doorId ? { selectedId: null, roomEdit: null, itemSheet: false } : {}) })),
  doorKind: null,
  pickDoor: (doorKind) => set({ ...unlock(!!doorKind), doorKind, tool: doorKind ? 'door' : 'select', item: null, character: null, finish: null, room: null, selectedId: null, doorId: null, doorSheet: false, hint: '', fill: false, roomEdit: null }),
  doorSheet: false,
  openDoorSheet: (doorSheet) => set({ doorSheet }),
  unlocked: readUnlocked(),
  setUnlocked: (unlocked) => {
    try {
      localStorage.setItem(UNLOCK_KEY, unlocked ? '1' : '0');
    } catch {
      /* private mode */
    }
    set({ unlocked, ...(unlocked ? {} : { selectedId: null, roomEdit: null, tool: 'select' as EditorTool, item: null, character: null, finish: null }) });
  },
  finish: null,
  lastLaid: null,
  replacing: false,
  hint: '',
  setActive: (active) => set({ active, hint: '', ...(active ? {} : { item: null, character: null, tool: 'select' as EditorTool, selectedId: null, roomEdit: null }) }),
  setTool: (tool) => set({ ...unlock(tool !== 'select'), tool, ...(tool !== 'door' ? { doorKind: null } : {}), ...(tool !== 'finish' ? { fill: false } : {}), ...(tool !== 'place' ? { item: null, character: null } : {}), ...(tool !== 'finish' ? { finish: null } : {}), ...(tool !== 'room' ? { room: null } : {}), hint: '', selectedId: null, roomEdit: null }),
  pick: (item) => set({ ...unlock(!!item), item, character: null, tool: item ? 'place' : 'select', selectedId: null, replacing: false, hint: '', fill: false, roomEdit: null }),
  hold: (selectedId) => set({ unlocked: true, tool: 'select', item: null, character: null, finish: null, room: null, fill: false, hint: '', selectedId, replacing: false, itemSheet: false, doorId: null, roomEdit: null }),
  pickCharacter: (character) => set({ character, item: null, tool: character ? 'place' : 'select', selectedId: null, replacing: false, hint: '', fill: false, roomEdit: null }),
  // A tapped piece shows on the edit toolbar; its settings sheet opens from there.
  select: (selectedId) => set((s) => ({ selectedId, replacing: false, itemSheet: selectedId !== null && selectedId === s.selectedId ? s.itemSheet : false, ...(selectedId ? { doorId: null, doorSheet: false, roomEdit: null } : {}) })),
  editRoom: (roomEdit) => set({ roomEdit, ...(roomEdit ? { selectedId: null, doorId: null, doorSheet: false, itemSheet: false } : {}) }),
  setReplacing: (replacing) => set({ replacing }),
  pickFinish: (finish) => set({ ...unlock(!!finish), finish, lastLaid: null, tool: finish ? 'finish' : 'select', item: null, character: null, selectedId: null, hint: '', roomEdit: null }),
  setHint: (hint) => set({ hint }),
  cancel: () => set({ tool: 'select', item: null, character: null, finish: null, room: null, doorKind: null, hint: '', fill: false }),
  fill: false,
  setFill: (fill) => set({ fill }),
  itemSheet: false,
  openItemSheet: (itemSheet) => set({ itemSheet }),
  finishMode: 'drag',
  ringWidth: 2,
  setFinishMode: (finishMode, width) => set((s) => ({ finishMode, ringWidth: width ?? s.ringWidth, hint: '' })),
}));
