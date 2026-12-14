"""
Build the licensed art atlas (apps/web/public/licensed/atlas.png + atlas.json) from the purchased
or free-licensed packs. The packs and the atlas are NOT committed: their licenses forbid sharing
the files. The atlas lives in the private Supabase bucket `licensed-assets` and CI downloads it
(see scripts/licensed/README.md).

Usage: python3 build_atlas.py <packs dir> <out dir> [<current atlas dir>]
  Packs missing from <packs dir> are skipped; if a current atlas dir is given, their frames are
  copied over from it unchanged, so a rebuild never loses art.

The map shows art-pack pieces at 32 px per tile. Packs drawn on a 16 px grid are doubled by the
app; the high-resolution hospital and sci-fi props are reduced straight to 32 px per tile here.
atlas.json records each frame's density (16 or 32 px per tile) so the app scales it right.
Every frame gets the facility grade (grade.py) except characters and vehicles.

  <packs dir> holds: trees/ (craftpix top-down trees), crystals/ (craftpix crystals),
  guild/ (craftpix guild hall), hosp/ (Modern Hospital 2D Props Pack v1.0), lab/ (LandOfPixels
  laboratory tiles), cyber/ (dylestorm pixel cyberpunk interior), scifi/ (unchinth Sci-fi Facility
  Builder Pack 1 v2.0), LabNPCs.png (the orange hazmat staff sheet), shelter/ (0-mem0ry Post Apoc
  Shelter), mansion/ (0-mem0ry Fancy Mansion furniture), basic/ (Cainos Pixel Art Top Down Basic)
  charpack/ (Anokolisa World Build Character Pack 0.2: the people, see characters.py) and ruins/ (craftpix
  Free Top-Down Ruins)
"""
import json, os, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from grade import grade, skip as no_grade

src, out = sys.argv[1], sys.argv[2]
old = sys.argv[3] if len(sys.argv) > 3 else None
OUT = (17, 17, 26)
imgs = []
density = {}
# Reduced props are built at twice their old map-scale width: 32 px per tile.
R = 2

def have(path):
    ok = os.path.exists(path)
    if not ok:
        print('missing, skipped:', path)
    return ok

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
    imgs.append((k, pixelize(p, tw * R)))
    density[k] = 32

# ---- Pack 2 (2026-12-12): LandOfPixels laboratory (16px), dylestorm cyberpunk interior,
# unchinth Sci-fi Facility Builder, and the orange hazmat staff from LabNPCs.png.
L = Image.open(f'{src}/lab/tiles_laboratory_LandOfPixels/16px/tilesStuff.png').convert('RGBA')
for k, box in {'lab_core_blue': (45, 66, 131, 110), 'lab_core_red': (157, 66, 243, 110), 'lab_core_blue2': (157, 162, 243, 206),
               'lab_bench': (432, 128, 480, 144), 'lab_table': (432, 147, 481, 176), 'lab_server': (529, 144, 559, 192),
               'lab_screen_a': (417, 177, 463, 208), 'lab_screen_b': (529, 193, 575, 224), 'lab_screen_c': (529, 225, 575, 256),
               'lab_machine': (269, 212, 307, 254), 'lab_shelf': (426, 213, 480, 254), 'lab_terminal': (276, 112, 285, 151)}.items():
    imgs.append((k, crop(L.crop(box))))
imgs.append(('lab_tank', pixelize_from(crop(L.crop((493, 112, 515, 168))), 15 * R)))
density['lab_tank'] = 32

