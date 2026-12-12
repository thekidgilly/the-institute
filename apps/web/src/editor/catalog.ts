/**
 * The map editor's library: every piece that can be placed, grouped the way the Director thinks
 * about the facility (command and monitors, office, seating, lab, medical, secret base, speeches
 * and ceremony, rituals, storage, decor, lighting, outdoors). Painted pieces work everywhere; the
 * licensed pieces (atlas sprites) appear when this build has the licensed art.
 *
 * Sizes are in map tiles (16 px). A 32x32 asset covers 2x2 tiles.
 */
import type { FacilityObjectType } from '@institute/shared';
import { hasLicensed, sprite } from '../game/licensed';

export type CatalogCategory =
  | 'Command & monitors'
  | 'Office'
  | 'Seating'
  | 'Lab equipment'
  | 'Medical'
  | 'Secret base & security'
  | 'Speeches & ceremony'
  | 'Rituals'
  | 'Storage'
  | 'Decor & plants'
  | 'Lighting'
  | 'Outdoors'
  | 'Beds'
  | 'Living room'
  | 'Grounds & buildings'
  | 'Kitchen'
  | 'Vehicles';

export const CATEGORIES: CatalogCategory[] = [
  'Command & monitors',
  'Office',
  'Seating',
  'Lab equipment',
  'Medical',
  'Secret base & security',
  'Speeches & ceremony',
  'Rituals',
  'Storage',
  'Decor & plants',
  'Lighting',
  'Kitchen',
  'Outdoors',
  'Beds',
  'Living room',
  'Grounds & buildings',
  'Vehicles',
];

export interface CatalogItem {
  id: string;
  name: string;
  category: CatalogCategory;
  type: FacilityObjectType;
  w: number;
  h: number;
  variant?: number;
  /** Licensed atlas frame ('prop' items). */
  sprite?: string;
  /** Licensed art (only in builds that have the atlas). */
  licensed?: boolean;
  tags?: string;
}

const P = (id: string, name: string, category: CatalogCategory, type: FacilityObjectType, w: number, h: number, variant?: number, tags?: string): CatalogItem => ({ id, name, category, type, w, h, variant, tags });
const L = (frame: string, name: string, category: CatalogCategory, w: number, h: number, tags?: string): CatalogItem => ({ id: `lic-${frame}`, name, category, type: 'prop', w, h, sprite: frame, licensed: true, tags });

