# Handoff: Artificial Kontrol

_Updated 2026-12-13 at version **1.0.43**. Read this first, then the newest entries of `docs/DEVLOG.md`._

Artificial Kontrol (formerly AK-Ultra / The Institute) is a top-down pixel-art AI character simulation and
facility builder. The owner, Mike, works mostly from an Android phone with an S Pen: keep replies short and
plain, show mockups before big visual changes, keep in-app wording short (no explanatory filler), and ask
before merging or pushing to `main` unless he says "merge and push".

## Private Library atlas

Experimental Lab Equipment Set A adds 18 individually placeable props under Tech & security → Lab equipment and in Packs. The collection totals 6,792 entries. Supply the approved `Artificial_Kontrol_Experimental_Lab_A.zip` alongside the original archives when rebuilding. Set A retains its approved pixels, 32 pixels per tile and per-item base footprints. Its frames occupy a separate shelf below the previous atlas.

## Repo, builds, releases

- GitHub `thekidgilly/the-institute` (public). Work on `main`; `front-view-wip` is kept equal to `main`.
- Every push to `main` runs `.github/workflows/build.yml`: tests, typecheck, web build, Android APK, and
  publishes version `1.0.<run number>` to GitHub Pages. The phone app updates itself from
  `https://thekidgilly.github.io/the-institute/updates/latest.json`; the web version is the Pages root.
- A Maven "429 Too Many Requests" in the APK step is a transient rate limit: push again.
- Android manifest changes (permissions) only take effect with a newly installed APK, not an in-app update.
- In-app updates (`apps/web/src/cloud/updates.ts`, packed by `apps/web/scripts/pack-update.mjs`) install into a
  fresh folder, verify every file against `bundle.json`, are kept only after `started()` and repair themselves if
  files are missing. `latest.json` has `url` (a small core zip for apps up to 1.0.51) and `full`. Never clear
  update folders while a download is being written. That is what left the app stuck on the boot screen after 1.0.51.
- The app starts on a blank black map (`createBlankWorld`); there are no built-in maps. Characters come
  from the Library's Characters tab: ready-made looks (`appearance.look`), each a finished sheet in
  the private `characters` atlas (`scripts/licensed/temple_characters.py`, `apps/web/src/editor/looks.ts`).
- The game is saved on the device packed (`institute.world.v2`, see `apps/web/src/store/packing.ts`). The Director
  log keeps whole maps for undo only for the last six map swaps (`trimMapSnapshots`). Keep the save well under the
  phone's roughly 5 MB limit.

## Code map

- `packages/shared`: types (`src/types/facility.ts`), map edits (`src/facility/edit.ts`: add, move, remove,
  setTile, setTiles, paintFloor, buildRoom, removeRoom, addDoor..., setAmbient, replace; every edit returns
  its inverse for undo), blank maps and room templates (`src/facility/blank.ts`).
- `packages/sim`: the simulation engine and Director commands (`src/director.ts`, `src/engine.ts`,
  `src/grid.ts` for walkability).
- `apps/web/src`:
  - `game/FacilityScene.ts` (Phaser scene: map, people, lighting, effects, camera),
    `game/MapEditor.ts` (editing: place/move pieces, draw rooms, paint floors and walls, doors).
  - `game/front/*`: the pixel art. `building.ts` floors/walls (refined to 32 px by `refine32.ts`),
    `finishes.ts` floor finishes, `furniture.ts` painted furniture, `groundsArt.ts` outdoor pieces,
    `landmarks.ts` (pond, owl statue, fire pit), `scenery.ts` (bonfire, torches, rocks, logs, ferns, totem...).
  - `game/iso/*`: character sprites (`isoCharacters.ts`, `people.ts`).
  - `editor/catalog.ts`: everything in the Library (categories, tabs `GROUPS`).
  - `app/*`: React UI. `MapMenu.tsx` (top-right menu), `sections/LibrarySection.tsx`, `ItemPanel.tsx`
    (piece/door panels and the bottom editing bar), `Inspector.tsx` (person/room panels), `MeetingRoom.tsx`.
  - `store/*`: zustand stores (`store.ts` world/connection, `editor.ts`, `maps.ts` saved maps).
  - `share/*`: meeting rooms over Supabase Realtime.
  - `maps/builder.ts`: helper for building designed maps from Library pieces.