Cy = Image.open(f'{src}/cyber/pixel_cyberpunk_interior_free_1.0.1/pixel-cyberpunk-interior.png').convert('RGBA')
for k, box in {'cyber_terminal_cyan': (208, 65, 272, 93), 'cyber_terminal_orange': (208, 98, 272, 126), 'cyber_fridge_a': (226, 170, 254, 216),
               'cyber_fridge_b': (258, 170, 286, 218), 'cyber_bed': (204, 294, 245, 342), 'cyber_desk': (387, 162, 446, 191),
               # Library audit (2026-12-12): the rest of the front-facing pieces.
               'cyber_wallterm_blue': (198, 3, 218, 29), 'cyber_wallterm_orange': (230, 3, 250, 29), 'cyber_fan_console': (260, 5, 317, 30),
               'cyber_neon_a': (584, 4, 662, 29), 'cyber_neon_b': (584, 35, 662, 60), 'cyber_neon_c': (585, 67, 663, 92), 'cyber_info_panel': (353, 38, 383, 60),
               'cyber_chair_red': (323, 64, 348, 94), 'cyber_chair_blue': (355, 64, 381, 94), 'cyber_poster': (611, 97, 637, 127),
               'cyber_server_a': (322, 228, 350, 256), 'cyber_server_b': (354, 226, 382, 256), 'cyber_tv_blue': (392, 237, 438, 273), 'cyber_tv_pink': (456, 237, 502, 273),
               'cyber_beanbag_blue': (264, 300, 310, 335), 'cyber_beanbag_orange': (330, 300, 376, 335)}.items():
    imgs.append((k, crop(Cy.crop(box))))
for k, box in {'lab_green_screen_a': (370, 36, 399, 53), 'lab_green_screen_b': (400, 36, 422, 53), 'lab_vault_door': (333, 116, 371, 158),
               'lab_lamp_post': (419, 131, 429, 176), 'lab_button_green': (402, 226, 413, 237), 'lab_button_red': (402, 242, 413, 253)}.items():
    imgs.append((k, crop(L.crop(box))))

SF = f'{src}/scifi/Scifi_Facility_Buider_Pack_1_ver 2.0/Props/'
for k, (f, tw) in {'sf_crates_a': ('Small Props/plastic_crate_g2.png', 16), 'sf_crates_b': ('Small Props/plastic_crate_g5.png', 11),
                   'sf_shelf_a': ('Furniture/shelf_filled_v1.png', 30), 'sf_shelf_b': ('Furniture/shelf_filled_v2.png', 30),
                   'sf_ebox': ('Utility/Electrical Box/electrical_box_closed.png', 14)}.items():
    imgs.append((k, pixelize_from(crop(Image.open(SF + f).convert('RGBA')), tw * R)))
    density[k] = 32

# Orange hazmat staff: 4 rows (back, left, right, front with the face shield) x 3 walk frames, 24x36
# each. The app maps them onto its down/left/right/up facings (hazmatSheet in isoCharacters.ts).
if have(f'{src}/LabNPCs.png'):
    N = Image.open(f'{src}/LabNPCs.png').convert('RGBA')
    for r, (y0, y1) in enumerate([(13, 47), (61, 95), (109, 143), (158, 191)]):
        for c, x0 in enumerate([206, 239, 271]):
            imgs.append((f'hazmat_{r}_{c}', N.crop((x0 - 3, y0, x0 + 21, y1 + 1))))

# ---- Pack 3 (2026-12-12): 0-mem0ry Post Apoc Shelter (16px grid), 0-mem0ry Fancy Mansion
# furniture, Cainos Pixel Art Top Down Basic (stone ritual pieces).
SHP = f'{src}/shelter/Post Apoc Shelter - Asset Pack/Post Apoc - Shelter 16x16 Grid/Shelter_Furniture_16x16.png'
if have(SHP):
    SH = Image.open(SHP).convert('RGBA')
    for k, box in {'sh_chairs': (64, 7, 112, 43), 'sh_supply_shelf': (193, 4, 239, 72), 'sh_water_shelf': (240, 1, 272, 88), 'sh_bunk': (482, 5, 510, 95),
                   'sh_firstaid_red': (34, 65, 46, 94), 'sh_firstaid_green': (50, 65, 62, 94), 'sh_metal_shelf': (161, 81, 207, 136), 'sh_bunk_double': (485, 101, 539, 174),
                   'sh_gas': (32, 151, 112, 191), 'sh_box': (295, 160, 313, 191), 'sh_locker_a': (150, 198, 170, 254), 'sh_locker_b': (182, 198, 202, 254),
                   'sh_locker_open': (276, 197, 304, 255), 'sh_cot_a': (418, 196, 446, 255), 'sh_cot_b': (450, 196, 478, 255), 'sh_ammo_a': (309, 201, 333, 223),
                   'sh_ammo_b': (340, 201, 364, 223), 'sh_trunk': (369, 205, 399, 223), 'sh_case': (337, 233, 367, 255), 'sh_footlocker': (369, 256, 399, 287),
                   'sh_army_cot': (421, 261, 475, 296), 'sh_mil_chest_a': (257, 264, 287, 287), 'sh_mil_chest_b': (289, 268, 319, 289), 'sh_generator': (64, 288, 96, 311),
                   'sh_toxic': (162, 308, 191, 334), 'sh_board': (40, 320, 72, 348), 'sh_sign_radiation': (226, 322, 253, 349), 'sh_sign_map': (354, 325, 382, 347),
                   'sh_barrel_rust': (7, 354, 25, 383), 'sh_barrel_green': (71, 354, 89, 383), 'sh_barrel_red': (199, 354, 217, 383), 'sh_barrel_grey': (295, 354, 313, 383),
                   'sh_sign_toxic': (417, 353, 447, 383), 'sh_sign_warning': (484, 326, 509, 348)}.items():
        imgs.append((k, crop(SH.crop(box))))
