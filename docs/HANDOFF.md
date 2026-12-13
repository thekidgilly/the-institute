# Handoff: Artificial Kontrol (AK-Ultra, code name THE INSTITUTE)

_Written 2026-12-12 for the next chat. Paste the prompt below into the new chat._

## Prompt for the new chat

> You're taking over work on my game, Artificial Kontrol (repo `thekidgilly/the-institute`, branch `main`).
> Read `docs/HANDOFF.md` first, then `docs/DEVLOG.md` for history. We're in the middle of the
> **32 px uniform art pass** (section "Where we are" below). Do steps 1–4 of "Next steps" in order,
> check each in the browser on a phone-sized screen, then merge to `main` and push so my app updates.
> Ask me before anything destructive. I'm on my phone (Android, S Pen), so keep replies short.

## The project

- Monorepo: `apps/web` (Vite + React + Phaser 3 + Capacitor Android), `apps/server` (Fastify), `packages/shared`
  (types, facility layout, map edits, templates), `packages/sim` (simulation engine, Director commands), `packages/ai`
  (Kimi/OpenAI brains).
- Every push to `main` runs `.github/workflows/build.yml`: tests, typecheck, downloads the private art atlas, builds the
  web app + Android APK, publishes `updates/latest.json` on GitHub Pages (version `1.0.<run>`). The phone app updates
  itself from that. Latest live: **1.0.26**. A Maven "429 Too Many Requests" in the APK step is a transient rate limit:
  just push again.
- Map edits are Director commands `{ type: 'editFacility', edit }` handled by `applyFacilityEdit` in
  `packages/shared/src/facility/edit.ts` (add, move, remove, restore, setTile, paintFloor, setRoom, addDoor, removeDoor,
  restoreDoor, setDoorKind, replace, buildRoom, removeRoom, setObject, initGrounds). All undoable.
- Grid: 1 tile = 16 world px (`T` in `apps/web/src/game/front/front.ts`). Art-pack frames are composed at 32 px per tile
  and shown at half size (`ObjectArt.scale`).

## Licensed art and secrets (important)

- Pack files and the atlas are **never committed** (licences forbid redistribution; several forbid AI training).
  `apps/web/public/licensed/` is gitignored. The atlas is built by `scripts/licensed/build_atlas.py
  <packs dir> <out dir> [<current atlas dir>]` (the third argument carries over frames from packs not present) and
  uploaded to the private Supabase bucket `licensed-assets` via
  `PUT https://opmgtmdscajscfuewrbf.supabase.co/functions/v1/licensed-assets?file=atlas.png` (and `atlas.json`) with
  header `x-assets-token`. The token is the GitHub secret `LICENSED_ASSETS_TOKEN`; ask Mike for it if needed, never
  print it. CI downloads the atlas the same way. Packs used: craftpix trees/crystals/guild hall, Modern Hospital props,
  LandOfPixels lab, dylestorm cyberpunk interior, Sci-fi Facility Builder, LabNPCs (hazmat staff), 0-mem0ry Post Apoc
  Shelter / Fancy Mansion / Professional Kitchen, Cainos top-down basic, MinZiin TopDown Vehicles (CC BY, credited in
  Settings), Anokolisa World Build 0.4 (crops in `scripts/licensed/world_build_crops.json`).
- Special effects are **PVFX Foundry, CC0**: their atlas *is* committed (`apps/web/public/fx/fx.png` + `fx.json`, built by
  `scripts/fx/build_fx.py <pvfx dir> <out>`).
- Kimi API key lives only in the Supabase function secret `MOONSHOT_API_KEY`. Never commit `.env`. The Android keystore
  `apps/web/android/app/institute.keystore` is committed on purpose.

## What exists now (main, 1.0.26 + this handoff commit)

- **Maps** (burger menu): New (blank 160×104 open-grass map, 32×32 grass tile `game/front/grass32.ts`, everyone but the
  Head Doctor archived), Save/Load (layout-only snapshots in localStorage, `apps/web/src/store/maps.ts`), original
  facility. `Facility.site === 'open'` marks scratch maps (`siteOf()` in `packages/shared/src/facility/site.ts`).
- **Build tab** (Library): 18 room/area templates in `packages/shared/src/facility/blank.ts` (`ROOM_TEMPLATES`), drawn by
  dragging on open ground (`MapEditor` tool `'room'`), auto walls + door + furniture; "Take down this room" in the room
  sheet. Walls/doors tools; floors tab with 18 finishes (`game/front/finishes.ts`).
- **Editing**: map editor lock in the burger menu (default locked); tap a piece → compact item sheet, cyan LED outline glow
  (`ledOutline` in `MapEditor.ts`), camera glides the piece above the sheet (`FacilityScene.reveal`); doors are editable
  (DoorPanel); everything on the campus grounds is a `grounds` piece (`game/front/groundsArt.ts`).
- **Rooms**: one tap flashes the outline, double tap opens the room sheet (rename, lights, doors, send people, floor,
  events). No names on the map.
- **Library**: tabs Characters / Build / Floors / Furniture / Kitchen / Tech & lab / Security / Ceremony / Decor /
  Outdoors / Effects (`apps/web/src/editor/catalog.ts` `GROUPS`), Manage mode to hide pieces. Isometric/slanted pieces
  were removed.
- **Effects**: 58 animated effects (type `fx`, sprite `fx:<id>`), timing per piece (`FacilityObject.fx`: always / every N s
  / night / events / experiment / manual, speed, Play now) run by `FacilityScene.updateFx`.
- Pen hover shows a soft white dot (`game/front/penDot.ts`).

## Where we are: the 32 px uniform art pass

