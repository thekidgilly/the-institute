import type { CatalogItem } from '../editor/catalog';
/**
 * The map editor's hands on the map: a ghost of the piece being placed (green when it fits, red
 * with the reason when it does not), picking and dragging furniture, and painting walls. Every
 * change is sent as an `editFacility` Director command; the simulation validates it again, saves
 * it and keeps it undoable. Renderer and interface only.
 */
import Phaser from 'phaser';
import { finishPx } from './front/finishes';
import { CAMERA_SPRITE, CAMERA_FACES, cameraFaces, canLayFinish, applyFacilityEdit, cropLayout, findLayoutSpot, layoutAt, layoutBounds, layoutOfRoom, roomOfLayout, reviseHall, reviseMaps, DOOR_STYLES, FLOOR_FINISHES, isFlatObject, isPaintedRock, isVoidTile, OPEN_GROUND, placementProblem, TILE, type CharacterDraft, type Door, type Facility, type FacilityWindow, type Vec2, type FacilityEdit, type FacilityObject, type FacilityObjectType, type Rect, type Room } from '@institute/shared';
import { ringAround, roomAtTile, snapFloor, snapPiece, snapRoom, type Gap, type Guide } from './assist';
import { useEditor } from '../store/editor';
import { packHome } from './licensed';
import { useStore } from '../store/store';
import { T } from './front/front';
import { doorLook, materialRoomAt, type DoorLook } from './front/building';
import { doorFaceArt, paintDoor } from './front/doors';
import { paintWindow, windowFaceArt, windowWidth } from './front/windows';
import { objectKey, paintFrontObject } from './front/furniture';

const OK = 0x7dffb0;
const BAD = 0xff5a4a;

export interface EditorHost {
  scene: Phaser.Scene;
  facility(): Facility | null;
  /** Hide a piece's own images while the editor draws it under the finger. */
  setHidden(id: string, hidden: boolean): void;
  /** Hide a door's picture while it is dragged to another wall. */
  setDoorHidden?(id: string, hidden: boolean): void;
  /** Hide a window's picture while it is dragged to another wall. */
  setWindowHidden?(id: string, hidden: boolean): void;
  /** A person's picture on the map, the person under a point, and fading them while dragged. */
  charSprite?(id: string): Phaser.GameObjects.Sprite | null;
  charAt?(wx: number, wy: number): string | null;
  setCharHidden?(id: string, hidden: boolean): void;
  /** Bring a tile into view (the camera glides there). */
  focus?(x: number, y: number): void;
}

interface Drag {
  cameraFace?: number;
  id: string;
  /** Where the finger holds the piece, relative to its footprint's top-left corner (pixels). */
  gx: number;
  gy: number;
  /** The finger (world pixels) and the tile the piece would land on. */
  wx: number;
  wy: number;
  x: number;
  y: number;
  /** Where it started, and whether the finger has actually moved it. */
  x0: number;
  y0: number;
  moved: boolean;
}

export class MapEditor {
  private ghost?: Phaser.GameObjects.Image;
  private box: Phaser.GameObjects.Graphics;
  private dragging: Drag | null = null;
  /** A move sent to the simulation: the piece stays drawn there until the map shows it. */
  private pending: { id: string; x: number; y: number; t: number } | null = null;
  /** The drawn position of the dragged piece, eased toward the finger. */
  private shown = { x: 0, y: 0 };
  private painting = false;
  /** A piece or person in hand: the finger aims it (the ghost follows) and lifting puts it down. */
  private aiming = false;
  /** Fill (edit toolbar): the tile pressed, filled when the finger lifts. */
  private fillTap: { tx: number; ty: number } | null = null;
  private painted = new Set<string>();
  /** The stroke being painted (floors, walls): shown at once, sent as one edit when the finger lifts. */
  private stroke: { x: number; y: number }[] = [];
  /** Pressed but not moved yet: holding still turns the stroke into a rectangle. */
  private hold: { tx: number; ty: number; wx: number; wy: number; t: number } | null = null;
  /** Hold-and-drag: a rectangle from the pressed tile to the one under the finger (pen). */
  private rect: { x0: number; y0: number; x1: number; y1: number } | null = null;
  private rectLabel?: Phaser.GameObjects.Text;
  /** The last tile a freehand stroke reached (fast strokes are joined tile by tile). */
  private strokeAt: { x: number; y: number } | null = null;
  private last = { x: -1, y: -1 };
  /** Drawing a room: the corner pressed (snapped) and the corner under the finger (snapped); rx/ry: the tile pressed. */
  private roomDrag: { x0: number; y0: number; x1: number; y1: number; moved: boolean; rx: number; ry: number } | null = null;
  /** Layout assist: guide lines and measured gaps to draw, and what snapped last (one tick per new snap). */
  private guides: Guide[] = [];
  private gaps: Gap[] = [];
  private snapKey = '';
  private gapLabels: Phaser.GameObjects.Text[] = [];
  /** Flooring round a room: the room under the finger. */
  private ringRoom: string | null = null;
  /** Where the finger is (world) and when it went down: the loupe shows what is under it. */
  private finger = { x: 0, y: 0 };
  private pressedAt = 0;
  /** Where the finger went down (world pixels): a stroke counts as a drag once it leaves this spot. */
  private pressedPt = { x: 0, y: 0 };
  private roomCheck: { key: string; why: string | null } = { key: '', why: null };
  private roomLabel?: Phaser.GameObjects.Text;
  /** The selected piece's LED outline, and when it was selected (for the pop). */
  private selImg?: Phaser.GameObjects.Image;
  private selFor = '';
  private selAt = 0;
  /**
   * What the finger just laid, kept drawn until the map shows it (so the old floor never flashes
   * back for a moment between lifting the finger and the map catching up).
   */
  private settling: { cells: { x: number; y: number }[]; finish: string; rev: number; t: number } | null = null;
  /**
   * Moving or resizing the room picked on the map: its walls (outer rectangle) as they were and as they
   * would be, the handle held (resizing), where the finger went down, and why it can't go there.
   */
  /**
   * A door being dragged: a placed one (id), or the one in hand from the Library (id null). Over a
   * wall it snaps in and shows as it would there (that wall's view); anywhere else it follows the
   * finger square-on.
   */
  private doorDrag: {
    /** A door or a window: everything else about dragging one is the same. */
    type: Opening;
    id: string | null;
    kind: string;
    /** Where the finger went down, and where it holds the door (offset from the door's middle). */
    wx: number;
    wy: number;
    gx: number;
    gy: number;
    moved: boolean;
    /** A placed door over its own place: letting go leaves it there. */
    home: boolean;
    /** The wall tile it would go in, the door as it would be there, and the map with it in. */
    spot: { x: number; y: number } | null;
    ghost: OpeningRec | null;
    map: Facility | null;
    why: string | null;
    key: string;
  } | null = null;
  /** The door in hand (Library → Doors), not in a wall yet: where its middle is (world pixels). */
  private loose: { x: number; y: number } | null = null;
  /** The door in hand is on its way into a wall (until the map says it is in, or it bounces back). */
  private addingDoor = false;
  /** A door just put in or moved: drawn at its new place until the map shows it there. */
  private doorSettle: { type: Opening; ghost: OpeningRec; map: Facility; id: string; rev: number; t: number } | null = null;
  private doorGhost?: Phaser.GameObjects.Image;
  private doorLed?: Phaser.GameObjects.Image;
  private doorLedFor = '';
  private doorLedAt = 0;
  /** A person being dragged to another spot (the one picked on the map): where their feet would go. */
  private charDrag: { id: string; wx: number; wy: number; gx: number; gy: number; moved: boolean; tile: { x: number; y: number } | null } | null = null;
  /** A person just set down: drawn there until the simulation has them there. */
  private charSettle: { id: string; tile: { x: number; y: number }; t: number } | null = null;
  /** A person just dragged: the tap their picture also gets is a move, not a tap (no sheet). */
  private swallow: { id: string; t: number } | null = null;
  private charGhost?: Phaser.GameObjects.Image;
  private charLed?: Phaser.GameObjects.Image;
  private charLedFor = '';
  private charLedAt = 0;
  /** A room or wall just drawn: its outline stays until the map shows it (or the edit is refused). */
  private roomSettle: { rect: { x: number; y: number; w: number; h: number } | null; cells: { x: number; y: number }[] | null; rev: number; t: number } | null = null;
  /** Where each door on the map shows (worked out again when the map changes). */
  private looks: { f: Facility | null; m: Map<string, DoorLook> } = { f: null, m: new Map() };
  private roomGesture: { id: string; mode: 'move' | 'resize'; handle: string; O: Rect; rect: Rect; wx: number; wy: number; moved: boolean; why: string | null; key: string } | null = null;
  /** Pictures of the furniture travelling with a room being moved. */
  private roomGhosts = new Map<string, Phaser.GameObjects.Image>();
  private roomEditLabel?: Phaser.GameObjects.Text;

  constructor(private host: EditorHost) {
    this.box = host.scene.add.graphics().setDepth(4150);
  }

  get active(): boolean {
    return useEditor.getState().active;
  }

  /** Placing something or painting walls (the map's own tap actions pause meanwhile). */
  get placing(): boolean {
    const st = useEditor.getState();
    return st.active && st.tool !== 'select';
  }

  private art(o: Pick<FacilityObject, 'type' | 'x' | 'y' | 'w' | 'h' | 'variant' | 'sprite' | 'roomId' | 'id'>) {
    const obj = { floorId: '', blocking: true, spots: [], ...o } as FacilityObject;
    const art = paintFrontObject(obj);
    const key = `editor-${objectKey(obj)}`;
    const tex = this.host.scene.textures;
    if (!tex.exists(key)) tex.addCanvas(key, art.base);
    return { art, key };
  }

  /**
   * The front-most piece whose picture is under this world point (by its painted pixels). With
   * `solid`, only standing pieces hit by a painted pixel count (a tap on a rug or bare floor is a
   * tap on the room).
   */
  objectAt(wx: number, wy: number, solid = false): FacilityObject | null {
    const f = this.host.facility();
    if (!f) return null;
    let best: FacilityObject | null = null;
    let bestScore = -1;
    for (const o of f.objects) {
      const art = paintFrontObject(o);
      const k = art.scale ?? 1;
      const x0 = o.x * T - art.ox * k;
      const y0 = o.y * T - art.oy * k;
      const lx0 = Math.floor((wx - x0) / k);
      const lx = o.flip ? art.base.width - 1 - lx0 : lx0;
      const ly = Math.floor((wy - y0) / k);
      if (lx < 0 || ly < 0 || lx >= art.base.width || ly >= art.base.height) continue;
      const a = art.base.getContext('2d', { willReadFrequently: true })!.getImageData(lx, ly, 1, 1).data[3];
      const inFoot = wx >= o.x * T && wx < (o.x + o.w) * T && wy >= o.y * T && wy < (o.y + o.h) * T;
      if (solid && (!a || isFlatObject(o))) continue;
      if (!a && !inFoot) continue;
      // Standing pieces win over flat ones (rugs, circles); then the one nearest the viewer.
      const score = (isFlatObject(o) ? 0 : 1000) + (a ? 100 : 0) + o.y + o.h;
      if (!best || score > bestScore) {
        best = o;
        bestScore = score;
      }
    }
    return best;
  }

  private send(edit: FacilityEdit, quietOk = true): Promise<boolean> {
    return useStore
      .getState()
      .run({ type: 'editFacility', edit }, quietOk ? undefined : 'Done')
      .then((r) => r.ok);
  }

  /** Pointer pressed on the map. Returns true when the editor takes the gesture (no panning). */
  down(wx: number, wy: number): boolean {
    if (!this.active) return false;
    const st = useEditor.getState();
    const tx = Math.floor(wx / T);
    const ty = Math.floor(wy / T);
    this.finger = { x: wx, y: wy };
    this.pressedAt = performance.now();
    this.pressedPt = { x: wx, y: wy };
    this.last = { x: tx, y: ty };
    this.clearAssist();
    if (st.tool === 'wall' || st.tool === 'floor' || st.tool === 'erase') {
      this.startStroke(tx, ty, wx, wy);
      this.paint(tx, ty, st.tool);
      return true;
    }
    if (st.tool === 'room' && st.room) {
      // The pressed corner is the tile pressed; it settles onto a wall line only when the finger is
      // on the border right next to one (assist.ts MAGNET).
      const f = this.host.facility();
      const a = f ? snapRoom(f, { x0: tx, y0: ty, x1: tx, y1: ty }, { anchorOnly: true, at: fingerAt(wx, wy) }).rect : { x0: tx, y0: ty };
      this.roomDrag = { x0: a.x0, y0: a.y0, x1: a.x0, y1: a.y0, moved: false, rx: tx, ry: ty };
      return true;
    }
    if (st.tool === 'finish' && st.finish) {
      const f = this.host.facility();
      const fl = f?.floors[0];
      if (!f || !fl || tx < 0 || ty < 0 || tx >= fl.width || ty >= fl.height) return true;
      this.startStroke(tx, ty, wx, wy);
      this.hold = null;
      if (st.fill) {
        // Fill (edit toolbar): the room under the finger, laid when the finger lifts.
        this.fillTap = { tx, ty };
        return true;
      }
      if (st.finishMode === 'around') {
        // A hallway round the room under the finger (shown at once; laid when the finger lifts).
        this.rect = null;
        this.aroundAt(tx, ty);
        return true;
      }
      // The floor starts on the tile pressed: the tile outlined under the finger is the tile laid.
      this.rect = { x0: tx, y0: ty, x1: tx, y1: ty };
      this.stroke = this.rectCells();
      return true;
    }
    if (st.tool === 'place' && (st.item || st.character)) {
      // Aim: the ghost goes under the finger; it is put down where the finger lifts (one finger
      // never pans while something is in hand; two fingers still pan and zoom).
      this.aiming = true;
      return true;
    }
    const hand = inHand();
    if (hand && this.loose) {
      // The door or window in hand: press on it and drag it onto a wall (anywhere else, one finger pans).
      const r = this.looseRect(hand.type, hand.kind);
      const pad = Math.max(2, 10 / this.host.scene.cameras.main.zoom);
      if (wx >= r.x - pad && wy >= r.y - pad && wx < r.x + r.w + pad && wy < r.y + r.h + pad) {
        this.doorDrag = { type: hand.type, id: null, kind: hand.kind, wx, wy, gx: wx - this.loose.x, gy: wy - this.loose.y, moved: false, home: false, spot: null, ghost: null, map: null, why: null, key: '' };
        return true;
      }
    }
    if (st.tool === 'select' && st.unlocked && st.windowId) {
      // The picked window: press on it and drag it to another wall.
      const w = this.windowAt(wx, wy);
      const f = this.host.facility();
      if (w && f && w.id === st.windowId) {
        const look = this.lookOf(f, w);
        this.doorDrag = { type: 'window', id: w.id, kind: w.kind, wx, wy, gx: wx - (look.x + look.w / 2), gy: wy - (look.y + look.h / 2), moved: false, home: true, spot: null, ghost: null, map: null, why: null, key: '' };
        return true;
      }
    }
    if (st.tool === 'select' && st.unlocked && st.charId) {
      // The picked person: press on them and drag them to another spot (a tap opens their sheet).
      const id = this.host.charAt?.(wx, wy);
      const sp = id === st.charId ? this.host.charSprite?.(id) : null;
      if (id && sp) {
        this.charDrag = { id, wx, wy, gx: wx - sp.x, gy: wy - sp.y, moved: false, tile: null };
        return true;
      }
    }
    if (st.tool === 'select' && st.unlocked && st.doorId) {
      // The picked door: press on it and drag to put it in another wall.
      const d = this.doorAt(wx, wy);
      const f = this.host.facility();
      if (d && f && d.id === st.doorId) {
        const look = this.lookOf(f, d);
        this.doorDrag = { type: 'door', id: d.id, kind: d.kind, wx, wy, gx: wx - (look.x + look.w / 2), gy: wy - (look.y + look.h / 2), moved: false, home: true, spot: null, ghost: null, map: null, why: null, key: '' };
        return true;
      }
    }
    if (st.tool === 'select' && st.unlocked && st.roomEdit) {
      // The picked room: a handle resizes it, anywhere else on it moves it (a tap still picks things).
      const f = this.host.facility();
      const room = f?.rooms.find((r) => r.id === st.roomEdit);
      if (room) {
        // A room of a placed layout moves the whole layout, as one block (and is not resized).
        const block = layoutOfRoom(f!, room.id);
        const O = block ? { x: block.x, y: block.y, w: block.w, h: block.h } : outerOf(room);
        const handle = block ? null : this.handleAt(O, wx, wy);
        if (handle || (tx >= O.x && ty >= O.y && tx < O.x + O.w && ty < O.y + O.h)) {
          this.roomGesture = { id: room.id, mode: handle ? 'resize' : 'move', handle: handle ?? '', O, rect: O, wx, wy, moved: false, why: null, key: '' };
          return true;
        }
      }
    }
    if (st.tool === 'select' && st.unlocked && st.selectedId && !this.pending) {
      // Press on the selected piece (its picture or its footprint) to pick it up.
      const o = this.host.facility()?.objects.find((x) => x.id === st.selectedId);
      if (o && (this.objectAt(wx, wy)?.id === o.id || (tx >= o.x && tx < o.x + o.w && ty >= o.y && ty < o.y + o.h))) {
        this.dragging = { id: o.id, gx: wx - o.x * T, gy: wy - o.y * T, wx, wy, x: o.x, y: o.y, x0: o.x, y0: o.y, moved: false };
        this.shown = { x: o.x * T, y: o.y * T };
        return true;
      }
    }
    return false;
  }

