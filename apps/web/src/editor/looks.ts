/**
 * The Library's characters: the ready-made characters in the private characters atlas (built by
 * scripts/licensed/temple_characters.py), each with who they are when they arrive. Everything
 * here can be changed in the character editor once they are on the map.
 */
import type { CharacterAppearance, CharacterDraft } from '@institute/shared';
import { lookEntries } from '../game/licensed';

export interface LookPreset {
  id: string;
  /** The pack's name for the character, e.g. "Cultist 3". */
  label: string;
  pack: string;
  draft: CharacterDraft;
}

const P = (confidence: number, curiosity: number, introversion: number, sociability: number, empathy: number, humor: number, competitiveness: number, riskTolerance: number, decisionTendencies: string) => ({
  confidence,
  curiosity,
  introversion,
  sociability,
  empathy,
  humor,
  competitiveness,
  riskTolerance,
  decisionTendencies,
});

/** Used only where the character art is missing (a build without the private atlas). */
const FALLBACK: CharacterAppearance = { skinTone: '#c99a74', hairStyle: 'short', hairColor: '#2a2420', face: 'neutral', facialHair: 'none', clothing: 'robe', clothingColor: '#2a3350', accentColor: '#9a2a2a', accessories: [] };

const PEOPLE: Record<string, CharacterDraft> = {
  'rt-cultist-1': { kind: 'subject', firstName: 'Ash', lastName: 'Morrow', occupation: 'Acolyte', background: 'Keeps the candles lit and the doors shut. Has never asked what is under the temple.', personality: P(40, 45, 65, 35, 50, 20, 30, 35, 'Follows the order of service. Waits to be told.') },
  'rt-cultist-2': { kind: 'subject', firstName: 'Wren', lastName: 'Halloway', occupation: 'Acolyte', background: 'Joined for the quiet and stayed for the answers she was promised.', personality: P(55, 70, 50, 55, 60, 35, 35, 45, 'Asks one question too many, then prays about it.') },
  'rt-cultist-3': { kind: 'subject', firstName: 'Oren', lastName: 'Vale', occupation: 'Acolyte', background: 'Copies the old texts by hand. Knows more of them than the Leader thinks.', personality: P(45, 85, 75, 25, 40, 25, 40, 30, 'Studies first. Decides late.') },
  'rt-cultist-4': { kind: 'subject', firstName: 'Silas', lastName: 'Fenn', occupation: 'Acolyte', background: 'The pale one. Says he has already seen what the others are waiting for.', personality: P(70, 50, 60, 30, 25, 15, 60, 70, 'Certain, and quick to act on it.') },
  'rt-cultist-5': { kind: 'subject', firstName: 'Nyx', lastName: 'Calder', occupation: 'Acolyte', background: 'Sings during the rites. Nobody taught her the words.', personality: P(60, 60, 40, 70, 65, 45, 30, 50, 'Goes with the group, and lifts it.') },
  'rt-cultist-6': { kind: 'subject', firstName: 'Rook', lastName: 'Ashby', occupation: 'Acolyte', background: 'The youngest. Watches the Leader more than the altar.', personality: P(35, 75, 55, 45, 55, 40, 45, 60, 'Curious and restless. Tests the rules.') },
  'rt-leader': { kind: 'staff', firstName: 'Malek', lastName: 'Thorne', occupation: 'High Priest', background: 'Wears the red. Calls the spirits, and says they answer.', clearance: 3, personality: P(90, 55, 45, 60, 30, 20, 80, 75, 'Decides for everyone, and says it was the will of the temple.') },
  'rt-discoverer-1': { kind: 'subject', firstName: 'Iris', lastName: 'Hale', occupation: 'Scholar', background: 'Came to catalogue the ruins. Sits where she can see the inscriptions and writes everything down.', autonomy: 'frozen', personality: P(60, 95, 70, 35, 55, 40, 30, 35, 'Records before she reacts.') },
  'rt-discoverer-2': { kind: 'subject', firstName: 'Bram', lastName: 'Kettle', occupation: 'Explorer', background: 'Lantern in hand, map in his head. The first one in and, so far, the last one out.', autonomy: 'frozen', personality: P(75, 85, 35, 55, 45, 60, 50, 85, 'Goes in first and works it out on the way.') },
  'rt-ghost': { kind: 'subject', firstName: 'Shade', lastName: 'of the Altar', occupation: 'Summoned spirit', background: 'What the Leader calls up from below the altar. Nobody agrees on what it wants.', personality: P(80, 30, 85, 10, 5, 0, 70, 90, 'Drifts toward whoever is afraid.') },
};

/** The characters this build has art for, in the pack's order. */
export function lookPresets(): LookPreset[] {
  return lookEntries().map((l) => {
    const who = PEOPLE[l.id] ?? { kind: 'subject' as const, firstName: l.label, lastName: '', occupation: 'Visitor' };
    return {
      id: l.id,
      label: l.label,
      pack: l.pack,
      draft: { genderPresentation: 'Unspecified', age: 30, ...who, appearance: { ...FALLBACK, look: l.id } },
    };
  });
}