MA = Image.open(f'{src}/mansion/FancyMansion_Furniture/fancy_mansion_furnitureset.png').convert('RGBA')
for k, box in {'mn_wingchair': (97, 22, 127, 64), 'mn_desk': (196, 20, 252, 62), 'mn_desk_b': (260, 20, 316, 62), 'mn_armchair': (129, 32, 159, 64),
               'mn_portrait_a': (260, 65, 284, 96), 'mn_portrait_b': (292, 65, 316, 96), 'mn_painting': (225, 68, 255, 92), 'mn_candelabra': (70, 72, 90, 96),
               'mn_sofa_red': (1, 181, 63, 224), 'mn_sofa_wood': (65, 192, 127, 224), 'mn_bookcase': (4, 252, 44, 320), 'mn_bookcase_glass': (164, 259, 204, 320),
               'mn_chaise': (387, 266, 413, 319), 'mn_clock': (6, 327, 26, 383), 'mn_throne': (387, 335, 413, 383), 'mn_fireplace': (195, 343, 237, 383),
               'mn_fireplace_lit': (259, 343, 301, 383), 'mn_globe': (35, 347, 61, 383), 'mn_side_a': (102, 359, 122, 383), 'mn_side_b': (134, 359, 154, 383),
               'mn_canopy': (224, 388, 288, 441), 'mn_rug': (289, 391, 351, 473), 'mn_bed_double': (3, 403, 61, 480), 'mn_bed': (67, 405, 125, 480)}.items():
    imgs.append((k, crop(MA.crop(box))))
BA = Image.open(f'{src}/basic/Texture/TX Props.png').convert('RGBA')
for k, box in {'st_runestone': (227, 9, 253, 61), 'st_crate': (160, 18, 192, 64), 'st_bench': (292, 19, 348, 60), 'st_statue': (445, 20, 482, 93),
               'st_chest': (96, 30, 128, 61), 'st_sarcophagus': (288, 87, 352, 123), 'st_runestone_tall': (227, 91, 253, 157), 'st_barrel': (162, 153, 190, 189),
               'st_pillar': (352, 174, 384, 251), 'st_runestone_small': (227, 183, 253, 221), 'st_pillar_broken': (416, 194, 448, 251), 'st_urn': (165, 217, 186, 251),
               'st_circle': (353, 269, 447, 341), 'st_circle_ruin': (420, 359, 475, 408)}.items():
    imgs.append((k, crop(BA.crop(box))))