  /** Pointer moved. Returns true while the editor owns the gesture. */
  move(wx: number, wy: number): boolean {
    if (!this.active) return false;
    const tx = Math.floor(wx / T);
    const ty = Math.floor(wy / T);
    this.last = { x: tx, y: ty };
    this.finger = { x: wx, y: wy };
    const st = useEditor.getState();
    if (this.aiming) return true;
    if (this.charDrag) {
      const d = this.charDrag;
      if (!d.moved && Math.hypot(wx - d.wx, wy - d.wy) * this.host.scene.cameras.main.zoom > 8) {
        d.moved = true;
        this.host.setCharHidden?.(d.id, true);
        tick(6);
      }
      if (d.moved) {
        // Their feet go on the tile under where the finger holds them.
        const tile = { x: Math.floor((wx - d.gx) / T), y: Math.floor((wy - d.gy) / T) };
        if (!d.tile || tile.x !== d.tile.x || tile.y !== d.tile.y) {
          d.tile = tile;
          tick(2);
        }
      }
      return true;
    }
    if (this.doorDrag) {
      const d = this.doorDrag;
      if (!d.moved && Math.hypot(wx - d.wx, wy - d.wy) * this.host.scene.cameras.main.zoom > 8) {
        d.moved = true;
        if (d.id) this.hideOpening(d.type, d.id, true);
        tick(6);
      }
      if (d.moved) this.aimDoor(wx - d.gx, wy - d.gy);
      return true;
    }
    if (this.roomGesture) {
      this.roomGestureMove(wx, wy);
      return true;
    }
    if (this.painting && this.fillTap) return true;
    if (this.painting && st.tool === 'finish' && st.finishMode === 'around') {
      this.aroundAt(tx, ty);
      return true;
    }
    if (this.painting && (st.tool === 'wall' || st.tool === 'floor' || st.tool === 'finish' || st.tool === 'erase')) {
      this.strokeMove(tx, ty, wx, wy);
      return true;
    }
    if (this.roomDrag && st.tool === 'room') {
      const d = this.roomDrag;
      const f = this.host.facility();
      // The finger's corner snaps to walls (lined up or shared) and to equal gaps.
      const s = f ? snapRoom(f, { x0: d.x0, y0: d.y0, x1: tx, y1: ty }, { at: fingerAt(wx, wy) }) : null;
      const nx = s ? s.rect.x1 : tx;
      const ny = s ? s.rect.y1 : ty;
      const tilesTravelled = Math.abs(tx - d.rx) + Math.abs(ty - d.ry);
      const pixelsTravelled = Math.hypot(wx - this.pressedPt.x, wy - this.pressedPt.y) * this.host.scene.cameras.main.zoom;
      if (!d.moved && (tilesTravelled >= 2 || (st.room?.wall !== undefined && tilesTravelled === 1 && pixelsTravelled > 8))) {
        d.moved = true;
        tick(6);
      }
      if (nx !== d.x1 || ny !== d.y1) {
        d.x1 = nx;
        d.y1 = ny;
        if (d.moved) tick(2); // a light click for every tile the room grows
      }
      if (s && d.moved) this.showAssist(s.guides, s.gaps, s.snapped, `${nx},${ny}`);
      return true;
    }

    if (this.dragging) {
      const d = this.dragging;
      d.wx = wx;
      d.wy = wy;
      // Land on the tile nearest to where the piece is held (not where the finger's tile is), pulled
      // into line with nearby pieces, its room's walls or the room's middle when within a tile.
      d.x = Math.round((wx - d.gx) / T);
      d.y = Math.round((wy - d.gy) / T);
      const f = this.host.facility();
      const o = f?.objects.find((x) => x.id === d.id);
      if (f && o) {
        // The held position between tiles, so the pull to a line is gentle (assist.ts MAGNET).
        const sp = snapPiece(f, { x: (wx - d.gx) / T, y: (wy - d.gy) / T, w: o.w, h: o.h }, o.id);
        const mount = o.sprite === CAMERA_SPRITE ? this.cameraMount(wx,wy) : null;
        d.x = mount?.x ?? sp.x;
        d.y = mount?.y ?? sp.y;
        if (o.sprite === CAMERA_SPRITE) d.cameraFace = mount?.variant ?? 0;
        // A ready-made map's piece moved out of place clicks back into it when brought near (a wall
        // facade back into its wall, exactly). From its place it can still be nudged a tile or two.
        const home = packHome(o.id, o.sprite);
        if (home && (d.x0 !== home.x || d.y0 !== home.y) && Math.abs(d.x - home.x) <= 2 && Math.abs(d.y - home.y) <= 2 && (d.x !== home.x || d.y !== home.y)) {
          d.x = home.x;
          d.y = home.y;
        }
        this.showAssist(sp.guides, [], sp.snapped, `${sp.x},${sp.y}`);
      }
      if (!d.moved && Math.hypot(wx - d.gx - d.x0 * T, wy - d.gy - d.y0 * T) > 3) {
        d.moved = true;
        this.host.setHidden(d.id, true);
      }
      return true;
    }
    return false;
  }

  /** A finger is drawing, painting or dragging something on the map right now. */
  get busy(): boolean {
    // Painting and aiming start on the press: they count once the finger has travelled (a tap
    // never makes the toolbar flinch).
    const travelled = Math.hypot(this.finger.x - this.pressedPt.x, this.finger.y - this.pressedPt.y) * this.host.scene.cameras.main.zoom > 8;
    return !!(this.dragging?.moved || this.roomDrag?.moved || ((this.painting || this.aiming) && travelled) || this.roomGesture?.moved || this.doorDrag?.moved || this.charDrag?.moved);
  }

  /** The dragged piece's screen-edge scroll: how far the camera should drift this frame. */
  edgeScroll(px: number, py: number, w: number, h: number, top = 0): { dx: number; dy: number } {
    const busy = this.busy;
    const m = Math.max(44, Math.min(72, Math.min(w, h) * 0.12));
    const direction = (v: number, min: number, max: number) => (v < min + m ? -1 : v > max - m ? 1 : 0);
    const x = busy ? direction(px, 0, w) : 0;
    const y = busy ? direction(py, top, h) : 0;
    const step = 0.22 * Math.min(this.host.scene.game.loop.delta, 50) / (Math.hypot(x, y) || 1);
    return { dx: x * step, dy: y * step };
  }

