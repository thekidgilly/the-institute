/**
 * Revisions to the Obsidian Assembly Hall pack (private art, installed on the Director's device:
 * the hall painted as one scene and cut into pieces). The pack's layout gives each piece only its
 * anchor row, so most of the floor under its art stayed walkable: people walked behind the
 * backdrop, the walls, the facade and the rows of seats and vanished from view.
 *
 * Worked out from the art (each tile where a standing person would be more than half hidden by a
 * piece drawn in front of them, the hall's walls and facade, and the bits of floor that can't be
 * reached): the floor each piece's art covers, as [dx, dy, w, h] from the piece. Also: the stage
 * and its apron are floor (drawn under people), the hall is a place to observe, and the podium has
 * a place to speak from, behind it, where the speaker shows above the lectern.
 *
 * Applied when a map loads (reviseHall), so halls opened before these revisions get them too.
 */
import type { Facility, FacilityObject } from '../types/facility';

/** Generated from the pack's art (sha256 72aeb484…); see docs/HANDOFF.md. */
const HALL_BLOCKS: Record<string, [number, number, number, number][]> = {
  ak_oh_scene_0: [[-1,0,1,1]],
  ak_oh_scene_1: [[1,0,1,1]],
  ak_oh_scene_2: [[1,0,1,1]],
  ak_oh_scene_4: [[-1,0,1,1]],
  ak_oh_scene_5: [[1,0,1,1]],
  ak_oh_scene_6: [[1,0,1,1]],
  ak_oh_scene_7: [[-1,0,1,1]],
  ak_oh_scene_8: [[-1,0,1,1]],
  ak_oh_scene_9: [[1,0,1,1]],
  ak_oh_scene_11: [[-1,0,1,1]],
  ak_oh_scene_12: [[-1,0,1,1]],
  ak_oh_scene_13: [[1,0,1,1]],
  ak_oh_scene_14: [[0,-1,1,1],[-1,0,1,1]],
  ak_oh_scene_15: [[0,-1,2,1],[1,0,1,1]],
  ak_oh_scene_16: [[0,-1,2,1],[1,0,1,1]],
  ak_oh_scene_17: [[0,-1,1,1]],
  ak_oh_scene_18: [[-1,-1,2,1],[-1,0,1,1]],
  ak_oh_scene_19: [[0,-1,2,1],[1,0,1,1]],
  ak_oh_scene_20: [[0,-1,1,1],[1,0,1,1]],
  ak_oh_scene_21: [[0,-1,1,1],[-1,0,1,1]],
  ak_oh_scene_22: [[-1,-1,2,1],[-1,0,1,1]],
  ak_oh_scene_23: [[0,-1,2,1],[1,0,1,1]],
  ak_oh_scene_24: [[0,-1,1,1]],
  ak_oh_scene_25: [[-1,-1,2,1],[-1,0,1,1]],
  ak_oh_scene_26: [[-1,-1,2,1],[-1,0,1,1]],
  ak_oh_scene_27: [[0,-1,1,1],[1,0,1,1]],
  ak_oh_scene_28: [[-1,0,1,1]],
  ak_oh_scene_29: [[1,0,1,1]],
  ak_oh_scene_30: [[1,0,1,1]],
  ak_oh_scene_32: [[-1,0,1,1]],
  ak_oh_scene_33: [[1,0,1,1]],
  ak_oh_scene_36: [[-1,0,1,1]],
  ak_oh_scene_37: [[1,0,1,1]],
  ak_oh_scene_39: [[-1,0,1,1]],
  ak_oh_scene_40: [[-1,0,1,1]],
  ak_oh_scene_41: [[1,0,1,1]],
  ak_oh_scene_42: [[0,-1,1,1],[-1,0,1,1]],
  ak_oh_scene_43: [[0,-1,2,1],[1,0,1,1]],
  ak_oh_scene_44: [[0,-1,1,1],[1,0,1,1]],
  ak_oh_scene_45: [[0,-1,1,1]],
  ak_oh_scene_46: [[-1,-1,2,1],[-1,0,1,1]],
  ak_oh_scene_47: [[0,-1,2,1],[1,0,1,1]],
  ak_oh_scene_48: [[0,-1,1,1],[1,0,1,1]],
  ak_oh_scene_49: [[0,-1,1,1],[-1,0,1,1]],
  ak_oh_scene_50: [[-1,-1,2,1],[-1,0,1,1]],
  ak_oh_scene_51: [[0,-1,2,1],[1,0,1,1]],
  ak_oh_scene_52: [[0,-1,1,1]],
  ak_oh_scene_53: [[0,-1,1,1],[-1,0,1,1]],
  ak_oh_scene_54: [[-1,-1,2,1],[-1,0,1,1]],
  ak_oh_scene_55: [[0,-1,1,1],[1,0,1,1]],
  ak_oh_scene_56: [[-1,0,1,1]],
  ak_oh_scene_57: [[1,0,1,1]],
  ak_oh_scene_58: [[1,0,1,1]],
  ak_oh_scene_60: [[-1,0,1,1]],
  ak_oh_scene_61: [[1,0,1,1]],
  ak_oh_scene_64: [[-1,0,1,1]],
  ak_oh_scene_65: [[1,0,1,1]],
  ak_oh_scene_67: [[-1,0,1,1]],
  ak_oh_scene_68: [[-1,0,1,1]],
  ak_oh_scene_69: [[1,0,1,1]],
  ak_oh_scene_70: [[-1,0,1,1]],
  ak_oh_scene_71: [[1,0,1,1]],
  ak_oh_scene_72: [[0,-1,1,1],[1,0,1,1]],
  ak_oh_scene_73: [[0,-1,1,1]],
  ak_oh_scene_74: [[-1,0,1,1]],
  ak_oh_scene_75: [[1,0,1,1]],
  ak_oh_scene_76: [[0,-1,1,1],[1,0,1,1]],
  ak_oh_scene_77: [[0,-1,1,1],[-1,0,1,1]],
  ak_oh_scene_78: [[-1,0,1,1]],
  ak_oh_scene_79: [[0,-1,1,1],[1,0,1,1]],
  ak_oh_scene_80: [[0,-1,1,1]],
  ak_oh_scene_81: [[0,-1,1,1],[-1,0,1,1]],
  ak_oh_scene_82: [[-1,0,1,1]],
  ak_oh_scene_83: [[0,-1,1,1],[1,0,1,1]],
  ak_oh_scene_84: [[-1,-1,2,1],[-1,0,1,1]],
  ak_oh_scene_85: [[0,-1,2,1],[1,0,1,1]],
  ak_oh_scene_86: [[0,-1,2,1],[1,0,1,1]],
  ak_oh_scene_87: [[0,-1,1,1]],
  ak_oh_scene_88: [[-1,-1,2,1],[-1,0,1,1]],
  ak_oh_scene_89: [[0,-1,2,1],[1,0,1,1]],
  ak_oh_scene_90: [[0,-1,1,1],[1,0,1,1]],
  ak_oh_scene_91: [[0,-1,1,1],[-1,0,1,1]],
  ak_oh_scene_92: [[-1,-1,2,1],[-1,0,1,1]],
  ak_oh_scene_93: [[0,-1,2,1],[1,0,1,1]],
  ak_oh_scene_94: [[0,-1,1,1]],
  ak_oh_scene_95: [[-1,-1,2,1],[-1,0,1,1]],
  ak_oh_scene_96: [[-1,-1,2,1],[-1,0,1,1]],
  ak_oh_scene_97: [[0,-1,2,1],[1,0,1,1]],
  ak_oh_scene_98: [[-1,0,1,1]],
  ak_oh_scene_99: [[1,0,1,1]],
  ak_oh_scene_100: [[1,0,1,1]],
  ak_oh_scene_102: [[-1,0,1,1]],
  ak_oh_scene_103: [[1,0,1,1]],
  ak_oh_scene_104: [[1,0,1,1]],
  ak_oh_scene_105: [[-1,0,1,1]],
  ak_oh_scene_106: [[-1,0,1,1]],
  ak_oh_scene_107: [[1,0,1,1]],
  ak_oh_scene_109: [[-1,0,1,1]],
  ak_oh_scene_110: [[-1,0,1,1]],
  ak_oh_scene_111: [[1,0,1,1]],
  ak_oh_scene_113: [[-1,-3,2,1],[-1,-2,1,1],[-1,0,1,1]],
  ak_oh_scene_114: [[0,-3,2,1],[1,-2,1,1],[1,0,1,1]],
  // The podium: the floor right behind it, where its art hides anyone (the speaker stands a row
  // further back, head and shoulders over it, and gets there round its sides).
  ak_oh_scene_112: [[0,-1,3,1],[1,-2,1,1]],
  ak_oh_scene_115: [[-1,-4,3,3],[-1,-1,1,3]],
  ak_oh_scene_116: [[0,-4,3,3],[-1,-3,1,2],[2,-1,1,3],[-1,0,1,2]],
  ak_oh_scene_117: [[-1,-3,2,3],[-1,0,1,1]],
  ak_oh_scene_118: [[0,-3,2,3],[1,0,1,1]],
  ak_oh_scene_119: [[-1,-4,3,4],[-1,0,1,1]],
  ak_oh_scene_120: [[0,-4,3,4],[2,0,1,1]],
  // The double entrance: closed either side of the doorway, open through it (to the hall's door).
  ak_oh_scene_121: [[1,-9,2,11],[5,-9,3,11],[0,-8,1,10],[8,-8,1,10],[-3,1,3,1],[9,1,2,1]],
  ak_oh_scene_122: [[0,-7,3,7],[-1,-6,1,7]],
  ak_oh_scene_123: [[0,-7,3,7],[-1,-6,1,7]],
  ak_oh_scene_124: [[4,-6,1,6],[-1,-5,5,4],[5,-5,5,4],[1,-1,3,1],[5,-1,3,1]],
  ak_oh_scene_125: [[-1,-7,9,1],[-1,-6,4,6],[-1,0,1,1]],
  ak_oh_scene_126: [[7,-8,1,9],[-1,-7,8,1],[4,-6,3,6]],
  ak_oh_scene_127: [[-1,-10,5,2],[-1,-8,4,5],[2,-3,1,3]],
  ak_oh_scene_128: [[0,-10,4,7],[0,-3,1,1]],
  ak_oh_scene_131: [[-1,-16,9,6],[-1,-10,4,1],[6,-10,2,8],[-1,-9,3,10],[2,-2,4,3]],
  ak_oh_scene_132: [[-1,-11,27,3],[4,-8,18,1],[4,-7,17,1]],
  ak_oh_scene_133: [[-1,-16,9,6],[-1,-10,2,1],[4,-10,4,11],[-1,-9,1,7],[1,-2,3,3]],
  ak_oh_scene_134: [[-1,-1,4,23],[-1,22,3,5]],
  ak_oh_scene_135: [[-1,-1,4,23],[0,22,3,5]],
  ak_oh_scene_136: [[-1,-6,18,7],[-1,1,15,1]],
  ak_oh_scene_137: [[-1,-6,18,7],[1,1,16,1]],
};

