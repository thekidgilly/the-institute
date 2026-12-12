/**
 * The surveillance wall inside the Phaser scene: one extra camera per monitor, placed at the
 * rectangle the wall's DOM measured, each with its own CCTV post-process. While the wall is up the
 * main camera is hidden, so the GPU only draws the monitors.
 */
import Phaser from 'phaser';
import type { Facility, FacilityFloor } from '@institute/shared';
import { T as TILE_PX } from './art/facilityArt';
import { useSurveillance } from '../store/surveillance';
import { CCTV_KEY, CctvPipeline } from './CctvPipeline';
import { wallPose } from './camera/surveillance';
import { proj as iso, SPAN_PX as ISO_SPAN_PX } from './front/front';

/** Must match FacilityScene's DEPTH_K so wall sprites stand up the same way. */
export const WALL_DEPTH_K = 0.9;

interface Monitor {
  cam: Phaser.Cameras.Scene2D.Camera;
  fx?: CctvPipeline;
  feed: string;
}

export interface RigHost {
  scene: Phaser.Scene;
  facility(): Facility | undefined;
  floor(): FacilityFloor | undefined;
  /** Interface objects that monitors must not show (names, rings, plates, bubbles...). */
  decor(): Phaser.GameObjects.GameObject[];
  alarm(): number;
}

export class SurveillanceRig {
  private monitors: Monitor[] = [];
  private on = false;
  private ignored = new Set<Phaser.GameObjects.GameObject>();
  readonly T = TILE_PX;

  constructor(private host: RigHost) {}

  get active(): boolean {
    return this.on;
  }

  /** Viewport of a monitor camera, for the recorder (canvas pixels). */
  viewport(slot: number): { x: number; y: number; w: number; h: number } | null {
    const m = this.monitors[slot];
    return m ? { x: m.cam.x, y: m.cam.y, w: m.cam.width, h: m.cam.height } : null;
  }

  update(time: number): void {
    const s = useSurveillance.getState();
    const scene = this.host.scene;
    const facility = this.host.facility();
    const want = s.open && !!facility;
    if (!want) {
      if (this.on) this.teardown();
      return;
    }
    if (!this.on) {
      this.on = true;
      scene.cameras.main.setVisible(false);
    }
    const n = s.layout;
    // Create or destroy monitor cameras to match the layout.
    while (this.monitors.length < n) this.monitors.push(this.createMonitor());
    while (this.monitors.length > n) this.destroyMonitor(this.monitors.pop()!);
    // Newly created interface objects (a character arrived) must be hidden on every monitor too.
    const decor = this.host.decor();
    const fresh = decor.filter((o) => !this.ignored.has(o));
    if (fresh.length) {
      for (const m of this.monitors) m.cam.ignore(fresh);
      for (const o of fresh) this.ignored.add(o);
    }
    for (let i = 0; i < n; i++) {
      const m = this.monitors[i];
      const r = s.rects[i];
      if (!r || r.w < 4 || r.h < 4) {
        m.cam.setVisible(false);
        continue;
      }
      m.cam.setVisible(true);
      if (m.cam.x !== r.x || m.cam.y !== r.y || m.cam.width !== r.w || m.cam.height !== r.h) m.cam.setViewport(r.x, r.y, r.w, r.h);
      const cam = facility!.cameras.find((c) => c.id === s.feeds[i]);
      if (m.fx) {
        m.fx.rect = [r.x, r.y, r.w, r.h];
        m.fx.signal = cam ? 1 : 0;
        m.fx.alarm = this.host.alarm();
        m.fx.seed = i * 0.137;
      }
      if (!cam) continue;
      // The front-facing art has one angle: monitors pan, zoom and lean back slightly; the CCTV
      // pass adds the tilt, the lens and the security-feed look.
      const pose = wallPose(cam, facility!, time / 1000, s.zoom[i] ?? 1);
      if (m.fx) {
        m.fx.pitch = pose.pitch;
        m.fx.depthK = 1;
      }
      m.cam.setZoom(Math.min(r.w, r.h) / (pose.span * ISO_SPAN_PX));
      m.cam.setRotation(0);
      const c = iso(pose.x, pose.y);
      m.cam.centerOn(c.x, c.y);
      m.feed = cam.id;
    }
  }

  /** Sprite stretch that stands characters up for the wall's shared tilt. */
  stretch(): number {
    return 1;
  }

  private createMonitor(): Monitor {
    const scene = this.host.scene;
    const cam = scene.cameras.add(0, 0, 4, 4, false, `wall-${this.monitors.length}`);
    cam.setBackgroundColor('#020302');
    cam.setRoundPixels(true);
    const decor = this.host.decor();
    cam.ignore(decor);
    for (const o of decor) this.ignored.add(o);
    let fx: CctvPipeline | undefined;
    const r = scene.renderer;
    if (r instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      try {
        if (!r.pipelines.postPipelineClasses.has(CCTV_KEY)) r.pipelines.addPostPipeline(CCTV_KEY, CctvPipeline);
        cam.setPostPipeline(CCTV_KEY);
        const p = cam.getPostPipeline(CCTV_KEY);
        fx = (Array.isArray(p) ? p[0] : p) as CctvPipeline;
      } catch (e) {
        console.warn('CCTV look unavailable:', e);
      }
    }
    return { cam, fx, feed: '' };
  }

  private destroyMonitor(m: Monitor): void {
    this.host.scene.cameras.remove(m.cam, true);
  }

  private teardown(): void {
    for (const m of this.monitors) this.destroyMonitor(m);
    this.monitors = [];
    this.ignored.clear();
    this.on = false;
    this.host.scene.cameras.main.setVisible(true);
  }

  destroy(): void {
    if (this.on) this.teardown();
  }
}
