import Phaser from 'phaser';
import { PERSPECTIVE_FRAG } from './art/perspectiveShader';

export const PERSPECTIVE_KEY = 'InstitutePerspective';

/**
 * Camera post-process that tilts the flat map into a perspective view (see
 * art/perspectiveShader.ts). It runs before the cinematic grade, so the grade's vignette and
 * grain stay square to the frame. WebGL only.
 */
export class PerspectivePipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  pitch = 0;
  depthK = 1;
  focus = 1;
  top = 1;
  fog: [number, number, number] = [0.5, 0.56, 0.62];
  /** Camera viewport in canvas pixels; null = the whole canvas. */
  rect: [number, number, number, number] | null = null;

  constructor(game: Phaser.Game) {
    super({ game, name: PERSPECTIVE_KEY, fragShader: PERSPECTIVE_FRAG });
  }

  override onPreRender(): void {
    this.set2f('uResolution', this.renderer.width, this.renderer.height);
    this.set1f('uPitch', this.pitch);
    this.set1f('uDepthK', this.depthK);
    this.set1f('uTop', this.top);
    this.set1f('uFocus', this.focus);
    this.set3f('uFog', this.fog[0], this.fog[1], this.fog[2]);
    const r = this.rect ?? [0, 0, this.renderer.width, this.renderer.height];
    this.set4f('uRect', r[0], r[1], Math.max(1, r[2]), Math.max(1, r[3]));
  }
}
