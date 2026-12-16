/**
 * The Obsidian Assembly Hall pack's free-standing pieces were cut from its scene as rectangles, with
 * the backdrop, curtains, columns and floor behind them painted in: anyone standing beside one was
 * cut off by a block of background. These are the pieces' own shapes (silhouettes worked out from
 * the art, not the art itself, which stays on the Director's device): what lies outside them is
 * made clear when the piece's picture is made (licensed.ts).
 *
 * Each entry: the frame's width and height, then the shape as alternating run lengths over its
 * pixels row by row (base 36), starting with a clear run.
 */
const CUTOUTS: Record<string, [number, number, string]> = {
  // Eye podium
  ak_oh_scene_112: [58, 64, '21,t,t,t,t,t,i,1d,9,1d,9,1d,9,1d,9,1d,9,1d,9,1d,9,1d,9,1d,9,1d,9,1d,9,1d,9,1d,9,1d,c,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,f,17,e,19,d,19,d,19,d,19,d,19,d,19,d,19,d,19,d,19,d,19,d,19,d,19,d,19,7'],
  // West candelabrum
  ak_oh_scene_113: [36, 78, 'e,5,v,5,v,6,t,8,s,8,s,8,s,8,6,1,e,1,6,8,5,3,c,3,5,8,5,4,a,4,5,8,4,5,a,4,5,8,4,5,a,4,5,8,4,6,9,5,4,8,4,5,9,7,3,8,3,7,8,7,3,8,2,9,7,7,3,8,2,8,8,6,4,8,3,6,9,6,4,8,3,6,9,6,4,8,4,5,9,6,4,8,4,5,9,6,4,8,4,5,9,6,3,a,3,5,9,6,3,a,3,5,9,6,4,8,4,5,9,6,5,6,5,5,9,6,5,5,6,5,9,6,6,4,6,5,9,6,6,4,6,5,9,7,5,4,5,7,8,7,3,6,5,7,9,5,3,9,4,5,b,3,3,c,4,2,b,4,3,d,2,4,9,6,1,e,2,4,a,q,b,o,d,6,2,6,3,4,g,2,6,3,6,3,o,4,6,1,o,5,w,4,w,4,v,6,v,4,x,2,x,4,w,4,w,4,w,4,w,4,w,4,w,4,w,4,w,4,w,4,w,4,w,4,w,4,w,4,w,4,v,6,u,6,v,4,w,3,w,6,t,8,r,c,m,f,k,g,j,i,i,h,k,f,l,g,l,f,p,5,4,1,r,4,x,2,1i'],
  // East candelabrum
  ak_oh_scene_114: [38, 78, 'g,4,y,5,w,6,w,7,u,9,u,8,t,8,6,1,n,8,5,3,e,3,5,8,5,3,d,5,4,8,5,4,c,5,4,8,5,4,b,7,3,8,4,5,c,6,4,7,4,5,b,8,3,6,5,6,a,8,3,6,4,8,9,7,4,7,3,7,a,7,4,6,5,5,b,7,4,6,5,5,c,6,4,6,5,5,c,6,4,6,5,5,c,6,4,6,5,5,c,6,3,8,4,5,c,6,3,9,3,5,c,6,4,7,4,5,c,6,5,4,6,5,c,6,5,4,6,5,c,6,5,4,6,5,c,6,5,4,6,6,a,8,4,4,5,7,a,7,3,8,4,6,b,4,4,a,4,4,d,3,3,b,4,4,c,5,2,3,1,4,1,3,3,4,c,q,c,p,e,n,g,5,2,7,3,4,h,4,5,4,5,2,j,2,6,4,y,4,y,3,y,5,x,6,x,4,y,4,y,4,y,4,y,4,y,4,y,4,y,4,y,4,y,4,y,4,y,4,y,4,y,4,y,4,y,4,x,5,w,7,w,6,x,4,y,3,y,5,v,8,t,a,s,a,p,3,1,a,1,1,l,i,l,h,m,f,n,g,n,f,r,6,3,1,u,3,2m'],
  // West armillary
  ak_oh_scene_115: [52, 111, 'ar,6,1,1,15,f,z,j,v,n,s,p,q,r,o,t,m,v,k,x,i,z,h,10,f,11,f,12,e,12,d,13,c,15,a,17,8,19,7,1a,5,1c,3,1d,3,1d,3,1d,4,1c,5,1b,5,1a,7,18,9,16,c,13,e,10,h,y,h,v,2,1,h,4,2,p,m,2,4,m,5,1,k,1,2,m,5,3,i,r,2,5,i,x,k,v,m,t,o,r,q,p,u,l,w,i,10,e,r,10,f,12,e,12,e,12,e,12,e,12,e,12,e,12,e,12,e,12,e,12,e,12,e,12,e,12,e,12,e,12,e,12,e,12,e,12,e,12,e,12,e,12,f,10,h,x,j,x,j,x,j,x,j,x,j,x,j,x,j,x,j,x,j,x,j,x,j,x,j,x,j,x,j,x,j,x,j,x,1,1,h,10,g,10,g,10,g,10,g,10,g,10,g,10,g,10,g,10,f,11,e,12,e,12,d,13,d,13,d,13,d,13,d,13,d,13,d,13,d,13,5'],
  // East armillary
  ak_oh_scene_116: [54, 111, 'b9,4,19,f,11,j,x,n,u,p,s,r,q,t,o,v,m,x,k,z,j,z,i,11,h,12,g,12,f,13,e,15,c,17,a,19,8,1b,7,1c,5,1d,5,1d,5,1d,5,1c,7,1a,8,19,a,17,c,15,e,13,g,z,1,1,i,x,m,u,n,q,2,2,o,p,4,2,o,p,2,4,1,1,m,x,l,x,m,v,o,t,r,q,t,o,v,l,z,f,1,2,12,c,t,13,e,15,d,15,d,15,d,15,d,15,d,15,d,15,d,15,d,15,d,15,d,15,d,15,d,15,d,15,d,15,d,15,d,15,d,15,d,15,d,15,d,15,e,13,h,10,i,10,i,10,i,10,i,10,i,10,i,10,i,10,i,10,i,10,i,10,i,10,i,10,i,10,i,10,i,10,i,10,i,10,i,10,i,10,i,10,i,10,h,11,g,12,g,12,g,12,g,13,f,13,f,13,f,13,f,14,e,14,e,14,e,14,e,14,e,14,e,14,4'],
  // West stage plant
  ak_oh_scene_117: [35, 80, '90,3,1,1,1,6,4,2,g,e,1,5,f,j,h,i,h,j,f,l,d,l,e,l,f,m,c,o,9,q,8,r,8,q,a,q,a,q,9,q,8,r,8,q,8,p,a,q,8,s,8,s,8,r,5,1,2,q,5,v,4,w,3,w,4,1,1,u,6,s,6,t,6,u,5,t,5,t,6,u,5,v,5,u,5,u,4,u,5,u,5,u,5,v,5,n,1,5,9,k,1,1,2,1,a,n,b,g,1,8,9,h,2,2,2,4,8,g,7,4,8,g,7,4,8,h,3,7,8,r,8,r,8,r,7,s,7,s,8,r,8,r,8,r,8,r,8,q,a,p,b,o,c,m,d,l,f,j,f,l,d,m,e,l,f,j,i,f,l,d,p,b,9'],
  // East stage plant
  ak_oh_scene_118: [39, 80, 'b7,1,1,1,2,5,s,e,o,g,m,l,h,n,g,m,i,l,g,o,e,q,d,r,d,r,d,q,c,q,d,q,c,n,1,2,c,s,b,t,b,s,c,r,b,s,a,p,1,2,b,p,1,2,c,s,a,u,8,v,8,u,a,t,a,t,a,u,8,v,9,u,a,s,a,m,2,5,9,o,2,5,9,o,2,4,b,m,3,2,b,m,g,m,h,n,g,n,f,p,f,o,i,l,h,m,1,2,d,h,2,3,1,4,c,g,7,4,c,g,5,6,c,j,1,7,c,r,d,q,c,r,c,r,c,r,c,r,c,r,c,r,c,r,d,p,e,p,e,o,g,m,j,k,j,k,j,l,h,m,h,l,j,i,n,f,p,d,p,b,f'],
  // West entrance plant
  ak_oh_scene_119: [43, 87, '6l,1,15,3,13,5,10,8,w,b,1,4,q,i,p,i,o,k,n,l,m,l,k,n,j,p,h,r,g,s,f,s,g,q,i,o,i,q,g,s,e,t,d,v,d,u,e,u,g,q,h,q,e,u,c,u,c,u,c,w,b,x,b,v,d,u,f,1,1,r,g,q,h,q,h,r,h,q,i,p,i,o,j,p,h,q,e,1,2,p,e,s,e,t,d,v,d,u,d,v,c,3,1,q,c,u,c,5,1,o,d,5,1,p,d,3,2,p,j,n,k,5,1,g,i,3,1,3,2,g,h,5,5,h,g,5,5,h,h,4,6,h,g,7,3,g,h,q,h,q,i,p,i,p,h,q,h,p,i,p,i,p,i,p,j,o,j,o,k,n,l,n,l,m,m,l,n,k,m,l,l,m,m,g,2,2,o,e,u,c,y,7,1n'],
  // East entrance plant
  ak_oh_scene_120: [42, 87, '7h,3,12,5,11,6,v,3,2,6,t,e,1,2,o,j,n,j,o,h,r,h,l,m,j,o,h,q,g,r,f,s,f,r,h,o,g,s,d,u,b,v,b,v,b,u,d,s,e,t,c,v,a,w,a,w,a,v,b,v,b,v,c,u,c,u,b,w,a,r,1,3,b,r,f,u,d,u,c,v,a,v,b,s,f,q,g,q,f,t,d,u,d,u,c,v,a,o,1,7,a,p,1,5,b,r,2,1,d,s,d,u,c,u,d,o,1,3,h,f,1,5,1,1,i,g,2,3,1,3,g,g,7,4,f,h,6,5,f,f,6,5,g,f,2,1,2,6,g,p,h,p,h,p,h,q,g,q,g,q,g,q,g,q,h,o,i,o,i,n,j,m,j,m,k,l,l,k,m,k,m,l,l,l,m,2,2,g,r,e,t,b,x,7,1q'],
  // West standard
  ak_oh_scene_122: [63, 145, '8,3,k,1,m,1,1,1,6,2,1,56,3,2,1,1k,8,1j,8,1f,c,1e,d,1e,d,1e,d,1e,d,1e,d,1e,d,1e,d,1e,d,1e,d,1e,d,1e,d,1e,d,1f,c,1f,c,1f,c,1e,d,1e,d,1e,d,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1e,d,1e,d,1e,d,1e,d,1e,d,1f,c,1e,d,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1e,d,1e,d,1e,d,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1f,c,1e,d,1e,d,1e,d,1e,c,1g,c,1e,e,1c,g,1a,i,18,k,16,m,14,n,14,o,12,q,10,s,y,t,x,u,w,y,s,10,q,11,q,12,o,14,m,16,k,18,j,19,h,1b,f,1c,e,1e,c,1g,a,1i,8,1k,6,s'],
  // East standard
  ak_oh_scene_123: [62, 145, '1q,1d,1,b,1,3f,3,1n,4,1j,2,1,6,1g,b,1f,b,1f,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,b,1f,b,1f,b,1f,b,1f,b,1f,b,1f,b,1f,b,1f,b,1f,b,1f,b,1f,b,1f,b,1f,c,1e,b,1f,c,1e,c,1e,c,1e,c,1e,c,1f,b,1f,b,1f,a,1g,a,1g,a,1g,a,1g,a,1g,a,1f,b,1f,b,1f,b,1f,b,1f,b,1f,b,1f,b,1f,c,1e,b,1f,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,c,1e,b,1f,b,1f,b,1f,b,1f,b,1f,b,1f,b,1f,b,1f,b,1f,b,1f,b,1f,c,1e,c,1e,c,1e,b,1f,c,1e,c,1e,c,1e,b,1f,b,1f,b,1f,c,1e,b,1f,b,1f,b,1f,c,1e,c,1e,c,1e,c,1e,c,1e,b,1f,b,1f,c,1e,d,1c,f,1a,h,18,j,17,k,15,m,13,o,11,q,z,s,x,t,w,v,u,x,t,y,r,10,p,11,o,13,m,15,k,17,j,18,h,19,g,1c,d,1e,b,1g,9,1h,8,1j,6,r'],
};