const PAINTED: CatalogItem[] = [
  // Command and monitors
  P('monitor-wall', 'Monitor wall', 'Command & monitors', 'monitor-wall', 9, 1),
  P('crt-bank', 'CRT surveillance bank', 'Command & monitors', 'crt-bank', 4, 1),
  P('crt-bank-s', 'CRT bank (small)', 'Command & monitors', 'crt-bank', 3, 1),
  P('console', 'Control console', 'Command & monitors', 'console', 4, 1),
  P('command-dais', 'Command dais', 'Command & monitors', 'command-dais', 6, 3),
  P('map-table', 'Tactical map table', 'Command & monitors', 'map-table', 4, 2),
  P('security-desk', 'Security desk', 'Command & monitors', 'security-desk', 5, 2),
  P('reel-computer', 'Reel-to-reel computer', 'Command & monitors', 'reel-computer', 1, 4),
  P('server-rack', 'Server rack', 'Command & monitors', 'server-rack', 2, 1),
  P('radar-console', 'Radar console', 'Command & monitors', 'radar-console', 2, 1),
  P('screen', 'Projection screen', 'Command & monitors', 'screen', 8, 1),
  // Office
  P('desk', 'Desk', 'Office', 'desk', 3, 1),
  P('monitor-desk', 'Desk with two monitors', 'Office', 'monitor-desk', 2, 1),
  P('workstation', 'Workstation', 'Office', 'workstation', 2, 1),
  P('filing-cabinet', 'Filing cabinets', 'Office', 'filing-cabinet', 3, 1),
  P('printer', 'Printer', 'Office', 'printer', 1, 1),
  P('whiteboard', 'Whiteboard', 'Office', 'whiteboard', 2, 1),
  P('table', 'Meeting table', 'Office', 'table', 3, 2),
  P('interview-table', 'Interview table', 'Office', 'interview-table', 4, 2),
  P('water-cooler', 'Water cooler', 'Office', 'water-cooler', 1, 1),
  P('globe', 'Globe', 'Office', 'globe', 1, 1),
  // Seating
  P('office-chair', 'Office chair', 'Seating', 'office-chair', 1, 1),
  P('chair', 'Chair', 'Seating', 'chair', 1, 1),
  P('gaming-chair', 'Director chair', 'Seating', 'gaming-chair', 1, 1),
  P('armchair', 'Armchair', 'Seating', 'armchair', 1, 1),
  P('sofa', 'Sofa', 'Seating', 'sofa', 3, 1),
  P('sectional', 'Sectional sofa', 'Seating', 'sectional', 5, 3),
  P('seat-row', 'Row of seats', 'Seating', 'seat-row', 8, 1),
  P('bench', 'Bench', 'Seating', 'bench', 3, 1),
  // Lab
  P('lab-bench', 'Lab bench', 'Lab equipment', 'lab-bench', 3, 1),
  P('fume-hood', 'Fume hood', 'Lab equipment', 'fume-hood', 2, 1),
  P('specimen-tank', 'Specimen tank', 'Lab equipment', 'specimen-tank', 1, 1),
  P('sim-pod', 'Simulation pod', 'Lab equipment', 'sim-pod', 2, 2),
  P('memory-chair', 'Memory chair', 'Lab equipment', 'memory-chair', 1, 2),
  P('equipment-rack', 'Equipment rack', 'Lab equipment', 'equipment-rack', 1, 1),
  // Medical
  P('medical-bed', 'Medical bed', 'Medical', 'medical-bed', 1, 2),
  P('medical-cart', 'Medical cart', 'Medical', 'medical-cart', 1, 1),
  P('cot', 'Cot', 'Medical', 'cot', 1, 2),
  // Secret base
  P('weapon-locker', 'Weapon locker', 'Secret base & security', 'weapon-locker', 2, 1),
  P('ammo-crate', 'Ammo crate', 'Secret base & security', 'ammo-crate', 1, 1),
  P('sandbags', 'Sandbags', 'Secret base & security', 'sandbags', 2, 1),
  P('barrier', 'Hazard barrier', 'Secret base & security', 'barrier', 2, 1),
  P('metal-detector', 'Metal detector', 'Secret base & security', 'metal-detector', 3, 1),
  P('crate', 'Supply crate', 'Secret base & security', 'crate', 2, 2),
  P('radio', 'Field radio', 'Secret base & security', 'radio', 1, 1),
  P('locker', 'Lockers', 'Secret base & security', 'locker', 3, 1),
  // Speeches and ceremony
  P('lectern', 'Lectern with microphone', 'Speeches & ceremony', 'lectern', 1, 1),
  P('podium', 'Podium', 'Speeches & ceremony', 'podium', 2, 1),
  P('mic-stand', 'Microphone stand', 'Speeches & ceremony', 'mic-stand', 1, 1),
  P('flag-stand', 'Institute flag', 'Speeches & ceremony', 'flag-stand', 1, 1),
  P('stage', 'Stage', 'Speeches & ceremony', 'stage', 8, 3),
  P('spotlight', 'Stage spotlight', 'Speeches & ceremony', 'spotlight', 1, 1),
  // Rituals
  P('altar', 'Altar', 'Rituals', 'altar', 3, 2),
  P('ritual-circle', 'Ritual circle', 'Rituals', 'ritual-circle', 5, 5),
  P('candelabra', 'Candelabra', 'Rituals', 'candelabra', 1, 1),
  P('eye-banner', 'All-seeing eye banner', 'Rituals', 'eye-banner', 1, 1),
  P('obelisk', 'Obelisk', 'Rituals', 'obelisk', 1, 1),
  P('brazier', 'Brazier', 'Rituals', 'brazier', 1, 1),
  P('hooded-statue', 'Hooded statue', 'Rituals', 'hooded-statue', 1, 1),
  // Storage
  P('shelf', 'Shelf', 'Storage', 'shelf', 2, 1),
  P('cabinet', 'Cabinet', 'Storage', 'cabinet', 1, 1),
  P('boxes', 'Boxes', 'Storage', 'boxes', 1, 1),
  P('wardrobe', 'Wardrobe', 'Storage', 'wardrobe', 2, 1),
  P('bookshelf', 'Bookshelf', 'Storage', 'bookshelf', 3, 1),
  P('bin', 'Bin', 'Storage', 'bin', 1, 1),
  // Decor
  P('plant', 'Plant', 'Decor & plants', 'plant', 1, 1),
  P('rug', 'Rug', 'Decor & plants', 'rug', 4, 3),
  P('fireplace', 'Fireplace', 'Decor & plants', 'fireplace', 3, 1),
  P('side-table', 'Side table', 'Decor & plants', 'side-table', 1, 1),
  P('coffee-table', 'Coffee table', 'Decor & plants', 'coffee-table', 3, 2),
  P('mini-bar', 'Mini bar', 'Decor & plants', 'mini-bar', 3, 1),
  P('vending', 'Vending machine', 'Decor & plants', 'vending', 2, 1),
  P('bed', 'Bed', 'Decor & plants', 'bed', 2, 3),
  P('bunk', 'Bunk', 'Decor & plants', 'bunk', 1, 2),
  // Lighting
  P('light-panel', 'Ceiling light', 'Lighting', 'light-panel', 1, 1),
  P('floor-lamp', 'Floor lamp', 'Lighting', 'floor-lamp', 1, 1),
  P('spotlight-l', 'Spotlight', 'Lighting', 'spotlight', 1, 1),
  P('candelabra-l', 'Candelabra', 'Lighting', 'candelabra', 1, 1),
  P('brazier-l', 'Brazier', 'Lighting', 'brazier', 1, 1),
  P('lamp-post', 'Lamp post', 'Lighting', 'lamp-post', 1, 1),
  // Outdoors
  P('tree', 'Tree', 'Outdoors', 'tree', 2, 2),
  P('planter', 'Planter', 'Outdoors', 'planter', 1, 1),
  P('picnic-table', 'Picnic table', 'Outdoors', 'picnic-table', 3, 2),
  P('fountain', 'Fountain', 'Outdoors', 'fountain', 2, 2),
];