  /** Pointer released without a pan. Returns true when the editor handled it as a click. */
  up(wx: number, wy: number): boolean {
    if (!this.active) return false;
    const st = useEditor.getState();
    const tx = Math.floor(wx / T);
    const ty = Math.floor(wy / T);
    this.aiming = false;
    if (this.charDrag) {
      const d = this.charDrag;
      this.charDrag = null;
      if (!d.moved || !d.tile) return true; // a tap: their picture opens their sheet
      this.swallow = { id: d.id, t: performance.now() };
      const tile = d.tile;
      const why = standProblem(this.host.facility(), tile.x, tile.y);
      if (why) {
        this.host.setCharHidden?.(d.id, false);
        useStore.getState().toast(why, 'error');
        tick(30);
        return true;
      }
      this.charSettle = { id: d.id, tile, t: performance.now() };
      void useStore
        .getState()
        .run({ type: 'teleport', id: d.id, tile, quiet: true })
        .then((r) => {
          // Shown in their new spot once the simulation has them there (or back where they were).
          window.setTimeout(() => {
            if (this.charSettle?.id === d.id) this.charSettle = null;
            this.host.setCharHidden?.(d.id, false);
          }, r.ok ? 120 : 0);
          tick(r.ok ? 12 : 30);
        });
      return true;
    }
    if (this.doorDrag) {
      const d = this.doorDrag;
      this.doorDrag = null;
      if (!d.moved) return true; // a tap on the door: it stays picked (or in hand)
      const f = this.host.facility();
      const noun = d.type === 'door' ? 'door' : 'window';
      if (!d.id) {
        // In hand: into the wall it is over, or it stays where it was let go.
        if (!d.spot || !d.ghost || !d.map || !f) {
          this.loose = { x: wx - d.gx, y: wy - d.gy };
          useStore.getState().toast(d.why && this.wallsNear(this.loose.x, this.loose.y).length ? d.why : `Drag the ${noun} onto a wall to put it in`, 'info');
          return true;
        }
        const id = `${noun}-${Date.now().toString(36)}`;
        const at = { x: wx - d.gx, y: wy - d.gy };
        this.loose = null;
        this.addingDoor = true;
        this.doorSettle = { type: d.type, ghost: { ...d.ghost, id }, map: d.map, id, rev: f.rev ?? 0, t: performance.now() };
        const edit: FacilityEdit = d.type === 'door' ? { op: 'addDoor', x: d.spot.x, y: d.spot.y, kind: d.kind as Door['kind'], id } : { op: 'addWindow', x: d.spot.x, y: d.spot.y, kind: d.kind as FacilityWindow['kind'], id };
        void this.send(edit).then((ok) => {
          this.addingDoor = false;
          if (ok) {
            tick(16);
            const ed = useEditor.getState();
            ed.cancel();
            if (d.type === 'door') ed.selectDoor(id);
            else ed.selectWindow(id);
            if (!doorTipShown) {
              doorTipShown = true;
              useStore.getState().toast(`Drag the ${noun} to any wall to move it`, 'info');
            }
          } else {
            this.doorSettle = null;
            this.loose = at;
          }
        });
        return true;
      }
      if (d.home) {
        this.hideOpening(d.type, d.id, false);
        return true;
      }
      if (!d.spot || !d.ghost || !d.map || !f) {
        // Off the walls: it goes back where it was.
        this.hideOpening(d.type, d.id, false);
        useStore.getState().toast(d.why ?? `${noun === 'door' ? 'Doors' : 'Windows'} go in walls: drag it onto a wall`, 'error');
        tick(30);
        return true;
      }
      this.doorSettle = { type: d.type, ghost: d.ghost, map: d.map, id: d.id, rev: f.rev ?? 0, t: performance.now() };
      const id = d.id;
      const type = d.type;
      void this.send(type === 'door' ? { op: 'moveDoor', id, x: d.spot.x, y: d.spot.y } : { op: 'moveWindow', id, x: d.spot.x, y: d.spot.y }).then((ok) => {
        if (ok) tick(14);
        else {
          this.doorSettle = null;
          this.hideOpening(type, id, false);
        }
      });
      return true;
    }
    if (this.roomGesture) {
      const e = this.roomGesture;
      this.roomGesture = null;
      if (e.moved) {
        this.commitRoomGesture(e);
        return true;
      }
      // Not moved: a tap, handled as any other below (a piece, another room, or outside).
    }
    if (this.painting && this.fillTap) {
      const a = this.fillTap;
      this.fillTap = null;
      this.painting = false;
      this.stroke = [];
      this.hold = null;
      this.fillRoom(a.tx, a.ty);
      return true;
    }
    if (this.painting) {
      if (this.rect) this.strokeMove(tx, ty, wx, wy);
      this.painting = false;
      this.commitStroke();
      this.ringRoom = null;
      this.clearAssist();
      this.hold = null;
      this.rect = null;
      this.strokeAt = null;
      this.rectLabel?.setVisible(false);
      return true;
    }
    if (this.roomDrag && st.tool === 'room') {
      // Use the release position even if the last pointermove was coalesced on touch screens.
      this.move(wx, wy);
      const moved = this.roomDrag.moved;
      this.clearAssist();
      const line = moved ? this.wallLine() : null;
      const rect = this.roomRect();
      this.roomDrag = null;
      // What was drawn stays drawn until the map shows it (no blank moment while it is built).
      const f = this.host.facility();
      if (moved && f && (line || (rect && !this.roomProblem(f, rect)))) this.roomSettle = { rect: line ? null : rect, cells: line, rev: f.rev ?? 0, t: performance.now() };
      if (!moved) {
        // The wall tool: a tap gives a room (or a wall) this wall type, or puts one wall down.
        if (st.room?.wall !== undefined) void this.wallTap(wx, wy);
        // A tap is not a room: say how to draw one.
        else useStore.getState().toast('Drag from one corner to the other to draw a room', 'info');
      } else if (line) void this.buildWall(line);
      else if (rect) void this.buildRoom(rect);
      return true;
    }
    if (this.dragging) {
      const d = this.dragging;
      this.dragging = null;
      this.clearAssist();
      const f = this.host.facility();
      const o = f?.objects.find((x) => x.id === d.id);
      const changed = !!o && (o.x !== d.x || o.y !== d.y || (d.cameraFace ?? o.variant) !== o.variant);
      if (!o || !changed || !d.moved) {
        this.host.setHidden(d.id, false);
        return true;
      }
      if (placementProblem(f!, { ...o, variant: d.cameraFace ?? o.variant, x: d.x, y: d.y }, o.id)) {
        // Not allowed there: glide back home.
        this.pending = { id: d.id, x: d.x0, y: d.y0, t: -1 };
        return true;
      }
      // Keep drawing it where it was dropped until the map catches up.
      this.pending = { id: d.id, x: d.x, y: d.y, t: performance.now() };
      void this.send({ op: 'move', id: d.id, x: d.x, y: d.y, cameraFace:d.cameraFace }).then((ok) => {
        if (!ok && this.pending?.id === d.id) this.pending = { id: d.id, x: d.x0, y: d.y0, t: -1 };
      });
      return true;
    }
    if (st.tool === 'place' && st.character) {
      void this.placeCharacter(tx, ty);
      return true;
    }
    if (st.tool === 'place' && st.item) {
      const it = st.item;
      const mount = it.sprite === CAMERA_SPRITE ? this.cameraMount(wx,wy) : null;
      const p = mount ?? this.snappedPlace(wx, wy, it.w, it.h);
      const id = `obj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      void this.send({ op: 'add', object: { id, type: it.type, x: p.x, y: p.y, w: it.w, h: it.h, variant: mount?.variant ?? it.variant, sprite: it.sprite, label: it.licensed || it.type === 'fx' || it.type === 'grounds' ? it.name : undefined, ...(it.blocking !== undefined ? { blocking: it.blocking } : {}) } }).then((ok) => {
        // Put down and picked (glowing), so it can be dragged, flipped or copied again straight away.
        if (ok) useEditor.getState().hold(id);
      });
      return true;
    }
    if ((st.tool === 'door' || st.tool === 'window') && this.loose && !this.wallsNear(wx, wy).length) {
      // A door or window in hand, and a tap away from the walls: it comes to the finger.
      this.loose = { x: wx, y: wy };
      tick(4);
      return true;
    }
    if (st.tool === 'door' || st.tool === 'door-move' || st.tool === 'window' || st.tool === 'window-move') {
      // A tap on a wall: the door or window goes straight in there.
      void this.placeDoor(wx, wy);
      return true;
    }
    // Select: a tap on a piece opens its settings; anywhere else goes on to the room or person.
    // With building locked (the burger menu), furniture ignores taps.
    if (!st.unlocked) return false;
    // Doors: the door tile, or the wall face just above a door in a back wall.
    const f0 = this.host.facility();
    const door = this.doorAt(wx, wy);
    if (door) {
      if (st.doorId !== door.id) tick(8);
      st.selectDoor(door.id);
      useStore.getState().select(null);
      if (!doorTipShown) {
        doorTipShown = true;
        useStore.getState().toast('Drag the door to any wall to move it', 'info');
      }
      return true;
    }
    if (st.doorId) st.selectDoor(null);
    const win = this.windowAt(wx, wy);
    if (win) {
      if (st.windowId !== win.id) tick(8);
      st.selectWindow(win.id);
      useStore.getState().select(null);
      if (!doorTipShown) {
        doorTipShown = true;
        useStore.getState().toast('Drag the window to any wall to move it', 'info');
      }
      return true;
    }
    if (st.windowId) st.selectWindow(null);
    // Standing pieces first; with nothing standing there, flat ones (courts, pads, roofs, rugs).
    const o = this.objectAt(wx, wy, true) ?? this.objectAt(wx, wy);
    if (o) {
      st.select(o.id);
      (this.host.scene as unknown as { reveal?: (x: number, y: number) => void }).reveal?.((o.x + o.w / 2) * T, (o.y + o.h / 2) * T);
      useStore.getState().select(null);
      return true;
    }
    // A room (its floor or its walls): picked, to move or resize it. Anywhere on a placed layout
    // picks the layout (by its biggest room), to move as one block.
    const inLayout = f0 ? layoutAt(f0, tx, ty) : undefined;
    const room = f0 ? (inLayout ? roomOfLayout(f0, inLayout) ?? null : walledRoomAt(f0, tx, ty)) : null;
    if (room) {
      if (st.roomEdit !== room.id) {
        st.editRoom(room.id);
        useStore.getState().select(null);
        tick(10);
        if (inLayout) useStore.getState().toast(`${inLayout.name}: drag it to move it`, 'info');
        else if (!roomTipShown) {
          roomTipShown = true;
          useStore.getState().toast('Drag the room to move it, or a handle to resize it', 'info');
        }
      }
      return true;
    }
    if (st.roomEdit) st.editRoom(null);
    if (st.selectedId) st.select(null);
    return false;
  }

  /** A handle of a room's outline under this point (corners and middles of its walls), or null. */
  private handleAt(O: Rect, wx: number, wy: number): string | null {
    const z = this.host.scene.cameras.main.zoom;
    const reach = Math.max(0.85 * T, 26 / z);
    let best: string | null = null;
    let bestD = reach;
    for (const h of roomHandles(O)) {
      const d = Math.hypot(wx - h.x, wy - h.y);
      if (d < bestD) {
        best = h.k;
        bestD = d;
      }
    }
    return best;
  }

  private roomGestureMove(wx: number, wy: number): void {
    const e = this.roomGesture!;
    const z = this.host.scene.cameras.main.zoom;
    if (!e.moved && Math.hypot(wx - e.wx, wy - e.wy) * z > 8) {
      e.moved = true;
      tick(6);
    }
    if (!e.moved) return;
    const ddx = Math.round((wx - e.wx) / T);
    const ddy = Math.round((wy - e.wy) / T);
    const O = e.O;
    let R: Rect;
    if (e.mode === 'move') R = { ...O, x: O.x + ddx, y: O.y + ddy };
    else {
      let l = O.x;
      let r = O.x + O.w - 1;
      let t = O.y;
      let b = O.y + O.h - 1;
      if (e.handle.includes('w')) l = Math.min(l + ddx, r - 2);
      if (e.handle.includes('e')) r = Math.max(r + ddx, l + 2);
      if (e.handle.includes('n')) t = Math.min(t + ddy, b - 2);
      if (e.handle.includes('s')) b = Math.max(b + ddy, t + 2);
      R = { x: l, y: t, w: r - l + 1, h: b - t + 1 };
    }
    // Keep it on the map: the outline stops at the edge rather than turning red.
    const fl = this.host.facility()?.floors[0];
    if (fl && e.mode === 'move') {
      R.x = Math.max(1, Math.min(R.x, fl.width - 1 - R.w));
      R.y = Math.max(1, Math.min(R.y, fl.height - 1 - R.h));
    }
    const key = `${R.x},${R.y},${R.w},${R.h}`;
    if (key === e.key) return;
    e.key = key;
    e.rect = R;
    tick(2);
    e.why = this.roomGestureProblem(e);
  }

  /** The edit a room gesture would make, or null when it would change nothing. */
  private roomGestureEdit(e: NonNullable<MapEditor['roomGesture']>): FacilityEdit | null {
    const R = e.rect;
    const O = e.O;
    if (R.x === O.x && R.y === O.y && R.w === O.w && R.h === O.h) return null;
    const f = this.host.facility();
    const block = f ? layoutOfRoom(f, e.id) : undefined;
    if (block) return { op: 'moveLayout', id: block.id, dx: R.x - O.x, dy: R.y - O.y };
    return e.mode === 'move' ? { op: 'moveRoom', id: e.id, dx: R.x - O.x, dy: R.y - O.y } : { op: 'resizeRoom', id: e.id, ...R };
  }

  /** Why the room can't go there (the simulation's own rules), or null. */
  private roomGestureProblem(e: NonNullable<MapEditor['roomGesture']>): string | null {
    const f = this.host.facility();
    const edit = this.roomGestureEdit(e);
    if (!f || !edit) return null;
    try {
      applyFacilityEdit(f, edit);
      return null;
    } catch (err) {
      return (err as Error).message;
    }
  }

  private commitRoomGesture(e: NonNullable<MapEditor['roomGesture']>): void {
    for (const img of this.roomGhosts.values()) img.setVisible(false);
    const edit = this.roomGestureEdit(e);
    if (!edit) return;
    if (e.why) {
      // It glides back: say why it could not go there.
      useStore.getState().toast(e.why, 'error');
      tick(30);
      return;
    }
    void this.send(edit).then((ok) => ok && tick(14));
  }

  /**
   * The picked room: an LED outline with handles at its corners and the middles of its walls. While it
   * is moved, the room as it would be (its floors, walls, doors, windows and furniture) follows the
   * finger; while it is resized, its new walls. Red, with the reason, where it can't go.
   */
  private drawRoomEdit(f: Facility, g: Phaser.GameObjects.Graphics): void {
    const st = useEditor.getState();
    const room = st.roomEdit ? f.rooms.find((r) => r.id === st.roomEdit) : null;
    const e = this.roomGesture?.moved ? this.roomGesture : null;
    const used = new Set<string>();
    if (!room) {
      this.roomEditLabel?.setVisible(false);
      for (const img of this.roomGhosts.values()) img.setVisible(false);
      if (st.roomEdit) st.editRoom(null);
      return;
    }
    const block = layoutOfRoom(f, room.id);
    const O = block ? { x: block.x, y: block.y, w: block.w, h: block.h } : outerOf(room);
    const R = e?.rect ?? O;
    const why = e?.why ?? null;
    const col = why ? BAD : 0x62a8ff;
    const z = this.host.scene.cameras.main.zoom;
    const X = R.x * T;
    const Y = R.y * T;
    const W = R.w * T;
    const H = R.h * T;
    const fl = f.floors[0];
    if (e?.mode === 'move') {
      // The room as it would be, following the finger.
      const dx = R.x - O.x;
      const dy = R.y - O.y;
      // (A layout's block: one dark slab under its pieces, cheap to draw every frame on a phone.)
      if (block) g.fillStyle(why ? 0x7a3434 : 0x1c1a22, 0.92).fillRect((O.x + dx) * T, (O.y + dy) * T, O.w * T, O.h * T);
      else for (let y = O.y; y < O.y + O.h; y++)
        for (let x = O.x; x < O.x + O.w; x++) {
          const i = y * fl.width + x;
          const t = fl.tiles[i];
          const fin = fl.finish?.[i] ?? '';
          // A layout's block: nothing where it is bare ground, its painted floor dark (the pieces
          // follow as pictures).
          if (block && t === TILE.FLOOR && fl.areas[i] === OPEN_GROUND && (!fin || fin === 'void')) continue;
          const painted = /^(bd|ops|oh)-floor-/.test(fin) || isPaintedRock(fl, i);
          const c = painted ? 0x1c1a22 : t === TILE.FLOOR || t === TILE.HALL ? tileColour(fin, x, y) : t === TILE.GLASS ? 0x6fb7d6 : t === TILE.DOOR ? 0xc99a4a : 0x3a3f4c;
          g.fillStyle(why ? 0x7a3434 : c, 0.92).fillRect((x + dx) * T, (y + dy) * T, T, T);
        }
      for (const o of f.objects) {
        if (block ? !(o.x >= O.x && o.y >= O.y && o.x + o.w <= O.x + O.w && o.y + o.h <= O.y + O.h) : o.roomId !== room.id) continue;
        const { art, key } = this.art(o);
        let img = this.roomGhosts.get(o.id);
        if (!img) {
          img = this.host.scene.add.image(0, 0, key).setOrigin(0, 0);
          this.roomGhosts.set(o.id, img);
        }
        const k = art.scale ?? 1;
        img.setTexture(key).setScale(k).setFlipX(!!o.flip).setPosition((o.x + dx) * T - art.ox * k, (o.y + dy) * T - art.oy * k).setDepth(4151 + (o.y + o.h) / 1000).setAlpha(0.95).setTint(why ? 0xffb0a8 : 0xffffff).setVisible(true);
        used.add(o.id);
      }
    } else if (e) {
      // The new walls.
      g.fillStyle(col, 0.1).fillRect(X, Y, W, H);
      g.fillStyle(col, 0.3).fillRect(X, Y, W, T).fillRect(X, Y + H - T, W, T).fillRect(X, Y + T, T, H - 2 * T).fillRect(X + W - T, Y + T, T, H - 2 * T);
    }
    for (const [id, img] of this.roomGhosts) if (!used.has(id)) img.setVisible(false);
    // The outline, with a glow, and the handles.
    for (const [lw, a] of [
      [6, 0.12],
      [3, 0.3],
      [1, 0.95],
    ] as const)
      g.lineStyle(lw / z * 2, col, a).strokeRect(X, Y, W, H);
    const hs = 9 / z;
    for (const h of block ? [] : roomHandles(R)) {
      const held = e?.mode === 'resize' && e.handle === h.k;
      g.fillStyle(held ? col : 0xf2feff, 1).fillRect(h.x - hs / 2, h.y - hs / 2, hs, hs);
      g.lineStyle(1.5 / z, col, 1).strokeRect(h.x - hs / 2, h.y - hs / 2, hs, hs);
    }
    const label = why ?? (block ? (e ? `${block.name.toUpperCase()}` : `${block.name.toUpperCase()}  ·  DRAG TO MOVE`) : e ? `${R.w - 2} × ${R.h - 2}` : `${room.name.toUpperCase()}  ${room.bounds.w} × ${room.bounds.h}`);
    if (!this.roomEditLabel) this.roomEditLabel = this.host.scene.add.text(0, 0, '', { fontFamily: '"IBM Plex Mono", monospace', fontSize: '12px', color: '#e8f2ff', backgroundColor: '#0a1218', padding: { x: 5, y: 3 } }).setOrigin(0.5, 1).setDepth(4160).setResolution(3);
    this.roomEditLabel.setText(label).setColor(why ? '#ffb0a8' : '#e8f2ff').setPosition(X + W / 2, Y - 8 / z).setScale(1 / z).setVisible(true);
  }

  /** The rectangle being drawn: from the pressed corner to the finger, or the template's own size round a tap. */
  private roomRect(): { x: number; y: number; w: number; h: number } | null {
    const st = useEditor.getState();
    if (!st.room) return null;
    const d = this.roomDrag;
    if (!d) return null;
    const r = { x: Math.min(d.x0,d.x1), y: Math.min(d.y0,d.y1), w: Math.abs(d.x1-d.x0)+1, h: Math.abs(d.y1-d.y0)+1 };
    // Never past the map's edge: the outline stops there instead of turning red.
    const fl = this.host.facility()?.floors[0];
    if (fl) {
      r.w = Math.min(r.w, fl.width - 2, 120);
      r.h = Math.min(r.h, fl.height - 2, 120);
      r.x = Math.max(1, Math.min(r.x, fl.width - 1 - r.w));
      r.y = Math.max(1, Math.min(r.y, fl.height - 1 - r.h));
    }
    return r;
  }

  /** Why the room can't go there (checked with the simulation's own rules), or null. */
  private roomProblem(f: Facility, rect: { x: number; y: number; w: number; h: number }): string | null {
    const st = useEditor.getState();
    const key = `${f.rev}:${st.room?.id}:${rect.x},${rect.y},${rect.w},${rect.h}`;
    if (this.roomCheck.key === key) return this.roomCheck.why;
    let why: string | null = null;
    try {
      applyFacilityEdit(f, { op: 'buildRoom', template: st.room!.id, ...rect, manualWalls: true, furnish: false, finish: st.room!.finish });
    } catch (err) {
      why = (err as Error).message;
    }
    this.roomCheck = { key, why };
    return why;
  }

  private async buildRoom(rect: { x: number; y: number; w: number; h: number }): Promise<void> {
    const st = useEditor.getState();
    const f = this.host.facility();
    if (!st.room || !f) return;
    const why = this.roomProblem(f, rect);
    if (why) {
      // The outline was red while drawing; on letting go, say why nothing was built.
      useStore.getState().toast(why, 'error');
      tick(30);
      return;
    }
    await this.sendRoom(rect, st.room.id, st.room.finish, st.room.wall);
  }

  /**
   * The wall tool's drag as a straight wall: one row (or column) from the pressed tile, while the
   * drag stays within a tile or so of that line. Dragged out both ways it is a room (null here).
   */
  private wallLine(): { x: number; y: number }[] | null {
    const st = useEditor.getState();
    const d = this.roomDrag;
    if (!d || st.room?.wall === undefined) return null;
    const r = this.roomRect();
    if (!r || (r.w >= 3 && r.h >= 3)) return null;
    const cells: { x: number; y: number }[] = [];
    if (Math.abs(d.x1 - d.x0) >= Math.abs(d.y1 - d.y0)) for (let x = r.x; x < r.x + r.w; x++) cells.push({ x, y: d.y0 });
    else for (let y = r.y; y < r.y + r.h; y++) cells.push({ x: d.x0, y });
    return cells;
  }

  /** A straight wall of the chosen type (tiles already walls, or in the way, are left as they are). */
  private async buildWall(cells: { x: number; y: number }[]): Promise<void> {
    const st = useEditor.getState();
    const f = this.host.facility();
    if (!f || !st.room) return;
    const ok = cells.filter((c) => !wallCellProblem(f, c.x, c.y));
    if (!ok.length) {
      this.roomSettle = null;
      useStore.getState().toast(wallCellProblem(f, cells[0].x, cells[0].y) ?? 'Nothing to build there', 'error');
      tick(30);
      return;
    }
    if (await this.send({ op: 'setTiles', cells: ok, tile: 'wall', style: st.room.wall })) tick(18);
    else this.roomSettle = null;
  }

  /**
   * A tap with a wall type in hand: on a room (its floor or walls) that room gets these walls; on a
   * wall standing on its own, that whole run of wall does; on open ground, one wall goes down.
   */
  private async wallTap(wx: number, wy: number): Promise<void> {
    const tx = Math.floor(wx / T);
    const ty = Math.floor(wy / T);
    const st = useEditor.getState();
    const f = this.host.facility();
    const style = st.room?.wall;
    if (!f || style === undefined || !st.room) return;
    const fl = f.floors[0];
    if (tx < 0 || ty < 0 || tx >= fl.width || ty >= fl.height) return;
    const name = st.room.name;
    const room = materialRoomAt(f, wx, wy) ?? walledRoomAt(f, tx, ty);
    if (room) {
      if ((room.wall ?? 'panel') === style) {
        useStore.getState().toast(`${room.name} has ${name} walls already`, 'info');
        return;
      }
      if (await this.send({ op: 'setRoom', id: room.id, patch: { wall: style === 'panel' ? null : style } })) {
        useStore.getState().toast(`${room.name}: ${name} walls`, 'info');
        tick(14);
      }
      return;
    }
    if (fl.tiles[ty * fl.width + tx] === TILE.WALL) {
      const run = wallRun(f, tx, ty);
      const cells = run.filter((c) => (fl.walls?.[c.y * fl.width + c.x] || 'panel') !== style).map((c) => ({ ...c, style }));
      if (!cells.length) {
        useStore.getState().toast(`That wall is ${name} already`, 'info');
        return;
      }
      if (await this.send({ op: 'styleWalls', cells })) tick(14);
      return;
    }
    const why = wallCellProblem(f, tx, ty);
    if (why) {
      useStore.getState().toast(why, 'error');
      return;
    }
    if (await this.send({ op: 'setTiles', cells: [{ x: tx, y: ty }], tile: 'wall', style })) tick(12);
  }

  /**
   * A room from an outline: finished walls all round and the room's default floor inside (no door:
   * add one from Doors & windows). The tool stays ready, so the next drag draws the next room.
   */
  private async sendRoom(rect: { x: number; y: number; w: number; h: number }, template = 'empty', finish?: string, wall?: string): Promise<boolean> {
    const r = await useStore.getState().run({ type: 'editFacility', edit: { op: 'buildRoom', template, ...rect, manualWalls: true, furnish: false, finish, ...(wall ? { wall } : {}) } });
    if (!r.ok) {
      this.roomSettle = null;
      return false;
    }
    tick(18);
    useEditor.getState().setHint('');
    return true;
  }

  /** Add a door where the wall was tapped; when moving one, then take the old one out. */
  /**
   * The door tool: the door style in hand goes into the wall at the finger (or the wall nearest it),
   * then it is picked so it can be dragged or changed. Moving a door: it goes to that wall instead.
   */
  private async placeDoor(wx: number, wy: number): Promise<void> {
    const st = useEditor.getState();
    const f = this.host.facility();
    if (!f) return;
    // A door or a window, in hand (Library) or being moved (its settings' Move).
    const type: Opening = st.tool === 'window' || st.tool === 'window-move' ? 'window' : 'door';
    const noun = type;
    const old = st.tool === 'door-move' ? f.doors.find((d) => d.id === st.doorId) : st.tool === 'window-move' ? (f.windows ?? []).find((w) => w.id === st.windowId) : undefined;
    const id = old?.id ?? `${noun}-${Date.now().toString(36)}`;
    const edit = (x: number, y: number): FacilityEdit =>
      type === 'door'
        ? old
          ? { op: 'moveDoor', id, x, y }
          : { op: 'addDoor', x, y, kind: (st.doorKind ?? 'standard') as Door['kind'], id }
        : old
          ? { op: 'moveWindow', id, x, y }
          : { op: 'addWindow', x, y, kind: (st.windowKind ?? 'lab-window') as FacilityWindow['kind'], id };
    let spot: { x: number; y: number } | null = null;
    let why: string | null = null;
    for (const c of this.wallsNear(wx, wy)) {
      if (old?.tiles.some((t) => t.x === c.x && t.y === c.y)) continue;
      try {
        applyFacilityEdit(f, edit(c.x, c.y));
        spot = c;
        break;
      } catch (err) {
        why ??= (err as Error).message;
      }
    }
    if (!spot) {
      useStore.getState().toast(why ?? `${noun === 'door' ? 'Doors' : 'Windows'} go in walls: tap a wall`, 'error');
      tick(30);
      return;
    }
    // In hand: it goes into the wall tapped (it leaves the middle of the view at once).
    const held = this.loose;
    if (!old) {
      this.loose = null;
      this.addingDoor = true;
    }
    const ok = await this.send(edit(spot.x, spot.y));
    this.addingDoor = false;
    if (!ok) {
      if (held) this.loose = held;
      return;
    }
    tick(16);
    const ed = useEditor.getState();
    ed.cancel();
    if (type === 'door') ed.selectDoor(id);
    else ed.selectWindow(id);
    if (!doorTipShown) {
      doorTipShown = true;
      useStore.getState().toast(`Drag the ${noun} to any wall to move it`, 'info');
    }
  }

  /**
   * Wall tiles near the finger, nearest first: the tile under it, the wall whose face it is on (a
   * back wall's face hangs below its tile), then the ones round it.
   */
  private cameraMount(wx:number, wy:number) {
    const fl=this.host.facility()?.floors[0];
    if (!fl) return null;
    for (const wall of this.wallsNear(wx,wy)) {
      const sx=wx/T-wall.x-.5, sy=wy/T-wall.y-.5;
      const score=(face:number) => CAMERA_FACES[face][0]*sx + CAMERA_FACES[face][1]*sy;
      const interior = (face: number) => {
        const [dx, dy] = CAMERA_FACES[face];
        return Number(fl.areas[(wall.y + dy) * fl.width + wall.x + dx] !== OPEN_GROUND);
      };
      const faces = cameraFaces(fl,wall.x,wall.y).sort((a,b) => score(b) - score(a) || interior(b) - interior(a));
      if (faces.length) return {...wall,variant:faces[0]};
    }
    return null;
  }

  private wallsNear(wx: number, wy: number): { x: number; y: number }[] {
    const f = this.host.facility();
    if (!f) return [];
    const fl = f.floors[0];
    const tx = Math.floor(wx / T);
    const ty = Math.floor(wy / T);
    const wall = (x: number, y: number) => x >= 0 && y >= 0 && x < fl.width && y < fl.height && fl.tiles[y * fl.width + x] === TILE.WALL;
    const first = [
      { x: tx, y: ty },
      { x: tx, y: ty - 1 },
    ];
    const ring: { x: number; y: number; d: number }[] = [];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const x = tx + dx;
        const y = ty + dy;
        if (dx === 0 && dy === -1) continue;
        const d = Math.hypot((x + 0.5) * T - wx, (y + 0.5) * T - wy);
        // Only walls right next to the finger (a side wall's face reaches a little into the floor).
        if (d <= 1.05 * T) ring.push({ x, y, d });
      }
    ring.sort((a, b) => a.d - b.d);
    return [...first, ...ring].filter((c) => wall(c.x, c.y));
  }

  /** Where a door on the map shows (its look), worked out once per map change. */
  private lookOf(f: Facility, d: OpeningRec): DoorLook {
    if (this.looks.f !== f) this.looks = { f, m: new Map() };
    let l = this.looks.m.get(d.id);
    if (!l) this.looks.m.set(d.id, (l = doorLook(f, d)));
    return l;
  }

  /** Show or hide a door's or window's own picture (while the editor draws it under the finger). */
  private hideOpening(type: Opening, id: string, hidden: boolean): void {
    if (type === 'door') this.host.setDoorHidden?.(id, hidden);
    else this.host.setWindowHidden?.(id, hidden);
  }

  /** The window under the finger (its picture, on whichever faces of the wall it shows), or null. */
  private windowAt(wx: number, wy: number): FacilityWindow | null {
    const f = this.host.facility();
    if (!f) return null;
    const pad = Math.max(1, 8 / this.host.scene.cameras.main.zoom);
    let best: FacilityWindow | null = null;
    let bd = Infinity;
    for (const w of f.windows ?? []) {
      const r = this.lookOf(f, w);
      if (wx < r.x - pad || wy < r.y - pad || wx > r.x + r.w + pad || wy > r.y + r.h + pad) continue;
      const dd = Math.hypot(wx - (r.x + r.w / 2), wy - (r.y + r.h / 2));
      if (dd < bd) {
        bd = dd;
        best = w;
      }
    }
    return best;
  }

  /** What is in hand, square-on round its middle (world pixels). */
  private looseRect(type: Opening, kind: string): { x: number; y: number; w: number; h: number } {
    const art = squareArt(type, kind);
    const w = art.base.width * (art.scale ?? 1);
    const h = art.base.height * (art.scale ?? 1);
    const c = this.loose ?? { x: 0, y: 0 };
    return { x: c.x - w / 2, y: c.y - h / 2, w, h };
  }

  /** The door under the finger (its picture, on whichever faces of the wall it shows), or null. */
  private doorAt(wx: number, wy: number): Door | null {
    const f = this.host.facility();
    if (!f) return null;
    const pad = Math.max(1, 8 / this.host.scene.cameras.main.zoom);
    let best: Door | null = null;
    let bd = Infinity;
    for (const d of f.doors) {
      const r = this.lookOf(f, d);
      if (wx < r.x - pad || wy < r.y - pad || wx > r.x + r.w + pad || wy > r.y + r.h + pad) continue;
      const dd = Math.hypot(wx - (r.x + r.w / 2), wy - (r.y + r.h / 2));
      if (dd < bd) {
        bd = dd;
        best = d;
      }
    }
    return best;
  }

  /**
   * While dragging a door (cx, cy: its middle): the wall it would go in, checked with the map's own
   * rules, and the door as it would be there. Snaps from one wall to the next as it goes.
   */
  private aimDoor(cx: number, cy: number): void {
    const d = this.doorDrag;
    const f = this.host.facility();
    if (!d || !f) return;
    const door: OpeningRec | null | undefined = d.id ? (d.type === 'door' ? f.doors : (f.windows ?? [])).find((x) => x.id === d.id) : null;
    if (d.id && !door) return;
    // A placed door over its own place: letting go leaves it there.
    const r = door ? this.lookOf(f, door) : null;
    const home = !!r && cx >= r.x && cy >= r.y && cx < r.x + r.w && cy < r.y + r.h;
    const cands = home ? [] : this.wallsNear(cx, cy);
    const key = home ? 'home' : cands.map((c) => `${c.x},${c.y}`).join('|');
    if (key === d.key) return;
    const had = d.spot;
    d.key = key;
    d.home = home;
    d.spot = null;
    d.ghost = null;
    d.map = null;
    d.why = null;
    if (home) return;
    for (const c of cands) {
      try {
        const edit: FacilityEdit =
          d.type === 'door'
            ? door
              ? { op: 'moveDoor', id: door.id, x: c.x, y: c.y }
              : { op: 'addDoor', x: c.x, y: c.y, kind: d.kind as Door['kind'], id: GHOST_DOOR }
            : door
              ? { op: 'moveWindow', id: door.id, x: c.x, y: c.y }
              : { op: 'addWindow', x: c.x, y: c.y, kind: d.kind as FacilityWindow['kind'], id: GHOST_DOOR };
        const res = applyFacilityEdit(f, edit);
        d.spot = c;
        d.map = res.facility;
        d.ghost = (d.type === 'door' ? res.facility.doors : (res.facility.windows ?? [])).find((x) => x.id === (door?.id ?? GHOST_DOOR)) ?? null;
        // A click as it snaps into a wall (a lighter one as it slides along it).
        tick(had ? 3 : 8);
        return;
      } catch (err) {
        d.why ??= (err as Error).message;
      }
    }
  }

  /**
   * The doors' editing pictures: the door in hand (square-on, with the furniture's LED glow), the
   * one being dragged (in the view of the wall it snaps into, or square-on under the finger), one
   * settling into its new place, and the LED glow round the picked door.
   */
  private drawDoors(f: Facility, g: Phaser.GameObjects.Graphics): void {
    const st = useEditor.getState();
    const scene = this.host.scene;
    // The picture to draw (with its glow) and where, or nothing.
    let pic: { art: ReturnType<typeof paintDoor>; key: string; x: number; y: number; alpha: number } | null = null;
    let glowFor: { art: ReturnType<typeof paintDoor>; key: string; x: number; y: number } | null = null;
    const atWall = (type: Opening, map: Facility, rec: OpeningRec, alpha: number) => {
      const look = doorLook(map, rec);
      const art = type === 'door' ? paintDoor(rec.kind, look) : paintWindow(rec.kind, look);
      return { art, key: `${type}-pic-${rec.kind}-${look.key}`, x: look.x, y: look.y, alpha };
    };
    const square = (type: Opening, kind: string, cx: number, cy: number, alpha: number) => {
      const art = squareArt(type, kind);
      const k = art.scale ?? 1;
      return { art, key: `${type}-face-${kind}`, x: cx - (art.base.width * k) / 2, y: cy - (art.base.height * k) / 2, alpha };
    };
    const s = this.doorSettle;
    if (s && ((f.rev ?? 0) !== s.rev || performance.now() - s.t > 1500)) {
      this.doorSettle = null;
      this.hideOpening(s.type, s.id, false);
    } else if (s) pic = atWall(s.type, s.map, s.ghost, 1);
    const dd = this.doorDrag;
    const hand = inHand();
    if (dd?.moved) {
      if (dd.ghost && dd.map) pic = atWall(dd.type, dd.map, dd.ghost, 1);
      else if (!dd.home) {
        pic = square(dd.type, dd.kind, this.finger.x - dd.gx, this.finger.y - dd.gy, 0.94);
        // A wall right there that it can't go in: marked red, and why.
        const c = dd.why ? this.wallsNear(this.finger.x - dd.gx, this.finger.y - dd.gy)[0] : null;
        if (c) g.lineStyle(1.5, BAD, 0.95).strokeRect(c.x * T, c.y * T, T, T).fillStyle(BAD, 0.18).fillRect(c.x * T, c.y * T, T, T);
      } else pic = null;
    } else if (hand && this.loose && !s) {
      pic = square(hand.type, hand.kind, this.loose.x, this.loose.y, 1);
    }
    if (pic) {
      if (!scene.textures.exists(pic.key)) scene.textures.addCanvas(pic.key, pic.art.base);
      if (!this.doorGhost) this.doorGhost = scene.add.image(0, 0, pic.key).setOrigin(0, 0).setDepth(4145);
      this.doorGhost.setTexture(pic.key).setScale(pic.art.scale ?? 1).setPosition(pic.x, pic.y).setAlpha(pic.alpha).setVisible(true);
      glowFor = pic;
    } else this.doorGhost?.setVisible(false);
    if (!glowFor && st.tool === 'select' && st.doorId && !dd?.moved) {
      const d = f.doors.find((x) => x.id === st.doorId);
      if (d) {
        const look = this.lookOf(f, d);
        glowFor = { art: paintDoor(d.kind, look), key: `door-pic-${d.kind}-${look.key}`, x: look.x, y: look.y };
      }
    }
    if (!glowFor && st.tool === 'select' && st.windowId && !dd?.moved) {
      const w = (f.windows ?? []).find((x) => x.id === st.windowId);
      if (w) {
        const look = this.lookOf(f, w);
        glowFor = { art: paintWindow(w.kind, look), key: `window-pic-${w.kind}-${look.key}`, x: look.x, y: look.y };
      }
    }
    this.drawDoorGlow(glowFor);
  }

  /**
   * The picked person: the furniture's LED glow traced round them (it follows them as they walk),
   * and while they are dragged, their picture under the finger with the tile their feet would go on
   * (green, or red where they can't stand), then set down there until the simulation has them.
   */
  private drawChars(f: Facility, g: Phaser.GameObjects.Graphics): void {
    const st = useEditor.getState();
    const scene = this.host.scene;
    const d = this.charDrag?.moved ? this.charDrag : null;
    const settle = this.charSettle && performance.now() - this.charSettle.t < 1500 ? this.charSettle : null;
    if (this.charSettle && !settle) this.charSettle = null;
    const id = d?.id ?? settle?.id ?? st.charId;
    const sp = id ? this.host.charSprite?.(id) : null;
    if (!id || !sp) {
      this.charGhost?.setVisible(false);
      this.charLed?.setVisible(false);
      this.charLedFor = '';
      return;
    }
    let x = sp.x;
    let y = sp.y;
    const tile = d?.tile ?? settle?.tile ?? null;
    if (tile) {
      x = (tile.x + 0.5) * T;
      y = (tile.y + 0.5) * T;
    }
    if (d || settle) {
      if (!this.charGhost) this.charGhost = scene.add.image(0, 0, sp.texture.key, sp.frame.name).setDepth(4144);
      this.charGhost.setTexture(sp.texture.key, sp.frame.name).setOrigin(sp.originX, sp.originY).setScale(sp.scaleX, sp.scaleY).setFlipX(sp.flipX).setPosition(x, y).setAlpha(1).setVisible(true);
      if (d && tile) {
        const bad = !!standProblem(f, tile.x, tile.y);
        g.lineStyle(1, bad ? BAD : OK, 0.9).strokeRect(tile.x * T + 0.5, tile.y * T + 0.5, T - 1, T - 1);
        g.fillStyle(bad ? BAD : OK, 0.16).fillRect(tile.x * T, tile.y * T, T, T);
      }
    } else this.charGhost?.setVisible(false);
    const key = `led-char-${sp.texture.key}`;
    if (!scene.textures.exists(key)) {
      const c = frameCanvas(sp, 'f0');
      if (!c) return;
      scene.textures.addCanvas(key, ledOutline(c, sp.scaleX));
    }
    const now = scene.time.now;
    if (this.charLedFor !== id) {
      this.charLedFor = id;
      this.charLedAt = now;
    }
    const age = now - this.charLedAt;
    const pop = age < 220 ? 1 + 0.06 * (1 - age / 220) : 1;
    const a = age < 220 ? 1 : 0.82 + 0.18 * Math.sin(now / 380);
    const fr = sp.texture.get('f0');
    const k = sp.scaleX;
    const pad = LED_PAD * k;
    const w = fr.cutWidth * k + pad * 2;
    const h = fr.cutHeight * k + pad * 2;
    const left = x - fr.cutWidth * k * sp.originX - pad;
    const top = y - fr.cutHeight * k * sp.originY - pad;
    if (!this.charLed) this.charLed = scene.add.image(0, 0, key).setOrigin(0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(4120);
    this.charLed.setTexture(key).setScale(k * pop).setPosition(left + w / 2, top + h / 2).setAlpha(a).setFlipX(sp.flipX).setVisible(true);
  }

  /** The furniture's LED glow, traced round a door's picture: it pops in, then breathes. */
  private drawDoorGlow(p: { art: ReturnType<typeof paintDoor>; key: string; x: number; y: number } | null): void {
    if (!p) {
      this.doorLed?.setVisible(false);
      this.doorLedFor = '';
      return;
    }
    const scene = this.host.scene;
    const k = p.art.scale ?? 1;
    const key = `led-${p.key}`;
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, ledOutline(p.art.base, k));
    const now = scene.time.now;
    if (this.doorLedFor !== key) {
      if (!this.doorLedFor) this.doorLedAt = now;
      this.doorLedFor = key;
    }
    const age = now - this.doorLedAt;
    const pop = age < 220 ? 1 + 0.06 * (1 - age / 220) : 1;
    const a = age < 220 ? 1 : 0.82 + 0.18 * Math.sin(now / 380);
    if (!this.doorLed) this.doorLed = scene.add.image(0, 0, key).setOrigin(0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(4146);
    const pad = LED_PAD * k;
    const w = p.art.base.width * k + pad * 2;
    const h = p.art.base.height * k + pad * 2;
    this.doorLed.setTexture(key).setScale(k * pop).setPosition(p.x - pad + w / 2, p.y - pad + h / 2).setAlpha(a).setVisible(true);
  }

  /** Bring the chosen library character into the room that was tapped, then open their settings. */
  private async placeCharacter(tx: number, ty: number): Promise<void> {
    const st = useEditor.getState();
    const f = this.host.facility();
    const c = st.character;
    if (!f || !c) return;
    const fl = f.floors[0];
    const area = tx >= 0 && ty >= 0 && tx < fl.width && ty < fl.height ? fl.areas[ty * fl.width + tx] : '';
    const room = f.rooms.find((r) => r.id === area);
    if (!room) {
      st.setHint('Tap inside a room to bring them in.');
      return;
    }
    const r = await useStore.getState().run({ type: 'createCharacter', draft: c.draft, roomId: room.id }, `${c.name} enters ${room.name}`);
    if (!r.ok) return;
    useEditor.getState().cancel();
    if (r.createdId) useStore.getState().select({ kind: 'character', id: r.createdId });
  }

  /** Lay the chosen floor finish: the whole room or corridor under the finger, or one tile. */
  private lay(tx: number, ty: number): void {
    const st = useEditor.getState();
    const f = this.host.facility();
    if (!st.finish || !f) return;
    const fl = f.floors[0];
    const area = fl.areas[ty * fl.width + tx];
    if (!area) return;
    useEditor.setState({ lastLaid: { x: tx, y: ty } });
    const k = st.finish.whole ? `area:${area}` : `${tx},${ty}`;
    if (this.painted.has(k)) return;
    this.painted.add(k);
    const cells: { x: number; y: number; finish: string }[] = [];
    if (st.finish.whole) {
      for (let y = 0; y < fl.height; y++) for (let x = 0; x < fl.width; x++) if (fl.areas[y * fl.width + x] === area) cells.push({ x, y, finish: st.finish.id });
      void this.send({ op: 'paintFloor', cells });
      return;
    }
    this.stroke.push({ x: tx, y: ty });
    if (this.stroke.length % 4 === 1) tick(2);
  }

  private startStroke(tx: number, ty: number, wx: number, wy: number): void {
    this.painting = true;
    this.painted.clear();
    this.stroke = [];
    this.rect = null;
    this.hold = { tx, ty, wx, wy, t: this.host.scene.time.now };
    this.strokeAt = { x: tx, y: ty };
  }

  /** The finger moved while painting: a freehand stroke, or the rectangle's far corner. */
  private strokeMove(tx: number, ty: number, wx: number, wy: number): void {
    const st = useEditor.getState();
    if (this.rect) {
      const fl = this.host.facility()?.floors[0];
      if (!fl) return;
      tx = Math.max(0, Math.min(fl.width - 1, tx));
      ty = Math.max(0, Math.min(fl.height - 1, ty));
      // Floors snap flush to walls; a wall outline (it becomes a room) snaps like a room.
      const f = this.host.facility();
      const at = fingerAt(wx, wy);
      const s = !f ? null : st.tool === 'finish' ? snapFloor(f, { ...this.rect, x1: tx, y1: ty }, { at }) : st.tool === 'wall' ? snapRoom(f, { ...this.rect, x1: tx, y1: ty }, { at }) : null;
      if (s) {
        tx = Math.max(0, Math.min(fl.width - 1, s.rect.x1));
        ty = Math.max(0, Math.min(fl.height - 1, s.rect.y1));
        this.showAssist(s.guides, s.gaps, s.snapped, `${tx},${ty}`);
      }
      if (tx !== this.rect.x1 || ty !== this.rect.y1) {
        this.rect.x1 = tx;
        this.rect.y1 = ty;
        this.stroke = this.rectCells();
        tick(2);
      }
      return;
    }
    if (this.hold) {
      // Still within a few pixels of the press: wait, it may become a hold.
      const zoom = this.host.scene.cameras.main.zoom;
      if (Math.hypot(wx - this.hold.wx, wy - this.hold.wy) * zoom < 7) return;
      this.hold = null;
    }
    // Freehand: join from the last tile so a fast stroke leaves no gaps.
    const from = this.strokeAt ?? { x: tx, y: ty };
    const n = Math.max(Math.abs(tx - from.x), Math.abs(ty - from.y));
    for (let i = 1; i <= n; i++) {
      const x = Math.round(from.x + ((tx - from.x) * i) / n);
      const y = Math.round(from.y + ((ty - from.y) * i) / n);
      if (st.tool === 'finish') this.lay(x, y);
      else if (st.tool === 'wall' || st.tool === 'floor' || st.tool === 'erase') this.paint(x, y, st.tool);
    }
    this.strokeAt = { x: tx, y: ty };
  }

  /** Called every frame: a press held still for a moment starts a rectangle. */
  private checkHold(): void {
    if (!this.painting || !this.hold || this.rect) return;
    if (this.host.scene.time.now - this.hold.t < 260) return;
    const st = useEditor.getState();
    if (st.tool === 'finish' && st.finish?.whole) return;
    this.rect = { x0: this.hold.tx, y0: this.hold.ty, x1: this.hold.tx, y1: this.hold.ty };
    this.hold = null;
    this.stroke = this.rectCells();
    tick(14);
  }

  /** The rectangle's tiles: filled for floors, just the outline for walls. */
  private rectCells(): { x: number; y: number }[] {
    const r = this.rect!;
    const f = this.host.facility();
    const W = f?.floors[0].width ?? 0;
    const H = f?.floors[0].height ?? 0;
    const x0 = Math.max(0, Math.min(r.x0, r.x1));
    const y0 = Math.max(0, Math.min(r.y0, r.y1));
    const x1 = Math.min(W - 1, Math.max(r.x0, r.x1));
    const y1 = Math.min(H - 1, Math.max(r.y0, r.y1));
    const wall = useEditor.getState().tool === 'wall';
    const out: { x: number; y: number }[] = [];
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) if (!wall || x === x0 || x === x1 || y === y0 || y === y1) out.push({ x, y });
    return out;
  }

  /** Send the painted stroke as one edit (one undo step), so painting stays smooth on big maps. */
  private commitStroke(): void {
    const st = useEditor.getState();
    const cells = this.stroke;
    this.stroke = [];
    if (!cells.length) return;
    if (st.tool === 'finish' && st.finish) {
      // Only the tiles that change: laying a floor over itself does nothing (and says so once).
      const id = st.finish.id;
      const f = this.host.facility();
      const todo = f ? cells.filter((c) => floorChanges(f, c.x, c.y, id)) : cells;
      if (!todo.length) {
        useStore.getState().toast(`${st.finish.name} is already there`, 'info');
        return;
      }
      this.settle(todo.map((c) => ({ ...c, finish: id })));
      void this.send({ op: 'paintFloor', cells: todo.map((c) => ({ ...c, finish: id })) });
    }
    else if (st.tool === 'wall' && this.rect) {
      // A wall outline (hold, then drag) becomes a finished room, like the Room tool; too small or
      // in the way of something, it stays a plain wall outline.
      const r = this.rect;
      const rect = { x: Math.min(r.x0, r.x1), y: Math.min(r.y0, r.y1), w: Math.abs(r.x1 - r.x0) + 1, h: Math.abs(r.y1 - r.y0) + 1 };
      const f = this.host.facility();
      let ok = !!f && rect.w >= 3 && rect.h >= 3;
      if (ok) {
        try {
          applyFacilityEdit(f!, { op: 'buildRoom', template: 'empty', ...rect, manualWalls: true, furnish: false });
        } catch {
          ok = false;
        }
      }
      if (ok) void this.sendRoom(rect);
      else void this.send({ op: 'setTiles', cells, tile: 'wall' });
    } else if (st.tool === 'erase') {
      const f = this.host.facility();
      if (f && !cells.some((c) => erasable(f, c.x, c.y))) {
        useStore.getState().toast('Nothing to erase there', 'info');
        return;
      }
      void this.send({ op: 'erase', cells }).then((ok) => ok && tick(12));
    } else if (st.tool === 'wall' || st.tool === 'floor') void this.send({ op: 'setTiles', cells, tile: st.tool });
  }

  /**
   * A second finger came down: it is a pinch to zoom, not an edit. Nothing pressed is laid or
   * erased, a room being drawn is dropped and a piece being dragged goes back.
   */
  cancelGesture(): void {
    this.painting = false;
    this.stroke = [];
    this.painted.clear();
    this.rect = null;
    this.hold = null;
    this.fillTap = null;
    this.ringRoom = null;
    this.roomDrag = null;
    this.aiming = false;
    this.roomGesture = null;
    if (this.doorDrag) {
      if (this.doorDrag.id) this.hideOpening(this.doorDrag.type, this.doorDrag.id, false);
      this.doorDrag = null;
    }
    if (this.charDrag) {
      this.host.setCharHidden?.(this.charDrag.id, false);
      this.charDrag = null;
    }
    this.clearAssist();
    if (this.dragging) {
      this.host.setHidden(this.dragging.id, false);
      this.dragging = null;
    }
  }

  /** Fill: the chosen floor over the whole room (or hallway) at this tile. */
  private fillRoom(tx: number, ty: number): void {
    const st = useEditor.getState();
    const f = this.host.facility();
    if (!st.finish || !f) return;
    const fl = f.floors[0];
    if (tx < 0 || ty < 0 || tx >= fl.width || ty >= fl.height) return;
    const area = fl.areas[ty * fl.width + tx];
    if (!area) {
      useStore.getState().toast('Tap inside a room to fill it', 'info');
      return;
    }
    useEditor.setState({ lastLaid: { x: tx, y: ty } });
    const cells: { x: number; y: number; finish: string }[] = [];
    for (let y = 0; y < fl.height; y++) for (let x = 0; x < fl.width; x++) if (fl.areas[y * fl.width + x] === area && floorChanges(f, x, y, st.finish.id)) cells.push({ x, y, finish: st.finish.id });
    if (!cells.length) {
      useStore.getState().toast(`${st.finish.name} is already there`, 'info');
      return;
    }
    this.settle(cells);
    void this.send({ op: 'paintFloor', cells }).then((ok) => ok && tick(12));
  }

  /** "Apply to entire room": the chosen floor over the whole room of the last tile laid. */
  layWholeRoom(): void {
    const st = useEditor.getState();
    const f = this.host.facility();
    if (!st.finish || !st.lastLaid || !f) return;
    const fl = f.floors[0];
    const area = fl.areas[st.lastLaid.y * fl.width + st.lastLaid.x];
    if (!area) return;
    const cells: { x: number; y: number; finish: string }[] = [];
    for (let y = 0; y < fl.height; y++) for (let x = 0; x < fl.width; x++) if (fl.areas[y * fl.width + x] === area) cells.push({ x, y, finish: st.finish.id });
    void this.send({ op: 'paintFloor', cells }, false);
  }

  private paint(tx: number, ty: number, tool: 'wall' | 'floor' | 'erase'): void {
    const k = `${tx},${ty}`;
    if (this.painted.has(k)) return;
    this.painted.add(k);
    void tool;
    this.stroke.push({ x: tx, y: ty });
    if (this.stroke.length % 3 === 1) tick(3);
  }

  /** Keep the laid tiles drawn until the map's next version shows them. */
  private settle(cells: { x: number; y: number; finish: string }[]): void {
    const f = this.host.facility();
    if (!f || !cells.length) return;
    this.settling = { cells, finish: cells[0].finish, rev: f.rev ?? 0, t: performance.now() };
  }

  /** The stroke so far, drawn over the map: the floor's own colours, or the wall to be. */
  private drawStroke(g: Phaser.GameObjects.Graphics): void {
    this.checkHold();
    const s = this.settling;
    if (s) {
      const f = this.host.facility();
      if (!f || (f.rev ?? 0) !== s.rev || performance.now() - s.t > 1500) this.settling = null;
      else for (const c of s.cells) g.fillStyle(tileColour(s.finish, c.x, c.y), 0.9).fillRect(c.x * T, c.y * T, T, T);
    }
    if (this.rect) {
      const r = this.rect;
      const x0 = Math.min(r.x0, r.x1);
      const y0 = Math.min(r.y0, r.y1);
      const w = Math.abs(r.x1 - r.x0) + 1;
      const h = Math.abs(r.y1 - r.y0) + 1;
      const a = 0.75 + 0.25 * Math.sin(this.host.scene.time.now / 140);
      for (const [lw, k] of [
        [6, 0.12],
        [3, 0.35],
        [1.2, 1],
      ] as const)
        g.lineStyle(lw, 0x8cc4ff, k * a).strokeRect(x0 * T, y0 * T, w * T, h * T);
      if (!this.rectLabel)
        this.rectLabel = this.host.scene.add.text(0, 0, '', { fontFamily: '"IBM Plex Mono", monospace', fontSize: '12px', color: '#e8f2ff', backgroundColor: '#0a1218', padding: { x: 5, y: 3 } }).setOrigin(0.5, 1).setDepth(4160).setResolution(3);
      const z = this.host.scene.cameras.main.zoom;
      this.rectLabel
        .setText(`${w} × ${h}`)
        .setScale(1 / z)
        .setPosition((x0 + w / 2) * T, y0 * T - 4 / z)
        .setVisible(true);
    }
    if (!this.stroke.length) return;
    const st = useEditor.getState();
    const pulse = 0.82 + 0.12 * Math.sin(this.host.scene.time.now / 160);
    if (st.tool === 'finish' && st.finish) {
      // Each tile in the floor's own colour there (a checkerboard shows its squares).
      const id = st.finish.id;
      for (const c of this.stroke) g.fillStyle(tileColour(id, c.x, c.y), pulse).fillRect(c.x * T, c.y * T, T, T);
      if (!this.rect) {
        // The hallway round a room (or a freehand stroke): edged so the path reads.
        g.lineStyle(1, 0x8cc4ff, 0.35 * pulse);
        for (const c of this.stroke) g.strokeRect(c.x * T + 0.5, c.y * T + 0.5, T - 1, T - 1);
      }

    } else if (st.tool === 'wall') {
      for (const c of this.stroke) {
        g.fillStyle(0xc8cfd6, pulse).fillRect(c.x * T, c.y * T, T, T);
        g.fillStyle(0x2f405a, pulse).fillRect(c.x * T, c.y * T + T - 4, T, 4);
        g.fillStyle(0x5fd6ff, pulse).fillRect(c.x * T, c.y * T + T - 5, T, 1);
      }
    } else if (st.tool === 'floor') {
      g.fillStyle(0x8cc4ff, 0.28 * pulse);
      for (const c of this.stroke) g.fillRect(c.x * T, c.y * T, T, T);
    } else if (st.tool === 'erase') {
      // What the eraser will take: blacked out, edged in red.
      g.fillStyle(0x050607, 0.86);
      for (const c of this.stroke) g.fillRect(c.x * T, c.y * T, T, T);
      g.lineStyle(1, 0xff6a5a, 0.55 * pulse);
      for (const c of this.stroke) g.strokeRect(c.x * T + 0.5, c.y * T + 0.5, T - 1, T - 1);
    }
  }

  private drawSelection(o: FacilityObject, g: Phaser.GameObjects.Graphics): void {
    if (o.type === 'fx') {
      // Effects glow already: mark their footprint with an LED frame instead of tracing them.
      this.selImg?.setVisible(false);
      const t = this.host.scene.time.now;
      const a = 0.75 + 0.25 * Math.sin(t / 380);
      for (const [lw, k] of [
        [5, 0.15],
        [2.5, 0.4],
        [1, 1],
      ] as const)
        g.lineStyle(lw, 0x62a8ff, k * a).strokeRect(o.x * T, o.y * T, o.w * T, o.h * T);
      if (this.selFor !== o.id) {
        this.selFor = o.id;
        tick(8);
      }
      return;
    }
    const art = paintFrontObject(o);
    const k = art.scale ?? 1;
    const key = `led-${objectKey(o)}`;
    const scene = this.host.scene;
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, ledOutline(art.base, k));
    const now = scene.time.now;
    if (this.selFor !== o.id) {
      this.selFor = o.id;
      this.selAt = now;
      tick(8);
    }
    const age = now - this.selAt;
    // Pop in: a quick bright flash that settles into a slow breathing glow.
    const pop = age < 220 ? 1 + 0.06 * (1 - age / 220) : 1;
    const breathe = 0.82 + 0.18 * Math.sin(now / 380);
    const a = age < 220 ? 1 : breathe;
    if (!this.selImg) this.selImg = scene.add.image(0, 0, key).setOrigin(0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(4120);
    const pad = LED_PAD * k;
    const w = art.base.width * k + pad * 2;
    const h = art.base.height * k + pad * 2;
    const x = o.x * T - art.ox * k - pad + w / 2;
    const y = o.y * T - art.oy * k - pad + h / 2;
    this.selImg.setTexture(key).setScale(k * pop).setPosition(x, y).setAlpha(a).setFlipX(!!o.flip).setVisible(true);
    // The footprint, faintly, so you can see what it stands on.
    g.lineStyle(1, 0x62a8ff, 0.35 * breathe).strokeRect(o.x * T + 0.5, o.y * T + 0.5, o.w * T - 1, o.h * T - 1);
  }

  /** A room or wall just drawn, held in its outline's colours until the map has it (at most 1.5 s). */
  private drawRoomSettle(f: Facility, g: Phaser.GameObjects.Graphics): void {
    const s = this.roomSettle;
    if (!s) return;
    if ((f.rev ?? 0) !== s.rev || performance.now() - s.t > 1500) {
      this.roomSettle = null;
      return;
    }
    const col = 0x62a8ff;
    if (s.cells) for (const c of s.cells) g.fillStyle(col, 0.42).fillRect(c.x * T, c.y * T, T, T);
    if (s.rect) {
      const X = s.rect.x * T;
      const Y = s.rect.y * T;
      const W = s.rect.w * T;
      const H = s.rect.h * T;
      g.fillStyle(col, 0.12).fillRect(X, Y, W, H);
      g.fillStyle(col, 0.28).fillRect(X, Y, W, T).fillRect(X, Y + H - T, W, T).fillRect(X, Y + T, T, H - 2 * T).fillRect(X + W - T, Y + T, T, H - 2 * T);
      g.lineStyle(1, col, 0.95).strokeRect(X, Y, W, H);
    }
  }

  private drawRoomGhost(f: Facility, g: Phaser.GameObjects.Graphics): void {
    const st = useEditor.getState();
    const rect = this.roomRect();
    if (!rect) { this.roomLabel?.setVisible(false); return; }
    const line = this.roomDrag?.moved ? this.wallLine() : null;
    if (line) {
      // A straight wall: each tile that will be built, red where it can't (an existing wall stays).
      let n = 0;
      let first: string | null = null;
      for (const c of line) {
        const why = wallCellProblem(f, c.x, c.y);
        const isWall = f.floors[0].tiles[c.y * f.floors[0].width + c.x] === TILE.WALL;
        if (!why) n++;
        else if (!isWall) first ??= why;
        const col = why && !isWall ? BAD : 0x62a8ff;
        g.fillStyle(col, why ? 0.18 : 0.42).fillRect(c.x * T, c.y * T, T, T);
        g.lineStyle(1, col, 0.9).strokeRect(c.x * T + 0.5, c.y * T + 0.5, T - 1, T - 1);
      }
      const msg = n ? '' : (first ?? 'Nothing to build there');
      if (st.hint !== msg) st.setHint(msg);
      const a = line[0];
      const b = line[line.length - 1];
      const X = Math.min(a.x, b.x) * T;
      const Y = Math.min(a.y, b.y) * T;
      const W = (Math.abs(b.x - a.x) + 1) * T;
      const label = `${st.room!.name.toUpperCase()}  ${line.length}`;
      if (!this.roomLabel) this.roomLabel = this.host.scene.add.text(0, 0, '', { fontFamily: '"IBM Plex Mono", monospace', fontSize: '12px', color: '#e8f2ff', backgroundColor: '#0a1218', padding: { x: 5, y: 3 } }).setOrigin(0.5, 1).setDepth(4160).setResolution(3);
      const z = this.host.scene.cameras.main.zoom;
      this.roomLabel.setText(label).setColor(n ? '#e8f2ff' : '#ffb0a8').setPosition(X + W / 2, Y - 3 / z).setScale(1 / z).setVisible(true);
      return;
    }
    const why = this.roomProblem(f, rect);
    const msg = why ?? '';
    if (st.hint !== msg) st.setHint(msg);
    const col = why ? BAD : 0x62a8ff;
    const X = rect.x * T;
    const Y = rect.y * T;
    const W = rect.w * T;
    const H = rect.h * T;
    const t = this.host.scene.time.now;
    g.fillStyle(col, 0.12).fillRect(X, Y, W, H);
    const outdoor = st.room?.id && ['ritual-clearing', 'speech-grounds', 'garden', 'yard'].includes(st.room.id);
    if (!outdoor) {
      // The wall ring.
      g.fillStyle(col, 0.28).fillRect(X, Y, W, T).fillRect(X, Y + H - T, W, T).fillRect(X, Y + T, T, H - 2 * T).fillRect(X + W - T, Y + T, T, H - 2 * T);
    }
    for (const [lw, a] of [
      [6, 0.12],
      [3, 0.3],
      [1, 0.95],
    ] as const)
      g.lineStyle(lw, col, a).strokeRect(X, Y, W, H);
    // Corner LEDs chasing round.
    const per = 2 * (rect.w + rect.h);
    const head = Math.floor(t / 60) % per;
    for (let i = 0; i < per; i++) {
      const px = i < rect.w ? X + i * T : i < rect.w + rect.h ? X + W : i < 2 * rect.w + rect.h ? X + W - (i - rect.w - rect.h) * T : X;
      const py = i < rect.w ? Y : i < rect.w + rect.h ? Y + (i - rect.w) * T : i < 2 * rect.w + rect.h ? Y + H : Y + H - (i - 2 * rect.w - rect.h) * T;
      const kk = (i - head + per) % per;
      g.fillStyle(why ? 0xffb0a8 : 0xe8f2ff, kk < 5 ? 1 - kk / 5 : 0.25).fillRect(px - 1.2, py - 1.2, 2.4, 2.4);
    }
    const label = `${st.room!.name.toUpperCase()}  ${rect.w}×${rect.h}`;
    if (!this.roomLabel) this.roomLabel = this.host.scene.add.text(0, 0, '', { fontFamily: '"IBM Plex Mono", monospace', fontSize: '12px', color: '#e8f2ff', backgroundColor: '#0a1218', padding: { x: 5, y: 3 } }).setOrigin(0.5, 1).setDepth(4160).setResolution(3);
    const z = this.host.scene.cameras.main.zoom;
    this.roomLabel.setText(label).setColor(why ? '#ffb0a8' : '#e8f2ff').setPosition(X + W / 2, Y - 3 / z).setScale(1 / z).setVisible(true);
  }

  /**
   * A piece chosen in the Library goes straight onto the map: in the middle of the part you can see,
   * on the nearest spot it fits (clear of other pieces where it can be), picked with its LED glow so
   * a drag takes it where it should go. When nothing in view fits, it stays in hand instead, its
   * ghost in the middle, and the finger aims it.
   */
  /** A person was just dragged: their own tap (which opens their sheet) is swallowed once. */
  swallowCharTap(id: string): boolean {
    const s = this.swallow;
    if (s && s.id === id && performance.now() - s.t < 800) {
      this.swallow = null;
      return true;
    }
    return false;
  }

  /**
   * A person chosen in the Library: brought onto the map where you are looking (the nearest floor to
   * the middle of the view), with the furniture's LED glow. Drag them to another spot; tap them for
   * their sheet (name, story, mind and model settings).
   */
  async dropCharacter(draft: CharacterDraft, name: string): Promise<void> {
    const v = this.viewTiles();
    const tile = { x: Math.floor(v.cx), y: Math.floor(v.cy) };
    const r = await useStore.getState().run({ type: 'createCharacter', draft, tile }, `${name} is here`);
    if (!r.ok || !r.createdId) {
      tick(30);
      return;
    }
    const ed = useEditor.getState();
    ed.cancel();
    ed.pickChar(r.createdId);
    this.charLedFor = '';
    tick(14);
    // Brought in out of sight (the nearest floor was off screen): bring them into view.
    const c = useStore.getState().world?.characters.find((x) => x.id === r.createdId);
    if (c && (c.position.x < v.x0 || c.position.x > v.x1 || c.position.y < v.y0 || c.position.y > v.y1)) this.host.focus?.(c.position.x, c.position.y);
    if (!charTipShown) {
      charTipShown = true;
      useStore.getState().toast('Tap them for their settings, or drag them to another spot', 'info');
    }
  }

  /**
   * A door style chosen in the Library: in hand, square-on (as in a back wall) in the middle of the
   * part of the map you can see, with the furniture's LED glow. Drag it onto any wall of any room:
   * it snaps in and turns to that wall's view; let go and it is in.
   */
  dropWindow(kind: string): void {
    const v = this.viewTiles();
    useEditor.getState().pickWindow(kind);
    this.loose = { x: v.cx * T, y: v.cy * T };
    this.doorLedFor = '';
    tick(10);
    if (!windowTipShown) {
      windowTipShown = true;
      useStore.getState().toast('Drag the window onto any wall', 'info');
    }
  }

  dropDoor(kind: string): void {
    const v = this.viewTiles();
    useEditor.getState().pickDoor(kind);
    this.loose = { x: v.cx * T, y: v.cy * T };
    this.doorLedFor = '';
    tick(10);
    if (!looseTipShown) {
      looseTipShown = true;
      useStore.getState().toast('Drag the door onto any wall', 'info');
    }
  }

  async dropIn(it: CatalogItem): Promise<void> {
    const f = this.host.facility();
    const v = this.viewTiles();
    const spot = f ? freeSpot(f, it, v) : null;
    const inHand = () => {
      useEditor.getState().pick(it);
      // The ghost shows in the middle of the view (held by the middle of its front edge).
      this.finger = { x: v.cx * T, y: (v.cy + it.h / 2) * T - 1 };
      useStore.getState().toast('Nothing fits in view: drag to aim it, lift to put it down', 'info');
    };
    if (!spot) return inHand();
    const id = `obj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const ok = await this.send({ op: 'add', object: { id, type: it.type, x: spot.x, y: spot.y, w: it.w, h: it.h, variant: it.variant, sprite: it.sprite, label: it.licensed || it.type === 'fx' || it.type === 'grounds' ? it.name : undefined, ...(it.blocking !== undefined ? { blocking: it.blocking } : {}) } });
    if (!ok) return inHand();
    useEditor.getState().hold(id);
    if (!dropTipShown) {
      dropTipShown = true;
      useStore.getState().toast('Drag it where you want it, then tap Done', 'info');
    }
  }

  /**
   * A ready-made layout (the computer lab, the speech hall, the biodome) set down on this map, in the
   * middle of the view or the nearest empty ground, and picked: drag it to move it. False when it
   * can't go on this map (said why).
   */
  async placeLayout(full: Facility, name: string): Promise<boolean> {
    const f = this.host.facility();
    if (!f) return false;
    const toast = useStore.getState().toast;
    if (f.site !== 'open') {
      toast('Layouts go on maps you build: start a new map (Facility menu), then place it', 'error');
      return false;
    }
    const src = cropLayout(reviseMaps(reviseHall(full)));
    const b = layoutBounds(src);
    if (!b) return false;
    const v = this.viewTiles();
    const spot = findLayoutSpot(f, src, Math.round(v.cx - b.w / 2), Math.round(v.cy - b.h / 2), Math.max(f.floors[0].width, f.floors[0].height));
    if (!spot) {
      toast(`No empty ground on this map big enough for the ${name} (${b.w} × ${b.h})`, 'error');
      return false;
    }
    const id = `layout-${Date.now().toString(36)}`;
    if (!(await this.send({ op: 'placeLayout', layout: src, x: spot.x, y: spot.y, id, name }))) return false;
    const nf = this.host.facility();
    const l = nf?.layouts?.find((x) => x.id === id);
    const room = nf && l ? roomOfLayout(nf, l) : undefined;
    const st = useEditor.getState();
    if (room) st.editRoom(room.id);
    if (l) {
      // Into view, the whole of it.
      const zoom = this.host.scene.cameras.main.zoom * Math.min(1.4, (0.85 * (v.x1 - v.x0)) / l.w, (0.85 * (v.y1 - v.y0)) / l.h);
      (this.host.scene as unknown as { focus?: (p: { x: number; y: number }, z?: number) => void }).focus?.({ x: l.x + l.w / 2, y: l.y + l.h / 2 }, Math.max(0.25, zoom));
    }
    toast(`${name} placed: drag it to move it`, 'info');
    return true;
  }

  /** The tiles you can see between the bars (the edit strip on the right included), and their middle. */
  viewTiles(): { x0: number; y0: number; x1: number; y1: number; cx: number; cy: number } {
    const scene = this.host.scene;
    const cam = scene.cameras.main;
    const box = scene.game.canvas.getBoundingClientRect();
    const k = scene.scale.width / Math.max(1, box.width);
    const pad = 10 * k;
    const a = cam.getWorldPoint(pad, pad);
    const b = cam.getWorldPoint(Math.max(pad * 2, cam.width - 84 * k), cam.height - pad);
    return { x0: Math.ceil(a.x / T), y0: Math.ceil(a.y / T), x1: Math.floor(b.x / T), y1: Math.floor(b.y / T), cx: (a.x + b.x) / 2 / T, cy: (a.y + b.y) / 2 / T };
  }

  /** Remove, nudge or duplicate the selected piece (keyboard and panel buttons). */
  /** Swap the selected piece for a library piece at the same spot (put back if the new one does not fit). */
  async replaceSelected(it: CatalogItem): Promise<void> {
    const st = useEditor.getState();
    const o = st.selectedId ? this.host.facility()?.objects.find((x) => x.id === st.selectedId) : null;
    if (!o) return;
    if (!(await this.send({ op: 'remove', id: o.id }))) return;
    const ok = await this.send({ op: 'add', object: { type: it.type, x: o.x, y: o.y, w: it.w, h: it.h, variant: it.variant, sprite: it.sprite, label: it.licensed || it.type === 'fx' || it.type === 'grounds' ? it.name : undefined } });
    if (!ok) await this.send({ op: 'add', object: { type: o.type, x: o.x, y: o.y, w: o.w, h: o.h, variant: o.variant, sprite: o.sprite, label: o.label, blocking: o.blocking } });
    st.select(null);
  }

  removeSelected(): void {
    const id = useEditor.getState().selectedId;
    if (id) void this.send({ op: 'remove', id }).then((ok) => ok && useEditor.getState().select(null));
  }

  nudge(dx: number, dy: number): void {
    const id = useEditor.getState().selectedId;
    const o = id ? this.host.facility()?.objects.find((x) => x.id === id) : null;
    if (o) void this.send({ op: 'move', id: o.id, x: o.x + dx, y: o.y + dy });
  }

  /** Flooring round a room: the ring of open ground round the room under the finger. */
  private aroundAt(tx: number, ty: number): void {
    const f = this.host.facility();
    const st = useEditor.getState();
    if (!f) return;
    const id = roomAtTile(f, tx, ty);
    if (id === this.ringRoom) return;
    this.ringRoom = id;
    this.stroke = id ? ringAround(f, id, st.ringWidth) : [];
    st.setHint(id ? '' : 'Tap a room');
    if (id) tick(8);
  }

  /**
   * Where a piece goes for the finger here (world pixels): held by the middle of its front edge on
   * the tile under the finger, pulled into line only when the finger is on a tile's border next to
   * a line (the same gentle pull as dragging a piece).
   */
  private snappedPlace(wx: number, wy: number, w: number, h: number): { x: number; y: number; guides: Guide[]; snapped: boolean } {
    const at = fingerAt(wx, wy);
    const p = { x: at.x - Math.floor((w - 1) / 2), y: at.y - (h - 1) };
    const f = this.host.facility();
    return f ? snapPiece(f, { ...p, w, h }) : { x: Math.round(p.x), y: Math.round(p.y), guides: [], snapped: false };
  }

  private showAssist(guides: Guide[], gaps: Gap[], snapped: boolean, key: string): void {
    this.guides = guides;
    this.gaps = gaps;
    // One tick when something new pulls into place.
    const k = snapped || guides.length ? `${key}|${guides.map((g) => g.axis + g.at).join(',')}` : '';
    if (k && k !== this.snapKey) tick(5);
    this.snapKey = k;
  }

  private clearAssist(): void {
    this.guides = [];
    this.gaps = [];
    this.snapKey = '';
  }

  /** Guide lines (amber, dashed for centres) and gap dimensions (with their number of tiles). */
  private drawAssist(g: Phaser.GameObjects.Graphics): void {
    const z = this.host.scene.cameras.main.zoom;
    const t = this.host.scene.time.now;
    const glow = 0.8 + 0.2 * Math.sin(t / 170);
    const lw = Math.max(0.6, 1.4 / z);
    for (const gd of this.guides) {
      const col = gd.kind === 'center' ? 0xff8ad8 : 0xffc46a;
      const a = gd.at * T;
      const p0 = gd.from * T;
      const p1 = gd.to * T;
      const seg = (u0: number, u1: number) => (gd.axis === 'x' ? g.lineBetween(a, u0, a, u1) : g.lineBetween(u0, a, u1, a));
      g.lineStyle(lw * 4, col, 0.14 * glow);
      seg(p0, p1);
      g.lineStyle(lw, col, 0.95 * glow);
      if (gd.kind === 'center') for (let u = p0; u < p1; u += 6) seg(u, Math.min(p1, u + 3));
      else seg(p0, p1);
      // End caps: small diamonds.
      for (const u of [p0, p1]) {
        const [x, y] = gd.axis === 'x' ? [a, u] : [u, a];
        g.fillStyle(col, glow).fillTriangle(x - 2.2 * lw, y, x, y - 2.2 * lw, x + 2.2 * lw, y).fillTriangle(x - 2.2 * lw, y, x, y + 2.2 * lw, x + 2.2 * lw, y);
      }
    }
    let used = 0;
    for (const gp of this.gaps) {
      const col = gp.equal ? 0xffc46a : 0xe8f2ff;
      const a = gp.at * T;
      const p0 = gp.from * T + 1;
      const p1 = gp.to * T - 1;
      g.lineStyle(lw, col, 0.9);
      if (gp.axis === 'x') {
        g.lineBetween(p0, a, p1, a).lineBetween(p0, a - 3, p0, a + 3).lineBetween(p1, a - 3, p1, a + 3);
      } else {
        g.lineBetween(a, p0, a, p1).lineBetween(a - 3, p0, a + 3, p0).lineBetween(a - 3, p1, a + 3, p1);
      }
      let label = this.gapLabels[used];
      if (!label) {
        label = this.host.scene.add.text(0, 0, '', { fontFamily: '"IBM Plex Mono", monospace', fontSize: '11px', color: '#e8f2ff', backgroundColor: '#0a1218', padding: { x: 4, y: 2 } }).setOrigin(0.5, 0.5).setDepth(4161).setResolution(3);
        this.gapLabels.push(label);
      }
      const mid = (p0 + p1) / 2;
      label
        .setText(gp.equal ? `= ${gp.tiles}` : `${gp.tiles}`)
        .setColor(gp.equal ? '#ffd27a' : '#e8f2ff')
        .setScale(1 / z)
        .setPosition(gp.axis === 'x' ? mid : a, gp.axis === 'x' ? a : mid)
        .setVisible(true);
      used++;
    }
    for (let i = used; i < this.gapLabels.length; i++) this.gapLabels[i].setVisible(false);
  }

  /** What is on a tile, in a few words (shown under the loupe). */
  describe(tx: number, ty: number): string {
    const f = this.host.facility();
    const fl = f?.floors[0];
    if (!f || !fl || tx < 0 || ty < 0 || tx >= fl.width || ty >= fl.height) return 'Outside the map';
    const i = ty * fl.width + tx;
    const t = fl.tiles[i];
    const area = fl.areas[i];
    const roomName = (id: string | null) => (id ? f.rooms.find((r) => r.id === id)?.name ?? '' : '');
    if (t === TILE.WALL) return `Wall${roomName(roomAtTile(f, tx, ty)) ? ' · ' + roomName(roomAtTile(f, tx, ty)) : ''}`;
    if (t === TILE.GLASS) return 'Window';
    if (t === TILE.DOOR) return 'Door';
    if (isVoidTile(f, fl, i)) return 'Empty · black';
    const fin = fl.finish?.[i] ?? '';
    const finName = FLOOR_FINISHES.find((x) => x.id === fin)?.name;
    if (area === OPEN_GROUND) return finName ? `${finName} · hallway` : 'Open ground';
    return `${finName ?? 'Floor'} · ${roomName(area) || 'room'}`;
  }

  /**
   * The loupe: shown while a finger draws, paints, erases, places or moves (after a moment, so a
   * quick tap never flashes it). Centre on the finger; the label says what is there.
   */
  loupe(): { wx: number; wy: number; label: string } | null {
    const st = useEditor.getState();
    const busy = this.painting || !!this.roomDrag || !!this.dragging?.moved || (st.tool === 'place' && !!(st.item || st.character)) || !!this.doorDrag?.moved || st.tool === 'door-move' || st.tool === 'window-move';
    if (!this.active || !busy) return null;
    if (performance.now() - this.pressedAt < 110 && !this.dragging?.moved && !this.roomDrag?.moved) return null;
    const tx = Math.floor(this.finger.x / T);
    const ty = Math.floor(this.finger.y / T);
    let label = this.describe(tx, ty);
    const r = this.rect ?? (this.roomDrag?.moved ? this.roomDrag : null);
    if (r) label += `  ·  ${Math.abs(r.x1 - r.x0) + 1}×${Math.abs(r.y1 - r.y0) + 1}`;
    if (st.tool === 'finish' && st.finishMode === 'around') label = this.ringRoom ? `Round ${this.host.facility()?.rooms.find((x) => x.id === this.ringRoom)?.name ?? 'room'} · ${this.stroke.length} tiles` : 'Tap a room';
    const dd = this.doorDrag;
    if (dd?.moved) label = dd.home ? 'Where it was' : dd.ghost && dd.map ? openingPlace(dd.map, dd.ghost) : 'Drag onto a wall';
    return { wx: this.finger.x, wy: this.finger.y, label };
  }

  /** Draw the ghost, the selection box and the wall brush. Called every frame. */
  update(): void {
    const st = useEditor.getState();
    const g = this.box;
    g.clear();
    // The edit toolbar steps aside while a finger draws or drags (and comes back when it lifts).
    const busy = this.active && this.busy;
    if (busy !== st.gesture) st.setGesture(busy);
    const f = this.host.facility();
    if (!this.active || !f) {
      this.ghost?.setVisible(false);
      this.doorGhost?.setVisible(false);
      this.doorLed?.setVisible(false);
      this.charGhost?.setVisible(false);
      this.charLed?.setVisible(false);
      this.loose = null;
      return;
    }
    // A door or window style in hand (Library): it waits square-on in the middle of the view until
    // it is dragged onto a wall.
    if (inHand()) {
      if (!this.loose && !this.addingDoor) {
        const v = this.viewTiles();
        this.loose = { x: v.cx * T, y: v.cy * T };
      }
    } else this.loose = null;
    let ghost: { type: FacilityObjectType; x: number; y: number; w: number; h: number; variant?: number; sprite?: string; id?: string } | null = null;
    let ignore: string | undefined;
    if (st.tool === 'place' && st.item) {
      const p = this.snappedPlace(this.finger.x, this.finger.y, st.item.w, st.item.h);
      const mount = st.item.sprite === CAMERA_SPRITE ? this.cameraMount(this.finger.x,this.finger.y) : null;
      ghost = { ...st.item, x: p.x, y: p.y, ...mount };
      if (this.last.x >= 0) this.showAssist(p.guides, [], p.snapped, `${p.x},${p.y}`);
    } else if (this.dragging?.moved || this.pending) {
      this.updateDrag(f);
      this.drawAssist(g);
      return;
    } else if (this.dragging) {
      this.ghost?.setVisible(false);
    }
    if (ghost) {
      const why = placementProblem(f, ghost, ignore);
      if (st.hint !== (why ?? '')) st.setHint(why ?? '');
      const { art, key } = this.art({ ...ghost, id: 'ghost', roomId: '' });
      if (!this.ghost) this.ghost = this.host.scene.add.image(0, 0, key).setOrigin(0, 0).setDepth(4140);
      this.ghost
        .setTexture(key)
        .setPosition(ghost.x * T - art.ox * (art.scale ?? 1), ghost.y * T - art.oy * (art.scale ?? 1))
        .setScale(art.scale ?? 1)
        .setAlpha(0.72)
        .setTint(why ? BAD : 0xffffff)
        .setVisible(true);
      g.lineStyle(1, why ? BAD : OK, 0.95).strokeRect(ghost.x * T + 0.5, ghost.y * T + 0.5, ghost.w * T - 1, ghost.h * T - 1);
      g.fillStyle(why ? BAD : OK, 0.16).fillRect(ghost.x * T, ghost.y * T, ghost.w * T, ghost.h * T);
    } else {
      this.ghost?.setVisible(false);
      if (st.hint) st.setHint('');
    }
    // The selected piece: an LED line tracing its own outline, with a soft glow that breathes.
    const sel = st.selectedId ? f.objects.find((o) => o.id === st.selectedId) : null;
    if (sel && !this.dragging) this.drawSelection(sel, g);
    else this.selImg?.setVisible(false);
    if (!sel) this.selFor = '';
    this.drawDoors(f, g);
    this.drawChars(f, g);
    // A picked person who is gone (Undo, deleted, archived): let go of them.
    if (st.charId && !this.charDrag && !useStore.getState().world?.characters.some((c) => c.id === st.charId && c.status === 'active')) st.pickChar(null);
    // A picked window that is gone (Undo, or taken out): let go of it.
    if (st.windowId && !this.doorDrag && !(useStore.getState().world?.facility.windows ?? []).some((w) => w.id === st.windowId)) st.selectWindow(null);
    // A picked door that is gone (Undo, or taken out): let go of it.
    if (st.doorId && !this.doorDrag && !useStore.getState().world?.facility.doors.some((d) => d.id === st.doorId)) st.selectDoor(null);
    // The picked piece was taken off (Undo, or removed elsewhere): let go of it.
    if (st.selectedId && !sel && !this.pending && !useStore.getState().world?.facility.objects.some((o) => o.id === st.selectedId)) st.select(null);
    this.drawStroke(g);
    if (st.tool === 'room' && st.room) this.drawRoomGhost(f, g);
    else this.roomLabel?.setVisible(false);
    this.drawRoomSettle(f, g);
    if (st.roomEdit || this.roomEditLabel?.visible) this.drawRoomEdit(f, g);
    // Guides only while something is being drawn, moved or placed.
    if (!this.painting && !this.roomDrag && !this.dragging?.moved && !(st.tool === 'place' && st.item)) this.clearAssist();
    this.drawAssist(g);
    if ((st.tool === 'finish' && !this.painting) || (st.tool === 'room' && !this.roomDrag?.moved)) {
      // Where the next press lands: the tile outlined (and, for a room, its corner marked).
      const t = this.last;
      const fl = f.floors[0];
      if (t.x >= 0 && t.y >= 0 && t.x < fl.width && t.y < fl.height) {
        g.lineStyle(1, CURSOR, 0.95).strokeRect(t.x * T + 0.5, t.y * T + 0.5, T - 1, T - 1);
        g.fillStyle(CURSOR, 0.14).fillRect(t.x * T, t.y * T, T, T);
      }
    }
    if (st.tool === 'wall' || st.tool === 'floor' || st.tool === 'erase') {
      const fl = f.floors[0];
      const t = this.last;
      if (t.x >= 0 && t.y >= 0 && t.x < fl.width && t.y < fl.height) {
        const code = fl.tiles[t.y * fl.width + t.x];
        const can = st.tool === 'erase' ? !isVoidTile(f, fl, t.y * fl.width + t.x) : st.tool === 'wall' ? code === TILE.FLOOR || code === TILE.HALL : code === TILE.WALL;
        g.lineStyle(1, can ? (st.tool === 'erase' ? 0xff6a5a : OK) : 0x8a8a94, 1).strokeRect(t.x * T + 0.5, t.y * T + 0.5, T - 1, T - 1);
      }
    }
  }

  /**
   * The piece being moved: drawn under the finger, eased so it glides rather than jumps, lifted a
   * little with its footprint outlined where it will land (green) or why it cannot (red). After a
   * drop it settles onto its tile and stays drawn there until the map shows it in its new place.
   */
  private updateDrag(f: Facility): void {
    const g = this.box;
    const st = useEditor.getState();
    const id = (this.dragging ?? this.pending)!.id;
    const o = f.objects.find((x) => x.id === id);
    if (!o) {
      this.pending = null;
      this.ghost?.setVisible(false);
      return;
    }
    const { art, key } = this.art({...o,variant:this.dragging?.cameraFace ?? o.variant});
    const k = art.scale ?? 1;
    if (!this.ghost) this.ghost = this.host.scene.add.image(0, 0, key).setOrigin(0, 0).setDepth(4140);
    let tx: number;
    let ty: number;
    let lift = 0;
    let why: string | null = null;
    if (this.dragging) {
      const d = this.dragging;
      tx = d.wx - d.gx;
      ty = d.wy - d.gy;
      lift = 3;
      if (d.cameraFace) { tx=d.x*T; ty=d.y*T; lift=0; }
      why = placementProblem(f, { ...o, variant: d.cameraFace ?? o.variant, x: d.x, y: d.y }, o.id);
      if (st.hint !== (why ?? '')) st.setHint(why ?? '');
      g.fillStyle(why ? BAD : OK, 0.18).fillRect(d.x * T, d.y * T, o.w * T, o.h * T);
      g.lineStyle(1, why ? BAD : OK, 0.95).strokeRect(d.x * T + 0.5, d.y * T + 0.5, o.w * T - 1, o.h * T - 1);
    } else {
      const p = this.pending!;
      tx = p.x * T;
      ty = p.y * T;
      const arrived = o.x === p.x && o.y === p.y;
      const near = Math.abs(this.shown.x - tx) < 0.5 && Math.abs(this.shown.y - ty) < 0.5;
      // Done when the map shows the piece where it settled (or after a moment, whatever happens).
      if ((arrived && near) || (p.t > 0 && performance.now() - p.t > 4000)) {
        this.host.setHidden(id, false);
        this.pending = null;
        this.ghost.setVisible(false);
        if (st.hint) st.setHint('');
        return;
      }
    }
    // Ease toward the target: quick, but smooth on every frame rate.
    const a = this.dragging ? 0.55 : 0.35;
    this.shown.x += (tx - this.shown.x) * a;
    this.shown.y += (ty - this.shown.y) * a;
    this.ghost
      .setTexture(key)
      .setScale(k)
      .setPosition(Math.round(this.shown.x - art.ox * k), Math.round(this.shown.y - art.oy * k - lift))
      .setAlpha(this.dragging ? 0.95 : 1)
      .setTint(why ? 0xffb0a8 : 0xffffff)
      .setDepth(this.dragging ? 4140 : 10 + (o.y + o.h) * T)
      .setVisible(true);
  }

  destroy(): void {
    this.ghost?.destroy();
    this.box.destroy();
  }
}

/**
 * A floor's colour on one tile, for the preview while laying it: the average of its own pixels
 * there, so patterns read (a checkerboard shows its black and white squares).
 */
const finishCols = new Map<string, number>();
function tileColour(id: string, tx: number, ty: number): number {
  if (id === 'void') return 0x020304;
  if (!id) return 0x8a96a4;
  // Patterns repeat within a few tiles; the colour of each place in an 8-tile repeat is kept.
  const key = `${id}:${tx & 7},${ty & 7}`;
  let c = finishCols.get(key);
  if (c === undefined) {
    c = 0x8a96a4;
    let r = 0;
    let gg = 0;
    let bb = 0;
    let n = 0;
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const px = finishPx(id, (tx & 7) * 16 + x, (ty & 7) * 16 + y);
        if (!px) continue;
        r += px[0];
        gg += px[1];
        bb += px[2];
        n++;
      }
    if (n) c = (Math.round(r / n) << 16) | (Math.round(gg / n) << 8) | Math.round(bb / n);
    finishCols.set(key, c);
  }
  return c;
}

