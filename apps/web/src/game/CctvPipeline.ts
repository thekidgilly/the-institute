import Phaser from 'phaser';
import { CCTV_FRAG } from './art/cctvShader';

export const CCTV_KEY = 'InstituteCctv';

/**
 * Post-process for one surveillance monitor (see art/cctvShader.ts): tilt plus the CCTV look,
 * clipped to the monitor's own rectangle. Each wall camera gets its own instance. WebGL only.
 */
export class CctvPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  rect: [number, number, number, number] = [0, 0, 1, 1];
  pitch = 0.45;
  depthK = 1;
  seed = 0;
  alarm = 0;
  signal = 1;
  top = 1;

  constructor(game: Phaser.Game) {
    super({ game, name: CCTV_KEY, fragShader: CCTV_FRAG });
  }

  override onPreRender(): void {
    this.set2f('uResolution', this.renderer.width, this.renderer.height);
    this.set4f('uRect', this.rect[0], this.rect[1], Math.max(1, this.rect[2]), Math.max(1, this.rect[3]));
    this.set1f('uTop', this.top);
    this.set1f('uPitch', this.pitch);
    this.set1f('uDepthK', this.depthK);
    this.set1f('uTime', this.game.loop.time / 1000);
    this.set1f('uSeed', this.seed);
    this.set1f('uAlarm', this.alarm);
    this.set1f('uSignal', this.signal);
  }
}