/** Licensed sprites: footprints sized so the art sits on its tiles. */
const LICENSED: CatalogItem[] = [
  L('lab_core_blue', 'Reactor core panel (blue)', 'Lab equipment', 5, 1),
  L('lab_core_red', 'Reactor core panel (red)', 'Lab equipment', 5, 1),
  L('lab_core_blue2', 'Containment panel', 'Lab equipment', 5, 1),
  L('lab_tank', 'Green specimen tank', 'Lab equipment', 1, 1),
  L('lab_bench', 'Steel lab bench', 'Lab equipment', 3, 1),
  L('lab_table', 'Steel lab table', 'Lab equipment', 3, 2),
  L('lab_shelf', 'Steel shelving', 'Lab equipment', 3, 1),
  L('lab_machine', 'Analysis machine', 'Lab equipment', 2, 1),
  L('lab_terminal', 'Wall terminal', 'Lab equipment', 1, 1),
  L('crystal_blue_3', 'Blue crystal specimen', 'Lab equipment', 1, 1),
  L('crystal_white_3', 'White crystal specimen', 'Lab equipment', 1, 1),
  L('crystal_violet_3', 'Violet crystal specimen', 'Lab equipment', 1, 1),
  L('crystal_blue_2', 'Large blue crystal', 'Rituals', 2, 1),
  L('crystal_violet_2', 'Large violet crystal', 'Rituals', 2, 1),
  L('lab_screen_a', 'Data screen (graph)', 'Command & monitors', 3, 1),
  L('lab_screen_b', 'Data screen (chart)', 'Command & monitors', 3, 1),
  L('lab_screen_c', 'Data screen (blank)', 'Command & monitors', 3, 1),
  L('lab_server', 'Blue server cabinet', 'Command & monitors', 2, 1),
  L('cyber_terminal_cyan', 'Triple-screen terminal (cyan)', 'Command & monitors', 4, 2),
  L('cyber_terminal_orange', 'Triple-screen terminal (amber)', 'Command & monitors', 4, 2),
  L('desk_books_a', 'Scholar desk', 'Office', 4, 1),
  L('table_long', 'Long wooden table', 'Office', 4, 1),
  L('table_a', 'Wooden table', 'Office', 3, 1),
  L('hosp_iv', 'IV stand', 'Medical', 1, 1),
  L('hosp_oxygen', 'Oxygen tanks', 'Medical', 1, 1),
  L('hosp_lamp', 'Surgical lamp', 'Medical', 1, 1),
  L('hosp_curtain', 'Privacy screen', 'Medical', 1, 1),
  L('cyber_bed', 'Bunk bed (white)', 'Decor & plants', 2, 3),
  L('cyber_fridge_a', 'Supply fridge', 'Storage', 2, 1),
  L('cyber_fridge_b', 'Drinks fridge', 'Decor & plants', 2, 1),
  L('hosp_vending', 'Snack machine', 'Decor & plants', 2, 1),
  L('hosp_water', 'Water dispenser', 'Office', 1, 1),
  L('hosp_locker', 'Staff locker', 'Storage', 1, 1),
  L('sf_shelf_a', 'Lab shelf (stocked)', 'Storage', 2, 1),
  L('sf_shelf_b', 'Lab shelf', 'Storage', 2, 1),
  L('sf_crates_b', 'Crate stack', 'Storage', 1, 1),
  L('bookshelf_a', 'Dark wood bookshelf', 'Storage', 3, 1),
  L('cabinet_drawers', 'Drawer cabinet', 'Storage', 3, 1),
  L('vase_a', 'Vase with blue flowers', 'Decor & plants', 1, 1),
  L('vase_c', 'Vase with violet flowers', 'Decor & plants', 1, 1),
  L('tree_leaf_m', 'Broadleaf tree', 'Outdoors', 3, 2),
  L('tree_moss_m', 'Mossy tree', 'Outdoors', 3, 2),
  L('tree_pine_m', 'Pine tree', 'Outdoors', 3, 2),
  L('tree_leaf_s', 'Young tree', 'Outdoors', 2, 2),
  L('deadwood_3', 'Fallen log', 'Outdoors', 2, 1),
  L('tree_leaf_l', 'Great oak', 'Outdoors', 4, 2),
  L('tree_moss_l', 'Ancient mossy tree', 'Outdoors', 4, 2),
  L('tree_pine_l', 'Tall pine', 'Outdoors', 4, 2),
  L('tree_moss_s', 'Young mossy tree', 'Outdoors', 2, 2),
  L('tree_pine_s', 'Young pine', 'Outdoors', 2, 2),
  L('deadwood_1', 'Mossy log', 'Outdoors', 2, 1),
  L('deadwood_2', 'Broken branch', 'Outdoors', 2, 1),
  L('deadwood_4', 'Old stump', 'Outdoors', 1, 1),
  L('deadwood_6', 'Root tangle', 'Outdoors', 2, 1),
  L('deadwood_7', 'Rotten log', 'Outdoors', 2, 1),
  L('crystal_white_1', 'White crystal cluster', 'Rituals', 1, 1),
  L('crystal_white_2', 'Large white crystal', 'Rituals', 2, 1),
  L('crystal_blue_1', 'Blue crystal cluster', 'Rituals', 1, 1),
  L('crystal_violet_1', 'Violet crystal cluster', 'Rituals', 1, 1),
  L('desk_books_b', 'Scholar desk (papers)', 'Office', 4, 1),
  L('table_b', 'Wooden side table', 'Living room', 2, 1),
  L('bookshelf_b', 'Dark wood bookshelf (tall)', 'Storage', 3, 1),
  L('vase_b', 'Vase with white flowers', 'Decor & plants', 1, 1),
  L('vase_d', 'Vase with red flowers', 'Decor & plants', 1, 1),
  L('mn_side_b', 'Side table (round)', 'Living room', 1, 1),
  L('sh_cot_b', 'Camp cot (made)', 'Beds', 2, 3),
  L('cyber_wallterm_blue', 'Wall terminal (blue)', 'Command & monitors', 1, 1),
  L('cyber_wallterm_orange', 'Wall terminal (orange)', 'Command & monitors', 1, 1),
  L('cyber_fan_console', 'Fan console', 'Command & monitors', 4, 1),
  L('cyber_info_panel', 'Info panel', 'Command & monitors', 2, 1),
  L('cyber_tv_blue', 'Wall screen (blue)', 'Command & monitors', 3, 1),
  L('cyber_tv_pink', 'Wall screen (red)', 'Command & monitors', 3, 1),
  L('cyber_server_a', 'Server cabinet (lit)', 'Command & monitors', 2, 1),
  L('cyber_server_b', 'Server cabinet (open)', 'Command & monitors', 2, 1),
  L('lab_green_screen_a', 'Green readout', 'Command & monitors', 2, 1),
  L('lab_green_screen_b', 'Green readout (small)', 'Command & monitors', 1, 1),
  L('lab_vault_door', 'Vault hatch', 'Secret base & security', 2, 1),
  L('lab_button_green', 'Green button', 'Lab equipment', 1, 1),
  L('lab_button_red', 'Red button', 'Lab equipment', 1, 1),
  L('lab_lamp_post', 'Lab lamp', 'Lighting', 1, 1),
  L('cyber_chair_red', 'Pod chair (red)', 'Seating', 2, 1),
  L('cyber_chair_blue', 'Pod chair (blue)', 'Seating', 2, 1),
  L('cyber_beanbag_blue', 'Beanbag (blue)', 'Seating', 3, 1),
  L('cyber_beanbag_orange', 'Beanbag (orange)', 'Seating', 3, 1),
  L('cyber_poster', 'Arcade poster', 'Decor & plants', 2, 1),
  L('cyber_neon_a', 'Neon city sign', 'Decor & plants', 4, 1),
  L('cyber_neon_b', 'Neon city sign (pink)', 'Decor & plants', 4, 1),
  L('cyber_neon_c', 'Neon city sign (cyan)', 'Decor & plants', 4, 1),
  L('deadwood_5', 'Tree stump', 'Outdoors', 2, 1),
  // Post Apoc Shelter: bunker and secret-base stores.
  L('sh_locker_a', 'Metal locker', 'Secret base & security', 1, 1),
  L('sh_locker_b', 'Metal locker (plain)', 'Secret base & security', 1, 1),
  L('sh_locker_open', 'Open locker', 'Secret base & security', 2, 1),
  L('sh_ammo_a', 'Ammo crate (green)', 'Secret base & security', 2, 1),
  L('sh_ammo_b', 'Ammo crate (packed)', 'Secret base & security', 2, 1),
  L('sh_mil_chest_a', 'Military chest', 'Secret base & security', 2, 1),
  L('sh_mil_chest_b', 'Military case', 'Secret base & security', 2, 1),
  L('sh_trunk', 'Steel trunk', 'Secret base & security', 2, 1),
  L('sh_case', 'Equipment case', 'Secret base & security', 2, 1),
  L('sh_footlocker', 'Footlocker', 'Secret base & security', 2, 1),
  L('sh_generator', 'Generator', 'Secret base & security', 2, 1),
  L('sh_barrel_rust', 'Rusted drum', 'Secret base & security', 1, 1),
  L('sh_barrel_green', 'Green drum', 'Secret base & security', 1, 1),
  L('sh_barrel_red', 'Red drum', 'Secret base & security', 1, 1),
  L('sh_barrel_grey', 'Grey drum', 'Secret base & security', 1, 1),
  L('sh_sign_radiation', 'Radiation sign', 'Secret base & security', 2, 1),
  L('sh_sign_toxic', 'Toxic hazard sign', 'Secret base & security', 2, 1),
  L('sh_sign_warning', 'Warning sign', 'Secret base & security', 2, 1),
  L('sh_toxic', 'Toxic spill', 'Lab equipment', 2, 1),
  L('sh_supply_shelf', 'Supply shelf', 'Storage', 3, 1),
  L('sh_metal_shelf', 'Metal shelving', 'Storage', 3, 1),
  L('sh_water_shelf', 'Water rack', 'Storage', 2, 1),
  L('sh_box', 'Cardboard box', 'Storage', 1, 1),
  L('sh_bunk', 'Metal bunk', 'Seating', 2, 3),
  L('sh_bunk_double', 'Double metal bunk', 'Seating', 4, 3),
  L('sh_cot_a', 'Camp cot', 'Medical', 2, 3),
  L('sh_army_cot', 'Army cot', 'Medical', 4, 2),
  L('sh_firstaid_red', 'First-aid kit (red)', 'Medical', 1, 1),
  L('sh_firstaid_green', 'First-aid kit (green)', 'Medical', 1, 1),
  L('sh_chairs', 'Folding chairs', 'Seating', 3, 1),
  L('sh_board', 'Notice board', 'Office', 2, 1),
  L('sh_sign_map', 'Pinned map', 'Office', 2, 1),
  // Fancy Mansion: the Director's private rooms.
  L('mn_desk', 'Executive desk', 'Office', 4, 2),
  L('mn_desk_b', 'Executive writing desk', 'Office', 4, 2),
  L('mn_wingchair', 'Red wingback chair', 'Seating', 2, 1),
  L('mn_armchair', 'Red armchair', 'Seating', 2, 1),
  L('mn_throne', "Director's red chair", 'Speeches & ceremony', 2, 1),
  L('mn_chaise', 'High-backed red chair', 'Rituals', 2, 1),
  L('mn_sofa_red', 'Red velvet sofa', 'Seating', 4, 2),
  L('mn_sofa_wood', 'Carved sofa', 'Seating', 4, 2),
  L('mn_bookcase', 'Mahogany bookcase', 'Storage', 3, 1),
  L('mn_bookcase_glass', 'Glass-front bookcase', 'Storage', 3, 1),
  L('mn_clock', 'Grandfather clock', 'Decor & plants', 1, 1),
  L('mn_candelabra', 'Gold candelabra', 'Rituals', 1, 1),
  L('mn_portrait_a', 'Portrait (lady)', 'Decor & plants', 2, 1),
  L('mn_portrait_b', 'Portrait (gentleman)', 'Decor & plants', 2, 1),
  L('mn_painting', 'Landscape painting', 'Decor & plants', 2, 1),
  L('mn_fireplace_lit', 'Marble fireplace (lit)', 'Decor & plants', 3, 1),
  L('mn_fireplace', 'Marble fireplace', 'Decor & plants', 3, 1),
  L('mn_globe', 'Globe on stand', 'Office', 2, 1),
  L('mn_side_a', 'Side table', 'Decor & plants', 1, 1),
  L('mn_bed', 'Mahogany bed', 'Decor & plants', 4, 4),
  L('mn_bed_double', 'Grand double bed', 'Decor & plants', 4, 4),
  L('mn_canopy', 'Red canopy', 'Rituals', 4, 2),
  L('mn_rug', 'Ornate rug', 'Decor & plants', 4, 5),
  // Stone pieces: rites and old places.
  L('st_statue', 'Praying statue', 'Rituals', 2, 1),
  L('st_sarcophagus', 'Stone altar slab', 'Rituals', 4, 2),
  L('st_circle', 'Summoning stone circle', 'Rituals', 6, 4),
  L('st_circle_ruin', 'Ruined stone circle', 'Rituals', 4, 3),
  L('st_runestone', 'Rune stone', 'Rituals', 2, 1),
  L('st_runestone_tall', 'Tall rune stone', 'Rituals', 2, 1),
  L('st_runestone_small', 'Small rune stone', 'Rituals', 2, 1),
  L('st_pillar', 'Stone pillar', 'Rituals', 2, 1),
  L('st_pillar_broken', 'Broken pillar', 'Rituals', 2, 1),
  L('st_urn', 'Clay urn', 'Decor & plants', 1, 1),
  L('st_bench', 'Stone bench', 'Outdoors', 4, 1),
  L('st_chest', 'Wooden chest', 'Storage', 2, 1),
  L('st_crate', 'Wooden crates', 'Storage', 2, 1),
  L('st_barrel', 'Wooden barrel', 'Storage', 2, 1),
  // Professional Kitchen (0-mem0ry).
  L('kt_range_gas', 'Gas range', 'Kitchen', 2, 1),
  L('kt_range', 'Range with oven', 'Kitchen', 2, 1),
  L('kt_stove', 'Electric stove', 'Kitchen', 2, 1),
  L('kt_stove_gas', 'Gas stove', 'Kitchen', 2, 1),
  L('kt_flattop', 'Flat-top grill', 'Kitchen', 3, 1),
  L('kt_charbroiler', 'Charbroiler', 'Kitchen', 2, 1),
  L('kt_grill_burger', 'Grill with burgers', 'Kitchen', 3, 1),
  L('kt_grill_sausage', 'Grill with sausages', 'Kitchen', 3, 1),
  L('kt_fryer', 'Deep fryer', 'Kitchen', 2, 1),
  L('kt_fryer_b', 'Twin fryer', 'Kitchen', 2, 1),
  L('kt_oven_tall', 'Tall oven', 'Kitchen', 2, 1),
  L('kt_combi', 'Combi oven', 'Kitchen', 2, 1),
  L('kt_dishwasher', 'Dishwasher', 'Kitchen', 2, 1),
  L('kt_hood', 'Range hood', 'Kitchen', 3, 1),
  L('kt_sink_double', 'Double sink', 'Kitchen', 3, 1),
  L('kt_sink', 'Kitchen sink', 'Kitchen', 2, 1),
  L('kt_handsink', 'Hand-wash sink', 'Kitchen', 2, 1),
  L('kt_sink_counter', 'Sink counter', 'Kitchen', 3, 1),
  L('kt_counter', 'Steel counter', 'Kitchen', 3, 1),
  L('kt_counter_b', 'Steel counter (doors)', 'Kitchen', 3, 1),
  L('kt_counter_short', 'Short steel counter', 'Kitchen', 2, 1),
  L('kt_prep_veg', 'Prep table (vegetables)', 'Kitchen', 3, 1),
  L('kt_prep_tomato', 'Prep table (tomatoes)', 'Kitchen', 2, 1),
  L('kt_prep_dishes', 'Prep table (dishes)', 'Kitchen', 2, 1),
  L('kt_salad', 'Salad bar', 'Kitchen', 3, 1),
  L('kt_condiments', 'Condiment station', 'Kitchen', 3, 1),
  L('kt_bakery', 'Bakery station', 'Kitchen', 3, 1),
  L('kt_plates', 'Plate stack', 'Kitchen', 2, 1),
  L('kt_pots', 'Pots and pans', 'Kitchen', 3, 1),
  L('kt_pantry', 'Pantry rack', 'Kitchen', 3, 1),
  L('kt_fridge_double', 'Double fridge', 'Kitchen', 3, 1),
  L('kt_fridge_glass', 'Glass fridge', 'Kitchen', 3, 1),
  L('kt_fridge_stocked', 'Stocked fridge', 'Kitchen', 3, 1),
  L('kt_freezer', 'Freezer', 'Kitchen', 3, 1),
  L('kt_fridge_tall', 'Tall fridge', 'Kitchen', 1, 1),
  L('kt_shelf', 'Steel shelving', 'Kitchen', 3, 1),
  L('kt_shelf_b', 'Narrow steel shelving', 'Kitchen', 2, 1),
  L('kt_espresso', 'Espresso machines', 'Kitchen', 2, 1),
  L('kt_microwave', 'Microwave', 'Kitchen', 2, 1),
  L('kt_microwave_dark', 'Microwave (black)', 'Kitchen', 2, 1),
  L('kt_toaster_oven', 'Toaster oven', 'Kitchen', 2, 1),
  L('kt_oven_small', 'Countertop oven', 'Kitchen', 2, 1),
  L('kt_mixer', 'Stand mixer', 'Kitchen', 1, 1),
  L('kt_blender', 'Blender', 'Kitchen', 1, 1),
  L('kt_pan_rack', 'Hanging pans', 'Kitchen', 3, 1),
  L('kt_utensils', 'Hanging utensils', 'Kitchen', 2, 1),
  L('kt_knife_rack', 'Knife rack', 'Kitchen', 2, 1),
  // TopDown Vehicles by @MinZiin_ (CC BY 4.0).
  L('veh_van_black', 'Black van', 'Vehicles', 3, 2),
  L('veh_van_black_front', 'Black van (front)', 'Vehicles', 2, 2),
  L('veh_suv_black', 'Black SUV', 'Vehicles', 4, 2),
  L('veh_suv_black_front', 'Black SUV (front)', 'Vehicles', 2, 2),
  L('veh_limo_black', 'Black limousine', 'Vehicles', 6, 2),
  L('veh_limo_black_front', 'Black limousine (front)', 'Vehicles', 2, 2),
  L('veh_sedan_black', 'Black sedan', 'Vehicles', 4, 2),
  L('veh_sedan_black_front', 'Black sedan (front)', 'Vehicles', 2, 2),
  L('veh_luxury_black', 'Black luxury car', 'Vehicles', 4, 2),
  L('veh_luxury_black_front', 'Black luxury car (front)', 'Vehicles', 2, 2),
  L('veh_jeep_green_front', 'Military jeep (front)', 'Vehicles', 2, 2),
  L('veh_jeep_black_front', 'Black jeep (front)', 'Vehicles', 2, 2),
  L('veh_ambulance', 'Ambulance', 'Vehicles', 5, 2),
  L('veh_ambulance_front', 'Ambulance (front)', 'Vehicles', 2, 2),
  L('veh_police', 'Police car', 'Vehicles', 4, 2),
  L('veh_police_front', 'Police car (front)', 'Vehicles', 2, 2),
  L('veh_boxtruck_white', 'Box truck', 'Vehicles', 5, 2),
  L('veh_boxtruck_white_front', 'Box truck (front)', 'Vehicles', 2, 2),
  L('veh_truck_green', 'Army truck', 'Vehicles', 5, 2),
  L('veh_truck_green_front', 'Army truck (front)', 'Vehicles', 2, 2),
  L('veh_bus_white', 'White bus', 'Vehicles', 6, 2),
  L('veh_bus_white_front', 'White bus (front)', 'Vehicles', 2, 2),
  L('veh_pickup_white', 'Pickup', 'Vehicles', 4, 2),
  L('veh_pickup_white_front', 'Pickup (front)', 'Vehicles', 2, 2),
  L('veh_minivan_white', 'Minivan', 'Vehicles', 4, 2),
  L('veh_minivan_white_front', 'Minivan (front)', 'Vehicles', 2, 2),
  L('veh_sedan_white', 'White sedan', 'Vehicles', 4, 2),
  L('veh_sedan_white_front', 'White sedan (front)', 'Vehicles', 2, 2),
  L('veh_sedan_brown', 'Brown sedan', 'Vehicles', 4, 2),
  L('veh_sedan_brown_front', 'Brown sedan (front)', 'Vehicles', 2, 2),
  L('veh_civic_blue_front', 'Blue compact (front)', 'Vehicles', 2, 2),
  L('veh_hatch_green_front', 'Green hatchback (front)', 'Vehicles', 2, 2),
  L('veh_wagon_red', 'Red wagon', 'Vehicles', 4, 2),
  L('veh_wagon_red_front', 'Red wagon (front)', 'Vehicles', 2, 2),
];

