/**
 * Relevance-based memory retrieval (spec §10): instead of sending a character's whole history,
 * score each memory against the current situation and return the top N.
 */
import type { CharacterMemory, ID } from '@institute/shared';

export interface RetrievalQuery {
  characterId: ID;
  now: number;
  roomId?: string;
  peopleIds?: ID[];
  keywords?: string[];
  limit: number;
  /** Exclude private memories (used for what a character might say to someone else). */
  excludePrivate?: boolean;
}

const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'at', 'is', 'was', 'for', 'with', 'her', 'his', 'she', 'he', 'they', 'it', 'that', 'this']);

export function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

export function scoreMemory(m: CharacterMemory, q: RetrievalQuery): number {
  const ageMin = Math.max(0, q.now - m.simTime);
  // Recency: half-life of ~2 sim days, floored so personal history never vanishes.
  const recency = Math.max(0.25, Math.pow(0.5, ageMin / 2880));
  let relevance = 0;
  if (q.roomId && m.roomId === q.roomId) relevance += 1.5;
  if (q.peopleIds?.length) {
    for (const p of q.peopleIds) {
      if (m.aboutCharacterIds.includes(p)) relevance += 2.5;
      if (m.sourceCharacterId === p) relevance += 1.5;
    }
  }
  if (q.keywords?.length) {
    const words = new Set([...tokenize(m.content), ...m.tags.map((t) => t.toLowerCase())]);
    for (const k of q.keywords) if (words.has(k.toLowerCase())) relevance += 1;
  }
  const categoryBoost = m.category === 'personal_history' ? 0.5 : m.category === 'important_event' ? 0.8 : 0;
  return (m.importance / 10) * (1 + relevance + categoryBoost) * recency;
}

export function retrieveMemories(all: CharacterMemory[], q: RetrievalQuery): CharacterMemory[] {
  return all
    .filter((m) => m.characterId === q.characterId && !(q.excludePrivate && m.private))
    .map((m) => ({ m, s: scoreMemory(m, q) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, q.limit)
    .map((x) => x.m);
}

/** Keep each character's memory count bounded by dropping the least valuable "recent" memories first. */
export function pruneMemories(all: CharacterMemory[], characterId: ID, max: number, now: number): CharacterMemory[] {
  const mine = all.filter((m) => m.characterId === characterId);
  if (mine.length <= max) return all;
  const removable = mine
    .filter((m) => m.category !== 'personal_history' && m.category !== 'important_event' && (m.category === 'recent' || m.importance <= 3))
    .map((m) => ({ m, s: scoreMemory(m, { characterId, now, limit: 0 }) }))
    .sort((a, b) => a.s - b.s);
  const drop = new Set(removable.slice(0, mine.length - max).map((x) => x.m.id));
  return all.filter((m) => !drop.has(m.id));
}
