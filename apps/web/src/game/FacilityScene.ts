import { operationsFloor, BIODOME_TILES_W, BIODOME_WATER, biodomeFloor, collectionAnimation, sprite as atlasSprite } from './licensed';
/**
 * The renderer. Draws the facility, its doors, furniture, lights and characters from the world
 * view and render frames, in front-facing pixel art (see front/): the floor seen from above, walls
 * and furniture showing their front faces, everything outlined so it pops. It never changes the
 * simulation itself: clicks become selections in the store or Director commands sent to the host.
 *
 * The simulation works on a square tile grid and so does the art: tile (x, y) is drawn at
 * (x * T, y * T). Anything standing up rises up the screen from its floor line and sorts by it.
 */
import Phaser from 'phaser';
import { areaAt, isFlatObject, isVoidTile, OPEN_GROUND, siteOf, TILE, type CharacterFrame, type Facility, type FacilityFloor, type Rect, type RenderFrame, type WorldView } from '@institute/shared';
import { castMember, frameBus, useStore } from '../store/store';
import { CH as SPRITE_H, drawIsoCharacterSheet as drawCharacterSheet, expandLegacy, FOOT_Y, IDLE, ISO_FACINGS as FACINGS, ISO_FRAMES as FRAMES_PER_FACING, POSE, SPRITE_SCALE, WALK } from './iso/isoCharacters';
import { objectLights, paintLight, paintMote } from './art/facilityArt';
import { paintSiteLayers } from './art/siteArt';
import { grassTile32 } from './front/grass32';
import { FacilityLighting, LIGHTMAP_SCALE, skyAt } from './art/lighting';
import { numToHex } from './art/palette';
import { ASSET_KEYS, ASSET_OVERRIDES } from './assets/manifest';
import { CINEMATIC_KEY, CinematicPipeline } from './CinematicPipeline';
import { PERSPECTIVE_KEY, PerspectivePipeline } from './PerspectivePipeline';
import { mountedCameraPresets, buildPresets, clamp, evalPreset, lerpPose, SPAN_MAX, SPAN_MIN, trackPose, type CameraPreset, type CamPose } from './camera/shots';
import { CURSOR, MapEditor } from './MapEditor';
import { fxEffect, fxFootprint, fxGlows, fxImage } from './fx';
import { polishedFx } from './fxPolish';
import { groundFx } from './front/groundsArt';
import { useEditor } from '../store/editor';
import { liveCamera, presetTime, useCamera } from '../store/camera';
import { useStudio } from '../store/studio';
import { FACE_DROP, FACE_H, proj as iso, ROOF_H, SPAN_PX, T, tileBounds, unproj as fromIso } from './front/front';
import { doorLook, paintBuildingFront, paintBuildingRoof, TALL_EXTRA, type BuildingArt } from './front/building';
import { shellDirty, snapShell, type ShellSnap } from './front/partial';
import { refinePixels } from './front/refine32';
import { WALL_SCALE, WALL_TILE, WallDetail, type WallDetailTile } from './front/wallDetail';
import { guestCharacterId } from '../share/store';
import { FLAT_TYPES, objectKey, paintFrontObject } from './front/furniture';
import { paintDoor } from './front/doors';
import { paintWindow } from './front/windows';
import { outlineSheet } from './front/paint';
import { Occluders } from './front/occlusion';
import { NameLayer, PLATE_H } from './front/nameLayer';
import { SignLayer } from './front/signLayer';
import { fallShimmer, pondShimmer, type ShimmerStrip } from './front/waterShimmer';

interface CharView {
  tether?: Phaser.GameObjects.Graphics;
  anchorImage?: Phaser.GameObjects.Image;
  id: string;
  sprite: Phaser.GameObjects.Sprite;
  ring: Phaser.GameObjects.Ellipse;
  shadow: Phaser.GameObjects.Ellipse;
  /** Name plate under the feet: a dark rounded plate, a role dot, the name and (subjects) their number. */
  name: Phaser.GameObjects.Container;
  nameKey: string;
  /** Plate width in world pixels before scaling. */
  nameW: number;
  status: Phaser.GameObjects.Text;
  bubble: Phaser.GameObjects.Container;
  bubbleText: Phaser.GameObjects.Text;
  bubbleTag: Phaser.GameObjects.Text;
  bubbleBg: Phaser.GameObjects.Graphics;
  bubbleKey: string;
  /** Thought bubble (a cloud) for inner thoughts. */
  thought: Phaser.GameObjects.Container;
  thoughtText: Phaser.GameObjects.Text;
  thoughtBg: Phaser.GameObjects.Graphics;
  thoughtKey: string;
  /** A faint silhouette shown over art that hides them (see Occluders). */
  ghost?: Phaser.GameObjects.Sprite;
  /** Drawn cut off at the waist (sat in a tall seat). */
  seatCrop?: boolean;
  textureKey: string;
  /** Tile coordinates (centre of the tile), interpolated between frames. */
  from: { x: number; y: number };
  to: { x: number; y: number };
  tile: { x: number; y: number };
  frame: CharacterFrame;
}

interface DoorView {
  img: Phaser.GameObjects.Image;
  light: Phaser.GameObjects.Rectangle;
}

/** A seat's art on the map (world px): its middle, top, height and draw depth. */
interface SeatArt {
  cx: number;
  top: number;
  h: number;
  depth: number;
}

/** The next power of two (the size of canvas the renderer makes mipmaps of). */
const pow2 = (n: number) => 2 ** Math.ceil(Math.log2(Math.max(1, n)));

/** Draw order. The world sits below the lightmap; interface sits above it. */
const DEPTH = {
  SITE: -20,
  BUILDING: -10,
  LIGHTMAP: 3000,
  /** Above the lightmap: the roof is lit by the sky directly (see drawLighting). */
  ROOF: 3000.5,
  /** Scenery standing in front of the building, also lit by the sky directly. */
  FRONT: 3000.6,
  EMISSIVE: 3001,
  GLOW: 3002,
  MOTES: 3003,
  ALARM: 3004,
  PLATES: 4000,
  HOVER: 4100,
  NAMES: 4200,
  STATUS: 4201,
  BUBBLES: 4300,
} as const;

const FONT_UI = '"IBM Plex Mono", monospace';
const FONT_LABEL = '"Barlow Condensed", sans-serif';
const FRAME_MS = 100;
/**
 * How big people are drawn: 1 shows their sheets at half size (about 1¼ tiles wide, 2⅓ tall); the
 * Director chose 1.5 so they stand out (their sheets are drawn at twice that detail, and shrink
 * smoothly through mipmaps when zoomed out: see addSheet).
 */
const CHAR_SCALE = 1.5;
/** How far down a tall seat's art a seated person's feet go (its seat, under the backrest). */
const SEAT_SIT = 0.8;
/** How much of a seated person shows over a tall seat's back (from the top of their frame). */
const SEAT_CROP = 0.72;
/** The silhouette colour of someone hidden behind art (a neutral light, no blue cast). */
const GHOST_TINT = 0xf3efe4;
/** Activities done sitting down (when performing them). */
const SEATED = new Set(['eat', 'read', 'work', 'rest', 'experiment']);
const BEDS = new Set(['bed', 'bunk', 'cot', 'medical-bed']);
/** Presets that look at the campus from outside: the building shows its roof and facades. */
const EXTERIOR_PRESETS = new Set(['broll:aerial', 'broll:establishing', 'broll:approach', 'broll:facade', 'broll:perimeter', 'broll:helipad', 'broll:pond', 'broll:plaza']);

const shadows = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
/**
 * The grass field of a map built from scratch, in tiles: the map's bounds widened so it is at
 * least 2.4 times taller than wide and 2.4 times wider than tall (more than any phone screen), so
 * the grass reaches every edge of the screen in portrait and landscape.
 */
function openField(facility: Facility): { x: number; y: number; w: number; h: number } {
  // Open maps: the field is the map itself. All of it can be built on and the view never goes
  // past it (minZoom keeps it covering the screen), so there is no grass beyond to show.
  const f = facility.floors[0];
  return { x: 0, y: 0, w: f.width, h: f.height };
}

/** The view opens on a map this many tiles across (about 10% closer than the old 160). */
const OPEN_START_TILES = 144;

/** Open maps: the tiles with something built on them (not plain grass), in pixels with a margin. */
function contentBox(floor: Facility['floors'][number]): { x: number; y: number; w: number; h: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let y = 0; y < floor.height; y++)
    for (let x = 0; x < floor.width; x++) {
      const i = y * floor.width + x;
      const t = floor.tiles[i];
      if (t === TILE.ROCK) continue;
      const fin = floor.finish?.[i] ?? '';
      if ((!fin || fin === 'grass' || fin === 'void') && t === TILE.FLOOR && floor.areas[i] === OPEN_GROUND) continue;
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  if (x0 === Infinity) return { x: 0, y: 0, w: T, h: T };
  const m = 3;
  const bx = Math.max(0, x0 - m);
  const by = Math.max(0, y0 - m);
  return { x: bx * T, y: by * T, w: (Math.min(floor.width - 1, x1 + m) - bx + 1) * T, h: (Math.min(floor.height - 1, y1 + m) - by + 1) * T };
}