/** Light haptic tick on phones that support it. */

/** Shown once a session: how to move and resize a picked room. */
let roomTipShown = false;

/** A room's outer rectangle: its floor and the walls round it. */
function outerOf(room: Room): Rect {
  const b = room.bounds;
  return { x: b.x - 1, y: b.y - 1, w: b.w + 2, h: b.h + 2 };
}

/** The handles of a room's outline (world pixels): its corners and the middles of its walls. */
function roomHandles(R: Rect): { k: string; x: number; y: number }[] {
  const x0 = R.x * T;
  const y0 = R.y * T;
  const x1 = (R.x + R.w) * T;
  const y1 = (R.y + R.h) * T;
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  return [
    { k: 'nw', x: x0, y: y0 },
    { k: 'n', x: mx, y: y0 },
    { k: 'ne', x: x1, y: y0 },
    { k: 'e', x: x1, y: my },
    { k: 'se', x: x1, y: y1 },
    { k: 's', x: mx, y: y1 },
    { k: 'sw', x: x0, y: y1 },
    { k: 'w', x: x0, y: my },
  ];
}

/** The room (with walls) whose floor or walls are at this tile: its own floor first, then a wall of it. */
function walledRoomAt(f: Facility, tx: number, ty: number): Room | null {
  const fl = f.floors[0];
  if (tx < 0 || ty < 0 || tx >= fl.width || ty >= fl.height) return null;
  const area = fl.areas[ty * fl.width + tx];
  const walled = f.rooms.filter((r) => !r.outdoor && r.id !== OPEN_GROUND);
  const own = walled.find((r) => r.id === area);
  if (own) return own;
  const t = fl.tiles[ty * fl.width + tx];
  if (t !== TILE.WALL && t !== TILE.GLASS) return null;
  return walled.find((r) => tx >= r.bounds.x - 1 && ty >= r.bounds.y - 1 && tx <= r.bounds.x + r.bounds.w && ty <= r.bounds.y + r.bounds.h) ?? null;
}

