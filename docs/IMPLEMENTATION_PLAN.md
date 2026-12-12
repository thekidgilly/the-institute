# THE INSTITUTE — Implementation Plan

Status: living document. Source spec: `docs/BUILD_PROMPT.md` (Mike's prompt, verbatim).
Items marked **[Enhancement]** are recommendations added by Claude on top of the spec. Everything else comes from the spec.

---

## 0. Repository inspection (spec §21)

This is a brand new project. There was no existing repository, no prior assets and no existing functionality to preserve, so the spec's default stack is used as written. The only deviation is the SQLite driver (see §3.3).

---

## 1. Architecture overview

The spec requires three independent systems that talk through well defined interfaces. They map to separate packages, so it is physically impossible for AI code to touch rendering code:

```
                 ┌─────────────────────────────────────────────┐
                 │  @institute/shared                          │
                 │  Types for every core entity, the facility  │
                 │  map data, seed data, Director command and  │
                 │  network protocol definitions.              │
                 └──────────────┬──────────────────────────────┘
                                │ (types only, no logic)
        ┌───────────────────────┼─────────────────────────┐
        ▼                       ▼                         ▼
┌───────────────┐      ┌─────────────────┐       ┌──────────────────┐
│ @institute/ai │      │ @institute/sim  │       │ @institute/web   │
│ AI character  │◄────►│ Simulation      │──────►│ React + Phaser   │
│ intelligence  │ Brain│ engine          │ Frames│ Renderer and     │
│ engine        │ API  │ (rules, nav,    │ & view│ Director UI      │
│               │      │  clock, valid-  │       │                  │
│               │      │  ation, God     │◄──────│                  │
│               │      │  Mode commands) │Command│                  │
└───────────────┘      └─────────────────┘       └──────────────────┘
                                ▲
                                │ hosts the engine, persists it
                       ┌────────┴────────┐
                       │ @institute/     │
                       │ server          │  Fastify REST + WebSocket,
                       │                 │  SQLite + migrations,
                       │                 │  AI keys (server side only)
                       └─────────────────┘
```

The contract between the three systems:

1. **AI decides intent.** A `Brain` receives a `DecisionContext` (what the character can perceive and remember) and returns a `Decision` — a structured intent such as "go to the Cafeteria and eat" or "talk to Subject 0412 about the noise last night". It never calls engine functions.
2. **The engine validates and executes.** `Simulation.applyDecision()` checks the intent against the rules (room exists, character has clearance, target is reachable, character is not frozen, etc.), then turns it into an activity with a path. Invalid intents are rejected with a reason, logged in the decision history, and the character falls back to local behaviour.
3. **The renderer displays.** The renderer reads a `RenderFrame` (positions, facing, animation state, speech, door states, lighting events) and draws it. It sends only `DirectorCommand`s back. It holds no simulation truth.

### 1.1 Simulation hosts

The same engine runs in two places, behind one `SimulationHost` interface on the client:

| Host | Where the engine runs | Persistence | AI |
|---|---|---|---|
| `RemoteHost` (full version) | Node server | SQLite with migrations | Real providers (Anthropic, OpenAI, Gemini, OpenAI-compatible) with local fallback |
| `LocalHost` (standalone / preview) | The browser | Browser storage (best effort) | Local fallback brain only, clearly labelled |

The UI and renderer cannot tell the difference except through a status badge. This gives Mike a no-install browser preview while the real product keeps the server as the source of truth (spec §18: "Do not rely on hardcoded frontend state as the permanent source of truth").

**[Enhancement]** The standalone host was added so the app is previewable without a server or keys, and it doubles as an offline mode.

---

## 2. Monorepo layout

```
institute/
├─ package.json            npm workspaces, root scripts (dev, build, test, typecheck)
├─ tsconfig.base.json
├─ vitest.config.ts
├─ .env.example            no real credentials
├─ README.md               how to run
├─ docs/
│  ├─ BUILD_PROMPT.md
│  ├─ IMPLEMENTATION_PLAN.md (this file)
│  └─ DEVLOG.md
├─ packages/
│  ├─ shared/   src/types/*, src/facility/*, src/seed/*, src/protocol.ts, src/commands.ts
│  ├─ sim/      src/grid, src/nav (A*), src/clock, src/engine, src/activities, src/director, src/incidents
│  └─ ai/       src/brain.ts, src/local/* (fallback brain + dialogue), src/providers/*, src/scheduler/*
└─ apps/
   ├─ server/   src/db (node:sqlite, migrations/*.sql, repositories), src/routes, src/ws, src/host
   └─ web/      src/app (shell, nav, panels), src/game (Phaser scenes, texture factory, lighting),
                src/host (LocalHost, RemoteHost), src/store (Zustand), src/styles
```

---

## 3. Key technical decisions

### 3.1 Fixed-step simulation, separate from real time (spec §17)
- One engine step = 6 simulated seconds. At normal speed the engine runs 10 steps per real second, so 1 real second = 1 simulated minute and a simulated day lasts 24 real minutes.
- Speeds: paused, normal (x1), fast (x4), very fast (x12). "Advance time" runs steps instantly. The clock is part of persisted state.
- Rendering interpolates between steps, so animation is smooth at any speed.

### 3.2 Tile-based navigation and collisions (spec §6, §20)
- The facility is a tile grid (16 px tiles). Walls, rock and blocking furniture are impassable. Doors are passable unless locked or restricted above the character's clearance.
- A* pathfinding (4-direction) on the grid, with per-character clearance.
- **No impossible movement states:** every character owns its current tile and reserves the next tile before stepping. A tile can be owned or reserved by one character at a time. Head-on swaps in narrow spots are resolved as a pass. A blocked character waits, then re-paths around other characters, then abandons and re-decides. Interaction spots are reserved too, so two characters never sit in the same chair.

### 3.3 SQLite driver **[Enhancement]**
The spec asks for SQLite. Instead of `better-sqlite3` (a native module that needs a C++ build or a binary download on install), the server uses Node's built-in `node:sqlite` (Node 22.13+). Install has zero native steps on Mac, Windows and Linux. All SQL goes through a small repository layer with numbered `.sql` migrations and a `schema_migrations` table. The schema uses only portable types (TEXT ids, ISO timestamps, JSON in TEXT) so it can move to Supabase/Postgres later by swapping the repository implementation.

### 3.4 AI providers without SDKs
Provider adapters call the HTTP APIs with `fetch`, which keeps dependencies small and makes every adapter behave the same: timeout via `AbortController`, retry with backoff on 429/5xx, token usage parsed from each response, cost computed from the model table. Keys are read from server environment variables only and are never sent to the browser. The browser only learns "provider X is configured: yes/no".

### 3.5 Procedural pixel art with a replaceable asset manifest
No art exists yet. All tiles, furniture, doors and character sprites are drawn procedurally at startup into textures registered under stable keys listed in `apps/web/src/game/assets/manifest.ts`. Any key can later point to a finished PNG; the loader uses the PNG when present and the procedural version otherwise (spec §5: "organize all assets so they can be replaced").

### 3.6 Lighting
A darkness layer (render texture) is redrawn each frame: ambient darkness, minus soft light pools from each room's lamps, plus an additive warm/cool glow layer. Lamps can flicker; scenario events (power failure, alarm, lockdown) change lighting globally. CSS adds subtle scanlines and vignette over the canvas.

---

## 4. Data model (spec §18)

All types live in `packages/shared/src/types`. Database tables mirror them.

| Entity | Notes |
|---|---|
| `Character` | Permanent UUID. `kind`: subject, staff or director (Head Doctor). Identity fields, `appearance`, `personality`, `ai` settings, `autonomy` mode, `clearance`, `residenceRoomId`, `workRoomId`, `status` (active/archived), `isDemo`. Runtime state persisted with it: position, facing, needs, emotion, current activity, objective, last decision. |
| `CharacterPersonality` | confidence, curiosity, introversion, sociability, empathy, humor, competitiveness, riskTolerance (0–100) + decisionTendencies text. |
| `CharacterAppearance` | skin, hair style/colour, face, facial hair, clothing style/colour, accent colour, accessories. Drives both the sprite and the portrait. |
| `CharacterMemory` | category (personal history, important event, conversation, relationship, experiment, discovery, recent), **epistemic** status (`experienced`, `told`, `believes`, `recalls`), importance, private flag, source character, room, experiment, tags, sim time. |
| `CharacterRelationship` | Directional: familiarity, trust, friendship, conflict, cooperation, rivalry (0–100), interaction count, last interaction. |
| `CharacterActivity` | kind, label, target room/spot/character, priority, source (routine, need, ai, director, experiment, social), phase (travel/perform), start and duration. |
| `CharacterObjective` | Director or experiment objective with status. |
| `AIProvider`, `AIModel` | Provider kind, base URL, configured flag (server-side), model list with costs per million tokens. |
| `Room` | id, code (room plate), name, floor, bounds, theme, purposes, access level, capacity, lamps. |
| `Door` | tiles, orientation, the two areas it joins, locked flag, access level, open state. |
| `FacilityFloor` | id, level, size, tile grid. Multiple floors are supported in the data model from day one; the first build ships one floor (Level B-3). |
| `FacilityObject` | Furniture with footprint, blocking flag and interaction spots (activity + standing tile + facing). |
| `SurveillanceCamera` | name, room, viewpoint, zoom, enabled. |
| `Incident` | sequential incident number, sim time, room, participants, category, summary, dialogue, experiment ref, recording ref, source (local/ai/director/system). |
| `Experiment`, `ExperimentTemplate`, `ExperimentParticipant`, `ExperimentEvent` | Phase 7. Types defined in Phase 1. |
| `Recording` | Phase 9. Types defined in Phase 1. |
| `DirectorAction` | Every God Mode command: type, payload, summary, inverse (for undo), undone flag. |
| `SimulationSettings` | speed, paused, clock, seed, facility freeze, AI global switch, per-character request limits. |

### 4.1 Memory epistemics (spec §10)
- `experienced` — the character was present (written by the engine from perception).
- `told` — another character said it (written from conversations, with `sourceCharacterId`).
- `believes` — a conclusion the character drew; may be false.
- `recalls` — a reconstructed or implanted memory (Memory Laboratory scenarios); may differ from what happened.
- **Does not know:** the prompt builder only ever reads the character's own memories, filtered by relevance. Facility truths, other characters' private memories and Director-only inspection data are never put in a character's context. Memories marked `private` are excluded from what a character will volunteer in conversation unless trust is high.

### 4.2 Relevance retrieval
Score = importance × recency decay × keyword/tag overlap with the current situation (room, people present, activity, objective) + a boost for memories about people present. The top N (per-character "memory depth" setting) are sent, never the full history.

---

## 5. Systems in detail

### 5.1 Simulation engine (`@institute/sim`)
- `World` — the persisted state (facility, characters, memories, relationships, incidents, director log, clock, settings).
- `Simulation` — `step()`, `apply(command)`, `applyDecision()`, `frame()`, `snapshot()`. Emits events (speech, incident, door, lighting).
- `NavGrid` + A* with clearance-aware door costs; occupancy and reservation tables.
- `Clock` — sim minutes, day/hour helpers, schedule blocks.
- `Activities` — catalogue of activity kinds with room purposes, durations, need effects and interruption priority.
- Director command handlers with validation, logging and inverse commands for undo.
- Incident recorder with automatic categorisation.

### 5.2 AI character engine (`@institute/ai`)
- `Brain` interface: `decide(context): Promise<Decision>` plus `converse(context): Promise<ConversationResult>`.
- `LocalBrain` — deterministic, personality-driven utility AI: needs (hunger, energy, social, focus, comfort) + daily schedule + personality affinities + relationships. Produces real decisions, not random wandering. Also a local conversation generator that builds exchanges from the participants' personalities, relationship, location and actual memories. Everything it produces is labelled `source: local` in the UI and archive, so it is never mistaken for model output.
- `ProviderBrain` (server) — builds the contextual prompt (persona, needs, emotion, location, people present, relevant memories, objective, allowed actions), calls the character's assigned provider/model, parses JSON against a zod schema, and returns a `Decision`. On any failure it returns the local decision and records why.
- `AIScheduler` — request queue, global and per-provider rate limits, per-character request caps, timeouts, retries, token and cost tracking. Only "meaningful decisions" go to a model (choosing the next activity when free, starting and holding a conversation, reacting to scenario events, experiments). Walking, idling and routine movement never wait on a request.
- Providers: Anthropic Messages API, OpenAI Chat Completions, Google Gemini `generateContent`, and any OpenAI-compatible endpoint (base URL + key), e.g. OpenRouter, Groq, Together, local Ollama/LM Studio.

### 5.3 Director interface (`@institute/web`)
- Opens straight into the facility. Top bar: THE INSTITUTE mark, the eight sections, simulation clock and speed controls.
- The facility canvas stays mounted and visible at all times; sections open as a panel over the left side. Right side holds the contextual inspector (selected character or room). Bottom ticker shows live incidents.
- Sections: FACILITY, CHARACTERS, EXPERIMENTS, SURVEILLANCE, INCIDENT ARCHIVE, VIDEO STUDIO, DIRECTOR CONTROL, SETTINGS. A section that is not built yet shows which phase delivers it and contains no inert controls.

### 5.4 Server (`@institute/server`)
- Fastify REST: `/api/health`, `/api/world`, `/api/characters` (CRUD, duplicate, archive, restore), `/api/incidents` (search/filter), `/api/memories/:characterId`, `/api/providers`, `/api/commands` (any Director command).
- WebSocket `/ws`: `init` (full view), `frame` (positions at 10 Hz), `view` (throttled full view when it changes), `events`, `commandResult`.
- Persistence: autosave every 5 s and after Director actions; memories, incidents and director actions are append-only tables.

---

## 6. Phase breakdown

Each phase ends with working, tested functionality before the next starts.

| Phase | Scope | Done when |
|---|---|---|
| **1 Foundation** | Monorepo, shared types, visual theme, app shell with all 8 sections, Phaser integration, handcrafted 12-room facility map rendered with procedural pixel art, server skeleton with SQLite migrations and health/world endpoints, `.env.example`. | Installs, typechecks, builds, server boots and serves the seeded world, browser shows the facility. |
| **2 Facility** | Room/door/hallway data in the engine, A* navigation, collisions, door open/close/lock, access levels, lighting system, zoom/pan/follow camera, room selection with contextual panel. | Tests prove every room is reachable, walls and furniture block, restricted rooms block low clearance. |
| **3 Characters** | Character model + CRUD (create, delete, duplicate, archive, restore), procedural sprites and portraits from appearance, character creator with live preview, movement, activity states, Head Doctor customisation. | Characters walk the facility; creator changes the sprite live. |
| **4 Simulation** | Clock and speeds, needs and daily schedules, activity priorities and interruptions, autonomy modes (autonomous/directed/frozen/controlled), local brain, conversations and relationship changes, incident logging. | Characters keep a believable day without any provider. |
| **5 AI** | Provider adapters, model selection per character, structured JSON decisions, validation layer, scheduler (queue, rate limits, retries, timeouts, caps, token and cost tracking), memory retrieval, relationship evolution from model output. | With a key set, characters use their own models; with no key or a failing provider, they fall back without stopping. |
| **6 God Mode** | Director control panel, omniscient inspector (state, relevant memories, objectives, relationships, latest decision explanation), teleport, manual control, overrides, memory and relationship editing, room permissions, scenario events, facility freeze, undo, full action log. | Every Director action is logged and reversible ones can be undone. |
| **7 Experiments** | Experiment editor, the seven templates, start/pause/end/restart, participants, dialogue capture, reports, run comparison across models. | An experiment runs end to end and produces a report. |
| **8 Surveillance** | Camera list, live multi-camera wall rendered from the real scene, tracking, zoom, naming, event indicators, per-camera recording. | Feeds show the actual facility. |
| **9 Video Studio** | Recording via canvas `captureStream` + `MediaRecorder` (WebM), follow/free/room cameras, presets, hide UI, subtitle/name/title/timestamp overlays, recording library with playback. | A recording can be made and played back. MP4 conversion architecture noted (ffmpeg.wasm or server ffmpeg). |
| **10 Polish** | Performance, persistence soak tests, animation, visuals, bug fixes. | Acceptance criteria in spec §22 all pass. |

---

## 7. Testing (spec §20)

Vitest across packages. Planned suites: character create/delete/persist; room navigation and reachability of all 12 rooms; collision and reservation (no two characters on one tile); autonomy modes; memory persistence; relationship updates; AI provider failures (timeouts, bad JSON, 429, missing key) fall back to local; experiment create/execute; incident logging; Director overrides and undo; recording (feature detection and blob creation, browser-tested manually).

---

## 8. Enhancements recommended by Claude

- **[Enhancement] Standalone browser mode** (see §1.1) for previews and offline use.
- **[Enhancement] Built-in `node:sqlite`** instead of a native SQLite module (see §3.3).
- **[Enhancement] Clearance levels** (0 visitor → 3 director) on characters and rooms, so "restricted rooms" and "unauthorized actions" have one clear rule the AI validator can enforce.
- **[Enhancement] Source labelling** on every decision, line of dialogue and incident (LOCAL vs the model name), so footage never passes off fallback behaviour as model output and model comparisons stay honest.
- **[Enhancement] Scenario events** as first-class engine events (power flicker, alarm, lockdown, PA announcement, unexplained noise) that experiments and the Director share.
- **[Enhancement] Archive accessible only through Central Command**, and the Isolation Room at the end of its own service corridor, so the layout tells a story.
- **[Enhancement] Deterministic seeded RNG** in the engine so a scenario can be replayed exactly for model comparisons.
