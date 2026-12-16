import type { Facility } from '../types/facility';

/**
 * Upgrades for maps saved before a ready-made map was revised, registered by the app that owns the
 * map (the shared package cannot see its art). Applied when a map or a world loads, after the
 * hall's own revisions; each returns the same facility when it has nothing to do.
 */
const revisers: ((f: Facility) => Facility)[] = [];

export function addMapReviser(fn: (f: Facility) => Facility): void {
  if (!revisers.includes(fn)) revisers.push(fn);
}

export function reviseMaps(f: Facility): Facility {
  return revisers.reduce((a, fn) => fn(a), f);
}