/** Everything placeable in this build (licensed pieces only when the atlas is present). */
/** Pieces for the grounds outside the building (drawn by game/front/groundsArt.ts). */
const G = (key: string, name: string, w: number, h: number, category: CatalogCategory = 'Grounds & buildings', tags?: string): CatalogItem => ({ id: `grounds-${key}`, name, category, type: 'grounds', w, h, sprite: `g:${key}`, tags: `outside grounds exterior ${tags ?? ''}` });
const GROUNDS_ITEMS: CatalogItem[] = [
  G('tower', 'Guard tower', 2, 2, 'Grounds & buildings', 'watchtower security military'),
  G('booth', 'Gatehouse', 2, 2, 'Grounds & buildings', 'checkpoint booth security'),
  G('annex', 'Research annex', 10, 17, 'Grounds & buildings', 'building roof'),
  G('utility', 'Power and utility plant', 9, 8, 'Grounds & buildings', 'building generator roof'),
  G('greenhouse', 'Botany glasshouse', 12, 6, 'Grounds & buildings', 'building greenhouse'),
  G('mast', 'Communications mast', 4, 4, 'Grounds & buildings', 'antenna radio dish'),
  G('helipad', 'Helipad', 10, 10, 'Grounds & buildings', 'helicopter landing'),
  G('canopy', 'Entrance canopy', 3, 7, 'Grounds & buildings', 'awning roof'),
  G('court', 'Games court', 16, 8, 'Outdoors', 'soccer football basketball field pitch sports'),
  G('planter', 'Planter bed', 2, 2, 'Outdoors', 'flowers garden'),
  G('marker', 'Granite marker', 4, 1, 'Outdoors', 'monument stone plaque'),
  G('jetty', 'Timber jetty', 2, 1, 'Outdoors', 'dock pier'),
  G('sign', 'Warning sign', 1, 1, 'Outdoors', 'restricted keep out'),
  G('lamp:road', 'Road lamp', 1, 1, 'Lighting', 'street light outside'),
  G('lamp:flood', 'Floodlight', 1, 1, 'Lighting', 'security light outside'),
  G('lamp:path', 'Path lamp', 1, 1, 'Lighting', 'bollard light outside'),
  G('limo', 'Black limousine (front)', 2, 2, 'Vehicles', 'car'),
  G('car:#141618', 'Black sedan (painted)', 3, 1, 'Vehicles', 'car'),
  G('car:#2e3a26', 'Olive car (painted)', 3, 1, 'Vehicles', 'car'),
  G('car:#8a7a5a', 'Sand car (painted)', 3, 1, 'Vehicles', 'car'),
  ...['sedan_black', 'suv_black', 'van_black', 'luxury_black', 'sedan_white', 'pickup_white'].map((v) => G(`car:veh_${v}`, `Parked ${v.replace('_', ' ')}`, 3, 1, 'Vehicles', 'car parked')),
  ...(['leaf', 'moss', 'pine'] as const).flatMap((k) => (['s', 'm', 'l'] as const).map((sz) => G(`tree:${k}:${sz}:1`, `${k === 'leaf' ? 'Oak' : k === 'moss' ? 'Old mossy tree' : 'Pine'} (${sz === 's' ? 'small' : sz === 'm' ? 'medium' : 'large'})`, 2, 1, 'Outdoors', 'tree forest'))),
  ...[0, 1, 2, 3, 4, 5].map((i) => G(`broad:${i}`, `Broadleaf tree ${i + 1}`, 2, 1, 'Outdoors', 'tree')),
  ...[0, 1, 2, 3, 4, 5].map((i) => G(`bush:${i}`, `Shrub ${i + 1}`, 1, 1, 'Outdoors', 'bush hedge')),
  ...[0, 1, 2].map((i) => G(`rock:${i}`, `Rock ${i + 1}`, 1, 1, 'Outdoors', 'stone boulder')),
];

