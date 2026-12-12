"""
Build the licensed art atlas (apps/web/public/licensed/atlas.png + atlas.json) from the purchased
or free-licensed packs. The packs and the atlas are NOT committed: their licenses forbid sharing
the files. The atlas lives in the private Supabase bucket `licensed-assets` and CI downloads it
(see scripts/licensed/README.md).

Usage: python3 build_atlas.py <packs dir> <out dir>
  <packs dir> holds: trees/ (craftpix top-down trees), crystals/ (craftpix crystals),
  guild/ (craftpix guild hall), hosp/ (Modern Hospital 2D Props Pack v1.0), lab/ (LandOfPixels
  laboratory tiles), cyber/ (dylestorm pixel cyberpunk interior), scifi/ (unchinth Sci-fi Facility
  Builder Pack 1 v2.0) and LabNPCs.png (the orange hazmat staff sheet)
"""
import json, os, sys
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
OUT = (17, 17, 26)
imgs = []

def crop(im):
    return im.crop(im.getbbox())

# Trees (dark-shadow variants, already pixel art at map scale).
T = f'{src}/trees/PNG/Assets_separately/Trees_texture_shadow_dark/'
for k, f in {'tree_pine_l': 'Christmas_tree1', 'tree_pine_m': 'Christmas_tree2', 'tree_pine_s': 'Christmas_tree3',
             'tree_leaf_l': 'Tree1', 'tree_leaf_m': 'Tree2', 'tree_leaf_s': 'Tree3',
             'tree_moss_l': 'Moss_tree1', 'tree_moss_m': 'Moss_tree2', 'tree_moss_s': 'Moss_tree3',
             **{f'deadwood_{i}': f'Broken_tree{i}' for i in range(1, 8)}}.items():
    imgs.append((k, crop(Image.open(T + f + '.png').convert('RGBA'))))

# Crystals: research specimens.
for c in ['Blue_crystal1', 'Blue_crystal2', 'Blue_crystal3', 'White_crystal1', 'White_crystal2', 'White_crystal3', 'Violet_crystal1', 'Violet_crystal2', 'Violet_crystal3']:
    imgs.append(('crystal_' + c.lower().replace('_crystal', '_'), crop(Image.open(f'{src}/crystals/PNG/Assets/{c}.png').convert('RGBA'))))

# Guild hall interior: dark wood library and archive furniture, vases.
g = Image.open(f'{src}/guild/PNG/Interior_objects.png').convert('RGBA')
GUILD = {'bookshelf_a': (536, 200, 628, 316), 'bookshelf_b': (664, 200, 756, 316), 'desk_books_a': (440, 452, 552, 520),
         'desk_books_b': (600, 452, 712, 520), 'table_a': (184, 470, 278, 516), 'table_b': (322, 460, 416, 506),
         'table_long': (554, 548, 666, 604), 'vase_a': (456, 616, 494, 684), 'vase_b': (534, 616, 570, 684),
         'vase_c': (592, 616, 630, 684), 'vase_d': (654, 616, 690, 684)}
