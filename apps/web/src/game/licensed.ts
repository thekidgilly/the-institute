import signatureAtlas from './signatureAtlas.json';
import biodomePlan from '../maps/biodomePlan.json';
import biodomeAtlas from '../maps/biodomeAtlas.json';
import { readHallPack } from './hallPack';
import { readOperationsPack } from './operationsPack';
import type { Facility, FacilityObjectType } from '@institute/shared';
import { cutOutHallPiece, hasHallCutout } from './hallCutouts';
import { restyleOperationsArt } from './operationsRestyle';
/**
 * Licensed art: craftpix trees, crystals and guild hall furniture, and the Modern Hospital props,
 * packed into one atlas (scripts/licensed/build_atlas.py). The atlas is downloaded at build time
 * and never committed (the licenses forbid sharing the files), so it may be missing: every user of
 * this module falls back to the painted art when sprite() returns null.
 */
export interface CollectionEntry {
  id: string;
  name: string;
  pack: string;
  category: string;
  w: number;
  h: number;
  blocking: boolean;
  type?: FacilityObjectType;
}

/** A ready-made character in the characters atlas: one finished sprite sheet (look_<id>) and face. */
export interface LookEntry {
  id: string;
  label: string;
  pack: string;
  /** Size of one frame cell on its sheet (art pixels). */
  cell: [number, number];
}

interface HallPart {
  sprite: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  blocking: boolean;
}
interface Atlas {
  anchors?: Record<string, [number, number]>;
  layout?: HallPart[];
  items?: CollectionEntry[];
  looks?: Record<string, Omit<LookEntry, 'id'>>;
  animations?: Record<string, string[]>;
  img: HTMLImageElement;
  frames: Record<string, [number, number, number, number]>;
  /** Pixels per map tile each frame was drawn at (16 or 32), when the atlas says. */
  density?: Record<string, number>;
}

/** Packs drawn on a 16 px grid (or reduced to it when the atlas was built). Everything else is 32. */
const DENSITY_16 = ['lab_', 'kt_', 'sh_', 'sf_', 'hosp_', 'hazmat_'];

/**
 * Size check (2026-12-12): each pack measured against a person (two tiles tall) and scaled so a
 * fridge, a chair, a bed or a bookshelf comes out the size it would be next to them. The factor
 * multiplies the pack's drawn size on the map.
 */
const PACK_SCALE: [prefix: string, scale: number][] = [
  ['kt_', 0.5], // kitchen: drawn for small characters, came out twice too big
  ['sh_', 0.5], // shelter: the same
  ['cyber_', 1.4], // cyberpunk interior: too small
  ['wbf_', 1], // World Build forest props
  ['wbt_', 1], // World Build trees
  ['wb_', 0.8], // World Build furniture: a touch big
];

/** Pixels per map tile a frame was drawn at: the atlas's own note, else by pack, then the size check. */
export function artDensity(name: string): number {
  const d = (name.startsWith('ak_') ? collection : atlas)?.density?.[name] ?? (DENSITY_16.some((p) => name.startsWith(p)) ? 16 : 32);
  const k = PACK_SCALE.find(([p]) => name.startsWith(p))?.[1] ?? 1;
  return d / k;
}

let collection: Atlas | null = null;
let signature: Atlas | null = null;
/**
 * The Biodome Research Complex (public/biodome): its floor is one painting at 32 px per tile
 * (floor.webp; tile n of the plan is the 32 px square at n's place), and its standing pieces are
 * cut from the same painting (sprites.webp, anchored so they sit on it exactly).
 */
let biodome: Atlas | null = null;
let biodomeFloorImg: HTMLImageElement | null = null;
const biodomeAnchors: Record<string, number[]> = biodomePlan.anchors;
/** A biodome scene piece's anchor (its footprint's top-left inside the image, at 32 px per tile). */
export const biodomeAnchor = (name: string) => biodomeAnchors[name];
/** Tiles across the biodome painting (floor finish bd-floor-n is tile n, counted along its rows). */
export const BIODOME_TILES_W = biodomePlan.walk[0].length;
/** The biodome's open water, as boxes of the painting's tiles [x, y, w, h] (the scene animates it). */
export const BIODOME_WATER = biodomePlan.water as [number, number, number, number][];
/** The biodome floor painting, once loaded (the scene lays it in under everyone). */
export const biodomeFloor = () => biodomeFloorImg;
let biodomeSurface: ImageData | null = null;
/** One pixel of the biodome floor at 16 px per tile (for anything that paints floors small). */
export function biodomePixel(index: number, x: number, y: number): [number, number, number] | null {
  if (!biodomeSurface) {
    if (!biodomeFloorImg) return null;
    const c = document.createElement('canvas');
    c.width = Math.round(biodomeFloorImg.naturalWidth / 2);
    c.height = Math.round(biodomeFloorImg.naturalHeight / 2);
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(biodomeFloorImg, 0, 0, c.width, c.height);
    biodomeSurface = g.getImageData(0, 0, c.width, c.height);
  }
  const sx = (index % BIODOME_TILES_W) * 16 + (x & 15);
  const sy = Math.floor(index / BIODOME_TILES_W) * 16 + (y & 15);
  if (sx >= biodomeSurface.width || sy >= biodomeSurface.height) return [9, 8, 7];
  const i = (sy * biodomeSurface.width + sx) * 4;
  return [biodomeSurface.data[i], biodomeSurface.data[i + 1], biodomeSurface.data[i + 2]];
}
let hall: Atlas | null = null;
let operations: Atlas | null = null;
let operationsFacility: Facility | null = null;
export const operationsAnchor = (name: string) => operations?.anchors?.[name];
export const operationsFloor = () => sprite('ops_floor_surface');