/** Clear what lies outside a hall piece's own shape (when it is one of these and the size fits). */
export function cutOutHallPiece(name: string, canvas: HTMLCanvasElement): void {
  const c = CUTOUTS[name];
  if (!c || c[0] !== canvas.width || c[1] !== canvas.height) return;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const img = ctx.getImageData(0, 0, c[0], c[1]);
  let i = 0;
  let keep = false;
  for (const run of c[2].split(',')) {
    const n = parseInt(run, 36);
    if (!keep) for (let k = i; k < i + n; k++) img.data[k * 4 + 3] = 0;
    i += n;
    keep = !keep;
  }
  ctx.putImageData(img, 0, 0);
}

/** Does this hall piece (at this frame size) have a cut-out? */
export const hasHallCutout = (name: string, w: number, h: number): boolean => CUTOUTS[name]?.[0] === w && CUTOUTS[name]?.[1] === h;

/** Pieces with a cut-out (for tests). */
export const hallCutoutNames = (): string[] => Object.keys(CUTOUTS);

/** How much of a cut-out piece is its own (for tests): kept pixels / all. */
export function hallCutoutCover(name: string): number {
  const c = CUTOUTS[name];
  if (!c) return 1;
  let kept = 0;
  let all = 0;
  let keep = false;
  for (const run of c[2].split(',')) {
    const n = parseInt(run, 36);
    if (keep) kept += n;
    all += n;
    keep = !keep;
  }
  // A shape that doesn't fill its frame exactly is broken: report nothing kept.
  return all === c[0] * c[1] ? kept / all : 0;
}
