# THE INSTITUTE — Development Log

Newest entries at the top.

## 2026-12-17 — Library walls built like the lab's and the speech hall's

Mike's screenshot: next to the speech hall and the lab, the Library's wall types looked like a flat,
thin, light-grey outline seen from above. The hall and lab walls are dark stone that stands up, with
square-capped pillars. Each wall type keeps its own texture; only the build and view change
(front/building.ts):
- Wall tops are in each type's own stone, darkened, with a lit edge, not the light grey coping.
- Pillars with raised square caps (a square set in a square) stand at every corner, junction, run
  end and door jamb, and every four tiles along a run. That's the lab's "square formation".
- Back walls stand taller (TH 7 → 11 px in the wall tile, plus the face over the floor), with a
  pilaster under each pillar: a raised band in the wall's stone, lit left, shaded right, with a
  capital and a plinth.
- Side walls show the pillars as raised bands with their cap lines.
- Doors follow the walls' geometry (DOOR_GEOM): the doorway seen from above between a shared wall's
  faces is now 1 px (test updated).
- Checked in the browser: all seven types, in single rooms and in joined rooms, beside a placed
  speech hall.

## 2026-12-17 — Update never waits on a slow cloud save

Mike, twice: he tapped Update and the app looked frozen. Before restarting into a new version, the
app saved and then waited for the cloud copy to finish uploading, with no limit. Twice over, in
fact: once in apply() and once in switchTo(). With the lab and the speech hall on one big map, on
a phone connection, that could take minutes.
- Each wait is now capped at 5 s (updates.ts `briefly`). The game is already saved on the phone,
  and a cloud upload still running carries on at the next sync.
- The Update button says what it is doing ("Saving…", "Restarting…") and can't be tapped twice.
- Test: an Update whose cloud sync never finishes still restarts into the new version.
- Both of his screenshots showed the app running its built-in version from an old APK (the
  Experiments tab, from v1.0.73 or earlier), not the last update. When the app comes back up on that
  version, updating again takes it forward. Installing the current APK once makes that built-in
  version recent.

## 2026-12-16 — Layouts placed on the map you're on; the speech hall in the lab's walls; floor under walls

- **Placing layouts** (shared facility/placed.ts; ops `placeLayout`, `moveLayout`, `removeLayout`;
  `Facility.layouts`). In Library > Packs, the computer lab, speech hall and biodome are placed on
  the current map like a piece: in the middle of the view (or the nearest empty ground) and picked,
  so you can drag them. A layout stays one block: tap anywhere on it to pick it, then drag to move
  it with everything in it, people included. Delete in the dock takes it up, and Undo puts it back.
  It only goes on empty ground on maps you build. A second copy gets ids of its own. It carries a
  map cut down to its contents (`cropLayout`). "Open as its own map" is still there as the second
  button. Labs, halls and biodomes opened as their own maps earlier are noted as layouts on load
  (`adoptLayout`), so they move as blocks too.
- **Speech hall** (maps/obsidianHall.ts `squareHall`, applied to saved halls on load). The grey
  frame of obsidian wall tiles is gone, so the hall stands on the black like the lab. Its stepped
  stone walls are replaced by the lab's own pieces: north bays either side of the stage, the
  square-capped side panels down both sides, and entrance facades either side of its pediment. It
  keeps its own size and every seat. The walls stand on rock with the hall's floor drawn under them.
  The door moved in under the pediment, and corners closed in by the stage are walled. All 113
  seats and spots are reachable from the door.
