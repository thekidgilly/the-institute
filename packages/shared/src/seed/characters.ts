/**
 * Demonstration characters (spec §19). They are clearly labelled as demo characters in the UI.
 * Each has a different personality, autonomy mode and assigned AI provider so behavioural
 * differences and fallback handling are visible from the first launch.
 */
import type { Character, CharacterMemory, CharacterRelationship } from '../types/character';
import { FLOOR_ID } from '../facility/layout';

const NOW = '2026-12-12T00:00:00.000Z';

export const HEAD_DOCTOR_ID = '6f1c2a8e-0000-4000-8000-000000000001';

type Seed = Omit<Character, 'floorId' | 'needs' | 'emotion' | 'activity' | 'objective' | 'decisions' | 'createdAt' | 'status' | 'facing'> &
  Partial<Pick<Character, 'objective' | 'needs' | 'emotion'>>;

function make(s: Seed): Character {
  return {
    floorId: FLOOR_ID,
    status: 'active',
    createdAt: NOW,
    facing: 'down',
    needs: s.needs ?? { hunger: 70, energy: 80, social: 60, focus: 60, comfort: 70 },
    emotion: s.emotion ?? { mood: 'calm', valence: 10, arousal: 30, stress: 20 },
    activity: null,
    objective: s.objective ?? null,
    decisions: [],
    ...s,
  };
}

