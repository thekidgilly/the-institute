import { applyFacilityEdit, blankFacility, reviseHall, type Facility, type FacilityObject } from '@institute/shared';
import { hallLayout } from '../game/licensed';

export const HALL_NAME = 'Obsidian Assembly Hall';

/** Each layout coordinate is relative to the inside of the room. */
export function obsidianHall(): Facility {
  const parts = hallLayout();
  if (!parts.length) throw new Error('The hall artwork has not loaded.');
  const margin = 8;
  const width = 45;
  const height = 53;
  const facility = applyFacilityEdit(blankFacility(width + 2 * margin, height + 2 * margin, 'void'), {
    op: 'buildRoom', template: 'empty', name: HALL_NAME, x: margin - 1, y: margin - 1,
    w: width + 2, h: height + 2, wall: 'obsidian', finish: 'obsidian-gold', furnish: false,
  }).facility;
  const room = facility.rooms.find(r => !r.outdoor)!;
  room.purposes = ['social', 'work'];
  const floor = facility.floors[0];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      floor.finish![(margin + y) * floor.width + margin + x] = 'oh-floor-' + (y * width + x);
    }
  }
  const entrance = facility.doors[0];
  entrance.kind = 'gilded';
  for (const tile of entrance.tiles) floor.finish![(tile.y + 1) * floor.width + tile.x] = 'obsidian-gold';
  facility.objects = parts.map((part): FacilityObject => ({
    ...part, x: margin + part.x, y: margin + part.y, id: part.sprite,
    roomId: room.id, floorId: floor.id, type: 'prop',
    spots: / seat /.test(part.label) ? [{
      tile: { x: margin + part.x, y: margin + part.y + 1 }, facing: 'up', activities: ['observe', 'rest'],
    }] : [],
  }));
  // Floor behind the art closed, the stage walked on, a place to speak from (hallRevision.ts).
  return reviseHall(facility);
}