- **Floor laid in under walls** (Mike's recording). Floor can now be laid on the rock under a
  painted map's walls. It is drawn there, but stays unwalkable, and wall pieces can still stand on
  it, so a checker hallway runs right up against the lab's wall. The lab's entrance foot (sealed with
  rock in the pack) is opened, so a hallway outside leads in.
- Rock under a map's picture is now any rock with floor drawn on it (shared `isPaintedRock`).
- The Library's Digital Operations import button is hidden once the pack is installed.
- No name plates on the lab and the speech hall.
- Doors set in rock (the layouts' painted doorways) get no steel threshold.
- Checked by touch in a phone-sized browser: placed all three layouts on a blank map; dragged the
  lab; placed the hall beside a lab opened on its own and moved the lab; laid a checker hallway up
  to the lab's wall. A simulated day with all three on one map runs in under a second.

## 2026-12-16 — Lab wall pieces go back into their wall; the lab straight on the black

Mike's recording: in the computer lab, a south facade piece had been dragged out of the wall onto
the black below. Every drag back showed red and glided away again, and the only place it would go
was in among the desks.

- **Why.** The lab's walls are painted over rock. A piece set on rock counted as being "out on the
  grounds" and was outside the perimeter fence, so it was refused. The empty black round the lab
  counted as floor, so the piece could go out there.
- **Painted walls take their pieces** (shared `isPaintedRock`, `placementProblem`): on a painted
  map (the computer lab, the biodome), anything can stand on the rock under the picture. Nobody
  walks there, so nothing put there is in anyone's way. A piece put back there keeps its room (or
  takes the room beside it). All 176 lab pieces, and 18 of the biodome's 19 that couldn't be put
  back before, can now go back where their map had them.
- **The empty black is not floor**: pieces can't be dropped there any more (effects still can).
  It's unwalkable nothing until a floor is laid, and it's where Mike's facade was lost.
- **Clicks back into place** (MapEditor, licensed.ts `packHome`): a lab piece that is out of place
  snaps exactly into its spot when dragged within two tiles of it. From its spot it can still be
  nudged.
- **No frame, no ledge.** Mike wants the lab straight on the black. The obsidian ring from v1.0.94
  comes off labs opened or saved with it (`reviseOperations` now removes the whole ring as laid,
  and nothing else), and the violet-grey fill round the walls is gone. The walls keep the speech
  hall's stone colours.
- Checked by touch in a phone-sized browser. A v1.0.94 lab save with the facade out on the black
  opened without the ring. The facade was dragged up by finger: green over its spot, and it landed
  exactly where the pack had it.

## 2026-12-16 — Computer lab in the speech hall's stone; people work there all day

Mike asked for the Digital Operations Hall (computer lab) to look like the Obsidian Assembly Hall
(speech hall), as rooms of one building, without importing another file. All of it is applied in
the app to the pack he already has installed; no pack art is in the repository.

- **Walls restyled as they are drawn** (game/operationsRestyle.ts, hooked into licensed.ts
  `sprite()` for the operations atlas): the lab's wall pieces, banners and door move from warm
  brown, gold-veined marble to the hall's stone at the same brightness: violet-black in shadow,
  cool violet-grey in the light. Bright, rich gold trim and lamps are kept (a touch quieter, like
  the hall's antique gold). Red banners and cyan screens are left as painted, and tan stone and
  veins go grey. The black left round the walls, on the pieces and on the floor painting, becomes
  the hall's dark violet-grey ledge, with a lighter lip where it meets the walls.
- **The hall's frame round the lab** (maps/operationsHall.ts, `reviseOperations`, registered with
  `addMapReviser`): a ring of the game's obsidian walls round the painting, like the speech hall
  has, open where the entrance steps come out. It applies to the lab when it opens and to labs
  already open or saved.
- **People off the south wall.** Non-blocking wall pieces drawn over the painting's rock made it
  walkable, so people could wander along the entrance facade. The rule that kept the biodome's
  painted rock off-limits now covers painted maps in general (grid.ts `PAINTED_FLOOR`).
- **Hungry people froze in maps with nowhere to eat.** In a lab with no canteen, hunger broke off
  work every step: the person re-decided, chose work again and was broken off again, about 6,000
  times in two hours. After breaking off for an urgent need, what they choose now stands for half
  an hour (engine `needsQuietUntil`). The same churn made the simulation over 100 times slower in
  the lab.
- **Simulation speed on big maps.** A decision checked every tile of every room for one it could
  reach. On a black 256 × 256 open site that is 65,000 tiles per decision for the unreachable
  ground; it now walks the shorter of the room and the reachable floor. The breadth-first search
  used `shift()` (copying its queue every step), and every path search cleared three
  map-sized arrays. These are now a read position and per-search marks on kept scratch arrays.
  A simulated day in the lab went from about 58 s to 0.5 s in tests.
- Checked with Mike's installed pack (locally, not committed): all 69 work places reachable from
  the entrance and the hall's middle, no walkable floor cut off, nothing walkable on the south
  wall. Over a simulated day every autonomous person worked, always settled at a desk spot, and no
  two people ever shared a tile. In the browser, people sit at the operator desks and the server
  banks through the afternoon.
- Tests: apps/web/test/operations.test.ts (the frame and its opening on a stand-in lab, painted
  rock not walkable under wall pieces, hungry people not re-deciding every step where there's no
  food, and the recolour keeping gold, red and cyan).

## 2026-12-16 — Digital Operations Hall private pack (review branch)

- Added a private, digest-checked .akpack loader and a Library → Packs entry with an editable furnished map. The art and Facility snapshot stay in the Director's device cache, separate from the existing licensed and Obsidian Hall atlases. No art or credentials are committed.
- Prepared a 54 × 54 tile hall on the normal black 256 × 256 canvas, with 100 separate operator desks and north-facing chairs, 3 supervisor work spots, 2 server banks, command display, walk-through floor inlay and decorative steps. Uses native obsidian walls, temple doors and floor finishes.
- 19 individually placeable 32-pixel-density sprites; the private package also contains 24 architectural/floor reference tiles. The latter are reference art, not new native wall/door types. Stage decoration is flat, not an elevation change.
- Rear-facing operator chairs use the existing seated-art placement; new operator desks and consoles get reusable work interaction spots.
- Independent package validation: 100 operator desks, 100 chairs, 103 work spots, 105 total interaction spots, 2,271 reachable walkable tiles, no blocking overlap; 8-tile center aisle and 10 straight cross aisles. Browser/Android playback, seated pose visuals, Vitest and TypeScript checks are pending (repository checkout unavailable in the authoring environment). Main untouched.

## 2026-12-16 — Old saved biodomes upgraded; the biodome comes to life

Mike's screenshot of v1.0.89: long grey bars across the map, smudges round the tables and planters,
no signs, a door panel on the entrance. That was a biodome saved before the rebuild: its flat
scene pieces (glass walls, the dome's crown...) were still furniture whose art no longer exists, so
they fell back to plain grey bars, and its pieces stood where the old cut-outs did.

- **Upgrade on load.** `addMapReviser` / `reviseMaps` (shared, mapRevisers.ts): the app registers
  upgrades for its ready-made maps; they run when a map or a saved world loads, after the hall's.
  `reviseBiodome` opens a pre-rebuild biodome (rooms `bd-room-n`, or flat scene pieces) as the
  rebuilt one. Tested with the facility the old code built.
- **Moving water** (front/waterShimmer.ts, FacilityScene.movingWater): glints travelling over the
  crests of slow crossing waves where the painting shows open water (the rainforest pond and the
  marsh), and streaks running down the waterfall; made once from the painting, played as a looping
  strip with an additive blend.
- **Effects placed in the plan** (biodomePlan.json `fx`): pollen in the rainforest, fireflies there
  and in the orchard after dark, ripples on the ponds, falling leaves in the orchard, bubbles in the
  life-support tanks, steam from a vent, a scanner sweeping the command screen, sparks at the
  assembly arm every few seconds. Effects no longer count as furniture for walking (grid.ts).

## 2026-12-16 — Biodome Research Complex: walkable, workable, high-resolution, sharp signs

Mike asked for a review of the furnished biodome (map and tileset): every path walkable, people
able to work in every district, a final premium polish, and the blurred district names fixed.

What the review found:
- **Most of the floor could not be walked.** The plan's walkable tiles missed the whole outer
  promenade, the desert's sand and the rooms' floors; some tiles that were walkable lay under the
  rainforest dome's glass and the pond.
- **Every piece was a plain rectangle** cut from the painting, floor and all: anyone walking behind
  a console or a tree vanished behind a patch of floor, and thin seams showed round every piece.
- **The art was blown up 1.6 times without smoothing** (10 painting pixels per tile shown over 16),
  which made uneven, jagged pixels; the district names were part of that painting, so they could
  never be sharp. The floor had gaps (a black bar by the orchard, lines at the top, grid-patterned
  fills where pieces had been cut out) and the game's own door plates were drawn over the arches.
- **Nobody worked**: people only work in their own workplace, and the cast's workplaces are rooms
  of the original facility. There was nowhere to sleep.

What changed:
- **Art (public/biodome).** The scene was put back together from its pieces, the ten painted
  names removed (each filled from what surrounds it; where the hydroponics sign was, a third bed in
  the right-hand column), stray lines cleaned, then enlarged with a super-resolution model (EDSR,
  4x) to 32 px per tile: `floor.webp` (the whole painting) and `sprites.webp` (the standing pieces,
  each cut along its own outline, plus the Library's biodome pieces, unchanged). Smaller than before
  (2.6 MB against 2.9 MB). The flat pieces (glass walls, the dome's crown, canopies) are now part of
  the floor painting.
- **Drawing.** `FacilityScene.paintedFloor` lays the painting in under the building, in blocks of
  16 tiles (each reaching a pixel into the next, so no hairline opens), smoothly filtered; a tile
  with floor finish `bd-floor-n` shows square n, so repainting or moving floor still works. The
  building layer leaves those tiles clear. Biodome pieces are drawn at 32 px per tile, smoothly
  filtered, without the extra drop shadow (the painting has its own).
- **Walking (biodomePlan.json).** Walkable tiles come from the painting: stone floor, carpets and
  the desert's sand, plus stairs, the marsh's boardwalk, the orchard's paths and lawns and the
  hydroponic aisle; two tiles only join if the floor runs between them in the picture (a rail drawn
  across the seam keeps them apart). Everything connects to the main entrance (tested).
- **Furniture.** Footprints at each piece's base, the tiles its art covers held by the piece
  (`blocks`, freed if it is moved), work places in front of consoles, tanks, beds, trees and
  benches, chairs at the tables. The hydroponic aisle is one tile wide, so people work only at its
  ends and from the side aisle (nobody is shut in it). Rooms: command deck, desert, marsh,
  rainforest (the walk round the sealed dome and the benches facing it), hydroponics, orchard,
  social commons (meals, rest and, for now, sleeping), life support, workshop.
- **Signs.** Rooms can say where their name sign hangs (`Room.sign`); `front/signLayer.ts` letters
  them over the map as page text, like the name plates: sharp at any zoom, sized with the map.
- **Work.** People with no workplace on the map (`workRoomId` missing or not on it) now pitch in
  wherever there is work (LocalBrain proposes work; the engine lets them use any work room).

Checked: biodome.test.ts (reachability, every spot usable, a day and a half of life: work in at
least three districts, meals, sleep); three simulated days with ten people (no one stuck for long
beyond the engine's usual rare waits, which the original facility shows too); screenshots by day and
night with people working, eating and sleeping.

## 2026-12-16 — Name plates crisp and a little larger

Mike's screenshot: the name tags over people were badly blurred.

- **Cause.** The map's canvas is drawn at page size (393×736 on his phone, whose screen has
  2.75 pixels for each of those) and shown with pixelated scaling so the art stays sharp. Text
  drawn into that canvas was blown up the same way: blocky and soft at once.
- **Fix.** The plates are now ordinary page elements in a layer over the map
  (`front/nameLayer.ts`, styles `.name-layer`/`.np` in theme.css), so the phone draws their text
  at full screen resolution. After each frame the scene places every plate under its person's
  feet (`placeNamePlates`, on the game's post-render event); they keep the old size rules
  (shrink a little zooming in, hidden when far out), stack when people stand close, ignore
  touches and sit under the sheets.
- **Larger.** Plate 17px tall (was about 15), name 12.5px (was about 11.25), role line 9.5px.
- The layer is made before anyone is drawn in `create()`, so people already on the map when the
  app opens get plates too (scene.test.ts checks one plate per person).

## 2026-12-16 — The map locking up after a person's card is put away

Mike's recording: tap a person, drag their card down to put it away, tap the black map to let go
of them; after that every touch zoomed the map wildly and taps picked the room and facades.

- **Cause.** The game also tracks touches that start on the page around it (a card, a button).
  The card closed in its pointer-up, so it was gone from the page before the touch's end event,
  which then never reached the game: it kept that finger down for good, and every later
  one-finger touch was taken for a pinch with it. Reproduced with real touch events (each with
  its own id, as on a phone): a one-finger pan zoomed 0.62 → 0.37.
- **Fixes.** The card closes (or shrinks) only once the touch has ended (`Panel` in
  `components/ui.tsx`). The map counts only fingers that went down on the map for pinches and
  taps (`FacilityScene.fingers`), and each time a touch starts or ends it lets go of any touch
  the screen no longer has (`watchLostTouches`, ended far off the map so it taps nothing). A touch
  the phone takes back (touch cancel: a system swipe) is no longer a tap and drops an edit under
  way. The glow on a person picked in the editor now goes when their card is put away.
- Checked with `fv/audit/gestures.mjs`: the recording's sequence, the card dragged by its title,
  expanded, shrunk and closed, closed with ✕, switched to another person, the Library sheet
  dragged away, a touch lost on purpose (an element removed under the finger), a two-finger pinch
  then one finger, and the edit tools' tab: no finger left down, no pinch stuck, no zoom from one
  finger, no glow left behind. The old code fails the first steps.

## 2026-12-16 — People half as big again, true colours, and the hall's pieces cut out

- **No blue tint.** People waiting for a run (frozen) were drawn with a blue tint, which with the
  room's lighting read as a dark filter over them. Gone: they keep their own colours, and the ❄
  over their heads still says they're waiting. Silhouettes of people behind art are a neutral
  light, not blue.
- **Size 1.5×** (Mike's pick from 1, 1.25 and 1.5): `CHAR_SCALE` in `FacilityScene` (their sheets,
  drawn at twice the detail, now show at 0.75). Everything sized off a person follows it: shadow,
  selection ring, the ❄ and other marks, speech and thought bubbles, the camera's follow offset,
  the behind-art test. `setCharScale(k)` changes it live.
- **Detail at any zoom.** The game draws pixel art sharp (`pixelArt`), so shrunk people (zoomed
  out) lost pixels at random. Character sheets are now power-of-two canvases, so the renderer
  keeps mipmaps of them, and are sampled from the nearest mipmap, sharp (`smoothWhenSmall`):
  zoomed out they're averaged down cleanly, zoomed in they stay crisp pixel art. Compared with
  blending mipmap levels (blurry) and plain sharp sampling (pixels dropped) on the phone's view.
- **Hall pieces cut out.** The Obsidian pack's candle stands, globes, plants, banners and podium
  were rectangles with the backdrop, curtains and floor painted round them, so anyone beside one
  was cut off by a block of background (worse at the bigger size). `game/hallCutouts.ts` holds
  their own shapes (silhouettes worked out from the art; the art stays on the device) and
  `licensed.sprite()` clears what lies outside them. The pack's other pieces have holes where
  these stood, so each piece's original picture is also laid flat under everyone
  (`ObjectArt.under`): the room looks exactly as before, and people now stand in front of what is
  behind a piece and behind only the piece itself.
- Seated people at 1.5× still sit over the seat (head, shoulders and back); sitting them behind
  the seat back hid all but the top of their heads.
- Checked in the browser with the real pack: the Director's view at the three sizes, close-ups,
  the assembly run (audience seated, speaker at the podium), people beside the candle stands,
  the doorway silhouette; tests for the cut-outs and for size, tint and sheet sizes in the scene.

## 2026-12-15 — Obsidian hall: nobody vanishes behind the art; seats, a podium and speeches

Mike's run in the Obsidian Assembly Hall ("sit in the seats and listen to the leader's speech"):
the avatars disappeared and nobody sat or listened. Causes and fixes:

- **Hidden behind the art.** The pack's layout marks only each piece's base row, but its big
  pieces (the eye backdrop, the side walls, the drapery, the facades, the rows of seats) are drawn
  tall over walkable floor, and the stage and its apron were drawn as furniture, so anyone on that
  floor or on the stage was drawn under the art. `shared/facility/hallRevision.ts` (`reviseHall`,
  applied on load, when a map is loaded or opened, and by the furnished-hall builder) closes the
  floor each piece's art hides (`FacilityObject.blocks`: rects relative to the piece, from the
  art's opaque pixels; `NavGrid` applies them), makes the stage and apron flat, gives the podium a
  speaking place behind it (facing the hall, head and shoulders over it) and each seat its place,
  and makes the hall a room to watch from. People saved standing behind the art are moved onto the
  floor when the world loads. The revision first sealed the double entrance; the doorway through
  it to the hall's door is open again, and the floor right behind the podium is closed (only its
  sides, the speaker's way in, stay open). Checked with the real pack: every seat, the podium and
  the door can be reached; of 809 tiles of open floor, 23 are still partly behind art (the
  doorway, the podium's two sides, two seat ends and one tile by the east armillary), where the
  silhouette below shows whoever stands there.
- **A silhouette for anyone behind art** (`game/front/occlusion.ts`): the scene keeps a coarse map
  of each piece's opaque pixels and draw depth; someone whose head, face and chest are covered gets
  a pale silhouette over the art. Works for every pack, not only the hall.
- **Sitting in the hall's seats.** A seat drawn taller than its tile, sat in from behind, now draws
  its sitter in its art: centred on the seat, over it, cut off at the waist so the seat's back
  hides the rest (`SEAT_SIT`, `SEAT_CROP` in `FacilityScene`). Flat pieces no longer count as
  furniture to sit at.
- **Directions not followed.** A run paired everyone up to talk ("talk with Bram"), and a plan had
  no way to say "sit here" or "give a speech" (Proctor's plan even said nobody speaks). Now an
  experiment participant can have a **post** (a seat, the podium, a tile, with a facing) and a
  **conduct**: `free` (as before), `hold` (stay in their place, listening: no pairing, no
  wandering, seated if it's a seat) or `address` (speak to the room from it). Starting a run puts
  everyone with a post on it. A speaker addresses the room in parts with pauses
  (`tickSpeeches` → `Simulation.startAddress`): each part is one call to the speaker's own model
  (`addressPrompt`, max 600 tokens, carrying on from what was said; local words when there's no
  model), its lines shown one by one in the speaker's bubble; everyone in the room remembers it,
  and it goes into the run's dialogue and report. Listeners think about the speech.
- **Proctor** reads each room's furniture ("112 seats in rows facing the front, a podium to speak
  from") and gives people a `post` (seat, podium, front, any) and `conduct`. Its rules: an
  audience, jury or class sits and holds; whoever speaks to them gets the podium (or the front) and
  addresses the room, and the brief says what the speech is about. `places.ts` hands out seats
  front row first, from the middle out, skipping seats other experiments have taken. The card
  shows each person's **Place** (Moves about · Seated, listens · At the podium, speaks · At the
  front, speaks · Stays in place) and it can be changed there. Without a model, the built-in recipe
  seats an audience for a speech too. An experiment already set up, even while it runs, can be
  re-seated by asking Proctor (tune `post`/`conduct` → the new `setPost` command, undoable).
- Fixed on the way: "Set up 3 people…" was taken as a request to change people (the offline recipe
  read "set" as "tune").
- Tests: `sim/test/hall.test.ts` (closed floor, open seats, the podium's place and sides, the
  doorway, people moved out from behind the art, a seated audience and a speech, the speaker's model
  asked part by part), `ai/test/address.test.ts`, and Proctor tests for posts, seat limits, a
  second experiment's seats, the recipe and re-seating a running experiment (172 tests in all).
  Browser checks with the real pack (`fv/audit/hall.mjs`, `hall2.mjs`, `tune.mjs`).

## 2026-12-15 — Characters in the edit toolbar; the lock moved there; Night switch gone

- The edit toolbar's handle on the right edge is always there, locked or not. Its first button is
  the map editor lock (Locked / Editing); the ☰ menu's Map editor and Night switches are gone.
  Locked, the strip has the lock, a tapped character's tools and Undo; editing adds the map tools.
- Tapping a character (locked or not) puts their picture at the top of the strip, like a piece:
  tap it to edit them, Follow (camera) and **Remove** (one tap; Undo brings them back). Their info
  card opens at the bottom as before, and the strip now stops above any bottom sheet so the
  sheet's close button isn't covered.
- Checked in the browser: tap a character locked and unlocked, change how often their model
  decides, speech and autonomy on the card, rename them in the editor (their Library sprite kept),
  remove and undo, lock and unlock from the strip.

## 2026-12-15 — My experiments (cards) and the experiment report document

- Proctor has two tabs: Chat and **My experiments** (`app/sections/ExperimentBoard.tsx`). Every
  experiment is a card: live runs first (pulsing LIVE, progress against the run length, who is in
  it, Watch / Pause / End), then ones set up and ready (Start run), then completed ones with their
  verdict and **Open report** / Run again. Tapping a card opens its full screens; the old list and
  templates are one link below.
- When a run completes, Proctor writes its **report document** (`proctor/report.ts`): Kimi
  (Highspeed, thinking off) reads the run's dialogue, events, measures, relationship changes and
  everyone's role, mission and secret, and answers with a verdict against the success criteria,
  executive summary, overview, findings, highlighted quotes, an assessment of each participant,
  turning points and recommendations. `checkDocument` keeps only quotes that were really said and
  assesses everyone; signed out or if Kimi fails, a plainer document is written from the same
  evidence. Kept on the run (`ExperimentRun.document`, command `setRunDocument`). Runs that ended
  before this version get one on request (Write report).
- `RunDocumentView.tsx`: the document on Artificial Kontrol letterhead (logo lockup, document
  number AK-EXP-####-R##, Level B-3 / Director's eyes only, date), verdict stamp, numbered
  sections, stat tiles, pull quotes with portraits, participant cards, a timeline, relationship
  shifts, signature block. Rewrite, and Export as one standalone HTML page.

## 2026-12-15 — Fix: the app went black when the edit handle came back

- The edit toolbar read two settings (floor drag mode, ring width) after its "hidden" early
  return. With the map editor switched off (☰ → Map editor), the handle is hidden; picking
  something in the Library switches editing back on, the toolbar appeared with more hooks than
  before, and React took the whole app down (black screen). The hooks now come first; a shell
  test switches the editor off and on.

## 2026-12-15 — Proctor fills a room: different sprites, full profiles, mission prompts; tested live with Kimi

- A new chat opens with a plain hello ("What do you need set up today?"), no ready-made requests.
  Chips only answer a question Proctor asked (which room, who did you mean).
- Two passes. The roster (Kimi K3.1 Pro Highspeed, thinking off, ~2–11 s): who, which sprite, which
  model, the room, the run. Then each person's profile written on its own call, four at a time
  (~3–12 s): backstory, mission prompt (what their AI is told: who they are, why they are here,
  what to try, how they talk, to stay in character), 4–7 things they know, a secret (a private
  memory), how they know the others, personality. A profile call sees only the others' names and
  roles, never their briefs or secrets. A failed profile is written from the roster. Typical full
  cast of four: 11–22 s.
- `checkPlan` makes the roster safe: "4 different characters" get four different Library sprites
  (unused ones first, then ones only worn in other rooms, then the drawn facility looks, each drawn
  with its own face, hair, skin and build); posed sprites only for people who stay put; the ghost
  only for a spirit; first and full names unique on the map (renames carried into the reply);
  "the room I just made" is the newest room, "this room" the selected one, else the one in view;
  no room named means the selected, in view, or a free room, never one another unfinished
  experiment uses; a count that comes up short is flagged.
- Follow-ups: "make Marcus more aggressive" adds to his mission prompt (`addInstructions`) instead
  of replacing it; "switch everyone to Highspeed" also updates the experiment's roster, so starting
  the run no longer puts the old model back; someone who isn't on the map gets a question with
  their likely names as chips; "make one of the guards leave" asks which, then removes them.
  "Add a mediator to that experiment" adds just that person to the same experiment.
  "Start it right away" sets up and starts in one tap.
- The setup's briefings and relationships are logged for undo but no longer each add an incident
  (`inBatch`): a cast of four now adds four "Created …" lines instead of ~40.
- Characters' own Kimi calls go without thinking (`RelayAdapter` extra `{ thinking: false }`).
  Measured live: Highspeed 2–5 s a call, Pro 5–30 s (with thinking, Pro took over a minute and
  every reply fell back to built-in lines). The engine waits 25 s for a decision and 40 s for a
  conversation at normal speed (was 6 and 9), the scheduler 40 s a call (was 25): in a four-person
  run on Pro every line of dialogue came from Kimi.
- Experiments: the run's own housekeeping objectives ("…: idle in Lab A") no longer fill the
  incident log and the participants' memories; an odd one out joins the pair before them; anyone
  can seek company in a room where there are people (a room built on the map has no purposes, so
  AI choices to talk there were overruled). Runs default to 2 hours (a sim minute is about a real
  second; one conversation takes several).
- New people default to Kimi K3.1 Pro Highspeed (Pro when asked for): 2–5 s a reply in live runs,
  dialogue as good, at twice Pro's price per token.
- `kimi-chat` v6 serves signed-in users only (token role `authenticated`): the app's public anon key
  is a valid token too and could otherwise spend Kimi credit.
- Relay (`kimi-chat` v5): `thinking: false` asks Kimi for no thinking pass (falls back if a model
  refuses); 2048 tokens of headroom on top of the answer budget so a thinking model can't use the
  whole budget and answer nothing; an empty cut-off answer is a 502, not an empty reply.

## 2026-12-15 — Characters no longer stand on walls

- A wall's face hangs FACE_DROP (13) px down over the tile in front of it, past the middle of the
  tile where feet are drawn, so anyone on a room's top floor row (or just south of any wall,
  window or door) looked like they stood on the wall. Those tiles now draw characters 7 px lower,
  feet just below the face, blended as they walk (`FacilityScene.buildFaceLift` / `liftAt`).
  Navigation is unchanged (one-tile hallways and doorways still work).
- Checked with a character on every side of a room (inside and out, corners) and of free-standing
  horizontal, vertical and L-shaped walls: only the tiles south of a wall were wrong, and are fixed.

## 2026-12-15 — Edit toolbar: short handle, scrolls on short screens, no banner

- The edit toolbar's tall thin strip is now a short rounded handle on its top-left corner: just an
  arrow with nothing in hand, the piece's picture above the arrow when something is. The tools column stops above the map's bottom edge
  and scrolls, with fades for more above or below; on short screens (a phone on its side) the
  buttons sit two to a row, so everything fits.
- No banner at the bottom while using a piece or tool: what is in hand is said once in a small note
  at the top of the map that fades after ~3 s (warnings show the same way, in amber).
- Done is a small x on the corner of the picture of what is in hand (or its own row for the
  eraser). The floor modes (Drag, Around ×1–3, tap again for wider) moved onto the toolbar.

## 2026-12-15 — Tapping open ground no longer lights the whole map

- Open ground is stored as one outdoor "room" covering the map, so a tap on it flashed the blue
  room glow over everything (and a double tap opened it). Taps there now count as outside any room,
  and the room glow never draws for open ground.

## 2026-12-15 — Effects polished to the 32 px look

- `game/fxPolish.ts`: each effect is redrawn at twice the detail the first time it is used (Scale2x
  edges) and shown at half size, like the furniture. Glowing effects get a hot white core, a gloss
  line along their top edges and a soft bloom; solid ones (ice, smoke, shadow, water) get a
  selective outline in a deep shade of their own colour, a top highlight and a bottom shade.
- The map plays each effect from its own polished texture (`FacilityScene.fxSprite`); Library and
  dock pictures polish just their fullest frame. Effects that aren't used cost nothing, so phone
  memory stays as it was (the 2x sheet for all 88 would have been four times the size).

## 2026-12-15 — 30 more special effects; the Effects tab works; no "Show more"

- 30 effects added from PVFX Foundry (CC0), chosen for the facility: storm field, lightning strike,
  chain lightning, static burst, warp jump, laser beam, lightning blast; time stop, arcane rain,
  dispel, sanctuary, resurrection, holy nova; shadow tendrils, void implosion, doom mark, grave
  rise, soul harvest; warning zone, ground crack, waypoint beacon, implosion; frozen ground, freeze
  encase, whirlpool, geyser (new group Ice & water); snowfall, water caustics; smoke bomb, spore
  burst. 88 in all. The sheet is now 2048 wide (2048x2055) to stay under phones' 4096 px limit.
- The Library's Effects tab was empty (the Library listed only the packs' collection): the effects
  are in it now, and `loadFx` tells the Library when they arrive.
- Library grids show every piece (no "Show more"); each tile paints its picture as it nears the
  screen (`LazyThumb`).
- An effect's still (Library, dock) is its fullest frame, not its largest.
- Placing and triggering is the existing flow: tap in the Library → on the map with the glow →
  drag → Settings: Always / Every… / At night / During events / During experiments / Only when I
  play it, speed, and Play now.

## 2026-12-15 — Proctor: the experiment assistant replaces the Experiments tab

- The footer's Experiments tab is now **Proctor** (`app/sections/ProctorSection.tsx`, `proctor/`).
  Describe an experiment in chat; Proctor answers with a setup card: participants from the Library
  (plus two drawn facility looks and the goat), each one's bio, instructions, briefing knowledge and
  model, the room and run length, all editable. **Set it up** creates the characters in the room
  (held in place until the run starts), briefs them (memories tagged `briefing`), saves the
  experiment, and flies the map to the room; then **Start run**. Every step is an ordinary
  undoable command. Follow-ups ("make the agent more patient") come back as changes to apply.
- Proctor thinks with Kimi K3.1 Pro through the `kimi-chat` relay (signed in; keys stay server-side).
  It answers in JSON; `proctor/plan.ts` checks every look, model and room against what exists before
  showing or running anything. Signed out or offline it uses built-in recipes (`proctor/recipes.ts`;
  the goat communication study is written out in full) and asks which room with chips.
- `kimi-chat` reply cap 1200 → 3000 tokens (a full plan), deployed as version 3.
- The old Experiments screens open from Proctor's Experiments button (and back with ‹ Proctor).
- The goat's portrait is its own sprite (was a drawn human face).

## 2026-12-15 — Edits repaint only what they change

- Wall, door, window, floor and room edits repaint only the parts they can change (`front/partial.ts`:
  the changed tiles plus the whole box of every room or hallway touched, with a wall-height margin),
  laid into the last picture. The building painter skips work outside its clip and keeps its face
  map for the clip only (was a full-map grid, ~64 MB on a 256x256 map). Checked pixel for pixel
  against a whole repaint across 50 edits (fv/audit/partial.mjs) and in `test/partial.test.ts`.
- Block upload re-checks only blocks touching the painted parts.
- Repaint after a room / door / window: 111 / 66 / 33 ms (was 116–183 ms each).
- Fix: restyling a window or wall, or changing a room's wall type, didn't redraw the map (the change
  detector ignored wall styles, room boxes and windows).

## 2026-12-14 — Goat communication experiment

The pack adds one live goat and 19 props at 32 art pixels per tile. The private importer appends a shelf to the collection atlas. Select Experiment goat in Packs to create a character, then tap the character to configure its model. The leash anchor travels with an editor move. Autonomous movement stays within two tiles on each axis.

The experiment camera uses the door editor’s wall hit testing. Drag it to an exposed wall face to mount it and aim its surveillance preset. Drag it onto the floor to detach it.

## 2026-12-14 — Windows like doors; characters drop in; editing audit fixes

- Library: Doors and Windows are separate tabs; all 25 doors in one list (no wall-type groups).
- 25 window styles (`WINDOW_STYLES`, `FacilityWindow`, `facility.windows`): set into one to three wall
  tiles (glass, so still see-through walls), drawn flush on every face of their wall like doors
  (front/windows.ts on the shared view machinery in front/openings.ts) with the pane as a fine glass
  line on the wall top. New edits `addWindow`, `moveWindow`, `removeWindow`, `restoreWindow`,
  `setWindowKind`; the eraser takes a window out whole (undo restores it), windows travel with their
  wall when a room is moved or resized, and any window whose glass is gone is dropped. Same flow as
  doors: drop from the Library, drag onto any wall (snaps and turns), tap a wall, pick and drag to
  move, settings sheet (style grid, Move, Remove), Delete on the toolbar.
- Characters: tapping one in the Library brings them onto the map where you are looking (nearest free
  floor; a clear message on a bare map), picked with the furniture's LED glow. Drag them to another
  spot (quiet `teleport`, no "teleported" memory); tap them for their sheet (settings, mind and model).
  New command fields: `createCharacter.tile`, `teleport.quiet`.
- The edit toolbar steps aside (slim tab only) while a finger drags or draws on the map.
- A room or wall just drawn stays outlined until the map shows it (no blank moment).
- A piece placed by tapping (e.g. a copy) is picked afterwards, so Flip/Delete/Copy are right there.
- Fixed dark specks along bright floors next to wall lines (the 2x refinement treated the floor's edge
  pixel as a thin line beside the outline).
- Measured: editor work per frame while dragging ~2 ms; repaint after a wall/door/window edit
  ~70-180 ms here (mostly painting the walls and floors).

## 2026-12-14 — Doors sit flush in their walls, on all four sides; drag them in from the Library

- Doors no longer stick out. Each door is drawn only inside the wall it is in, on every inner face
  that wall shows: whole in the back wall of the room below it; foreshortened (seen from above and
  behind) in the front wall of the room above it; turned to the wall's angle in a left or right wall
  (the two mirror images); and, inside the wall's thickness between the faces, the doorway seen from
  above (jambs, the shut leaf, the sill). A door in a wall between two rooms shows on both sides.
  Before, a front-wall door hung below the building, side doors were a slab across the wall, and dark
  openings were cut on both sides of every door even where there was no room.
- `doorLook` (front/building.ts) works out, pixel by pixel, which view of a door goes where, from the
  same geometry the walls are painted with (`boxFaceAt` mirrors `paintBox`), so doors are cut at
  room corners exactly like the walls. The building's doorway openings (seen when a door stands
  open) use the same map, and the building outline now runs across doorways.
- front/doors.ts paints each of the 25 styles once square-on (with the wall's own top and foot lines,
  no sill on the floor); the front and side views are taken from that face (rows kept by
  `keepRows` so edges survive the squeeze), shaded like the faces they sit in. `paintDoor(kind,
  look)` composes them; `doorFaceArt` is the door on its own. Library pictures show the doorway on
  the wall top too.
- The flow: a door picked in the Library drops into the middle of the map you can see, square-on, with
  the furniture's LED glow. Drag it: over any wall of any room it snaps in and turns to that wall's
  view (the loupe names the wall: "Left wall · Lab", or both rooms for a shared wall); let go and it
  is in, picked. Let go anywhere else and it stays where you left it, in hand, with a note to drag it
  onto a wall. One finger elsewhere still pans; a tap on a wall puts it straight in; Cancel puts it
  away. A placed door is moved the same way (off the walls it goes back where it was). A door being
  dragged hides its status light too.
- Tests: apps/web/test/doors.test.ts checks every door's look against the wall painter's own face map
  (single walls, shared walls, corners) and that nothing reaches outside the wall.

## 2026-12-14 — 25 door styles; door flow fixed; pack door scraps purged

- Library → Doors & windows: the 415 pack fragments filed there (Public Bathroom, Coastal Furniture,
  Ruined Temple door and window tiles: small frames and wall bits) are out of the Library and its
  search (`notDoorScrap` in catalog.ts); any already on a map still draw.
- 25 door styles (`DOOR_STYLES`, shared), grouped by the wall type each is made for: facility panel
  (lab sliding, security, blast, airlock), walnut (oak panel, library double, study, arched oak),
  brick (warehouse shutter, barn, fire exit), clinical tile (ward swing, clean-room, surgery, glass
  sliding), padded (cell, padded, isolation hatch), concrete (bunker, vault, rusted steel), obsidian
  (gilded, temple, lodge, crypt gate). Painted at 32 px per tile in `front/doors.ts` (back/front wall
  faces and side-wall slabs); Library pictures show each door set into its wall.
- Single doors are one tile wide, pairs two (`addDoor` `width`, taken from the style; a pair at the
  end of a wall takes the tile before). New `moveDoor` op: one edit and one undo step, style and
  lock kept.
- The flow: pick a door, tap a wall (or right next to one): it goes in and is picked (LED frame,
  door on the edit toolbar). Tap anywhere on a door's picture to pick it (a back wall's door hangs
  below its tile: that part counts now). Drag a picked door along the walls to move it (ghost shows
  where; refused places say why). Edit toolbar: its picture opens its settings (style grid, lock,
  Move, Remove), Delete, Done. A door taken away by Undo is let go.

## 2026-12-14 — Seven wall types, one wall tool, no wall screens

- Library → Walls lists wall types instead of separate Room and Wall tools: Facility panel (the
  standard), Walnut panelling, Red brick, Clinical tile, Padded cell, Bare concrete, Obsidian and
  gold, each with a picture of its wall (`wallSwatch`).
- With a wall type in hand: drag along a row for a straight wall; drag out both ways (3×3 tiles or
  more) for a room with walls all round. The outline shows which it will be (the wall's tiles, or
  the room with its size). A tap on a room gives it that wall type, a tap on a wall standing on its
  own changes that whole run, a tap on open ground puts down one wall.
- Data: `WALL_STYLES` (shared), `Room.wall`, `floor.walls[]` for walls standing on their own;
  `setTile(s)` take a `style`, `buildRoom` takes `wall`, `setRoom` patches `wall`, new `styleWalls`
  op; the eraser, opening a wall and their undos keep the type. Painted in `front/building.ts`
  (`WALL_FACE`: panel, wood, brick, tile, padded, concrete kinds).
- New rooms no longer come with the cyan screens set into their side and front walls (they read as
  windows). Glass is only what you add from Doors & windows.

## 2026-12-14 — Pen pointer: the white tile square again

- A hovering S Pen (or mouse) shows a white square on the tile it points at instead of the soft dot:
  the same square as the map editor's (1 px white line inside the tile, faint white fill). The
  editor's own next-tile square is now white too (`CURSOR` in MapEditor.ts), so the two match.
- Hidden while a tool is in hand, a piece is picked or something is being dragged, and when the pen
  touches or leaves the screen. `front/penDot.ts` removed.

## 2026-12-14 — Library pieces drop straight onto the map

- Tapping a piece in the Library closes it and puts the piece on the map at once: in the middle of the
  part you can see (left of the edit strip), on the nearest spot it may stand, clear of other pieces
  where it can be. It is picked straight away (LED glow, edit strip open), so a drag takes it where it
  should go; Done lets go, Delete or Undo takes it off. A tip says so the first time.
- When nothing in view fits, the piece stays in hand as before, its ghost aimed at the middle of the
  view, with a message to drag it into place.
- `MapEditor.dropIn` / `freeSpot`, store action `hold`. A picked piece that disappears (Undo) is let go.
- Replace (piece settings → Replace) is unchanged.

## 2026-12-14 — Visual audit: brand blue replaces army green

- The army green accent (`--olive`, `--olive-2`, `--green`) is gone. New accent vars in `theme.css`:
  `--accent #62a8ff` (the header rule blue), `--accent-2 #a7cdff`, `--accent-deep #24466f`,
  `--accent-glow`. The old names remain as aliases, so nothing else needs to change.
- Blue now on: update and save-conflict banners, primary buttons (soft gradient, hover and disabled
  states), switches, progress bars, OK badges, section-title markers, Library tabs, card hovers, focus
  rings and text selection. The map editor's teal (#64ece2 family) is unified to the same blue: piece and
  room outlines, handles, LED glow, room pings, Library icons. Valid placement stays green; amber stays
  for "current" (active tab, chips, clock).
- Neutrals with a green cast (panels, lines, sheet backgrounds) are now plain graphite.
- Small polish: messages get a thin blue left edge, blur and an inner highlight; cards lift with a glow
  on hover and press in slightly; inputs show a soft blue ring on focus; the sheet grab bar and its hint
  are quieter. With the floor bar up, messages sit above it instead of over its buttons.

## 2026-12-14 — Move and resize rooms

- In build mode, a tap on a room (its floor or its walls) picks it: an LED outline with handles at the
  corners and the middles of its walls, and the room on the edit toolbar (Settings opens its sheet;
  Delete takes it down; Done lets go). Drag anywhere on it to move it; drag a handle to resize it. While
  moving, the room as it will be follows the finger (floors, walls, doors, windows and furniture); while
  resizing, its new walls and size. Red, with the reason, where it can't go; on letting go it stays put
  and says why. A tap on a piece inside still picks the piece; a tap outside lets go of the room.
- New map edits `moveRoom` and `resizeRoom` (shared `edit.ts`). Moving takes everything with it: walls,
  windows, its doors to the outside, the floors laid in it, its furniture (same ids and settings), lights,
  camera, and the people standing in it (the engine moves them with the room; `EditResult.shift`). Undo
  puts it all back, people included. Resizing keeps the contents where they are, moves each door and
  window with its own wall, lays the room's main floor in new space, and refuses to leave furniture
  outside the walls. Walls shared with a neighbour stay with the neighbour; doors into another room are
  taken out when the rooms no longer meet. Rectangular rooms with walls all round (Room tool or wall
  outline) on maps you build.

## 2026-12-14 — Occult Set A (20 pieces)

- A new Library pack, **Occult Set A**: obsidian altar, rune obelisk, grand candelabra, scrying orb,
  summoning circle (a 4×4 floor piece: walkable, furniture can stand on it), sealed sarcophagus, séance
  table, ritual brazier, containment cage, bone throne, occult bookcase, apothecary cabinet, sigil banner,
  horned idol, blood font, psychic resonator, black mirror, armillary orrery, ritual gong and bound crystal.
  Large pieces (2×1 up to 3×2, the obelisk, mirror and banner about four tiles tall) at 32 px per tile, in
  Rituals, Storage, Speeches & ceremony and Lab equipment. No people or figures.
- Drawn in code and approved by Mike (`scripts/art/occult_set_a/`), with the house finish: the Library's
  graphite grade, materials muted so the colour lives in the lights (candles, runes, green fire, blood,
  crystals), and the shared one-pixel #11111a outline like the lab sets.
- `add_to_library.py` appends the frames to the private `atlas.png` (now 1344×3529) and the pieces to
  `collection.json`; the art itself is only in the private store. The circle is in `FLAT_PROPS`.

## 2026-12-14 — Map builder audit: every tile tappable, edits instant, clearer feedback

- Fix (from a recording): tapping the row above a laid floor row laid nothing and stacked "That floor is
  already laid there" messages. A press snapped to the nearest "flush against a wall" line within a whole
  tile, so the tile next to such a row could never be started on. Now the pressed tile is the tile laid,
  and the moving corner (floors, rooms, wall outlines) and the pressed room corner snap only when the
  finger is on the border right next to a line (`assist.ts` MAGNET, the finger's position between tiles),
  the same rule as dragging pieces. Equal room spacing snaps the same way, so every gap can be made.
- Edits are instant: a floor stroke, room, wall or erase used to repaint the whole building (200–400 ms
  after the finger lifted, more as the map grows) and wait for the next tick. Now (FacilityScene):
  the building layer is kept in fixed 16×16-tile blocks and only blocks whose pixels changed are
  sharpened and uploaded again (pixel-identical to a full repaint, checked); furniture and people are
  kept through a repaint (no blink); the grass layer is kept; the far-view roof is painted a moment
  after editing pauses; and a map edit or undo shows at once instead of on the next tick (LocalHost).
  Measured on a phone-size screen: 6–30 ms from finger up to the map changing (was 130–340 ms).
- With a piece or person in hand, press and drag aims it (the ghost and loupe follow the finger) and
  lifting puts it down; before, a drag panned the map and placed nothing. Two fingers still pan and zoom.
  Placing uses the same gentle snap as dragging a piece.
- Dragging toward the bottom of the map now scrolls it: the bar over the bottom of the map counts as
  the map's edge.
- Feedback: a tap with the Room tool says to drag corner to corner; letting go of a room that cannot go
  there says why; laying a floor over itself, filling a room that already has it, or erasing bare
  ground says so once, calmly, instead of an error; the same message never stacks (it is refreshed).
- The floor preview while dragging shows the floor's own colours tile by tile (a checkerboard shows its
  squares). Fill turns off when another tool is picked. The bottom bar no longer repeats Undo (it is on
  the edit toolbar), so it fits on one line with the floor modes.

## 2026-12-13 — Guild Hall, Ruins and Ruined Temple as Library packs

- The ruins and guild pieces added earlier were catalog entries, which the Library no longer lists (it shows
  packs from `collection.json`). They are now three packs under Library → Packs: Guild Hall (56), Ruins (40)
  and Ruined Temple (538: the temple buildings, gargoyles, pillars, rubble, trees, bushes and flowers, urns,
  banners, gold, bones, the chest, lever, spikes, blade trap and lattice gate, and its ground, wall and floor
  tiles). All in the collection's grade.
- No people from these packs, however small: the temple's cultists, explorers, leader and ghost sheets are not
  used, and the two figures drawn into its object sheet (one standing, one on a stone slab) are left out.
- `scripts/licensed/add_more_packs.py` cuts the sheets into pieces, names them, grades them and adds them to
  `atlas.png` (the collection image is nearly full) and to `collection.json`. The old catalog entries are gone.
  The art itself stays in the private store, never in git.

## 2026-12-13 — Every tile reachable when dragging a piece

- Fix: dragging a piece next to another skipped the tile right beside it. The layout assist pulled any piece
  within a whole tile onto the other piece's edge line, which on a tile grid meant the neighbouring tile could
  never be landed on, and the pull could even put it on top of the other piece. Now (`snapPiece`): the held
  position between tiles is used and the pull only acts within 0.6 of a tile of a line; a pull never lands a
  piece on another solid piece; and "flush beside" (left, right, above, below) is a snap target of its own. A tap
  to place goes exactly where tapped.

## 2026-12-13 — A tapped piece goes to the edit toolbar, not a sheet

- Tapping a piece on the map no longer raises its settings sheet. The strip comes out with the piece's picture at
  the top (glowing, with "Settings" under it) and its Copy, Flip and Delete tools; tapping the picture opens the
  full settings sheet (name, move, effects, replace) and tapping it again closes it (`useEditor.itemSheet`).

## 2026-12-13 — Rounded interface, brighter footer, more tools on the edit toolbar

- **Edit toolbar:** what is in hand (the piece, floor or wall tool) shows as its real picture at the top of the
  strip and small on the tab when tucked away. Like Canva's item tools, a selected piece gets **Copy** (tap the
  map to place the copy), **Flip** (left to right; `setObject` patch `flip`, undoable) and **Delete**; **Undo**
  is always there and **Done** puts down whatever is in hand.
- **Rounded corners** on the interface's boxes only (buttons, chips, inputs, cards, Library tiles, panels and
  sheets, menus, toasts, the place bar, the edit toolbar); the map and everything drawn on it stay square.
- **Footer menu bar** on phones: white icons and labels, icons 24 px and labels 10 px (the open section stays amber).

## 2026-12-13 — Floating edit toolbar with Eraser and Fill; pinch never edits; crimson carpet gone

- **Edit toolbar** (`app/EditDock.tsx`): while the map editor is unlocked, a thin strip snaps to the map's top-right
  edge; tap or pull its tab left to bring the tools out, push it right (or tap) to tuck it to a slim tab
  (remembered). **Erase** is the eraser that used to sit in the Flooring and Walls tabs (now gone from both).
  **Fill**: with a floor picked, a tap inside a room lays it over the whole room.
- **Pinch never edits:** a second finger landing while the first had started an edit (a floor or wall stroke, the
  eraser, a room being drawn, a piece being dragged) cancels it (`MapEditor.cancelGesture`), so zooming from a
  floor tile no longer lays floor.
- **Crimson lodge carpet removed** (its gold key bands ran one way only); floors laid with it show the room's own
  floor, and the speech hall template lays obsidian with gold inlay.

## 2026-12-13 — Ruins and the rest of the guild hall in the Library

- Two craftpix packs, private atlas only like every pack (`build_atlas.py`, pack 7): **Free Top-Down Ruins** (all
  40 ruins, the dark-shadow versions to match the trees from the same series: eight stones from slate to marble,
  five sizes each, under Outdoors) and the rest of the **guild hall** pack (curio shelves, an empty bookcase, pin
  boards, shelving, an armour shelf, a weapon rack, benches, chairs, chests, a woven rug, a banner, dragon skulls,
  a dragon skeleton, a ritual circle, the guild hall itself and its sign). None of either pack's characters.
- All graded with the facility filter like the rest of the atlas; footprints sized to the art at 32 px per tile.


## 2026-12-13 — Layout assist: loupe, smart guides, snapping, spacing, hallways round rooms

- **Library:** Packs come first, and the Library opens on them.
- **Loupe** (`FacilityScene.updateLoupe`): while a finger draws, paints, erases, places or moves, a
  magnified view of the tiles under it sits just above the finger (below it near the top). It has a
  reticle on the exact point and a line saying what is there, e.g. "Wall · Laboratory" or "Concrete
  · hallway", plus the size while drawing. It is a camera of its own with a page-element frame, and
  it waits a moment so a quick tap never flashes it. Flooring and Room also outline the tile a press
  will land on.
- **Smart guides and snapping** (`apps/web/src/game/assist.ts`, pure and tested):
  - Rooms: a dragged corner within a tile of another room's wall snaps onto it, lined up or shared.
    Amber guides run along the shared lines. The gaps to the nearest rooms are measured with their
    tile count. A gap within a tile of one already used between other rooms snaps to it and shows
    "= n" (equal spacing).
  - Floors: rectangle edges snap flush just outside or inside room walls, with a guide on the wall
    face.
  - Furniture being moved or placed is pulled into line with nearby pieces, its room's walls and the
    room's middle (pink dashed centre guides). The tap that places it uses the same snapped spot.
  - One light haptic tick when something new snaps.
- **Hallway round a room:** Flooring's place bar has Drag or Around ×1/×2/×3. Tap a room to see the
  ring of open ground round its walls, then lift to lay it as one undo step.
- Building rules on maps you build: furniture may go into a room with no door yet (it used to say
  "would cut part of the facility off" whenever any room was sealed), but still never splits a room
  in two. Walls may close spaces in, and doors may be removed. The built-in facility keeps the old
  rules.

## 2026-12-13 — Ruined Temple characters in the Library

The ten characters from craftpix's Ruined Temple pack are in the Library's Characters tab (Cultist
1–6, Leader, Discoverer 1 and 2, Ghost). Each has a name, a story and a personality
(`apps/web/src/editor/looks.ts`); tap one, then tap a room.

- `scripts/licensed/temple_characters.py` builds a private `characters.png/json` atlas. It holds one
  finished sheet per character in the app's layout (rows down, left, right, up; stand, steps,
  breathe, sit, lie, walk 0–5, idle 0–3), and a 40 x 40 face for portraits.
- **Sizing:** the pack is drawn for 16 px tiles, so people are doubled with whole pixels (about 1.7
  tiles tall, as the pack intends, next to 2-tile doors). The pack's drop shadow is removed, since
  the map draws its own. Feet sit on the foot row, and frames share one anchor, so nothing jitters.
- **Poses:**
  - Cultists and the Leader walk and idle in four directions. Cultists sit in their praying pose,
    hands together.
  - The Discoverers have one facing (mirrored for right) and no walk, so they arrive set to stay put.
  - The Ghost stays at the pack's own size, about 2.5 tiles tall, in a taller cell. It floats with a
    gentle bob above its shadow.
- Characters with a look (`appearance.look`) draw from their sheet. The cell size comes from the sheet
  itself, so taller or wider characters work on the map, in previews and in the lying pose.
- CI fetches `characters.*`, and the licensed-assets function allows them. Both must be uploaded
  before the next push, or the CI art step fails.

## 2026-12-13 — Blank start, no built-in maps or characters, pack cards, room outlines and an eraser

- **Fresh start:** a new install, and Start over, opens on one big black 256 x 256 map with nobody and nothing on
  it (`createBlankWorld` in shared, the sim's `startWorld` option, used by LocalHost and the server). The app no
  longer loads the built-in facility anywhere. `createSeedWorld` stays only as the simulation's test world. The
  original-facility loader and the unused map builder are gone.
- **Characters removed for the new art:** the 28 ready-made characters (`CHARACTER_PRESETS`), the Library's
  Characters tab, the look gallery, the Head Doctor (his robe art, robe colour picker, the Command Center's Doctor
  tab and his special sprite) are gone. Once per device (`institute.cleanSlate.v1`), the saved game loses its cast,
  memories and relationships, running experiments stop, and a game still on the built-in facility moves to a black
  map. Maps you made stay. Meeting-room guests join with just a name and the default figure. The generic body
  renderer (`isoCharacters.ts`, `people.ts`) is kept as the place the new character art plugs in.
- **Packs:** the Packs tab is a grid of cards, one per pack: four of its pieces, its name and how many assets.
  Tapping a card opens its pieces with a sticky "← All packs" header.
- **Walls:** the Walls tab has three tools. Room: tap and drag corner to corner for finished walls and the default
  floor; it stays armed for the next room, with Undo and Done. Wall draws a single wall line. Eraser is described
  below. A wall outline (hold, then drag) also becomes a finished room. Manual rooms now get the default floor
  instead of keeping what was under them; change it from Flooring.
- **Eraser** (Walls and Flooring tabs): tap or drag (hold and drag for a rectangle) to take walls, floors and doors
  back to black, as one undo step per stroke. A room with nothing left of it is removed. New edits:
  `erase` and `unerase`.

## 2026-12-13 — A smaller saved game on the phone

A big black map saved as about 3.5–4.8 MB, close to the roughly 5 MB a phone keeps for the app. Past that, saving
failed without a word. Two things made it big:

- Every map in the save is now packed as runs (`apps/web/src/store/packing.ts`, shared with saved maps). That
  includes the maps the Director log keeps for undoing New map and Load map. The save lives under
  `institute.world.v2`. The old unpacked `institute.world.v1` is read once, then removed when the game saves. If both
  exist, v2 wins, since an older app version can only have written v1 by starting over. A cloud save adopted on this
  device is written packed too. The cloud copy itself is unchanged, so older versions on other devices can still
  read it.
- The Director log kept a whole map for every New map and Load map, up to 2,000 entries. `trimMapSnapshots` (sim)
  now keeps only the last six. Further back, undo stops: those actions and everything before them lose their undo
  steps. Older saves are trimmed when they load.
- A 256 x 256 map with a room now saves at about 0.2 MB. If saving still fails, a message says so once.

## 2026-12-13 — Updates that cannot leave the app stuck on the boot screen

Mike's phone sat on the boot screen after 1.0.51. The cause was the updater from 1.0.43–1.0.50, still running on
the phone. Fifteen seconds after the app opened, it cleared out every download folder except the running and the
waiting one, including a download still being saved. The art collection made the bundle 9 MB instead of about 5, so
saving now ran past 15 seconds. Half the files were deleted and the rest were written into a fresh folder, and the
app switched to it. The page was there but its script was gone. 1.0.51 fixed the cleanup inside the new bundle, but
the old app on the phone is the one that downloads. The MainActivity check only takes effect with a new APK.

- `apps/web/scripts/pack-update.mjs` (run by CI) writes `bundle.json`, the size of every file, into the bundle. It
  zips the complete bundle with art and fonts first and code and the page last, and also zips a 0.8 MB core bundle
  (page, code, logo). `latest.json`'s `url` points older apps at the core zip, which saves in moments. `full` points
  at the complete one.
- The updater (`cloud/updates.ts`) installs `full` into a folder of its own (`updates/<version>-<stamp>`) and reads
  every file back before marking it ready. Cleanup never runs while a download is being written or switched to.
- A downloaded version is persisted (`persistServerBasePath`) only after `started()`, which the boot screen calls once
  the map is loaded and the screen is up. It then checks its own folder against `bundle.json`. If anything is
  missing (a core bundle, or a download cut short), it fetches the complete zip, saves the game and switches to it.
- Switching to a version that never reaches `started()` is counted. After two failed starts the app stops
  switching to it on its own and shows "did not start on this phone" with Try again.
- `index.html` has a start-up watchdog. On Android, if the app's code has not run after 20 seconds in a downloaded
  folder, it goes back to the version inside the APK and marks that download as failed.

## Android update startup recovery

The updater only removes older download folders. Its delayed cleanup previously could delete a newer bundle during extraction, before it was marked ready. On Android launch, an incomplete persisted bundle with a missing HTML entry or startup script falls back to the installed APK. Recovery changes only the WebView asset path and preserves local facility data.

## Open map wall rendering

Build wall strokes on open maps now use the structural wall renderer, including a visible front face along freestanding walls. Previously the renderer treated a wall without an adjacent indoor room as a garden hedge. Existing saved wall tiles pick up the fix when rendered.

## Manual building and Library organization

Walls, Flooring, and Doors & windows have separate Library tabs. Drag a wall outline to register an empty room, then apply finishes and openings independently. Floor painting starts on contact and commits a rectangle on release. Edge scrolling uses a constant screen speed. The item panel supports renaming, tile nudges, replacement, duplication and deletion. Bathroom fixtures, water, terrain, office modules, signs, storage and seating now have distinct browsing categories. Pack membership and saved sprite IDs are preserved.

## 2026-12-13 — Experimental Lab Equipment Set A

Experimental Lab Equipment Set A adds 18 individually placeable props under Tech & security → Lab equipment and in Packs. The collection totals 6,792 entries. Supply the approved `Artificial_Kontrol_Experimental_Lab_A.zip` alongside the original archives when rebuilding. Set A retains its approved pixels, 32 pixels per tile and per-item base footprints. Its frames occupy a separate shelf below the previous atlas.

## 2026-12-13 — Full environment pack import

The Library includes a Packs tab, with a searchable placement catalog, source variants and paged thumbnail grids. The private atlas contains 6,774 entries including the existing ten lab props. Source-aligned architecture, terrain and water tiles are counted individually. Animated Undead objects and water tiles play from their grouped frames. Older placed pieces retain their IDs. All five environment packs use the approved graphite grade; the original lab pixels keep their existing grade.

## 2026-12-13 — Lab equipment collection

Added ten individually placeable lab props under Tech & security → Lab equipment. The private collection now holds 22 pieces. Lab pixels retain their approved graphite grade.

## 2026-12-12 — Header logo and the clock in the menu

- The header is Mike's new lockup (`public/brand/header.png`: the AK symbol, the ARTIFICIAL KONTROL wordmark, the
  blue rule and BEHAVIORAL RESEARCH SYSTEM, its dark background taken out) in place of the separate symbol and
  wordmark.
- Time always runs at normal speed: the pause, ×1/×4/×12 and skip-ahead controls are gone from the burger menu (and
  the space-bar pause); older saves that were paused or sped up are set back to normal on load. Day and night still
  turn. The clock left the header for the menu, with a sun or moon and "day" or "night in the facility".

## 2026-12-12 — New people on the World Build body; build anywhere on open maps

- **People** are built on the Anokolisa World Build Character Pack 0.2 body (`Body_A`: layered legs, chest, arms
  and head; idle and walk in front, profile and back). Like every pack it goes only into the private atlas:
  `scripts/licensed/characters.py` (called by `build_atlas.py`) writes `chr_*` sheets — bodies by build (men squared
  off: flat chest, straight waist and hips; women the pack's own) and skin tone in the house outfit (white tee,
  grey sweatpants with cuffs and drawstrings, plain white shoes), ten hairstyles and four facial-hair styles drawn in
  marker greys (recoloured in the app to the hair colour; stubble is translucent), and the orange hazmat staff.
  A sitting pose is made from the idle frame (no sitting frames in the pack). `game/iso/people.ts` puts a sheet
  together from the layers; builds without the atlas still use the painted figures (`tall.ts`).
- **One look:** everyone but the Head Doctor wears the house outfit, or the hazmat suit for his staff
  (`clothing: 'sweats' | 'hazmat'`). Three skin tones (`SKIN_TONES`), five hairstyles each (men: buzz cut, short,
  side part, messy, curly; women: long, bob, bun, ponytail, long curls), facial hair for men. Older characters
  map to the nearest tone and style. The editor shows just these choices.
- **Sheets** now have 16 columns: the classic six (stand, step A, step B, breathe, sit, lie) then a six-frame walk
  and a four-frame idle breath; walking plays all six frames. Custom sprites and the robe (six columns) are widened
  by `expandLegacy`.
- **Library templates:** the 26 ready-made people are redressed across the tones and styles, plus two hazmat
  staff. People from the gallery can join a map without the original facility's rooms (they live where they are
  brought in).