export function seedCharacters(): Character[] {
  return [
    make({
      id: HEAD_DOCTOR_ID,
      kind: 'director',
      firstName: 'Victor',
      lastName: 'Holloway',
      title: 'Dr.',
      subjectNumber: 'HD-001',
      age: 56,
      genderPresentation: 'Masculine',
      occupation: 'Head Doctor',
      background:
        'Founding director of the Institute. Former military psychiatrist who wrote the original protocols for Level B-3. Few people have seen his personnel file. Lately he records his own briefings from the command lounge.',
      appearance: {
        skinTone: '#e8c4a0',
        hairStyle: 'side-part',
        hairColor: '#8f8a80',
        face: 'stern',
        facialHair: 'goatee',
        clothing: 'robe',
        clothingColor: '#1c1a26',
        accentColor: '#d8b44a',
        accessories: ['gloves'],
        // The Head Doctor: hooded ceremonial robe with the gold eye, and the eye mask. Other looks
        // (lab coat, suit; plague, gas, porcelain or surgical masks) are in his character screen.
        mask: 'eye',
        frame: 'masculine',
        build: 'average',
        shirtColor: '#3a3d44',
        pantsColor: '#2f3034',
        shoes: 'boots',
      },
      personality: {
        confidence: 90,
        curiosity: 75,
        introversion: 60,
        sociability: 40,
        empathy: 35,
        humor: 20,
        competitiveness: 70,
        riskTolerance: 55,
        decisionTendencies: 'Methodical. Observes before acting. Always has a reason he does not share.',
      },
      ai: { providerId: 'local', modelId: 'local', customInstructions: '', memoryDepth: 8, responseStyle: 'terse', decisionFrequency: 'low' },
      autonomy: 'controlled',
      clearance: 3,
      residenceRoomId: 'quarters',
      workRoomId: 'command',
      isDemo: false,
      position: { x: 64, y: 7 },
    }),
    make({
      id: '6f1c2a8e-0000-4000-8000-000000000412',
      kind: 'subject',
      firstName: 'Walter',
      lastName: 'Kessler',
      subjectNumber: 'S-0412',
      age: 52,
      genderPresentation: 'Masculine',
      occupation: 'Former radio engineer',
      background:
        'Volunteered after his repair shop closed. Methodical, quietly suspicious of the staff, and convinced the radio in Block A is picking up a second signal.',
      appearance: {
        skinTone: '#d9a77f',
        hairStyle: 'side-part',
        hairColor: '#6b6256',
        face: 'tired',
        facialHair: 'mustache',
        clothing: 'jacket',
        clothingColor: '#4a4438',
        accentColor: '#c9b48a',
        accessories: ['glasses', 'wristband'],
      },
      personality: {
        confidence: 45,
        curiosity: 85,
        introversion: 75,
        sociability: 30,
        empathy: 55,
        humor: 35,
        competitiveness: 25,
        riskTolerance: 40,
        decisionTendencies: 'Investigates anything that seems out of place. Avoids crowds. Trusts slowly.',
      },
      ai: { providerId: 'anthropic', modelId: 'claude-haiku-5-5', customInstructions: '', memoryDepth: 8, responseStyle: 'terse', decisionFrequency: 'normal' },
      autonomy: 'autonomous',
      clearance: 0,
      residenceRoomId: 'res-a',
      workRoomId: 'memory-lab',
      isDemo: true,
      position: { x: 9, y: 35 },
    }),
    make({
      id: '6f1c2a8e-0000-4000-8000-000000000419',
      kind: 'subject',
      firstName: 'June',
      lastName: 'Okafor',
      subjectNumber: 'S-0419',
      age: 29,
      genderPresentation: 'Feminine',
      occupation: 'Schoolteacher',
      background:
        'Signed up to pay off her mother\'s medical bills. Warm, quick to laugh and quicker to notice when someone is struggling. Keeps a diary the staff do not know about.',
      appearance: {
        skinTone: '#7a4e32',
        hairStyle: 'curly',
        hairColor: '#1f1a17',
        face: 'soft',
        facialHair: 'none',
        clothing: 'hoodie',
        clothingColor: '#6a3a4a',
        accentColor: '#d69a4a',
        accessories: ['wristband'],
      },
      personality: {
        confidence: 65,
        curiosity: 60,
        introversion: 20,
        sociability: 90,
        empathy: 88,
        humor: 80,
        competitiveness: 30,
        riskTolerance: 45,
        decisionTendencies: 'Goes where the people are. Defuses tension with jokes. Will bend rules for a friend.',
      },
      ai: { providerId: 'openai', modelId: 'gpt-5-mini', customInstructions: '', memoryDepth: 8, responseStyle: 'conversational', decisionFrequency: 'normal' },
      autonomy: 'autonomous',
      clearance: 0,
      residenceRoomId: 'res-a',
      workRoomId: 'sim-lab',
      isDemo: true,
      position: { x: 30, y: 31 },
    }),
    make({
      id: '6f1c2a8e-0000-4000-8000-000000000427',
      kind: 'subject',
      firstName: 'Raymond',
      lastName: 'Tull',
      subjectNumber: 'S-0427',
      age: 37,
      genderPresentation: 'Masculine',
      occupation: 'Discharged Army sergeant',
      background:
        'Left the service under circumstances he will not discuss. Competitive, restless and certain he could run this place better than the people who do.',
      appearance: {
        skinTone: '#c68d63',
        hairStyle: 'crew',
        hairColor: '#3a2b20',
        face: 'sharp',
        facialHair: 'stubble',
        clothing: 'casual',
        clothingColor: '#3a5a6a',
        accentColor: '#9e3b32',
        accessories: ['wristband'],
      },
      personality: {
        confidence: 88,
        curiosity: 50,
        introversion: 35,
        sociability: 55,
        empathy: 30,
        humor: 45,
        competitiveness: 92,
        riskTolerance: 80,
        decisionTendencies: 'Acts first. Tests boundaries. Turns everything into a contest.',
      },
      ai: { providerId: 'gemini', modelId: 'gemini-2.5-flash', customInstructions: '', memoryDepth: 6, responseStyle: 'terse', decisionFrequency: 'high' },
      autonomy: 'directed',
      clearance: 0,
      residenceRoomId: 'res-a',
      workRoomId: 'sim-lab',
      isDemo: true,
      position: { x: 16, y: 31 },
      objective: {
        id: '6f1c2a8e-0000-4000-9000-000000000001',
        description: 'Report to the Simulation Laboratory for your scheduled session.',
        activity: 'experiment',
        targetRoomId: 'sim-lab',
        issuedBy: 'director',
        issuedAt: 470,
        status: 'active',
      },
    }),
    make({
      id: '6f1c2a8e-0000-4000-8000-000000000433',
      kind: 'subject',
      firstName: 'Theodora',
      lastName: 'Marsh',
      subjectNumber: 'S-0433',
      age: 23,
      genderPresentation: 'Feminine',
      occupation: 'Art student',
      background:
        'The newest arrival. Draws everything she sees on the backs of meal cards. Currently held in the Medical Bay for observation after her first Memory Laboratory session.',
      appearance: {
        skinTone: '#f1d2b8',
        hairStyle: 'bob',
        hairColor: '#9c3d22',
        face: 'neutral',
        facialHair: 'none',
        clothing: 'sweater',
        clothingColor: '#7a8a6a',
        accentColor: '#e0c060',
        accessories: ['wristband'],
      },
      personality: {
        confidence: 30,
        curiosity: 90,
        introversion: 65,
        sociability: 45,
        empathy: 70,
        humor: 55,
        competitiveness: 15,
        riskTolerance: 60,
        decisionTendencies: 'Follows her curiosity. Hesitates around authority. Notices details others miss.',
      },
      ai: { providerId: 'local', modelId: 'local', customInstructions: '', memoryDepth: 8, responseStyle: 'expressive', decisionFrequency: 'normal' },
      autonomy: 'frozen',
      clearance: 0,
      residenceRoomId: 'res-a',
      workRoomId: 'memory-lab',
      isDemo: true,
      position: { x: 85, y: 16 },
      emotion: { mood: 'anxious', valence: -25, arousal: 55, stress: 60 },
    }),
    make({
      id: '6f1c2a8e-0000-4000-8000-000000000201',
      kind: 'staff',
      firstName: 'Ingrid',
      lastName: 'Sorensen',
      title: 'Dr.',
      subjectNumber: 'ST-201',
      age: 44,
      genderPresentation: 'Feminine',
      occupation: 'Lead researcher, Memory Laboratory',
      background:
        'Brilliant, impatient and loyal to the work above all. Designed the recall protocol. Privately doubts the Head Doctor\'s latest directives.',
      appearance: {
        skinTone: '#f0d0b0',
        hairStyle: 'ponytail',
        hairColor: '#d8c27a',
        face: 'sharp',
        facialHair: 'none',
        clothing: 'jacket',
        clothingColor: '#4a5a6a',
        accentColor: '#3f5e78',
        accessories: ['badge', 'clipboard'],
      },
      personality: {
        confidence: 80,
        curiosity: 92,
        introversion: 55,
        sociability: 40,
        empathy: 40,
        humor: 30,
        competitiveness: 65,
        riskTolerance: 70,
        decisionTendencies: 'Data first. Will push a protocol further than she should if the results are interesting.',
      },
      ai: { providerId: 'anthropic', modelId: 'claude-sonnet-5-5', customInstructions: '', memoryDepth: 10, responseStyle: 'conversational', decisionFrequency: 'normal' },
      autonomy: 'autonomous',
      clearance: 2,
      residenceRoomId: 'res-b',
      workRoomId: 'memory-lab',
      isDemo: true,
      position: { x: 88, y: 17 },
    }),
    make({
      id: '6f1c2a8e-0000-4000-8000-000000000202',
      kind: 'staff',
      firstName: 'Frank',
      lastName: 'Delgado',
      title: 'Sgt.',
      subjectNumber: 'ST-202',
      age: 48,
      genderPresentation: 'Masculine',
      occupation: 'Security officer',
      background:
        'Twenty years guarding places that do not officially exist. Plays it by the book, mostly. Has a soft spot for the subjects he would never admit to.',
      appearance: {
        skinTone: '#b07a52',
        hairStyle: 'short',
        hairColor: '#2a2420',
        face: 'stern',
        facialHair: 'mustache',
        clothing: 'jacket',
        clothingColor: '#2a2e34',
        accentColor: '#c9a54a',
        accessories: ['cap', 'badge'],
      },
      personality: {
        confidence: 70,
        curiosity: 35,
        introversion: 50,
        sociability: 55,
        empathy: 60,
        humor: 50,
        competitiveness: 45,
        riskTolerance: 30,
        decisionTendencies: 'Follows procedure. Patrols on a schedule. Notices who is where they should not be.',
      },
      ai: { providerId: 'compatible', modelId: '', customInstructions: '', memoryDepth: 6, responseStyle: 'terse', decisionFrequency: 'low' },
      autonomy: 'autonomous',
      clearance: 1,
      residenceRoomId: 'res-b',
      workRoomId: 'security',
      isDemo: true,
      position: { x: 10, y: 11 },
    }),
  ];
}

