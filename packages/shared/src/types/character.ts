import type { Clearance, DecisionSource, Facing, ID, SimMinutes, Vec2 } from './core';

export type CharacterKind = 'subject' | 'staff' | 'director';

export type AutonomyMode = 'autonomous' | 'directed' | 'frozen' | 'controlled';
export const AUTONOMY_MODES: AutonomyMode[] = ['autonomous', 'directed', 'frozen', 'controlled'];

export type CharacterStatus = 'active' | 'archived';

// ---------- Appearance ----------

export type HairStyle = 'short' | 'crew' | 'side-part' | 'long' | 'bob' | 'bun' | 'curly' | 'bald' | 'ponytail' | 'pompadour' | 'messy' | 'afro' | 'braids';
export type FaceStyle = 'neutral' | 'stern' | 'soft' | 'tired' | 'sharp';
export type FacialHair = 'none' | 'mustache' | 'beard' | 'stubble' | 'goatee';
export type ClothingStyle = 'sweats' | 'lab-coat' | 'jumpsuit' | 'security' | 'suit' | 'scrubs' | 'sweater' | 'uniform' | 'gown' | 'hoodie' | 'dress' | 'overalls' | 'tracksuit' | 'casual' | 'jacket' | 'robe' | 'hazmat';
/** Masks, mainly for the Head Doctor. */
export type MaskStyle = 'none' | 'eye' | 'plague' | 'gas' | 'porcelain' | 'surgical';
export const MASK_STYLES: MaskStyle[] = ['none', 'eye', 'plague', 'gas', 'porcelain', 'surgical'];
export type Accessory = 'glasses' | 'badge' | 'clipboard' | 'headset' | 'cap' | 'tie' | 'stethoscope' | 'wristband' | 'gloves';
export type BodyBuild = 'slim' | 'average' | 'broad';
export type BodyFrame = 'masculine' | 'feminine';
export type Footwear = 'boots' | 'shoes' | 'sneakers' | 'slippers';

export const HAIR_STYLES: HairStyle[] = ['short', 'crew', 'side-part', 'messy', 'long', 'bob', 'bun', 'curly', 'afro', 'braids', 'bald', 'ponytail', 'pompadour'];
export const FACE_STYLES: FaceStyle[] = ['neutral', 'stern', 'soft', 'tired', 'sharp'];
export const FACIAL_HAIR: FacialHair[] = ['none', 'mustache', 'beard', 'stubble', 'goatee'];
export const CLOTHING_STYLES: ClothingStyle[] = ['sweats', 'casual', 'jacket', 'hoodie', 'sweater', 'tracksuit', 'dress', 'overalls', 'suit', 'lab-coat', 'robe', 'scrubs', 'security', 'uniform', 'jumpsuit', 'gown', 'hazmat'];
export const BODY_BUILDS: BodyBuild[] = ['slim', 'average', 'broad'];
export const FOOTWEAR: Footwear[] = ['boots', 'shoes', 'sneakers', 'slippers'];
/** The house look (2026-12-12): everyone but the Head Doctor and his hazmat staff wears the grey
 * sweatpants, white T-shirt and white shoes, in one of three skin tones and five hairstyles. */
export const SKIN_TONES = ['#efc29e', '#c68b5f', '#6b4431'] as const;
export const MALE_HAIR: HairStyle[] = ['crew', 'short', 'side-part', 'messy', 'curly'];
export const FEMALE_HAIR: HairStyle[] = ['long', 'bob', 'bun', 'ponytail', 'curly'];
export const ACCESSORIES: Accessory[] = ['glasses', 'badge', 'clipboard', 'headset', 'cap', 'tie', 'stethoscope', 'wristband', 'gloves'];