export function operationsMap(): Facility | null {
  return operationsFacility ? structuredClone(operationsFacility) : null;
}
let homes: { of: Facility; at: Map<string, { x: number; y: number; sprite?: string }> } | null = null;
/**
 * Where the installed computer lab pack put a piece, so a wall piece dragged out of place clicks
 * back into its spot when brought near it.
 */
export function packHome(id: string, sprite?: string): { x: number; y: number } | null {
  if (!operationsFacility) return null;
  if (homes?.of !== operationsFacility) homes = { of: operationsFacility, at: new Map(operationsFacility.objects.map((o) => [o.id, { x: o.x, y: o.y, sprite: o.sprite }])) };
  const h = homes.at.get(id);
  return h && h.sprite === sprite ? h : null;
}
export async function refreshOperationsPack(): Promise<void> {
  const pack = await readOperationsPack<Atlas>();
  if (!pack) throw new Error('Could not open Digital Operations art on this device.');
  operations = pack.atlas;
  operationsFacility = pack.facility;
  for (const key of Object.keys(operations.frames)) cache.delete(key);
  window.dispatchEvent(new Event('facility-art-ready'));
}
let hallFloor: ImageData | null = null;
export async function refreshHallPack(): Promise<void> {
  hall = await readHallPack<Atlas>();
  if (!hall) throw new Error('Could not open hall art on this device.');
  hallFloor = null;
  window.dispatchEvent(new Event('facility-art-ready'));
}
export const hallLayout = () => hall?.layout ?? [];
export const hallAnchor = (key: string) => hall?.anchors?.[key];
export function hallFloorPixel(index: number, x: number, y: number): [number, number, number] | null {
  if (!hallFloor) {
    const tile = sprite('oh_floor_plate');
    if (!tile) return null;
    hallFloor = tile.getContext('2d')!.getImageData(0, 0, tile.width, tile.height);
  }
  const px = (index % 45) * 16 + (x & 15);
  const py = Math.floor(index / 45) * 16 + (y & 15);
  if (px >= hallFloor.width || py >= hallFloor.height) return [9, 9, 13];
  const offset = 4 * (py * hallFloor.width + px);
  const data = hallFloor.data;
  return [data[offset], data[offset + 1], data[offset + 2]];
}
let atlas: Atlas | null = null;
/** Characters (scripts/licensed/temple_characters.py): finished sheets in the app's layout. */
let characters: Atlas | null = null;
const cache = new Map<string, HTMLCanvasElement>();

/** Load the atlas if this build has it. Never throws; gives up after a few seconds. */
export async function loadLicensed(base = import.meta.env.BASE_URL ?? '/'): Promise<boolean> {
  const [original, approved, people, hallArt, biodomeArt, operationsArt, signatureArt] = await Promise.all([readAtlas(base, "atlas"), readAtlas(base, "collection"), readAtlas(base, "characters"), readHallPack<Atlas>(), readBiodomeAtlas(base), readOperationsPack<Atlas>(), readSignatureAtlas(base)]);
  operations = operationsArt?.atlas ?? null;
  operationsFacility = operationsArt?.facility ?? null;
  biodome = biodomeArt?.atlas ?? null;
  biodomeFloorImg = biodomeArt?.floor ?? null;
  biodomeSurface = null;
  hall = hallArt;
  hallFloor = null;
  atlas = original;
  collection = approved;
  signature = signatureArt;
  characters = people;
  cache.clear();
  window.dispatchEvent(new Event("facility-art-ready"));
  return !!(atlas || collection || characters || biodome || operations || signature);
}