Goal (Mike): every asset the same pixel size and the right real-world size when placed, so the whole game looks like one
set. Agreed rule: **1 tile = 32×32 art pixels; a person is 1 tile wide and about 2 tiles tall; every piece has a
realistic footprint.**

Done in this commit (size check, step 1):
- `apps/web/src/game/licensed.ts` `PACK_SCALE`: per-pack scale measured against a 2-tile person (kitchen `kt_` and
  shelter `sh_` ×0.5, cyberpunk ×1.4, World Build furniture ×0.8). `artDensity()` folds it in.
- `apps/web/src/game/front/furniture.ts` `licensedArt`: whole-pixel drawing, size-check factor applied to the finished
  image (`ex` → `ObjectArt.scale`), so pixels stay crisp.
- `apps/web/src/editor/catalog.ts` `fitFootprint`: each pack piece's footprint comes from its own art (width in tiles,
  depth for beds/tables/rugs/vehicles), plus a few name fixes.
- The review sheet generator is a Playwright script (see "Checking"): every Library piece next to today's character and
  a gold 2-tile person outline.

Findings: today's characters are only ~1.4 tiles tall (the `mini()` painter in `game/iso/isoCharacters.ts` draws a
16×22 logical figure), and our own painted furniture (`paintFrontObject` painters in `furniture.ts`: lectern, flag,
candelabra, altar, desks, etc.) is drawn for that small character at 16 px per tile. Both look small next to pack art.

## Status (later on 2026-12-12)

- 1.0.30: everyone rebuilt on the World Build character body (see the devlog): house outfit of white tee and grey
  sweats, 3 skin tones, 5 hairstyles each, facial hair, the hazmat staff; 16-column sheets; premium name plates;
  open maps buildable everywhere (144 x 288). The Head Doctor still wears the old robe sheet: his new cloak
  (pointed hood, shoulder mantle, open panels, slippers; prototype in the working notes, not in the repo) comes next,
  floors and walls at 32 px are done (1.0.33, refine32.ts) and sleepers lie at full length. Left: the cloak.

Steps 1, 2 and the furniture part of 3 are done and released (see DEVLOG "32 px art pass"). Mike approved the new
characters. Left from step 3: **floors and walls at 32 px** (Mike: next release). Plan: render floors per room (or in
chunks of at most 2048 px) at 32 px per tile with 32-px tile patterns (refTile/finishPx rewritten for 32-px tiles),
shown at half size under a wall layer; keep door beams and shading; watch phone texture limits (4096 px max).

## Next steps (original plan; 1, 2 and the furniture part of 3 are done)

1. **Facility grade filter** on all pack art, applied once when the atlas is built (add to `build_atlas.py`, re-upload
   the atlas): one shared outline colour `#11111a` round every piece, saturation ×0.82, contrast ×1.08 around mid grey,
   cool shadow tint (towards `#1a2440` in the darks). The prototype is in this handoff's chat (Python, PIL, colorsys);
   reproduce it as a function and apply it to every frame except `hazmat_*` (characters) and vehicles if it looks off.
   Do the same to the effects atlas only if it helps (probably not: effects glow).
2. **Characters to 2 tiles tall at 32 px detail**: redraw the `mini()` sheets (and `hazmatSheet`, the Head Doctor's robe
   sheet, the seated stream-cam figure) at 32 px per tile, about 32 wide × 64 tall art pixels per frame, shown at half
   size. Keep the facings (down, left, right, up), walk cycle, sit and lie poses, and the clothing/mask options. Check
   name labels, rings, bubbles and seat/bed alignment (`FOOT_Y`, `SPRITE_SCALE`). Send Mike a mockup before swapping.
3. **Our painted pieces at the same size**: for each painted type in `furniture.ts`, either map it to a pack frame in
   `licensedPick` or redraw it at 32 px per tile and scale. Priority: ceremony (lectern, podium, flag, altar,
   candelabra, banner, obelisk, brazier, hooded statue, stage), command (consoles, CRT banks, monitor wall), seating,
   desks, beds. Then floors and walls: draw them as repeating 32×32 tiles (like `grass32.ts`) instead of one big
   16 px/tile painting in `game/front/building.ts`.
4. **Release**: tests (`npx vitest run`), typecheck (`npm run typecheck`), browser checks, update `docs/DEVLOG.md`,
   merge to `main`, push (`git -c push.negotiate=true push origin main`), wait for the Actions run and confirm
   `https://thekidgilly.github.io/the-institute/updates/latest.json` shows the new version.

Also still open: the 32 px redraw of the original campus building's floors/walls (step 3 covers it); Kimi prices for
cost tracking are unknown (costs show $0); LabNPCs.png licence was unknown until Mike said the jumpsuit sprites are
free to use.

## Checking

- Dev server: `cd apps/web && npx vite --mode standalone --port 5173 --host 127.0.0.1`, open `/?local` with
  `localStorage['institute.cloud.offline']='1'` (and `institute.build.unlocked='1'` to edit).
- Playwright: `/opt/npm-tools/node_modules/playwright/index.mjs`, Chromium with
  `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`, phone viewport 390×844, `hasTouch`, `isMobile`.
  Debug handle: `window.__INSTITUTE__.store / .scene()` (`scene().mapEditor`, `scene().cameras.main`).
- In a fresh workspace without network, `@capacitor/filesystem` and `fflate` may be missing for the dev server; stub them
  in `node_modules` locally (never commit) or install them.
- Size sheet: in the page, `await import('/src/editor/catalog.ts')` and `/src/game/front/furniture.ts`, paint each
  `catalog()` item with `paintFrontObject` at 2× on a grid with a 2-tile person outline.
