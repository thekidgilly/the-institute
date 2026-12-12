# The Institute

A living underground research facility. Characters live, work, talk, remember and form
relationships on their own, while you, the Director, watch and step in.

Drawn in detailed isometric pixel art: a classified research campus in Minnesota woodland, with the
building cut away up close and closed up into architecture when you zoom out.

Everything in `docs/BUILD_PLAN.md` is built (Stages 1–7). What each acceptance item rests on is in
`docs/ACCEPTANCE.md`; progress notes are in `docs/DEVLOG.md`.

What is in it: the living simulation and God Mode; a cinematic camera; a surveillance wall of live
CCTV feeds with tracking; Institute Studios (recording in 4 aspect ratios up to 4K, overlays, an
automatic camera director, a clip library, and replays you can re-shoot); real AI through Anthropic,
OpenAI, Gemini or any OpenAI-compatible endpoint, with limits, retries, spending cap and cost
tracking; experiments with reports and model comparison; a character creator and memory and
relationship editors.

## Requirements

- Node.js 22.5 or newer (the server uses Node's built-in SQLite, so there is no native install step)
- npm 10+

## Run it

```bash
npm install
cp .env.example .env        # optional: add AI keys later; leave blank to run on local behaviour
npm run dev                 # server on :8787 and the Director interface on http://localhost:5173
```

Other commands:

| Command | What it does |
| --- | --- |
| `npm run dev:standalone` | Interface only, with the simulation running in the browser (no server, no keys) |
| `npm run build` | Builds the interface and the server |
| `npm start` | Runs the built server, which also serves the built interface on http://127.0.0.1:8787 |
| `npm run build:standalone` | Builds the browser-only version into `apps/web/dist-standalone` (what the preview uses) |
| `npm test` | Runs the automated checks (simulation, director commands, database, interface smoke tests) |
| `npm run typecheck` | Type-checks every package |

In a normal build, add `?local` to the address to run the simulation in the browser instead of on the server.

## Layout

```
packages/shared   types, the facility layout, seed characters, commands, protocol
packages/sim      the simulation engine: needs, activities, pathfinding, conversations, director commands
packages/ai       the local (no-AI) brain, provider adapters, prompts and the AI scheduler
apps/server       Fastify + WebSocket server, SQLite persistence with migrations
apps/web          React + Phaser Director interface (game/iso: isometric art; studio: recording)
docs              build prompt, implementation plan, development log
```

The brain only proposes what a character wants to do. The simulation checks it and carries it out,
and the renderer only draws what the simulation reports. AI keys never reach the browser.

## Keyboard

Space pauses, V cycles the building view (Automatic, Full exterior, Dynamic, Cutaway, Interior only), 1 to 8 open the sections, Esc closes the inspector. Drag to pan the map, scroll to zoom,
click a character or room to inspect it, right-click to send a controlled character somewhere.

## AI providers

Put keys in `.env` (see `.env.example`). Characters pick a provider and model in the inspector or the
character editor; unconfigured providers fall back to local behaviour, labelled LOCAL. Settings shows
usage per model, the limits, recent errors and a "Test" button per provider. Prices used for the cost
estimate and the spending cap can be overridden with `AI_PRICING`.

## Recordings

Recordings and replay sessions are kept in the browser (IndexedDB), not on the server. Export saves a
clip as a WebM file (or MP4 where the browser can record MP4).

## Replacing the art

All art is drawn in code for now. To use finished art, put files in `apps/web/public/assets/` and
list them in `apps/web/src/game/assets/manifest.ts`.

## Phone app and desktop site

Every push to `main` builds everything on GitHub (see `.github/workflows/build.yml`):

- Desktop: https://thekidgilly.github.io/the-institute/
- Android APK: https://thekidgilly.github.io/the-institute/download/the-institute.apk (also attached to each GitHub release)

Sign in with the same account on both and your facility follows you. In the app, Update (banner or Settings → App updates) applies new versions without reinstalling.