/** The finger in tiles, a tile's middle being a whole number (for the layout assist's gentle pull). */
function fingerAt(wx: number, wy: number): { x: number; y: number } {
  return { x: wx / T - 0.5, y: wy / T - 0.5 };
}

/** Whether the eraser would take anything from this tile (the simulation's own rule for erase). */
function erasable(f: Facility, x: number, y: number): boolean {
  const fl = f.floors[0];
  if (x < 0 || y < 0 || x >= fl.width || y >= fl.height) return false;
  const i = y * fl.width + x;
  const fin = fl.finish?.[i] ?? '';
  return !(fl.tiles[i] === TILE.FLOOR && fl.areas[i] === OPEN_GROUND && (fin === '' || (fin === 'void' && f.ground === 'void')));
}

/** Whether laying this finish on this tile changes anything (the simulation's own rule for paintFloor). */
function floorChanges(f: Facility, x: number, y: number, finish: string): boolean {
  const fl = f.floors[0];
  if (x < 0 || y < 0 || x >= fl.width || y >= fl.height) return false;
  const i = y * fl.width + x;

  if (!canLayFinish(f, fl, x, y)) return false;
  if (finish === 'void' && fl.areas[i] !== OPEN_GROUND) return false;
  return (fl.finish?.[i] ?? '') !== finish;
}