/** A sprite's silhouette in deep violet, for the soft shadow it casts on the floor. */
function shadowOf(c: HTMLCanvasElement): HTMLCanvasElement {
  let s = shadows.get(c);
  if (!s) {
    s = document.createElement('canvas');
    s.width = c.width;
    s.height = c.height;
    const g = s.getContext('2d')!;
    g.drawImage(c, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#140c24';
    g.fillRect(0, 0, s.width, s.height);
    shadows.set(c, s);
  }
  return s;
}

export class FacilityScene extends Phaser.Scene {
  private facility?: Facility;
  private floor?: FacilityFloor;
  private epoch = -1;
  private facilityRev = -1;
  private siteCache: ReturnType<typeof paintSiteLayers> | null = null;
  /** The building layer in fixed blocks of the map (buildingBlocks), kept while their pixels stay the same. */
  private blocks = new Map<string, { sig: string; img: Phaser.GameObjects.Image; key: string }>();
  private detailedWalls = new Map<string, { img: Phaser.GameObjects.Image; key: string }>();
  private blockSerial = 0;
  /** The open map's grass, kept between repaints (it only changes with the map's size). */
  private grass: { key: string; img: Phaser.GameObjects.TileSprite } | null = null;
  private siteKey = '';
  private groundsAsked = false;
  private chars = new Map<string, CharView>();
  private doors = new Map<string, DoorView>();
  /** Doors lifted out by the map editor (being dragged to another wall): picture and light hidden. */
  private hiddenDoors = new Set<string>();
  /** People being dragged to another spot in the map editor (shown faint where they stood). */
  private hiddenChars = new Set<string>();
  /** Windows' pictures, and those lifted out by the map editor (being dragged to another wall). */
  private windowImgs = new Map<string, Phaser.GameObjects.Image>();
  private hiddenWindows = new Set<string>();
  private staticLayer: Phaser.GameObjects.GameObject[] = [];
  private lighting?: FacilityLighting;
  private lightTex?: Phaser.Textures.CanvasTexture;
  private glow: Phaser.GameObjects.Image[] = [];
  private emergencyGlow: Phaser.GameObjects.Image[] = [];
  private motes: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  private plates: Phaser.GameObjects.Container[] = [];
  /** The last single tap on a room (a second tap on it soon after opens it). */
  private lastTap: { id: string; t: number } | null = null;
  /** A brief outline flash on a single tap. */
  private ping: { id: string; t0: number } | null = null;
  /** When the open room was opened (its LEDs light up around it). */
  private openAt = 0;
  private openId = '';
  private roof: Phaser.GameObjects.Image[] = [];
  private roofNight: Phaser.GameObjects.Image[] = [];
  private roofGlow: Phaser.GameObjects.Image[] = [];
  private cutawayEm?: Phaser.GameObjects.Image;
  roofAlpha = 0;
  /** Dynamic view: an x-ray opening through the exterior around the focus (world pixels). */
  private hole = { on: false, x: 0, y: 0, rx: 1, ry: 1, mask: null as Phaser.GameObjects.Image | null, out: null as Phaser.Display.Masks.BitmapMask | null, in: null as Phaser.Display.Masks.BitmapMask | null, applied: false };
  private outdoorAreas = new Set<string>();
  private cinematic?: CinematicPipeline;
  private perspective?: PerspectivePipeline;
  /** Cinematic camera rig (see camera/shots.ts and store/camera.ts). */
  private rig = { on: false, pose: { x: 0, y: 0, span: 40, pitch: 0, roll: 0 } as CamPose, lastT: 0, presetId: null as string | null };
  private presets = new Map<string, CameraPreset>();
  private keys?: Record<string, Phaser.Input.Keyboard.Key>;
  private lightFrame = 0;
  private siteRect = { x: 0, y: 0, w: 1, h: 1 };
  private buildingRect = { x: 0, y: 0, w: 1, h: 1 };
  private openMap = false;
  /** Furniture type on each tile it covers ("x,y"), for seating and beds. */
  private objTiles = new Map<string, string>();
  /** Long furniture (desks, counters, monitor walls): a person standing in front of one draws over it. */
  private longObjects: { x0: number; x1: number; y0: number; y1: number; depth: number }[] = [];
  private alarmOverlay?: Phaser.GameObjects.Rectangle;
  /** A white tile square under a hovering pen or mouse (the map editor's square). */
  private hoverTile?: Phaser.GameObjects.Rectangle;
  /** LED glow around a tapped (cyan, chasing lights) or selected (amber) room. */
  private roomGlow?: Phaser.GameObjects.Graphics;
  private glowRoom: { id: string; mode: 'ping' | 'selected'; t0: number } | null = null;
  private freeCache = { at: 0, r: { x: 0, y: 0, w: 1, h: 1 } };
  private lastFrame: RenderFrame | null = null;
  private lastFrameAt = 0;
  private drag = { down: false, moved: false, x: 0, y: 0, sx: 0, sy: 0 };
  /** The map editor (ghosts, picking, dragging furniture, painting walls). */
  mapEditor!: MapEditor;
  /** The editor owns the current gesture (dragging a piece or painting walls): no panning. */
  private editing = false;
  /** Two-finger pinch on touch screens: zoom about the midpoint and pan with it. */
  private pinch: { d: number; zoom: number; wx: number; wy: number; span: number } | null = null;
  private unsub: (() => void)[] = [];
  private fitted = false;

  constructor() {
    super('facility');
  }

  preload(): void {
    for (const [key, url] of Object.entries(ASSET_OVERRIDES)) this.load.image(key, url);
  }

  create(): void {
    this.cameras.main.setBackgroundColor('#0c120e');
    this.cameras.main.setRoundPixels(true);
    if (!this.textures.exists(ASSET_KEYS.light)) this.textures.addCanvas(ASSET_KEYS.light, paintLight(128));
    if (!this.textures.exists(ASSET_KEYS.mote)) this.textures.addCanvas(ASSET_KEYS.mote, paintMote());
    this.setupCinematic();

    this.setupInput();
    this.mapEditor = new MapEditor({
      scene: this,
      facility: () => this.facility ?? null,
      setHidden: (id, h) => this.setObjectHidden(id, h),
      charSprite: (id) => this.chars.get(id)?.sprite ?? null,
      focus: (x, y) => this.focus({ x, y }),
      charAt: (wx, wy) => {
        // The person under the finger: their picture (the nearest one, front-most first).
        let best: string | null = null;
        let bd = Infinity;
        for (const v of this.chars.values()) {
          const b = v.sprite.getBounds();
          if (!v.sprite.visible || wx < b.x || wx > b.right || wy < b.y || wy > b.bottom) continue;
          const d = Math.hypot(wx - v.sprite.x, wy - (b.y + b.bottom) / 2) - v.sprite.y * 0.001;
          if (d < bd) {
            bd = d;
            best = v.id;
          }
        }
        return best;
      },
      setCharHidden: (id, h) => {
        const v = this.chars.get(id);
        if (h) this.hiddenChars.add(id);
        else this.hiddenChars.delete(id);
        v?.sprite.setAlpha(h ? 0.25 : 1);
      },
      setWindowHidden: (id, h) => {
        if (h) this.hiddenWindows.add(id);
        else this.hiddenWindows.delete(id);
        this.windowImgs.get(id)?.setVisible(!h);
      },
      setDoorHidden: (id, h) => {
        const d = this.doors.get(id);
        if (h) this.hiddenDoors.add(id);
        else this.hiddenDoors.delete(id);
        d?.img.setVisible(!h);
        d?.light.setVisible(!h);
      },
    });
    // (Before anyone is drawn: each person's plate is made with them.)
    // Room signs first, so people's name plates lie over them.
    this.signLayer = new SignLayer(this.game.canvas);
    this.nameLayer = new NameLayer(this.game.canvas);
    const st = useStore.getState();
    if (st.world) this.syncWorld(st.world);
    this.unsub.push(
      useStore.subscribe((s, prev) => {
        if (s.world && s.world !== prev.world) this.syncWorld(s.world);
        if (s.selection !== prev.selection || s.highlight !== prev.highlight) this.updateSelectionVisuals();
        // Their card put away (or someone else chosen): the editor lets go of them too, so their
        // glow goes with the card.
        const was = prev.selection?.kind === 'character' ? prev.selection.id : null;
        const now = s.selection?.kind === 'character' ? s.selection.id : null;
        if (was && was !== now && useEditor.getState().charId === was) useEditor.getState().pickChar(null);
      }),
    );
    this.unsub.push(frameBus.subscribe((f) => this.onFrame(f)));
    this.unsub.push(
      useEditor.subscribe((s, prev) => {
        if (s.unlocked !== prev.unlocked && this.floor && !this.rig.on) this.applyBounds();
      }),
    );
    if (frameBus.latest) this.onFrame(frameBus.latest);
    this.scale.on('resize', () => this.fitCamera(false));
    this.game.events.on(Phaser.Core.Events.POST_RENDER, this.placeNamePlates, this);
    const stop = () => {
      this.unsub.forEach((u) => u());
      this.unsub = [];
      this.game.events.off(Phaser.Core.Events.POST_RENDER, this.placeNamePlates, this);
      this.nameLayer?.destroy();
      this.nameLayer = undefined;
      this.signLayer?.destroy();
      this.signLayer = undefined;
    };
    // A destroyed game fires 'destroy' rather than 'shutdown'; stop listening either way.
    this.events.once('shutdown', stop);
    this.events.once('destroy', stop);
  }

  // ---------------------------------------------------------------- world sync

  private syncWorld(world: WorldView): void {
    const epoch = useStore.getState().epoch;
    if (!this.facility || epoch !== this.epoch || (world.facility.rev ?? 0) !== this.facilityRev) {
      const shell = this.shellSignature(world.facility);
      if (this.facility && epoch === this.epoch && shell === this.shellSig) {
        // Only furniture moved, arrived or left: update just those pieces (no repaint, no hitch).
        this.buildObjects(world.facility);
        for (const key of this.presets.keys()) if (key.startsWith('mounted-')) this.presets.delete(key);
        for (const shot of mountedCameraPresets(world.facility)) this.presets.set(shot.id,shot);
        this.facilityRev = world.facility.rev ?? 0;
      } else {
        // A new world, or walls changed: repaint (the grounds are reused).
        const fresh = !this.facility || epoch !== this.epoch;
        if (fresh) this.siteCache = null;
        this.epoch = epoch;
        this.buildStatic(world.facility, fresh);
      }
      this.shellSig = shell;
    }
    this.facility = world.facility;
    for (const c of world.characters) {
      const v = this.chars.get(c.id);
      if (v && c.status !== 'active') this.removeChar(c.id);
    }
  }

  /** A container for layers painted in tile space (lightmap, dust, hover, room outlines). */
  private isoGroup(depth: number): Phaser.GameObjects.Container {
    const inner = this.add.container(0, 0);
    const outer = this.add.container(0, 0, [inner]).setDepth(depth);
    this.staticLayer.push(outer);
    return inner;
  }

  private addTexture(key: string, c: HTMLCanvasElement): string {
    if (this.textures.exists(key)) this.textures.remove(key);
    this.textures.addCanvas(key, c);
    return key;
  }

  /** Add a big canvas as images of at most 2048 px a side (GPU texture limits on phones). */
  private chunked(c: HTMLCanvasElement, x: number, y: number, key: string, style: (img: Phaser.GameObjects.Image) => void, scale = 1): void {
    const N = 2048;
    let i = 0;
    for (let cy = 0; cy < c.height; cy += N)
      for (let cx = 0; cx < c.width; cx += N) {
        const w = Math.min(N, c.width - cx);
        const h = Math.min(N, c.height - cy);
        const part = document.createElement('canvas');
        part.width = w;
        part.height = h;
        part.getContext('2d')!.drawImage(c, cx, cy, w, h, 0, 0, w, h);
        const img = this.add.image(x + cx * scale, y + cy * scale, this.addTexture(`${key}-${i++}`, part)).setOrigin(0, 0).setScale(scale);
        style(img);
        this.staticLayer.push(img);
      }
  }

  /** Furniture images by piece id, with the signature they were drawn for. */
  private objViews = new Map<string, { sig: string; imgs: (Phaser.GameObjects.Image | Phaser.GameObjects.Sprite)[]; seat?: SeatArt }>();
  /** Where furniture art stands in front of people (for the silhouettes of anyone behind it). */
  private occluders = new Occluders();
  /** People's name plates, as page text over the map. */
  private nameLayer?: NameLayer;
  private signLayer?: SignLayer;
  /** How big people are drawn (1: their sheets at half size, 20 × 38 world px). */
  private charScale = CHAR_SCALE;
  /** Seats drawn taller than their tile (a hall's rows): whoever sits in one is drawn in its art. */
  private seatArt = new Map<string, SeatArt>();
  /** Special effects on the map and their timing. */
  private fxViews = new Map<string, { sprite: Phaser.GameObjects.Sprite; next: number; stopAt: number; playAt: number; obj?: string; effect?: string }>();
  private nightLevel = 0;
  /** What a full repaint depends on besides furniture: tiles, doors and furniture lights. */
  private shellSig = '';

  private shellSignature(f: Facility): string {
    const fl = f.floors[0];
    let h = 0;
    for (let i = 0; i < fl.tiles.length; i++) h = (Math.imul(h, 31) + fl.tiles[i] * (i % 7 + 1)) | 0;
    const lights = f.objects.map((o) => objectLights(o).map((l) => `${l.x},${l.y},${l.radius}`).join(';')).filter(Boolean).join('|');
    const finish = (fl.finish ?? []).map((x, i) => (x ? `${i}=${x}` : '')).filter(Boolean).join(',');
    // Wall types, room boxes and windows show in the picture too (a restyle repaints).
    const walls = (fl.walls ?? []).map((x, i) => (x ? `${i}=${x}` : '')).filter(Boolean).join(',');
    for (let i = 0; i < fl.areas.length; i++) if (fl.areas[i]) h = (Math.imul(h, 31) + i + fl.areas[i].length * 7) | 0;
    const rooms = f.rooms.map((r) => `${r.id}/${r.code}/${r.name}/${r.theme}/${r.wall ?? ''}/${r.outdoor ? 1 : 0}/${r.bounds.x},${r.bounds.y},${r.bounds.w},${r.bounds.h}/${r.lighting ? JSON.stringify(r.lighting) : ''}`).join('|');
    const windows = (f.windows ?? []).map((w) => w.id + w.kind + w.tiles.map((t) => `${t.x},${t.y}`).join('.')).join('|');
    return `${f.ground ?? ''}:${f.ambient ?? ''}:${f.groundsInit ?? 0}:${h}:${f.doors.map((d) => d.id + d.kind + d.tiles.map((t) => `${t.x},${t.y}`).join('.')).join('|')}:${lights}:${finish}:${rooms}:${walls}:${windows}:${f.hallways.length}`;
  }

  private clearObjects(): void {
    for (const v of this.objViews.values()) for (const i of v.imgs) i.destroy();
    this.objViews.clear();
    this.occluders.clear();
    this.seatArt.clear();
  }

  /**
   * Furniture: each piece depth-sorts with the people by its footprint's bottom edge and casts a
   * soft shadow down and to the right. Only pieces that changed are redrawn, so edits are instant.
   */
  private buildObjects(facility: Facility): void {
    const outdoorRooms = new Set(facility.rooms.filter((r) => r.outdoor).map((r) => r.id));
    this.objTiles.clear();
    this.longObjects = [];
    // (Flat pieces, a rug or a stage, are walked on: nobody sits at them.)
    for (const o of facility.objects) if (!FLAT_TYPES.has(o.type) && !isFlatObject(o)) for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) this.objTiles.set(`${x},${y}`, o.type);
    const seen = new Set<string>();
    for (const o of facility.objects) {
      seen.add(o.id);
      const key = objectKey(o);
      const sig = `${key}@${o.x},${o.y}${o.flip ? 'f' : ''}`;
      const had = this.objViews.get(o.id);
      if (had && had.sig === sig) continue;
      if (had) for (const i of had.imgs) i.destroy();
      if (o.type === 'fx' && this.ensureFx()) {
        const id = (o.sprite ?? '').slice(3);
        const e = fxEffect(id);
        if (e) {
          const c = iso(o.x + o.w / 2, o.y + o.h / 2);
          const sp = this.fxSprite(id, c.x, c.y).setDepth(10 + (o.y + o.h) * T - 0.4).setVisible(false);
          // A bigger footprint plays the effect bigger (a roaring fire, a wide mist).
          const fp = fxFootprint(e);
          sp.setScale(0.5 * Math.max(1, Math.min(4, Math.min(o.w / fp.w, o.h / fp.h))));
          this.fxViews.get(o.id)?.sprite.destroy();
          this.fxViews.set(o.id, { sprite: sp, next: 0, stopAt: 0, playAt: 0 });
          this.objViews.set(o.id, { sig, imgs: [sp] });
          this.occluders.remove(o.id);
          continue;
        }
      }
      const art = paintFrontObject(o);
      if (!this.textures.exists(key)) {
        const tex = this.textures.addCanvas(key, art.base);
        // Painted (not pixel) art is filtered smoothly, so it has no stair-stepped edges up close.
        if (art.smooth) tex?.setFilter(Phaser.Textures.FilterMode.LINEAR);
      }
      const p = iso(o.x, o.y);
      const flat = FLAT_TYPES.has(o.type) || (o.type === 'training-rig' && o.variant === 2) || isFlatObject(o);
      // Art-pack pieces carry twice the pixels (32 per tile) and are shown at half size.
      const k = art.scale ?? 1;
      const x = p.x - art.ox * k;
      const y = p.y - art.oy * k;
      const imgs: (Phaser.GameObjects.Image | Phaser.GameObjects.Sprite)[] = [];
      if (!flat && art.shadow !== false) {
        const sk = `${key}-shadow`;
        if (!this.textures.exists(sk)) this.textures.addCanvas(sk, shadowOf(art.base));
        imgs.push(this.add.image(x + 3, y + 2, sk).setOrigin(0, 0).setScale(k).setAlpha(0.26).setDepth(DEPTH.BUILDING + 0.5).setFlipX(!!o.flip));
      }
      if (art.under) {
        // What the piece's rectangle covered, under everyone (the piece itself is cut out).
        const uk = `${key}-under`;
        if (!this.textures.exists(uk)) this.textures.addCanvas(uk, art.under);
        imgs.push(this.add.image(x, y, uk).setOrigin(0, 0).setScale(k).setFlipX(!!o.flip).setDepth(DEPTH.BUILDING + 1.05));
      }
      const animation = collectionAnimation(o.sprite);
      let img: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
      if (animation) {
        if (!this.anims.exists(key)) {
          const frames = animation.map(sprite => {
            const pose = { ...o, sprite };
            const texture = objectKey(pose);
            if (!this.textures.exists(texture)) this.textures.addCanvas(texture, paintFrontObject(pose).base);
            return { key: texture };
          });
          this.anims.create({ key, frames, frameRate: 1000 / 150, repeat: -1 });
        }
        img = this.add.sprite(x, y, key).play(key);
      } else {
        img = this.add.image(x, y, key);
      }
      img.setOrigin(0, 0).setScale(k).setFlipX(!!o.flip);
      // The gaming chair sits under whoever is in it, so the Head Doctor reads clearly at his desk.
      const under = o.type === 'gaming-chair';
      const depth = flat ? DEPTH.BUILDING + 1 : under ? 10 + p.y : 10 + (o.y + o.h) * T - 0.5;
      img.setDepth(depth);
      imgs.push(img);
      if (flat || under) this.occluders.remove(o.id);
      else this.occluders.set(o.id, art.base, x, y, k, depth, !!o.flip);
      const operationsChair = o.sprite?.startsWith('ak_ops2_seat_') || o.sprite === 'ak_ops_chair_n' || o.sprite === 'ak_ops_executive_chair_n';
      const seat = o.type === 'prop' && (operationsChair || (/\bseat\b/i.test(o.label ?? '') && art.base.height * k > T * 1.5)) ? { cx: x + (art.base.width * k) / 2, top: y, h: art.base.height * k, depth } : undefined;
      if (art.emissive) {
        const ek = `${key}-emissive`;
        if (!this.textures.exists(ek)) this.textures.addCanvas(ek, art.emissive);
        const e = this.add.image(x, y, ek).setOrigin(0, 0).setScale(k).setDepth(DEPTH.EMISSIVE).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.85);
        e.setFlipX(!!o.flip);
        e.setData(outdoorRooms.has(o.roomId) || o.roomId === 'grounds' ? 'night' : 'emissive', true);
        imgs.push(e);
      }
      // Pieces that carry their own animation (the bonfire's flames).
      if (o.type === 'grounds' && this.ensureFx())
        groundFx(o).forEach((g, i) => {
          const e = fxEffect(g.effect);
          if (!e) return;
          const c = iso(o.x + o.w / 2 + g.dx, o.y + o.h / 2 + g.dy);
          const sp = this.fxSprite(g.effect, c.x, c.y).setScale(0.5 * g.scale).setDepth(10 + (o.y + o.h) * T - 0.3 + i * 0.01).setVisible(false);
          const key = `${o.id}~fx${i}`;
          this.fxViews.get(key)?.sprite.destroy();
          this.fxViews.set(key, { sprite: sp, next: 0, stopAt: 0, playAt: 0, obj: o.id, effect: g.effect });
          imgs.push(sp as unknown as Phaser.GameObjects.Image);
        });
      this.objViews.set(o.id, { sig, imgs, seat });
    }
    for (const [id, v] of this.objViews)
      if (!seen.has(id)) {
        for (const i of v.imgs) i.destroy();
        this.objViews.delete(id);
        this.occluders.remove(id);
        this.fxViews.delete(id);
        for (const [k, f] of this.fxViews) if (f.obj === id) this.fxViews.delete(k);
      }
    this.seatArt.clear();
    for (const o of facility.objects) {
      const seat = this.objViews.get(o.id)?.seat;
      if (seat) for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) this.seatArt.set(`${x},${y}`, seat);
    }
  }

  /** The effects can be drawn (their sheet has loaded). */
  private ensureFx(): boolean {
    return !!fxImage();
  }

  /**
   * An effect's sprite, polished to the 32 px detail of the furniture (fxPolish.ts) the first time
   * the effect is used: its own texture and animation, at twice the pixels, shown at half size.
   */
  private fxSprite(id: string, x: number, y: number): Phaser.GameObjects.Sprite {
    const key = `fxp:${id}`;
    const p = polishedFx(id)!;
    if (!this.textures.exists(key)) {
      const tex = this.textures.addCanvas(key, p.canvas)!;
      p.frames.forEach((f, i) => tex.add(String(i), 0, f.x, f.y, f.w, f.h)!.setTrim(p.size[0], p.size[1], f.ox, f.oy, f.w, f.h));
      const e = fxEffect(id)!;
      if (!this.anims.exists(`fxp-${id}`)) this.anims.create({ key: `fxp-${id}`, frames: p.frames.map((f, i) => ({ key, frame: String(i), duration: f.ms })), frameRate: 1000, repeat: e.loop ? -1 : 0 });
    }
    const sp = this.add.sprite(x, y, key, '0').setOrigin(p.pivot[0] / p.size[0], p.pivot[1] / p.size[1]);
    if (fxGlows(fxEffect(id)!)) sp.setBlendMode(Phaser.BlendModes.ADD);
    return sp;
  }

  /** Play the special effect now (its settings' Play button). */
  playFx(id: string): void {
    const v = this.fxViews.get(id);
    if (v) v.playAt = this.time.now;
  }

  /**
   * Run each special effect by its settings: all the time, every so many seconds, after dark,
   * during chosen events, during an experiment in its room, or only when played by hand.
   */
  private updateFx(time: number): void {
    if (!this.fxViews.size) return;
    const world = useStore.getState().world;
    const objs = this.facility?.objects;
    if (!world || !objs) return;
    for (const [id, v] of this.fxViews) {
      const o = objs.find((x) => x.id === (v.obj ?? id));
      const eid = v.effect ?? (o?.sprite ?? '').slice(3);
      const e = o && fxEffect(eid);
      if (!o || !e) continue;
      const sp = v.sprite;
      const set = v.effect ? { mode: 'always' as const } : (o.fx ?? { mode: 'always' as const });
      const clip = e.frames.reduce((a, f) => a + f.ms, 0);
      if (sp.anims) sp.anims.timeScale = set.speed ?? 1;
      let on: boolean;
      switch (set.mode) {
        case 'night':
          on = this.nightLevel > 0.35;
          break;
        case 'events':
          on = world.activeEvents.some((ev) => (!set.events?.length || set.events.includes(ev.kind as never)) && (!ev.roomId || ev.roomId === o.roomId));
          break;
        case 'experiment':
          on = world.experiments.some((x) => x.status === 'running' && x.roomId === o.roomId);
          break;
        case 'manual':
        case 'every':
          on = false;
          break;
        default:
          on = true;
      }
      // Timed and hand-played effects run one cycle (looping ones for a few seconds).
      const every = set.mode === 'every' ? Math.max(1, set.every ?? 10) * 1000 : 0;
      if ((every && time >= v.next) || v.playAt) {
        v.next = time + every;
        v.playAt = 0;
        v.stopAt = time + (e.loop ? Math.max(clip, 3000) : clip + 50);
        sp.setVisible(true).play(`fxp-${eid}`, false);
      }
      if (on) {
        if (e.loop) {
          if (!sp.anims.isPlaying) sp.setVisible(true).play(`fxp-${eid}`, true);
          v.stopAt = Infinity;
        } else if (time >= v.next) {
          // One-shot effects repeat with a short pause between.
          v.next = time + clip + 1800;
          v.stopAt = time + clip + 50;
          sp.setVisible(true).play(`fxp-${eid}`, false);
        }
      } else if (v.stopAt === Infinity) v.stopAt = time;
      if (time >= v.stopAt && sp.visible) {
        sp.stop();
        sp.setVisible(false);
        v.stopAt = 0;
      }
    }
  }

  /** Hide a piece while it is being dragged (the editor draws it under the finger). */
  setObjectHidden(id: string, hidden: boolean): void {
    for (const i of this.objViews.get(id)?.imgs ?? []) i.setVisible(!hidden);
  }

  /**
   * Floors and walls at 32 px per tile, shown at half size, in fixed blocks of the map (16 tiles
   * square). A repaint sharpens and uploads only the blocks whose pixels changed, so laying a few
   * tiles or drawing a room redoes a block or two instead of the whole building. Each pixel's
   * sharpening looks only at its four neighbours (refine32), so a block cut with a one-pixel
   * margin joins its neighbours without a seam.
   */
  private buildingBlocks(base: HTMLCanvasElement, cb: { x: number; y: number; w: number; h: number }, fresh: boolean, only?: { x: number; y: number; w: number; h: number }[]): void {
    if (fresh) {
      for (const v of this.blocks.values()) {
        v.img.destroy();
        this.textures.remove(v.key);
      }
      this.blocks.clear();
    }
    const BP = 16 * T;
    const W = base.width;
    const H = base.height;
    const ctx = base.getContext('2d', { willReadFrequently: true })!;
    const seen = new Set<string>();
    for (let by = Math.floor(cb.y / BP); by * BP < cb.y + H; by++)
      for (let bx = Math.floor(cb.x / BP); bx * BP < cb.x + W; bx++) {
        // The block's own pixels in the painted picture, and a one-pixel margin where there is one.
        const x0 = Math.max(0, bx * BP - cb.x);
        const y0 = Math.max(0, by * BP - cb.y);
        const x1 = Math.min(W, (bx + 1) * BP - cb.x);
        const y1 = Math.min(H, (by + 1) * BP - cb.y);
        if (x1 <= x0 || y1 <= y0) continue;
        const hx0 = Math.max(0, x0 - 1);
        const hy0 = Math.max(0, y0 - 1);
        const hx1 = Math.min(W, x1 + 1);
        const hy1 = Math.min(H, y1 + 1);
        const k = `${bx},${by}`;
        // After a partial repaint, blocks away from the parts painted are as they were.
        if (only && this.blocks.has(k) && !only.some((r) => r.x - cb.x < hx1 && r.x - cb.x + r.w > hx0 && r.y - cb.y < hy1 && r.y - cb.y + r.h > hy0)) {
          const had = this.blocks.get(k)!;
          if (had.sig.startsWith(`${cb.x + x0},${cb.y + y0},${x1 - x0}x${y1 - y0},${hx0 - x0},${hy0 - y0},${hx1 - x1},${hy1 - y1}:`)) {
            seen.add(k);
            continue;
          }
        }
        const hw = hx1 - hx0;
        const hh = hy1 - hy0;
        const got = ctx.getImageData(hx0, hy0, hw, hh).data;
        const part = got.length >= hw * hh * 4 ? got : new Uint8ClampedArray(hw * hh * 4);
        const u32 = new Uint32Array(part.buffer, part.byteOffset, hw * hh);
        let h = 0x811c9dc5 | 0;
        let any = 0;
        for (let i = 0; i < u32.length; i++) {
          const v = u32[i];
          any |= v;
          h = Math.imul(h ^ v, 16777619);
        }
        if (!any) continue; // nothing built here
        const sig = `${cb.x + x0},${cb.y + y0},${x1 - x0}x${y1 - y0},${hx0 - x0},${hy0 - y0},${hx1 - x1},${hy1 - y1}:${h}`;
        seen.add(k);
        const had = this.blocks.get(k);
        if (had?.sig === sig) continue;
        // Sharpen the block with its margin, then keep the block's own part.
        const big = document.createElement('canvas');
        big.width = hw * 2;
        big.height = hh * 2;
        refinePixels(part, hw, hh, cb.x + hx0, cb.y + hy0, big);
        const c = document.createElement('canvas');
        c.width = (x1 - x0) * 2;
        c.height = (y1 - y0) * 2;
        c.getContext('2d')!.drawImage(big, (x0 - hx0) * 2, (y0 - hy0) * 2, c.width, c.height, 0, 0, c.width, c.height);
        const key = `${ASSET_KEYS.building}-b${++this.blockSerial}`;
        this.textures.addCanvas(key, c);
        const img = this.add.image(cb.x + x0, cb.y + y0, key).setOrigin(0, 0).setScale(0.5).setDepth(DEPTH.BUILDING);
        if (had) {
          had.img.destroy();
          this.textures.remove(had.key);
        }
        this.blocks.set(k, { sig, img, key });
      }
    for (const [k, v] of this.blocks)
      if (!seen.has(k)) {
        v.img.destroy();
        this.textures.remove(v.key);
        this.blocks.delete(k);
      }
  }

  /** Upload only the blocks covered by wall sprites, cropped to the tiles they use. */
  private wallDetailBlocks(detail: WallDetail | undefined, dirty: Rect[] | null): void {
    const side = 8;
    const groups = new Map<string, WallDetailTile[]>();
    for (const tile of detail?.tiles.values() ?? []) {
      const key = `${Math.floor(tile.x / side)},${Math.floor(tile.y / side)}`;
      const group = groups.get(key);
      if (group) group.push(tile);
      else groups.set(key, [tile]);
    }
    const remove = (key: string) => {
      const old = this.detailedWalls.get(key);
      if (!old) return;
      old.img.destroy();
      this.textures.remove(old.key);
      this.detailedWalls.delete(key);
    };
    for (const key of this.detailedWalls.keys()) if (!groups.has(key)) remove(key);
    for (const [key, tiles] of groups) {
      const [bx, by] = key.split(',').map(Number);
      const x = bx * side * T;
      const y = by * side * T;
      const size = side * T;
      if (this.detailedWalls.has(key) && dirty && !dirty.some((r) =>
        r.x < x + size && r.x + r.w > x && r.y < y + size && r.y + r.h > y)) continue;
      const x0 = Math.min(...tiles.map((t) => t.x));
      const y0 = Math.min(...tiles.map((t) => t.y));
      const x1 = Math.max(...tiles.map((t) => t.x)) + 1;
      const y1 = Math.max(...tiles.map((t) => t.y)) + 1;
      const image = document.createElement('canvas');
      image.width = (x1 - x0) * WALL_TILE;
      image.height = (y1 - y0) * WALL_TILE;
      const ctx = image.getContext('2d')!;
      for (const tile of tiles) {
        const pixels = ctx.createImageData(WALL_TILE, WALL_TILE);
        pixels.data.set(tile.rgba);
        ctx.putImageData(pixels, (tile.x - x0) * WALL_TILE, (tile.y - y0) * WALL_TILE);
      }
      remove(key);
      const texture = `wall-detail-${++this.blockSerial}`;
      this.textures.addCanvas(texture, image);
      const img = this.add.image(x0 * T, y0 * T, texture).setOrigin(0, 0).setScale(1 / WALL_SCALE).setDepth(DEPTH.BUILDING + 0.1);
      this.detailedWalls.set(key, { img, key: texture });
    }
  }

  /** Blocks of the biodome's floor painting (paintedFloor), keyed like the building's blocks. */
  private painted = new Map<string, { sig: string; img: Phaser.GameObjects.Image; key: string }>();
  private paintedSerial = 0;

  /**
   * The biodome's floor painting under everything, at its own 32 px per tile (shown at half size,
   * smoothly filtered), in blocks of 16 tiles square. A tile whose floor finish is bd-floor-n shows
   * square n of the painting; the building is drawn over it (and leaves those tiles clear). Only
   * blocks whose tiles changed are redone.
   */
  private paintedFloor(floor: FacilityFloor, fresh: boolean, prefix: string, art: HTMLImageElement | HTMLCanvasElement | null, columns: number): void {
    const fin = floor.finish;
    const drop = (k: string) => {
      const v = this.painted.get(k)!;
      v.img.destroy();
      this.textures.remove(v.key);
      this.painted.delete(k);
    };
    if (fresh || !art || !fin) for (const k of [...this.painted.keys()]) if (k.startsWith(prefix)) drop(k);
    if (!art || !fin) return;
    const B = 16;
    const W = floor.width;
    const seen = new Set<string>();
    for (let by = 0; by * B < floor.height; by++)
      for (let bx = 0; bx * B < W; bx++) {
        // Which square of the painting each tile of the block shows (-1: none), and one more
        // column and row: each block reaches a pixel into the next, so no hairline opens between
        // blocks however the map is zoomed.
        const cells: number[] = [];
        let any = false;
        for (let y = by * B; y < Math.min(floor.height, by * B + B + 1); y++)
          for (let x = bx * B; x < Math.min(W, bx * B + B + 1); x++) {
            const f = fin[y * W + x];
            const n = f && f.startsWith(prefix) ? Number(f.slice(prefix.length)) : -1;
            cells.push(n);
            if (n >= 0 && x < bx * B + B && y < by * B + B) any = true;
          }
        if (!any) continue;
        const k = `${prefix}${bx},${by}`;
        const sig = cells.join(',');
        seen.add(k);
        if (this.painted.get(k)?.sig === sig) continue;
        if (this.painted.has(k)) drop(k);
        const cols = Math.min(B + 1, W - bx * B);
        const rows = cells.length / cols;
        const c = document.createElement('canvas');
        c.width = Math.min(cols, B) * 32 + (cols > B ? 2 : 0);
        c.height = Math.min(rows, B) * 32 + (rows > B ? 2 : 0);
        const g = c.getContext('2d')!;
        cells.forEach((n, j) => {
          if (n < 0) return;
          // Runs of tiles showing consecutive squares of one row go in one copy.
          const col = j % cols;
          if (col > 0 && cells[j - 1] === n - 1 && n % columns !== 0) return;
          let len = 1;
          while (col + len < cols && cells[j + len] === n + len && (n + len) % columns !== 0) len++;
          const sx = (n % columns) * 32;
          const sy = Math.floor(n / columns) * 32;
          g.drawImage(art, sx, sy, len * 32, 32, col * 32, Math.floor(j / cols) * 32, len * 32, 32);
        });
        const key = `bd-painted-${++this.paintedSerial}`;
        this.textures.addCanvas(key, c)?.setFilter(Phaser.Textures.FilterMode.LINEAR);
        const img = this.add.image(bx * B * T, by * B * T, key).setOrigin(0, 0).setScale(0.5).setDepth(DEPTH.BUILDING - 0.5);
        this.painted.set(k, { sig, img, key });
      }
    for (const k of [...this.painted.keys()]) if (k.startsWith(prefix) && !seen.has(k)) drop(k);
  }

  private water: Phaser.GameObjects.Sprite[] = [];
  private waterStrips = new Map<string, ShimmerStrip>();

  /**
   * The biodome's water moving: glints on its ponds and streaks down the waterfall, made from the
   * painting (waterShimmer.ts) and laid over it with an additive blend. Only where the tiles still
   * show the painting's water.
   */
  private movingWater(facility: Facility, floor: FacilityFloor): void {
    for (const s of this.water) s.destroy();
    this.water = [];
    const art = biodomeFloor();
    const fin = floor.finish;
    if (!art || !fin) return;
    // Where the painting's tile 0 lies on this map (any tile showing square n tells).
    let ox = 0;
    let oy = 0;
    let found = false;
    for (let i = 0; i < fin.length && !found; i++) {
      const f = fin[i];
      if (!f || !f.startsWith('bd-floor-')) continue;
      const n = Number(f.slice(9));
      ox = (i % floor.width) - (n % BIODOME_TILES_W);
      oy = Math.floor(i / floor.width) - Math.floor(n / BIODOME_TILES_W);
      found = true;
    }
    if (!found) return;
    const shows = (px: number, py: number) => fin[(py + oy) * floor.width + px + ox] === `bd-floor-${py * BIODOME_TILES_W + px}`;
    const play = (key: string, strip: ShimmerStrip, x: number, y: number, scale: number, depth: number) => {
      if (!this.textures.exists(key)) {
        const tex = this.textures.addCanvas(key, strip.canvas)!;
        for (let f = 0; f < strip.frames; f++) tex.add(f, 0, f * strip.fw, 0, strip.fw, strip.fh);
        tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
        this.anims.create({ key, frames: Array.from({ length: strip.frames }, (_, f) => ({ key, frame: f })), frameRate: 7, repeat: -1 });
      }
      const sp = this.add.sprite(x, y, key, 0).setOrigin(0, 0).setScale(scale).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth).play(key);
      this.water.push(sp);
    };
    BIODOME_WATER.forEach(([x, y, w, h], i) => {
      if (!shows(x + (w >> 1), y + (h >> 1))) return;
      const key = `bd-water-${i}`;
      const strip = this.waterStrips.get(key) ?? pondShimmer(art, x, y, w, h);
      this.waterStrips.set(key, strip);
      play(key, strip, (x + ox) * T, (y + oy) * T, 1, DEPTH.BUILDING + 0.8);
    });
    const fall = facility.objects.find((o) => o.sprite === 'ak_bd_scene_39');
    if (fall) {
      const a = paintFrontObject(fall);
      const k = a.scale ?? 1;
      const key = 'bd-waterfall';
      const strip = this.waterStrips.get(key) ?? fallShimmer(a.base, 0.5);
      this.waterStrips.set(key, strip);
      const p = iso(fall.x, fall.y);
      play(key, strip, p.x - a.ox * k, p.y - a.oy * k, (k * a.base.width) / strip.fw, 10 + (fall.y + fall.h) * T - 0.4);
    }
  }

  /** The last whole building picture and what it was painted from (paintShell). */
  private shell: { snap: ShellSnap; cb: { x: number; y: number; w: number; h: number }; base: HTMLCanvasElement; emissive: HTMLCanvasElement; wallDetail?: WallDetail } | null = null;
  private shellParts: { x: number; y: number; w: number; h: number }[] | null = null;
  /** For tests: what the last repaint did ('full', or how many parts it painted). */
  lastPaint = '';

  /**
   * The building picture for this edit: after a small edit only the parts it can change are
   * painted again (shellDirty) and laid into the last picture; anything else paints it whole.
   */
  private paintShell(facility: Facility, floor: FacilityFloor, cb: { x: number; y: number; w: number; h: number }, open: boolean, roof: boolean, newWorld: boolean): BuildingArt {
    const snap = snapShell(facility);
    const prev = this.shell;
    const dirty = !newWorld && !roof && open && prev ? shellDirty(prev.snap, snap, cb) : null;
    if (!dirty || !prev) {
      const b = paintBuildingFront(facility, floor, open ? cb : undefined, { roof, detailedWalls: true });
      this.shell = { snap, cb: { ...cb }, base: b.base, emissive: b.emissive, wallDetail: b.wallDetail };
      this.lastPaint = 'full';
      this.shellParts = null;
      return b;
    }
    // The building box moved or grew: carry the old picture over into the new box.
    const rebase = (c: HTMLCanvasElement) => {
      if (prev.cb.x === cb.x && prev.cb.y === cb.y && c.width === cb.w && c.height === cb.h) return c;
      const n = document.createElement('canvas');
      n.width = cb.w;
      n.height = cb.h;
      n.getContext('2d')!.drawImage(c, prev.cb.x - cb.x, prev.cb.y - cb.y);
      return n;
    };
    const base = rebase(prev.base);
    const emissive = rebase(prev.emissive);
    const gb = base.getContext('2d', { willReadFrequently: true })!;
    const ge = emissive.getContext('2d')!;
    // (A painted picture's context is still shifted to its world position: lay parts in plainly.)
    gb.setTransform(1, 0, 0, 1, 0, 0);
    ge.setTransform(1, 0, 0, 1, 0, 0);
    const wallDetail = prev.wallDetail ?? new WallDetail(cb);
    for (const [k, tile] of wallDetail.tiles) {
      if (tile.x * T < cb.x || tile.x * T >= cb.x + cb.w || tile.y * T < cb.y || tile.y * T >= cb.y + cb.h) wallDetail.tiles.delete(k);
    }
    for (const r of dirty) {
      const part = paintBuildingFront(facility, floor, r, { roof: false, detailedWalls: true });
      wallDetail.replace(r, part.wallDetail);
      const x = r.x - cb.x;
      const y = r.y - cb.y;
      gb.clearRect(x, y, r.w, r.h);
      gb.drawImage(part.base, x, y);
      ge.clearRect(x, y, r.w, r.h);
      ge.drawImage(part.emissive, x, y);
    }
    this.shell = { snap, cb: { ...cb }, base, emissive, wallDetail };
    this.lastPaint = `parts:${dirty.length}`;
    this.shellParts = dirty;
    const one = document.createElement('canvas');
    one.width = one.height = 1;
    return { base, emissive, wallDetail, roof: one, roofNight: one, roofGlow: one, rect: { x: 0, y: -TALL_EXTRA, w: floor.width * T, h: floor.height * T + TALL_EXTRA } };
  }

  private roofTimer?: Phaser.Time.TimerEvent;

  /** Show the far-view exterior (roof, facades, their lights) painted for this building box. */
  private setRoof(r: Pick<BuildingArt, 'roof' | 'roofNight' | 'roofGlow'>, cb: { x: number; y: number }): void {
    this.roofTimer?.remove();
    for (const i of [...this.roof, ...this.roofNight, ...this.roofGlow]) i.destroy();
    const roofGlow = this.add.image(cb.x, cb.y - ROOF_H, this.addTexture(`${ASSET_KEYS.exterior}-glow`, r.roofGlow)).setOrigin(0, 0).setDepth(DEPTH.EMISSIVE).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    const roof = this.add.image(cb.x, cb.y - ROOF_H, this.addTexture(ASSET_KEYS.exterior, r.roof)).setOrigin(0, 0).setDepth(DEPTH.ROOF).setAlpha(0);
    const roofNight = this.add.image(cb.x, cb.y - ROOF_H, this.addTexture(ASSET_KEYS.exteriorNight, r.roofNight)).setOrigin(0, 0).setDepth(DEPTH.EMISSIVE).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    this.roof = [roof];
    this.roofNight = [roofNight];
    this.roofGlow = [roofGlow];
  }

  /** Paint the exterior once editing pauses (not while a finger is still drawing). */
  private roofLater(): void {
    this.roofTimer?.remove();
    this.roofTimer = this.time.delayedCall(700, () => {
      if (this.editing && this.input.activePointer.isDown) return this.roofLater();
      const f = this.facility;
      if (!f) return;
      const floor = f.floors[0];
      const open = f.site === 'open';
      const cb = open ? contentBox(floor) : { x: 0, y: 0, w: floor.width * T, h: floor.height * T };
      this.setRoof(paintBuildingRoof(f, floor, open ? cb : undefined), cb);
    });
  }

  /**
   * How far (world px) a character standing on each tile is drawn lower so its feet are on the
   * floor and not on a wall. A wall's face hangs FACE_DROP px down over the tile in front of
   * (below) it, past the middle of the tile where feet are drawn: on those tiles the feet go just
   * below the face's bottom edge. Rebuilt with the walls.
   */
  private faceLift = new Uint8Array(0);
  private buildFaceLift(floor: FacilityFloor): void {
    const W = floor.width;
    const lift = new Uint8Array(W * floor.height);
    const shift = Math.max(0, FACE_DROP + 2 - T / 2);
    for (let y = 1; y < floor.height; y++)
      for (let x = 0; x < W; x++) {
        const above = floor.tiles[(y - 1) * W + x];
        if (above === TILE.WALL || above === TILE.GLASS || above === TILE.DOOR) lift[y * W + x] = shift;
      }
    this.faceLift = lift;
  }
  /** The lift at a character's (centre-based, fractional) tile position, blended between rows. */
  private liftAt(tx: number, ty: number): number {
    const fl = this.floor;
    if (!fl || this.faceLift.length !== fl.width * fl.height) return 0;
    const x = Math.floor(tx);
    if (x < 0 || x >= fl.width) return 0;
    const yy = ty - 0.5;
    const a = Math.floor(yy);
    const f = yy - a;
    const at = (y: number) => (y < 0 || y >= fl.height ? 0 : this.faceLift[y * fl.width + x]);
    return at(a) * (1 - f) + at(a + 1) * f;
  }

  private buildStatic(facility: Facility, fresh = true): void {
    for (const o of this.staticLayer) o.destroy();
    this.staticLayer = [];
    for (const d of this.doors.values()) d.img.destroy(), d.light.destroy();
    this.doors.clear();
    for (const w of this.windowImgs.values()) w.destroy();
    this.windowImgs.clear();
    // People stay put through a repaint of the same world (no blink after every edit).
    if (fresh) for (const id of [...this.chars.keys()]) this.removeChar(id);
    for (const g of [...this.glow, ...this.emergencyGlow]) g.destroy();
    this.glow = [];
    this.emergencyGlow = [];
    this.motes = [];
    this.plates = [];
    this.hole.applied = false;

    this.facility = facility;
    const floor = facility.floors[0];
    this.floor = floor;
    this.buildFaceLift(floor);
    this.presets = new Map(buildPresets(facility, siteOf(facility), { w: floor.width, h: floor.height }).map((p) => [p.id, p]));

    // The campus around the building (cut into chunks: GPU textures have size limits), and its
    // lamps and lit windows after dark.
    // A different map (or its grounds becoming pieces) needs its surroundings painted again.
    const siteKey = `${facility.site ?? 'campus'}:${floor.width}x${floor.height}:${facility.groundsInit ?? 0}:${facility.ground ?? ''}`;
    if (this.siteCache && siteKey !== this.siteKey) this.siteCache = null;
    const newWorld = fresh || (!!this.siteKey && siteKey !== this.siteKey);
    // A different map (a new or loaded one): frame it afresh.
    if (this.siteKey && siteKey !== this.siteKey) this.fitted = false;
    this.siteKey = siteKey;
    const site = (this.siteCache ??= paintSiteLayers(facility, floor));
    // First run: the grounds' features become pieces you can tap, move, replace or remove.
    if (!facility.groundsInit && site.pieces.length && !this.groundsAsked) {
      this.groundsAsked = true;
      void useStore.getState().run({ type: 'editFacility', edit: { op: 'initGrounds', objects: site.pieces } });
    }
    this.facilityRev = facility.rev ?? 0;
    const sx = site.x * T;
    const sy = site.y * T;
    if (facility.site === 'open') {
      // A map built from scratch: one even field of 32x32 grass tiles, edge to edge.
      // The grass runs well past the map's own bounds (openField), so however the screen is turned
      // and however far out the view goes, it reaches every edge of the screen.
      const fld = openField(facility);
      const gx = fld.x * T;
      const gy = fld.y * T;
      const gw = fld.w * T;
      const gh = fld.h * T;
      const grassKey = `${gx},${gy},${gw},${gh}`;
      if (this.grass?.key !== grassKey) {
        this.grass?.img.destroy();
        if (!this.textures.exists('grass32')) this.textures.addCanvas('grass32', grassTile32());
        this.grass = { key: grassKey, img: this.add.tileSprite(gx, gy, gw, gh, 'grass32').setOrigin(0, 0).setTileScale(0.5).setDepth(DEPTH.SITE) };
      }
      const grass = this.grass.img;
      grass.clearMask().setVisible(true);
      this.siteRect = { x: gx, y: gy, w: gw, h: gh };
      // A map with empty (black) ground: grass only where it is laid; black everywhere else.
      const fl = facility.floors[0];
      let anyVoid = facility.ground === 'void';
      for (let i = 0; !anyVoid && i < fl.tiles.length; i++) anyVoid = fl.finish?.[i] === 'void';
      this.cameras.main.setBackgroundColor(anyVoid ? '#020304' : '#0c120e');
      if (anyVoid) {
        const g = this.make.graphics({}, false);
        g.fillStyle(0xffffff);
        let runs = 0;
        for (let y = 0; y < fl.height; y++) {
          let run = -1;
          for (let x = 0; x <= fl.width; x++) {
            const i = y * fl.width + x;
            const on = x < fl.width && fl.areas[i] === OPEN_GROUND && fl.tiles[i] === TILE.FLOOR && !isVoidTile(facility, fl, i);
            if (on && run < 0) run = x;
            if (!on && run >= 0) {
              g.fillRect(run * T, y * T, (x - run) * T, T);
              run = -1;
              runs++;
            }
          }
        }
        // No grass laid at all: don't draw the grass layer (nothing to mask, nothing to fill).
        if (!runs) grass.setVisible(false);
        else grass.setMask(g.createGeometryMask());
        this.staticLayer.push(g as unknown as Phaser.GameObjects.Image);
      }
    } else {
      this.grass?.img.destroy();
      this.grass = null;
      this.chunked(site.base, sx, sy, 'front-site', (img) => img.setDepth(DEPTH.SITE));
      this.chunked(site.night, sx, sy, 'front-site-night', (img) => img.setDepth(DEPTH.EMISSIVE).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setData('night', true));
      this.siteRect = { x: sx, y: sy, w: site.base.width, h: site.base.height };
    }

    // The building: floors, walls and fixtures, then the exterior (roof and facades) for far views.
    // Open maps are big and mostly grass: paint only the part with something built on it.
    const open = facility.site === 'open';
    const cb = open ? contentBox(floor) : { x: 0, y: 0, w: floor.width * T, h: floor.height * T };
    // After an edit the far-view exterior is painted a moment later (refreshRoof): it only shows
    // zoomed far out, and leaving it out keeps the edit itself quick.
    const b = this.paintShell(facility, floor, cb, open, newWorld || !this.roof.length, newWorld);
    const outdoorRooms = new Set(facility.rooms.filter((r) => r.outdoor).map((r) => r.id));
    this.outdoorAreas = new Set([...outdoorRooms, ...facility.hallways.filter((h) => h.outdoor).map((h) => h.id)]);

    // Furniture: its own layer, so moving a piece never repaints the building (and a repaint only
    // redraws the pieces that changed; a new world starts them afresh).
    if (newWorld) this.clearObjects();
    this.buildObjects(facility);
    // Floors and walls at 32 px per tile (shown at half size), in blocks: only changed ones are redone.
    this.buildingBlocks(b.base, cb, newWorld, this.shellParts ?? undefined);
    this.wallDetailBlocks(b.wallDetail, this.shellParts);
    this.paintedFloor(floor, newWorld, 'bd-floor-', biodomeFloor(), BIODOME_TILES_W);
    const opsArt = operationsFloor();
    this.paintedFloor(floor, newWorld, 'ops-floor-', opsArt, (opsArt?.width ?? 0) / 32);
    this.movingWater(facility, floor);
    this.cutawayEm = this.add.image(cb.x, cb.y, this.addTexture(ASSET_KEYS.buildingEmissive, b.emissive)).setOrigin(0, 0).setDepth(DEPTH.EMISSIVE).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.9);
    this.staticLayer.push(this.cutawayEm);
    if (newWorld || !this.roof.length) this.setRoof(b, cb);
    else this.roofLater();
    this.buildingRect = facility.site === 'open' ? cb : b.rect;
    this.openMap = facility.site === 'open';
    this.setupHole();

    // Room names live in the room sheet, not on the map.

    // Doors: flush in the wall they are in, shown on every face of it (doorLook): whole in a back
    // wall, foreshortened in a front wall, turned in a side wall, the doorway on the wall top
    // between. Open doors fade to a ghost.
    for (const d of facility.doors) {
      const look = doorLook(facility, d);
      const entry = d.id === 'ops-grand-entrance' && d.orientation === 'horizontal' && d.kind === 'temple' ? atlasSprite('ops_entry_leaf') : null;
      const key = entry ? 'ops-grand-entry-leaf' : ASSET_KEYS.frontDoor(d.kind, look.key);
      const art = paintDoor(d.kind, look);
      if (!this.textures.exists(key)) this.textures.addCanvas(key, entry || art.base);
      const first = d.tiles[0];
      const img = entry
        ? this.add.image(first.x * T + 3, first.y * T - 50, key).setOrigin(0, 0).setScale(0.5)
        : this.add.image(look.x, look.y, key).setOrigin(0, 0).setScale(art.scale ?? 1);
      img.setDepth(look.depth);
      const light = this.add.rectangle(look.light.x, look.light.y, look.light.w, look.light.h, 0x7dffb0);
      light.setDepth(DEPTH.EMISSIVE);
      // Still in the editor's hands (being dragged, or settling into its new place).
      if (this.hiddenDoors.has(d.id)) img.setVisible(false);
      this.doors.set(d.id, { img, light });
    }
    // Windows: flush in their walls the same way, on every face the wall shows.
    for (const w of facility.windows ?? []) {
      const look = doorLook(facility, w);
      const key = `front-window-${w.kind}-${look.key}`;
      const art = paintWindow(w.kind, look);
      if (!this.textures.exists(key)) this.textures.addCanvas(key, art.base);
      const img = this.add.image(look.x, look.y, key).setOrigin(0, 0).setScale(art.scale ?? 1).setDepth(look.depth);
      if (this.hiddenWindows.has(w.id)) img.setVisible(false);
      this.windowImgs.set(w.id, img);
    }

    this.buildLighting(facility, floor);
    const hover = this.isoGroup(DEPTH.HOVER);
    // Inset half a pixel like the editor's square, so its 1 px line sits inside the tile.
    this.hoverTile = this.add.rectangle(0, 0, T - 1, T - 1, CURSOR, 0.14).setStrokeStyle(1, CURSOR, 0.95).setOrigin(0, 0).setDepth(DEPTH.HOVER + 1).setVisible(false);
    this.staticLayer.push(this.hoverTile);
    this.roomGlow = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    hover.add([this.roomGlow]);
    this.updateSelectionVisuals();

    this.applyBounds();
    this.fitCamera(!this.fitted);
    this.fitted = true;
    this.updateSelectionVisuals();
  }

  /** The map editor is unlocked: the view may pull back past the map's edge to see all of it. */
  private looseView(): boolean {
    return useEditor.getState().unlocked;
  }

  /**
   * Camera limits. Locked: the view stays on the map (never past the green edge). Unlocked: no
   * limits, so on a phone the whole map can be seen at once with black round it.
   */
  private applyBounds(): void {
    const cam = this.cameras.main;
    const sr = this.siteRect;
    if (this.blackMap()) {
      // A black canvas: pan a little past its edge, never far enough to get lost.
      const px = sr.w * 0.15;
      const py = sr.h * 0.15;
      cam.setBounds(sr.x - px, sr.y - py, sr.w + 2 * px, sr.h + 2 * py);
      if (cam.zoom < this.minZoom()) cam.setZoom(this.minZoom());
    } else if (this.looseView()) cam.removeBounds();
    else {
      cam.setBounds(sr.x, sr.y, sr.w, sr.h);
      if (cam.zoom < this.minZoom()) {
        const mid = cam.midPoint.clone();
        cam.setZoom(this.minZoom());
        cam.centerOn(mid.x, mid.y);
      }
    }
  }

  /** Zoomed all the way out, the property fills the view (the aerial establishing shot). */
  /** Open maps whose ground is black (new maps): nothing outside them to hide. */
  private blackMap(): boolean {
    const f = this.facility;
    return !!f && f.site === 'open' && f.ground === 'void';
  }

  private minZoom(): number {
    const cam = this.cameras.main;
    // A black canvas: far enough out to see all of it, even an ultra big facility.
    if (this.blackMap()) return Math.max(0.03, Math.min(cam.width / (this.siteRect.w * 1.08), cam.height / (this.siteRect.h * 1.08)));
    // Editing: far enough out to see the whole map with a margin.
    if (this.looseView()) return Math.max(0.04, Math.min(cam.width / this.siteRect.w, cam.height / this.siteRect.h) * 0.85);
    // Open maps: the map always covers the screen (every tile in view can be built on).
    if (this.openMap) return Math.max(0.08, cam.width / this.siteRect.w, cam.height / this.siteRect.h);
    // On a tall phone screen the campus is far wider than the view: let it zoom out until the
    // building fits across, rather than filling the height.
    if (cam.height > cam.width) return Math.max(0.08, Math.min(cam.width / this.buildingRect.w, cam.height / this.siteRect.h));
    return Math.max(0.08, cam.width / this.siteRect.w, cam.height / this.siteRect.h);
  }

  private fitCamera(center: boolean): void {
    if (!this.floor) return;
    const cam = this.cameras.main;
    const b = this.buildingRect;
    const fit = Math.min(cam.width / b.w, cam.height / b.h);
    if (center && this.openMap) {
      const sr = this.siteRect;
      const built = b.w > T;
      if (this.blackMap()) {
        // A black canvas: close in, so a new room shows its detail; or framing what is built.
        cam.setZoom(built ? Phaser.Math.Clamp(fit * 0.9, this.minZoom(), 2.6) : 2.4);
      } else {
        // Small maps open filling the screen; big ones about 144 tiles across.
        const start = Math.min(cam.width / Math.min(OPEN_START_TILES * T, sr.w * 1.04), cam.height / Math.min(OPEN_START_TILES * 0.65 * T, sr.h * 1.04));
        cam.setZoom(Math.min(6, Math.max(this.minZoom(), start)));
      }
      cam.centerOn(built ? b.x + b.w / 2 : sr.x + sr.w / 2, built ? b.y + b.h / 2 : sr.y + sr.h / 2);
    } else if (center) {
      cam.setZoom(Math.max(this.minZoom(), fit * 1.02));
      cam.centerOn(b.x + b.w / 2, b.y + b.h / 2);
    } else if (cam.zoom < this.minZoom()) {
      // Turning the phone can change how far out the view may go.
      const mid = cam.midPoint.clone();
      cam.setZoom(this.minZoom());
      cam.centerOn(mid.x, mid.y);
    }
  }

  // ---------------------------------------------------------------- frames

  private onFrame(f: RenderFrame): void {
    if (!this.floor) return;
    this.lastFrame = f;
    this.lastFrameAt = performance.now();
    const seen = new Set<string>();
    for (const cf of f.characters) {
      seen.add(cf.id);
      let v = this.chars.get(cf.id);
      if (!v) v = this.createChar(cf);
      if (v.textureKey !== ASSET_KEYS.character(cf.appearanceKey)) this.retexture(v, cf);
      v.from = { ...v.tile };
      v.to = { x: cf.x + 0.5, y: cf.y + 0.5 };
      if (Math.abs(v.to.x - v.from.x) > 3 || Math.abs(v.to.y - v.from.y) > 3) v.from = { ...v.to }; // teleport: snap
      v.frame = cf;
      this.updateCharDecor(v);
    }
    for (const id of [...this.chars.keys()]) if (!seen.has(id)) this.removeChar(id);
    for (const [id, d] of this.doors) {
      const open = f.doors[id] ?? 0;
      const locked = f.lockedDoors.includes(id);
      d.img.setAlpha(1 - open * 0.82);
      d.light.setFillStyle(locked ? 0xff4a3a : 0x7dffb0);
    }
  }

  /** Draw everyone at another size (1 is the standard; see CHAR_SCALE). */
  setCharScale(k: number): void {
    this.charScale = Phaser.Math.Clamp(k, 0.5, 3);
    for (const v of this.chars.values()) {
      v.sprite.setScale(SPRITE_SCALE * this.charScale);
      v.ring.setScale(this.charScale);
      v.shadow.setScale(this.charScale);
    }
  }

  private createChar(cf: CharacterFrame): CharView {
    const textureKey = this.ensureCharTexture(cf);
    const p = iso(cf.x + 0.5, cf.y + 0.5);
    const k = this.charScale;
    const sprite = this.add.sprite(p.x, p.y, textureKey, 'f0').setOrigin(0.5, FOOT_Y / SPRITE_H).setScale(SPRITE_SCALE * k);
    sprite.setInteractive({ useHandCursor: true, pixelPerfect: false });
    sprite.on('pointerup', (ptr: Phaser.Input.Pointer) => {
      // (A touch the phone took back, for its own gesture, is not a tap.)
      if (this.drag.moved || ptr.rightButtonReleased() || ptr.wasCanceled) return;
      // Just dragged to another spot in the map editor: that was a move, not a tap.
      if (this.mapEditor?.swallowCharTap(cf.id)) return;
      // Editing: tapping someone picks them too (glowing, ready to drag to another spot).
      if (useEditor.getState().unlocked && useEditor.getState().active) useEditor.getState().pickChar(cf.id);
      const st = useStore.getState();
      const already = st.selection?.kind === 'character' && st.selection.id === cf.id;
      // On a touch screen, follow straight away so they stay in view above the sheet.
      st.select({ kind: 'character', id: cf.id }, already || ptr.wasTouch);
    });
    const ring = this.add.ellipse(sprite.x, sprite.y, 18, 8).setStrokeStyle(1, 0xd8b45a, 1).setVisible(false).setScale(k);
    const shadow = this.add.ellipse(sprite.x, sprite.y, 12, 4.5, 0x120c1c, 0.32).setScale(k);
    // Where their name plate goes (the plate itself is page text over the map: see NameLayer).
    const name = this.add.container(sprite.x, sprite.y + 3);
    const status = this.add.text(sprite.x, sprite.y - 42 * k, '', { fontFamily: FONT_UI, fontSize: '7px', color: '#9fd0ff' }).setOrigin(0.5, 1).setResolution(5);
    const bubbleBg = this.add.graphics();
    const bubbleText = this.add.text(0, 0, '', { fontFamily: 'Inter, sans-serif', fontSize: '7px', color: '#151510', wordWrap: { width: 110 } }).setResolution(5);
    const bubbleTag = this.add.text(0, 0, '', { fontFamily: FONT_UI, fontSize: '5px', color: '#8a6d1f' }).setResolution(5);
    const bubble = this.add.container(0, 0, [bubbleBg, bubbleText, bubbleTag]).setVisible(false).setDepth(DEPTH.BUBBLES);
    const thoughtBg = this.add.graphics();
    const thoughtText = this.add.text(0, 0, '', { fontFamily: 'Inter, sans-serif', fontSize: '7px', fontStyle: 'italic', color: '#2a2440', wordWrap: { width: 104 } }).setResolution(5);
    const thought = this.add.container(0, 0, [thoughtBg, thoughtText]).setVisible(false).setDepth(DEPTH.BUBBLES - 1);
    const tile = { x: cf.x + 0.5, y: cf.y + 0.5 };
    const v: CharView = { id: cf.id, sprite, ring, shadow, name, nameKey: '', nameW: 0, status, bubble, bubbleBg, bubbleText, bubbleTag, bubbleKey: '', thought, thoughtText, thoughtBg, thoughtKey: '', textureKey, from: { ...tile }, to: { ...tile }, tile, frame: cf };
    this.chars.set(cf.id, v);
    this.updateCharDecor(v);
    this.updateSelectionVisuals();
    return v;
  }

  private ensureCharTexture(cf: CharacterFrame): string {
    const key = ASSET_KEYS.character(cf.appearanceKey);
    if (this.textures.exists(key)) return key;
    const c = castMember(cf.id);
    if (!c) {
      // Appearance not known yet: draw a neutral placeholder so the character is still visible.
      const canvas = drawCharacterSheet(
        { skinTone: '#c99a74', hairStyle: 'short', hairColor: '#333', face: 'neutral', facialHair: 'none', clothing: 'jumpsuit', clothingColor: '#5b6347', accentColor: '#c8a24a', accessories: [] },
        cf.kind,
      );
      this.addSheet(key + '-tmp', canvas);
      return key + '-tmp';
    }
    if (c.species === 'goat') {
      const goat = atlasSprite('ak_goat_experiment_goat');
      if (goat) {
        const sheet = document.createElement('canvas');
        const width = 48;
        sheet.width = width * FRAMES_PER_FACING;
        sheet.height = SPRITE_H * FACINGS.length;
        const ctx = sheet.getContext('2d')!;
        for (let row = 0; row < FACINGS.length; row++) for (let col = 0; col < FRAMES_PER_FACING; col++) {
          const step = col >= 6 && col <= 11 ? Math.round(Math.sin((col-6)*Math.PI/3)*1.5) : 0;
          ctx.save();
          ctx.translate(width*(col+.5), SPRITE_H*row + FOOT_Y);
          ctx.scale(row === 2 ? -1 : 1, 1);
          ctx.drawImage(goat,-goat.width/2,-goat.height-Math.abs(step));
          ctx.restore();
        }
        this.addSheet(key,sheet);
        return key;
      }
    }
    if (c.kind !== 'director' && c.appearance.spriteUrl && !this.textures.exists(key)) {
      // A custom sprite sheet (uploaded in the character editor, same layout as ours): load it,
      // then swap it in. Until then the drawn sprite stands in.
      const img = new Image();
      img.onload = () => {
        // Older uploads have the classic six columns: widen them to the full layout.
        this.addSheet(key, expandLegacy(img, img.width, img.height));
        const v = this.chars.get(cf.id);
        if (v) this.retexture(v, cf);
      };
      img.src = c.appearance.spriteUrl;
      this.addSheet(key + '-tmp', drawCharacterSheet(c.appearance, c.kind));
      return key + '-tmp';
    }
    this.addSheet(key, drawCharacterSheet(c.appearance, c.kind));
    return key;
  }

  private addSheet(key: string, src: HTMLCanvasElement): void {
    if (this.textures.exists(key)) return;
    // A second outline ring (one world pixel at the sprite's half scale) so people pop like the furniture.
    const sheet = outlineSheet(src, src.width / FRAMES_PER_FACING, src.height / FACINGS.length, 1);
    const fw = sheet.width / FRAMES_PER_FACING;
    const fh = sheet.height / FACINGS.length;
    // Lying down at full length: the standing frame turned on its side in a frame twice as wide
    // (the sheet's own lie cell is only one person wide, which squashed sleepers).
    const band = document.createElement('canvas');
    band.width = fw * 2 * FACINGS.length;
    band.height = fh;
    const bg = band.getContext('2d', { willReadFrequently: true })!;
    bg.imageSmoothingEnabled = false;
    const sg = src.getContext('2d', { willReadFrequently: true })!;
    const topOf = (row: number) => {
      const d = sg.getImageData(POSE.stand * fw, row * fh, fw, fh).data;
      for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) if (d[(y * fw + x) * 4 + 3] > 40) return y;
      return 0;
    };
    const downRow = FACINGS.indexOf('down');
    const upRow = FACINGS.indexOf('up');
    // Ready-made characters can have taller cells: their feet sit at the same fraction down.
    const foot = Math.round((fh * FOOT_Y) / SPRITE_H);
    const top = topOf(downRow);
    const mid = (top + foot) / 2;
    FACINGS.forEach((f, r) => {
      const srcRow = f === 'up' ? upRow : downRow;
      bg.save();
      bg.translate(r * fw * 2 + fw, foot - 9);
      if (f === 'left') bg.scale(-1, 1);
      bg.rotate(-Math.PI / 2);
      bg.drawImage(src, POSE.stand * fw, srcRow * fh, fw, fh, -fw / 2, -mid, fw, fh);
      bg.restore();
    });
    const lie = outlineSheet(band, fw * 2, fh, 1);
    const canvas = document.createElement('canvas');
    // A power-of-two canvas, so the renderer keeps mipmaps of it (see smoothWhenSmall).
    canvas.width = pow2(Math.max(sheet.width, lie.width));
    canvas.height = pow2(sheet.height + fh);
    const cg = canvas.getContext('2d')!;
    cg.drawImage(sheet, 0, 0);
    cg.drawImage(lie, 0, sheet.height);
    const tex = this.textures.addCanvas(key, canvas)!;
    let i = 0;
    for (let row = 0; row < FACINGS.length; row++) for (let col = 0; col < FRAMES_PER_FACING; col++) tex.add(`f${i++}`, 0, col * fw, row * fh, fw, fh);
    FACINGS.forEach((_, r) => tex.add(`lie${r}`, 0, r * fw * 2, sheet.height, fw * 2, fh));
    this.smoothWhenSmall(tex);
  }

  /**
   * People keep their detail at any zoom: shrunk (zoomed out), their sheet is sampled from its
   * mipmaps (averaged copies at half, quarter… size); enlarged, it stays crisp pixel art.
   */
  private smoothWhenSmall(tex: Phaser.Textures.Texture): void {
    const gl = (this.renderer as Phaser.Renderer.WebGL.WebGLRenderer).gl as WebGLRenderingContext | undefined;
    const src = tex.source[0];
    const w = src?.glTexture as { webGLTexture?: WebGLTexture | null; minFilter: number; magFilter: number } | null;
    if (!gl || !w?.webGLTexture || src.width !== pow2(src.width) || src.height !== pow2(src.height)) return;
    gl.activeTexture(gl.TEXTURE0);
    const current = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
    gl.bindTexture(gl.TEXTURE_2D, w.webGLTexture);
    // The nearest mipmap, sampled sharply: shrunk people are averaged down (no pixels dropped at
    // random, no shimmer as they walk) yet stay crisp, where blending levels would blur them.
    const min = gl.NEAREST_MIPMAP_NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    // (Kept on the wrapper, so a restored context sets them again; it remakes the mipmaps itself.)
    w.minFilter = min;
    w.magFilter = gl.NEAREST;
    gl.bindTexture(gl.TEXTURE_2D, current);
  }

  private retexture(v: CharView, cf: CharacterFrame): void {
    const key = this.ensureCharTexture(cf);
    v.textureKey = key;
    v.sprite.setTexture(key, 'f0');
  }

  private removeChar(id: string): void {
    const v = this.chars.get(id);
    if (!v) return;
    v.anchorImage?.destroy();
    v.tether?.destroy();
    v.sprite.destroy();
    v.ghost?.destroy();
    v.ring.destroy();
    v.shadow.destroy();
    v.name.destroy();
    this.nameLayer?.remove(v.id);
    v.status.destroy();
    v.bubble.destroy();
    v.thought.destroy();
    this.chars.delete(id);
  }

  /** People standing close together: their name plates stack instead of covering each other. */
  private spreadNamePlates(zoom: number): void {
    const k = Phaser.Math.Clamp(1.5 / zoom, 0.45, 2);
    // (A plate's height on screen and a gap, in the plates' world units: 1.5 screen px each.)
    const H = ((PLATE_H + 2) / 1.5) * k;
    const shown = [...this.chars.values()].filter((v) => v.name.visible && v.nameW > 0).sort((a, b) => a.name.y - b.name.y || a.name.x - b.name.x);
    const placed: { x0: number; x1: number; y: number }[] = [];
    for (const v of shown) {
      const half = (v.nameW * k) / 2 + 1;
      let y = v.name.y;
      for (let tries = 0; tries < 6; tries++) {
        const hit = placed.find((p) => v.name.x - half < p.x1 && v.name.x + half > p.x0 && Math.abs(p.y - y) < H);
        if (!hit) break;
        y = hit.y + H;
      }
      v.name.y = y;
      placed.push({ x0: v.name.x - half, x1: v.name.x + half, y });
    }
  }

  /** The name plate: set only when the name or role changes. */
  private drawNamePlate(v: CharView, c: ReturnType<typeof castMember>): void {
    const main = c ? (c.kind === 'subject' ? c.firstName : `${c.title ? c.title + ' ' : ''}${c.lastName}`) : '';
    const sub = c?.kind === 'subject' ? (c.subjectNumber ?? '') : '';
    const role = c?.kind ?? 'subject';
    const key = `${main}|${sub}|${role}`;
    if (key === v.nameKey || !this.nameLayer) return;
    v.nameKey = key;
    // Its width in the plates' world units (1.5 screen px each), for spreading them out.
    v.nameW = (this.nameLayer?.set(v.id, main, sub, role === 'director' || role === 'staff' ? role : 'subject') ?? 0) / 1.5;
  }

  /** After each frame is drawn: the name plates over the map, where the camera now shows them. */
  private placeNamePlates(): void {
    const layer = this.nameLayer;
    if (!layer) return;
    const cam = this.cameras.main;
    const zoom = cam.zoom;
    // Screen size: the same as before the plates moved to the page (constant over most zooms).
    const s = (Phaser.Math.Clamp(1.5 / zoom, 0.45, 2) * zoom) / 1.5;
    const live = this.sys.isActive() && this.sys.isVisible();
    // Room signs: lettering that grows with the map, within readable bounds.
    if (this.signLayer && this.facility) {
      this.signLayer.sync(this.facility.rooms);
      const c = this.game.canvas;
      const ox = c.offsetLeft;
      const oy = c.offsetTop;
      const k = c.width ? c.clientWidth / c.width : 1;
      const toScreen = (wx: number, wy: number) => ({ x: ox + (cam.x + (wx - cam.worldView.x) * zoom) * k, y: oy + (cam.y + (wy - cam.worldView.y) * zoom) * k });
      this.signLayer.place(toScreen, T, Phaser.Math.Clamp(6.6 * zoom, 7.5, 16) * k, live);
    }
    layer.begin();
    for (const v of this.chars.values()) {
      const x = cam.x + (v.name.x - cam.worldView.x) * zoom;
      const y = cam.y + (v.name.y - cam.worldView.y) * zoom;
      layer.place(v.id, x, y, s, live && v.name.visible && v.name.active);
    }
  }

  private updateCharDecor(v: CharView): void {
    const f = v.frame;
    const c = castMember(f.id);
    this.drawNamePlate(v, c);
    const statusText = f.autonomy === 'frozen' ? '❄' : f.thinking ? '…' : f.activityKind === 'sleep' && f.performing ? 'z' : f.autonomy === 'controlled' ? '◆' : f.autonomy === 'directed' ? '▶' : '';
    v.status.setText(statusText).setColor(f.autonomy === 'frozen' ? '#9fd0ff' : f.autonomy === 'controlled' ? '#e0b44a' : f.autonomy === 'directed' ? '#a8c070' : '#d8d2bc');
    const key = f.speech ? `${f.speech.source}:${f.speech.text}` : '';
    if (key !== v.bubbleKey) {
      v.bubbleKey = key;
      if (!f.speech) v.bubble.setVisible(false);
      else {
        v.bubbleText.setText(f.speech.text);
        const tag = f.speech.source === 'local' ? 'LOCAL' : f.speech.source.toUpperCase();
        v.bubbleTag.setText(tag);
        const w = Math.max(v.bubbleText.width, v.bubbleTag.width) + 8;
        const h = v.bubbleText.height + v.bubbleTag.height + 6;
        v.bubbleBg.clear();
        v.bubbleBg.fillStyle(0xeee8d4, 0.96).fillRoundedRect(-w / 2, -h, w, h, 3);
        v.bubbleBg.fillTriangle(-3, 0, 3, 0, 0, 4);
        v.bubbleBg.lineStyle(1, 0x2a2a22, 0.8).strokeRoundedRect(-w / 2, -h, w, h, 3);
        v.bubbleText.setPosition(-w / 2 + 4, -h + 2);
        v.bubbleTag.setPosition(-w / 2 + 4, -v.bubbleTag.height - 2);
        v.bubble.setVisible(true);
      }
    }
    // Thought bubble: only when not speaking, and only for the people the setting covers.
    const showThought = !!f.thought && !f.speech && this.thoughtsFor(f);
    const tkey = showThought ? f.thought! : '';
    if (tkey !== v.thoughtKey) {
      v.thoughtKey = tkey;
      if (!tkey) v.thought.setVisible(false);
      else {
        v.thoughtText.setText(tkey);
        const w = v.thoughtText.width + 10;
        const h = v.thoughtText.height + 6;
        const g = v.thoughtBg.clear();
        const fill = 0xebe6f7;
        const edge = 0x3a3150;
        // A cloud: a rounded body with scalloped edges, and three little puffs down to the head.
        const puffs: [number, number, number][] = [];
        for (let x = -w / 2 + 4; x <= w / 2 - 4; x += 7) puffs.push([x, -h, 4], [x + 3.5, 0 - 1, 3.5]);
        for (let y = -h + 4; y <= -4; y += 6) puffs.push([-w / 2, y, 3.5], [w / 2, y, 3.5]);
        g.fillStyle(edge, 0.85);
        for (const [x, y, r] of puffs) g.fillCircle(x, y, r + 0.8);
        g.fillRoundedRect(-w / 2 - 0.8, -h - 0.8, w + 1.6, h + 1.6, 5);
        g.fillCircle(2, 4, 2.6).fillCircle(-1, 8.5, 1.9).fillCircle(-3, 12, 1.3);
        g.fillStyle(fill, 0.97);
        for (const [x, y, r] of puffs) g.fillCircle(x, y, r);
        g.fillRoundedRect(-w / 2, -h, w, h, 5);
        g.fillCircle(2, 4, 1.8).fillCircle(-1, 8.5, 1.2).fillCircle(-3, 12, 0.7);
        v.thoughtText.setPosition(-w / 2 + 5, -h + 3);
        v.thought.setVisible(true);
      }
    }
  }

  /** Whose thoughts are shown: people in a running experiment (or the one being watched), whoever is selected, or everyone. */
  private thoughtsFor(f: CharacterFrame): boolean {
    const st = useStore.getState();
    const mode = st.visuals.thoughts;
    if (mode === 'off') return false;
    if (mode === 'all') return true;
    if (st.selection?.kind === 'character' && st.selection.id === f.id) return true;
    return !!f.experimentId;
  }

  /** Interface objects drawn over the world: hidden on surveillance monitors and in recordings. */
  decor(): Phaser.GameObjects.GameObject[] {
    const out: Phaser.GameObjects.GameObject[] = [...this.plates];
    for (const v of this.chars.values()) out.push(v.ring, v.name, v.status, v.bubble, v.thought);
    for (const d of this.doors.values()) out.push(d.light);
    const hover = this.roomGlow?.parentContainer?.parentContainer;
    if (hover) out.push(hover);
    if (this.hoverTile) out.push(this.hoverTile);
    return out;
  }

  /** Character positions in tile units (for tracking and people counts). */
  characterPositions(): { id: string; x: number; y: number; facing: string; speech?: string }[] {
    const out: { id: string; x: number; y: number; facing: string; speech?: string }[] = [];
    for (const v of this.chars.values()) out.push({ id: v.id, x: v.tile.x, y: v.tile.y, facing: v.frame.facing, speech: v.frame.speech?.text });
    return out;
  }

  // ---------------------------------------------------------------- per-frame update

  private viewCache = { at: 0, top: 0, bottom: 0 };
  /** The part of the map not covered by the bars laid over it (canvas pixels, checked a few times a second). */
  private visibleMap(): { top: number; bottom: number } {
    const now = performance.now();
    const c = this.viewCache;
    if (now - c.at < 250) return c;
    c.at = now;
    const canvas = this.game.canvas.getBoundingClientRect();
    const k = this.scale.height / Math.max(1, canvas.height);
    c.top = 0;
    c.bottom = this.cameras.main.height;
    for (const el of document.querySelectorAll('.sheet')) {
      const r = (el as HTMLElement).getBoundingClientRect();
      // A bar over the lower part of the map (not a full-height panel).
      if (!r.height || r.top <= canvas.top + canvas.height / 3 || r.top >= canvas.bottom) continue;
      c.bottom = Math.min(c.bottom, (r.top - canvas.top) * k);
    }
    return c;
  }

  override update(time: number): void {
    // Dragging a piece to the edge of the screen glides the map along with it.
    const ptr = this.input.activePointer;
    if (this.editing && ptr.isDown && this.mapEditor) {
      const cam = this.cameras.main;
      // The edges of the map you can see: the bars over the bottom of the map count as its edge.
      const view = this.visibleMap();
      const e = this.mapEditor.edgeScroll(ptr.x, ptr.y, cam.width, view.bottom, view.top);
      if (e.dx || e.dy) {
        cam.scrollX += e.dx / cam.zoom;
        cam.scrollY += e.dy / cam.zoom;
        const wp = this.screenToWorld(ptr.x, ptr.y);
        this.mapEditor.move(wp.x, wp.y);
      }
    }
    this.mapEditor?.update();
    this.updateLoupe(this.editing && ptr.isDown ? this.mapEditor?.loupe() ?? null : null, ptr.x, ptr.y);
    if (!this.floor) return;
    const alpha = Phaser.Math.Clamp((performance.now() - this.lastFrameAt) / FRAME_MS, 0, 1);
    const st = useStore.getState();
    this.applyFrame();
    this.updateCinema(time);
    const cine = this.rig.on;
    const zoom = this.cameras.main.zoom;
    for (const v of this.chars.values()) {
      v.tile = { x: v.from.x + (v.to.x - v.from.x) * alpha, y: v.from.y + (v.to.y - v.from.y) * alpha };
      const p0 = iso(v.tile.x, v.tile.y);
      // Feet on the floor, never on the face of the wall behind (see buildFaceLift).
      const p = { x: p0.x, y: p0.y + this.liftAt(v.tile.x, v.tile.y) };
      const row = FACINGS.indexOf(v.frame.facing);
      const f = v.frame;
      const moving = f.moving && f.autonomy !== 'frozen' && !this.lastFrame?.paused;
      // Poses: walking steps, sitting for seated activities, lying down to sleep, and a slow
      // breath while standing about.
      const dir = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[f.facing] ?? [0, 0];
      const ahead = this.objTiles.get(`${Math.floor(v.tile.x) + dir[0]},${Math.floor(v.tile.y) + dir[1]}`);
      const asleep = !moving && f.performing && f.activityKind === 'sleep';
      const onBed = asleep && !!ahead && BEDS.has(ahead);
      const seated = !moving && !asleep && f.performing && SEATED.has(f.activityKind) && !!ahead;
      const phase = (v.id.charCodeAt(0) * 97 + v.id.charCodeAt(v.id.length - 1) * 13) % 1000;
      // Six-frame walk at about 9 frames a second; a slow four-frame breath when standing about.
      const col = moving ? WALK[Math.floor((time + phase) / 110) % WALK.length] : asleep ? POSE.lie : seated ? POSE.sit : IDLE[Math.floor((time + phase) / 280) % IDLE.length];
      // Seated and sleeping people sit on the chair or bed they face.
      const reach = onBed ? 0.85 : seated ? 0.3 : 0;
      const pp = reach ? (() => { const q = iso(v.tile.x + dir[0] * reach, v.tile.y + dir[1] * reach); return { x: q.x, y: q.y + this.liftAt(v.tile.x + dir[0] * reach, v.tile.y + dir[1] * reach) }; })() : p;
      // A seat drawn taller than its tile (a hall's rows, seen from behind): sat in, over its art.
      const inSeat = seated && f.facing === 'up' ? this.seatArt.get(`${Math.floor(v.tile.x)},${Math.floor(v.tile.y) - 1}`) : undefined;
      const x = inSeat ? Math.round(inSeat.cx) : Math.round(pp.x);
      const k = this.charScale;
      const y = inSeat ? Math.round(inSeat.top + inSeat.h * SEAT_SIT) : Math.round(pp.y) - (onBed ? 6 * k : 0);
      const depth = inSeat ? inSeat.depth + 0.3 : 10 + pp.y + (reach ? 4 : 0);
      if (f.appearanceKey.startsWith('goat|')) {
        const anchor = castMember(v.id)?.leashAnchor;
        if (anchor) {
          const ax=(anchor.x+.5)*T, ay=(anchor.y+.5)*T;
          const pin=atlasSprite('ak_goat_leash_anchor');
          if (pin && !v.anchorImage) v.anchorImage=this.add.image(ax,ay,this.addTexture('goat-leash-anchor',pin)).setScale(.5);
          v.anchorImage?.setPosition(ax,ay).setDepth(9+ay);
          const line=v.tether ??= this.add.graphics();
          line.clear().lineStyle(1.5,0x171a22).lineBetween(ax,ay,x-2*k,y-9*k).lineStyle(.6,0x9197a0).lineBetween(ax,ay-1,x-2*k,y-10*k).setDepth(depth-.1);
        }
      }
      v.sprite.setPosition(x, y).setDepth(depth);
      v.shadow.setPosition(x, y - 0.5).setDepth(depth - 0.2).setVisible(!onBed && !inSeat);
      // Behind art (a backdrop, a tall cabinet): a faint silhouette over it, so they're never lost.
      const hid = onBed || cine ? 0 : this.occluders.hidden(x, y, depth, k);
      if (hid) {
        const g = (v.ghost ??= this.add.sprite(x, y, v.sprite.texture.key, v.sprite.frame.name).setOrigin(v.sprite.originX, v.sprite.originY).setTintFill(GHOST_TINT).setAlpha(0.55));
        if (g.texture.key !== v.sprite.texture.key) g.setTexture(v.sprite.texture.key);
        g.setFrame(v.sprite.frame.name).setScale(v.sprite.scaleX, v.sprite.scaleY).setPosition(x, y).setDepth(hid).setVisible(true);
      } else v.ghost?.setVisible(false);
      v.sprite.setFrame(asleep && v.sprite.texture.has(`lie${row}`) ? `lie${row}` : `f${row * FRAMES_PER_FACING + col}`);
      // In a tall seat, seen from behind: the seat's back hides them below the waist.
      if (inSeat) {
        v.sprite.setCrop(0, 0, v.sprite.frame.width, Math.round(v.sprite.frame.height * SEAT_CROP));
        v.seatCrop = true;
      } else if (v.seatCrop) {
        v.sprite.setCrop();
        v.seatCrop = false;
      }
      v.ring.setPosition(x, y).setDepth(9 + p.y);
      v.name.setPosition(x, y + 3).setDepth(DEPTH.NAMES).setScale(Phaser.Math.Clamp(1.5 / zoom, 0.45, 2));
      v.status.setPosition(x, y - 42 * k).setDepth(DEPTH.STATUS);
      // Bubbles keep a readable size on screen whatever the zoom.
      const bs = Phaser.Math.Clamp(1.7 / zoom, 0.55, 2.4);
      v.bubble.setPosition(x, y - 41 * k).setScale(bs);
      v.thought.setPosition(x - 3, y - 45 * k).setScale(bs);
      v.name.setVisible(!cine && (zoom >= 1.6 || (st.selection?.kind === 'character' && st.selection.id === v.id)));
      v.status.setVisible(!cine);
      if (cine) v.ring.setVisible(false);
    }
    this.spreadNamePlates(zoom);
    // Follow the selected character.
    if (!cine && st.follow && st.selection?.kind === 'character') {
      const v = this.chars.get(st.selection.id);
      if (v) {
        const cam = this.cameras.main;
        // Keep them in the middle of the part of the map the panels leave visible.
        const free = this.freeRect();
        const tx = v.sprite.x - (free.x + free.w / 2 - cam.width / 2) / cam.zoom;
        const ty = v.sprite.y - 18 * this.charScale - (free.y + free.h / 2 - cam.height / 2) / cam.zoom;
        cam.centerOn(cam.midPoint.x + (tx - cam.midPoint.x) * 0.15, cam.midPoint.y + (ty - cam.midPoint.y) * 0.15);
      }
    }
    if (this.glowRoom && !cine) this.drawRoomGlow(time);
    this.updateFx(time);
    this.updateRoof();
    this.drawLighting(time);
  }

  /** The soft-edged ellipse that cuts the x-ray opening in the dynamic view. */
  private setupHole(): void {
    const key = 'xray-mask';
    if (!this.textures.exists(key)) {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const g = c.getContext('2d')!;
      const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.72, 'rgba(255,255,255,1)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 256);
      this.textures.addCanvas(key, c);
    }
    if (!this.hole.mask) {
      this.hole.mask = this.make.image({ x: 0, y: 0, key, add: false });
      try {
        this.hole.out = new Phaser.Display.Masks.BitmapMask(this, this.hole.mask);
        this.hole.out.invertAlpha = true;
        this.hole.in = new Phaser.Display.Masks.BitmapMask(this, this.hole.mask);
      } catch (e) {
        console.warn('Dynamic view needs WebGL masks:', e);
      }
    }
  }

  /** How much of the interior shows at a world point: 1 = fully, 0 = behind the exterior. */
  interiorAt(x: number, y: number): number {
    const open = 1 - this.roofAlpha;
    if (!this.hole.on) return open;
    const d = Math.hypot((x - this.hole.x) / this.hole.rx, (y - this.hole.y) / this.hole.ry);
    const k = d < 0.72 ? 1 : d > 1 ? 0 : 1 - (d - 0.72) / 0.28;
    return Math.max(open, k);
  }

  /**
   * The four building views (Settings → Display, or V on the map):
   * - auto: inside the rooms up close, closed up into the exterior when zoomed far out or filming outside
   * - exterior: the full exterior, roof and facades
   * - dynamic: the exterior with an x-ray opening into the interior around the focus (the selected
   *   room or person, otherwise the middle of the view)
   * - interior: inside every room, no roof (the boxed rooms of the front-facing camera)
   */
  private updateRoof(): void {
    const vis = useStore.getState().visuals;
    const cam = this.cameras.main;
    const span = Math.min(cam.width, cam.height) / (cam.zoom * SPAN_PX);
    const mode = vis.building;
    let target: number;
    // Placing or moving something needs to see inside.
    if (mode === 'interior' || this.mapEditor?.placing || useEditor.getState().selectedId) target = 0;
    else if (mode === 'exterior' || mode === 'dynamic') target = 1;
    else if (this.rig.on && this.rig.presetId) target = EXTERIOR_PRESETS.has(this.rig.presetId) ? 1 : 0;
    else target = Phaser.Math.Clamp((span - 100) / 30, 0, 1);
    this.roofAlpha += (target - this.roofAlpha) * 0.12;
    if (Math.abs(target - this.roofAlpha) < 0.01) this.roofAlpha = target;
    for (const r of this.roof) r.setAlpha(this.roofAlpha).setVisible(this.roofAlpha > 0.01);


    // Dynamic view: follow the focus with the x-ray opening.
    const dyn = mode === 'dynamic' && !!this.hole.out;
    this.hole.on = dyn;
    if (dyn) {
      const st = useStore.getState();
      let fx = cam.midPoint.x;
      let fy = cam.midPoint.y;
      let rx = Math.min(cam.width, cam.height) / cam.zoom * 0.36;
      const sel = st.selection;
      if (sel?.kind === 'room') {
        const room = this.facility?.rooms.find((r) => r.id === sel.id);
        if (room) {
          const b = tileBounds(room.bounds);
          fx = b.x + b.w / 2;
          fy = b.y + b.h / 2 - ROOF_H / 2;
          rx = Math.max(b.w * 0.68, 90);
        }
      } else if (sel?.kind === 'character') {
        const v = this.chars.get(sel.id);
        if (v) {
          fx = v.sprite.x;
          fy = v.sprite.y - 16 * this.charScale;
          rx = Math.max(140, rx * 0.6);
        }
      }
      const k = this.hole.applied ? 0.18 : 1;
      this.hole.x += (fx - this.hole.x) * k;
      this.hole.y += (fy - this.hole.y) * k;
      this.hole.rx += (rx - this.hole.rx) * k;
      this.hole.ry = this.hole.rx * 0.74;
      this.hole.mask!.setPosition(this.hole.x, this.hole.y).setDisplaySize(this.hole.rx * 2, this.hole.ry * 2);
    }
    if (dyn !== this.hole.applied) {
      this.hole.applied = dyn;
      for (const r of [...this.roof, ...this.roofNight, ...this.roofGlow]) {
        if (dyn) r.setMask(this.hole.out!);
        else r.clearMask();
      }
      if (dyn) this.cutawayEm?.setMask(this.hole.in!);
      else this.cutawayEm?.clearMask();
    }
  }

  private tintedLight(color: number): string {
    const key = `${ASSET_KEYS.light}-${color.toString(16)}`;
    if (!this.textures.exists(key)) {
      // Tinted copies rather than setTint, so glows keep their colour on the Canvas renderer too.
      const src = paintLight(128);
      const ctx = src.getContext('2d')!;
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = numToHex(color);
      ctx.fillRect(0, 0, src.width, src.height);
      this.textures.addCanvas(key, src);
    }
    return key;
  }

  /**
   * Lighting: a coloured lightmap (painted in tile space) laid onto the ground plane through an
   * iso group and multiplied over the world, additive halos around every lamp and screen, red
   * emergency beacons, and dust drifting through the light.
   */
  private buildLighting(facility: Facility, floor: FacilityFloor): void {
    // On an open map the light (and the drifting cloud shadows) covers the whole grass field.
    const lighting = facility.site === 'open' ? new FacilityLighting(facility, floor, { ...siteOf(facility), bounds: openField(facility) }) : new FacilityLighting(facility, floor);
    this.lighting = lighting;
    if (this.textures.exists(ASSET_KEYS.lightmap)) this.textures.remove(ASSET_KEYS.lightmap);
    this.lightTex = this.textures.addCanvas(ASSET_KEYS.lightmap, lighting.canvas) ?? undefined;
    this.lightTex?.setFilter(Phaser.Textures.FilterMode.LINEAR);
    const lm = this.add.image(lighting.originX * T, lighting.originY * T, ASSET_KEYS.lightmap).setOrigin(0, 0).setScale(LIGHTMAP_SCALE).setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.isoGroup(DEPTH.LIGHTMAP).add(lm);

    for (const l of lighting.sources) {
      const small = l.kind === 'object' || l.kind === 'fixture';
      const d = l.radius * T * (small ? 2.6 : 2.0);
      const base = small ? 0.28 : l.kind === 'site' ? 0.16 : 0.08;
      const p = iso(l.x, l.y);
      const lift = l.kind === 'site' ? 14 : small ? 6 : 0;
      const g = this.add.image(p.x, p.y - lift, this.tintedLight(l.color)).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(d, d * 0.86).setAlpha(0).setDepth(DEPTH.GLOW);
      g.setData('base', base * l.intensity);
      this.glow.push(g);
    }
    // Emergency beacons exist but stay invisible until an alarm or blackout.
    const red = this.tintedLight(0xff3b2f);
    for (const h of facility.hallways)
      h.lights.forEach((l, i) => {
        if (i % 2) return;
        const d = l.radius * T * 2.2;
        const p = iso(l.x, l.y);
        this.emergencyGlow.push(this.add.image(p.x, p.y, red).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(d, d * 0.86).setAlpha(0).setDepth(DEPTH.GLOW));
      });

    // Dust motes in every room, laid in tile space through an iso group.
    try {
      const dust = this.isoGroup(DEPTH.MOTES);
      for (const r of facility.rooms) {
        const area = r.bounds.w * r.bounds.h;
        const m = this.add.particles(r.bounds.x * T, r.bounds.y * T, ASSET_KEYS.mote, {
          x: { min: 0, max: r.bounds.w * T },
          y: { min: 0, max: r.bounds.h * T },
          lifespan: { min: 5000, max: 9000 },
          speedX: { min: -2.5, max: 2.5 },
          speedY: { min: -3, max: 0.5 },
          scale: { min: 0.25, max: 0.6 },
          alpha: { start: 0.35, end: 0 },
          frequency: Math.max(140, 9000 / area),
          quantity: 1,
          blendMode: Phaser.BlendModes.ADD,
        });
        dust.add(m);
        this.motes.push(m);
      }
    } catch (e) {
      console.warn('Dust particles disabled:', e);
    }

    const alarm = this.isoGroup(DEPTH.ALARM);
    this.alarmOverlay = this.add.rectangle(0, 0, floor.width * T, floor.height * T, 0xb3261e, 0).setOrigin(0, 0).setBlendMode(Phaser.BlendModes.ADD);
    alarm.add(this.alarmOverlay);
  }

  private setupCinematic(): void {
    const r = this.renderer;
    if (!(r instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
    try {
      if (!r.pipelines.postPipelineClasses.has(PERSPECTIVE_KEY)) r.pipelines.addPostPipeline(PERSPECTIVE_KEY, PerspectivePipeline);
      if (!r.pipelines.postPipelineClasses.has(CINEMATIC_KEY)) r.pipelines.addPostPipeline(CINEMATIC_KEY, CinematicPipeline);
      const cam = this.cameras.main;
      cam.setPostPipeline([PERSPECTIVE_KEY, CINEMATIC_KEY]);
      const pp = cam.getPostPipeline(PERSPECTIVE_KEY);
      this.perspective = (Array.isArray(pp) ? pp[0] : pp) as PerspectivePipeline;
      const p = cam.getPostPipeline(CINEMATIC_KEY);
      this.cinematic = (Array.isArray(p) ? p[0] : p) as CinematicPipeline;
    } catch (e) {
      console.warn('Cinematic grade unavailable:', e);
      this.cinematic = undefined;
    }
  }

  private drawLighting(time: number): void {
    const lighting = this.lighting;
    const f = this.lastFrame;
    if (!lighting || !this.facility) return;
    // The lightmap covers the whole property: repaint it every other frame.
    if (this.lightFrame++ % 2 === 0) {
      lighting.paint({ time, simMinutes: f?.simMinutes ?? 480, events: f?.events ?? [], doors: f?.doors });
      this.lightTex?.refresh();
    }
    const { blackout, alarm, daylight } = lighting.mood;
    const nightA = Math.max(0, Math.min(1, (1 - daylight - 0.25) / 0.45));
    this.nightLevel = nightA;
    const inside = 1 - this.roofAlpha;
    const seen = (o: { x: number; y: number }) => this.interiorAt(o.x, o.y);
    for (let i = 0; i < this.glow.length; i++) {
      const g = this.glow[i];
      const l = lighting.sources[i];
      const indoor = l.kind !== 'site';
      // Ceiling lamps only halo when it is dark enough to notice them.
      const ceiling = l.kind === 'room' || l.kind === 'hall' ? 0.15 + 0.85 * (1 - daylight) : 1;
      g.setAlpha(Math.min(1, (g.getData('base') as number) * lighting.level[i] * ceiling) * (indoor ? seen(g) : 1));
    }
    const pulses = lighting.emergencyGlows(time);
    this.emergencyGlow.forEach((g, i) => g.setAlpha(pulses[i] ? 0.35 * pulses[i].alpha * seen(g) : 0));
    for (const o of [...this.staticLayer, ...[...this.objViews.values()].flatMap((v) => v.imgs)]) {
      if (!(o instanceof Phaser.GameObjects.Image)) continue;
      // Furniture glow sits under the exterior: show it where the interior shows.
      // Screens glow softly by day (the room is bright) and strongly after dark.
      const em = blackout ? 0.3 : 0.4 + 0.45 * (1 - daylight);
      if (o.getData('emissive')) o.setAlpha(em * (this.hole.on ? seen({ x: o.x + o.width / 2, y: o.y + o.height / 2 }) : inside));
      else if (o.getData('night')) o.setAlpha(nightA * 0.9);
    }
    this.cutawayEm?.setAlpha((blackout ? 0.3 : 0.4 + 0.45 * (1 - daylight)) * (this.hole.on ? 1 : inside));
    for (const r of this.roofNight) r.setAlpha(nightA * this.roofAlpha * (blackout ? 0.2 : 1));
    for (const r of this.roofGlow) r.setAlpha(this.roofAlpha * (blackout ? 0.15 : 0.45 + 0.55 * nightA));
    // The roof and facades stand above the lightmap (which lights the rooms beneath them), so the
    // sky lights them directly: full colour by day, warm at dusk, moonlit blue at night.
    {
      const sky = skyAt(((((f?.simMinutes ?? 480) % 1440) + 1440) % 1440) / 60).rgb;
      const k = 1.02;
      const tint = (Math.min(255, Math.round(sky[0] * k)) << 16) | (Math.min(255, Math.round(sky[1] * k)) << 8) | Math.min(255, Math.round(sky[2] * k));
      for (const r of this.roof) r.setTint(blackout ? 0x6a7088 : tint);
    }

    const vis = useStore.getState().visuals;
    for (const m of this.motes) m.setVisible(vis.motes && !blackout && this.roofAlpha < 0.5);
    for (const [id, d] of this.doors) d.light.setVisible(!this.hiddenDoors.has(id) && seen(d.light) > 0.5);
    // People's labels and bubbles float above everything: hide them where the exterior covers them.
    if (this.facility) {
      const floor = this.facility.floors[0];
      for (const v of this.chars.values()) {
        const outdoors = this.outdoorAreas.has(areaAt(floor, Math.floor(v.tile.x), Math.floor(v.tile.y)));
        const show = outdoors || seen(v.sprite) > 0.5;
        if (!show) {
          v.name.setVisible(false);
          v.status.setVisible(false);
          v.bubble.setVisible(false);
          v.thought.setVisible(false);
          v.ring.setVisible(false);
        } else {
          if (v.frame.speech && !v.bubble.visible) v.bubble.setVisible(true);
          if (v.thoughtKey && !v.thought.visible) v.thought.setVisible(true);
          const sel = useStore.getState().selection;
          v.ring.setVisible(!this.rig.on && sel?.kind === 'character' && sel.id === v.id);
        }
      }
    }
    if (this.perspective) {
      const d = daylight;
      this.perspective.fog = [0.08 + 0.46 * d, 0.1 + 0.52 * d, 0.16 + 0.52 * d];
    }
    const pulse = 0.5 + 0.5 * Math.sin(time / 160);
    if (this.cinematic) {
      this.cinematic.strength = vis.cinematic ? 1 : 0;
      this.cinematic.alarm = alarm ? pulse : 0;
      this.alarmOverlay?.setFillStyle(0xb3261e, 0);
    } else {
      // Canvas renderer: no post-process, so wash the map red directly.
      this.alarmOverlay?.setFillStyle(0xb3261e, alarm ? 0.05 + 0.06 * pulse : 0);
    }
  }

  // ---------------------------------------------------------------- input

  /** The floor tile under a screen point. */
  private tileAt(px: number, py: number): { x: number; y: number } {
    const wp = this.cameras.main.getWorldPoint(px, py);
    const t = fromIso(wp.x, wp.y);
    return { x: Math.floor(t.x), y: Math.floor(t.y) };
  }

  /**
   * The world point under a screen point, worked out from the camera's current scroll and zoom.
   * (Phaser's getWorldPoint uses the matrix from the last frame, so right after a zoom it is stale:
   * that made zooming slide away from the fingers.)
   */
  private screenToWorld(px: number, py: number): { x: number; y: number } {
    const c = this.cameras.main;
    return { x: c.scrollX + c.width * c.originX + (px - c.width * c.originX) / c.zoom, y: c.scrollY + c.height * c.originY + (py - c.height * c.originY) / c.zoom };
  }

  /** Zoom so that world point (wx, wy) sits exactly under screen point (px, py). */
  private zoomAt(zoom: number, wx: number, wy: number, px: number, py: number): void {
    const c = this.cameras.main;
    // Stop any glide still running (a focus pan or zoom would drag the view off the fingers).
    c.panEffect.reset();
    c.zoomEffect.reset();
    c.setZoom(zoom);
    c.setScroll(wx - c.width * c.originX - (px - c.width * c.originX) / zoom, wy - c.height * c.originY - (py - c.height * c.originY) / zoom);
  }

  private loupeCam: Phaser.Cameras.Scene2D.Camera | null = null;
  private loupeEl: HTMLDivElement | null = null;
  private loupeLabel: HTMLSpanElement | null = null;

  /**
   * The loupe: while a finger draws, paints, erases, places or moves, a magnified view of what is
   * under it, just above the finger (below it near the top of the screen), with a reticle on the
   * exact point and a line saying what is there. Its own camera; the frame is a page element.
   */
  private updateLoupe(at: { wx: number; wy: number; label: string } | null, px: number, py: number): void {
    if (!at || this.rig.on) {
      if (this.loupeCam?.visible) this.loupeCam.setVisible(false);
      if (this.loupeEl && this.loupeEl.style.display !== 'none') this.loupeEl.style.display = 'none';
      return;
    }
    const main = this.cameras.main;
    const S = Math.round(Phaser.Math.Clamp(Math.min(main.width, main.height) * 0.36, 112, 168));
    let x = px - S / 2;
    let y = py - S - 76;
    if (y < 70) y = py + 76; // near the top: below the finger
    x = Phaser.Math.Clamp(x, 8, main.width - S - 8);
    y = Phaser.Math.Clamp(y, 8, main.height - S - 34);
    if (!this.loupeCam) {
      this.loupeCam = this.cameras.add(x, y, S, S, false, 'loupe');
      this.loupeCam.setBackgroundColor('#020304');
    }
    const cam = this.loupeCam;
    cam.setViewport(Math.round(x), Math.round(y), S, S);
    cam.setZoom(Phaser.Math.Clamp(main.zoom * 2.4, 3.2, 9));
    cam.centerOn(at.wx, at.wy);
    cam.setVisible(true);
    const host = this.game.canvas.parentElement;
    if (!this.loupeEl && host) {
      const el = document.createElement('div');
      el.className = 'loupe';
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML = '<i class="loupe-reticle"></i><span class="loupe-label"></span>';
      host.appendChild(el);
      this.events.once('destroy', () => el.remove());
      this.loupeEl = el;
      this.loupeLabel = el.querySelector('.loupe-label');
    }
    const el = this.loupeEl;
    if (!el) return;
    const c = this.game.canvas;
    el.style.display = 'block';
    // Near a side of the screen the label lines up with the loupe's edge instead of its middle.
    el.classList.toggle('al', x < 70);
    el.classList.toggle('ar', x > main.width - S - 70);
    el.style.left = `${c.offsetLeft + Math.round(x)}px`;
    el.style.top = `${c.offsetTop + Math.round(y)}px`;
    el.style.width = `${S}px`;
    el.style.height = `${S}px`;
    if (this.loupeLabel && this.loupeLabel.textContent !== at.label) this.loupeLabel.textContent = at.label;
  }

  /**
   * Fingers on the map: touches that went down on the map itself. A finger on a card, a button or
   * the edit tools is tracked by the input system too, but it is not part of a pinch.
   */
  private fingers(): Phaser.Input.Pointer[] {
    const canvas = this.game.canvas;
    return this.input.manager.pointers.filter((q, i) => i > 0 && q.isDown && q.downElement === canvas);
  }

  /**
   * A touch whose end never arrives (the card or button under the finger was taken away before
   * the finger lifted) would stay down for good, and every later touch would pinch with it. Each
   * time a touch starts or ends, let go of any the screen no longer has.
   */
  private watchLostTouches(): void {
    const sweep = (e: TouchEvent) => {
      const live = new Set<number>();
      for (const t of Array.from(e.touches)) live.add(t.identifier);
      // (The touch ending now is let go of by the input system itself.)
      if (e.type !== 'touchstart') for (const t of Array.from(e.changedTouches)) live.add(t.identifier);
      const manager = this.input?.manager;
      if (!manager) return;
      const lost = manager.pointers.filter((q, i) => i > 0 && (q.active || q.isDown) && !live.has(q.identifier));
      if (!lost.length) return;
      // Ended far off the map, so it lands on nothing (no tap on a person or a tile).
      const off = { pageX: -1e5, pageY: -1e5, clientX: -1e5, clientY: -1e5, target: document.body };
      (manager as unknown as { onTouchCancel(e: TouchEvent): void }).onTouchCancel({ changedTouches: lost.map((q) => ({ ...off, identifier: q.identifier })), timeStamp: e.timeStamp, target: document.body } as unknown as TouchEvent);
      this.pinch = null;
    };
    const opts = { capture: true, passive: true } as const;
    for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) window.addEventListener(type, sweep, opts);
    const stop = () => {
      for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) window.removeEventListener(type, sweep, opts);
    };
    this.events.once('shutdown', stop);
    this.events.once('destroy', stop);
  }

  private setupInput(): void {
    const cam = () => this.cameras.main;
    this.input.mouse?.disableContextMenu();
    const kb = this.input.keyboard;
    if (kb) {
      // Captures off: these keys must still reach text fields in the panels.
      this.keys = kb.addKeys('W,A,S,D,Z,X,UP,DOWN,LEFT,RIGHT', false) as Record<string, Phaser.Input.Keyboard.Key>;
    }
    this.watchLostTouches();
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      // A second finger means a pinch, never a tap.
      const multi = this.fingers().length >= 2;
      this.drag = { down: true, moved: multi, x: p.x, y: p.y, sx: cam().scrollX, sy: cam().scrollY };
      if (multi && this.editing) {
        // The first finger had started an edit (laying floor, a wall, drawing a room): it was a pinch.
        this.mapEditor.cancelGesture();
        this.editing = false;
      }
      if (!multi && !this.rig.on) {
        const wp = cam().getWorldPoint(p.x, p.y);
        this.editing = this.mapEditor.down(wp.x, wp.y);
      }
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const [p1, p2] = this.fingers();
      if (p1 && p2) {
        const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
        const mx = (p1.x + p2.x) / 2;
        const my = (p1.y + p2.y) / 2;
        if (!this.pinch) {
          // Pin the world point between the fingers: it stays under them while they spread,
          // pinch and move together.
          const w = this.screenToWorld(mx, my);
          this.pinch = { d: Math.max(1, d), zoom: cam().zoom, wx: w.x, wy: w.y, span: this.rig.pose.span };
          this.drag.moved = true;
          useStore.getState().setFollow(false);
          return;
        }
        const k = d / this.pinch.d;
        if (this.rig.on) {
          useCamera.getState().setPose({ ...this.rig.pose, pitch: 0, roll: 0, span: clamp(this.pinch.span / k, SPAN_MIN, SPAN_MAX) });
          return;
        }
        this.zoomAt(Phaser.Math.Clamp(this.pinch.zoom * k, this.minZoom(), 6), this.pinch.wx, this.pinch.wy, mx, my);
        return;
      }
      if (this.pinch) {
        // One finger lifted: carry on as a drag from here.
        this.pinch = null;
        this.drag = { down: p.isDown, moved: true, x: p.x, y: p.y, sx: cam().scrollX, sy: cam().scrollY };
        return;
      }
      if (this.mapEditor.active) {
        const wp = cam().getWorldPoint(p.x, p.y);
        const owned = this.mapEditor.move(wp.x, wp.y);
        if (this.mapEditor.placing || this.editing || useEditor.getState().selectedId) this.hoverTile?.setVisible(false);
        if (owned && this.editing) return;
      }
      // A hovering pen (or mouse): the white square on the tile it points at.
      if (this.hoverTile) {
        const hovering = !p.isDown && (p.event as PointerEvent | undefined)?.pointerType !== 'touch';
        const wp = cam().getWorldPoint(p.x, p.y);
        const tx = Math.floor(wp.x / T);
        const ty = Math.floor(wp.y / T);
        const busy = this.mapEditor.placing || this.editing || !!useEditor.getState().selectedId;
        this.hoverTile.setVisible(hovering && !this.rig.on && !busy).setPosition(tx * T + 0.5, ty * T + 0.5);
      }
      if (!this.drag.down || !p.isDown) return;
      const dx = p.x - this.drag.x;
      const dy = p.y - this.drag.y;
      if (!this.drag.moved && Math.hypot(dx, dy) > 5) {
        this.drag.moved = true;
        useStore.getState().setFollow(false);
      }
      if (this.drag.moved && this.rig.on) {
        // Cinematic camera: drag slides the camera over the ground.
        const a = cam().getWorldPoint(p.prevPosition.x, p.prevPosition.y);
        const b = cam().getWorldPoint(p.x, p.y);
        const ta = fromIso(a.x, a.y);
        const tb = fromIso(b.x, b.y);
        const pose = this.rig.pose;
        useCamera.getState().setPose({ ...pose, x: pose.x + (ta.x - tb.x), y: pose.y + (ta.y - tb.y) });
      } else if (this.drag.moved) {
        cam().setScroll(this.drag.sx - dx / cam().zoom, this.drag.sy - dy / cam().zoom);
      }
    });
    // The pen square goes when the pen leaves the screen or touches it.
    this.input.on('gameout', () => this.hoverTile?.setVisible(false));
    this.input.on('pointerdown', () => this.hoverTile?.setVisible(false));
    this.input.on('pointerup', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.pinch && this.fingers().length < 2) this.pinch = null;
      const wasDrag = this.drag.moved;
      this.drag.down = false;
      if (p.wasCanceled) {
        // The phone took the touch back (a system swipe, a call): nothing was tapped, and an edit
        // under way is dropped rather than finished where the finger happened to be.
        if (this.editing) this.mapEditor.cancelGesture();
        this.editing = false;
        this.time.delayedCall(0, () => (this.drag.moved = false));
        return;
      }
      if (this.editing) {
        // Finish dragging a piece or painting walls.
        this.editing = false;
        const wp = cam().getWorldPoint(p.x, p.y);
        this.mapEditor.up(wp.x, wp.y);
        this.time.delayedCall(0, () => (this.drag.moved = false));
        return;
      }
      // A tap on a person goes to the person, unless something is being placed.
      const onPerson = over.length > 0 && over.some((o) => o instanceof Phaser.GameObjects.Sprite);
      if (this.mapEditor.active && !wasDrag && !this.rig.on && (this.mapEditor.placing || !onPerson)) {
        const wp = cam().getWorldPoint(p.x, p.y);
        if (this.mapEditor.up(wp.x, wp.y)) return;
      }
      if (wasDrag) {
        this.time.delayedCall(0, () => (this.drag.moved = false));
        return;
      }
      if (this.rig.on) return; // the cinematic camera is for footage, not for picking tiles
      if (over.length && over.some((o) => o instanceof Phaser.GameObjects.Sprite)) return;
      const t = this.tileAt(p.x, p.y);
      this.onTileClick(t.x, t.y, p.rightButtonReleased(), p.wasTouch);
    });
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      const c = cam();
      if (this.rig.on) {
        const pose = this.rig.pose;
        useCamera.getState().setPose({ ...pose, pitch: 0, roll: 0, span: clamp(pose.span * (dy > 0 ? 1.12 : 0.89), SPAN_MIN, SPAN_MAX) });
        return;
      }
      const w = this.screenToWorld(p.x, p.y);
      this.zoomAt(Phaser.Math.Clamp(c.zoom * (dy > 0 ? 0.88 : 1.14), this.minZoom(), 6), w.x, w.y, p.x, p.y);
    });
  }

  private onTileClick(tx: number, ty: number, right: boolean, touch = false): void {
    if (!this.floor) return;
    const st = useStore.getState();
    // A meeting-room guest walks their own character wherever they tap.
    const mine = guestCharacterId();
    if (mine) {
      void st.run({ type: 'moveTo', id: mine, tile: { x: tx, y: ty } });
      return;
    }
    const sel = st.selection;
    // Right-click (or click while a CONTROLLED character is selected) orders that character to walk there.
    if (sel?.kind === 'character') {
      const c = st.world?.characters.find((x) => x.id === sel.id);
      if (c && (right || c.autonomy === 'controlled')) {
        if (c.autonomy !== 'controlled' && right) {
          st.toast('Switch the character to CONTROLLED to walk them by hand.', 'info');
          return;
        }
        void st.run({ type: 'moveTo', id: c.id, tile: { x: tx, y: ty } });
        return;
      }
    }
    if (right) return;
    const area = areaAt(this.floor, tx, ty);
    // Open ground is stored as one big outdoor "room" covering the whole map: a tap there is a tap
    // outside any room (no blue glow over the whole map).
    const room = area === OPEN_GROUND ? undefined : st.world?.facility.rooms.find((r) => r.id === area);
    if (!room) {
      // Corridors and outside: show the signs, or put them away.
      if (sel?.kind === 'room') st.select(null);
      st.setHighlight(null);
      this.tapRoom(null);
      return;
    }
    void touch;
    this.tapRoom(room.id);
  }

  /**
   * A tap on the floor. One tap answers with a quick outline flash on that room; a double tap
   * opens it (camera glides to it, LEDs run round it, its sheet rises). With a sheet open, one tap
   * on another room switches to it, and a tap outside any room closes it.
   */
  private tapRoom(roomId: string | null): void {
    const st = useStore.getState();
    const now = this.time.now;
    const open = st.selection?.kind === 'room' ? st.selection.id : null;
    if (!roomId) {
      this.lastTap = null;
      if (open) st.select(null);
      return;
    }
    if (open) {
      if (open !== roomId) this.openRoom(roomId);
      return;
    }
    const double = this.lastTap?.id === roomId && now - this.lastTap.t < 420;
    this.lastTap = double ? null : { id: roomId, t: now };
    if (double) {
      this.openRoom(roomId);
      return;
    }
    this.ping = { id: roomId, t0: now };
    this.updateSelectionVisuals();
  }

  private openRoom(roomId: string): void {
    this.ping = null;
    useStore.getState().select({ kind: 'room', id: roomId });
    this.focusRoom(roomId);
    try {
      navigator.vibrate?.(12);
    } catch {
      /* no haptics */
    }
  }


  private updateSelectionVisuals(): void {
    const sel = useStore.getState().selection;
    for (const v of this.chars.values()) v.ring.setVisible(sel?.kind === 'character' && sel.id === v.id);
    const now = this.time?.now ?? 0;
    if (sel?.kind === 'room') {
      if (this.openId !== sel.id) {
        this.openId = sel.id;
        this.openAt = now;
      }
      this.glowRoom = { id: sel.id, mode: 'selected', t0: this.openAt };
    } else {
      this.openId = '';
      this.glowRoom = this.ping ? { id: this.ping.id, mode: 'ping', t0: this.ping.t0 } : null;
    }
    if (!this.glowRoom) this.roomGlow?.clear();
    this.drawRoomGlow(now);
  }

  /** Draw the room's LED outline: soft halo, bright core, and on a first tap a chase of LEDs. */
  private drawRoomGlow(time: number): void {
    const g = this.roomGlow;
    if (!g) return;
    g.clear();
    const gr = this.glowRoom;
    const room = gr && gr.id !== OPEN_GROUND ? this.facility?.rooms.find((r) => r.id === gr.id) : undefined;
    if (!gr || !room) return;
    const age = time - gr.t0;
    const ping = gr.mode === 'ping';
    if (ping && age > 700) {
      this.glowRoom = null;
      this.ping = null;
      return;
    }
    // Ping: a soft blue outline that fades. Open: LEDs light up round the room, then breathe.
    const color = 0x62a8ff;
    const intro = ping ? 1 : Math.min(1, age / 480);
    const ease = 1 - Math.pow(1 - intro, 3);
    const a = ping ? Math.pow(1 - age / 700, 1.6) : (0.86 + 0.14 * Math.sin(time / 420)) * Math.min(1, 0.35 + ease);
    const { x, y, w, h } = room.bounds;
    const X = x * T;
    const Y = y * T;
    const W = w * T;
    const H = h * T;
    g.fillStyle(color, (ping ? 0.17 : 0.06) * a).fillRect(X, Y, W, H);
    for (const [lw, k] of [
      [10, 0.08],
      [6, 0.18],
      [3, 0.42],
      [1.2, 1],
    ] as const)
      g.lineStyle(lw, ping ? color : 0x8cc4ff, k * a).strokeRect(X, Y, W, H);
    if (ping) return;
    // The LED string: lights up from the top-left corner round the room, then a slow chase.
    const per = 2 * (w + h) * 2;
    const shown = Math.ceil(per * ease);
    const head = Math.floor(time / 90) % per;
    for (let i = 0; i < shown; i++) {
      const d = i / 2;
      const px = d < w ? X + d * T : d < w + h ? X + W : d < 2 * w + h ? X + W - (d - w - h) * T : X;
      const py = d < w ? Y : d < w + h ? Y + (d - w) * T : d < 2 * w + h ? Y + H : Y + H - (d - 2 * w - h) * T;
      const kk = (i - head + per) % per;
      const fresh = intro < 1 && i > shown - 5 ? 1 : 0;
      const lit = Math.max(fresh, kk < 8 ? 1 - kk / 8 : 0.38);
      g.fillStyle(0xe8f2ff, lit).fillRect(px - 1.3, py - 1.3, 2.6, 2.6);
    }
  }


  /**
   * The part of the map the panels leave visible, in canvas pixels: a bottom sheet, a left
   * section panel or a right inspector each cut it down. Measured from the page (cached briefly).
   */
  freeRect(): { x: number; y: number; w: number; h: number } {
    const now = performance.now();
    if (now - this.freeCache.at < 200) return this.freeCache.r;
    const canvas = this.game.canvas.getBoundingClientRect();
    let x0 = 0;
    let y0 = 0;
    let x1 = canvas.width;
    let y1 = canvas.height;
    for (const el of Array.from(document.querySelectorAll('.panel, .watch-hud, .tap-hint'))) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const L = r.left - canvas.left;
      const R = r.right - canvas.left;
      const Tt = r.top - canvas.top;
      const B = r.bottom - canvas.top;
      if (R <= 0 || L >= canvas.width || B <= 0 || Tt >= canvas.height) continue;
      if (r.width >= canvas.width * 0.92 && r.height >= canvas.height * 0.92) continue; // full screen: nothing to avoid
      if (r.width >= canvas.width * 0.8) {
        if (Tt > canvas.height * 0.25) y1 = Math.min(y1, Tt);
        else y0 = Math.max(y0, B);
      } else if (L <= 4) x0 = Math.max(x0, R);
      else x1 = Math.min(x1, L);
    }
    if (x1 - x0 < 80 || y1 - y0 < 80) return (this.freeCache = { at: now, r: { x: 0, y: 0, w: canvas.width, h: canvas.height } }).r;
    return (this.freeCache = { at: now, r: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } }).r;
  }

  /** Frame a room in the visible part of the map (after the panels have opened). */
  /** Glide the camera so a world point sits in the part of the map the panels leave visible. */
  reveal(wx: number, wy: number): void {
    const go = () => {
      this.freeCache.at = 0;
      const free = this.freeRect();
      const cam = this.cameras.main;
      const sx = (wx - cam.worldView.x) * cam.zoom;
      const sy = (wy - cam.worldView.y) * cam.zoom;
      const m = 40;
      if (sx > free.x + m && sx < free.x + free.w - m && sy > free.y + m && sy < free.y + free.h - m) return;
      const tx = wx - (free.x + free.w / 2 - cam.width / 2) / cam.zoom;
      const ty = wy - (free.y + free.h * 0.55 - cam.height / 2) / cam.zoom;
      cam.pan(tx, ty, 380, 'Sine.easeInOut');
    };
    // After the sheet has risen.
    this.time.delayedCall(260, go);
  }

  focusRoom(roomId: string): void {
    const room = this.facility?.rooms.find((r) => r.id === roomId);
    if (!room) return;
    useStore.getState().setFollow(false);
    const go = () => {
      this.freeCache.at = 0;
      const free = this.freeRect();
      const cam = this.cameras.main;
      const { x, y, w, h } = room.bounds;
      const pts = [iso(x, y), iso(x + w, y), iso(x, y + h), iso(x + w, y + h)];
      const minX = Math.min(...pts.map((p) => p.x));
      const maxX = Math.max(...pts.map((p) => p.x));
      const minY = Math.min(...pts.map((p) => p.y)) - FACE_H;
      const maxY = Math.max(...pts.map((p) => p.y));
      const zoom = Phaser.Math.Clamp(Math.min((free.w * 0.88) / (maxX - minX), (free.h * 0.86) / (maxY - minY)), this.minZoom(), 5);
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      // Put the room's centre at the centre of the free area.
      const mx = cx - (free.x + free.w / 2 - cam.width / 2) / zoom;
      const my = cy - (free.y + free.h / 2 - cam.height / 2) / zoom;
      cam.zoomTo(zoom, 420, 'Sine.easeInOut');
      cam.pan(mx, my, 420, 'Sine.easeInOut');
    };
    // Let React open the panel first so its size is known.
    requestAnimationFrame(() => requestAnimationFrame(go));
  }

  // ---------------------------------------------------------------- cinematic camera

  private poseFromCamera(): CamPose {
    const cam = this.cameras.main;
    const t = fromIso(cam.midPoint.x, cam.midPoint.y);
    return { x: t.x, y: t.y, span: Math.min(cam.width, cam.height) / (cam.zoom * SPAN_PX), pitch: 0, roll: 0 };
  }

  /** Is any keyboard focus in a text field? Then camera keys are for typing. */
  private typing(): boolean {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return false;
    return (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'range'].includes((el as HTMLInputElement).type)) || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
  }

  /** Keyboard flying: W/S up and down the screen, A/D across it, Z/X zoom. */
  private keyFly(dt: number): void {
    const k = this.keys;
    if (!k || this.typing()) return;
    const down = (n: string) => k[n]?.isDown;
    const pose = { ...this.rig.pose };
    const fwd = (down('W') || down('UP') ? 1 : 0) - (down('S') || down('DOWN') ? 1 : 0);
    const side = (down('D') || down('RIGHT') ? 1 : 0) - (down('A') || down('LEFT') ? 1 : 0);
    const zoom = (down('X') ? 1 : 0) - (down('Z') ? 1 : 0);
    if (!fwd && !side && !zoom) return;
    const speed = pose.span * 0.6 * dt;
    // Screen up is north (-y), screen right is east (+x).
    pose.x += side * speed;
    pose.y -= fwd * speed;
    pose.span = clamp(pose.span * Math.exp(zoom * 1.1 * dt), SPAN_MIN, SPAN_MAX);
    pose.roll = 0;
    pose.pitch = 0;
    useCamera.getState().setPose(pose);
  }

  private updateCinema(time: number): void {
    const cs = useCamera.getState();
    const cam = this.cameras.main;
    const dt = this.rig.lastT ? Math.min(0.1, (time - this.rig.lastT) / 1000) : 0.016;
    this.rig.lastT = time;
    if (!cs.active) {
      if (this.rig.on) {
        this.rig.on = false;
        this.rig.presetId = null;
        liveCamera.pose = null;
        this.applyBounds();
        cam.setZoom(Phaser.Math.Clamp(cam.zoom, this.minZoom(), 6));
        this.updateSelectionVisuals();
      }
      return;
    }
    if (!this.rig.on) {
      this.rig.on = true;
      this.rig.pose = this.poseFromCamera();
      cam.removeBounds();
      useStore.getState().setFollow(false);
      this.hoverTile?.setVisible(false);
      this.roomGlow?.clear();
    }
    this.keyFly(dt);
    const now = useCamera.getState();
    let target: CamPose | null = null;
    let rate = 9;
    if (now.presetId) {
      const p = this.presets.get(now.presetId);
      if (p) {
        target = evalPreset(p, presetTime(now));
        rate = 5;
        if (this.rig.presetId !== now.presetId) {
          // A new preset far from where the camera is: cut, like an editor would.
          const cur = this.rig.pose;
          const far = Math.hypot(target.x - cur.x, target.y - cur.y) > Math.max(cur.span, target.span) * 1.2 || Math.abs(Math.log(target.span / cur.span)) > 1.2;
          if (far) this.rig.pose = { ...target };
        }
      }
    } else if (now.track) {
      const pos = (id: string) => {
        const v = this.chars.get(id);
        return v ? { x: v.tile.x, y: v.tile.y - 0.4, facing: v.frame.facing } : undefined;
      };
      const a = pos(now.track.ids[0]);
      const b = now.track.ids[1] ? pos(now.track.ids[1]) : undefined;
      if (a) target = trackPose(now.track.kind, a, b);
      rate = 2.4;
    } else if (now.pose) {
      target = now.pose;
      rate = 10;
    }
    this.rig.presetId = now.presetId;
    if (target) this.rig.pose = lerpPose(this.rig.pose, target, 1 - Math.exp(-rate * dt));
    this.applyPose(this.rig.pose, now.focus);
    liveCamera.pose = this.rig.pose;
  }

  /**
   * Frame a shot. The art faces the camera, so shots tilt (the perspective pass leans the map back
   * like a crane shot) and take only a slight dutch roll; a full turn would show the walls sideways.
   */
  private applyPose(pose: CamPose, focus: boolean): void {
    const cam = this.cameras.main;
    cam.setZoom(Math.min(cam.width, cam.height) / (pose.span * SPAN_PX));
    cam.setRotation(clamp(pose.roll, -0.08, 0.08));
    const p = iso(pose.x, pose.y);
    cam.centerOn(p.x, p.y);
    if (this.perspective) {
      this.perspective.pitch = clamp(pose.pitch, 0, 0.6);
      this.perspective.depthK = 1;
      this.perspective.focus = focus ? 1 : 0;
    }
  }

  /**
   * Institute Studios composes each aspect ratio separately: while a frame is active the main
   * camera renders only into that rectangle (presets are in tile units, so they reframe).
   */
  private applyFrame(): void {
    const cam = this.cameras.main;
    const st = useStudio.getState();
    const r = st.frameActive && st.frameRect && st.frameRect.w > 8 && st.frameRect.h > 8 ? st.frameRect : { x: 0, y: 0, w: this.scale.width, h: this.scale.height };
    if (cam.x !== r.x || cam.y !== r.y || cam.width !== r.w || cam.height !== r.h) cam.setViewport(r.x, r.y, r.w, r.h);
    const full = r.x === 0 && r.y === 0 && r.w === this.scale.width && r.h === this.scale.height;
    const rect: [number, number, number, number] | null = full ? null : [r.x, r.y, r.w, r.h];
    if (this.perspective) this.perspective.rect = rect;
    if (this.cinematic) this.cinematic.rect = rect;
  }

  /** Where a ground point (tile units) appears on the canvas through the main camera. */
  projectMain(tx: number, ty: number): { x: number; y: number; inside: boolean } {
    const cam = this.cameras.main;
    const p = iso(tx, ty);
    const x = cam.x + (p.x - cam.worldView.x) * cam.zoom;
    const y = cam.y + (p.y - cam.worldView.y) * cam.zoom;
    return { x, y, inside: x >= cam.x && x <= cam.x + cam.width && y >= cam.y && y <= cam.y + cam.height };
  }

  /** Called from React to centre the camera on a room or character. */
  focus(target: { x: number; y: number }, zoom?: number): void {
    const cam = this.cameras.main;
    if (zoom) cam.zoomTo(zoom, 300);
    const p = iso(target.x + 0.5, target.y + 0.5);
    cam.pan(p.x, p.y, 350, 'Sine.easeInOut');
  }
}
