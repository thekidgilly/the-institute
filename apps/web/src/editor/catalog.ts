/**
 * The map editor's library: every piece that can be placed, grouped the way the Director thinks
 * about the facility (command and monitors, office, seating, lab, medical, secret base, speeches
 * and ceremony, rituals, storage, decor, lighting, outdoors). Painted pieces work everywhere; the
 * licensed pieces (atlas sprites) appear when this build has the licensed art.
 *
 * Sizes are in map tiles (16 px). A 32x32 asset covers 2x2 tiles.
 */
import { fxEffects, fxFootprint } from '../game/fx';
import type { FacilityObjectType } from '@institute/shared';
import { artDensity, collectionEntries, hasLicensed, sprite } from '../game/licensed';

import collection from "./facilityCollection.json";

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
  | 'Special effects'
  | 'Beds'
  | 'Living room'
  | 'Grounds & buildings'
  | 'Kitchen'
  | 'Vehicles'
  | 'Doors & windows' | 'Bathroom' | 'Water' | 'Terrain' | 'Fences & memorials' | 'Building modules' | 'Signs & icons';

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
  'Special effects',
  'Beds',
  'Living room',
  'Grounds & buildings',
  'Vehicles',
  'Doors & windows',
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
  /** Sub-group shown as a heading (special effects). */
  group?: string;
  /** People walk round it (grounds pieces such as the pond and the owl statue). */
  blocking?: boolean;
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
  // World Build environment pack (Anokolisa).
  L('wb_2', 'Narrow window', 'Doors & windows', 1, 1),
  L('wb_4', 'Double window', 'Doors & windows', 2, 1),
  L('wb_6', 'Arched window', 'Doors & windows', 1, 1),
  L('wb_9', 'Small window', 'Doors & windows', 1, 1),
  L('wb_10', 'Wide window', 'Doors & windows', 2, 1),
  L('wb_11', 'Gothic window', 'Doors & windows', 1, 1),
  L('wb_13', 'Long window', 'Doors & windows', 2, 1),
  L('wb_16', 'Shuttered window', 'Doors & windows', 2, 1),
  L('wb_19', 'Ornate window', 'Doors & windows', 2, 1),
  L('wb_26', 'Closed shutters', 'Decor & plants', 2, 1),
  L('wb_34', 'Archway', 'Decor & plants', 2, 1),
  L('wb_35', 'Ornate archway', 'Decor & plants', 2, 1),
  L('wb_38', 'Plank door', 'Decor & plants', 1, 1),
  L('wb_38w', 'Plank door (wood)', 'Decor & plants', 1, 1),
  L('wb_39', 'Porthole door', 'Decor & plants', 1, 1),
  L('wb_39w', 'Porthole door (wood)', 'Decor & plants', 1, 1),
  L('wb_40', 'Glazed door', 'Decor & plants', 1, 1),
  L('wb_40w', 'Glazed door (wood)', 'Decor & plants', 1, 1),
  L('wb_41', 'Mesh door', 'Decor & plants', 1, 1),
  L('wb_41w', 'Mesh door (wood)', 'Decor & plants', 1, 1),
  L('wb_42', 'Wall shelf', 'Storage', 2, 1),
  L('wb_42w', 'Wall shelf (wood)', 'Storage', 2, 1),
  L('wb_343', 'Book shelf (wall)', 'Storage', 3, 1),
  L('wb_343w', 'Book shelf (wall) (wood)', 'Storage', 3, 1),
  L('wb_67', 'Low hedge', 'Outdoors', 2, 1),
  L('wb_69', 'Flowering hedge', 'Outdoors', 2, 1),
  L('wb_74', 'Ivy', 'Decor & plants', 1, 1),
  L('wb_75', 'Flowering ivy', 'Decor & plants', 1, 1),
  L('wb_80', 'Climbing vines', 'Decor & plants', 3, 1),
  L('wb_92', 'Potted grass', 'Decor & plants', 1, 1),
  L('wb_93', 'Urn planter', 'Decor & plants', 1, 1),
  L('wb_94', 'Stone planter', 'Decor & plants', 1, 1),
  L('wb_95', 'Planter box', 'Decor & plants', 1, 1),
  L('wb_100', 'Hanging vine', 'Decor & plants', 1, 1),
  L('wb_110', 'Fern', 'Decor & plants', 1, 1),
  L('wb_113', 'Leaf plant', 'Decor & plants', 1, 1),
  L('wb_114', 'Spiky plant', 'Decor & plants', 1, 1),
  L('wb_126', 'Stool', 'Seating', 1, 1),
  L('wb_126w', 'Stool (wood)', 'Seating', 1, 1),
  L('wb_131', 'Cushioned stool', 'Seating', 1, 1),
  L('wb_131w', 'Cushioned stool (wood)', 'Seating', 1, 1),
  L('wb_133', 'Round-back chair', 'Seating', 1, 1),
  L('wb_133w', 'Round-back chair (wood)', 'Seating', 1, 1),
  L('wb_140', 'Plain chair', 'Seating', 1, 1),
  L('wb_140w', 'Plain chair (wood)', 'Seating', 1, 1),
  L('wb_141', 'Carved chair', 'Seating', 1, 1),
  L('wb_141w', 'Carved chair (wood)', 'Seating', 1, 1),
  L('wb_143', 'Ornate chair', 'Seating', 1, 1),
  L('wb_143w', 'Ornate chair (wood)', 'Seating', 1, 1),
  L('wb_144', 'Cane chair', 'Seating', 1, 1),
  L('wb_144w', 'Cane chair (wood)', 'Seating', 1, 1),
  L('wb_145', 'Cane chair (cushion)', 'Seating', 1, 1),
  L('wb_145w', 'Cane chair (cushion) (wood)', 'Seating', 1, 1),
  L('wb_146', 'Cushioned armchair', 'Seating', 1, 1),
  L('wb_146w', 'Cushioned armchair (wood)', 'Seating', 1, 1),
  L('wb_147', 'Wingback chair', 'Seating', 1, 1),
  L('wb_147w', 'Wingback chair (wood)', 'Seating', 1, 1),
  L('wb_150', 'Side chair', 'Seating', 1, 1),
  L('wb_150w', 'Side chair (wood)', 'Seating', 1, 1),
  L('wb_155', 'Spindle chair', 'Seating', 1, 1),
  L('wb_155w', 'Spindle chair (wood)', 'Seating', 1, 1),
  L('wb_158', 'High-backed chair', 'Seating', 1, 1),
  L('wb_158w', 'High-backed chair (wood)', 'Seating', 1, 1),
  L('wb_159', 'Wicker chair', 'Seating', 1, 1),
  L('wb_159w', 'Wicker chair (wood)', 'Seating', 1, 1),
  L('wb_162', 'Plank table', 'Office', 2, 2),
  L('wb_162w', 'Plank table (wood)', 'Office', 2, 2),
  L('wb_164', 'Square table', 'Office', 2, 2),
  L('wb_164w', 'Square table (wood)', 'Office', 2, 2),
  L('wb_165', 'Writing table', 'Office', 2, 2),
  L('wb_165w', 'Writing table (wood)', 'Office', 2, 2),
  L('wb_166', 'Table with cloth', 'Office', 2, 2),
  L('wb_166w', 'Table with cloth (wood)', 'Office', 2, 2),
  L('wb_167', 'Long table', 'Office', 3, 2),
  L('wb_167w', 'Long table (wood)', 'Office', 3, 2),
  L('wb_169', 'Frame table', 'Office', 2, 2),
  L('wb_169w', 'Frame table (wood)', 'Office', 2, 2),
  L('wb_170', 'Low table', 'Living room', 2, 2),
  L('wb_170w', 'Low table (wood)', 'Living room', 2, 2),
  L('wb_175', 'Rounded table', 'Living room', 2, 2),
  L('wb_175w', 'Rounded table (wood)', 'Living room', 2, 2),
  L('wb_177', 'Draped table', 'Living room', 2, 2),
  L('wb_177w', 'Draped table (wood)', 'Living room', 2, 2),
  L('wb_178', 'Trestle table', 'Office', 2, 2),
  L('wb_178w', 'Trestle table (wood)', 'Office', 2, 2),
  L('wb_180', 'Slate table', 'Office', 2, 2),
  L('wb_194', 'Chest of drawers', 'Storage', 2, 1),
  L('wb_194w', 'Chest of drawers (wood)', 'Storage', 2, 1),
  L('wb_208', 'Low drawers', 'Storage', 2, 1),
  L('wb_208w', 'Low drawers (wood)', 'Storage', 2, 1),
  L('wb_220', 'Drawer unit', 'Storage', 1, 1),
  L('wb_220w', 'Drawer unit (wood)', 'Storage', 1, 1),
  L('wb_232', 'Tall cabinet', 'Storage', 2, 1),
  L('wb_232w', 'Tall cabinet (wood)', 'Storage', 2, 1),
  L('wb_246', 'Sideboard', 'Storage', 2, 1),
  L('wb_246w', 'Sideboard (wood)', 'Storage', 2, 1),
  L('wb_260', 'Two-drawer chest', 'Storage', 1, 1),
  L('wb_260w', 'Two-drawer chest (wood)', 'Storage', 1, 1),
  L('wb_283', 'Plank chest', 'Storage', 2, 1),
  L('wb_283w', 'Plank chest (wood)', 'Storage', 2, 1),
  L('wb_332', 'Writing desk', 'Office', 2, 1),
  L('wb_332w', 'Writing desk (wood)', 'Office', 2, 1),
  L('wb_335', 'Carved bench', 'Seating', 2, 1),
  L('wb_335w', 'Carved bench (wood)', 'Seating', 2, 1),
  L('wb_233', 'Retro fridge', 'Kitchen', 1, 1),
  L('wb_276', 'Retro oven', 'Kitchen', 1, 1),
  L('wb_277', 'Washing machine', 'Kitchen', 1, 1),
  L('wb_275', 'Chimney hood', 'Kitchen', 1, 1),
  L('wb_278', 'Old radio', 'Office', 1, 1),
  L('wb_235', 'Jar', 'Kitchen', 1, 1),
  L('wb_238', 'Kettle', 'Kitchen', 1, 1),
  L('wb_279', 'Toilet', 'Medical', 1, 1),
  L('wb_317', 'Basin', 'Medical', 1, 1),
  L('wb_310', 'Round bath', 'Medical', 2, 1),
  L('wb_323', 'Day bed', 'Beds', 3, 2),
  L('wb_323w', 'Day bed (wood)', 'Beds', 3, 2),
  L('wb_328', 'Iron bed', 'Beds', 3, 2),
  L('wb_328w', 'Iron bed (wood)', 'Beds', 3, 2),
  L('wb_325', 'Standing mirror', 'Decor & plants', 1, 1),
  L('wb_325w', 'Standing mirror (wood)', 'Decor & plants', 1, 1),
  L('wb_326', 'Large mirror', 'Decor & plants', 2, 1),
  L('wb_326w', 'Large mirror (wood)', 'Decor & plants', 2, 1),
  L('wb_327', 'Wall mirror', 'Decor & plants', 1, 1),
  L('wb_327w', 'Wall mirror (wood)', 'Decor & plants', 1, 1),
  L('wb_329', 'Curtains', 'Decor & plants', 2, 1),
  L('wb_329w', 'Curtains (wood)', 'Decor & plants', 2, 1),
  L('wb_330', 'Roller blind', 'Decor & plants', 2, 1),
  L('wb_330w', 'Roller blind (wood)', 'Decor & plants', 2, 1),
  L('wb_331', 'Venetian blind', 'Decor & plants', 1, 1),
  L('wb_331w', 'Venetian blind (wood)', 'Decor & plants', 1, 1),
  L('wb_337', 'Abstract painting', 'Decor & plants', 1, 1),
  L('wb_338', 'Abstract painting 2', 'Decor & plants', 1, 1),
  L('wb_339', 'Abstract painting 3', 'Decor & plants', 1, 1),
  L('wb_340', 'Abstract painting 4', 'Decor & plants', 1, 1),
  L('wb_341', 'Abstract painting 5', 'Decor & plants', 1, 1),
  L('wb_342', 'Abstract painting 6', 'Decor & plants', 1, 1),
  L('wb_344', 'Rainbow painting', 'Decor & plants', 2, 1),
  L('wb_348', 'Dark floor mat', 'Decor & plants', 2, 2),
  L('wb_350', 'Cross-braced mat', 'Decor & plants', 2, 2),
  L('wb_351', 'Diamond mat', 'Decor & plants', 2, 2),
  L('wb_353', 'Panel mat', 'Decor & plants', 2, 2),
  L('wb_354', 'Grate mat', 'Decor & plants', 2, 2),
  L('wb_355', 'Round mat', 'Decor & plants', 2, 2),
  L('wb_356', 'Round grate', 'Decor & plants', 2, 2),
  L('wb_357', 'Orange round rug', 'Decor & plants', 2, 2),
  L('wb_358', 'Oval mat', 'Decor & plants', 2, 1),
  L('wb_361', 'Doormat', 'Decor & plants', 2, 1),
  L('wb_221', 'Desk lamp', 'Lighting', 1, 1),
  L('wb_363', 'Hanging lamp', 'Lighting', 1, 1),
  L('wbf_40', 'Pink flowering shrub', 'Outdoors', 1, 1),
  L('wbf_41', 'Tall grass', 'Outdoors', 1, 1),
  L('wbf_42', 'Red flower bush', 'Outdoors', 1, 1),
  L('wbf_54', 'Leafy plant', 'Outdoors', 1, 1),
  L('wbf_60', 'Yellow flowers', 'Outdoors', 1, 1),
  L('wbf_62', 'Purple flower bush', 'Outdoors', 1, 1),
  L('wbf_80', 'Orange flowers', 'Outdoors', 1, 1),
  L('wbf_82', 'Blue flower bush', 'Outdoors', 1, 1),
  L('wbf_100', 'Red autumn shrub', 'Outdoors', 1, 1),
  L('wbf_102', 'Orange autumn shrub', 'Outdoors', 1, 1),
  L('wbf_114', 'Fallen leaves', 'Outdoors', 1, 1),
  L('wbf_120', 'Red mushroom', 'Outdoors', 1, 1),
  L('wbf_161', 'Brown boulder', 'Outdoors', 2, 1),
  L('wbf_162', 'Tall brown rock', 'Outdoors', 1, 1),
  L('wbf_165', 'Mossy boulder', 'Outdoors', 2, 1),
  L('wbf_166', 'Mossy rock spire', 'Outdoors', 1, 1),
  L('wbf_167', 'Flat stone', 'Outdoors', 1, 1),
  L('wbf_169', 'Mossy stone', 'Outdoors', 1, 1),
  L('wbf_182', 'Grey boulder', 'Outdoors', 2, 1),
  L('wbf_183', 'Tall grey rock', 'Outdoors', 1, 1),
  L('wbf_186', 'Mossy grey boulder', 'Outdoors', 2, 1),
  L('wbf_187', 'Mossy grey spire', 'Outdoors', 1, 1),
  L('wbf_190', 'Mossy grey stone', 'Outdoors', 1, 1),
  L('wbf_192', 'Moss patch', 'Outdoors', 1, 1),
  L('wbt_0', 'Great summer tree', 'Outdoors', 5, 2),
  L('wbt_1', 'Great green tree', 'Outdoors', 5, 2),
  L('wbt_2', 'Summer tree', 'Outdoors', 3, 2),
  L('wbt_3', 'Green tree', 'Outdoors', 3, 2),
  L('wbt_4', 'Young summer tree', 'Outdoors', 2, 1),
  L('wbt_5', 'Young green tree', 'Outdoors', 2, 1),
  L('wbt_14', 'Great autumn tree', 'Outdoors', 5, 2),
  L('wbt_15', 'Great red tree', 'Outdoors', 5, 2),
  L('wbt_16', 'Autumn tree', 'Outdoors', 3, 2),
  L('wbt_17', 'Red tree', 'Outdoors', 3, 2),
  L('wbt_6', 'Big stump', 'Outdoors', 3, 2),
  L('wbt_10', 'Stump', 'Outdoors', 2, 1),
  L('wbt_8', 'Sapling', 'Outdoors', 1, 1),
  L('wbt_31', 'Dead tree', 'Outdoors', 2, 1),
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
  // craftpix Free Top-Down Ruins (2026-12-13): eight stones, five sizes.
  L('ruin_bluegray_1', 'Slate ruin (large)', 'Outdoors', 3, 2, 'ruins ruin stone'),
  L('ruin_bluegray_2', 'Slate ruin (big)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_bluegray_3', 'Slate ruin (medium)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_bluegray_4', 'Slate ruin (small)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_bluegray_5', 'Slate rubble', 'Outdoors', 1, 1, 'ruins ruin stone'),
  L('ruin_browngray_1', 'Fieldstone ruin (large)', 'Outdoors', 3, 2, 'ruins ruin stone'),
  L('ruin_browngray_2', 'Fieldstone ruin (big)', 'Outdoors', 3, 1, 'ruins ruin stone'),
  L('ruin_browngray_3', 'Fieldstone ruin (medium)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_browngray_4', 'Fieldstone ruin (small)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_browngray_5', 'Fieldstone rubble', 'Outdoors', 1, 1, 'ruins ruin stone'),
  L('ruin_brown_1', 'Brick ruin (large)', 'Outdoors', 3, 2, 'ruins ruin stone'),
  L('ruin_brown_2', 'Brick ruin (big)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_brown_3', 'Brick ruin (medium)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_brown_4', 'Brick ruin (small)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_brown_5', 'Brick rubble', 'Outdoors', 1, 1, 'ruins ruin stone'),
  L('ruin_sand_1', 'Sandstone ruin (large)', 'Outdoors', 3, 1, 'ruins ruin stone'),
  L('ruin_sand_2', 'Sandstone ruin (big)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_sand_3', 'Sandstone ruin (medium)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_sand_4', 'Sandstone ruin (small)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_sand_5', 'Sandstone rubble', 'Outdoors', 1, 1, 'ruins ruin stone'),
  L('ruin_snow_1', 'Snowy ruin (large)', 'Outdoors', 3, 2, 'ruins ruin stone'),
  L('ruin_snow_2', 'Snowy ruin (big)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_snow_3', 'Snowy ruin (medium)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_snow_4', 'Snowy ruin (small)', 'Outdoors', 1, 1, 'ruins ruin stone'),
  L('ruin_snow_5', 'Snowy rubble', 'Outdoors', 1, 1, 'ruins ruin stone'),
  L('ruin_water_1', 'Sunken ruin (large)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_water_2', 'Sunken ruin (big)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_water_3', 'Sunken ruin (medium)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_water_4', 'Sunken ruin (small)', 'Outdoors', 1, 1, 'ruins ruin stone'),
  L('ruin_water_5', 'Sunken rubble', 'Outdoors', 1, 1, 'ruins ruin stone'),
  L('ruin_white_1', 'Marble ruin (large)', 'Outdoors', 3, 2, 'ruins ruin stone'),
  L('ruin_white_2', 'Marble ruin (big)', 'Outdoors', 3, 1, 'ruins ruin stone'),
  L('ruin_white_3', 'Marble ruin (medium)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_white_4', 'Marble ruin (small)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_white_5', 'Marble rubble', 'Outdoors', 1, 1, 'ruins ruin stone'),
  L('ruin_yellow_1', 'Ochre ruin (large)', 'Outdoors', 3, 1, 'ruins ruin stone'),
  L('ruin_yellow_2', 'Ochre ruin (big)', 'Outdoors', 3, 2, 'ruins ruin stone'),
  L('ruin_yellow_3', 'Ochre ruin (medium)', 'Outdoors', 2, 1, 'ruins ruin stone'),
  L('ruin_yellow_4', 'Ochre ruin (small)', 'Outdoors', 1, 1, 'ruins ruin stone'),
  L('ruin_yellow_5', 'Ochre rubble', 'Outdoors', 1, 1, 'ruins ruin stone'),
  // The rest of the craftpix guild hall (2026-12-13): furniture, curios, dragon bones, the hall and its sign.
  L('gh_books', 'Open books', 'Office', 1, 1),
  L('gh_ritual_circle', 'Ritual circle', 'Rituals', 2, 2),
  L('gh_dragon_skull_a', 'Dragon skull', 'Rituals', 1, 1),
  L('gh_dragon_skull_b', 'Dragon skull (turned)', 'Rituals', 1, 1),
  L('gh_dragon_skeleton', 'Dragon skeleton', 'Rituals', 5, 2),
  L('gh_skull_a', 'Horned skull', 'Rituals', 1, 1),
  L('gh_skull_b', 'Horned skull (small)', 'Rituals', 1, 1),
  L('gh_cabinet', 'Wooden cabinet', 'Storage', 2, 1),
  L('gh_curio_a', 'Curio shelf (skull and vase)', 'Storage', 2, 1),
  L('gh_curio_b', 'Curio shelf (skull and books)', 'Storage', 2, 1),
  L('gh_shelf_empty', 'Empty bookcase', 'Storage', 2, 1),
  L('gh_board', 'Pin board', 'Office', 1, 1),
  L('gh_board_map_a', 'Pin board with maps', 'Office', 1, 1),
  L('gh_board_map_b', 'Pin board with charts', 'Office', 1, 1),
  L('gh_rack', 'Wooden shelving', 'Storage', 2, 1),
  L('gh_armour_shelf', 'Armour shelf', 'Storage', 2, 1),
  L('gh_rug', 'Woven rug', 'Decor & plants', 2, 2),
  L('gh_bench', 'Wooden bench', 'Seating', 2, 1),
  L('gh_table_scroll', 'Table with scroll', 'Office', 2, 1),
  L('gh_weapon_rack', 'Weapon rack', 'Secret base & security', 2, 1),
  L('gh_railing', 'Wooden railing', 'Decor & plants', 2, 1),
  L('gh_corner_bench', 'Corner bench', 'Seating', 2, 1),
  L('gh_banner', 'Guild banner', 'Speeches & ceremony', 2, 1),
  L('gh_vase_small', 'Small vase', 'Decor & plants', 1, 1),
  L('gh_chair_a', 'Wooden chair', 'Seating', 1, 1),
  L('gh_chair_b', 'Wooden chair (plain)', 'Seating', 1, 1),
  L('gh_chest_a', 'Treasure chest', 'Storage', 1, 1),
  L('gh_chest_b', 'Treasure chest (open lock)', 'Storage', 1, 1),
  L('gh_hall', 'Guild hall', 'Grounds & buildings', 5, 2),
  L('gh_sign', 'Guild Hall sign', 'Grounds & buildings', 2, 1),
  L('gh_flag', 'Red banner', 'Decor & plants', 1, 1),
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
  { ...G('pond', 'Pond', 14, 8, 'Outdoors', 'water lake lily'), blocking: true },
  { ...G('pond', 'Large pond', 28, 12, 'Outdoors', 'water lake lily'), id: 'grounds-pond-large', blocking: true },
  { ...G('owl', 'Great owl statue', 4, 2, 'Rituals', 'statue stone giant monument'), blocking: true },
  { ...G('firepit', 'Bonfire pit', 2, 2, 'Rituals', 'fire camp ritual stones'), blocking: true },
  { ...G('bonfire', 'Roaring bonfire', 3, 3, 'Rituals', 'fire camp flames ritual big'), blocking: true },
  { ...G('stonering', 'Stone circle floor', 13, 13, 'Outdoors', 'round flagstone plaza ritual paving'), blocking: false },
  { ...G('flames', 'Bonfire flames', 3, 3, 'Rituals', 'fire flames animated burning coals'), blocking: true },
  G('torch', 'Standing torch', 1, 1, 'Lighting', 'fire flame tiki outside ritual'),
  G('irontorch', 'Iron torch', 1, 1, 'Lighting', 'fire flame metal outside ritual'),
  G('boulder', 'Boulder', 2, 2, 'Outdoors', 'rock stone big moss'),
  G('rockpile', 'Rock pile', 2, 1, 'Outdoors', 'rocks stones'),
  { ...G('pebbles', 'Pebbles', 2, 2, 'Outdoors', 'stones ground scatter'), blocking: false },
  G('stump', 'Tree stump', 1, 1, 'Outdoors', 'wood log seat forest'),
  G('firewood', 'Firewood stack', 2, 1, 'Outdoors', 'logs wood pile camp'),
  G('logbench', 'Log bench', 3, 1, 'Outdoors', 'seat wood camp'),
  G('deadlog', 'Fallen log', 3, 1, 'Outdoors', 'wood forest moss'),
  { ...G('shrooms', 'Glowing mushrooms', 1, 1, 'Outdoors', 'fungi glow cave forest night'), blocking: false },
  { ...G('fern:0', 'Fern', 1, 1, 'Outdoors', 'plant forest bush'), blocking: false },
  { ...G('fern:1', 'Fern (wide)', 1, 1, 'Outdoors', 'plant forest bush'), blocking: false },
  G('totem', 'Owl totem', 1, 1, 'Rituals', 'carved pole wood owl'),
  G('drum', 'Ritual drum', 1, 1, 'Rituals', 'music drum'),
  G('cauldron', 'Cauldron', 1, 1, 'Rituals', 'pot potion brew fire'),
  { ...G('stones', 'Stepping stones', 2, 2, 'Outdoors', 'path flagstone'), blocking: false },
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
  { id: 'Furniture', icon: '▤', categories: ['Office', 'Seating', 'Beds', 'Living room', 'Storage', 'Kitchen', 'Bathroom'] },
  { id: 'Tech & security', icon: '◫', categories: ['Command & monitors', 'Lab equipment', 'Medical', 'Secret base & security'] },
  { id: 'Ceremony', icon: '△', categories: ['Speeches & ceremony', 'Rituals'] },
  { id: 'Decor', icon: '✦', categories: ['Decor & plants', 'Lighting', 'Signs & icons'] },
  { id: 'Outdoors', icon: '♣', categories: ['Terrain', 'Water', 'Fences & memorials', 'Outdoors', 'Building modules', 'Grounds & buildings', 'Vehicles'] },
  { id: 'Effects', icon: '✺', categories: ['Special effects'] },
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