export interface CharacterAppearance {
  skinTone: string; // hex colour
  hairStyle: HairStyle;
  hairColor: string;
  face: FaceStyle;
  facialHair: FacialHair;
  clothing: ClothingStyle;
  clothingColor: string;
  accentColor: string;
  accessories: Accessory[];
  /** A mask over the face (the Head Doctor's looks). */
  mask?: MaskStyle;
  /** Body shape (defaults: average, and masculine or feminine from the character's presentation). */
  build?: BodyBuild;
  frame?: BodyFrame;
  /** Shirt under a coat, jacket or overalls; trousers; footwear (defaults depend on the outfit). */
  shirtColor?: string;
  pantsColor?: string;
  shoes?: Footwear;
  /** Optional URL of a finished portrait image. When absent the portrait is drawn from the appearance. */
  portraitUrl?: string;
  /** Optional URL of a finished sprite sheet. When absent the sprite is drawn from the appearance. */
  spriteUrl?: string;
  /**
   * A ready-made character from the art packs (e.g. 'rt-cultist-1'): its finished sprite sheet and
   * face are in the private characters atlas. Builds without that art draw from the fields above.
   */
  look?: string;
}

// ---------- Personality ----------

export interface CharacterPersonality {
  confidence: number; // 0..100
  curiosity: number;
  introversion: number;
  sociability: number;
  empathy: number;
  humor: number;
  competitiveness: number;
  riskTolerance: number;
  /** Free text: how this character tends to make decisions. Used by the AI and the local brain's tie-breaks. */
  decisionTendencies: string;
}

export const PERSONALITY_TRAITS = [
  'confidence',
  'curiosity',
  'introversion',
  'sociability',
  'empathy',
  'humor',
  'competitiveness',
  'riskTolerance',
] as const;
export type PersonalityTrait = (typeof PERSONALITY_TRAITS)[number];

// ---------- AI settings ----------

export type ResponseStyle = 'terse' | 'conversational' | 'expressive';
export type DecisionFrequency = 'low' | 'normal' | 'high';

export interface CharacterAISettings {
  /** Provider id, e.g. 'anthropic', 'openai', 'gemini', 'compatible', or 'local' for fallback only. */
  providerId: string;
  modelId: string;
  customInstructions: string;
  /** How many relevant memories are included in each request. */
  memoryDepth: number;
  responseStyle: ResponseStyle;
  decisionFrequency: DecisionFrequency;
}

// ---------- Runtime state ----------

export interface CharacterNeeds {
  /** All needs are 0..100 where 100 is fully satisfied. */
  hunger: number;
  energy: number;
  social: number;
  focus: number;
  comfort: number;
}

export type Emotion =
  | 'calm'
  | 'content'
  | 'cheerful'
  | 'curious'
  | 'anxious'
  | 'irritated'
  | 'tired'
  | 'suspicious'
  | 'lonely'
  | 'focused'
  | 'afraid';

export interface EmotionalState {
  mood: Emotion;
  /** -100 (very negative) .. 100 (very positive) */
  valence: number;
  /** 0 (lethargic) .. 100 (agitated) */
  arousal: number;
  stress: number; // 0..100
}

export type ActivityKind =
  | 'idle'
  | 'wander'
  | 'eat'
  | 'sleep'
  | 'rest'
  | 'socialize'
  | 'converse'
  | 'work'
  | 'read'
  | 'observe'
  | 'experiment'
  | 'patrol'
  | 'investigate'
  | 'goto'
  | 'treatment';

export type ActivitySource = 'routine' | 'need' | 'ai' | 'director' | 'experiment' | 'social' | 'event' | 'controlled';
export type ActivityPhase = 'travel' | 'perform';

export interface CharacterActivity {
  kind: ActivityKind;
  label: string;
  roomId?: ID;
  /** Interaction spot (object id + spot index) the character reserved, if any. */
  objectId?: ID;
  spotIndex?: number;
  targetTile?: Vec2;
  targetCharacterId?: ID;
  priority: number;
  source: ActivitySource;
  phase: ActivityPhase;
  startedAt: SimMinutes;
  /** Duration of the perform phase in sim minutes. */
  durationMin: number;
  performStartedAt?: SimMinutes;
  /** Direction to face while performing (from the interaction spot). */
  facing?: Facing;
}

export type ObjectiveStatus = 'active' | 'completed' | 'abandoned';

