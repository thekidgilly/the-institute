# Occult Set A

Twenty large occult pieces for the Library (approved 2026-12-14), drawn in code at 32 px per tile.

- `px.py`: the pixel-art toolkit and the final polish every piece goes through (stray specks cleared,
  glows, the Library's graphite grade, a soft rim, then the shared #11111a outline).
- `items.py`: the twenty pieces, each with its footprint and Library category.
- `preview.py`, `room.py`: the approval sheets (all pieces; a sample ritual chamber).
- `add_to_library.py <dir> <out>`: adds the set to a copy of the private `atlas.png`, `atlas.json`
  and `collection.json` (pack "Occult Set A"); upload the results to the private store as usual.

The summoning circle lies flat (walkable, under people): it is listed in `FLAT_PROPS` in
`packages/shared/src/facility/edit.ts`.