- **Name plates:** a dark rounded plate with a role dot (subjects amber, staff green, the Head Doctor gold), the
  name in Barlow Condensed capitals and the subject number in Plex Mono; plates of people standing together stack
  instead of covering each other.
- **Open maps:** every tile in view can be built on. New blank maps are 144 x 288 (the view opens showing the full
  width, about 10% closer than before) and the view never goes past the map's edges; older 160 x 104 open maps grow
  to the new size on load (ground added right and below, nothing moves). The building is painted only where
  something is built (`paintBuildingFront` takes a clip), so the bigger map costs no extra memory.

## 2026-12-12 — 32 px art pass (characters, furniture, grade)

One pixel size for the whole set: 1 tile = 32x32 art pixels, a person one tile wide and two tall.

- **Facility grade** on every pack frame except characters and vehicles (`scripts/licensed/grade.py`, called by
  `build_atlas.py`; the atlas json carries `graded: true` so frames are never graded twice): saturation x0.82,
  contrast x1.08, cool shadow tint towards #1a2440, and the outermost pixel ring of free-standing pieces set to the
  shared outline #11111a (tiles and edge-to-edge rectangles keep their edges). Live atlas re-uploaded graded; the
  ungraded one is kept outside the repo as a backup.
- **Characters** redrawn by `game/iso/tall.ts`: 32 x 64 art pixels in 40x76 cells (`CH` 76, `FOOT_Y` 73), front,
  profile and back, walk, breathe, sit and lie; all clothing, hair, facial hair, masks and accessories. The hazmat
  staff are painted to match (sealed hood, clear face shield, red gloves) instead of the 1.5x LabNPCs sheet. The Head
  Doctor's robe sheet is redrawn two tiles tall (`scripts/doctor/robe_sheet.py` → `doctorRobe.ts`). Name, status and
  bubble offsets, follow-cam and the portrait crop follow the taller figure. The old mini/chibi painters are gone.