export interface CharacterObjective {
  id: ID;
  description: string;
  activity?: ActivityKind;
  targetRoomId?: ID;
  targetCharacterId?: ID;
  /** A particular place: a piece's spot (a seat) or a tile, and which way to face there. */
  targetSpot?: { objectId: ID; index: number };
  targetTile?: Vec2;
  facing?: Facing;
  /** How long to keep at it once there (minutes). */
  durationMin?: number;
  issuedBy: 'director' | 'experiment' | 'self';
  issuedAt: SimMinutes;
  status: ObjectiveStatus;
}

export interface DecisionRecord {
  id: ID;
  at: SimMinutes;
  source: DecisionSource;
  /** Provider/model label when source is 'ai', e.g. "anthropic / claude-…". */
  model?: string;
  intent: string;
  /** Concise explanation of why, shown in the omniscient inspector. */
  reason: string;
  accepted: boolean;
  rejectionReason?: string;
  thought?: string;
}

export interface Character {
  species?: 'goat';
  leashAnchor?: Vec2;
  id: ID;
  kind: CharacterKind;
  // Identity
  firstName: string;
  lastName: string;
  subjectNumber: string;
  title?: string; // used by staff and the Head Doctor, e.g. "Dr."
  age: number;
  genderPresentation: string;
  occupation: string;
  background: string;
  // Profile
  appearance: CharacterAppearance;
  personality: CharacterPersonality;
  ai: CharacterAISettings;
  // Facility
  autonomy: AutonomyMode;
  clearance: Clearance;
  residenceRoomId?: ID;
  workRoomId?: ID;
  status: CharacterStatus;
  isDemo: boolean;
  createdAt: string; // ISO real time
  // Runtime state (persisted)
  floorId: ID;
  position: Vec2; // tile coordinates
  facing: Facing;
  needs: CharacterNeeds;
  emotion: EmotionalState;
  activity: CharacterActivity | null;
  objective: CharacterObjective | null;
  decisions: DecisionRecord[]; // most recent first, capped
  /** Autonomy mode to restore when a facility-wide freeze ends. */
  modeBeforeFreeze?: AutonomyMode;
}

export function displayName(c: Pick<Character, 'firstName' | 'lastName' | 'title'>): string {
  return [c.title, c.firstName, c.lastName].filter(Boolean).join(' ');
}

// ---------- Memories and relationships ----------

export type MemoryCategory =
  | 'personal_history'
  | 'important_event'
  | 'conversation'
  | 'relationship'
  | 'experiment'
  | 'discovery'
  | 'recent';

export const MEMORY_CATEGORIES: MemoryCategory[] = [
  'personal_history',
  'important_event',
  'conversation',
  'relationship',
  'experiment',
  'discovery',
  'recent',
];

/**
 * Epistemic status of a memory:
 * - experienced: the character was present.
 * - told: someone told them (sourceCharacterId says who).
 * - believes: a conclusion the character drew. May be false.
 * - recalls: a reconstructed or implanted memory. May differ from what happened.
 * What a character does NOT know is simply absent from their memories; the prompt builder never reads anything else.
 */
export type MemoryEpistemic = 'experienced' | 'told' | 'believes' | 'recalls';
export const MEMORY_EPISTEMICS: MemoryEpistemic[] = ['experienced', 'told', 'believes', 'recalls'];

export interface CharacterMemory {
  id: ID;
  characterId: ID;
  category: MemoryCategory;
  epistemic: MemoryEpistemic;
  content: string;
  importance: number; // 0..10
  private: boolean;
  simTime: SimMinutes;
  sourceCharacterId?: ID;
  aboutCharacterIds: ID[];
  roomId?: ID;
  experimentId?: ID;
  tags: string[];
  source: DecisionSource;
}

export interface RelationshipValues {
  familiarity: number; // 0..100
  trust: number;
  friendship: number;
  conflict: number;
  cooperation: number;
  rivalry: number;
}

export const RELATIONSHIP_KEYS: (keyof RelationshipValues)[] = [
  'familiarity',
  'trust',
  'friendship',
  'conflict',
  'cooperation',
  'rivalry',
];

/** Directional: how `fromId` feels about `toId`. */
export interface CharacterRelationship extends RelationshipValues {
  fromId: ID;
  toId: ID;
  interactions: number;
  lastInteraction?: SimMinutes;
}
