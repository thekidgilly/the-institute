"""
Three craftpix packs as Library packs (Library -> Packs), in the collection's look:

  Guild Hall      the guild hall's furniture, curios, dragon bones, the hall and its sign
  Ruins           all 40 ruins (eight stones, five sizes)
  Ruined Temple   temples and fallen walls, gargoyles, pillars, urns, banners, altars, bones, gold,
                  chests, jungle trees, bushes, grass and flowers, floor cracks, and the ground and
                  wall tiles (no water sheets)

None of the packs' characters (the Ruined Temple people are already in the Library's
characters, from temple_characters.py).

The art goes into the private atlas (atlas.png / atlas.json) as `gh_*`, `ruin_*` and `rt_*` frames
at 16 px per tile like the rest of the craftpix series, graded with the collection's colour grade
(build_facility_collection.py) so they sit with the other packs. The Library entries are appended to
collection.json's `items` (their sprites resolve to the atlas, which is fine: anything not `ak_`
does). Licensed art: never commit it; upload both files to the private store.

Usage: python3 add_more_packs.py <atlas dir> <collection.json> <guild dir> <ruins dir> <temple dir> <out dir>
"""
import json
import os
import sys
from functools import lru_cache

from PIL import Image

ATLAS, COLL, GUILD, RUINS, TEMPLE, OUT = sys.argv[1:7]


@lru_cache(maxsize=65536)
def color(rgb):
    # The collection's grade (build_facility_collection.py), so these match the other packs.
    r, g, b = rgb
    l = (.2126 * r + .7152 * g + .0722 * b) / 255
    value = 255 * (.041 + .90 * l ** 1.35)
    return tuple(max(0, min(255, round(value + (c - 255 * l) * (.72 + .12 * l) + tint * (1 - l)))) for c, tint in zip(rgb, (-4, 2, 10)))


def grade(im):
    out = im.copy()
    out.putdata([(*color(p[:3]), p[3]) if p[3] else (0, 0, 0, 0) for p in im.getdata()])
    return out


def crop(im):
    b = im.getbbox()
    return im.crop(b) if b else None


