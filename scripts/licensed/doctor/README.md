# The Head Doctor's sprite sheet (`chr_doctor` in the private art atlas)

Built from the World Build male body (`chr_body_m_0`) and the `chr_hair_short` layer of the live atlas:
open white lab coat that sways, light-blue shirt, navy tie, belt, charcoal trousers, black shoes,
Short haircut in brown, blue/red 3D glasses with a thin white top bar, and a two-wheel hoverboard
(idle columns stand on it, walk columns glide with turning wheels and LED shimmer; sitting is without it).

Inputs (never committed): `/home/claude/atlas-live/body_m0.png` (crop of `chr_body_m_0`) and
`chr_hair_short.png` (crop of that layer) in the working folder. Run `python3 build_sheet.py`
→ `chr_doctor.png` (440 x 228: 11 columns x 3 rows of 40 x 76), then add it to the atlas as
`chr_doctor` and upload (see docs/HANDOFF.md). The game uses it for kind `director` when present.