- **Painted furniture** at 32 px per tile: `game/front/hires.ts` runs each painter with its outline held back,
  doubles it with Scale2x (smooth diagonals, no 2x2 staircases) and draws a one-pixel outline at the new size.
- Still 16 px: floors and walls (`building.ts` paints the map as one image; doubling it needs splitting into
  pieces for phone texture limits). Next release.

## 2026-12-12 — Renamed to Artificial Kontrol

The app is now **Artificial Kontrol — Behavioral Research System** (the earlier name is gone from the app, the
site, the Android app name and splash, and the docs). Mike supplied the logo: the AK symbol over a blue rule with
the ARTIFICIAL KONTROL wordmark. Brand files in `apps/web/public/brand`: `logo.png` (full lockup, transparent),
`wordmark.png` (top bar), `symbol.png`. The Android app name and splash change with the next full app install.

## 2026-12-12 — Kitchen and vehicles

- **Professional Kitchen pack (0-mem0ry):** 47 pieces in a new Kitchen group (ranges, grills, fryers, ovens,
  sinks, steel counters, prep tables, fridges and freezers, shelving, espresso machines, microwaves, mixers, pan
  and knife racks). The cafeteria serving line is now a gas range, a grill and a prep table, its tall cabinets are
  steel fridges, and a stocked fridge stands on the back wall.