function tick(ms: number): void {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* no haptics */
  }
}

const LED_PAD = 14;

/** A blue LED line hugging a sprite's outline, with a soft glow round it (drawn additively). */
/** The tile square under the pen or finger (the editor's next tile, and the pen's hover square). */
export const CURSOR = 0xffffff;

let doorTipShown = false;
let looseTipShown = false;
let charTipShown = false;
let windowTipShown = false;

/** Why someone can't be set down on this tile (the map's side of it; the simulation checks who is there). */
function standProblem(f: Facility | null, x: number, y: number): string | null {
  if (!f) return 'No map';
  const fl = f.floors[0];
  if (x < 0 || y < 0 || x >= fl.width || y >= fl.height) return 'That is off the map';
  const i = y * fl.width + x;
  const t = fl.tiles[i];
  if (t === TILE.DOOR) return 'Not in a doorway: set them down on a floor';
  if ((t !== TILE.FLOOR && t !== TILE.HALL) || isVoidTile(f, fl, i)) return 'People stand on floors: set them down on a floor';
  if (f.objects.some((o) => o.blocking && x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h)) return 'Something is standing there';
  return null;
}

/** One frame of a sprite's texture as a canvas (for tracing its LED outline). */
function frameCanvas(sp: Phaser.GameObjects.Sprite, name: string): HTMLCanvasElement | null {
  try {
    const fr = sp.texture.get(name);
    const src = fr?.source?.image as CanvasImageSource | undefined;
    if (!fr || !src) return null;
    const c = document.createElement('canvas');
    c.width = fr.cutWidth;
    c.height = fr.cutHeight;
    c.getContext('2d')!.drawImage(src, fr.cutX, fr.cutY, fr.cutWidth, fr.cutHeight, 0, 0, fr.cutWidth, fr.cutHeight);
    return c;
  } catch {
    return null;
  }
}

