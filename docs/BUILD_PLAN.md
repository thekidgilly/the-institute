# Build plan: from Phase-1 handoff to complete

Approved by Mike on 2026-12-11. Stages run in this order. At Mike's request there is no delivery between stages: one full test run (automated tests, typecheck, builds, real-browser checks) happens after the last stage, then a single delivery.

The order puts the camera work first because the cinematic camera, the surveillance wall and Institute Studios all share one camera system. Real AI follows, because experiments compare AI models and need it.

| # | Stage | What it delivers | Done when |
|---|---|---|---|
| 1 | Cinematic camera mode | A camera rig separate from the management view. Simulated perspective in the 2D renderer (Option B): tilt with a perspective warp, rotation, depth haze, focus falloff, smooth moves. B-roll presets (aerial, establishing, slow approach, low angle, hallway tracking, first-person walkthrough, courtyard, forest and perimeter, detail close-ups). At least 6 camera positions for every room. Free camera, hide interface, saved positions. | Every preset plays; the free camera saves and recalls positions after a reload |
| 2 | Surveillance wall and archive | A multi-monitor wall of real camera feeds rendered from the live scene, CCTV look, camera selection, zoom, naming, character tracking across cameras, event indicators. Archive search, filters and report export. | Feeds show the actual facility; following a character switches cameras |
| 3 | Institute Studios | Recording of the rendered simulation with canvas `captureStream` and `MediaRecorder`: manual, automatic cinematic and surveillance modes; 9:16, 16:9, 1:1, 4:5 composed separately; 720p/1080p/4K; subtitles, names, timestamps, title overlays; pause and resume; clip library (thumbnail, rename, delete, export WebM). A rules-based camera director that cuts on dialogue and events. Session replay from recorded frames, so new angles can be recorded without new AI calls. | A real file is recorded, plays back, and replays can be re-shot |
| 4 | Real AI providers | Anthropic, OpenAI, Gemini and OpenAI-compatible adapters (server-side keys only), model choice per character, structured JSON decisions validated by the engine, a scheduler with a queue, rate limits, retries, timeouts and spending caps, plus token and cost tracking. Fallback to local behaviour stays. | Tests pass against mocked providers; a live call works when a key is set |
| 5 | Experiments | Editor and templates, start, pause, end, restart, participants with a model each, variables, dialogue capture, reports, comparing runs across models, links to incidents and recordings. | An experiment runs end to end and produces a report |
| 6 | Character creator and editors | Creator with live sprite preview and portraits, Head Doctor customisation, memory and relationship editing screens, fuller inspector (why a decision was made, relevant memories). | A new character can be designed and enters the simulation |
| 7 | Final polish and acceptance | Idle, sitting and sleeping poses, performance pass, the build prompt's acceptance checklist (§22) and the Studios checklist (K), full test pass, docs. | Every acceptance item checked |

## Progress (2026-12-11, complete)

- Stage 1 · Cinematic camera mode: **done**.
- Stage 2 · Surveillance wall and archive: **done**.
- Stage 3 · Institute Studios: **done**.
- Inserted at Mike's request: **isometric art direction** (detailed three-quarter isometric pixel art for the whole Institute) and **more detailed character sprites**. Done; the cinematic camera keeps position, framing and moves, but roll and the perspective warp were retired because isometric art has one angle.
- Stage 4 · Real AI providers: **done** (live calls verified against a mock OpenAI-compatible endpoint over HTTP; no real keys in the build environment).
- Stage 5 · Experiments: **done**.
- Stage 6 · Character creator and editors: **done**.
- Stage 7 · Final polish and acceptance: **done** (poses, performance measurement, `docs/ACCEPTANCE.md`, full test pass).

The design notes below are kept for reference.

### Surveillance wall: agreed design (start here)

1. `store/surveillance.ts` (zustand, persisted to localStorage): `layout` 1 | 4 | 9, `feeds[slot] = cameraId`, `selected` slot, per-slot zoom factor, `names[cameraId]` (custom camera names), `trackId` (character to follow), and `rects[slot]` written by the DOM.
2. `SurveillanceWall.tsx` over the stage (right of the panel): a grid of bezel cells that are transparent in the middle, so the Phaser canvas shows through. Each cell measures itself (`getBoundingClientRect` relative to the canvas) into `rects`. Overlays per cell: camera name, live sim timestamp, REC dot, people-in-view count, and event badges from incidents in that room in the last ~30 s (use `severity`).
3. In `FacilityScene`, a wall manager: while the Surveillance section is open, create one extra Phaser camera per slot with `cameras.add(x, y, w, h)` at the measured rect, chain `[PERSPECTIVE_KEY, CCTV_KEY]` post pipelines, and hide the main camera (`setVisible(false)`); destroy them when it closes. Room cameras play their room's `room:<id>:security` preset (slow CCTV sweep, keep roll small: character sprites are shared between cameras, so they can only be kept upright for the main rig). Exterior and corridor cameras use `SurveillanceCamera.center`, pitch about 0.45, span about 30 / zoom.
4. New `art/cctvShader.ts` + `CctvPipeline`: desaturated phosphor tint, contrast, noise, scanlines, a slow rolling bar, vignette, slight barrel.
5. Tracking: pick a character; slot 0 switches to the camera whose `roomId` equals the area under the character (`areaAt(floor, x, y)` from frameBus positions), otherwise the nearest camera centre.
6. Camera recording from the wall is wired in Stage 3: the recorder should accept a canvas sub-rectangle as its source, which is exactly a slot's viewport.

### Notes for later stages

- Stage 3 (Studios): record from `game.canvas` on Phaser's `postrender` event, drawing the chosen viewport into an output canvas at the format size (9:16, 16:9, 1:1, 4:5), then `captureStream` + `MediaRecorder` (WebM). Compose each aspect separately by setting a camera viewport of that aspect (shots are in tile units, so presets reframe themselves). Overlays (subtitles from `RenderFrame` speech, names, timestamps, titles) are drawn on the output canvas, not the game. The camera director should be a rules engine over speech and incidents with a minimum shot length (about 3 s) using `trackPose` shots. Replay: record `RenderFrame`s plus world snapshots into IndexedDB and feed them back through `frameBus`.
- Debug handles: `window.__INSTITUTE__.store`, `.camera`, `.scene()` (used by the browser checks in `/home/claude/e2e`-style Playwright scripts).
- The server serves the files present at start-up: restart it after `npm run build`.