/**
 * Footprint from the art itself, so the floor a piece claims matches what you see: width in whole
 * tiles (32 art pixels each), and depth for pieces seen from above (beds, tables, rugs).
 */
const DEEP = /\b(bed|beds|cot|table|desk|sofa|counter|bench|chest|trunk|crate|case|rug|mat|circle|altar|slab|sarcophagus|car|van|suv|limousine|truck|bus|pickup|minivan|sedan|ambulance|wagon|jeep)\b/i;
function fitFootprint(i: CatalogItem): CatalogItem {
  if (!i.licensed || !i.sprite) return i;
  const sp = sprite(i.sprite);
  if (!sp) return i;
  const k = 32 / artDensity(i.sprite);
  const wT = (sp.width * k) / 32;
  const hT = (sp.height * k) / 32;
  const w = Math.max(1, Math.round(wT));
  const flat = /rug|mat\b|circle|spill|leaves|moss patch/i.test(i.name);
  const h = flat ? Math.max(1, Math.round(hT)) : DEEP.test(i.name) ? Math.max(1, Math.round(hT * 0.6)) : 1;
  return w === i.w && h === i.h ? i : { ...i, w, h };
}

/** Names fixed after the size check. */
const RENAME: Record<string, string> = { 'lic-wb_42': 'Low bench', 'lic-wb_42w': 'Low bench (wood)', 'lic-wb_343': 'Upholstered bench', 'lic-wb_343w': 'Upholstered bench (wood)' };