for k, box in GUILD.items():
    x0, y0, x1, y1 = (v // 2 for v in box)  # boxes measured on the 2x preview
    imgs.append((k, crop(g.crop((x0, y0, x1, y1)))))

# Hospital props: high-resolution art reduced to map scale, quantised and outlined.
H = f'{src}/hosp/ModernHospital2DPropsPack_v1.0/Tiles/'
HOSP = {'hosp_ventilator': ('Equipment/hospital_equipment_ventilator_01.png', 15), 'hosp_ecg': ('Equipment/hospital_equipment_ecg_machine_01.png', 15),
        'hosp_ultrasound': ('Equipment/hospital_equipment_ultrasound_cart_01.png', 15), 'hosp_bp': ('Equipment/hospital_equipment_blood_pressure_stand_01.png', 12),
        'hosp_oxygen': ('Equipment/hospital_equipment_oxygen_tanks_pair_01.png', 14), 'hosp_xray': ('Equipment/hospital_equipment_xray_machine_01.png', 24),
        'hosp_centrifuge': ('Equipment/hospital_equipment_centrifuge_bench_01.png', 16), 'hosp_lamp': ('Equipment/hospital_equipment_lamp_surgical_01.png', 16),
        'hosp_iv': ('Furniture/hospital_furniture_iv_stand_01.png', 10), 'hosp_cabinet': ('Furniture/hospital_furniture_cabinet_medicine_01.png', 16),
        'hosp_cart': ('Furniture/hospital_furniture_cart_instrument_01.png', 15), 'hosp_curtain': ('Furniture/hospital_furniture_curtain_privacy_screen_01.png', 16),
        'hosp_vending': ('Decor/hospital_decor_vending_machine_blank_01.png', 22), 'hosp_water': ('Decor/hospital_decor_water_dispenser_column_01.png', 10),
        'hosp_locker': ('Decor/hospital_decor_locker_staff_narrow_01.png', 11), 'hosp_uv': ('Decor/hospital_decor_uv_sterilizer_cart_01.png', 15)}

def pixelize(path, tw):
    return pixelize_from(crop(Image.open(H + path).convert('RGBA')), tw)


def pixelize_from(im, tw):
    w, h = im.size
    th = max(1, round(h * tw / w))
    sm = im.resize((tw, th), Image.BOX)
    px = sm.load()
    for y in range(th):
        for x in range(tw):
            r, gg, b, a = px[x, y]
            px[x, y] = (r, gg, b, 255 if a > 110 else 0)
    q = sm.convert('RGB').quantize(colors=10, method=Image.Quantize.MEDIANCUT).convert('RGB').load()
    o_im = Image.new('RGBA', (tw + 2, th + 2))
    o = o_im.load()
    for y in range(th):
        for x in range(tw):
            if px[x, y][3]:
                o[x + 1, y + 1] = q[x, y] + (255,)
    W2, H2 = o_im.size
    marks = [(x, y) for y in range(H2) for x in range(W2) if not o[x, y][3] and any(0 <= x + dx < W2 and 0 <= y + dy < H2 and o[x + dx, y + dy][3] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
    for x, y in marks:
        o[x, y] = OUT + (255,)
    return o_im

for k, (p, tw) in HOSP.items():
    imgs.append((k, pixelize(p, tw)))

# ---- Pack 2 (2026-12-12): LandOfPixels laboratory (16px), dylestorm cyberpunk interior,
# unchinth Sci-fi Facility Builder, and the orange hazmat staff from LabNPCs.png.
L = Image.open(f'{src}/lab/tiles_laboratory_LandOfPixels/16px/tilesStuff.png').convert('RGBA')
for k, box in {'lab_core_blue': (45, 66, 131, 110), 'lab_core_red': (157, 66, 243, 110), 'lab_core_blue2': (157, 162, 243, 206),
               'lab_bench': (432, 128, 480, 144), 'lab_table': (432, 147, 481, 176), 'lab_server': (529, 144, 559, 192),
               'lab_screen_a': (417, 177, 463, 208), 'lab_screen_b': (529, 193, 575, 224), 'lab_screen_c': (529, 225, 575, 256),
               'lab_machine': (269, 212, 307, 254), 'lab_shelf': (426, 213, 480, 254), 'lab_terminal': (276, 112, 285, 151)}.items():
    imgs.append((k, crop(L.crop(box))))
imgs.append(('lab_tank', pixelize_from(crop(L.crop((493, 112, 515, 168))), 15)))

Cy = Image.open(f'{src}/cyber/pixel_cyberpunk_interior_free_1.0.1/pixel-cyberpunk-interior.png').convert('RGBA')
for k, box in {'cyber_terminal_cyan': (208, 65, 272, 93), 'cyber_terminal_orange': (208, 98, 272, 126), 'cyber_fridge_a': (226, 170, 254, 216),
               'cyber_fridge_b': (258, 170, 286, 218), 'cyber_bed': (204, 294, 245, 342), 'cyber_desk': (387, 162, 446, 191)}.items():
    imgs.append((k, crop(Cy.crop(box))))

SF = f'{src}/scifi/Scifi_Facility_Buider_Pack_1_ver 2.0/Props/'
for k, (f, tw) in {'sf_crates_a': ('Small Props/plastic_crate_g2.png', 16), 'sf_crates_b': ('Small Props/plastic_crate_g5.png', 11),
                   'sf_shelf_a': ('Furniture/shelf_filled_v1.png', 30), 'sf_shelf_b': ('Furniture/shelf_filled_v2.png', 30),
                   'sf_ebox': ('Utility/Electrical Box/electrical_box_closed.png', 14)}.items():
    imgs.append((k, pixelize_from(crop(Image.open(SF + f).convert('RGBA')), tw)))

# Orange hazmat staff: 4 facings (down, left, right, up) x 3 walk frames, 24x36 each.
N = Image.open(f'{src}/LabNPCs.png').convert('RGBA')
for r, (y0, y1) in enumerate([(13, 47), (61, 95), (109, 143), (158, 191)]):
    for c, x0 in enumerate([206, 239, 271]):
        imgs.append((f'hazmat_{r}_{c}', N.crop((x0 - 3, y0, x0 + 21, y1 + 1))))

# Shelf-pack into one atlas.
W = 512
frames = {}
x = y = rowh = 0
for k, im in sorted(imgs, key=lambda t: -t[1].size[1]):
    w, h = im.size
    if x + w > W:
        x, y, rowh = 0, y + rowh + 1, 0
    frames[k] = [x, y, w, h]
    x += w + 1
    rowh = max(rowh, h)
atlas = Image.new('RGBA', (W, y + rowh))
d = dict(imgs)
for k, (x, y, w, h) in frames.items():
    atlas.paste(d[k], (x, y))
os.makedirs(out, exist_ok=True)
atlas.save(f'{out}/atlas.png')
json.dump({'version': 1, 'frames': frames}, open(f'{out}/atlas.json', 'w'))
print(atlas.size, len(frames))