/** The ready-made characters in this build (none when the private art is not in it). */
export function lookEntries(): LookEntry[] {
  return Object.entries(characters?.looks ?? {}).map(([id, l]) => ({ id, ...l }));
}

async function readSignatureAtlas(base: string): Promise<Atlas | null> {
  try {
    const img = new Image();
    img.src = base + 'signature.webp';
    await img.decode();
    const frames = Object.fromEntries(Object.entries(signatureAtlas.frames).map(([id, [x, y, w, h]]) => [id, [x, y, w, h] as [number, number, number, number]]));
    return { img, items: signatureAtlas.items as CollectionEntry[], frames };
  } catch {
    return null;
  }
}

async function readBiodomeAtlas(base: string): Promise<{ atlas: Atlas; floor: HTMLImageElement | null } | null> {
  const load = async (file: string) => {
    const img = new Image();
    img.src = base + 'biodome/' + file;
    await img.decode();
    return img;
  };
  try {
    const [img, floor] = await Promise.all([load('sprites.webp'), load('floor.webp').catch(() => null)]);
    const frames = Object.fromEntries(Object.entries(biodomeAtlas.frames).map(([key, [x, y, w, h]]) => [key, [x, y, w, h] as [number, number, number, number]]));
    return { atlas: { img, items: biodomeAtlas.items, frames }, floor };
  } catch {
    return null;
  }
}

async function readAtlas(base: string, name: string): Promise<Atlas | null> {
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), name === "collection" ? 15000 : 4000);
    const res = await fetch(`${base}licensed/${name}.json`, { signal: ctl.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as Omit<Atlas, 'img'>;
    const img = new Image();
    img.src = `${base}licensed/${name}.png`;
    await img.decode();
    return { ...json, img };
  } catch {
    return null;
  }
}

export function collectionEntries(): CollectionEntry[] {
  return [...(collection?.items ?? []), ...(hall?.items ?? []), ...(biodome?.items ?? []), ...(operations?.items ?? []), ...(signature?.items ?? [])];
}

export function collectionAnimation(key?: string): string[] | undefined {
  return key ? collection?.animations?.[key] : undefined;
}

export function hasLicensed(): boolean {
  return !!(atlas || collection || hall || biodome || operations || signature);
}

/** One sprite as its own canvas (cached), or null when the atlas is not in this build. */
/**
 * A hall piece's picture as the pack painted it, background and all (for the pieces cut out of
 * theirs, see hallCutouts.ts): laid flat under everyone, it fills in what the piece's rectangle
 * covered, so the room looks as composed while people stand in front of what is behind the piece.
 */
export function hallUnderlay(name: string): HTMLCanvasElement | null {
  const f = hall?.frames[name];
  if (!hall || !f || !hasHallCutout(name, f[2], f[3])) return null;
  const hit = cache.get(`${name}:under`);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = f[2];
  c.height = f[3];
  c.getContext('2d')!.drawImage(hall.img, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
  cache.set(`${name}:under`, c);
  return c;
}

export function sprite(name: string): HTMLCanvasElement | null {
  const source = signature?.frames[name] ? signature : operations?.frames[name] ? operations : biodome?.frames[name] ? biodome : hall?.frames[name] ? hall : name.startsWith("ak_") ? collection : name.startsWith('look_') ? characters : atlas;
  if (!source) return null;
  const hit = cache.get(name);
  if (hit) return hit;
  const f = source.frames[name];
  if (!f) return null;
  const c = document.createElement('canvas');
  c.width = f[2];
  c.height = f[3];
  const ctx = c.getContext('2d')!;
  ctx.drawImage(source.img, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
  // The hall's free-standing pieces: cut out of the background they were painted on.
  if (source === hall) cutOutHallPiece(name, c);
  // The computer lab in the speech hall's stone (operationsRestyle.ts).
  if (source === operations) restyleOperationsArt(name, c);
  cache.set(name, c);
  return c;
}

/** A sprite recoloured toward a tint (multiply), for darker or cooler variants of the same art. */
export function tinted(name: string, tint: string, amount: number): HTMLCanvasElement | null {
  const key = `${name}|${tint}|${amount}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const s = sprite(name);
  if (!s) return null;
  const c = document.createElement('canvas');
  c.width = s.width;
  c.height = s.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(s, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = amount;
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, c.width, c.height);
  cache.set(key, c);
  return c;
}

/** Test hook: drop the loaded atlas. */
export function resetLicensed(): void {
  operations = null;
  operationsFacility = null;
  biodome = null;
  biodomeFloorImg = null;
  biodomeSurface = null;
  hall = null;
  hallFloor = null;
  characters = null;
  collection = null;
  signature = null;
  atlas = null;
  cache.clear();
}
