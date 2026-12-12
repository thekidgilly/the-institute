# THE INSTITUTE — Handoff

Written 2026-12-12 for continuing the build in Claude Code. Read this first, then `docs/BUILD_PROMPT.md` (the spec, Mike's words verbatim), `docs/IMPLEMENTATION_PLAN.md` (architecture and phases) and `docs/DEVLOG.md` (what was done and tested).

## 1. What the project is

An AI character simulation game set in a fictional 1960s/70s underground research facility (Level B-3). It plays like The Sims seen from above, in detailed pixel art. Characters (subjects, staff and the Head Doctor) live, work, talk, remember and form relationships on their own. The player is the Director, with God Mode powers: watch, inspect minds, give orders, take direct control, edit memories and relationships, lock doors, trigger events, run experiments, watch surveillance feeds and record video.

Each character can be driven by a different AI model (Anthropic, OpenAI, Gemini, or any OpenAI-compatible endpoint). A built-in local brain makes the game fully playable with no AI provider at all.

## 2. Stack

- Frontend: React, TypeScript, Vite, Phaser 3, Zustand
- Server: Node 22.5+, Fastify, WebSocket
- Database: SQLite through Node's built-in `node:sqlite` (no native install step), numbered migrations
- AI: provider abstraction in `packages/ai`; keys live on the server only, never in the browser
- Tests: Vitest
- Monorepo with npm workspaces

## 3. Layout

```
packages/shared   types, facility layout (12 rooms), seed characters, Director commands, network protocol
packages/sim      simulation engine: clock, needs, activities, A* pathfinding, collisions, conversations, memory, Director commands
packages/ai       local (no-AI) brain and dialogue; real provider adapters still to build
apps/server       Fastify REST + WebSocket, SQLite persistence, autosave, AI key handling
apps/web          React + Phaser Director interface (8 sections, map, inspectors)
scripts           sim-soak.ts (long simulation run)
docs              BUILD_PROMPT, IMPLEMENTATION_PLAN, DEVLOG, this file
```

Core rule from the spec, enforced by the package split: the AI only proposes intent, the engine validates and carries it out, and the renderer only draws what the engine reports.

## 4. Run it

```bash
npm install
cp .env.example .env     # optional; leave keys blank to run on the local brain
npm run dev              # server on :8787, interface on http://localhost:5173
npm test                 # 82 automated checks
npm run typecheck
npm run dev:standalone   # browser-only mode, no server (what the preview uses)
```

## 5. Status by phase (numbering from IMPLEMENTATION_PLAN.md §6)

| Phase | Status | Notes |
|---|---|---|
| 1 Foundation | Done | Monorepo, theme, app shell with all 8 sections, Phaser, 12-room map, server, SQLite migrations, `.env.example` |
| 2 Facility | Done | A* navigation, collisions and tile reservations, doors with locks and clearance, lighting with flicker/blackout/alarm, pan/zoom/follow camera, room inspector |
| 3 Characters | Partly done | Done: character model, create/delete/duplicate/archive/restore in the engine and REST API, sprites drawn from appearance. Left: character creator screen with live preview, portraits, Head Doctor customisation screen |
| 4 Simulation | Done | Clock and speeds, needs, schedules, interruptions, 4 autonomy modes, local brain, conversations, relationships, memories, incidents |
| 5 AI | Partly done | Done: decision validation, fallback to local when a provider fails or is slow, server reports which keys are set. Left: Anthropic/OpenAI/Gemini/OpenAI-compatible adapters, per-character model choice, structured JSON decisions from models, scheduler (queue, rate limits, retries, timeouts, caps), token and cost tracking |
| 6 God Mode | Mostly done | Done: every Director command (teleport, move, objectives, overrides, autonomy, memory and relationship commands, door locks, room access, scenario events, freeze, time controls) with validation, action log and undo; Director panel and inspectors. Left: screens for editing memories and relationships, fuller omniscient inspector (decision explanation, relevant memories view) |
| 7 Experiments | Not started | Seven templates are seeded in data and listed in the Experiments section. Left: editor, run/pause/end/restart, participants and per-participant model, dialogue capture, reports, comparing runs across models |
| 8 Surveillance and archive | Archive done, wall left | Room cameras plus 9 exterior cameras (EXT 01-09) are defined and the property they watch exists. Left: live multi-camera wall from the real scene, tracking, zoom, event indicators; incident archive search, filters and export |
| 9 Video Studio | Camera mode done | Recording with canvas `captureStream` + `MediaRecorder`, camera modes, overlays (subtitles, names, timestamps), recording library with playback; MP4 conversion approach |
| 10 Polish | Visual pass done | Done: premium pixel art for rooms, walls, furniture and characters; coloured lightmap with per-room clipping, emissive screens, halos, emergency lighting; WebGL cinematic grade; dust; restyled interface; Display settings. Left: performance profiling, soak tests, animation (idle/sit/sleep poses), bug fixes, spec §22 acceptance |

## 6. State on 2026-12-11

All stages of `docs/BUILD_PLAN.md` are done (the interface now has six sections: Facility, People, Experiments, Cameras, Log, Settings), plus Mike's isometric art direction and detailed sprites. See `docs/ACCEPTANCE.md` for evidence and known limits, and the top of `docs/DEVLOG.md` for details. New code lives in `apps/web/src/game/iso/` (isometric art), `apps/web/src/studio/` (recording, director, replay), `apps/web/src/game/camera/surveillance.ts`, `packages/ai/src/providers/` (adapters, prompts, scheduler) and `packages/sim/src/experiments.ts`.

2026-12-12: the Director's Command is now the Head Doctor's streaming lounge, and the Head Doctor (Dr. Victor Holloway) has a front-facing streaming camera with live speech, a script box, subtitles and Studio recording. Code in `apps/web/src/streamcam/`, `apps/web/src/app/StreamCamView.tsx`, `apps/web/src/store/streamcam.ts`.

## 6b. Earlier notes (before this round)

- **Continue from `docs/BUILD_PLAN.md`** (approved plan, progress and the surveillance-wall design). Stage 1 is done; Stage 2 is half done.
- Mike's working preferences: no zip between stages; one full test run (tests, typecheck, both builds, real-browser checks) after the last stage, then one delivery.

- Fully tested on 2026-12-12 with dependencies installed: 42/42 tests, clean typecheck, both builds, soak run, and real-browser checks with WebGL (see DEVLOG "Full test pass"). Frame rate has only been measured on a software renderer; check it on real hardware.
- The world is now a forest campus (see DEVLOG 'The campus'). Site layout lives in `packages/shared/src/facility/site.ts` in floor-tile coordinates that extend past the floor grid; only the grid is walkable. Next planned stages from Mike's brief: cinematic camera mode, the surveillance monitoring wall, then Institute Studios recording. Mike chose Option B: simulated perspective inside the existing 2D renderer (tilted views, parallax, smooth camera moves, presets, saved positions); no true first person.
- All art is procedural (see `game/art/`). Furniture with screens also has an emissive layer; see the manifest notes. Finished art goes in `apps/web/public/assets/` and is registered in `apps/web/src/game/assets/manifest.ts`.
- Placeholder sections say which phase delivers them and contain no dead controls; keep it that way.

## 7. How to continue

1. Unzip, `npm install`, `npm test`, `npm run dev`, and look at the facility in a browser.
2. Finish the open parts of Phase 3, then Phase 5 (real AI), then the rest in order. Keep each phase working and tested before the next.
3. Keep `docs/DEVLOG.md` updated, newest entry first.
4. Mike welcomes suggested improvements, but they must stay true to the premise and be labelled as suggestions (the plan marks them **[Enhancement]**).
