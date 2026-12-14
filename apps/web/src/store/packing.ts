/**
 * Compact storage for maps. A floor's tile arrays hold one entry per tile (65,536 on a 256 x 256
 * map) and are mostly the same value over and over, so they are stored as runs
 * ([value, count, value, count, ...]). Used for saved maps and the game saved on this device.
 * Anything stored before packing loads as it is.
 */
import type { DirectorAction, Facility, WorldState } from '@institute/shared';

type Runs = (string | number)[];
type Floor = Facility['floors'][number];
const FIELDS = ['tiles', 'areas', 'finish'] as const;

export function packRuns(a: readonly (string | number)[]): Runs {
  const out: Runs = [];
  for (let i = 0; i < a.length; ) {
    let n = 1;
    while (i + n < a.length && a[i + n] === a[i]) n++;
    out.push(a[i], n);
    i += n;
  }
  return out;
}

export function unpackRuns<T extends string | number>(r: Runs): T[] {
  const out: T[] = [];
  for (let i = 0; i < r.length; i += 2) for (let k = 0; k < (r[i + 1] as number); k++) out.push(r[i] as T);
  return out;
}

function packFloor(fl: Floor): Floor {
  const raw = fl as unknown as Record<string, unknown>;
  if (raw.packed) return fl;
  const o: Record<string, unknown> = { ...raw, packed: true };
  for (const k of FIELDS) if (Array.isArray(raw[k])) o[k] = packRuns(raw[k] as (string | number)[]);
  return o as unknown as Floor;
}

function unpackFloor(fl: Floor): Floor {
  const raw = fl as unknown as Record<string, unknown>;
  if (!raw.packed) return fl;
  const o: Record<string, unknown> = { ...raw };
  delete o.packed;
  for (const k of FIELDS) if (Array.isArray(raw[k])) o[k] = unpackRuns(raw[k] as Runs);
  return o as unknown as Floor;
}

export function packFacility(f: Facility): Facility {
  return { ...f, floors: f.floors.map(packFloor) };
}

export function unpackFacility(f: Facility): Facility {
  return { ...f, floors: f.floors.map(unpackFloor) };
}

/** Whole maps inside the Director log (New map and Load map keep the map before, for undo). */
function mapsInLog(log: DirectorAction[], fn: (f: Facility) => Facility): DirectorAction[] {
  const fix = (c: unknown): unknown => {
    const cmd = c as { type?: string; edit?: { op?: string; facility?: Facility } } | undefined;
    return cmd?.type === 'editFacility' && cmd.edit?.op === 'replace' && cmd.edit.facility?.floors ? { ...cmd, edit: { ...cmd.edit, facility: fn(cmd.edit.facility) } } : c;
  };
  return log.map((a) => {
    const payload = fix(a.payload);
    const inverse = a.inverse === undefined ? undefined : fix(a.inverse);
    return payload === a.payload && inverse === a.inverse ? a : { ...a, payload, inverse };
  });
}

/** The game as stored on this device: every map in it packed. */
export function packWorld(w: WorldState): WorldState {
  return { ...w, facility: packFacility(w.facility), directorLog: mapsInLog(w.directorLog, packFacility) };
}

export function unpackWorld(w: WorldState): WorldState {
  return { ...w, facility: unpackFacility(w.facility), directorLog: mapsInLog(w.directorLog ?? [], unpackFacility) };
}
