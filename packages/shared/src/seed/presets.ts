/**
 * The character gallery (the Library's ready-made people): twenty-six people in the house outfit
 * (white tee, grey sweats) across the three skin tones and ten hairstyles, and two of the Head
 * Doctor's hazmat staff. Each has a look, a name, a role and a sketch of personality; all can be edited.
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
      appearance: { skinTone: '#c68b5f', hairStyle: 'side-part', hairColor: '#241c18', face: 'neutral', facialHair: 'stubble', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'masculine' },
      personality: P(80, 70, 60, 35, 30, 20, 60, 55, 'Precise and patient. Lets the experiment run before judging it.'),
    },
  },
  {
    id: 'nurse',
    label: 'Night nurse',
    draft: { kind: 'staff', firstName: 'Ruth', lastName: 'Adeyemi', age: 38, genderPresentation: 'Feminine', occupation: 'Nurse', background: 'Knows every patient by their sleep.', clearance: 1, appearance: { skinTone: '#6b4431', hairStyle: 'bun', hairColor: '#1c1814', face: 'neutral', facialHair: 'none', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'feminine' }, personality: P(60, 45, 40, 65, 85, 40, 20, 25, 'Puts people first. Bends rules for comfort, never for convenience.') },
  },
  {
    id: 'guard',
    label: 'Security guard',
    draft: { kind: 'staff', title: 'Sgt.', firstName: 'Dale', lastName: 'Brecker', age: 41, genderPresentation: 'Masculine', occupation: 'Security officer', background: 'Twenty years of standing in doorways.', clearance: 2, appearance: { skinTone: '#efc29e', hairStyle: 'crew', hairColor: '#6a4a2a', face: 'neutral', facialHair: 'mustache', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'masculine' }, personality: P(75, 25, 55, 40, 35, 25, 55, 45, 'Follows orders to the letter, and expects the same.') },
  },
  {
    id: 'technician',
    label: 'Lab technician',
    draft: { kind: 'staff', firstName: 'Mina', lastName: 'Sato', age: 29, genderPresentation: 'Feminine', occupation: 'Lab technician', background: 'Calibrates the machines nobody else understands.', clearance: 1, appearance: { skinTone: '#efc29e', hairStyle: 'ponytail', hairColor: '#1c1814', face: 'neutral', facialHair: 'none', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'feminine' }, personality: P(55, 85, 70, 30, 50, 35, 40, 40, 'Methodical. Writes everything down twice.') },
  },
  {
    id: 'patient-a',
    label: 'Patient in a gown',
    draft: { kind: 'subject', firstName: 'Arthur', lastName: 'Penn', age: 52, genderPresentation: 'Masculine', occupation: 'Former schoolteacher', background: 'Volunteered for the sleep study. Has not left since.', appearance: { skinTone: '#efc29e', hairStyle: 'crew', hairColor: '#8a8a80', face: 'neutral', facialHair: 'stubble', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'masculine' }, personality: P(30, 55, 60, 45, 70, 50, 15, 20, 'Gentle. Agrees too quickly, regrets it later.') },
  },
  {
    id: 'patient-b',
    label: 'Patient, long hair',
    draft: { kind: 'subject', firstName: 'Iris', lastName: 'Novak', age: 26, genderPresentation: 'Feminine', occupation: 'Art student', background: 'Sketches the corridors from memory.', appearance: { skinTone: '#efc29e', hairStyle: 'long', hairColor: '#8a3a24', face: 'neutral', facialHair: 'none', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'feminine' }, personality: P(40, 85, 65, 45, 70, 55, 20, 50, 'Follows her curiosity, even through locked doors.') },
  },
  {
    id: 'hoodie',
    label: 'Volunteer in a hoodie',
    draft: { kind: 'subject', firstName: 'Marcus', lastName: 'Reed', age: 23, genderPresentation: 'Masculine', occupation: 'Courier', background: 'Signed up for the money. Asks about the money a lot.', appearance: { skinTone: '#c68b5f', hairStyle: 'curly', hairColor: '#1c1814', face: 'neutral', facialHair: 'none', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'masculine' }, personality: P(65, 60, 30, 75, 50, 80, 55, 70, 'Jokes first, thinks second.') },
  },
  {
    id: 'janitor',
    label: 'Janitor',
    draft: { kind: 'staff', firstName: 'Walt', lastName: 'Okafor', age: 61, genderPresentation: 'Masculine', occupation: 'Custodian', background: 'Has keys to rooms that are not on the plans.', clearance: 1, appearance: { skinTone: '#6b4431', hairStyle: 'short', hairColor: '#a8a8a0', face: 'neutral', facialHair: 'beard', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'masculine' }, personality: P(55, 50, 65, 50, 60, 45, 15, 30, 'Sees everything, says little.') },
  },
  {
    id: 'psychiatrist',
    label: 'Psychiatrist',
    draft: { kind: 'staff', title: 'Dr.', firstName: 'Helena', lastName: 'Voss', age: 49, genderPresentation: 'Feminine', occupation: 'Psychiatrist', background: 'Speaks softly. Writes quickly.', clearance: 2, appearance: { skinTone: '#efc29e', hairStyle: 'bob', hairColor: '#3a2a1c', face: 'neutral', facialHair: 'none', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'feminine' }, personality: P(80, 75, 55, 45, 40, 20, 65, 50, 'Probes gently until something gives.') },
  },
  {
    id: 'cook',
    label: 'Cook',
    draft: { kind: 'staff', firstName: 'Rosa', lastName: 'Delgado', age: 45, genderPresentation: 'Feminine', occupation: 'Cafeteria cook', background: 'Feeds everyone the same stew and remembers how each likes it.', clearance: 0, appearance: { skinTone: '#c68b5f', hairStyle: 'bun', hairColor: '#1c1814', face: 'neutral', facialHair: 'none', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'feminine' }, personality: P(65, 40, 30, 80, 80, 70, 25, 35, 'Mothers everyone. Gossips more than she should.') },
  },
  {
    id: 'officer',
    label: 'Army liaison',
    draft: { kind: 'staff', title: 'Maj.', firstName: 'Thomas', lastName: 'Hale', age: 47, genderPresentation: 'Masculine', occupation: 'Military liaison', background: 'Reports to people who do not exist on paper.', clearance: 3, appearance: { skinTone: '#efc29e', hairStyle: 'crew', hairColor: '#9a6a3a', face: 'neutral', facialHair: 'none', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'masculine' }, personality: P(90, 35, 50, 40, 20, 15, 80, 65, 'Wants results, not explanations.') },
  },
  {
    id: 'engineer',
    label: 'Engineer',
    draft: { kind: 'staff', firstName: 'Priya', lastName: 'Raman', age: 34, genderPresentation: 'Feminine', occupation: 'Facilities engineer', background: 'Keeps the lights on and the vents quiet. Mostly.', clearance: 1, appearance: { skinTone: '#c68b5f', hairStyle: 'curly', hairColor: '#1c1814', face: 'neutral', facialHair: 'none', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'feminine' }, personality: P(70, 80, 45, 50, 55, 50, 45, 60, 'Fixes first, asks permission later.') },
  },
  {
    id: 'student',
    label: 'Student volunteer',
    draft: { kind: 'subject', firstName: 'Lena', lastName: 'Marsh', age: 20, genderPresentation: 'Feminine', occupation: 'Psychology student', background: 'Thought this would be good for her thesis.', appearance: { skinTone: '#efc29e', hairStyle: 'ponytail', hairColor: '#c8a060', face: 'neutral', facialHair: 'none', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'feminine' }, personality: P(45, 90, 40, 65, 70, 55, 35, 55, 'Asks why. Then asks why again.') },
  },
  {
    id: 'old-man',
    label: 'Elderly subject',
    draft: { kind: 'subject', firstName: 'Harold', lastName: 'Finch', age: 78, genderPresentation: 'Masculine', occupation: 'Retired watchmaker', background: 'Fixes clocks that have no reason to be wrong.', appearance: { skinTone: '#efc29e', hairStyle: 'side-part', hairColor: '#e0ddd4', face: 'neutral', facialHair: 'beard', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'masculine' }, personality: P(50, 65, 60, 50, 65, 60, 20, 20, 'Takes his time. Usually right.') },
  },
  {
    id: 'old-woman',
    label: 'Elderly subject',
    draft: { kind: 'subject', firstName: 'Edith', lastName: 'Gray', age: 74, genderPresentation: 'Feminine', occupation: 'Former switchboard operator', background: 'Hears voices in the wiring. Swears they are real calls.', appearance: { skinTone: '#efc29e', hairStyle: 'bun', hairColor: '#d8d4cc', face: 'neutral', facialHair: 'none', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'feminine' }, personality: P(55, 70, 45, 60, 75, 50, 15, 30, 'Polite to a fault, stubborn underneath.') },
  },
  {
    id: 'athlete',
    label: 'Athlete',
    draft: { kind: 'subject', firstName: 'Jordan', lastName: 'Cole', age: 27, genderPresentation: 'Masculine', occupation: 'Former sprinter', background: 'Here for the endurance trials. Never tires, never sleeps.', appearance: { skinTone: '#6b4431', hairStyle: 'crew', hairColor: '#1c1814', face: 'neutral', facialHair: 'none', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'masculine' }, personality: P(85, 45, 35, 60, 45, 55, 90, 70, 'Turns everything into a race.') },
  },
  {
    id: 'clerk',
    label: 'Records clerk',
    draft: { kind: 'staff', firstName: 'Agnes', lastName: 'Whitlock', age: 33, genderPresentation: 'Feminine', occupation: 'Records clerk', background: 'Files what happens. Sometimes files what did not.', clearance: 2, appearance: { skinTone: '#efc29e', hairStyle: 'bob', hairColor: '#6a4a2a', face: 'neutral', facialHair: 'none', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'feminine' }, personality: P(60, 55, 70, 35, 40, 30, 50, 25, 'Exact. Quietly ambitious.') },
  },
  {
    id: 'watchman',
    label: 'Night watchman',
    draft: { kind: 'staff', firstName: 'Earl', lastName: 'Tibbs', age: 58, genderPresentation: 'Masculine', occupation: 'Night watchman', background: 'Walks the same loop every hour and counts the doors.', clearance: 1, appearance: { skinTone: '#c68b5f', hairStyle: 'short', hairColor: '#5a5a54', face: 'neutral', facialHair: 'mustache', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'masculine' }, personality: P(50, 40, 65, 35, 50, 40, 25, 30, 'Cautious. Trusts his own eyes over orders.') },
  },
  {
    id: 'radio',
    label: 'Radio operator',
    draft: { kind: 'staff', firstName: 'Nadia', lastName: 'Kovac', age: 31, genderPresentation: 'Feminine', occupation: 'Radio operator', background: 'Listens to the surface. Sometimes the surface listens back.', clearance: 2, appearance: { skinTone: '#c68b5f', hairStyle: 'long', hairColor: '#3a2a1c', face: 'neutral', facialHair: 'none', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'feminine' }, personality: P(60, 75, 60, 40, 55, 40, 40, 50, 'Calm under pressure. Hates silence.') },
  },
  {
    id: 'archivist',
    label: 'Archivist',
    draft: { kind: 'staff', firstName: 'Simon', lastName: 'Ashby', age: 55, genderPresentation: 'Masculine', occupation: 'Archivist', background: 'Knows which files are missing pages, and why.', clearance: 3, appearance: { skinTone: '#efc29e', hairStyle: 'side-part', hairColor: '#6a6a64', face: 'neutral', facialHair: 'goatee', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'masculine' }, personality: P(50, 90, 80, 25, 45, 30, 30, 25, 'Patient, private, impossible to rush.') },
  },
  {
    id: 'mechanic',
    label: 'Mechanic',
    draft: { kind: 'staff', firstName: 'Gus', lastName: 'Moreno', age: 39, genderPresentation: 'Masculine', occupation: 'Mechanic', background: 'Keeps the generators turning on spare parts and swearing.', clearance: 1, appearance: { skinTone: '#c68b5f', hairStyle: 'messy', hairColor: '#2a2018', face: 'neutral', facialHair: 'stubble', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'masculine' }, personality: P(70, 50, 40, 55, 45, 65, 50, 65, 'Hands-on. Distrusts anything without moving parts.') },
  },
  {
    id: 'chemist',
    label: 'Chemist',
    draft: { kind: 'staff', title: 'Dr.', firstName: 'Amara', lastName: 'Osei', age: 36, genderPresentation: 'Feminine', occupation: 'Pharmacologist', background: 'Mixes the compounds the reports call "Protocol B".', clearance: 2, appearance: { skinTone: '#6b4431', hairStyle: 'curly', hairColor: '#1c1814', face: 'neutral', facialHair: 'none', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'feminine' }, personality: P(75, 85, 55, 40, 35, 30, 60, 60, 'Brilliant and impatient with doubt.') },
  },
  {
    id: 'drifter',
    label: 'Subject in a jumpsuit',
    draft: { kind: 'subject', firstName: 'Cal', lastName: 'Rourke', age: 34, genderPresentation: 'Masculine', occupation: 'Drifter', background: 'No address, no family, no questions. Exactly what they wanted.', appearance: { skinTone: '#efc29e', hairStyle: 'messy', hairColor: '#6a4a2a', face: 'neutral', facialHair: 'beard', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'masculine' }, personality: P(60, 50, 55, 35, 30, 45, 55, 80, 'Looks for the exit in every room.') },
  },
  {
    id: 'medic',
    label: 'Medic',
    draft: { kind: 'staff', firstName: 'Owen', lastName: 'Fitch', age: 30, genderPresentation: 'Masculine', occupation: 'Medic', background: 'First to arrive, last to leave the Medical Bay.', clearance: 1, appearance: { skinTone: '#6b4431', hairStyle: 'short', hairColor: '#1c1814', face: 'neutral', facialHair: 'none', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'masculine' }, personality: P(55, 55, 45, 60, 85, 45, 25, 35, 'Steady hands, worried eyes.') },
  },
  {
    id: 'agent',
    label: 'Government agent',
    draft: { kind: 'staff', firstName: 'Victor', lastName: 'Lang', age: 42, genderPresentation: 'Masculine', occupation: 'Agency observer', background: 'Visits on Thursdays. Nobody signs him in.', clearance: 3, appearance: { skinTone: '#c68b5f', hairStyle: 'side-part', hairColor: '#1c1814', face: 'neutral', facialHair: 'none', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'masculine' }, personality: P(90, 60, 70, 30, 15, 10, 75, 55, 'Watches the watchers.') },
  },
  {
    id: 'artist',
    label: 'Musician',
    draft: { kind: 'subject', firstName: 'Sasha', lastName: 'Bell', age: 29, genderPresentation: 'Feminine', occupation: 'Session musician', background: 'Hums the same tune the vents make at night.', appearance: { skinTone: '#6b4431', hairStyle: 'long', hairColor: '#2a1810', face: 'neutral', facialHair: 'none', clothing: 'sweats', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'feminine' }, personality: P(55, 75, 50, 60, 65, 75, 30, 65, 'Feels first, explains never.') },
  },
  {
    id: 'hazmat-a',
    label: 'Hazmat technician',
    draft: { kind: 'staff', firstName: 'Rook', lastName: 'Varga', age: 35, genderPresentation: 'Masculine', occupation: 'Containment technician', background: 'One of the Head Doctor\'s suited staff. Speaks through the respirator, rarely.', clearance: 2, appearance: { skinTone: '#c68b5f', hairStyle: 'crew', hairColor: '#1c1814', face: 'neutral', facialHair: 'none', clothing: 'hazmat', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'masculine' }, personality: P(60, 40, 70, 25, 30, 15, 45, 55, 'Follows the protocol card to the letter.') },
  },
  {
    id: 'hazmat-b',
    label: 'Hazmat orderly',
    draft: { kind: 'staff', firstName: 'Ines', lastName: 'Marlow', age: 31, genderPresentation: 'Feminine', occupation: 'Containment orderly', background: 'Carries the samples between the labs. Never says what is in them.', clearance: 1, appearance: { skinTone: '#c68b5f', hairStyle: 'crew', hairColor: '#1c1814', face: 'neutral', facialHair: 'none', clothing: 'hazmat', clothingColor: '#8a8d93', accentColor: '#c8a24a', accessories: [], frame: 'masculine' }, personality: P(55, 55, 60, 35, 45, 25, 35, 45, 'Careful. Checks the seals twice.') },
  },
];