# ---- Pack 4 (2026-12-12): 0-mem0ry Professional Kitchen (16px, native size) and MinZiin
# TopDown Vehicles (CC BY 4.0: credit "@MinZiin_" in the game's credits). Vehicles keep two views:
# the side (facing right, flip for left) and the front.
KI = Image.open(f'{src}/kitchen/professional_kitchen/professional_kitchen.png').convert('RGBA')
for k, box in {'kt_espresso': (288, 1, 320, 30), 'kt_microwave': (322, 1, 350, 27), 'kt_microwave_dark': (354, 1, 382, 27),
               'kt_toaster_oven': (386, 1, 414, 30), 'kt_oven_small': (418, 1, 446, 27), 'kt_utensils': (257, 34, 288, 55),
               'kt_pan_rack': (289, 34, 336, 57), 'kt_hood': (337, 32, 384, 64), 'kt_knife_rack': (449, 96, 480, 112),
               'kt_fryer': (1, 68, 32, 112), 'kt_fryer_b': (33, 69, 64, 112), 'kt_blender': (145, 65, 160, 96), 'kt_mixer': (165, 72, 187, 96),
               'kt_dishwasher': (225, 82, 256, 160), 'kt_oven_tall': (289, 92, 320, 160), 'kt_combi': (166, 101, 191, 159),
               'kt_sink_double': (1, 115, 48, 160), 'kt_sink': (49, 115, 80, 160), 'kt_handsink': (198, 114, 223, 159), 'kt_sink_counter': (81, 120, 128, 160),
               'kt_flattop': (257, 164, 304, 208), 'kt_charbroiler': (305, 164, 336, 208), 'kt_stove': (66, 168, 95, 208), 'kt_stove_gas': (98, 168, 127, 208),
               'kt_range': (130, 168, 159, 208), 'kt_range_gas': (162, 168, 191, 208), 'kt_counter': (1, 232, 48, 272), 'kt_counter_b': (161, 232, 208, 272),
               'kt_counter_short': (49, 232, 80, 272), 'kt_fridge_tall': (300, 277, 319, 350), 'kt_fridge_double': (3, 288, 46, 349),
               'kt_fridge_glass': (99, 288, 142, 352), 'kt_fridge_stocked': (196, 288, 239, 352), 'kt_freezer': (243, 288, 286, 349),
               'kt_shelf': (2, 368, 47, 429), 'kt_shelf_b': (49, 368, 80, 429), 'kt_pantry': (208, 443, 255, 509), 'kt_prep_veg': (1, 466, 48, 512),
               'kt_prep_tomato': (81, 468, 112, 512), 'kt_prep_dishes': (145, 465, 176, 512), 'kt_condiments': (273, 464, 320, 511),
               'kt_grill_burger': (321, 468, 368, 512), 'kt_grill_sausage': (369, 470, 416, 512), 'kt_bakery': (273, 520, 320, 576),
               'kt_plates': (1, 529, 32, 576), 'kt_salad': (353, 531, 400, 576), 'kt_pots': (209, 538, 256, 576)}.items():
    imgs.append((k, crop(KI.crop(box))))