/** Trees, shrubs and flowers: people walk through them, so clusters never block a path. */
const FOLIAGE = /^(g:(tree|broad|bush)|tree_|wbt_|wbf_\d)|^tree$|^plant$/;
const walkThrough = (it: CatalogItem): CatalogItem => (it.blocking === undefined && (FOLIAGE.test(it.sprite ?? '') || FOLIAGE.test(it.type)) ? { ...it, blocking: false } : it);

export function catalog(): CatalogItem[] {
  const lic = hasLicensed();
  // Licensed trees and cars need the atlas; without it their painted versions stand in.
  const grounds = GROUNDS_ITEMS.filter((i) => lic || !/^g:(tree|car:veh_)/.test(i.sprite ?? ''));
  // Animated special effects (they start out playing all the time; tap one on the map to change when).
  const fx: CatalogItem[] = Object.entries(fxEffects()).map(([id, e]) => ({
    id: `fx-${id}`,
    name: e.name,
    category: 'Special effects' as CatalogCategory,
    type: 'fx' as const,
    ...fxFootprint(e),
    sprite: `fx:${id}`,
    tags: `effect animated animation ${e.group}`,
    group: e.group,
  }));
  return [...PAINTED, ...grounds, ...(lic ? LICENSED.filter((i) => sprite(i.sprite!)).map((i) => fitFootprint(RENAME[i.id] ? { ...i, name: RENAME[i.id], category: 'Seating' } : i)) : []), ...fx].map(recategorise).map(walkThrough);
}

