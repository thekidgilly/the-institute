/**
 * Replaceable asset manifest. Every texture the renderer uses has a key here. By default all
 * of them are drawn procedurally (art/*.ts). To swap in finished art later, put the file in
 * apps/web/public/assets/ and set its URL below; the renderer loads it instead of drawing.
 *
 * Furniture with screens or lamps also gets an `<object key>-emissive` texture (glowing pixels
 * only) drawn additively above the lighting. If you override an object's art, its procedural
 * emissive layer is dropped; supply your own under the `-emissive` key to keep the glow.
 *
 * Characters can also carry their own spriteUrl / portraitUrl in their appearance settings.
 * A replacement character sheet must use the same layout: 3 columns (stand, step, step) x
 * 4 rows (down, left, right, up) of 16x24 frames.
 */
export const ASSET_KEYS = {
  floor: 'facility-floor', // whole painted floor (one image, 16px per tile)
  floorEmissive: 'facility-floor-emissive', // glowing parts of the floor layer, same size, drawn additively
  floorNight: 'facility-floor-night', // lit facade windows, faded in after dusk
  site: 'facility-site', // the whole property around the building (forest, roads, perimeter)
  siteNight: 'facility-site-night', // lamps and lit windows on the grounds, faded in after dusk
  light: 'light-radial',
  lightmap: 'facility-lightmap', // generated every frame by art/lighting.ts; not replaceable
  mote: 'dust-mote',
  doorPanel: (kind: string, vertical: boolean) => `door-${kind}-${vertical ? 'v' : 'h'}`,
  object: (type: string, w: number, h: number, variant = 0) => `obj-${type}-${w}x${h}-${variant}`,
  /** Isometric layers (the renderer since the art-direction change). */
  isoObject: (type: string, w: number, h: number, variant = 0, seed = 0) => `iso-${type}-${w}x${h}-${variant}-${seed}`,
  isoBuilding: 'iso-building-cutaway',
  isoBuildingEmissive: 'iso-building-cutaway-emissive',
  isoExterior: 'iso-building-exterior',
  isoExteriorNight: 'iso-building-exterior-night',
  isoSite: (layer: string, i: number) => `iso-site-${layer}-${i}`,
  isoDoor: (kind: string, along: string, len: number, h: number) => `iso-door-${kind}-${along}-${len}-${h}`,
  character: (appearanceKey: string) => `char-${appearanceKey}`,
} as const;

/** Optional finished art: texture key -> URL. Empty means "draw it procedurally". */
export const ASSET_OVERRIDES: Record<string, string> = {
  // 'facility-floor': 'assets/floor-b3.png',
  // 'obj-sofa-2x1-0': 'assets/sofa.png',
};