const W = '6f1c2a8e-0000-4000-8000-000000000412';
const J = '6f1c2a8e-0000-4000-8000-000000000419';
const R = '6f1c2a8e-0000-4000-8000-000000000427';
const T = '6f1c2a8e-0000-4000-8000-000000000433';
const I = '6f1c2a8e-0000-4000-8000-000000000201';
const F = '6f1c2a8e-0000-4000-8000-000000000202';
const H = HEAD_DOCTOR_ID;

function rel(fromId: string, toId: string, v: Partial<CharacterRelationship>): CharacterRelationship {
  return {
    fromId,
    toId,
    familiarity: 20,
    trust: 40,
    friendship: 30,
    conflict: 5,
    cooperation: 40,
    rivalry: 5,
    interactions: 3,
    lastInteraction: 0,
    ...v,
  };
}

export function seedRelationships(): CharacterRelationship[] {
  return [
    rel(W, J, { familiarity: 70, trust: 65, friendship: 60, cooperation: 55, interactions: 24 }),
    rel(J, W, { familiarity: 70, trust: 70, friendship: 72, cooperation: 60, interactions: 24 }),
    rel(R, W, { familiarity: 50, trust: 20, friendship: 15, conflict: 45, rivalry: 60, interactions: 11 }),
    rel(W, R, { familiarity: 50, trust: 15, friendship: 10, conflict: 50, rivalry: 30, interactions: 11 }),
    rel(R, J, { familiarity: 45, trust: 45, friendship: 40, rivalry: 20, interactions: 9 }),
    rel(J, R, { familiarity: 45, trust: 35, friendship: 35, conflict: 15, interactions: 9 }),
    rel(F, R, { familiarity: 55, trust: 25, friendship: 20, conflict: 40, rivalry: 35, interactions: 14 }),
    rel(R, F, { familiarity: 55, trust: 20, friendship: 15, conflict: 55, rivalry: 65, interactions: 14 }),
    rel(I, W, { familiarity: 60, trust: 35, friendship: 20, cooperation: 50, interactions: 18 }),
    rel(W, I, { familiarity: 60, trust: 20, friendship: 15, conflict: 25, interactions: 18 }),
    rel(I, H, { familiarity: 85, trust: 40, friendship: 30, cooperation: 70, rivalry: 30, interactions: 60 }),
    rel(H, I, { familiarity: 85, trust: 55, friendship: 25, cooperation: 70, interactions: 60 }),
    rel(J, T, { familiarity: 25, trust: 50, friendship: 45, interactions: 3 }),
    rel(T, J, { familiarity: 25, trust: 55, friendship: 50, interactions: 3 }),
    rel(F, J, { familiarity: 40, trust: 55, friendship: 45, interactions: 10 }),
    rel(J, F, { familiarity: 40, trust: 50, friendship: 40, interactions: 10 }),
  ];
}