def components(im, gap=1, min_area=24, thr=0):
    """Separate pieces on a sheet: groups of opaque pixels (8-connected, joined across `gap`)."""
    a = im.getchannel('A').point(lambda v: v if v > thr else 0).load()
    W, H = im.size
    seen = set()
    out = []
    for sy in range(H):
        for sx in range(W):
            if not a[sx, sy] or (sx, sy) in seen:
                continue
            stack = [(sx, sy)]
            seen.add((sx, sy))
            x0 = x1 = sx
            y0 = y1 = sy
            n = 0
            while stack:
                x, y = stack.pop()
                n += 1
                x0, x1, y0, y1 = min(x0, x), max(x1, x), min(y0, y), max(y1, y)
                for dx in range(-gap - 1, gap + 2):
                    for dy in range(-gap - 1, gap + 2):
                        q = (x + dx, y + dy)
                        if 0 <= q[0] < W and 0 <= q[1] < H and q not in seen and a[q]:
                            seen.add(q)
                            stack.append(q)
            if n >= min_area:
                out.append((x0, y0, x1 + 1, y1 + 1))
    return sorted(out, key=lambda b: (b[1] // 16, b[0]))


def mix(im):
    """Fractions of a piece's opaque pixels by colour family."""
    px = [p for p in im.getdata() if p[3] > 128]
    n = max(1, len(px))
    f = lambda test: sum(1 for p in px if test(*p[:3])) / n
    return dict(
        green=f(lambda r, g, b: g > r + 12 and g > b + 8),
        grey=f(lambda r, g, b: abs(r - g) < 14 and abs(g - b) < 14 and 70 < r < 225),
        white=f(lambda r, g, b: r > 200 and g > 195 and b > 180),
        red=f(lambda r, g, b: r > g + 50 and r > b + 40),
        gold=f(lambda r, g, b: r > 170 and g > 120 and b < 90),
        wood=f(lambda r, g, b: r > g + 20 and g > b and r < 200),
        skin=f(lambda r, g, b: r > 170 and 110 < g < 175 and 80 < b < 145 and r > g + 25),
    )


images, items, anims = {}, [], {}


def add(key, name, pack, cat, im, flat=False, blocking=None):
    im = crop(im)
    if im is None:
        return
    images[key] = im
    w = max(1, round(im.width / 16))
    h = max(1, round(im.height / 16)) if flat else 1
    items.append(dict(id=key, name=name, pack=pack, category=cat, w=w, h=h,
                      blocking=(not flat) if blocking is None else blocking))


def numbered(counter, base):
    counter[base] = counter.get(base, 0) + 1
    return base if counter[base] == 1 else f'{base} · {counter[base]}'


# ---- Guild Hall --------------------------------------------------------------------------------
g_int = Image.open(f'{GUILD}/PNG/Interior_objects.png').convert('RGBA')
g_ext = Image.open(f'{GUILD}/PNG/Exterior.png').convert('RGBA')
GUILD_ITEMS = [
    # (key, name, category, sheet, box) -- boxes at the sheet's own size
    ('gh_bookshelf_a', 'Dark wood bookshelf', 'Storage', g_int, (268, 100, 314, 158)),
    ('gh_bookshelf_b', 'Dark wood bookshelf (tall)', 'Storage', g_int, (332, 100, 378, 158)),
    ('gh_desk_books_a', 'Scholar desk', 'Office', g_int, (220, 226, 276, 260)),
    ('gh_desk_books_b', 'Scholar desk (papers)', 'Office', g_int, (300, 226, 356, 260)),
    ('gh_table_a', 'Wooden table', 'Office', g_int, (92, 235, 139, 258)),
    ('gh_table_b', 'Wooden side table', 'Living room', g_int, (161, 230, 208, 253)),
    ('gh_table_long', 'Long wooden table', 'Office', g_int, (277, 274, 333, 302)),
    ('gh_vase_a', 'Vase with blue flowers', 'Decor & plants', g_int, (228, 308, 247, 342)),
    ('gh_vase_b', 'Vase with white flowers', 'Decor & plants', g_int, (267, 308, 285, 342)),
    ('gh_vase_c', 'Vase with violet flowers', 'Decor & plants', g_int, (296, 308, 315, 342)),
    ('gh_vase_d', 'Vase with red flowers', 'Decor & plants', g_int, (327, 308, 345, 342)),
    ('gh_books', 'Open books', 'Office', g_int, (1, 17, 31, 31)),
    ('gh_ritual_circle', 'Ritual circle', 'Rituals', g_int, (57, 11, 121, 58)),
    ('gh_dragon_skull_a', 'Dragon skull', 'Rituals', g_int, (127, 9, 161, 46)),
    ('gh_dragon_skull_b', 'Dragon skull (turned)', 'Rituals', g_int, (159, 0, 193, 37)),
    ('gh_skull_a', 'Horned skull', 'Rituals', g_int, (137, 56, 163, 83)),
    ('gh_skull_b', 'Horned skull (small)', 'Rituals', g_int, (179, 68, 205, 95)),
    ('gh_cabinet', 'Wooden cabinet', 'Storage', g_int, (10, 113, 59, 159)),
    ('gh_curio_a', 'Curio shelf (skull and vase)', 'Storage', g_int, (74, 99, 123, 159)),
    ('gh_curio_b', 'Curio shelf (skull and books)', 'Storage', g_int, (134, 99, 183, 159)),
    ('gh_shelf_empty', 'Empty bookcase', 'Storage', g_int, (203, 99, 251, 159)),
    ('gh_board', 'Pin board', 'Office', g_int, (2, 168, 45, 219)),
    ('gh_board_map_a', 'Pin board with maps', 'Office', g_int, (50, 168, 93, 219)),
    ('gh_board_map_b', 'Pin board with charts', 'Office', g_int, (98, 168, 141, 219)),
    ('gh_board_map_c', 'Pin board with maps · 2', 'Office', g_int, (144, 171, 187, 222)),
    ('gh_board_map_d', 'Pin board with charts · 2', 'Office', g_int, (197, 171, 240, 222)),
    ('gh_rack', 'Wooden shelving', 'Storage', g_int, (248, 175, 295, 222)),
    ('gh_armour_shelf', 'Armour shelf', 'Storage', g_int, (312, 169, 361, 222)),
    ('gh_rug', 'Woven rug', 'Decor & plants', g_int, (6, 227, 73, 298)),
    ('gh_bench', 'Wooden bench', 'Seating', g_int, (91, 271, 140, 296)),
    ('gh_table_scroll', 'Table with scroll', 'Office', g_int, (155, 269, 204, 296)),
    ('gh_weapon_rack', 'Weapon rack', 'Secret base & security', g_int, (0, 308, 49, 352)),
    ('gh_railing', 'Wooden railing', 'Decor & plants', g_int, (64, 306, 113, 333)),
    ('gh_corner_bench', 'Corner bench', 'Seating', g_int, (121, 310, 175, 353)),
    ('gh_banner', 'Guild banner', 'Speeches & ceremony', g_int, (177, 308, 224, 352)),
    ('gh_vase_small', 'Small vase', 'Decor & plants', g_int, (361, 323, 376, 345)),
    ('gh_chest_a', 'Treasure chest', 'Storage', g_int, (244, 356, 269, 378)),
    ('gh_chest_b', 'Treasure chest (open lock)', 'Storage', g_int, (275, 358, 300, 380)),
    ('gh_ladder_a', 'Wooden ladder', 'Storage', g_int, (336, 4, 352, 46)),
    ('gh_ladder_b', 'Wooden ladder · 2', 'Storage', g_int, (359, 7, 375, 49)),
    ('gh_hall', 'Guild hall', 'Grounds & buildings', g_ext, (7, 32, 153, 144)),
    ('gh_hall_b', 'Guild hall (narrow)', 'Grounds & buildings', g_ext, (263, 32, 441, 144)),
    ('gh_sign', 'Guild Hall sign', 'Grounds & buildings', g_ext, (171, 63, 245, 91)),
    ('gh_flag', 'Red banner', 'Decor & plants', g_ext, (176, 100, 191, 132)),
]
for chair_i, box in enumerate([(64, 350, 78, 374), (88, 350, 102, 374), (0, 354, 14, 378), (24, 354, 38, 378), (49, 356, 63, 380),
                               (160, 356, 174, 379), (184, 356, 198, 379), (209, 356, 223, 379), (112, 361, 126, 384), (136, 361, 150, 384), (225, 361, 239, 384)], 1):
    GUILD_ITEMS.append((f'gh_chair_{chair_i}', 'Wooden chair' if chair_i == 1 else f'Wooden chair · {chair_i}', 'Seating', g_int, box))


def largest_part(im):
    boxes = components(im, gap=0, min_area=1, thr=60)
    if not boxes:
        return im
    best = max(boxes, key=lambda b: (b[2] - b[0]) * (b[3] - b[1]))
    # Keep the skeleton's box, minus the skulls whose own boxes sit inside it.
    out = Image.new('RGBA', im.size)
    out.alpha_composite(im.crop(best), best[:2])
    for b in boxes:
        if b != best and b[2] - b[0] < 40:
            for y in range(b[1], b[3]):
                for x in range(b[0], b[2]):
                    out.putpixel((x, y), (0, 0, 0, 0))
    return out


for key, name, cat, sheet, box in GUILD_ITEMS:
    piece = sheet.crop(box)
    add(key, name, 'Guild Hall', cat, grade(piece), flat=key in ('gh_rug', 'gh_ritual_circle'))
skel = largest_part(g_int.crop((191, 1, 334, 89)))
add('gh_dragon_skeleton', 'Dragon skeleton', 'Guild Hall', 'Rituals', grade(skel), flat=True)

# ---- Ruins ---------------------------------------------------------------------------------------
STONE = {'Blue-gray': 'Slate', 'Brown-gray': 'Fieldstone', 'Brown': 'Brick', 'Sand': 'Sandstone', 'Snow': 'Snowy',
         'Water': 'Sunken', 'White': 'Marble', 'Yellow': 'Ochre'}
SIZE = {1: 'large', 2: 'big', 3: 'medium', 4: 'small'}
RU = f'{RUINS}/PNG/Assets_texture_shadow_dark'
for stone, label in STONE.items():
    for i in range(1, 6):
        im = Image.open(f'{RU}/{stone}_ruins{i}.png').convert('RGBA')
        key = 'ruin_' + stone.lower().replace('-', '') + f'_{i}'
        add(key, f'{label} ruin ({SIZE[i]})' if i < 5 else f'{label} rubble', 'Ruins', 'Outdoors', grade(im))

# ---- Ruined Temple -------------------------------------------------------------------------------
TP = f'{TEMPLE}/PNG'
names = {}


def temple_piece(im, where):
    w, h = im.size
    m = mix(im)
    if where == 'int':
        if m['skin'] > 0.06 and w < 18 and h > 16:
            return None, None  # a person standing on the sheet: no characters from this pack
        if w >= 70:
            return 'Winged gargoyle', 'Rituals'
        if m['red'] > 0.15 and h > w * 1.6:
            return 'Temple banner', 'Speeches & ceremony'
        if m['grey'] > 0.4 and w >= 28 and h < 30:
            return 'Stone blocks', 'Outdoors'
        if m['red'] + m['wood'] > 0.5 and m['grey'] < 0.2 and h < 36:
            return ('Temple chest' if 20 <= w and 14 <= h <= 30 and m['red'] > 0.2 else 'Clay urn'), ('Storage' if m['red'] > 0.2 and 20 <= w else 'Decor & plants')
        if w >= 20 and h >= 28:
            return 'Stone altar', 'Rituals'
        if m['gold'] > 0.25:
            return 'Gold treasure', 'Storage'
        if m['red'] + m['wood'] > 0.4 and 20 <= w and 14 <= h <= 30:
            return 'Temple chest', 'Storage'
        if m['red'] + m['wood'] > 0.4:
            return 'Clay urn', 'Decor & plants'
        if m['grey'] > 0.4 and h >= 20:
            return 'Stone blocks', 'Outdoors'
        if m['white'] > 0.12 or m['grey'] > 0.3:
            return 'Bones', 'Rituals'
        return 'Temple relic', 'Rituals'
    # Buildings and walls first: their ivy and flowers must not make them plants.
    if w >= 90 and h >= 80:
        return 'Ruined temple', 'Grounds & buildings'
    if w >= 80:
        return ('Overgrown pergola' if m['green'] > 0.12 else 'Fallen temple wall'), 'Outdoors'
    if m['green'] > 0.4 and m['grey'] < 0.15:
        if h >= 40:
            return 'Jungle tree', 'Outdoors'
        if m['red'] > 0.06:
            return 'Flowers', 'Outdoors'
        if w <= 12:
            return 'Seedling', 'Outdoors'
        if h >= 18 or w >= 18:
            return 'Bush', 'Outdoors'
        return 'Grass tuft', 'Outdoors'
    if h >= 60 and w >= 30:
        return 'Gargoyle statue', 'Rituals'
    if m['grey'] + m['white'] > 0.45:  # stone with a little grass at its foot
        return ('Broken pillar' if h > w * 1.4 else 'Temple rubble'), 'Outdoors'
    if m['green'] > 0.04 and (m['white'] > 0.08 or m['red'] > 0.05) and w < 40 and h < 40:
        return 'Flowers', 'Outdoors'
    if h >= 60 and w >= 30:
        return 'Gargoyle statue', 'Rituals'
    if h > w * 1.4:
        return 'Broken pillar', 'Outdoors'
    return 'Temple rubble', 'Outdoors'


# People drawn into the object sheets (no characters from these packs, however small).
FIGURES = {('rt_int', 250, 109)}

for sheet, where, prefix in (('Exterior_objects.png', 'ext', 'rt_ext'), ('Objects_interior.png', 'int', 'rt_int'), ('Trees_grass_alternative_fit.png', 'ext', 'rt_tree')):
    im = Image.open(f'{TP}/{sheet}').convert('RGBA')
    for (x0, y0, x1, y1) in components(im, gap=1):
        piece = im.crop((x0, y0, x1, y1))
        base, cat = temple_piece(piece, where)
        if (prefix, x0, y0) in FIGURES:
            base = None
        if base is None:
            continue
        add(f'{prefix}_{x0}_{y0}', numbered(names, base), 'Ruined Temple', cat, grade(piece))
# One still frame of each animated sheet: the chest shut, the lever up, the spikes raised, the blades crossed,
# the gate's lattice down. Boxes are (x, y, w, h) on the sheet.
for sheet, base, cat, box in (('Сhest.png', 'Temple chest', 'Storage', None), ('Lever.png', 'Wall lever', 'Secret base & security', None),
                              ('Spikes.png', 'Floor spikes', 'Secret base & security', (192, 0, 32, 64)),
                              ('blades_trap.png', 'Blade trap', 'Secret base & security', (0, 0, 64, 48)),
                              ('lattice.png', 'Iron lattice gate', 'Doors & windows', (0, 256, 32, 32))):
    im = Image.open(f'{TP}/{sheet}').convert('RGBA')
    if box is None:
        cols, rows = (2, 6) if sheet.endswith('hest.png') else (2, 8)
        box = (0, 0, im.width // cols, im.height // rows)
    x, y, w, h = box
    cell = im.crop((x, y, x + w, y + h))
    if sheet == 'blades_trap.png':  # the next frame's blade tips reach into this cell
        cell = largest_part(cell)
    cell = cell.crop(cell.getbbox())
    add('rt_' + base.lower().replace(' ', '_'), base, 'Ruined Temple', cat, grade(cell))
# Floor cracks and the ground and wall tiles: flat pieces.
for sheet, base in (('Decorative_cracks_exterior.png', 'Ground cracks'), ('Decorative_cracks_interior.png', 'Floor cracks')):
    im = Image.open(f'{TP}/{sheet}').convert('RGBA')
    for (x0, y0, x1, y1) in components(im, gap=2, min_area=12):
        if x1 - x0 > 64 or y1 - y0 > 64:
            continue
        add(f'rt_crack_{sheet[19:21]}_{x0}_{y0}', numbered(names, base), 'Ruined Temple', 'Terrain', grade(im.crop((x0, y0, x1, y1))), flat=True)
for sheet, base in (('Tiles_exterior.png', 'Temple ground tile'), ('Walls_floor.png', 'Temple wall and floor tile')):
    im = Image.open(f'{TP}/{sheet}').convert('RGBA')
    for y in range(0, im.height, 16):
        for x in range(0, im.width, 16):
            cell = im.crop((x, y, x + 16, y + 16))
            if cell.getbbox():
                key = f"rt_flat_{sheet[:5].lower()}_{x}_{y}"
                images[key] = grade(cell)
                items.append(dict(id=key, name=f'{base} {y // 16 + 1}.{x // 16 + 1}', pack='Ruined Temple', category='Terrain', w=1, h=1, blocking=False))

# ---- Write -----------------------------------------------------------------------------------------
atlas_json = json.load(open(f'{ATLAS}/atlas.json'))
atlas_img = Image.open(f'{ATLAS}/atlas.png').convert('RGBA')
frames = {k: atlas_img.crop((x, y, x + w, y + h)) for k, (x, y, w, h) in atlas_json['frames'].items()}
for k, im in images.items():
    frames[k] = im  # replaces earlier gh_/ruin_ frames (graded the old way)
density = dict(atlas_json.get('density', {}))
for k in images:
    density[k] = 16
W = atlas_img.width
placed = {}
x = y = rowh = 0
for k, im in sorted(frames.items(), key=lambda t: -t[1].size[1]):
    w, h = im.size
    if x + w > W:
        x, y, rowh = 0, y + rowh + 1, 0
    placed[k] = [x, y, w, h]
    x += w + 1
    rowh = max(rowh, h)
H = y + rowh
assert H <= 4096, H
out = Image.new('RGBA', (W, H))
for k, (x, y, w, h) in placed.items():
    out.paste(frames[k], (x, y))
os.makedirs(OUT, exist_ok=True)
out.save(f'{OUT}/atlas.png')
json.dump({**atlas_json, 'frames': placed, 'density': density}, open(f'{OUT}/atlas.json', 'w'))

coll = json.load(open(COLL))
ids = {i['id'] for i in items}
coll['items'] = [i for i in coll['items'] if i['id'] not in ids] + items
json.dump(coll, open(f'{OUT}/collection.json', 'w'), separators=(',', ':'))
from collections import Counter
print(out.size, len(items), Counter(i['pack'] for i in items))