export function searchCatalog(items: CatalogItem[], q: string, category: CatalogCategory | 'All'): CatalogItem[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((i) => (category === 'All' || i.category === category) && words.every((w) => `${i.name} ${i.category} ${i.type} ${i.tags ?? ''}`.toLowerCase().includes(w)));
}

function organizeCollection(item: CatalogItem): CatalogItem {
  const name = item.name.toLowerCase();
  let category = item.category;
  if (category === 'Doors & windows') return item;
  if (item.tags === 'Public Bathroom') category = 'Bathroom';
  else if (/^water/.test(name)) category = 'Water';
  else if (/terrain|^ground (rocks|detail)/.test(name)) category = 'Terrain';
  else if (/fence|headstone|memorial|^grave |burial detail/.test(name)) category = 'Fences & memorials';
  else if (/^office (wall|building|exterior)/.test(name)) category = 'Building modules';
  else if (/^office icons/.test(name)) category = 'Signs & icons';
  else if (item.tags === 'Coastal Furniture') {
    if (/bedroom/.test(name)) category = 'Living room';
    else if (/bed/.test(name)) category = 'Beds';
    else if (/wardrobe|shel/.test(name)) category = 'Storage';
    else if (/armchair|sofa/.test(name)) category = 'Seating';
    else if (/dining/.test(name)) category = 'Kitchen';
  }
  return category === item.category ? item : { ...item, category };
}

/** Public placement palette. Legacy catalog entries still resolve for existing map builders. */
export function facilityCollection(): CatalogItem[] {
  const expanded = collectionEntries();
  if (expanded.length) return expanded.map(entry => ({
    ...L(entry.id, entry.name, entry.category as CatalogCategory, entry.w, entry.h, entry.pack),
    blocking: entry.blocking,
  })).map(organizeCollection);
  return collection.filter(entry => sprite(entry.id)).map(entry => fitFootprint({
    ...L(entry.id, entry.name, entry.category as CatalogCategory, 1, 1, entry.pack),
    blocking: entry.id !== 'ak_bare_tree',
  })).map(organizeCollection);
}