- `scripts/licensed/*`: art atlas builder and the Head Doctor sprite generator (`doctor/`).

## How things work now

- **Menu**: New map · Load map (saved maps, open or delete) · Save map · Meeting room; switches Night and
  Map editor (locked by default).
- **New map**: one black 256 × 256 canvas, nobody and nothing on it (everyone is archived, Head Doctor too).
  Opens zoomed in; zooms out until the whole canvas fits. Saved maps live in the device's localStorage
  (`institute.maps.v1`, tile arrays stored as runs).
- **Ground**: black by default (`Facility.ground = 'void'`, not walkable); lay Grass or any floor where ground
  is wanted. "Empty (black)" removes ground.
- **Lighting**: constant per map (day, or night with the switch); it does not follow the clock.
- **Library tabs**: Characters · Rooms · Furniture · Tech & security · Ceremony · Decor · Outdoors · Effects.
  Rooms tab: New room (pick a floor, drag; you get floor, the one standard wall style, a door), Change a floor,
  Walls, Doors and windows.
- **Editing**: tap/drag paints; tap-and-hold then drag draws a rectangle (filled floors, or a wall outline);
  strokes are sent as one edit on release; dragging at the screen edge scrolls the map; pieces may overlap;
  trees/shrubs/ferns are walk-through; rooms may share walls (a neighbour's door then opens into the new
  room); rooms up to 120 × 120.
- **Doors**: flush in their walls, drawn on each face the wall shows (back: whole; front: foreshortened; left/right:
  turned, mirror images; the doorway on the wall top between). `doorLook` (front/building.ts) says which view goes at
  each pixel, from the walls' own geometry; `paintDoor` (front/doors.ts) fills it. From the Library a door drops into
  the middle of the view and is dragged onto any wall (snaps and turns as it goes); off the walls it stays in hand.
- **Windows**: 25 styles, records in `facility.windows` on glass tiles; drawn like doors (front/windows.ts,
  front/openings.ts). Characters come in from the Library at the view's middle (`createCharacter.tile`).
- **Art standard**: 32 × 32 px per tile shown at half size (one tile = 16 world px), dark outline `#11111a`,
  four-tone shading lit from the upper left, premium secret-facility style.
- **People**: World Build body/hair layers from the private atlas; the Head Doctor uses the `chr_doctor` sheet
  (lab coat, 3D glasses, hoverboard). Drawn at 1.5× (`CHAR_SCALE` in `FacilityScene`), from
  power-of-two sheets sampled through their mipmaps when shrunk; never tinted.
- **Effects**: PVFX Foundry (CC0) atlas in `apps/web/public/fx/`; pieces of type `fx` with timing settings; an
  effect's footprint scales it; the "Roaring bonfire" and "Bonfire flames" pieces carry animated flames.
- **Meeting rooms**: share a map by link; guests join on the web with a one-time name and look, walk, and
  chat; host-only voice (WebRTC). The sharing device must keep the app open.
- Removed on purpose: surveillance monitors, the Head Doctor's stream camera, built-in maps, the clock and
  day counter in the menu, display/thought-bubble toggles, room templates in the Library, per-room walls.

## Licensed art and secrets (important)