/** Top-level Library tabs: each holds a few categories, shown as headed sections. */
export const GROUPS: { id: string; icon: string; categories: CatalogCategory[] }[] = [
  { id: 'Furniture', icon: '▤', categories: ['Office', 'Seating', 'Beds', 'Living room', 'Storage'] },
  { id: 'Kitchen', icon: '⌂', categories: ['Kitchen'] },
  { id: 'Tech & lab', icon: '◫', categories: ['Command & monitors', 'Lab equipment', 'Medical'] },
  { id: 'Security', icon: '⛨', categories: ['Secret base & security'] },
  { id: 'Ceremony', icon: '△', categories: ['Speeches & ceremony', 'Rituals'] },
  { id: 'Decor', icon: '✦', categories: ['Decor & plants', 'Lighting'] },
  { id: 'Outdoors', icon: '♣', categories: ['Grounds & buildings', 'Outdoors', 'Vehicles'] },
];

/** Put each piece where people look for it (beds together, vending with the kitchen...). */
function recategorise(i: CatalogItem): CatalogItem {
  const n = i.name.toLowerCase();
  let c = i.category;
  if (/\b(bed|beds|bunk|cot)\b/.test(n) && c !== 'Medical') c = 'Beds';
  else if (/camp cot|army cot/.test(n)) c = 'Beds';
  else if (/vending|snack machine|drinks fridge|mini bar|water cooler|water dispenser|supply fridge/.test(n)) c = 'Kitchen';
  else if (/fireplace|side table|coffee table|sofa|sectional/.test(n)) c = 'Living room';
  else if (/security desk/.test(n)) c = 'Secret base & security';
  return c === i.category ? i : { ...i, category: c };
}

export function catalog(): CatalogItem[] {
  const lic = hasLicensed();
  // Licensed trees and cars need the atlas; without it their painted versions stand in.
  const grounds = GROUNDS_ITEMS.filter((i) => lic || !/^g:(tree|car:veh_)/.test(i.sprite ?? ''));
  return [...PAINTED, ...grounds, ...(lic ? LICENSED.filter((i) => sprite(i.sprite!)) : [])].map(recategorise);
}

export function searchCatalog(items: CatalogItem[], q: string, category: CatalogCategory | 'All'): CatalogItem[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((i) => (category === 'All' || i.category === category) && words.every((w) => `${i.name} ${i.category} ${i.type} ${i.tags ?? ''}`.toLowerCase().includes(w)));
}
