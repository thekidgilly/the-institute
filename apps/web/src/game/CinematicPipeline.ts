import Phaser from 'phaser';
import { CINEMATIC_FRAG } from './art/cinematicShader';

export const CINEMATIC_KEY = 'InstituteCinematic';

/**
 * Camera post-process for the cinematic grade (see art/cinematicShader.ts). WebGL only; the
 * scene skips it on the Canvas renderer. Because it runs on the camera, recordings made from the
 * game canvas include it.
 */
export class CinematicPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  strength = 1;
  alarm = 0;
  top = 1;
  /** Camera viewport in canvas pixels; null = the whole canvas. */
  rect: [number, number, number, number] | null = null;

  constructor(game: Phaser.Game) {
    super({ game, name: CINEMATIC_KEY, fragShader: CINEMATIC_FRAG });
  }

  override onPreRender(): void {
    this.set1f('uTime', this.game.loop.time / 1000);
    this.set2f('uResolution', this.renderer.width, this.renderer.height);
    this.set1f('uStrength', this.strength);
    this.set1f('uAlarm', this.alarm);
    this.set1f('uTop', this.top);
    const r = this.rect ?? [0, 0, this.renderer.width, this.renderer.height];
    this.set4f('uRect', r[0], r[1], Math.max(1, r[2]), Math.max(1, r[3]));
  }
}
