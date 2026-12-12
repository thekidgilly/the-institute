/**
 * The character gallery: one doctor and twenty-five other people to add to the facility in a tap.
 * Each has a look (for the sprite), a name, a role and a sketch of personality; all can be edited.
 */
import type { CharacterDraft } from '../commands';

export interface CharacterPreset {
  id: string;
  label: string;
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

export const CHARACTER_PRESETS: CharacterPreset[] = [
  {
    id: 'doctor',
    label: 'The Doctor',
    draft: {
      kind: 'staff',
      title: 'Dr.',
      firstName: 'Elias',
      lastName: 'Crane',
      age: 44,
      genderPresentation: 'Masculine',
      occupation: 'Research physician',
      background: 'Runs the protocols on the floor. Wears his coat open and his gloves on, and never explains why.',
      clearance: 2,
      appearance: { skinTone: '#c99a74', hairStyle: 'messy', hairColor: '#241c18', face: 'stern', facialHair: 'stubble', clothing: 'lab-coat', clothingColor: '#e6e2d4', accentColor: '#6a4a30', accessories: ['glasses', 'gloves'], frame: 'masculine', build: 'average', shirtColor: '#3a3d44', pantsColor: '#2f3034', shoes: 'boots' },
      personality: P(80, 70, 60, 35, 30, 20, 60, 55, 'Precise and patient. Lets the experiment run before judging it.'),
    },
  },
  {
    id: 'nurse',
    label: 'Night nurse',
    draft: { kind: 'staff', firstName: 'Ruth', lastName: 'Adeyemi', age: 38, genderPresentation: 'Feminine', occupation: 'Nurse', background: 'Knows every patient by their sleep.', clearance: 1, appearance: { skinTone: '#6a4028', hairStyle: 'bun', hairColor: '#1c1814', face: 'soft', facialHair: 'none', clothing: 'scrubs', clothingColor: '#3a8a8a', accentColor: '#e8e4d8', accessories: ['stethoscope', 'badge'], frame: 'feminine' }, personality: P(60, 45, 40, 65, 85, 40, 20, 25, 'Puts people first. Bends rules for comfort, never for convenience.') },
  },
  {
    id: 'guard',
    label: 'Security guard',
    draft: { kind: 'staff', title: 'Sgt.', firstName: 'Dale', lastName: 'Brecker', age: 41, genderPresentation: 'Masculine', occupation: 'Security officer', background: 'Twenty years of standing in doorways.', clearance: 2, appearance: { skinTone: '#e8b98f', hairStyle: 'crew', hairColor: '#6a4a2a', face: 'stern', facialHair: 'mustache', clothing: 'security', clothingColor: '#2e3a4a', accentColor: '#c8a24a', accessories: ['cap', 'badge'], frame: 'masculine', build: 'broad' }, personality: P(75, 25, 55, 40, 35, 25, 55, 45, 'Follows orders to the letter, and expects the same.') },
  },
  {
    id: 'technician',
    label: 'Lab technician',
    draft: { kind: 'staff', firstName: 'Mina', lastName: 'Sato', age: 29, genderPresentation: 'Feminine', occupation: 'Lab technician', background: 'Calibrates the machines nobody else understands.', clearance: 1, appearance: { skinTone: '#e8c4a0', hairStyle: 'ponytail', hairColor: '#1c1814', face: 'sharp', facialHair: 'none', clothing: 'jumpsuit', clothingColor: '#6a7078', accentColor: '#4a8ab0', accessories: ['headset', 'clipboard'], frame: 'feminine', build: 'slim' }, personality: P(55, 85, 70, 30, 50, 35, 40, 40, 'Methodical. Writes everything down twice.') },
  },
  {
    id: 'patient-a',
    label: 'Patient in a gown',
    draft: { kind: 'subject', firstName: 'Arthur', lastName: 'Penn', age: 52, genderPresentation: 'Masculine', occupation: 'Former schoolteacher', background: 'Volunteered for the sleep study. Has not left since.', appearance: { skinTone: '#f2d3b8', hairStyle: 'bald', hairColor: '#8a8a80', face: 'tired', facialHair: 'stubble', clothing: 'gown', clothingColor: '#a8bcc8', accentColor: '#c8a24a', accessories: ['wristband'], frame: 'masculine' }, personality: P(30, 55, 60, 45, 70, 50, 15, 20, 'Gentle. Agrees too quickly, regrets it later.') },
  },
  {
    id: 'patient-b',
    label: 'Patient, long hair',
    draft: { kind: 'subject', firstName: 'Iris', lastName: 'Novak', age: 26, genderPresentation: 'Feminine', occupation: 'Art student', background: 'Sketches the corridors from memory.', appearance: { skinTone: '#e8c4a0', hairStyle: 'long', hairColor: '#8a3a24', face: 'soft', facialHair: 'none', clothing: 'gown', clothingColor: '#b8c4b0', accentColor: '#c8a24a', accessories: ['wristband'], frame: 'feminine', build: 'slim' }, personality: P(40, 85, 65, 45, 70, 55, 20, 50, 'Follows her curiosity, even through locked doors.') },
  },
  {
    id: 'hoodie',
    label: 'Volunteer in a hoodie',
    draft: { kind: 'subject', firstName: 'Marcus', lastName: 'Reed', age: 23, genderPresentation: 'Masculine', occupation: 'Courier', background: 'Signed up for the money. Asks about the money a lot.', appearance: { skinTone: '#8a5a3a', hairStyle: 'curly', hairColor: '#1c1814', face: 'neutral', facialHair: 'none', clothing: 'hoodie', clothingColor: '#5a2a3a', accentColor: '#e8e4dc', accessories: [], frame: 'masculine', build: 'slim', pantsColor: '#3a4a6a', shoes: 'sneakers' }, personality: P(65, 60, 30, 75, 50, 80, 55, 70, 'Jokes first, thinks second.') },
  },
  {
    id: 'janitor',
    label: 'Janitor',
    draft: { kind: 'staff', firstName: 'Walt', lastName: 'Okafor', age: 61, genderPresentation: 'Masculine', occupation: 'Custodian', background: 'Has keys to rooms that are not on the plans.', clearance: 1, appearance: { skinTone: '#4a2c1c', hairStyle: 'short', hairColor: '#a8a8a0', face: 'tired', facialHair: 'beard', clothing: 'overalls', clothingColor: '#4a5a3a', accentColor: '#c8a24a', accessories: ['cap', 'gloves'], frame: 'masculine', shirtColor: '#b8a888' }, personality: P(55, 50, 65, 50, 60, 45, 15, 30, 'Sees everything, says little.') },
  },
  {
    id: 'psychiatrist',
    label: 'Psychiatrist',
    draft: { kind: 'staff', title: 'Dr.', firstName: 'Helena', lastName: 'Voss', age: 49, genderPresentation: 'Feminine', occupation: 'Psychiatrist', background: 'Speaks softly. Writes quickly.', clearance: 2, appearance: { skinTone: '#f2d3b8', hairStyle: 'bob', hairColor: '#3a2a1c', face: 'sharp', facialHair: 'none', clothing: 'suit', clothingColor: '#3a3a3e', accentColor: '#7a2e24', accessories: ['glasses', 'tie'], frame: 'feminine' }, personality: P(80, 75, 55, 45, 40, 20, 65, 50, 'Probes gently until something gives.') },
  },
  {
    id: 'cook',
    label: 'Cook',
    draft: { kind: 'staff', firstName: 'Rosa', lastName: 'Delgado', age: 45, genderPresentation: 'Feminine', occupation: 'Cafeteria cook', background: 'Feeds everyone the same stew and remembers how each likes it.', clearance: 0, appearance: { skinTone: '#b07a52', hairStyle: 'bun', hairColor: '#1c1814', face: 'soft', facialHair: 'none', clothing: 'uniform', clothingColor: '#e8e4dc', accentColor: '#a8242e', accessories: ['gloves'], frame: 'feminine', build: 'broad', pantsColor: '#3a3a3e', shoes: 'shoes' }, personality: P(65, 40, 30, 80, 80, 70, 25, 35, 'Mothers everyone. Gossips more than she should.') },
  },
  {
    id: 'officer',
    label: 'Army liaison',
    draft: { kind: 'staff', title: 'Maj.', firstName: 'Thomas', lastName: 'Hale', age: 47, genderPresentation: 'Masculine', occupation: 'Military liaison', background: 'Reports to people who do not exist on paper.', clearance: 3, appearance: { skinTone: '#e8b98f', hairStyle: 'crew', hairColor: '#9a6a3a', face: 'stern', facialHair: 'none', clothing: 'uniform', clothingColor: '#56603f', accentColor: '#c8a24a', accessories: ['badge'], frame: 'masculine', build: 'broad' }, personality: P(90, 35, 50, 40, 20, 15, 80, 65, 'Wants results, not explanations.') },
  },
  {
    id: 'engineer',
    label: 'Engineer',
    draft: { kind: 'staff', firstName: 'Priya', lastName: 'Raman', age: 34, genderPresentation: 'Feminine', occupation: 'Facilities engineer', background: 'Keeps the lights on and the vents quiet. Mostly.', clearance: 1, appearance: { skinTone: '#8a5a3a', hairStyle: 'braids', hairColor: '#1c1814', face: 'neutral', facialHair: 'none', clothing: 'jumpsuit', clothingColor: '#c86a2a', accentColor: '#e8e4dc', accessories: ['gloves', 'headset'], frame: 'feminine' }, personality: P(70, 80, 45, 50, 55, 50, 45, 60, 'Fixes first, asks permission later.') },
  },
  {
    id: 'student',
    label: 'Student volunteer',
    draft: { kind: 'subject', firstName: 'Lena', lastName: 'Marsh', age: 20, genderPresentation: 'Feminine', occupation: 'Psychology student', background: 'Thought this would be good for her thesis.', appearance: { skinTone: '#f2d3b8', hairStyle: 'ponytail', hairColor: '#c8a060', face: 'soft', facialHair: 'none', clothing: 'sweater', clothingColor: '#4a5a7a', accentColor: '#e8a0b0', accessories: [], frame: 'feminine', build: 'slim', pantsColor: '#3a4a6a', shoes: 'sneakers' }, personality: P(45, 90, 40, 65, 70, 55, 35, 55, 'Asks why. Then asks why again.') },
  },
  {
    id: 'old-man',
    label: 'Elderly subject',
    draft: { kind: 'subject', firstName: 'Harold', lastName: 'Finch', age: 78, genderPresentation: 'Masculine', occupation: 'Retired watchmaker', background: 'Fixes clocks that have no reason to be wrong.', appearance: { skinTone: '#e8b98f', hairStyle: 'bald', hairColor: '#e8e4dc', face: 'tired', facialHair: 'beard', clothing: 'sweater', clothingColor: '#7a6a3a', accentColor: '#c8a24a', accessories: ['glasses'], frame: 'masculine', build: 'slim', pantsColor: '#4a4238' }, personality: P(50, 65, 60, 50, 65, 60, 20, 20, 'Takes his time. Usually right.') },
  },
  {
    id: 'old-woman',
    label: 'Elderly subject',
    draft: { kind: 'subject', firstName: 'Edith', lastName: 'Gray', age: 74, genderPresentation: 'Feminine', occupation: 'Former switchboard operator', background: 'Hears voices in the wiring. Swears they are real calls.', appearance: { skinTone: '#f2d3b8', hairStyle: 'bob', hairColor: '#e0e0d8', face: 'soft', facialHair: 'none', clothing: 'dress', clothingColor: '#6a4a6a', accentColor: '#e8e4d8', accessories: ['glasses'], frame: 'feminine' }, personality: P(55, 70, 45, 60, 75, 50, 15, 30, 'Polite to a fault, stubborn underneath.') },
  },
  {
    id: 'athlete',
    label: 'Athlete',
    draft: { kind: 'subject', firstName: 'Jordan', lastName: 'Cole', age: 27, genderPresentation: 'Masculine', occupation: 'Former sprinter', background: 'Here for the endurance trials. Never tires, never sleeps.', appearance: { skinTone: '#6a4028', hairStyle: 'afro', hairColor: '#1c1814', face: 'neutral', facialHair: 'none', clothing: 'tracksuit', clothingColor: '#2a4a8a', accentColor: '#e8e4dc', accessories: ['wristband'], frame: 'masculine', build: 'broad', shoes: 'sneakers' }, personality: P(85, 45, 35, 60, 45, 55, 90, 70, 'Turns everything into a race.') },
  },
  {
    id: 'clerk',
    label: 'Records clerk',
    draft: { kind: 'staff', firstName: 'Agnes', lastName: 'Whitlock', age: 33, genderPresentation: 'Feminine', occupation: 'Records clerk', background: 'Files what happens. Sometimes files what did not.', clearance: 2, appearance: { skinTone: '#e8c4a0', hairStyle: 'bob', hairColor: '#1c1814', face: 'sharp', facialHair: 'none', clothing: 'suit', clothingColor: '#4a5a7a', accentColor: '#c8a24a', accessories: ['badge', 'clipboard'], frame: 'feminine', build: 'slim' }, personality: P(60, 55, 70, 35, 40, 30, 50, 25, 'Exact. Quietly ambitious.') },
  },
  {
    id: 'watchman',
    label: 'Night watchman',
    draft: { kind: 'staff', firstName: 'Earl', lastName: 'Tibbs', age: 58, genderPresentation: 'Masculine', occupation: 'Night watchman', background: 'Walks the same loop every hour and counts the doors.', clearance: 1, appearance: { skinTone: '#d19a6c', hairStyle: 'short', hairColor: '#a8a8a0', face: 'tired', facialHair: 'mustache', clothing: 'security', clothingColor: '#3a3a2a', accentColor: '#c8a24a', accessories: ['cap'], frame: 'masculine', build: 'broad' }, personality: P(50, 40, 65, 35, 50, 40, 25, 30, 'Cautious. Trusts his own eyes over orders.') },
  },
  {
    id: 'radio',
    label: 'Radio operator',
    draft: { kind: 'staff', firstName: 'Nadia', lastName: 'Kovac', age: 31, genderPresentation: 'Feminine', occupation: 'Radio operator', background: 'Listens to the surface. Sometimes the surface listens back.', clearance: 2, appearance: { skinTone: '#e8b98f', hairStyle: 'side-part', hairColor: '#3a2a1c', face: 'neutral', facialHair: 'none', clothing: 'uniform', clothingColor: '#3a4a5a', accentColor: '#c8a24a', accessories: ['headset'], frame: 'feminine' }, personality: P(60, 75, 60, 40, 55, 40, 40, 50, 'Calm under pressure. Hates silence.') },
  },
  {
    id: 'archivist',
    label: 'Archivist',
    draft: { kind: 'staff', firstName: 'Simon', lastName: 'Ashby', age: 55, genderPresentation: 'Masculine', occupation: 'Archivist', background: 'Knows which files are missing pages, and why.', clearance: 3, appearance: { skinTone: '#f2d3b8', hairStyle: 'side-part', hairColor: '#e0d0a0', face: 'sharp', facialHair: 'none', clothing: 'sweater', clothingColor: '#2e3a2e', accentColor: '#7a2e24', accessories: ['glasses', 'tie'], frame: 'masculine', build: 'slim', shirtColor: '#e8e6e0', pantsColor: '#3a3a3e' }, personality: P(50, 90, 80, 25, 45, 30, 30, 25, 'Patient, private, impossible to rush.') },
  },
  {
    id: 'mechanic',
    label: 'Mechanic',
    draft: { kind: 'staff', firstName: 'Gus', lastName: 'Moreno', age: 39, genderPresentation: 'Masculine', occupation: 'Mechanic', background: 'Keeps the generators turning on spare parts and swearing.', clearance: 1, appearance: { skinTone: '#b07a52', hairStyle: 'messy', hairColor: '#1c1814', face: 'neutral', facialHair: 'stubble', clothing: 'jumpsuit', clothingColor: '#2e3440', accentColor: '#c86a2a', accessories: ['gloves'], frame: 'masculine', build: 'broad' }, personality: P(70, 50, 40, 55, 45, 65, 50, 65, 'Hands-on. Distrusts anything without moving parts.') },
  },
  {
    id: 'chemist',
    label: 'Chemist',
    draft: { kind: 'staff', title: 'Dr.', firstName: 'Amara', lastName: 'Osei', age: 36, genderPresentation: 'Feminine', occupation: 'Pharmacologist', background: 'Mixes the compounds the reports call "Protocol B".', clearance: 2, appearance: { skinTone: '#4a2c1c', hairStyle: 'braids', hairColor: '#1c1814', face: 'sharp', facialHair: 'none', clothing: 'lab-coat', clothingColor: '#e8e6dc', accentColor: '#3a6a8a', accessories: ['glasses', 'gloves', 'badge'], frame: 'feminine', shirtColor: '#3a4a5a' }, personality: P(75, 85, 55, 40, 35, 30, 60, 60, 'Brilliant and impatient with doubt.') },
  },
  {
    id: 'drifter',
    label: 'Subject in a jumpsuit',
    draft: { kind: 'subject', firstName: 'Cal', lastName: 'Rourke', age: 34, genderPresentation: 'Masculine', occupation: 'Drifter', background: 'No address, no family, no questions. Exactly what they wanted.', appearance: { skinTone: '#d19a6c', hairStyle: 'messy', hairColor: '#6a4a2a', face: 'stern', facialHair: 'stubble', clothing: 'jumpsuit', clothingColor: '#5b6347', accentColor: '#c8a24a', accessories: [], frame: 'masculine' }, personality: P(60, 50, 55, 35, 30, 45, 55, 80, 'Looks for the exit in every room.') },
  },
  {
    id: 'medic',
    label: 'Medic',
    draft: { kind: 'staff', firstName: 'Owen', lastName: 'Fitch', age: 30, genderPresentation: 'Masculine', occupation: 'Medic', background: 'First to arrive, last to leave the Medical Bay.', clearance: 1, appearance: { skinTone: '#e8c4a0', hairStyle: 'short', hairColor: '#c8a060', face: 'soft', facialHair: 'none', clothing: 'scrubs', clothingColor: '#3a5a8a', accentColor: '#e8e4d8', accessories: ['stethoscope', 'gloves'], frame: 'masculine', build: 'slim' }, personality: P(55, 55, 45, 60, 85, 45, 25, 35, 'Steady hands, worried eyes.') },
  },
  {
    id: 'agent',
    label: 'Government agent',
    draft: { kind: 'staff', firstName: 'Victor', lastName: 'Lang', age: 42, genderPresentation: 'Masculine', occupation: 'Agency observer', background: 'Visits on Thursdays. Nobody signs him in.', clearance: 3, appearance: { skinTone: '#e8b98f', hairStyle: 'pompadour', hairColor: '#1c1814', face: 'sharp', facialHair: 'none', clothing: 'suit', clothingColor: '#1e1e22', accentColor: '#3a3a3e', accessories: ['glasses', 'tie'], frame: 'masculine', shoes: 'shoes' }, personality: P(90, 60, 70, 30, 15, 10, 75, 55, 'Watches the watchers.') },
  },
  {
    id: 'artist',
    label: 'Musician',
    draft: { kind: 'subject', firstName: 'Sasha', lastName: 'Bell', age: 29, genderPresentation: 'Feminine', occupation: 'Session musician', background: 'Hums the same tune the vents make at night.', appearance: { skinTone: '#b07a52', hairStyle: 'curly', hairColor: '#3a2a1c', face: 'soft', facialHair: 'none', clothing: 'hoodie', clothingColor: '#a8242e', accentColor: '#e8e4dc', accessories: ['wristband'], frame: 'feminine', pantsColor: '#2a2a30', shoes: 'boots' }, personality: P(55, 75, 50, 60, 65, 75, 30, 65, 'Feels first, explains never.') },
  },
];
