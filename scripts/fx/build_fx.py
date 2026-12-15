"""
Build the special-effects atlas (apps/web/public/fx/fx.png + fx.json) from PVFX Foundry
(CC0 1.0: free to use and share, so the atlas is committed with the app).

Usage: python3 build_fx.py <pvfx foundry dir> <out dir>

Each frame is trimmed to its visible pixels (its offset inside the effect's canvas is kept), and
long clips are thinned to at most MAX frames with their durations added up, so the whole set
stays small enough for phones.
"""
import json, os, sys
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
MAX = 16
# (effect id, name, group): the ones that suit the facility, its rituals, labs and grounds.
EFFECTS = [
    ('ambient/candle-flame', 'Candle flame', 'Fire & light'), ('ambient/wall-torch', 'Wall torch', 'Fire & light'),
    ('ambient/lantern-glow', 'Lantern glow', 'Fire & light'), ('ambient/rising-embers', 'Rising embers', 'Fire & light'),
    ('fire/campfire', 'Campfire', 'Fire & light'), ('fire/ground-flames', 'Ground flames', 'Fire & light'),
    ('fire/flame-ring', 'Ring of fire', 'Fire & light'), ('fire/fire-pillar', 'Pillar of fire', 'Fire & light'),
    ('ambient/fireflies', 'Fireflies', 'Atmosphere'), ('ambient/dust-motes', 'Dust motes', 'Atmosphere'),
    ('ambient/magic-motes', 'Magic motes', 'Atmosphere'), ('ambient/rain', 'Rain', 'Atmosphere'),
    ('ambient/sunbeams', 'Sunbeams', 'Atmosphere'), ('ambient/falling-leaves', 'Falling leaves', 'Atmosphere'),
    ('nature/pollen-drift', 'Pollen drift', 'Atmosphere'), ('water/ripple', 'Water ripple', 'Atmosphere'),
    ('smoke/chimney-smoke', 'Chimney smoke', 'Smoke & steam'), ('smoke/steam-vent', 'Steam vent', 'Smoke & steam'),
    ('nature/poison-cloud', 'Poison cloud', 'Smoke & steam'), ('crafting/alchemy-bubbles', 'Alchemy bubbles', 'Smoke & steam'),
    ('crafting/cooking-simmer', 'Simmering pot', 'Smoke & steam'), ('water/bubble-burst', 'Bubble burst', 'Smoke & steam'),
    ('arcane/magic-circle', 'Magic circle', 'Ritual & arcane'), ('arcane/portal-summon', 'Portal summon', 'Ritual & arcane'),
    ('ambient/portal-idle', 'Open portal', 'Ritual & arcane'), ('arcane/rune-trap', 'Rune trap', 'Ritual & arcane'),
    ('arcane/teleport-in', 'Teleport in', 'Ritual & arcane'), ('arcane/gravity-well', 'Gravity well', 'Ritual & arcane'),
    ('arcane/mana-shield', 'Mana shield', 'Ritual & arcane'), ('ambient/crystal-glow', 'Crystal glow', 'Ritual & arcane'),
    ('holy/halo-crown', 'Halo', 'Ritual & arcane'), ('holy/divine-beam', 'Divine beam', 'Ritual & arcane'),
    ('holy/regen-aura', 'Healing aura', 'Ritual & arcane'),
    ('shadow/dark-mist', 'Dark mist', 'Shadow'), ('shadow/crimson-mist', 'Crimson mist', 'Shadow'),
    ('shadow/ghost-wisp', 'Ghost wisp', 'Shadow'), ('shadow/hex-sigil', 'Hex sigil', 'Shadow'),
    ('shadow/necro-summon-circle', 'Summoning circle', 'Shadow'), ('shadow/void-rift', 'Void rift', 'Shadow'),
    ('shadow/spectral-chains', 'Spectral chains', 'Shadow'), ('shadow/curse', 'Curse', 'Shadow'),
    ('lightning/ball-lightning', 'Ball lightning', 'Tech & energy'), ('lightning/arc-discharge', 'Arc discharge', 'Tech & energy'),
    ('lightning/thunder-cloud', 'Thunder cloud', 'Tech & energy'), ('ambient/broken-wire-sparks', 'Broken wire sparks', 'Tech & energy'),
    ('status/electrified', 'Electrified', 'Tech & energy'), ('scifi/hologram-glitch', 'Hologram glitch', 'Tech & energy'),
    ('scifi/scanner-sweep', 'Scanner sweep', 'Tech & energy'), ('scifi/energy-shield', 'Energy shield', 'Tech & energy'),
    ('scifi/teleport-beam', 'Teleport beam', 'Tech & energy'), ('scifi/emp-pulse', 'EMP pulse', 'Tech & energy'),
    ('scifi/cloak-shimmer', 'Cloak shimmer', 'Tech & energy'), ('crafting/forge-sparks', 'Sparks', 'Tech & energy'),
    ('telegraphs/aoe-circle-loop', 'Warning circle', 'Alerts'), ('telegraphs/lock-on-reticle', 'Lock-on reticle', 'Alerts'),
    ('telegraphs/danger-exclamation', 'Danger sign', 'Alerts'),
    ('explosions/firework-burst', 'Firework', 'Alerts'), ('explosions/big-explosion', 'Explosion', 'Alerts'),
    # 2026-12-15: thirty more.
    ('ambient/snowfall', 'Snowfall', 'Atmosphere'), ('ambient/underwater-caustics', 'Water caustics', 'Atmosphere'),
    ('smoke/smoke-bomb', 'Smoke bomb', 'Smoke & steam'), ('nature/spore-burst', 'Spore burst', 'Smoke & steam'),
    ('lightning/storm-field', 'Storm field', 'Tech & energy'), ('lightning/lightning-strike', 'Lightning strike', 'Tech & energy'),
    ('lightning/chain-lightning', 'Chain lightning', 'Tech & energy'), ('lightning/static-burst', 'Static burst', 'Tech & energy'),
    ('scifi/warp-jump', 'Warp jump', 'Tech & energy'), ('scifi/laser-beam', 'Laser beam', 'Tech & energy'),
    ('explosions/lightning-explosion', 'Lightning blast', 'Tech & energy'),
    ('arcane/time-stop', 'Time stop', 'Ritual & arcane'), ('arcane/arcane-rain', 'Arcane rain', 'Ritual & arcane'),
    ('arcane/dispel', 'Dispel', 'Ritual & arcane'), ('holy/sanctuary', 'Sanctuary', 'Ritual & arcane'),
    ('holy/resurrect', 'Resurrection', 'Ritual & arcane'), ('holy/holy-nova', 'Holy nova', 'Ritual & arcane'),
    ('shadow/shadow-tendrils', 'Shadow tendrils', 'Shadow'), ('shadow/void-implosion', 'Void implosion', 'Shadow'),
    ('shadow/doom-mark', 'Doom mark', 'Shadow'), ('shadow/grave-rise', 'Grave rise', 'Shadow'),
    ('shadow/soul-harvest', 'Soul harvest', 'Shadow'),
    ('telegraphs/aoe-circle-warn', 'Warning zone', 'Alerts'), ('telegraphs/ground-crack-warn', 'Ground crack', 'Alerts'),
    ('ui/waypoint-beacon', 'Waypoint beacon', 'Alerts'), ('explosions/implosion', 'Implosion', 'Alerts'),
    ('ice/frozen-ground', 'Frozen ground', 'Ice & water'), ('ice/freeze-encase', 'Freeze encase', 'Ice & water'),
    ('water/whirlpool', 'Whirlpool', 'Ice & water'), ('water/water-geyser', 'Geyser', 'Ice & water'),
]

