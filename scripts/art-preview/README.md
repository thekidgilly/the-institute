# Art preview

A look-development page that runs the real simulation (local behaviour) and draws it with the same
art and lighting modules as the Phaser scene (`apps/web/src/game/art/`), composited in Canvas 2D
plus the cinematic shader. Use it to iterate on tiles, furniture, sprites and lighting without the
rest of the app.

```bash
npx esbuild scripts/art-preview/preview.ts --bundle --format=iife --outfile=scripts/art-preview/preview.js \
  --alias:@institute/shared=./packages/shared/src/index.ts \
  --alias:@institute/sim=./packages/sim/src/index.ts \
  --alias:@institute/ai/local=./packages/ai/src/local/index.ts
npx serve scripts/art-preview   # or open index.html directly
```

`window.shot({ ticks, zoom, x, y, follow, event, minutes })` renders a single still (used for
screenshots); `window.sheets()` lays out every character sheet and portrait.

The game itself does not use this page. Differences from the game: room plates are drawn in
screen space here, and the lightmap is upscaled at world resolution rather than screen resolution.
