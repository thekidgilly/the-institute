import { TILE, type FacilityFloor } from '../types/facility';

export const CAMERA_SPRITE = 'ak_goat_security_camera';
// Saved variant zero is a loose camera. Positive variants index the lens direction.
export const CAMERA_FACES = [[0,0],[0,1],[0,-1],[1,0],[-1,0]] as const;

export function cameraFaces(floor: FacilityFloor, x: number, y: number): number[] {
  const tile = (tx: number, ty: number) => tx >= 0 && ty >= 0 && tx < floor.width && ty < floor.height ? floor.tiles[ty * floor.width + tx] : TILE.ROCK;
  if (tile(x,y) !== TILE.WALL) return [];
  return [1,2,3,4].filter(face => {
    const [dx,dy] = CAMERA_FACES[face];
    const t = tile(x+dx,y+dy);
    return t === TILE.FLOOR || t === TILE.HALL;
  });
}
