/**
 * Saved maps: snapshots of the layout (buildings, rooms, floors, furniture, grounds), kept on
 * this device. People, memories and experiments are not part of a map and carry over when one
 * is loaded. Loading swaps the map in through a Director command, so it can be undone.
 */
import { blankFacility, buildFacility, withExtras, type Facility } from '@institute/shared';
import { create } from 'zustand';
import { useStore } from './store';

export interface SavedMap {
  id: string;
  name: string;
  savedAt: number;
  rooms: number;
  pieces: number;
  facility: Facility;
}

const KEY = 'institute.maps.v1';

function read(): SavedMap[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as SavedMap[];
  } catch {
    return [];
  }
}

function write(maps: SavedMap[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(maps));
    return true;
  } catch {
    return false;
  }
}

interface MapsState {
  maps: SavedMap[];
  save(name: string): boolean;
  remove(id: string): void;
  rename(id: string, name: string): void;
}

export const useMaps = create<MapsState>((set, get) => ({
  maps: read(),
  save(name) {
    const f = useStore.getState().world?.facility;
    if (!f) return false;
    const clean = name.trim().slice(0, 40) || 'Untitled map';
    // Saving under a name that exists overwrites that map.
    const others = get().maps.filter((m) => m.name.toLowerCase() !== clean.toLowerCase());
    const entry: SavedMap = {
      id: `map-${Date.now().toString(36)}`,
      name: clean,
      savedAt: Date.now(),
      rooms: f.rooms.filter((r) => r.id !== 'open-ground').length,
      pieces: f.objects.length,
      facility: f,
    };
    const maps = [entry, ...others];
    if (!write(maps)) {
      useStore.getState().toast('Not enough room on this device to save another map. Delete an old one first.', 'error');
      return false;
    }
    set({ maps });
    useStore.getState().toast(`Saved “${clean}”`, 'ok');
    return true;
  },
  remove(id) {
    const maps = get().maps.filter((m) => m.id !== id);
    write(maps);
    set({ maps });
  },
  rename(id, name) {
    const maps = get().maps.map((m) => (m.id === id ? { ...m, name: name.trim().slice(0, 40) || m.name } : m));
    write(maps);
    set({ maps });
  },
}));

/** Swap a map in (undoable). */
export function loadMap(facility: Facility, label: string): Promise<boolean> {
  return useStore
    .getState()
    .run({ type: 'editFacility', edit: { op: 'replace', facility, label } }, `Loaded ${label}`)
    .then((r) => r.ok);
}

export const newBlankMap = () => loadMap(blankFacility(), 'a new blank map');
export const originalFacility = () => loadMap(withExtras(buildFacility()), 'the original facility');
