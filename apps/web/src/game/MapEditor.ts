import type { CatalogItem } from '../editor/catalog';
/**
 * The map editor's hands on the map: a ghost of the piece being placed (green when it fits, red
 * with the reason when it does not), picking and dragging furniture, and painting walls. Every
 * change is sent as an `editFacility` Director command; the simulation validates it again, saves
 * it and keeps it undoable. Renderer and interface only.
 */
import Phaser from 'phaser';
import { isFlatObject, placementProblem, TILE, type Facility, type FacilityEdit, type FacilityObject, type FacilityObjectType } from '@institute/shared';
import { useEditor } from '../store/editor';
import { useStore } from '../store/store';
import { T } from './front/front';
import { objectKey, paintFrontObject } from './front/furniture';

const OK = 0x7dffb0;
const BAD = 0xff5a4a;

export interface EditorHost {
  scene: Phaser.Scene;
  facility(): Facility | null;
  /** Hide a piece's own images while the editor draws it under the finger. */
  setHidden(id: string, hidden: boolean): void;
}

interface Drag {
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
  private painted = new Set<string>();
  private last = { x: -1, y: -1 };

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

  private placeAt(tx: number, ty: number, w: number, h: number) {
    // The pointer holds the piece by the middle of its front edge.
    return { x: tx - Math.floor((w - 1) / 2), y: ty - (h - 1) };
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
    if (st.tool === 'wall' || st.tool === 'floor') {
      this.painting = true;
      this.painted.clear();
      this.paint(tx, ty, st.tool);
      return true;
    }
    if (st.tool === 'finish' && st.finish) {
      this.painting = true;
      this.painted.clear();
      this.lay(tx, ty);
      return true;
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
    const st = useEditor.getState();
    if (this.painting && (st.tool === 'wall' || st.tool === 'floor')) {
      this.paint(tx, ty, st.tool);
      return true;
    }
    if (this.painting && st.tool === 'finish') {
      this.lay(tx, ty);
      return true;
    }
    if (this.dragging) {
      const d = this.dragging;
      d.wx = wx;
      d.wy = wy;
      // Land on the tile nearest to where the piece is held (not where the finger's tile is).
      d.x = Math.round((wx - d.gx) / T);
      d.y = Math.round((wy - d.gy) / T);
      if (!d.moved && Math.hypot(wx - d.gx - d.x0 * T, wy - d.gy - d.y0 * T) > 3) {
        d.moved = true;
        this.host.setHidden(d.id, true);
      }
      return true;
    }
    return false;
  }

  /** The dragged piece's screen-edge scroll: how far the camera should drift this frame. */
  edgeScroll(px: number, py: number, w: number, h: number): { dx: number; dy: number } {
    if (!this.dragging?.moved) return { dx: 0, dy: 0 };
    const m = 48;
    const f = (v: number, max: number) => (v < m ? -(m - v) / m : v > max - m ? (v - (max - m)) / m : 0);
    return { dx: f(px, w) * 6, dy: f(py, h) * 6 };
  }

  /** Pointer released without a pan. Returns true when the editor handled it as a click. */
  up(wx: number, wy: number): boolean {
    if (!this.active) return false;
    const st = useEditor.getState();
    const tx = Math.floor(wx / T);
    const ty = Math.floor(wy / T);
    if (this.painting) {
      this.painting = false;
      return true;
    }
    if (this.dragging) {
      const d = this.dragging;
      this.dragging = null;
      const f = this.host.facility();
      const o = f?.objects.find((x) => x.id === d.id);
      const changed = !!o && (o.x !== d.x || o.y !== d.y);
      if (!o || !changed || !d.moved) {
        this.host.setHidden(d.id, false);
        return true;
      }
      if (placementProblem(f!, { ...o, x: d.x, y: d.y }, o.id)) {
        // Not allowed there: glide back home.
        this.pending = { id: d.id, x: d.x0, y: d.y0, t: -1 };
        return true;
      }
      // Keep drawing it where it was dropped until the map catches up.
      this.pending = { id: d.id, x: d.x, y: d.y, t: performance.now() };
      void this.send({ op: 'move', id: d.id, x: d.x, y: d.y }).then((ok) => {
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
      const p = this.placeAt(tx, ty, it.w, it.h);
      void this.send({ op: 'add', object: { type: it.type, x: p.x, y: p.y, w: it.w, h: it.h, variant: it.variant, sprite: it.sprite, label: it.licensed ? it.name : undefined } }).then((ok) => {
        if (ok) useEditor.getState().cancel();
      });
      return true;
    }
    if (st.tool === 'door' || st.tool === 'door-move') {
      void this.placeDoor(tx, ty);
      return true;
    }
    // Select: a tap on a piece opens its settings; anywhere else goes on to the room or person.
    // With building locked (the burger menu), furniture ignores taps.
    if (!st.unlocked) return false;
    // Doors: the door tile, or the wall face just above a door in a back wall.
    const f0 = this.host.facility();
    const door = f0?.doors.find((d) => d.tiles.some((t) => t.x === tx && (t.y === ty || (d.orientation === 'horizontal' && t.y === ty + 1))));
    if (door) {
      st.selectDoor(door.id);
      useStore.getState().select(null);
      return true;
    }
    if (st.doorId) st.selectDoor(null);
    // Standing pieces first; with nothing standing there, flat ones (courts, pads, roofs, rugs).
    const o = this.objectAt(wx, wy, true) ?? this.objectAt(wx, wy);
    if (o) {
      st.select(o.id);
      useStore.getState().select(null);
      return true;
    }
    if (st.selectedId) st.select(null);
    return false;
  }

  /** Add a door where the wall was tapped; when moving one, then take the old one out. */
  private async placeDoor(tx: number, ty: number): Promise<void> {
    const st = useEditor.getState();
    const f = this.host.facility();
    if (!f) return;
    // A tap on the wall face below a back wall's top counts as that wall.
    const fl = f.floors[0];
    const wallAt = (x: number, y: number) => x >= 0 && y >= 0 && x < fl.width && y < fl.height && fl.tiles[y * fl.width + x] === TILE.WALL;
    const y = wallAt(tx, ty) ? ty : wallAt(tx, ty - 1) ? ty - 1 : ty;
    const old = st.tool === 'door-move' ? f.doors.find((d) => d.id === st.doorId) : undefined;
    const r = await useStore.getState().run({ type: 'editFacility', edit: { op: 'addDoor', x: tx, y, kind: old?.kind } }, old ? undefined : 'Door added');
    if (!r.ok) return;
    if (old) {
      const rm = await useStore.getState().run({ type: 'editFacility', edit: { op: 'removeDoor', id: old.id } }, 'Door moved');
      if (!rm.ok) await useStore.getState().run({ type: 'undo' });
    }
    useEditor.getState().cancel();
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
    } else cells.push({ x: tx, y: ty, finish: st.finish.id });
    void this.send({ op: 'paintFloor', cells });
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

  private paint(tx: number, ty: number, tool: 'wall' | 'floor'): void {
    const k = `${tx},${ty}`;
    if (this.painted.has(k)) return;
    this.painted.add(k);
    void this.send({ op: 'setTile', x: tx, y: ty, tile: tool });
  }

  /** Remove, nudge or duplicate the selected piece (keyboard and panel buttons). */
  /** Swap the selected piece for a library piece at the same spot (put back if the new one does not fit). */
  async replaceSelected(it: CatalogItem): Promise<void> {
    const st = useEditor.getState();
    const o = st.selectedId ? this.host.facility()?.objects.find((x) => x.id === st.selectedId) : null;
    if (!o) return;
    if (!(await this.send({ op: 'remove', id: o.id }))) return;
    const ok = await this.send({ op: 'add', object: { type: it.type, x: o.x, y: o.y, w: it.w, h: it.h, variant: it.variant, sprite: it.sprite, label: it.licensed ? it.name : undefined } });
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

  /** Draw the ghost, the selection box and the wall brush. Called every frame. */
  update(): void {
    const st = useEditor.getState();
    const g = this.box;
    g.clear();
    const f = this.host.facility();
    if (!this.active || !f) {
      this.ghost?.setVisible(false);
      return;
    }
    let ghost: { type: FacilityObjectType; x: number; y: number; w: number; h: number; variant?: number; sprite?: string; id?: string } | null = null;
    let ignore: string | undefined;
    if (st.tool === 'place' && st.item) {
      const p = this.placeAt(this.last.x, this.last.y, st.item.w, st.item.h);
      ghost = { ...st.item, ...p };
    } else if (this.dragging?.moved || this.pending) {
      this.updateDrag(f);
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
    const sel = st.selectedId ? f.objects.find((o) => o.id === st.selectedId) : null;
    if (sel && !this.dragging) {
      const art = paintFrontObject(sel);
      const k = art.scale ?? 1;
      g.lineStyle(1, 0xe8b838, 1).strokeRect(sel.x * T - art.ox * k + 0.5, sel.y * T - art.oy * k + 0.5, art.base.width * k - 1, art.base.height * k - 1);
      g.lineStyle(1, 0xe8b838, 0.5).strokeRect(sel.x * T + 0.5, sel.y * T + 0.5, sel.w * T - 1, sel.h * T - 1);
    }
    if (st.tool === 'wall' || st.tool === 'floor') {
      const fl = f.floors[0];
      const t = this.last;
      if (t.x >= 0 && t.y >= 0 && t.x < fl.width && t.y < fl.height) {
        const code = fl.tiles[t.y * fl.width + t.x];
        const can = st.tool === 'wall' ? code === TILE.FLOOR || code === TILE.HALL : code === TILE.WALL;
        g.lineStyle(1, can ? OK : 0x8a8a94, 1).strokeRect(t.x * T + 0.5, t.y * T + 0.5, T - 1, T - 1);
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
    const { art, key } = this.art(o);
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
      why = placementProblem(f, { ...o, x: d.x, y: d.y }, o.id);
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