- **TopDown Vehicles pack (@MinZiin_, CC BY 4.0, credit required):** 40 pieces in a new Vehicles group (19
  vehicles in side and front views, plus two wrecks). The parking lot now holds these cars, mostly black staff
  cars, vans and SUVs, and the Director's black limousine waits at the end of the drive.
- Library groups with no pieces (Kitchen and Vehicles without the private atlas) are hidden.

## 2026-12-12 — Map editor, hazmat staff, three more art packs

- **Build section (map editor).** Place pieces from a searchable library, select and drag furniture, nudge with
  the arrow keys, remove, build or open walls, and undo. Placement follows the same rules as the simulation: floor
  only, one room, doors kept clear, no overlaps, every room still reachable. Edits are Director commands
  (`editFacility`) with undo; the engine rebuilds the walk grid and moves anyone standing in the way.
- **Library: 211 pieces** in 12 groups (command and monitors, office, seating, lab, medical, secret base and
  security, speeches and ceremony, rituals, storage, decor, lighting, outdoors). New painted pieces: altar,
  candelabra, ritual circle, all-seeing-eye banner, obelisk, brazier, hooded statue, lectern, microphone, flag,
  spotlight, light panel, weapon locker, sandbags, ammo crate, radar console, barrier, office chair, whiteboard,
  monitor desk and fume hood.
- **Doctor's staff in orange hazmat suits** (from Mike's NPC sheet): Ingrid and Frank, plus three new staff — a lab
  technician, an observation monitor and a grounds security sergeant.
- **Art packs added to the private atlas:** LandOfPixels laboratory, cyberpunk interior and sci-fi facility
  (pass 2); Post Apoc Shelter, Fancy Mansion furniture and the Cainos top-down stone set (pass 3). The atlas has
  160 frames and is still never committed.
- **New pieces placed on the map** (once per facility, so existing saves get them too): praying statues,
  candelabras and eye banners at the lecture hall stage; a grandfather clock, gold candelabra and glass bookcase in
  the Director's quarters; a ruined stone circle and rune stones in the garden; military chests, ammo crates and a
  generator in security; drums and a footlocker in training; first-aid kits in medical; footlockers in the dorms.
- **Swapped in:** the quarters bed, desk, bookcase and fireplace and the library and quarters armchairs and side
  tables now use the mansion furniture (the 32 px art is halved cleanly onto our 16 px tiles); security crates
  use the military cases; storage boxes vary with the shelter boxes.

Checks: 97 tests pass, typecheck clean, rooms and the Build library checked in the browser on desktop and phone
with no page errors.

Licences: the shelter and mansion packs allow commercial use in a game but forbid redistribution and use for AI
training or generative AI, so their files stay in the private bucket. The NPC sheet's licence is unknown.

## 2026-12-12 — Licensed art pass and mini sprites

- **Licensed art** (see `scripts/licensed/README.md`): craftpix trees for the whole forest, lawn, drive and courtyards (tinted darker); craftpix crystals as glowing lab specimens; craftpix guild hall bookshelves, tables, desks and vases in the library, archive and quarters; Modern Hospital props (reduced to map scale and outlined) for medical carts, oxygen, medicine cabinet, centrifuge/x-ray/lamp racks, vending and water. Files are never committed: atlas in the private Supabase bucket, fetched in CI with `LICENSED_ASSETS_TOKEN`; painted fallbacks without it. Gather tilesheets reviewed, not used (no license for use outside Gather).
- **Mini sprites** (`mini` in `iso/isoCharacters.ts`), matching Mike's reference video: about 16x22 map pixels, a head half the height, three tones, one-pixel dark outline, bouncy walk; front, profile and back. Everyone wears everyday clothes (new `casual`, `jacket`); new `robe` and masks (`eye`, `plague`, `gas`, `porcelain`, `surgical`). The Head Doctor defaults to a hooded black robe with the gold all-seeing eye and the eye mask; six one-tap looks in his character screen. Existing saves change once per device.

## 2026-12-12 — Front-facing art finished, reference palette, chibi characters, lush forest, Kimi brain

- **Reference palette everywhere.** Floors are slate-blue tiles with navy grout and a lit bevel (`refTile` in `front/building.ts`), each room tinted within that family; corridors are lighter, the cafeteria and clinic pale. Walls are light grey sci-fi panels with grey coping; furniture is cream over navy with red accents in every room (the wood and red-carpet looks are gone). Each room gets one widening path of light from its main door, banded and dithered.
- **Characters** (`iso/isoCharacters.ts` `chibi`): new painter in the style of Mike's sprite sheet. A big round head with glossy eyes, brows by expression and hair painted as locks; a compact body with outfit details (lapels and pockets, zips, quilted hoodies, vests and badges); short legs and chunky shoes; soft outlines tinted by what they surround. Real side profiles (stride, swinging arm, nose and one eye) and backs (hood, coat vent, ponytail or bun). Sheet layout unchanged.
- **Forest:** tighter spacing so the canopy closes, broadleaf stands mixed into the pines, undergrowth in the gaps, mostly green (few autumn trees).
- **Views:** Cutaway removed (saved values map to Interior); Automatic, Full exterior, Dynamic, Interior remain.
- **Cameras:** wall feeds never roll and take a gentle shared tilt (`WALL_PITCH` 0.22) with room framing that includes the back wall. B-roll: the aerial is now a crane down onto the courtyard; the facade shot runs along the courtyard facade.
- **Clean-up:** deleted `iso.ts`, `isoBuilding.ts`, `isoFurniture.ts`, `isoSite.ts`, `isoPaint.ts` and `test/iso.test.ts`; asset keys renamed (`building`, `buildingEmissive`, `exterior`, `exteriorNight`, `frontDoor`). The stream cam set draws the new decor types.
- **Kimi brain:** `packages/ai/src/providers/tiers.ts` picks Kimi K3.1 Pro when the Director is working with a character (selected, filmed, ordered, in an experiment, talking with the Head Doctor, directed or controlled) and K3.1 Pro Highspeed otherwise, for characters on the "auto" model. Server: `KIMI_API_KEY` / `MOONSHOT_API_KEY`, `KIMI_FOCUS_MODEL`, `KIMI_AMBIENT_MODEL`. Phone app: `RelayAdapter` → Supabase function `supabase/functions/kimi-chat` (deployed, verify_jwt on, model allow-list, key in the `MOONSHOT_API_KEY` secret). Characters still on local behaviour move to Kimi "auto" once per device. Prices are unknown, so costs show $0 until `KIMI_PRICES` / `AI_PRICING` are filled in.
- Checks: 92 tests pass, typecheck clean; screenshots at desktop and 390×844, interior, exterior and dynamic, day and night.

## 2026-12-12 — Artificial Kontrol brand

The app is now called Artificial Kontrol. Mike approved a logo: a sleek AK symbol (lightly pixelated, faint scanlines, soft glow) over a blue rule, the ARTIFICIAL KONTROL pixel wordmark and the tagline. The symbol alone is the app, desktop and browser icon; the full logo is the boot screen (matte black, shown while the facility starts), the sign-in screen and the Android splash; the top bar shows the symbol and wordmark. Brand images live in `apps/web/public/brand`, with a web manifest so the desktop site installs as an app with the icon. The facility inside the game is still the Institute.

## 2026-12-12 — Phone fit, a sheet you can put away, updates that install themselves

From a screenshot of the phone (still on version 1.0.1, the eight-section menu): text and buttons were cut off at the right edge, and the room sheet could not be closed or pulled down.

- Fit: nothing may be wider than the screen (page, app grid, panels, rows, inputs); long titles shorten with an ellipsis. Checked at 340, 360 and 412 px wide: no element past the right edge.
- The sheet: a bigger handle with a hint; drag the handle or the title down to close it (or to shrink it when full height), up to give it the whole screen; tap the handle to switch sizes. The close button is larger and always in view.
- Updates: the app now downloads a new version by itself and installs it the next time it opens; the banner offers "Update now" to switch at once. The game saves whenever the app goes to the background, so an update never loses progress.

## 2026-12-12 — Touch, a simpler menu, watching experiments, detailed sprites and a gallery

Mike's review from his phone: tapping a room opened a big menu too often; the sections overlapped; after starting an experiment he could not get back to watching it; and he wanted thought and speech bubbles, custom sprites, a way to rename and restyle the doctor, and sprites as detailed as a reference picture, with a doctor and 25 more to pick from.

- Touch: the first tap on a room only lights it up (a cyan LED outline with running lights, and a small "Open" chip); a second tap opens it in a half-height sheet and flies the camera so the room is framed in the part of the map above the sheet. The sheet has a handle to pull it to full height. Selected rooms keep an amber outline. Tapping a person follows them, kept in view above the sheet. With a mouse a click still opens a room at once. On a phone a section and the sheet replace each other instead of stacking.
- Menu: eight sections became six. Facility (rooms, plus a Controls tab with skip-ahead, freeze, AI, assembly and events), People, Experiments, Cameras (Monitors, Record, Camera, Library, Replay: the old Surveillance and Studio), Log (Incidents and Your actions, with undo and reset), Settings. Removed duplicates: the pause button (top bar only), the building-view list in Settings (the switch on the map, or V).
- Experiments: pick a template and people, a room and a length are chosen for you; change them on one screen and press "Start experiment and watch". The panel closes, the camera frames the room, and a HUD shows the name, time, the people in it (tap to follow), Pause, End, Frame room and Details. Running experiments have a Watch button. Scenario, roles, models, recording and templates are under "More options".
- Thoughts: everyone now has passing inner thoughts (local, free), far more often during an experiment; AI decisions' own thoughts show too. Thoughts appear in cloud bubbles in italics, speech in speech bubbles; bubbles and names keep a readable size at any zoom. Settings → Thought bubbles: in experiments (default, plus whoever is selected), everyone, or off.
- Sprites: redrawn at twice the detail (40×68 frames shown at half size): a full figure about 60 px tall with an outline, four-tone shading and folds; open lab coats over a dark shirt with lapels, pockets and a belt (the Head Doctor now dresses like the reference, with gloves and boots); patient gowns, hoodies, dresses, overalls and tracksuits join the outfits; messy, afro and braids join the hair; body (masculine/feminine), build, shirt and trouser colours and footwear are new options.
- Gallery: People → "Add from the gallery" offers 26 characters (a doctor and 25 others, all different in looks, clothes, age and role). Tap one, change anything, add them. Any editor has "Pick a look from the gallery".
- Custom sprites: any character (subjects and the Head Doctor included) can take an uploaded picture as their sprite; the background is removed, the figure is trimmed, scaled with hard pixels and animated, and a portrait is made from it (or upload a separate portrait). The streaming camera shows a custom portrait when there is one. Images are checked and size-limited by the engine.
- Head Doctor: a card at the top of People with "Edit name, bio & look". "Background" is now "Bio".
- Phones: fixed a layout that could be wider than the screen (the top bar pushed the page wider, hiding the last tab); the map follows the screen size when the phone turns.
- Tests: six-section shell walk-through (every tab, the gallery, setting up an experiment), thoughts in experiments, every gallery character can join. 92/92, typecheck clean, both builds succeed. Checked in Chromium as a phone in portrait and landscape and on desktop.

## 2026-12-12 — Android app, accounts and in-app updates

Mike asked for an Android APK optimised for phones, in portrait and landscape, with the same features, an account he can also sign in to on desktop, and an Update button that pulls in new edits.

- Phones: portrait has a bottom tab bar, full-screen sections and a bottom-sheet inspector; landscape has a slim icon rail, compact top bar and side sheets. Pinch to zoom and two-finger pan on the map; on tall screens the view zooms out until the building fits across. A compact "View" button cycles building views. Opening the streaming camera on a phone closes the inspector so the shot gets the screen. Touch targets are at least 34 px; the keyboard hint is hidden on touch screens.
- Accounts (`src/cloud/cloud.ts`, Supabase project `the-institute`): email and password. The facility runs on the device in use and saves to `public.saves` (one row per account, row-level security, server-side timestamps) every minute and when the app goes to the background. On start, a save made by another device since this one last synced is loaded. If two devices both changed the facility, a banner asks which to keep. "Play on this device only" skips the account. Studio clips stay on the device that recorded them.
- Updates (`src/cloud/updates.ts`): every push to main runs `.github/workflows/build.yml`, which tests, builds the browser bundle and the APK, publishes the desktop site to GitHub Pages with `updates/latest.json` and a zip of the bundle, puts the latest APK at `download/the-institute.apk`, and makes a release. The app checks for a newer version on start, every 15 minutes and on resume; "Update" downloads the bundle and switches to it (Capgo updater in manual mode, which rolls back a bundle that fails to start). On the desktop site, Update reloads the page. Settings → App updates shows the version and has Check / Update now.
- Android project: `apps/web/android` (Capacitor 7), app id `com.thekidgilly.institute`, any orientation, new launcher icon and splash. Signed with `android/app/institute.keystore` so every APK installs over the last.
- Characters use local behaviour on the phone and the desktop site (no AI keys in an app). Real AI still needs the Node server.

## 2026-12-12 — The Head Doctor's streaming lounge and camera

Mike asked for the Head Doctor's desk to become a streamer's setup with a large wall of screens, lounge furniture in the Director's Command, and a view mode for that room: a front-facing webcam shot of the doctor at his desk, looking into the camera, for videos where he appears to present them himself. He chose a male Head Doctor and lines from both live speech and a typed script.