/** The id of a door that is only being tried out in a wall (while dragging one in from the Library). */
const GHOST_DOOR = 'door-ghost';

/** Doors and windows: openings in walls, dragged and placed the same way. */
type Opening = 'door' | 'window';
/** What any door or window record has. */
type OpeningRec = { id: string; kind: string; tiles: Vec2[]; orientation: 'horizontal' | 'vertical'; floorId: string };

/** The door or window style in hand (picked in the Library), if any. */
function inHand(): { type: Opening; kind: string } | null {
  const st = useEditor.getState();
  if (st.tool === 'door' && st.doorKind) return { type: 'door', kind: st.doorKind };
  if (st.tool === 'window' && st.windowKind) return { type: 'window', kind: st.windowKind };
  return null;
}

/** A door or window on its own, square-on, as it is carried. */
function squareArt(type: Opening, kind: string) {
  return type === 'door' ? doorFaceArt(kind, doorWidth(kind)) : windowFaceArt(kind, windowWidth(kind));
}

/** Which wall a door or window would be in, for the loupe: the wall's side and the room (or both rooms). */
function openingPlace(f: Facility, d: OpeningRec): string {
  const look = doorLook(f, d);
  const fl = f.floors[0];
  const t0 = d.tiles[0];
  const areaAt = (x: number, y: number) => (x < 0 || y < 0 || x >= fl.width || y >= fl.height ? '' : fl.areas[y * fl.width + x]);
  // Above (or left of) the wall, and below (or right of) it.
  const [a, b] = d.orientation === 'horizontal' ? [areaAt(t0.x, t0.y - 1), areaAt(t0.x, t0.y + 1)] : [areaAt(t0.x - 1, t0.y), areaAt(t0.x + 1, t0.y)];
  const name = (id: string) => f.rooms.find((r) => r.id === id)?.name ?? f.hallways.find((h) => h.id === id)?.name ?? 'Hallway';
  const sides = d.orientation === 'horizontal' ? [look.back && ['Back wall', b], look.front && ['Front wall', a]] : [look.left && ['Left wall', b], look.right && ['Right wall', a]];
  const got = sides.filter(Boolean) as [string, string][];
  if (got.length === 2) return `${name(a)} ↔ ${name(b)}`;
  if (got.length === 1) return `${got[0][0]} · ${name(got[0][1])}`;
  return 'Wall';
}