let mi = 0;
function mem(characterId: string, m: Omit<CharacterMemory, 'id' | 'characterId' | 'source' | 'aboutCharacterIds' | 'tags'> & Partial<CharacterMemory>): CharacterMemory {
  mi += 1;
  return {
    id: `6f1c2a8e-0000-4000-a000-${String(mi).padStart(12, '0')}`,
    characterId,
    source: 'system',
    aboutCharacterIds: [],
    tags: [],
    ...m,
  };
}

export function seedMemories(): CharacterMemory[] {
  mi = 0;
  return [
    // Walter
    mem(W, { category: 'personal_history', epistemic: 'experienced', content: 'Ran a radio repair shop in Dayton for nineteen years until it closed.', importance: 7, private: false, simTime: -100000, tags: ['radio', 'past'] }),
    mem(W, { category: 'discovery', epistemic: 'experienced', content: 'Heard a second, fainter voice under the music on the Block A radio at 3 a.m. It repeated a sequence of numbers.', importance: 8, private: true, simTime: -300, roomId: 'res-a', tags: ['radio', 'numbers', 'signal'] }),
    mem(W, { category: 'experiment', epistemic: 'recalls', content: 'Remembers a lighthouse from childhood with a red door. His sister says there was never a lighthouse.', importance: 6, private: true, simTime: -2000, roomId: 'memory-lab', tags: ['lighthouse', 'memory-lab'] }),
    mem(W, { category: 'relationship', epistemic: 'believes', content: 'Raymond Tull reports what people say to the guards.', importance: 6, private: true, simTime: -900, aboutCharacterIds: [R], tags: ['raymond', 'informant'] }),
    mem(W, { category: 'conversation', epistemic: 'told', content: 'June said the Memory Laboratory sessions give her headaches for a day afterwards.', importance: 4, private: false, simTime: -600, sourceCharacterId: J, aboutCharacterIds: [J], tags: ['memory-lab', 'headaches'] }),
    // June
    mem(J, { category: 'personal_history', epistemic: 'experienced', content: 'Taught third grade in Baltimore. Her mother\'s hospital bills are why she is here.', importance: 8, private: true, simTime: -100000, tags: ['family', 'money', 'past'] }),
    mem(J, { category: 'relationship', epistemic: 'experienced', content: 'Walter fixed her broken wristwatch without being asked, then pretended it was nothing.', importance: 6, private: false, simTime: -1500, aboutCharacterIds: [W], tags: ['walter', 'kindness'] }),
    mem(J, { category: 'important_event', epistemic: 'experienced', content: 'Saw Theodora carried into the Medical Bay after her first Memory Laboratory session.', importance: 7, private: false, simTime: -200, roomId: 'medical', aboutCharacterIds: [T], tags: ['theodora', 'medical', 'memory-lab'] }),
    mem(J, { category: 'conversation', epistemic: 'told', content: 'Sgt. Delgado told her the night shift hears knocking from the Isolation Room when it is empty.', importance: 5, private: false, simTime: -800, sourceCharacterId: F, roomId: 'isolation', tags: ['isolation', 'knocking', 'rumour'] }),
    // Raymond
    mem(R, { category: 'personal_history', epistemic: 'experienced', content: 'Discharged from the Army in 1968. Tells people it was a disagreement with an officer.', importance: 8, private: true, simTime: -100000, tags: ['army', 'past'] }),
    mem(R, { category: 'relationship', epistemic: 'believes', content: 'Walter thinks he is smarter than everyone. Needs to be taken down a peg.', importance: 5, private: false, simTime: -700, aboutCharacterIds: [W], tags: ['walter', 'rivalry'] }),
    mem(R, { category: 'important_event', epistemic: 'experienced', content: 'Beat Sgt. Delgado at arm wrestling in the cafeteria. Delgado has not forgotten.', importance: 5, private: false, simTime: -1200, roomId: 'cafeteria', aboutCharacterIds: [F], tags: ['delgado', 'contest'] }),
    // Theodora
    mem(T, { category: 'experiment', epistemic: 'recalls', content: 'Remembers walking through a long white corridor during the Memory Laboratory session. The staff say she never left the chair.', importance: 9, private: true, simTime: -240, roomId: 'memory-lab', tags: ['memory-lab', 'corridor', 'white'] }),
    mem(T, { category: 'relationship', epistemic: 'experienced', content: 'June brought her an extra pudding cup on her first day.', importance: 5, private: false, simTime: -2500, aboutCharacterIds: [J], tags: ['june', 'kindness'] }),
    // Ingrid
    mem(I, { category: 'experiment', epistemic: 'experienced', content: 'Subject S-0433 showed recall of an environment she was never exposed to. Results unexplained.', importance: 9, private: true, simTime: -230, roomId: 'memory-lab', aboutCharacterIds: [T], tags: ['theodora', 'anomaly', 'memory-lab'] }),
    mem(I, { category: 'relationship', epistemic: 'believes', content: 'The Head Doctor is withholding the original protocol notes from her.', importance: 7, private: true, simTime: -1000, aboutCharacterIds: [H], tags: ['holloway', 'protocol', 'archive'] }),
    // Frank
    mem(F, { category: 'important_event', epistemic: 'experienced', content: 'Logged knocking from the empty Isolation Room on three night shifts in a row.', importance: 7, private: false, simTime: -800, roomId: 'isolation', tags: ['isolation', 'knocking'] }),
    mem(F, { category: 'relationship', epistemic: 'experienced', content: 'Lost an arm wrestling match to Raymond Tull in front of the subjects.', importance: 4, private: true, simTime: -1200, roomId: 'cafeteria', aboutCharacterIds: [R], tags: ['raymond', 'contest'] }),
    // Head Doctor
    mem(H, { category: 'important_event', epistemic: 'experienced', content: 'Authorised the extended recall protocol for S-0433 against Dr. Sorensen\'s recommendation.', importance: 9, private: true, simTime: -300, aboutCharacterIds: [T, I], tags: ['theodora', 'protocol'] }),
  ];
}