- The Obsidian Assembly Hall pack is the Director's private art: it is imported on the device
  (`game/hallPack.ts`, checked by its digest) and never committed. The repo keeps only geometry
  derived from it: `shared/facility/hallRevision.ts` (which floor each piece's art hides, the flat
  stage pieces, the podium's speaking place), the shapes of its free-standing pieces
  (`apps/web/src/game/hallCutouts.ts`, silhouettes only) and a few piece positions in
  `sim/test/hall.test.ts`.

- Licensed art packs and the art atlas must **never** be committed or uploaded anywhere public, and must not
  be given to AI tools to train on or generate from (several licences forbid it). `apps/web/public/licensed/`
  is gitignored. The atlas lives in the private Supabase bucket `licensed-assets`; CI downloads it with the
  `LICENSED_ASSETS_TOKEN` repository secret.
- Upload a rebuilt atlas: `PUT https://opmgtmdscajscfuewrbf.supabase.co/functions/v1/licensed-assets?file=atlas.png`
  (and `atlas.json`) with header `x-assets-token: <token>`. Download: the same URL with GET.
- Supabase project `the-institute` (`opmgtmdscajscfuewrbf`). The publishable key in the code is fine to keep.
  AI provider keys live only in Supabase function secrets (for example `MOONSHOT_API_KEY`).
- Never commit `.env`. The Android signing keystore `apps/web/android/app/institute.keystore` is committed on
  purpose.

## Proctor (experiment assistant)

- `apps/web/src/proctor/`: `plan.ts` (context, plan schema, checks, carrying out), `brain.ts`
  (system prompt, Kimi via relay, JSON parsing), `recipes.ts` (offline), `store.ts` (chat state,
  kept in localStorage `institute.proctor.v1`). UI: `app/sections/ProctorSection.tsx`.
- Two passes: `answer()` asks for the roster (Highspeed, thinking off, 2500 tokens), `readTurn` →
  `checkPlan` makes it safe, then `writeProfiles` writes each person's profile (1600 tokens, four
  at a time; `profileInput` shows a person only the others' names and roles). Both use `askJson`
  (one retry if the answer isn't JSON or was cut off).
- New things Proctor should be able to set up go in the plan schema + `runPlan`, and in the system
  prompt's JSON description. Anything the model returns is checked in `checkPlan`/`checkTune`.
  Sprite, room and name rules live in `checkPlan` (see the DEVLOG entry of 2026-12-15).
- Live checks with real Kimi: `fv/audit/live1.mjs` (fill the room just made with four), `live2.mjs`
  (follow-ups, add to an experiment, start, the characters' own calls), `live3.mjs` (named room,
  no room, removal, a jury of six, a vague request), `live4.mjs` (the Director's example, run for
  two minutes). They use `open({ kimi: true })` from `lib.mjs`: kimi-chat calls go to the real relay
  with the project's public anon key, everything else to Supabase is answered locally (nothing is
  written to the database).
- Report documents: `proctor/report.ts` (`reportInput` → `writeDocument` → `checkDocument`;
  `startReportWriter` writes one for every run that completes while the app is open), shown by
  `app/RunDocumentView.tsx`; the cards are `app/sections/ExperimentBoard.tsx`. Browser check:
  `fv/audit/report1.mjs` (stands in for Kimi with `open({ kimi: true, mockKimi })`).
- Character AI timing: without thinking, Highspeed answers in 2–5 s, Pro in 5–30 s. The engine
  waits `AI_WAIT_STEPS` (250) / `CONVERSE_WAIT_STEPS` (400) steps, the scheduler `timeoutMs` 40 s.
- The `kimi-chat` relay (v6) serves signed-in users only: besides verify_jwt it requires the token's
  `role` to be `authenticated`, so the public anon key gets a 401. The live check scripts above
  therefore need a signed-in test user's token now instead of the anon key.
- Characters and Proctor's people default to Kimi K3.1 Pro Highspeed (`buildContext` defaults);
  Pro only when the Director asks for it.
- Places and conduct: a plan's people can have `post` (seat · podium · front · any) and `conduct`
  (free · hold · address); `places.ts` reads seats and podiums from a room's furniture and
  `postsFor` hands them out; the run keeps holders in place and speakers address the room
  (`sim/src/experiments.ts`: `keepPost`, `tickSpeeches`; `engine.ts`: `startAddress`). Tune ops
  can change them during a run (`setPost`).

## Checking work

- Building repaints are partial (`front/partial.ts` → `FacilityScene.paintShell`). Anything new the
  building painter draws must depend only on tiles within two of a pixel or on its own room's box,
  or `shellDirty` must learn about it; `fv/audit/partial.mjs`-style checks compare a partial picture
  with a whole `paintBuildingFront` pixel for pixel.

- `npx vitest run` (all tests) and `npm run typecheck`. `apps/web/test/updates-native.test.ts` needs the real
  `@capacitor/filesystem` and `fflate` packages; it passes in CI.
- Browser check: `cd apps/web && npx vite --mode standalone`, open `/?local` with
  `localStorage['institute.cloud.offline'] = '1'` (and `institute.build.unlocked = '1'` to edit). Debug
  handle: `window.__INSTITUTE__.store` and `.scene()`. Check on a phone-sized viewport (390 × 844).

## Ideas not started

- Ready-made scenes (bonfire rite, speaking hall, warehouse, crystal cave, command bunker, owl temple, neon
  lounge, lakeside retreat, secret garden): Mike chose to drop built-in maps for now.