V = f'{src}/vehicles'
if have(V):
    def car_views(path):
        im = Image.open(path).convert('RGBA')
        c = im.width // 3
        return crop(im.crop((0, 0, c, c))), crop(im.crop((2 * c, 0, 3 * c, c)))
    for k, f in {'van_black': 'VAN TOP DOWN/Black/Black_VAN_CLEAN_8D_000-sheet.png', 'suv_black': 'SUV TOPDOWN/Black/Black_SUV_CLEAN_8D_000-sheet.png',
                 'limo_black': 'LIMO TOPDOWN/Black/LIMO_CLEAN_8D0000-sheet.png', 'sedan_black': 'SEDAN TOPDOWN/Black/Black_SEDAN_CLEAN_8D_000-sheet.png',
                 'luxury_black': 'LUXURY TOPDOWN/Black/Black_LUXURY_CLEAN_8D_000-sheet.png', 'jeep_green': 'JEEP TOP DOWN/Green/Green_JEEP_CLEAN_8D_000-sheet.png',
                 'jeep_black': 'JEEP TOP DOWN/Black/Black_JEEP_CLEAN_8D_000-sheet.png', 'ambulance': 'AMBULANCE TOPDOWN/ALL DIRECTION/AMBULANCE_CLEAN_8D0000-sheet.png',
                 'police': 'POLICE TOPDOWN/ALL DIRECTION/POLICE_CLEAN_8D0000-sheet.png', 'boxtruck_white': 'BOX TRUCK TOPDOWN/White/White_BOXTRUCK_CLEAN_8D_000-sheet.png',
                 'truck_green': 'MEDIUM TRUCK TOPDOWN/Green/Green_MEDIUMTRUCK_CLEAN_8D_000-sheet.png', 'bus_white': 'BUS TOPDOWN/White/White_BUS_CLEAN_8D_000-sheet.png',
                 'pickup_white': 'PICKUP TOPDOWN/White/White_PICKUP_CLEAN_8D_000-sheet.png', 'minivan_white': 'MINIVAN TOPDOWN/White/White_MINIVAN_CLEAN_8D_000-sheet.png',
                 'sedan_white': 'SEDAN TOPDOWN/White/White_SEDAN_CLEAN_8D_000-sheet.png', 'sedan_brown': 'SEDAN TOPDOWN/Brown/Brown_SEDAN_CLEAN_8D_000-sheet.png',
                 'civic_blue': 'CIVIC TOPDOWN/Blue/Blue_CIVIC_CLEAN_8D_000-sheet.png', 'hatch_green': 'HATCHBACK TOPDOWN/Green/Green_HatchBack_CLEAN_8D_000-sheet.png',
                 'wagon_red': 'WAGON TOPDOWN/Red/Red_WAGON_CLEAN_8D_000-sheet.png'}.items():
        side, front = car_views(f'{V}/{f}')
        imgs.append((f'veh_{k}', side))
        imgs.append((f'veh_{k}_front', front))
    for k, f in {'wreck_jeep': 'Wreckage/Abandoned/Jeep/Black/Black_JEEP_Wreck_000.png', 'wreck_suv': 'Wreckage/Abandoned/SUV/Black/Black_SUV_Wreck_000.png'}.items():
        imgs.append((f'veh_{k}', crop(Image.open(f'{V}/{f}').convert('RGBA'))))

# ---- Pack 5 (2026-12-12): Anokolisa World Build environment pack 0.4 (drawn at 32 px per tile):
# windows, doorways, plants, chairs, tables, storage, kitchen, bath, beds, mirrors, curtains,
# paintings, rugs (cream and wood colourways), forest plants and rocks, and trees.
WB = f'{src}/world/World Build - Environment Pack - 0.4/Assets'
if os.path.isdir(WB):
    boxes = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'world_build_crops.json')))
    sheets = {'props_white': 'Buildings/White/Props.png', 'props_wood': 'Buildings/Light Woody/Props.png', 'forest': 'Environment/Props/Props_Forest.png', 'trees': 'Environment/Trees/Tree_01.png'}
    for sheet, items in boxes.items():
        im = Image.open(f'{WB}/{sheets[sheet]}').convert('RGBA')
        for k, box in items:
            imgs.append((k, crop(im.crop(tuple(box)))))
            density[k] = 32

# ---- Pack 6 (2026-12-12): Anokolisa World Build Character Pack 0.2 (Body_A): everyone on the map
# (body sheets by build and skin tone, hair and facial hair in marker greys, the hazmat staff).
# See characters.py.
CB = f'{src}/charpack/Character/Body_A'
if os.path.isdir(CB):
    from characters import build as build_characters
    for k, im in build_characters(CB):
        imgs.append((k, im))
        density[k] = 32

# ---- Pack 7 (2026-12-13): craftpix Free Top-Down Ruins (ruins/) and the rest of the craftpix guild hall
# (guild/): its furniture, curios, dragon bones, the hall's facade and sign. None of either pack's
# characters (citizens, fighters, mages, readers, mannequins). See EXTRA_GUILD and ruin names in catalog.ts.
RU = f'{src}/ruins/PNG/Assets_texture_shadow_dark'
if os.path.isdir(RU):
    for f in sorted(os.listdir(RU)):
        if f.endswith('.png'):
            k = 'ruin_' + f[:-4].lower().replace('-', '').replace('_ruins', '_')
            imgs.append((k, crop(Image.open(f'{RU}/{f}').convert('RGBA'))))