- Head Doctor is now Dr. Victor Holloway (masculine, grey side-part hair, goatee, glasses, lab coat, burgundy tie). Same id, surname and seat in the command room; edit him in the character editor as before.
- Director's Command (`layout.ts`): the dais is replaced by a broadcast wall of flat panels (`monitor-wall`, with the Institute seal on the centre screens), a streaming desk (`stream-desk`: ultrawide plus side and vertical monitors, ring light around the webcam, boom mic, RGB keyboard and edge light, speakers, headphones), a racing-style `gaming-chair`, a `server-rack`, and a lounge by the gallery glass: L-shaped `sectional`, `coffee-table`, rug, two arc `floor-lamp`s, a `mini-bar` with a lit fridge. The security monitors, console, globe and plants stay. New isometric art in `isoFurniture.ts`, new lights in `objectLights`.
- The chair at the desk is his: the engine keeps others off it and he prefers it whenever he works in the room. People in front of long furniture (desks, counters, monitor walls) now draw over it, so he reads clearly at the desk.
- Streaming camera (`apps/web/src/streamcam/`, `app/StreamCamView.tsx`, `store/streamcam.ts`): opened from the room's inspector, from the Head Doctor's inspector, or with the "● Stream cam" button beside the view switch while either is selected (Esc closes).
  - The background is projected from the real layout behind his chair as seen from the webcam on the desk: ceiling panels, the gallery glass over the Training Hall with its grid and targets, the sectional and coffee table on the right, the bar and fridge on the left, lamps. Move furniture in the layout and the shot follows. Night dims it, blackouts and power flickers darken it, alarms and lockdowns wash it red.
  - He is painted every frame from his appearance (so customising him changes the shot): breathing, blinking, glancing at a side monitor when quiet, mouth shapes from the letters he is saying, brows up for questions and exclamations, a hand coming up into frame on longer lines, ring-light catchlights and glare on his glasses, LED rim light on his shoulders, boom mic beside his chin.
  - Lines: his live in-game speech (toggle) and a script box ("Say on camera", Ctrl+Enter; each line one subtitle; long paragraphs split at sentences). One queue, script lines first; live chatter never piles up. Pace slider. Subtitles reveal word by word.
  - Overlays: LIVE badge and timer, camera name and sim clock, lower-third name plate, subtitles (each toggleable). 16:9, 9:16 and 1:1 frames.
  - Recording: "● Record" in the view, or Studio → Record → "Head Doctor's stream camera". The recorder paints the camera straight into the output canvas at full size (REC badge instead of LIVE); the Studio title card still applies. Clips are named "Head Doctor on camera".
  - "Seat him at the desk" brings him into the room and to his chair in the simulation; the view says where he is.
- Tests: `apps/web/test/streamcam.test.ts` (script splitting, queue, mouth shapes, frame sizes, portrait painting, blinking/talking/gesture), `packages/sim/test/streamdesk.test.ts` (his chair). 89/89 in 17 files, typecheck clean, both builds succeed.
- Checked in Chromium: the room in cutaway, the camera in 16:9, 9:16 and 1:1, a script read with subtitles, live speech arriving through the store in server mode, seating him at the desk, a 1:1 recording saved to the library (1080×1080 WebM), Esc to close, no page errors.

## 2026-12-11 — Building views and a new exterior

Mike asked for views that show the exterior, a dynamic part-exterior/part-interior view that follows the focus, a view with no exterior, the regular partial view, and a full exterior, with the exterior looking like a secret, futuristic CIA facility.

- Five building views (Settings → Display, the switch at the top left of the map, or V to cycle):
  - Automatic: as before (cut away up close, exterior when zoomed far out or filming the campus).
  - Full exterior: the whole building closed up.
  - Dynamic: the exterior everywhere except a soft-edged x-ray opening into the interior around the focus: the selected room (sized to it), the selected person, or else the middle of the view. Done with an inverted WebGL bitmap mask on the exterior layers and a normal one on the interior glow; lamp halos, screens, room plates, door lights and people's labels show only inside the opening.
  - Cutaway (the regular partial view): back walls up, front walls cut low, no exterior.
  - Interior only (no exterior): a third building layer with every wall cut low, door leaves hidden and scenery in front of the building made see-through.
  - The surveillance wall still forces cutaway (or exterior when Full exterior is chosen).
- New exterior (`isoBuilding.ts`): a black smoked-glass curtain wall with anodised mullions, transoms, sky reflections and solid black panels, on a concrete plinth; a parapet with a cyan light line and a second line above the plinth (a new glow layer, faint by day, bright at night); lit offices at night in cool or warm white. Roof: panelled dark membrane with service walkways; black-glass rooftop pavilions over the command, security, lecture, memory-lab and archive wings, each with its own light line; a radome on the command pavilion; satellite dishes; an antenna farm with red beacons; sensor arrays; louvred plant with status lights; flush light wells framed in cyan; a rooftop landing pad with an H and cyan edge lights over the training hall; cameras with red tally lights on the corners.
- Checked in Chromium: all five views by day, Dynamic following a selected room, exterior close-ups by day and night. Tests 82/82, typecheck clean, both builds succeed.

## 2026-12-11 — Stage 7: polish, acceptance, full test pass

- Poses were done with the new sprites (Stage 6 entry). The 404 in every browser run was the missing favicon; fixed.
- Performance (Chromium, SwiftShader software rendering, 1440×900): about 8.6 fps in both the whole-building and close-up views (previously 6–7 fps for the top-down renderer), with `scene.update` at about 1.4 ms per frame; the rest is the software GPU. 664 display objects. Start-up to first characters about 4.6 s, most of it painting the campus once.
- Full test pass:
  - `npm test`: 82 of 82 in 15 files. `npm run typecheck`: clean. `npm run build` and `npm run build:standalone`: both succeed. `scripts/sim-soak.ts`: 24 simulated hours, no rejections.
  - Built server: health, `/api/ai/status`, `/api/ai/test` (refuses unconfigured providers); browser in server mode opened all eight sections, ran commands over the socket, started an experiment and recorded a clip (1280×720 WebM), no page errors.
  - Restart: a character created through the server was still there after restarting it.
  - Live AI round trip: the built server pointed at a local OpenAI-compatible mock; "Test" call succeeded; two subjects switched to the mock model made decisions labelled with the model, with tokens and estimated cost recorded per model.
  - Standalone build: opens, seven characters, surveillance wall, no errors.
- `docs/ACCEPTANCE.md` maps every §22 item and the Studios list to evidence and lists known limits.

## 2026-12-11 — Stage 6: character creator, editors, detailed sprites (+ Mike's sprite request)

- New character art (`game/iso/isoCharacters.ts`), at Mike's request for more detailed sprites: 22×38 cells (about 31 px heel to crown under 42 px walls; walls were raised from 34), three-quarter views turned to the isometric diagonals, three-tone shading lit from the upper left, selective navy outline. Outfit detail (lab-coat lapels, pockets and pen; jumpsuit zip, belt and pocket; security vest with patch and radio; suit lapels and shirt; scrubs V-neck; ribbed sweater with roll collar; uniform buttons, epaulettes and belt), faces with eye whites, brows by expression, nose shading and mouth, ten hair styles front and back, facial hair, and all eight accessories (glasses, badge, clipboard, headset, cap, tie, stethoscope, wristband). Subjects wear a number tag; staff a badge; the Head Doctor a gold one.
- Poses (Stage 7 item, done here with the sprites): stand, two walk steps, a slow breath while standing (each person on their own phase), sitting (eating, reading, working, resting, experiments, when there is furniture in front of them; the figure moves onto the seat), and lying under a blanket when sleeping in a bed.
- Portraits are now drawn from the new sprites (head and shoulders, security-file backdrop).
- Character creator (`app/CharacterEditor.tsx`): identity, background, clearance, skin/hair/clothing/accent swatches plus colour pickers, hair, face, facial hair, clothing, accessories, eight personality sliders and decision tendencies, provider and model, Director's notes for the AI, where they sleep, work and enter. Live preview: portrait plus the sprite turning through all four facings, walking, breathing, sitting and sleeping. The same editor edits anyone and customises the Head Doctor ("Customise the Head Doctor" in Characters and in the inspector).
- Inspector: "Why" panel (latest decision, its source and model, the inner thought, any engine refusal, and the memories most likely on their mind); memory editor (plant, search, edit content/epistemic state/category/importance/privacy, erase; all logged and undoable); relationship sliders for all six values and "make them know someone".
- Checked in Chromium: created "Elsie Marrow" (long hair, glasses) in the UI, she appeared on the map; planted a memory (1 → 2); gave the Head Doctor a stethoscope.

## 2026-12-11 — Stage 5: experiments

- Engine (`packages/sim/src/experiments.ts`), all through Director commands (`saveExperiment`, `deleteExperiment`, `startExperiment`, `pauseExperiment`, `resumeExperiment`, `endExperiment` (with abort), `restartExperiment`, `saveTemplate`, `deleteTemplate`), validated and logged:
  - start: participant count per template, nobody in two runs, a location; participants are placed in the room and escorted (clearance raised for the run), each thinks with the run's provider/model; starting conditions per template (Stranger resets familiarity; Conflicting Records plants different "told" accounts; Doppelgänger creates a duplicate with an inverted personality; Empty Room schedules a blackout, noise or flicker a few minutes in; Collective sets a shared problem; Mystery triggers an unexplained noise; New Director makes a PA announcement).
  - running: incidents involving participants are linked to the experiment automatically; one partner of each pair seeks the other (so they do not chase each other), the other waits interruptibly; every 12 sim-minutes pairs are prompted again; the run ends by itself after its duration.
  - pause freezes participants; resume restores; end puts back models, clearance, autonomy and objectives, removes the duplicate, measures the run (dialogue lines, conversations, decisions by AI / local / rejected, memories formed, linked incidents, relationship changes between participants), judges success per template with the evidence shown, and writes a Markdown report. Every run is kept (`Experiment.runs`).
- Interface (Experiments section): list, design from a template or blank, editor (name, category, duration, location, description, scenario, starting conditions, success criteria, variables, participants with role and model each, recording settings), save as template, run controls with a progress bar, live events and dialogue, runs table comparing runs of the experiment and of other experiments from the same template (models, lines, conversations, AI/local decisions, memories, result), report view with Markdown and JSON export.
- Recordings: "record every run" starts Institute Studios when a run starts (room camera, follow the first participant, or the automatic director) and stops it at the end; the clip carries the experiment and run and is listed with the run. The Studio title overlay uses the running experiment's name.
- Tests: `packages/sim/test/experiments.test.ts` (4). All seven templates were run headless once: every one produced interaction (e.g. Stranger 11 lines, New Director 22). Checked in Chromium: designed The Stranger in the UI, started it, advanced time, read the report.

## 2026-12-11 — Stage 4: real AI providers