/** The stage and its apron: floor to stand on, drawn under people. */
export const HALL_FLAT = ['ak_oh_scene_129', 'ak_oh_scene_138'];
/** The podium, and where its speaker stands (from the podium's x, y), facing the hall. */
export const HALL_PODIUM = 'ak_oh_scene_112';
const SPEAKER = { dx: 1, dy: -3 };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A hall piece's revisions, or null for anything else. */
function revise(o: FacilityObject): FacilityObject | null {
  if (!o.sprite || !o.sprite.includes('oh_scene_')) return null;
  const blocks = HALL_BLOCKS[o.sprite];
  let next: FacilityObject | null = null;
  if (blocks && !same(o.blocks, blocks)) next = { ...o, blocks: blocks.map((b) => [...b] as [number, number, number, number]) };
  if (o.sprite === HALL_PODIUM) {
    const tile = { x: o.x + SPEAKER.dx, y: o.y + SPEAKER.dy };
    const spot = { tile, facing: 'down' as const, activities: ['observe' as const, 'work' as const] };
    if (!(o.spots ?? []).some((s) => s.tile.x === tile.x && s.tile.y === tile.y)) next = { ...(next ?? o), spots: [...(o.spots ?? []), spot] };
  }
  // Seats: sat in facing the stage, from the row behind (a spot on the tile below the seat).
  if (/ seat /.test(` ${o.label ?? ''} `) && !(o.spots ?? []).length) next = { ...(next ?? o), spots: [{ tile: { x: o.x, y: o.y + 1 }, facing: 'up', activities: ['observe', 'rest'] }] };
  return next;
}

/** Apply the revisions to a facility with hall pieces in it (the same facility when nothing changes). */
export function reviseHall(f: Facility): Facility {
  let changed = false;
  const objects = f.objects.map((o) => {
    const r = revise(o);
    if (r) changed = true;
    return r ?? o;
  });
  // The hall is a place to watch from (the seats, the podium).
  const podium = objects.find((o) => o.sprite === HALL_PODIUM);
  let rooms = f.rooms;
  if (podium) {
    const room = f.rooms.find((r) => r.id === podium.roomId);
    if (room && !room.purposes.includes('observe')) {
      rooms = f.rooms.map((r) => (r === room ? { ...r, purposes: [...r.purposes, 'observe'] } : r));
      changed = true;
    }
  }
  return changed ? { ...f, objects, rooms } : f;
}
