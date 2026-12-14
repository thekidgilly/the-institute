# Licensed art

Some art in Artificial Kontrol comes from packs whose licenses allow use inside the app but forbid sharing the
files themselves, and this repository is public. So the files are never committed.

| Pack | Used for |
|---|---|
| craftpix.net Free Top-Down Trees | The forest, lawn trees, the drive's allée, courtyard trees, deadwood |
| craftpix.net Top-Down Crystals | Specimens on plinths in the memory lab, simulation suite and experiment chambers |
| craftpix.net Guild Hall (interior objects) | Dark wood bookshelves, tables and desks in the library, archive and Director's quarters; vases |
| Modern Hospital 2D Props Pack v1.0 (nacl1234) | Ventilators, ECG and ultrasound carts, IV and BP stands, oxygen, medicine cabinet, vending, water |

How it fits together:

1. `build_atlas.py` cuts the chosen sprites out of the packs (the hospital art is reduced to map
   scale, quantised and outlined) into `atlas.png` + `atlas.json`.
2. The atlas is stored in the private Supabase bucket `licensed-assets`. The `licensed-assets` edge
   function serves and replaces it for holders of a build token (its SHA-256 is in
   `private.asset_tokens`).
3. CI (`.github/workflows/build.yml`, step "Licensed art") downloads it into
   `apps/web/public/licensed/` using the `LICENSED_ASSETS_TOKEN` secret. That folder is gitignored.
4. `apps/web/src/game/licensed.ts` loads it before the map is painted. Everything that uses it falls
   back to the painted art when it is missing (local builds without the token, tests).

To update the art: rebuild the atlas, then
`curl -X PUT -H "x-assets-token: $TOKEN" --data-binary @atlas.png "https://opmgtmdscajscfuewrbf.supabase.co/functions/v1/licensed-assets?file=atlas.png"` (and the same for `atlas.json`).

Characters: `temple_characters.py` turns the craftpix "Ruined Temple" pack (free licence: use in
the app, no sharing of the files) into `characters.png` + `characters.json`. It gives one finished
sheet per character in the app's sprite layout, doubled to the map's art density, with the pack's
drop shadow removed, plus a face for portraits. Upload both the same way (`?file=characters.png`,
`?file=characters.json`). `apps/web/src/editor/looks.ts` gives each character its name and story
in the Library.

The Gather tilesheets were reviewed but not used: they are published for building Gather maps and
carry no license for use in another app.