- `packages/ai/src/providers/adapters.ts`: Anthropic (Messages API), OpenAI (chat completions, JSON mode, `max_completion_tokens`), any OpenAI-compatible endpoint (`max_tokens`, optional key), Gemini (`generateContent`, system instruction, JSON output). Injectable fetch; HTTP errors carry status and whether to retry.
- `prompts.ts`: decision and conversation prompts built only from what the character perceives and remembers (personality, needs, mood, people, reachable rooms, memories with private flags, Director's notes). Replies are one JSON object, parsed from prose or code fences, checked with zod (activities must be allowed now; relationship changes clamped to ±15; only the two participants may speak or share facts). The engine then validates against the world as before.
- `scheduler.ts` (`AIScheduler`, the Brain for AI characters): routes to each character's provider and model; queue with concurrency limit, requests per minute, per-character hourly limit; timeouts (AbortController), retries with backoff on 408/409/425/429/5xx and network errors, no retry on bad keys; spending cap (0 = off); decision frequency (low 1 in 3, normal 1 in 2, high every time; events, objectives and rejections always go to the model). Unconfigured provider, cap, limits or a full queue → answered locally at once with the reason in the decision. Any failure rejects → engine falls back for that turn.
- Server: `providers.ts` builds the catalogue (Anthropic Haiku/Sonnet/Opus 5.5, GPT-5 mini/GPT-5, Gemini 2.5 Flash/Pro, compatible models; lists and estimated prices overridable by env), adapters and scheduler. `SimHost.recordUsage` keeps totals and per-model requests, failures, tokens, cost and average latency in `aiUsage.byModel` (persisted). `GET /api/ai/status` (limits, usage, recent errors, never keys) and `POST /api/ai/test` (one small live call to check a key).
- Interface: model picker per character in the inspector (provider, model, decision frequency, speech style), Settings shows per-model usage, limits, recent errors and "Test <provider>" buttons in server mode.
- Tests: `packages/ai/test/providers.test.ts` (12) against mocked HTTP, including an engine run where AI characters act on mocked model decisions and local ones stay local. A live call needs a key in .env; this build environment has none, so live calls are not verified here.

## 2026-12-11 — Isometric art direction (Mike's brief, inserted after Stage 3)

Mike asked to move from the flat overhead view to detailed three-quarter isometric pixel art (reference: a fantasy iso diorama, translated into a classified research campus in Minnesota woodland), keeping every system working. The simulation is untouched; only the renderer changed.

- Projection (`game/iso/iso.ts`): 2:1 diamonds, 32×16 px per tile; +x runs down-right, +y down-left; lines along either axis are clean 2:1 stair steps. `fromIso` for picking. Depth = x + y.
- Drawing kit (`game/iso/isoPaint.ts`): pixel-exact boxes with lit tops, mid south faces, darker east faces (light from the north-west), navy outline, highlight on the near corner, per-pixel face textures.
- Building (`game/iso/isoBuilding.ts`): floors resampled from the existing room finishes into diamonds; walls extruded per tile with each room's wall finish (wainscot, rails, block, panelling, tile, steel, padding, wallpaper, shelving); back walls full height, front walls cut low (the cut-away rule: a wall with walkable floor to its north, west or north-west stands low), clipped hedges, glass partitions, contact shadows. A second exterior layer: board-formed concrete facades with window bands, a parapeted roof, skylights over the big halls, HVAC units with fans, exhaust stacks, an antenna mast with a beacon; windows lit at night.
- Automatic cut-away: up close the building is open; zoomed out past the whole building (or in exterior B-roll) it cross-fades into the exterior. Settings → Display → "The main building": Automatic, Cut away, Exterior. The roof and front scenery are lit by the sky colour directly, above the lightmap.
- Furniture (`game/iso/isoFurniture.ts`): all 46 object types redrawn natively in iso (monitor banks with live phosphor text, consoles with LED rows, bookshelves with spines, beds with blankets and pillows, bunks, lockers, reel computers with tape reels, vending, elevator, medical beds with IV and monitor, memory chair, sim pods, fireplace with fire, globe, training rigs, seating, planters and trees...). Emissive copies glow above the lighting. Door leaves fade when open; status lights stay.
- Campus (`game/iso/isoSite.ts`): ground resampled from the top-down site art (`paintSiteLayers(..., groundOnly)` now skips standing things and reports them); tall layered northern pines (new generator), broadleaf trees (mostly summer green), bushes, rocks, parked cars, lamp poles and floodlights, chain-link perimeter with barbed wire and a boom gate, guard towers with cabins and searchlights, gatehouse, research annex, power plant with stacks, glasshouse, radio mast with dish, entrance canopy, granite marker, the building's cast shadow. Cut into ≤2048 px chunks; a front layer holds what stands in front of the building; a night layer holds lamps and lit windows.
- Ground-plane overlays painted in tile space (lightmap, dust, hover tile, room outline, alarm wash) sit in an "iso group": a container rotated 45°, scaled √2 and squashed by half, which maps tile space exactly onto the iso ground.
- Camera: shots keep position and framing in tile units (span converts with `ISO_SPAN_PX`); roll and the perspective warp are retired because iso art has one angle (Q/E and R/F, and the tilt and turn sliders, are gone). Surveillance monitors pan and zoom; the CCTV look is unchanged apart from the warp. Studios projection for name overlays is now the iso projection.
- Tests: new `iso.test.ts` (4). Shell test mock updated for `getScene` and ResizeObserver.
- Checked in Chromium: default view, close-up, exterior, night (near and far), alarm, a cinematic preset, the 2×2 wall.

## 2026-12-11 — Stage 3: Institute Studios

- Recording (`studio/controller.ts`): on every Phaser `postrender` the recorded part of the game canvas (the composition frame, or one surveillance monitor) is copied into an output canvas at the format size, overlays are drawn on it, and `captureStream(30)` + `MediaRecorder` encode it (VP9 WebM; MP4 offered only where the browser records it). Pause and resume. Graceful messages when captureStream or MediaRecorder is missing.
- Formats (`studio/formats.ts`): 16:9, 9:16, 1:1, 4:5 at 720p, 1080p, 4K (quality = short side). Each aspect is composed separately: the main camera gets a viewport of that aspect (`FacilityScene.applyFrame`), shown on screen as the composition frame. The perspective and cinematic shaders now work inside a camera viewport (uRect), like the CCTV shader.
- Overlays (`studio/overlays.ts`), drawn on the recording only: title card then corner title (or the running experiment's name), subtitles of the visible speaker, floating names projected through the camera and tilt (`FacilityScene.projectMain`), sim timestamp with seconds, latest flagged incident, CCTV bug for monitor recordings.
- Modes: manual (the cinematic camera), automatic director (`studio/director.ts`, rules: dialogue → two shot / over the shoulder / reverse in turn; serious incident → that room after 1.5 s; other incidents → that room; quiet → occupied rooms, follow shots, B-roll every third quiet cut; shots last 3–11 s), surveillance (one wall monitor; "Record monitor N" in the Surveillance section).
- Clip library in IndexedDB (`studio/library.ts`, memory fallback): thumbnail, play in a modal, rename, export file, delete with confirmation, re-shoot.
- Session replay (`studio/session.ts`): each recording keeps its render frames, the incidents logged and the cast; sessions can also be captured on their own. A replay feeds the frames back through `frameBus` (live frames keep arriving and go to live listeners only), so camera, director and recorder work on it as live, with no AI calls. Seek, speed, loop, back to live.
- Checked in Chromium: recorded 16:9 manual (1280×720, VP9), 9:16 with the director cutting, a 1:1 re-shoot of the first take from its replay, and a surveillance monitor; the first clip was decoded back in a <video> element and its frame captured (picture, names, title card, timestamp all present). New `studio.test.ts` (7 checks).

## 2026-12-11 — Stage 2: surveillance wall

- `game/camera/surveillance.ts` (pure): `wallPose` (fixed CCTV position per camera with a slow sweep, shared pitch 0.45, roll at most 0.1 so the shared sprites can stand up for every monitor), `cameraFor` (room under a person, else nearest camera), `inView`, `defaultFeeds` (busy rooms, main corridor, entrance and gate).
- `store/surveillance.ts`: layout 1 / 4 / 9, feed per monitor, selected monitor, zoom per monitor, custom camera names, tracked person (saved in localStorage) and the measured monitor rectangles.
- `CctvPipeline` + `art/cctvShader.ts`: one post-process per monitor camera. It clips itself to its monitor rectangle (a camera post pipeline draws a full-canvas quad), tilts like the cinematic camera, then adds barrel distortion, phosphor monochrome, contrast, noise, scanlines, a rolling interference bar with tearing, vignette, alarm tint, and static when a monitor has no camera.
- `SurveillanceRig` in the scene: one Phaser camera per monitor at the measured rectangle; the main camera is hidden while the wall is up; names, rings, plates, bubbles and hover outlines are ignored by monitor cameras; sprites stand up for the shared tilt.
- `SurveillanceWall.tsx`: bezel grid with transparent windows; captions per monitor (REC, camera name, sim timestamp with seconds, people in view, the line being spoken, event badges from incidents in that room in the last 30 s by severity, zoom). Click selects a monitor, scroll zooms it.
- Surveillance section (replaces the placeholder): layout, camera per monitor, rename, zoom, open a room in the cinematic camera, track a person, camera list by Rooms / Corridors / Exterior with event and monitor tags, flagged events with "show on monitor".
- Checked in Chromium (WebGL): 2×2 and 3×3 walls show the live facility; tracking four people picked their rooms' cameras; teleporting the tracked person to the Library switched monitor 1 to CAM 08. New `surveillance.test.ts` (5 checks).

## 2026-12-11 — Stage 2 (part): incident archive

- Shared `archive.ts`: query matching, CSV export, Markdown reports (totals, most involved, busiest locations, notable moments with dialogue, conversations).
- Server: `searchIncidents` filters in SQL then on the stored records, paging until enough match; `/api/incidents` takes the full query, validated with zod.
- Hosts: `SimulationHost.searchIncidents` (HTTP for the server, in memory for preview mode).
- Archive section rebuilt: search box, category, period, person and location filters, exports, daily report.
- Handoff point: tests 50/50 in 10 files, typecheck clean, build OK. Surveillance wall not started; design in BUILD_PLAN.md.

## 2026-12-11 — Stage 1: cinematic camera mode (Option B)

- `game/camera/shots.ts`: camera poses in tile units (centre, span, pitch, roll), keyframed presets evaluated on a Catmull-Rom spline, path moves with smoothed heading, and character shots (follow, over the shoulder, reverse, two shot). 11 B-roll presets, 10 detail close-ups, and 8 positions for every room (overview, wide establishing, medium, close up on the room's key furniture, high angle, low angle, first person from the door, security camera).
- `PerspectivePipeline` + `art/perspectiveShader.ts`: a projective warp of the rendered map with vertical foreshortening, horizon haze tinted by the time of day, and a soft focus falloff. Runs before the cinematic grade. Characters and speech bubbles stand upright and stay upright when the camera turns.
- `store/camera.ts`: camera state, playback (pause, speed), saved positions in localStorage. `liveCamera` carries the pose actually on screen.
- Studio section → camera controls: presets by group and room, character shots, free camera sliders, saved positions, letterbox, soft focus, hide interface (H / Esc). Keyboard flying: WASD, Q/E turn, R/F tilt, Z/X zoom. Far preset changes cut instead of flying across the property.
- `window.__INSTITUTE__` exposes the stores and scene for debugging and the browser checks (renderer state only).
- Verified in Chromium with WebGL: roll convention, every preset group, character shots. Fixed: zustand selectors returning new arrays (render loop), and the hidden-interface grid collapsing the stage to zero height (incomplete framebuffer).

## 2026-12-12 — Full test pass with network access

First run with real dependencies installed (`npm install`, 274 packages).

- `npm test`: 42 of 42 tests pass in 9 files, including the real Phaser scene booting in jsdom.
- `npm run typecheck`: clean in every package, including `FacilityScene.ts` and `CinematicPipeline.ts`.
- `npm run build` and `npm run build:standalone`: both succeed.
- `scripts/sim-soak.ts`: 24 simulated hours in under half a second, zero tile collisions, 8 conversations.
- Server: `/api/health` ok, commands over HTTP work (night skip, security alarm, overrides).
- Real browser (Playwright Chromium, WebGL through SwiftShader): the server build and the standalone build both load with no page errors; the cinematic shader runs; the aerial, zoomed, night and alarm views look right; the Characters list opens the inspector; "Call an assembly" sends 6 of 6 to the Lecture Hall; the 3 Display toggles work.

Fixes from this pass:
- The lightmap canvas now uses `willReadFrequently`, which removes a GPU stall warning on every repaint.
- Keyboard shortcuts (space to pause and so on) were ignored while a Settings toggle had focus, because toggles are checkboxes. Shortcuts are now blocked only while typing in a text field.

Frame rate in the test machine's software renderer was 6–7 fps at 1440×900, about 24 fps at 720×450. A CPU profile put the game's own JavaScript at about 2% of frame time; the rest is the software GPU, so a real graphics card should run it smoothly. Turning effects off barely changed it there.

## 2026-12-12 — Service road and loading dock removed

At Mike's request the service road across the front lawn and the loading dock it served (paved pad,
truck, pallets, dock lamp) are removed; the lawn is open there now. The main access drive, entrance
plaza and visitor parking remain. Exterior cameras renumbered EXT 01-08 (the loading dock camera is
gone).

## 2026-12-12 — Grounds revision: realistic road, single perimeter, no lawn loop

Mike's feedback: the roads looked cartoonish, he did not like the second wall system, and the tan
oval on the front lawn had to go.

- **Road:** warm weathered asphalt instead of flat blue-grey; fine aggregate and darker repair
  patches; a crumbling edge where asphalt breaks into gravel and needles; a thin muted verge instead of
  a wide tan shoulder; faint lighter wheel paths and an oil-dark centre; a faded, broken centre line;
  white edge lines removed. The drive now ends at the entrance plaza (no turning circle). Parking
  bays use the same asphalt with fainter stall lines.
- **One perimeter:** the inner double fence, its gravel strips, inner gate, checkpoint booth and sign
  are gone, and so is the patrol track that made the outer fence read as a double wall. A single
  perimeter fence with a narrow cleared strip remains, with the gatehouse at the gate and the guard
  towers (and their searchlights) moved to its corners. Security floodlights stay on poles around the
  cleared grounds.
- **Grounds edge:** the lawn now ends in an irregular forest edge (no ruled line) and the terrain rises
  smoothly into the woods; pockets of forest near the edge grow trees.
- **Front lawn:** the oval walk and its path lights are removed; the lawn keeps its tree groves.
- Site plan: `walkLoop` removed; exterior camera EXT 02 is now ACCESS DRIVE.

## 2026-12-12 — Facility redesign, assembly control, reference pixel style

Mike's direction: a premium training institute in the spirit of X-Men academies and MK Ultra-era
research rooms, with an ultimate control room for the Head Doctor, sleeping quarters, a hall for
speeches, a library, experiment and simulation rooms; and an art style closer to his reference
images (authentic premium pixel art: clean clusters, coloured outlines, hue-shifted ramps), keeping
the lighting and the day/night cycle.

Floor plan (the building is now 124 tiles wide; existing room ids kept so seeds, memories,
templates and tests still hold):
- New rooms: **Lecture Hall** (stage, lectern, projection screen, 48 tiered seats), **Training Hall**
  (steel deck with a glowing grid, mats, targets, obstacle blocks), **Director's Command** (monitor
  wall, walnut command dais, glass gallery looking down into the Training Hall), **Director's
  Quarters** (fireplace, writing desk, armchairs, bed; the Head Doctor now sleeps here),
  **Library** (shelves, reading tables, fireplace lounge), **Experiment Chamber A** (restraint chair,
  drain) and **Experiment Chamber B** (sensory pod).
- Reworked: Memory Laboratory, Simulation Suite, Medical Bay and Isolation Room moved to the east
  wing off a new lab corridor; Observation and Interview face each other through one-way glass;
  Dormitories A and B; the Inner Courtyard now runs the full width between the wings; the Classified
  Archive opens only into the Director's Command.
- New furniture types: podium, seat row, stage, projection screen, command dais, training rig
  (mat, target, obstacle), armchair, fireplace, globe.
- Grounds east of the building moved 40 tiles to make room (annex, helipad, pond, towers).

Assembly: Director Control has a **Call an assembly** button. It makes an announcement, sends the
Head Doctor to the lectern and everyone else who is not frozen to a seat in the Lecture Hall. Built
from existing, validated Director commands (announcement + activity overrides).

Art style (renderer only):
- Floors, walls, hedges, facades: clean pixel clusters instead of per-pixel noise; each surface is a
  small hue-shifted ramp with crisp seams and a lit edge. Outlined stone pavers, grass with tufts and
  smooth-edged darker patches, planks with seams and knots, steel deck plates with rivets.
- Shading: `shade()` now cools shadows toward teal-blue and warms highlights toward yellow. Contact
  shadows are solid two-step shapes, not gradients.
- Outlines: deep navy instead of near-black on furniture, trees, rocks and characters.
- Grounds: scalloped layered pines and clumped broadleaf trees in the reference style, outlined rocks
  and bushes, brighter grass, turquoise pond with a stone bank and foam line, banded hill shading.
- Lighting and grade: kept, with brighter interior ambient so colours read, and a lighter film grade
  (less vignette, grain and contrast, no desaturation).

Tests: simulation suite 26/26 (the async-decision test now waits for a live request instead of a
fixed tick count, which the new layout's timing broke; same behaviour checked); lighting tests 9/9
in Chromium; art modules type-check; the web app bundles.

## 2026-12-12 — The campus: forest, perimeter, open-air areas, day and night

Mike's direction: a massive classified research compound hidden deep in pine forest; peaceful nature
against an intimidating, expensive, secure institution. Layers from the edge inward: forest, outer
perimeter, a second forest belt, inner security zone, then the building. Plus functional outdoor
areas for the subjects. (Stage 1 of the "Environment and Camera Expansion" brief. Cinematic camera
mode, the surveillance wall and Institute Studios are the next stages.)

Simulation (small, contained changes):
- Three open-air rooms that the engine treats like any other room: **Inner Courtyard** (B3-13, an
  atrium enclosed by the building, reached from both corridors and the cafeteria), **Recreation Yard**
  (B3-14, lawn, games court, picnic tables) and **Contemplation Garden** (B3-15), joined by the
  **Garden Walk** path. Benches, picnic tables, a fountain and planters have interaction spots for
  resting, reading, eating and socialising. Rooms and hallways gained an optional `outdoor` flag.
- The floor grid grew from 84x51 to 84x64 tiles at the bottom only, so every existing coordinate,
  seed position and test is unchanged.
- Engine: in daylight (7:00 to 20:00) leisure activities are often drawn outdoors even when it is a
  longer walk; after dark almost nobody chooses the yard. Deterministic per person and hour; it does
  not consume the engine's RNG, so existing seeded behaviour is unchanged. In a simulated day the
  seven demo characters now spend real time in the courtyard and yard.
- `WORLD_SCHEMA_VERSION` is now 2. Saved worlds from v1 are replaced by the new demonstration state on
  load (the server already logs and falls back; the browser ignores old saves).

The property (`packages/shared/src/facility/site.ts`, new): the site plan, in floor-tile coordinates
that extend past the grid (208x176 tiles in all). Only the grid is walkable; the rest is scenery and
camera territory. Contents: outer forest on rolling hills; outer chain-link fence with barbed wire and
patrol track; gatehouse and boom gate where the winding private road enters; second forest belt with a
pond, jetty and trails; double inner fence with sterile gravel strips, four guard towers, floodlights
and a checkpoint; cleared lawn with an entrance plaza and canopy, granite marker, parking with cars,
tree-lined drive, lawn walk with path lights, helipad, loading dock with truck, research annex,
power and utility plant, botany glasshouse and communications mast. Nine exterior surveillance cameras
(EXT 01 to 09) are added to the facility's camera list.

Rendering:
- `game/art/siteArt.ts` (new) paints the property once: material map drawn as vector shapes and
  thresholded to crisp 2px cells; ground painted per pixel with hill shading and edge haze; generated
  pine, broadleaf, bush, rock and car sprites; fences, gates, signs, towers, booths, lamps, roofs. A
  separate night layer holds lamps, lit windows and beacons. About 1.2 s once at load in headless
  Chromium (software rendering).
- The building now reads as architecture from outside: outer walls have pale concrete coping, south
  faces above open ground are board-formed concrete fins with dark tinted glass (warm window glow after
  dusk), and the open-air areas are bounded by clipped hedges. It casts a shadow on the grounds. Outdoor
  floors: stone pavers, mown lawn with a painted court, raked gravel. New furniture art: benches,
  planters (boxwood or flowers), specimen trees, picnic tables, lamp posts, fountain.
- Lighting covers the whole property (lightmap now 1/8 resolution, repainted every other frame): a sky
  colour through the day (full daylight, warm dawn and dusk, blue moonlight), cloud shadows drifting
  over the grounds by day, the building keeping its own interior ambient, outdoor lamps fading on at
  dusk, searchlights sweeping from the towers at night and during alarms. Blackouts leave the grounds
  on generator lighting.
- Phaser scene: the property is drawn beneath the floor; night layers fade with the sky; camera bounds
  are the whole property and zooming out stops when it fills the view (the aerial shot).

Checks:
- Simulation tests (26) run here with a minimal vitest stand-in under tsx: all pass, including
  reachability of every room (the new outdoor ones too) and the full-day collision test.
- `apps/web/test/lighting.test.ts` now 9 checks (adds sky and lamp timing, and site placement: gates
  on the fences, lamps, exterior cameras): all pass in Chromium through the shim.
- `scene.test.ts` waits longer before its first assertions because the property is painted at start.
- Shared, sim and ai packages type-check; the art modules type-check under strict mode; the web app
  bundles. Look verified in headless Chromium through `scripts/art-preview/` (aerial day, dusk and
  night, gate, checkpoint, entrance, courtyard and yard).

Still not run here (no network for `npm install`): the full `npm test`, the server and web
type-checks with real dependencies, and the Phaser scene in a browser.

## 2026-12-12 — Visual overhaul: premium pixel art and cinematic lighting

Goal from Mike: keep the pixel style, but make it look premium, lit and cinematic.

What changed (renderer and interface only; the simulation, engine, server and data are untouched):
- **Facility art** (`game/art/facilityArt.ts`, `palette.ts`, `pixelBuffer.ts`): every room has its own
  floor finish (poured-concrete slabs, green terrazzo, carpet weave, glossy clinical tile, raised
  access-floor panels, quilted padding, staggered planks, herringbone parquet, checkerboard) and its own
  wall finish on the 3/4 front faces (two-tone institutional paint with chair rail, concrete block, wood
  panelling, acoustic panels, tile, steel with LED strip, wallpaper over wainscot). Wall tops get rim
  light and an outer outline; floors get dithered ambient occlusion along walls. Wall fixtures are placed
  deterministically: brass room plates beside doors, corridor sconces, signs, extinguishers, clocks,
  vents, posters. Furniture was redrawn as shaded 3/4 blocks with hue-shifted outlines and detail
  (phosphor CRTs with text lines, tape reels, books, map table grid, pods with a figure inside).
  Floors are painted per pixel into an ImageData buffer (fast) and cached.
- **Emissive layers**: screens, LEDs, lamps and strip lights are also painted into separate "emissive"
  canvases, drawn additively above the lighting so they glow in the dark.
- **Lighting** (`game/art/lighting.ts`, new): a coloured quarter-resolution lightmap multiplied over the
  world. Each lamp is clipped to its room or corridor, so walls stop light; rooms get a faint bounce of
  their own colour; screens, pods, vending machines and desk lamps cast small coloured lights; open doors
  spill light. Night dims the dormitories to near dark. Power flickers are deterministic bursts. Blackouts
  leave only screens on backup power and red emergency lamps; alarms pulse those lamps. Every lamp also
  gets an additive halo whose strength follows the lightmap. Replaces the old darkness-with-holes layer.
- **Cinematic grade** (`game/art/cinematicShader.ts`, `game/CinematicPipeline.ts`, new): a WebGL camera
  post-process with bright-pass bloom, contrast curve, cool-shadow/warm-highlight split tone, vignette,
  faint chromatic fringe, scanlines, film grain and an alarm wash. It runs on the camera, so canvas
  recordings (Phase 9) include it. Skipped on the Canvas renderer, which falls back to a red overlay for
  alarms.
- **Dust motes** drifting through each room (Phaser particles, additive).
- **Characters** (`game/art/characterArt.ts`): redrawn as chibi 3/4 sprites with three-tone shading,
  coloured selective outline, proper side profiles (mirrored for left), clothing details per outfit, and
  hair styles that read from every side. Walking adds a 1px bob. Sheet layout unchanged (3x4 of 16x24),
  so finished art can still replace it. Portraits are framed like security-file photos.
- **Scene**: room plates restyled (amber edge, code + name) and moved above the lighting with names,
  bubbles and hover outlines, so the interface stays readable in the dark.
- **Interface** (`styles/theme.css`): enclosure finish with grain, a VFD-style clock, hardware push-buttons
  with LED dots, glowing active rail item, frosted panels with an amber hairline, metal-key buttons, LED
  meters, styled toggles. The CSS scanline/vignette overlays were removed (the shader does that now and,
  unlike CSS, it is captured in recordings); a thin monitor bezel with a "live feed" label replaces them.
- **Settings > Display** (new, working): toggles for the cinematic grade, dust and room plates, saved in
  the browser (`visuals` in the store).
- **Art preview** (`scripts/art-preview/`, new): a look-dev page that runs the real simulation and draws
  it with the same art and lighting modules, for iterating on visuals outside the app.

Checks:
- New `apps/web/test/lighting.test.ts` (7 checks): light sources and clipping, day/night dimming,
  blackout and backup power, alarm pulses, deterministic flicker, floor/emissive layer sizes, sprite
  sheet layout. Run here in Chromium through a minimal test shim: all pass.
- The art modules type-check cleanly under strict mode. The whole web app bundles with esbuild
  (syntax and imports verified).
- Look verified in headless Chromium through the art preview: full map, close-ups, night, alarm,
  blackout, every character sheet.

Not verified in this pass (the build environment had no network, so `npm install` could not run):
`npm test` and `npm run typecheck` for the whole repo, and the Phaser scene in a real browser. The scene
changes use standard Phaser 3.60+ APIs (CanvasTexture.refresh, MULTIPLY/ADD blend modes, PostFXPipeline,
camera setPostPipeline, the 3.60 particle API); risky calls (post pipeline, particles) are wrapped so a
failure degrades the look instead of breaking the map. Run `npm install && npm test && npm run dev` first.

## 2026-12-12 — Phase 1 complete

What works:
- Monorepo with npm workspaces: `shared`, `sim`, `ai`, `server`, `web`. Everything installs, type-checks and builds.
- Simulation engine (`packages/sim`): fixed 0.1 sim-minute steps, needs and emotions, activities with
  travel and perform phases, A* pathfinding with door clearance and locks, tile occupancy and reservations
  (no two characters share a tile), head-on passing, interaction spots, spontaneous and directed
  conversations, first meetings, relationship changes, memories with relevance retrieval and pruning,
  incidents, scenario events (power flicker, blackout, alarm, lockdown, announcement, strange noise).
- Autonomy modes: autonomous, directed (objectives), controlled (moves only when ordered), frozen.
- Director commands for all of the above, each validated, logged and undoable where it makes sense.
- Local brain (`packages/ai`): utility-scored decisions and procedural dialogue, so the app is fully
  usable without any AI provider. AI decisions are validated; invalid ones are logged and overruled,
  and a failing or slow provider falls back to local behaviour without stalling the simulation.
- Server: Fastify REST + WebSocket, SQLite (node:sqlite) with migrations, autosave every 5 s, resumes
  after restart, serves the built interface.
- Interface: 8 sections in the nav rail, top bar with clock and speed, incident ticker, character and
  room inspectors, Director controls, handcrafted 12-room map drawn as procedural pixel art with doors,
  lighting, flicker, blackout and alarm effects, speech bubbles, follow camera.
- Browser mode (`LocalHost`) runs the same engine in the page; used for the private preview.

Checks: 33 automated tests (`npm test`) covering reachability of all 12 rooms, a full simulated day with
zero tile collisions, corridor passing, autonomy modes, director commands and undo, decision validation and
fallback, memory retrieval, conversations and relationships, database round trip, and smoke tests that render
the interface and boot the real Phaser scene in jsdom. The server was also run and exercised over HTTP and WebSocket.

Bugs found and fixed during testing:
- Two walkers passing head-on could briefly be recorded on the same tile; both steps now finish together.
- Memory pruning could drop personal history memories with low importance; they are now always kept.
- The map scene kept listening for frames after the game was destroyed (would throw under React StrictMode).
- The server only found the built interface when started from `apps/server`; it now finds it from anywhere.

Not yet verified: pixel-level look of the map in a real browser (no browser is available in the build
environment; the scene was booted against a stub canvas).

Placeholders that say which phase delivers them: character editor (2), memory editing UI (3),
AI providers (5), surveillance (6), experiments (7), archive search and export (8), studio (9).

## 2026-12-12 — Project start

- Saved Mike's build prompt verbatim to `docs/BUILD_PROMPT.md`.
- No existing repository, assets or code to inspect; the spec's default stack is used.
- Wrote `docs/IMPLEMENTATION_PLAN.md`: three decoupled packages (`shared`, `sim`, `ai`) plus `server` and `web` apps, phase breakdown and data model.
- Decisions: built-in `node:sqlite` (no native install step), fetch-based AI adapters, procedural pixel art behind a replaceable asset manifest, a `LocalHost` so the app runs in the browser with no server for previews.

## 2026-12-12 — Sleep pose, surveillance removed, simpler camera

- Sleeping people lie at full length: each sheet gets four extra frames twice a person wide (the standing
  frame turned on its side) instead of the old squeeze into the one-person cell.
- The surveillance system is gone (monitor wall, CCTV look, Monitors tab, surveillance recording mode). Camera
  props on the map stay as decoration. Saved Studio settings on "surveillance" fall back to the manual camera.
- Camera panel trimmed: Pause/Exit, Letterbox, Hide interface, wide shots, room shots, Follow / Two shot, saved
  positions. Gone: playback speed, soft focus, detail shots, zoom slider, keyboard hints, over-the-shoulder and
  reverse shots.

## 2026-12-12 — Floors and walls at 32 px

- The building layer (floors, walls, fixtures, door plates, light beams) is redrawn at 32 px per tile by
  `game/front/refine32.ts` and shown at half size in chunks of at most 2048 px: one-pixel lines (grout, seams,
  bevel highlights) stay one art pixel thin, diagonal steps are smoothed (Scale2x), and flat surfaces get a faint
  grain at the new pixel size. Patterns and colours are unchanged, so every room and floor finish keeps its look.

## 2026-12-12 — Meeting rooms

- Burger menu → Meeting room → "Share this map as a meeting room": a link to the web version
  (`?room=<code>`). The game keeps running on the sharing device (phone or web); guests get the map live over
  Supabase Realtime (world gzipped in pieces when it changes, positions six times a second; no research
  records). Code in `apps/web/src/share/` (wire, host, GuestHost, voice, store) and `app/MeetingRoom.tsx`.
- Guests: one-time guest pass (name + one of the 28 ready-made looks, kept for the tab only), their own
  controlled character they walk by tapping the floor, the room chat (also shown as speech bubbles). No menus,
  no editing, no microphone.
- Host: room chat with a mic button: host-only voice to every guest over WebRTC (STUN only). Android needs
  RECORD_AUDIO, added to the manifest (takes effect with a newly installed APK, not an over-the-air update).
- The link lasts until "Stop sharing" (also across restarts); stopping tells guests, removes their characters
  and retires the code. Checked end to end with two browser sessions: join, chat both ways, walking.

## 2026-12-12 — New Head Doctor; stream camera removed

- The Head Doctor has a new look, designed with Mike step by step: open lab coat that sways, shirt and tie,
  short brown hair, 3D glasses, riding a two-wheel hoverboard everywhere (wheels turn, cyan LED, floor glow);
  he sits without it. Sheet `chr_doctor` in the private atlas (generator in `scripts/licensed/doctor/`); the
  hooded robe remains only for builds without the art.
- The Head Doctor's stream camera is gone (webcam view, Studio "stream camera" mode, buttons in the
  Command Center, inspector and room sheet). Saved Studio settings on it fall back to the manual camera.

## 2026-12-12 — The Sanctum (designed layout); landmarks; zoom out while editing

- Maps → Load → "The Sanctum": a designed 128 x 124 forest campus built from the Library (generator
  `apps/web/src/maps/sanctum.ts`). North-south axis: Owl Glade (bonfire pit with campfire, standing stones,
  braziers) under the great owl; Grand Library · Hall of Address · Command Suite; Rite Chamber + Infirmary ·
  Rally Square · Doctor's Quarters + Security Post; Labs I and II · Garden Court · Lab III + Observation Room;
  Bunk Room · statue forecourt · Mess Hall & Kitchen; terrazzo walkways; a 56 x 13 pond with the drive round it
  to the gate; glasshouse, helipad, mast, utility plant, guard towers, lamps; forest all round. Every room and
  piece is an ordinary editable map piece.
- New Library pieces (Outdoors / Rituals): Pond, Large pond, Great owl statue (about three people tall,
  glowing eyes at night) and Bonfire pit, drawn at 32 px per tile (`game/front/landmarks.ts`). Grounds pieces
  may now be up to 64 x 32 tiles; pieces marked blocking are walked round.
- Zoom: with the map editor unlocked the view can pull back past the map's edge to see the whole map; locked,
  it stops at the green edge as before.
- Room ids from buildRoom no longer collide when several rooms are built in the same millisecond.

## 2026-12-12 — Rooms tab, one wall style, scenes, overlapping pieces

- Library: the Build and Floors tabs became one Rooms tab: pick a floor and drag out a room (just that floor, the
  standard wall and a door), or change a floor; build/open walls; doors and the window pieces (new
  "Doors & windows" category). Room templates left the Library. Tabs merged: Characters · Rooms · Furniture
  (incl. kitchen) · Tech & security · Ceremony · Decor · Outdoors · Effects.
- One wall style for every room (open-air areas keep their hedges).
- Pieces may stand together or overlap (tree clusters); trees, shrubs, ferns and flowers are walk-through.
- Per-map light: `Facility.ambient` (day / dusk / night, or the clock) via edit `setAmbient`; menu chips
  Clock · Day · Dusk · Night under the clock. Night maps get a moonlit floor.
- Scenes (Maps → Load → Scenes), built with `apps/web/src/maps/builder.ts`: 1. Bonfire rite (night forest
  clearing). Nine more to follow once Mike approves the look.
- New 32 px pieces (`game/front/scenery.ts`): log bench, standing torch, glowing mushrooms, ferns, fallen log,
  owl totem, ritual drum, cauldron, stepping stones; with night lights where they glow.

## 2026-12-13 — Black maps, bonfire clearing, smoother editing

- New maps start black (`Facility.ground = 'void'`): lay Grass (new floor) or any floor where you want ground;
  "Empty (black)" in Rooms → Change a floor removes ground. Empty tiles can't be walked on; on maps with any,
  the grass layer is masked to the tiles that have it. New map → "Start with: Black / Grass everywhere".
- Bonfire clearing (Maps → Load, no longer called a scene): same size, clearing shape, stone circle, path,
  pond and forest, with nothing placed inside the clearing so it can be made your own.
- Library: Bare dirt, Forest floor, Gravel and Grass floors; Boulder, Rock pile, Pebbles, Tree stump,
  Firewood stack, Iron torch, Bonfire flames (animated, any pit), plus Roaring bonfire and Stone circle floor.
- Editing: strokes (floors, walls) preview instantly and are sent as one edit on release (one undo step; walls
  via the new `setTiles` edit), instead of one edit and a full redraw per tile; fast strokes are joined tile
  to tile; tap-and-hold then drag makes a rectangle (filled floors, or a wall outline) with a live size label;
  dragging pieces, room outlines or strokes into the screen edge scrolls the map, faster the longer it is held;
  light haptic clicks as a room or stroke grows; small maps open filling the screen. One wall style also for
  walls built on open ground. The "Furnished" toggle is gone (rooms are always empty).

## 2026-12-13 — Menu rebuilt as a tools list; wording audit; constant lighting

- Burger menu is a plain list: New map, Load map (saved maps with open and delete, then the built-in maps),
  Save map, Meeting room; then two switches: Night and Map editor. Gone: the clock and day counter, the
  Clock/Day/Dusk/Night chips, Whole facility / Find the Doctor, Cinematic look and Dust checkboxes, the
  thought-bubble setting (bubbles show during experiments), and the status badges.
- Lighting no longer follows the clock: each map keeps its own light (day, or night with the switch).
- Wording audit: removed explanatory filler across the menu, Library, place bar, camera, Studio, Director,
  Facility, Experiments, inspector, character editor, settings and the guest join screen.

## 2026-12-13 — Built-in maps removed

- Load map lists only saved maps: The Institute, The Sanctum and Bonfire clearing are gone (their generators
  `maps/sanctum.ts` and `maps/scenes.ts` deleted; the pieces they used stay in the Library).

## 2026-12-13 — New map = one big black canvas; fewer building limits

- New map has no options: one 256 x 256 black canvas (`NEW_MAP_W/H`), every person archived first (the Head
  Doctor too; archiving him is allowed now) and no pieces. It opens zoomed in (2.4) at the centre; black maps
  zoom out until the whole canvas fits, and pan a little past its edge.
- Rooms: up to 120 x 120, minimum 3 x 3; may be built against other rooms (shared walls); a neighbour's door in
  the new wall stays and opens into the new room; the outline stops at the map edge instead of turning red.
  Restoring someone uses any room with space when their home room is gone ("Build a room first" if none).
- Saved maps store tile arrays as runs (a 256 x 256 map saves in about 12 KB); older saves still load.
- Black maps with no grass laid skip the grass layer.

## 2026-12-13 — Approved facility collection (development branch)

The environment placement palette starts with 12 graded 0_mem0ry pieces. Build the private collection with `python scripts/licensed/build_facility_collection.py <zip-directory>`. Ship collection.png and collection.json alongside the existing private atlas. Load map includes a device-only bulk delete for saved layouts.
