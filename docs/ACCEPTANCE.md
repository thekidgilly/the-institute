# Acceptance

Checked 2026-12-11 after Stage 7. "Browser" means checked in Chromium with WebGL (SwiftShader) by
scripted runs; "test" names an automated test in `npm test` (82 checks in 15 files).

## Build prompt §22

| # | Criterion | Evidence |
|---|---|---|
| 1 | Opens into an interactive facility | Browser: server build and standalone build open on the isometric campus; clicking rooms and people opens the inspector (`shell.test.tsx`, `scene.test.ts`) |
| 2 | Functional connected rooms | 21 rooms, corridors and doors with locks and clearance; `navigation.test.ts` reaches every room |
| 3 | Characters physically move | A* on the tile grid with collisions; drawn walking with step frames; `navigation.test.ts`, soak run (24 h, no collisions) |
| 4 | Create and delete characters | Character creator (browser: created "Elsie Marrow", she appeared on the map); delete in the inspector; `director.test.ts` |
| 5 | Head Doctor can be customised | "Customise the Head Doctor" in Characters and the inspector (browser: added a stethoscope and saved) |
| 6 | Characters operate independently | Autonomous mode with needs, schedules and the local brain or an AI model; `autonomy.test.ts`, `brain.test.ts` |
| 7 | Characters can be manually controlled | Controlled mode, click to walk; objectives; overrides; `autonomy.test.ts`, `director.test.ts` |
| 8 | Different characters use different AI providers | Per-character provider and model; scheduler routes each to its adapter; `providers.test.ts` (engine run on a mocked model); live round trip through the built server to an OpenAI-compatible endpoint (decisions labelled with the model, tokens and cost recorded) |
| 9 | Memories persist | SQLite; `persistence.test.ts`, `memory.test.ts`; memory editor (browser: planted a memory) |
| 10 | Relationships evolve | Conversations change relationship values; experiments measure the change; `brain.test.ts`, `experiments.test.ts` |
| 11 | Create and execute experiments | Experiments section (browser: designed and ran The Stranger, read the report); all seven templates run headless with interaction; `experiments.test.ts` |
| 12 | Pause and control speed | Top bar and space bar; `director.test.ts` |
| 13 | Important events in the archive | Incident archive with search, filters, CSV/JSON/Markdown export; experiment incidents linked automatically |
| 14 | Surveillance cameras show actual facility views | Monitor wall renders the live scene through per-monitor cameras with a CCTV pass (browser screenshots); `surveillance.test.ts` |
| 15 | The video studio can record the simulation | Browser: recorded 16:9, 9:16, 1:1 (a replay re-shoot) and a surveillance monitor; decoded a clip back in a `<video>` element and captured a frame; `studio.test.ts` |
| 16 | Data survives restarts | Browser/server: created a character through the built server, restarted it, the character was still there; `persistence.test.ts` |

## Institute Studios (Stage 3 list)

The brief's separate Studios checklist ("K") was not included in the handoff files, so this checks the
Stage 3 row of `BUILD_PLAN.md` item by item.

| Item | Status |
|---|---|
| Records the rendered simulation with canvas captureStream + MediaRecorder | Done (WebM VP9; MP4 where supported) |
| Manual, automatic cinematic and surveillance modes | Done |
| 9:16, 16:9, 1:1, 4:5 composed separately | Done (main camera viewport of that aspect; frame shown on screen) |
| 720p / 1080p / 4K | Done (4K is upscaled from the on-screen frame; sharpest with the interface hidden) |
| Subtitles, names, timestamps, title overlays | Done (drawn on the recording only) |
| Pause and resume | Done |
| Clip library: thumbnail, rename, delete, export | Done (IndexedDB) |
| Rules-based camera director cutting on dialogue and events | Done (minimum shot 3 s) |
| Session replay so new angles need no new AI calls | Done (re-shoot from the library or the Replay tab) |
| Experiment runs recorded automatically and linked | Done |

## Head Doctor streaming camera (2026-12-12)

| Request | Evidence |
| --- | --- |
| Streamer desk with a large wall of screens | `stream-desk`, `monitor-wall` in the command room; screenshots of the room in cutaway |
| Lounge furniture in the Director's Command | sectional, coffee table, rug, lamps, bar, server rack in `layout.ts` |
| Front-facing webcam view when the room is selected | Stream cam button and inspector buttons; `StreamCamView`; screenshots in 16:9, 9:16, 1:1 |
| Matches the room layout | Background projected from the layout behind the chair (`streamcam/set.ts`) |
| Doctor speaks to camera (live and scripted) | Queue tests in `streamcam.test.ts`; live line in server mode; script with subtitles in Chromium |
| Usable for videos | Studio mode "Head Doctor's stream camera"; 1080×1080 clip recorded and saved |

## Known limits

- The streaming camera has no voice: subtitles carry his lines, and recordings are silent like every Studio clip. Add a voice-over in an editor if needed.
- Frame rate was measured only on a software renderer: about 8–9 fps at 1440×900 with the scene's own JavaScript at about 1.4 ms a frame, so the GPU work dominates; a real graphics card should be much faster. Start-up paints the whole campus once (about 4–5 s in software rendering).
- No real AI key was available in the build environment. The live path was proven end to end against a local OpenAI-compatible mock; set a key and use Settings → Test to confirm each provider.
- Isometric art has one viewing angle, so the cinematic camera no longer rolls or tilts; presets, moves, follow shots and zoom are kept.
- Recordings live in the browser that made them (export to keep them elsewhere).