frames_out = []  # (key, image)
meta = {}
for eid, name, group in EFFECTS:
    d = f'{src}/effects/{eid}/lit/grid'
    m = json.load(open(f'{d}/manifest.json'))
    sheet = Image.open(f'{d}/sprite-sheet.png').convert('RGBA')
    fr = m['frames']
    k = max(1, -(-len(fr) // MAX))  # keep every k-th frame
    kept = []
    for i in range(0, len(fr), k):
        group_ms = sum(f['duration']['numerator_ms'] / f['duration']['denominator'] for f in fr[i:i + k])
        s = fr[i]['sheet']
        im = sheet.crop((s['x'], s['y'], s['x'] + s['width'], s['y'] + s['height']))
        bb = im.getbbox()
        if not bb:
            bb = (0, 0, 1, 1)
        key = f"{eid.replace('/', '.')}#{len(kept)}"
        frames_out.append((key, im.crop(bb)))
        kept.append({'key': key, 'ox': bb[0], 'oy': bb[1], 'ms': round(group_ms)})
    slug = eid.split('/')[1]
    meta[slug] = {'name': name, 'group': group, 'loop': m['loop_mode'] == 'loop', 'size': m['source_size'], 'pivot': m['pivot'], 'frames': kept}

# Shelf-pack.
# 2048 wide keeps the sheet under 4096 px tall (the texture limit of many phones).
W = 2048
pos = {}
x = y = rowh = 0
for key, im in sorted(frames_out, key=lambda t: -t[1].size[1]):
    w, h = im.size
    if x + w > W:
        x, y, rowh = 0, y + rowh + 1, 0
    pos[key] = (x, y, w, h)
    x += w + 1
    rowh = max(rowh, h)
atlas = Image.new('RGBA', (W, y + rowh))
d = dict(frames_out)
for key, (x, y, w, h) in pos.items():
    atlas.paste(d[key], (x, y))
for e in meta.values():
    for f in e['frames']:
        f['x'], f['y'], f['w'], f['h'] = pos[f['key']]
        del f['key']
os.makedirs(out, exist_ok=True)
atlas.save(f'{out}/fx.png', optimize=True)
json.dump({'version': 1, 'source': 'PVFX Foundry 1.2 (CC0 1.0)', 'effects': meta}, open(f'{out}/fx.json', 'w'), separators=(',', ':'))
print(atlas.size, len(frames_out), 'frames', len(meta), 'effects')