EXTRA_GUILD = {
    'Interior_objects': {'gh_books': (1, 17, 31, 31), 'gh_ritual_circle': (57, 11, 121, 58), 'gh_dragon_skull_a': (127, 9, 161, 46),
                         'gh_dragon_skull_b': (159, 0, 193, 37), 'gh_dragon_skeleton': (191, 1, 334, 89), 'gh_skull_a': (137, 56, 163, 83),
                         'gh_skull_b': (179, 68, 205, 95), 'gh_cabinet': (10, 113, 59, 159), 'gh_curio_a': (74, 99, 123, 159),
                         'gh_curio_b': (134, 99, 183, 159), 'gh_shelf_empty': (203, 99, 251, 159), 'gh_board': (2, 168, 45, 219),
                         'gh_board_map_a': (50, 168, 93, 219), 'gh_board_map_b': (98, 168, 141, 219), 'gh_rack': (248, 175, 295, 222),
                         'gh_armour_shelf': (312, 169, 361, 222), 'gh_rug': (6, 227, 73, 298), 'gh_bench': (91, 271, 140, 296),
                         'gh_table_scroll': (155, 269, 204, 296), 'gh_weapon_rack': (0, 308, 49, 352), 'gh_railing': (64, 306, 113, 333),
                         'gh_corner_bench': (121, 310, 175, 353), 'gh_banner': (177, 308, 224, 352), 'gh_vase_small': (361, 323, 376, 345),
                         'gh_chair_a': (64, 350, 78, 374), 'gh_chair_b': (160, 356, 174, 379), 'gh_chest_a': (244, 356, 269, 378),
                         'gh_chest_b': (275, 358, 300, 380)},
    'Exterior': {'gh_hall': (7, 32, 153, 144), 'gh_sign': (171, 63, 245, 91), 'gh_flag': (176, 100, 191, 132)},
}
def largest_part(im):
    """Only the biggest connected shape in a crop (the skeleton's box takes in two small skulls)."""
    px = im.load()
    W_, H_ = im.size
    seen, best = set(), set()
    for sy in range(H_):
        for sx in range(W_):
            if px[sx, sy][3] and (sx, sy) not in seen:
                part, stack = set(), [(sx, sy)]
                seen.add((sx, sy))
                while stack:
                    x_, y_ = stack.pop()
                    part.add((x_, y_))
                    for dx in (-1, 0, 1):
                        for dy in (-1, 0, 1):
                            n_ = (x_ + dx, y_ + dy)
                            if 0 <= n_[0] < W_ and 0 <= n_[1] < H_ and n_ not in seen and px[n_][3]:
                                seen.add(n_)
                                stack.append(n_)
                if len(part) > len(best):
                    best = part
    out = Image.new('RGBA', im.size)
    for q in best:
        out.putpixel(q, px[q])
    return crop(out)

if os.path.isfile(f'{src}/guild/PNG/Exterior.png'):
    for sheet, boxes in EXTRA_GUILD.items():
        gs = Image.open(f'{src}/guild/PNG/{sheet}.png').convert('RGBA')
        for k, box in boxes.items():
            part = crop(gs.crop(box))
            imgs.append((k, largest_part(part) if k == 'gh_dragon_skeleton' else part))

# Frames from packs not given this time: carried over from the current atlas.
carried = set()
if old:
    prev = json.load(open(f'{old}/atlas.json'))
    pimg = Image.open(f'{old}/atlas.png').convert('RGBA')
    have_k = {k for k, _ in imgs}
    for k, (x0, y0, w0, h0) in prev['frames'].items():
        if k not in have_k:
            imgs.append((k, pimg.crop((x0, y0, x0 + w0, y0 + h0))))
            if prev.get('graded'):
                carried.add(k)
            if k in prev.get('density', {}):
                density[k] = prev['density'][k]

# The facility grade (scripts/licensed/grade.py) on every frame not already graded.
imgs = [(k, im if (no_grade(k) or k in carried) else grade(im)) for k, im in imgs]

# Shelf-pack into one atlas.
W = 1344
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
json.dump({'version': 2, 'frames': frames, 'density': density, 'graded': True}, open(f'{out}/atlas.json', 'w'))
print(atlas.size, len(frames))
