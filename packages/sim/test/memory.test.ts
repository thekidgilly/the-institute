import { describe, expect, it } from 'vitest';
import { retrieveMemories, pruneMemories } from '@institute/sim';
import type { CharacterMemory } from '@institute/shared';
import { makeSim, byName, run } from './helpers';

function mem(p: Partial<CharacterMemory>): CharacterMemory {
  return {
    id: Math.random().toString(36).slice(2), characterId: 'a', category: 'experienced', epistemic: 'knows',
    content: 'nothing special', importance: 5, private: false, aboutCharacterIds: [], tags: [], simTime: 0, source: 'local',
    ...p,
  } as CharacterMemory;
}

describe('memory retrieval', () => {
  it('ranks memories about the people present first', () => {
    const all = [mem({ content: 'The cafeteria coffee is bad' }), mem({ content: 'Bob lied to me', aboutCharacterIds: ['bob'] }), mem({ characterId: 'z', aboutCharacterIds: ['bob'] })];
    const out = retrieveMemories(all, { characterId: 'a', now: 10, peopleIds: ['bob'], limit: 2 });
    expect(out[0].content).toBe('Bob lied to me');
    expect(out.every((m) => m.characterId === 'a')).toBe(true);
  });

  it('can leave out private memories', () => {
    const all = [mem({ content: 'secret', private: true, importance: 10 }), mem({ content: 'open' })];
    expect(retrieveMemories(all, { characterId: 'a', now: 0, limit: 5, excludePrivate: true }).map((m) => m.content)).toEqual(['open']);
  });

  it('pruning keeps personal history and important memories', () => {
    const all = [mem({ category: 'personal_history', importance: 1 }), ...Array.from({ length: 30 }, (_, i) => mem({ category: 'recent', importance: i % 10, simTime: i }))];
    const kept = pruneMemories(all, 'a', 10, 100);
    expect(kept.filter((m) => m.characterId === 'a').length).toBeLessThanOrEqual(10);
    expect(kept.some((m) => m.category === 'personal_history')).toBe(true);
    expect(Math.min(...kept.map((m) => m.importance)) ).toBeLessThanOrEqual(1);
  });
});

describe('relationships and conversations', () => {
  it('characters talk, remember the conversation and their relationship changes', () => {
    const { sim, events } = makeSim();
    const walter = byName(sim, 'Walter');
    const june = byName(sim, 'June');
    const before = JSON.stringify(sim.world.relationships.find((r) => r.fromId === walter.id && r.toId === june.id)?? null);
    sim.apply({ type: 'overrideActivity', id: walter.id, activity: 'socialize', targetCharacterId: june.id });
    run(sim, 3000);
    const convs = sim.world.incidents.filter((i) => i.category === 'conversation');
    expect(convs.length).toBeGreaterThan(0);
    expect(events.some((e) => e.type === 'speech')).toBe(true);
    const after = JSON.stringify(sim.world.relationships.find((r) => r.fromId === walter.id && r.toId === june.id)?? null);
    expect(after).not.toBe(before);
    expect(sim.world.memories.some((m) => m.characterId === walter.id && m.aboutCharacterIds.includes(june.id) && m.simTime > 0)).toBe(true);
  });

  it('the director can set relationship values and undo it', () => {
    const { sim } = makeSim();
    const walter = byName(sim, 'Walter');
    const june = byName(sim, 'June');
    expect(sim.apply({ type: 'setRelationship', fromId: walter.id, toId: june.id, values: { trust: 5 } }).ok).toBe(true);
    expect(sim.relationship(walter.id, june.id)!.trust).toBe(5);
    sim.apply({ type: 'undo' });
    expect(sim.relationship(walter.id, june.id)?.trust).not.toBe(5);
  });
});
