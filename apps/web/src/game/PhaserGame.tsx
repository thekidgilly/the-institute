import Phaser from 'phaser';
import { useEffect, useRef } from 'react';
import { loadLicensed } from './licensed';
import { loadWallMaterials } from './front/wallMaterials';
import { loadFx } from './fx';
import { FacilityScene } from './FacilityScene';

let sceneRef: FacilityScene | null = null;

/** The live scene, if mounted (used by recording and the end-to-end checks). */
export function getScene(): FacilityScene | null {
  return sceneRef;
}

/** Centre the map on a tile (used by panels). */
export function focusMap(x: number, y: number, zoom?: number): void {
  sceneRef?.focus({ x, y }, zoom);
}

/** Fly to a room and frame it in the part of the map the panels leave visible. */
export function focusRoom(roomId: string): void {
  sceneRef?.focusRoom(roomId);
}

/** The Phaser canvas. Mounted once and kept alive while panels open and close around it. */
export function PhaserGame() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!host.current) return;
    let game: Phaser.Game | null = null;
    let ro: ResizeObserver | null = null;
    let cancelled = false;
    const el = host.current;
    // Wait for the bundled fonts so map labels render in the right typeface.
    const fontsReady = document.fonts?.ready ?? Promise.resolve();
    // The licensed art atlas (when this build has it) must be ready before the map is painted.
    void Promise.all([Promise.race([fontsReady, new Promise((r) => setTimeout(r, 1500))]), loadLicensed(), loadFx(), loadWallMaterials(import.meta.env.BASE_URL ?? '/')]).then(() => {
      if (cancelled) return;
      const scene = new FacilityScene();
      game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: el,
      backgroundColor: '#0b0c0a',
      pixelArt: true,
      antialias: false,
      scale: { mode: Phaser.Scale.RESIZE, width: el.clientWidth || 800, height: el.clientHeight || 600 },
      scene: [scene],
      banner: false,
      fps: { target: 60 },
      input: { mouse: { preventDefaultWheel: true }, activePointers: 3 },
    });
      sceneRef = scene;
      // Turning a phone, opening panels: follow the host's real size, not only window resizes.
      ro = new ResizeObserver(() => game?.scale.refresh());
      ro.observe(el);
    });
    return () => {
      cancelled = true;
      ro?.disconnect();
      sceneRef = null;
      game?.destroy(true);
    };
  }, []);
  return <div className="canvas-host" ref={host} />;
}