/** A door style's width in tiles where the wall allows it. */
function doorWidth(kind: string): number {
  return DOOR_STYLES.find((d) => d.id === kind)?.w ?? 2;
}

/** Why a wall can't go on this tile (the map's own rule for a wall tile), or null. */
function wallCellProblem(f: Facility, x: number, y: number): string | null {
  try {
    applyFacilityEdit(f, { op: 'setTile', x, y, tile: 'wall' });
    return null;
  } catch (err) {
    return (err as Error).message;
  }
}

/** A wall standing on its own and the walls joined to it (not a room's walls), up to a limit. */
function wallRun(f: Facility, x: number, y: number): { x: number; y: number }[] {
  const fl = f.floors[0];
  const W = fl.width;
  const inRoom = (tx: number, ty: number) => !!walledRoomAt(f, tx, ty);
  const seen = new Set<number>([y * W + x]);
  const out: { x: number; y: number }[] = [];
  const todo = [{ x, y }];
  while (todo.length && out.length < 4000) {
    const c = todo.pop()!;
    out.push(c);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = c.x + dx;
      const ny = c.y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= fl.height) continue;
      const i = ny * W + nx;
      if (seen.has(i) || fl.tiles[i] !== TILE.WALL || inRoom(nx, ny)) continue;
      seen.add(i);
      todo.push({ x: nx, y: ny });
    }
  }
  return out;
}

let dropTipShown = false;

/**
 * Where a piece from the Library goes in view: the spot nearest the middle that it may stand on,
 * preferring one clear of other pieces (a rug may still go under furniture, and furniture on a rug).
 */
export function freeSpot(f: Facility, it: { type: FacilityObjectType; w: number; h: number; sprite?: string; blocking?: boolean }, v: { x0: number; y0: number; x1: number; y1: number; cx: number; cy: number }): { x: number; y: number } | null {
  const { w, h } = it;
  const flat = isFlatObject(it);
  const blocking = it.blocking ?? !flat;
  const xs = v.x1 - w >= v.x0 ? [v.x0, v.x1 - w] : [Math.round(v.cx - w / 2), Math.round(v.cx - w / 2)];
  const ys = v.y1 - h >= v.y0 ? [v.y0, v.y1 - h] : [Math.round(v.cy - h / 2), Math.round(v.cy - h / 2)];
  const spots: { x: number; y: number; d: number }[] = [];
  for (let y = ys[0]; y <= ys[1]; y++) for (let x = xs[0]; x <= xs[1]; x++) spots.push({ x, y, d: (x + w / 2 - v.cx) ** 2 + (y + h / 2 - v.cy) ** 2 });
  spots.sort((a, b) => a.d - b.d);
  let fallback: { x: number; y: number } | null = null;
  let checks = 0;
  for (const p of spots) {
    if (checks > 400) break;
    const clear = !f.objects.some((o) => isFlatObject(o) === flat && o.x < p.x + w && p.x < o.x + o.w && o.y < p.y + h && p.y < o.y + o.h);
    if (!clear && fallback) continue;
    checks++;
    if (placementProblem(f, { type: it.type, x: p.x, y: p.y, w, h, blocking, sprite: it.sprite })) continue;
    if (clear) return { x: p.x, y: p.y };
    fallback = { x: p.x, y: p.y };
  }
  return fallback;
}

function ledOutline(src: HTMLCanvasElement, scale: number): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const P = LED_PAD;
  const a = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && a[(y * w + x) * 4 + 3] > 40;
  // Ring thickness in source pixels: one screen pixel at the piece's own density.
  const r = scale < 1 ? 2 : 1;
  const ring = document.createElement('canvas');
  ring.width = w + P * 2;
  ring.height = h + P * 2;
  const rc = ring.getContext('2d')!;
  const img = rc.createImageData(ring.width, ring.height);
  for (let y = -P; y < h + P; y++)
    for (let x = -P; x < w + P; x++) {
      if (solid(x, y)) continue;
      let near = false;
      for (let dy = -r; dy <= r && !near; dy++) for (let dx = -r; dx <= r && !near; dx++) if (solid(x + dx, y + dy)) near = true;
      if (!near) continue;
      const i = ((y + P) * ring.width + x + P) * 4;
      img.data[i] = 206;
      img.data[i + 1] = 228;
      img.data[i + 2] = 255;
      img.data[i + 3] = 255;
    }
  rc.putImageData(img, 0, 0);
  const out = document.createElement('canvas');
  out.width = ring.width;
  out.height = ring.height;
  const oc = out.getContext('2d')!;
  // Glow first (blurred copies), then the crisp LED line on top.
  // A wide soft halo, a tighter bright glow, then the crisp LED line on top.
  for (const [blur, passes] of [
    [6 / scale, 3],
    [2.5 / scale, 2],
  ] as const) {
    oc.save();
    oc.filter = `blur(${blur}px)`;
    for (let i = 0; i < passes; i++) oc.drawImage(ring, 0, 0);
    oc.restore();
  }
  oc.globalCompositeOperation = 'source-atop';
  oc.fillStyle = 'rgb(98, 168, 255)';
  oc.fillRect(0, 0, out.width, out.height);
  oc.globalCompositeOperation = 'source-over';
  oc.drawImage(ring, 0, 0);
  oc.globalAlpha = 0.6;
  oc.drawImage(ring, 0, 0);
  return out;
}
