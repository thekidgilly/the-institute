/**
 * The main building in isometric pixel art.
 *
 * Two looks, cross-faded by the scene with zoom:
 * - cutaway (close): floors with every room's own finish, back walls standing full height with
 *   the room's wall finish (wainscot, rails, panelling, tile, block, steel), front walls cut low
 *   so the interiors stay readable, clipped hedges around the open-air areas, glass partitions.
 * - exterior (far): the building as architecture. Board-formed concrete facades with tall dark
 *   window bands and fins, a parapeted roof with membrane seams, HVAC units, exhaust stacks,
 *   skylights over the big halls and an antenna mast. Windows glow at night (night layer).
 *
 * Floors are resampled from the existing top-down floor art (each room's finish), which turns its
 * square pixel pattern into clean 2:1 isometric diamonds.
 */
import { TILE, type Facility, type FacilityFloor, type RoomTheme } from '@institute/shared';
import { indoorAreas, isBuildingWall, outdoorAreas, T, themeMap, WALL } from '../art/facilityArt';
import { hash, shade } from '../art/palette';
import { PixelBuffer, rgb, type RGB } from '../art/pixelBuffer';
import { HH, HW, tileAtF, WALL_H, WALL_LOW, wallIsTall } from './iso';
import { bufferToCanvas, isoBox, isoQuad, OUTLINE, type FaceFn } from './isoPaint';

export interface BuildingLayers {
  /** Floors and cut-away walls (drawn under people and furniture). */
  cutaway: HTMLCanvasElement;
  cutawayEmissive: HTMLCanvasElement;
  /** Full facades and roof (drawn over everything inside, faded in when zoomed out). */
  exterior: HTMLCanvasElement;
  exteriorNight: HTMLCanvasElement;
  /** Light lines on the facades and roof (shown day and night). */
  exteriorGlow: HTMLCanvasElement;
  /** Interior-only view: floors with every wall cut low. */
  open: HTMLCanvasElement;
  /** World-pixel position of the canvases' top-left corner. */
  x: number;
  y: number;
}

/** Roof height above the floor. */
export const ROOF_H = WALL_H + 6;
const walkable = (t: number) => t === TILE.FLOOR || t === TILE.HALL || t === TILE.DOOR;

function wallFaceFn(theme: RoomTheme, h: number, tall: boolean): FaceFn {
  const s = WALL[theme] ?? WALL.hallway;
  const upper = rgb(s.upper);
  const lower = rgb(s.lower);
  const trim = rgb(s.trim);
  const upperDim = rgb(shade(s.upper, -0.12));
  const lowerDim = rgb(shade(s.lower, -0.14));
  const lit = rgb(shade(s.upper, 0.16));
  const skirt = rgb(shade(s.lower, -0.4));
  const rail = Math.round(h * 0.58);
  return (u, v, U) => {
    if (v >= h - 2) return skirt;
    if (!tall) return v === 0 ? lit : lower;
    if (v === rail) return trim;
    if (v === rail + 1) return rgb(shade(s.trim, -0.3));
    const up = v < rail;
    const base = up ? upper : lower;
    const dimC = up ? upperDim : lowerDim;
    switch (s.kind) {
      case 'block':
        return v % 5 === 4 || (u + (Math.floor(v / 5) % 2) * 4) % 9 === 0 ? dimC : base;
      case 'wood':
        return u % 6 === 0 ? dimC : !up && v % 6 === 0 ? dimC : base;
      case 'acoustic':
        return up && (u % 5 === 0 || v % 5 === 0) ? dimC : base;
      case 'tile':
        return u % 4 === 0 || v % 4 === 0 ? rgb(shade(up ? s.upper : s.lower, 0.08)) : base;
      case 'steel':
        return u % 10 === 0 ? dimC : up && v === 3 ? rgb(shade(s.trim, 0.1)) : (u + v) % 17 === 0 ? lit : base;
      case 'padded':
        return (u % 6 === 3 && v % 6 === 3) ? dimC : (u % 6 === 0 || v % 6 === 0) ? rgb(shade(s.upper, -0.06)) : base;
      case 'paper':
        return up && (u + v) % 7 === 0 ? dimC : !up && u % 5 === 0 ? dimC : base;
      case 'shelves':
        if (up && v % 6 !== 0 && u % 3 !== 0) return rgb(['#7a3a2e', '#3f5c6e', '#6e6a3a', '#4a6a3f', '#8a6a3c'][(u * 7 + Math.floor(v / 6) * 3) % 5]);
        return up ? rgb('#3a2214') : base;
      default:
        return v === 0 ? lit : u % 32 === 0 ? dimC : base;
    }
  };
}

/**
 * The exterior of a classified installation: a black smoked-glass curtain wall on a concrete plinth,
 * anodised mullions and fins, a parapet with a cyan light line and a second line just above the
 * plinth. Light lines go to `glow` (shown day and night); lit offices go to `night`.
 */
function facadeFn(h: number, seed: number, night: ((u: number, v: number) => void) | null, glow: ((u: number, v: number) => void) | null = null): FaceFn {
  const glass = rgb('#0e1820');
  const glassB = rgb('#132430');
  const sky = rgb('#2c4a5c');
  const skyHi = rgb('#4a7488');
  const mull = rgb('#262e34');
  const panel = rgb('#161c21');
  const cap = rgb('#1e2328');
  const capHi = rgb('#3a434a');
  const cyan = rgb('#58e6ff');
  const plinth = rgb('#8a8e92');
  const plinthHi = rgb('#a8acb0');
  const plinthLo = rgb('#6a6e72');
  return (u, v, U, V) => {
    if (v === 0) return capHi;
    if (v <= 2) {
      if (v === 2) {
        glow?.(u, v);
        return cyan;
      }
      return cap;
    }
    if (v >= V - 4) return v === V - 4 ? plinthHi : v === V - 1 ? plinthLo : plinth;
    if (v === V - 6) {
      glow?.(u, v);
      return rgb('#3ac8e8');
    }
    if (v === V - 5 || v === V - 7) return cap;
    // Curtain wall: 8-px bays, a transom every 10 px, some bays solid black panels.
    const bay = Math.floor((u + seed * 5) / 8);
    if (u % 8 === 0) return mull;
    if ((v - 3) % 10 === 0) return mull;
    const solid = hash(bay, seed, 11) > 0.72;
    if (solid) return (u + v) % 6 === 0 ? mull : panel;
    if (night && hash(bay, Math.floor((v - 3) / 10) + seed * 3, 13) > 0.55) night(u, v);
    const streak = (u - Math.floor(v * 0.6) + seed * 7) % 21;
    if (streak === 0 || streak === 1) return skyHi;
    if (streak < 5) return sky;
    return v % 2 ? glass : glassB;
  };
}

export function paintBuilding(facility: Facility, floor: FacilityFloor, floorBase: HTMLCanvasElement, floorEmissive: HTMLCanvasElement): BuildingLayers {
  const FW = floor.width;
  const FH = floor.height;
  const pad = 4;
  const W = (FW + FH) * HW + pad * 2;
  const top = ROOF_H + 24 + pad;
  const H = (FW + FH) * HH + top + pad;
  // World pixel of buffer (0,0): iso(0, FH) is the left-most point.
  const OX = FH * HW + pad;
  const OY = top;
  const themes = themeMap(facility);
  const indoor = indoorAreas(facility);
  const outdoor = outdoorAreas(facility);
  const areaOf = (x: number, y: number) => (x < 0 || y < 0 || x >= FW || y >= FH ? '' : floor.areas[y * FW + x]);
  const themeOf = (x: number, y: number): RoomTheme | null => {
    const t = tileAtF(floor, x, y);
    if (!walkable(t)) return null;
    const a = areaOf(x, y);
    if (outdoor.has(a)) return null;
    return t === TILE.FLOOR ? (themes.get(a) ?? 'interview') : 'hallway';
  };

  // ---- 1. Floors, resampled from the top-down art.
  const cut = new PixelBuffer(W, H);
  const cutEm = new PixelBuffer(W, H);
  const src = floorBase.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, floorBase.width, floorBase.height).data;
  const srcE = floorEmissive.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, floorEmissive.width, floorEmissive.height).data;
  const SW = floorBase.width;
  for (let Y = 0; Y < H; Y++)
    for (let X = 0; X < W; X++) {
      const px = X - OX;
      const py = Y - OY;
      const fx = (px / HW + py / HH) / 2;
      const fy = (py / HH - px / HW) / 2;
      const tx = Math.floor(fx);
      const ty = Math.floor(fy);
      if (tx < 0 || ty < 0 || tx >= FW || ty >= FH || !walkable(floor.tiles[ty * FW + tx])) continue;
      const sx = Math.min(SW - 1, Math.floor(fx * T));
      const sy = Math.min(floorBase.height - 1, Math.floor(fy * T));
      const i = (sy * SW + sx) * 4;
      if (src[i + 3]) cut.set(X, Y, [src[i], src[i + 1], src[i + 2]]);
      if (srcE[i + 3] > 20) cutEm.set(X, Y, [srcE[i], srcE[i + 1], srcE[i + 2]]);
    }

  // ---- 2. Contact shadows along the foot of tall walls (soft ambient occlusion on the floor).
  for (let y = 0; y < FH; y++)
    for (let x = 0; x < FW; x++) {
      if (!walkable(tileAtF(floor, x, y))) continue;
      const nWall = !walkable(tileAtF(floor, x, y - 1)) && tileAtF(floor, x, y - 1) !== TILE.ROCK;
      const wWall = !walkable(tileAtF(floor, x - 1, y)) && tileAtF(floor, x - 1, y) !== TILE.ROCK;
      if (!nWall && !wWall) continue;
      const ox = OX + (x - y) * HW;
      const oy = OY + (x + y) * HH;
      if (nWall) isoQuad(cut, ox, oy, 1, 0.3, [10, 12, 14], 0.22);
      if (wWall) isoQuad(cut, ox, oy, 0.3, 1, [10, 12, 14], 0.22);
    }

  // The interior-only view: the same floors with every wall cut low.
  const open = new PixelBuffer(W, H);
  open.data.set(cut.data);

  // ---- 3. Walls, hedges and glass, back to front.
  const ext = new PixelBuffer(W, H);
  const extNight = new PixelBuffer(W, H);
  const extGlow = new PixelBuffer(W, H);
  // Roof first, so walls drawn after it stand up through it as parapets.
  // Panelled membrane with service walkways.
  // ---- 4. Roof over every indoor tile, at parapet height, with seams.
  const roofTop: RGB = rgb('#2a2f34');
  const roofSeam: RGB = rgb('#1c2024');
  const roofLit: RGB = rgb('#30363b');
  for (let y = 0; y < FH; y++)
    for (let x = 0; x < FW; x++) {
      const t = floor.tiles[y * FW + x];
      const under = walkable(t) ? !outdoor.has(areaOf(x, y)) : (t === TILE.WALL || t === TILE.GLASS) && isBuildingWall(floor, indoor, x, y);
      if (!under) continue;
      const ox = OX + (x - y) * HW;
      const oy = OY + (x + y) * HH - ROOF_H;
      // Large 4×4 panels with fine seams; every 12th row a lighter service walkway.
      const c = ((x >> 2) + (y >> 2)) % 2 === 0 ? roofTop : roofLit;
      isoQuad(ext, ox, oy, 1, 1, y % 12 === 6 ? rgb('#3c4348') : c);
      if (x % 4 === 0) isoQuad(ext, ox, oy, 0.06, 1, roofSeam);
      if (y % 4 === 0) isoQuad(ext, ox, oy, 1, 0.06, roofSeam);
    }

  const order: { x: number; y: number }[] = [];
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    const t = floor.tiles[y * FW + x];
    if (t === TILE.WALL || t === TILE.GLASS) order.push({ x, y });
  }
  order.sort((a, b) => a.x + a.y - (b.x + b.y) || a.x - b.x);
  const isBldg = (x: number, y: number) => {
    const t = tileAtF(floor, x, y);
    if (t === TILE.ROCK) return false;
    if (t === TILE.WALL || t === TILE.GLASS) return isBuildingWall(floor, indoor, x, y);
    return !outdoor.has(areaOf(x, y));
  };
  const outsideAt = (x: number, y: number) => !isBldg(x, y);

  const hedge = { top: '#4a7a3a', side: '#3a6a30' };
  const hedgeFn: FaceFn = (u, v) => (hash(u >> 1, v >> 1, 7) > 0.7 ? rgb('#5a8a44') : hash(u, v, 9) > 0.85 ? rgb('#2a4a24') : null);
  for (const { x, y } of order) {
    const ox = OX + (x - y) * HW;
    const oy = OY + (x + y) * HH;
    const t = floor.tiles[y * FW + x];
    const bldg = isBuildingWall(floor, indoor, x, y);
    if (!bldg) {
      isoBox(cut, ox, oy, 1, 1, 12, { ...hedge, southFn: hedgeFn, eastFn: hedgeFn, topFn: (u, v) => (hash(u >> 1, v, 3) > 0.6 ? rgb('#6a9a4c') : null) });
      isoBox(open, ox, oy, 1, 1, 8, { ...hedge, southFn: hedgeFn, eastFn: hedgeFn });
      isoBox(ext, ox, oy, 1, 1, 12, { ...hedge, southFn: hedgeFn, eastFn: hedgeFn, topFn: (u, v) => (hash(u >> 1, v, 3) > 0.6 ? rgb('#6a9a4c') : null) });
      continue;
    }
    const tall = wallIsTall(floor, x, y);
    const h = tall ? WALL_H : WALL_LOW;
    const sTheme = themeOf(x, y + 1);
    const eTheme = themeOf(x + 1, y);
    const glass = t === TILE.GLASS;
    const glassFn: FaceFn = (u, v, U, V) => (v < 2 || v > V - 3 || u % 16 === 0 ? rgb('#3a4248') : (u + v) % 11 < 2 ? rgb('#a8d4e8') : rgb('#5a8aa0'));
    const southFn = glass ? glassFn : sTheme ? wallFaceFn(sTheme, h, tall) : facadeFn(h, x + y * 3, null);
    const openSouth = glass ? glassFn : sTheme ? wallFaceFn(sTheme, WALL_LOW, false) : facadeFn(WALL_LOW, x + y * 3, null);
    const openEast = glass ? glassFn : eTheme ? wallFaceFn(eTheme, WALL_LOW, false) : facadeFn(WALL_LOW, x * 5 + y, null);
    const eastFn = glass ? glassFn : eTheme ? wallFaceFn(eTheme, h, tall) : facadeFn(h, x * 5 + y, null);
    // Cut walls show their section: a pale cap, the way a model's cut walls read.
    isoBox(cut, ox, oy, 1, 1, h, {
      top: tall ? '#3e4448' : '#cfcab8',
      side: '#8a8a80',
      southFn: (u, v, U, V) => {
        const c = southFn(u, v, U, V);
        return c ? (glass && !tall ? c : c) : null;
      },
      eastFn: (u, v, U, V) => eastFn(u, v, U, V),
      topFn: tall ? (u, v) => (v <= 1 ? rgb('#5a6064') : null) : undefined,
    });
    isoBox(open, ox, oy, 1, 1, WALL_LOW, { top: '#cfcab8', side: '#8a8a80', southFn: openSouth, eastFn: openEast });
    // Exterior: every building wall full height; outward faces are facade.
    const sOut = outsideAt(x, y + 1);
    const eOut = outsideAt(x + 1, y);
    const nightSet = (dx: number, dy: number) => (u: number, v: number) => extNight.set(dx + u, dy + v, rgb('#ffd890'));
    // Facade night windows: positions computed in face space; mapped by a second pass below.
    const perimeter = sOut || eOut || outsideAt(x, y - 1) || outsideAt(x - 1, y);
    if (perimeter) isoBox(ext, ox, oy, 1, 1, ROOF_H + 3, {
      top: '#2a3036',
      side: '#1e2328',
      southFn: sOut ? facadeFn(ROOF_H + 3, x + y * 3, null) : (u, v) => (v < 2 ? rgb('#3a434a') : rgb('#1e2328')),
      eastFn: eOut ? facadeFn(ROOF_H + 3, x * 5 + y, null) : (u, v) => (v < 2 ? rgb('#323a40') : rgb('#181d21')),
      topFn: (u, v) => (v === 1 ? rgb('#4a555c') : null),
    });
    void nightSet;
    // Lit windows: re-run the facade pattern for the night layer on outward faces.
    for (const [face, out] of [
      ['s', sOut],
      ['e', eOut],
    ] as const) {
      if (!out) continue;
      const seed = face === 's' ? x + y * 3 : x * 5 + y;
      const lit: [number, number][] = [];
      const lines: [number, number][] = [];
      const fn = facadeFn(ROOF_H + 3, seed, (u, v) => lit.push([u, v]), (u, v) => lines.push([u, v]));
      const U = HW;
      for (let u = 0; u < U; u++) for (let v = 0; v < ROOF_H + 3; v++) fn(u, v, U, ROOF_H + 3);
      // Same mapping isoBox uses for its faces.
      const at = (u: number, v: number) => [face === 's' ? ox - HW + u : ox + u, face === 's' ? oy + (HW >> 1) + (u >> 1) - ROOF_H - 3 + v : oy + HW - (u >> 1) - ROOF_H - 3 + v] as const;
      const warm = hash(x, y, 21) > 0.5;
      for (const [u, v] of lit) {
        const [X, Y] = at(u, v);
        extNight.set(X, Y, rgb(warm ? '#ffe2a8' : '#cfeaff'));
      }
      for (const [u, v] of lines) {
        const [X, Y] = at(u, v);
        extGlow.set(X, Y, rgb('#58e6ff'));
      }
    }
  }

  // ---- 5. Rooftop: sensor arrays and light wells over the big halls, louvred plant, a radome,
  // satellite dishes, an antenna farm with beacons, and cameras on the corners.
  const rooms = facility.rooms.filter((r) => !r.outdoor).sort((a, b) => a.bounds.x + a.bounds.y - (b.bounds.x + b.bounds.y));
  const at = (bx: number, by: number) => [OX + (bx - by) * HW, OY + (bx + by) * HH - ROOF_H] as const;
  const glowPx = (X: number, Y: number, c = '#58e6ff') => {
    ext.set(X, Y, rgb(c));
    extGlow.set(X, Y, rgb(c));
  };
  for (const r of rooms) {
    const b = r.bounds;
    const area = b.w * b.h;
    if (r.theme === 'lecture' || r.theme === 'training' || r.theme === 'library' || r.theme === 'cafeteria') {
      // Light wells: glazed strips edged in cyan.
      if (r.theme === 'training') {
        // Rooftop landing pad: dark deck, white H, cyan edge lights.
        const pw = Math.min(8, b.w - 4);
        const [px0, py0] = at(b.x + b.w / 2 - pw / 2, b.y + b.h / 2 - pw / 2);
        isoBox(ext, px0, py0, pw, pw, 2, { top: '#20262a', side: '#2a3036', topFn: (u, v, U) => {
          const lx = u - U / 2;
          const ly = v * 2 - U / 2;
          const inH = (Math.abs(lx + 10) < 2.5 || Math.abs(lx - 10) < 2.5) && Math.abs(ly) < 16 || (Math.abs(ly) < 2.5 && Math.abs(lx) < 10);
          return inH ? rgb('#e8ece8') : null;
        } });
        for (let i = 0; i <= 8; i++) {
          const t = i / 8;
          const corners: [number, number][] = [
            [b.x + b.w / 2 - pw / 2 + pw * t, b.y + b.h / 2 - pw / 2],
            [b.x + b.w / 2 - pw / 2, b.y + b.h / 2 - pw / 2 + pw * t],
            [b.x + b.w / 2 + pw / 2, b.y + b.h / 2 - pw / 2 + pw * t],
            [b.x + b.w / 2 - pw / 2 + pw * t, b.y + b.h / 2 + pw / 2],
          ];
          for (const [cx2, cy2] of corners) {
            const [X, Y] = at(cx2, cy2);
            glowPx(Math.round(X), Math.round(Y) - 2);
          }
        }
      } else
        for (let i = 2; i < b.w - 3; i += 6) {
          // Flush glazed light wells framed in cyan.
          const [sx, sy] = at(b.x + i, b.y + 2);
          isoBox(ext, sx, sy, 2, b.h - 4, 1, { top: '#16303c', side: '#1e2328', topFn: (u, v) => ((u - v * 2) % 13 === 0 ? rgb('#4a8aa4') : null) });
          for (let k = 0; k < (b.h - 4) * HW; k += 2) glowPx(sx - k, sy + (k >> 1) - 1);
        }
    } else if (area >= 30) {
      // Sensor / solar array: dark blue cells in a steel frame, tilted toward the sky.
      const [sx, sy] = at(b.x + 1.5, b.y + 1.5);
      const w = Math.min(5, b.w - 3);
      const d = Math.min(3, b.h - 3);
      if (w > 1 && d > 1)
        isoBox(ext, sx, sy, w, d, 3, { top: '#1a2c4a', side: '#2a3036', topFn: (u, v) => (u % 5 === 0 || v % 3 === 0 ? rgb('#4a5a6a') : (u + v) % 7 === 0 ? rgb('#3a5a8a') : null) });
    }
    if (area >= 40) {
      // Louvred plant unit.
      const [hx, hy] = at(b.x + b.w - 4, b.y + b.h - 3);
      isoBox(ext, hx, hy, 2.5, 1.6, 9, {
        top: '#3a4248',
        side: '#2e353a',
        southFn: (u, v) => (v % 2 === 0 && v > 1 && v < 8 ? rgb('#1a1f23') : null),
        eastFn: (u, v) => (v % 2 === 0 && v > 1 && v < 8 ? rgb('#15191c') : null),
        topFn: (u, v) => (u % 4 === 0 ? rgb('#4a535a') : null),
      });
      glowPx(hx + 2, hy - 8, '#7dffb0');
    }
  }
  // Upper-level masses: black glass pavilions with a light line, giving the roof a skyline.
  const volume = (bx: number, by: number, w: number, d: number, h: number, seed: number) => {
    const [ox, oy] = at(bx, by);
    const X0 = Math.round(ox);
    const Y0 = Math.round(oy);
    const sx = Math.round(d * HW);
    const ex = Math.round(w * HW);
    const lit: [number, number, 's' | 'e'][] = [];
    const lines: [number, number, 's' | 'e'][] = [];
    const sFn = facadeFn(h, seed, (u, v) => lit.push([u, v, 's']), (u, v) => lines.push([u, v, 's']));
    const eFn = facadeFn(h, seed + 9, (u, v) => lit.push([u, v, 'e']), (u, v) => lines.push([u, v, 'e']));
    isoBox(ext, X0, Y0, w, d, h, { top: '#22282d', side: '#1e2328', southFn: sFn, eastFn: eFn, topFn: (u, v) => (u % 8 === 0 ? rgb('#2c3338') : null) });
    const pos = (u: number, v: number, f: 's' | 'e') => (f === 's' ? [X0 - sx + u, Y0 + (sx >> 1) + (u >> 1) - h + v] : [X0 + ex - sx + u, Y0 + ((ex + sx) >> 1) - (u >> 1) - h + v]);
    for (const [u, v, f] of lit) {
      const [X, Y] = pos(u, v, f);
      extNight.set(X, Y, rgb('#cfeaff'));
    }
    for (const [u, v, f] of lines) {
      const [X, Y] = pos(u, v, f);
      extGlow.set(X, Y, rgb('#58e6ff'));
    }
    return { top: [X0 + Math.round((w - d) * HW * 0.5), Y0 + Math.round((w + d) * HH * 0.5) - h] as const };
  };
  const tops: Record<string, readonly [number, number]> = {};
  for (const [id, hgt] of [
    ['command', 22],
    ['security', 16],
    ['lecture', 14],
    ['memory-lab', 18],
    ['archive', 12],
  ] as const) {
    const r = facility.rooms.find((x) => x.id === id);
    if (!r) continue;
    const b = r.bounds;
    const w = Math.max(2, Math.min(b.w - 3, id === 'lecture' ? 8 : 6));
    const d = Math.max(2, Math.min(b.h - 3, 5));
    tops[id] = volume(b.x + (b.w - w) / 2, b.y + (b.h - d) / 2, w, d, hgt, b.x + b.y).top;
  }

  // Radome over the command wing.
  const cmd = facility.rooms.find((r) => r.id === 'command') ?? rooms[0];
  if (cmd) {
    const [cx, cy] = tops.command ?? at(cmd.bounds.x + cmd.bounds.w / 2, cmd.bounds.y + cmd.bounds.h / 2);
    isoBox(ext, cx - 10, cy - 2, 1.4, 1.4, 4, { top: '#3a4248', side: '#2a3036' });
    const R = 11;
    for (let y = -R; y <= 2; y++)
      for (let x = -R; x <= R; x++) {
        const d = Math.hypot(x, y * 1.05);
        if (d > R) continue;
        const l = -x / R * 0.5 - y / R * 0.6;
        const seam = (Math.abs(x) + Math.abs(y * 2)) % 7 === 0;
        ext.set(cx + x, cy - 8 + y, rgb(seam ? '#b8c0c4' : l > 0.5 ? '#f4f6f6' : l > 0 ? '#e0e4e6' : l > -0.4 ? '#c4cacd' : '#9aa2a6'));
      }
    for (let x = -R; x <= R; x++) ext.set(cx + x, cy - 6, rgb('#5a6268'));
    // Antenna farm and beacons beside it.
    for (let k = 0; k < 3; k++) {
      const mx = cx + 18 + k * 7;
      const my = cy + 6 - k * 3;
      const tall = 22 + k * 6;
      for (let i = 0; i < tall; i++) {
        ext.set(mx, my - i, rgb('#3a4248'));
        if (i % 5 === 0) ext.set(mx + 1, my - i, rgb('#6a747a'));
      }
      ext.set(mx, my - tall - 1, rgb('#ff4a3a'));
      extNight.set(mx, my - tall - 1, rgb('#ff4a3a'));
      extNight.set(mx, my - tall - 2, rgb('#ff8a6a'));
    }
  }
  // Satellite dishes on the security and archive wings.
  for (const id of ['security', 'archive', 'memory-lab']) {
    const r = facility.rooms.find((x) => x.id === id);
    if (!r) continue;
    const [dx, dy] = at(r.bounds.x + 2, r.bounds.y + r.bounds.h - 2);
    for (let i = 0; i < 6; i++) ext.set(dx, dy - i, rgb('#4a535a'));
    for (let y = -6; y <= 6; y++)
      for (let x = -4; x <= 4; x++) {
        const e = (x * x) / 16 + (y * y) / 36;
        if (e > 1) continue;
        ext.set(dx + x + 2, dy - 12 + y, rgb(e > 0.75 ? '#9aa4aa' : x < 0 ? '#eef0f0' : '#c8ced2'));
      }
    ext.set(dx + 5, dy - 12, rgb('#3a4248'));
  }
  // Cameras with red tally lights on the outer corners of the roof.
  const corners: [number, number][] = [
    [0, 0],
    [FW - 1, 0],
    [0, FH - 1],
    [FW - 1, FH - 1],
  ];
  for (const [x, y] of corners) {
    if (tileAtF(floor, x, y) === TILE.ROCK) continue;
    const [px, py] = at(x + 0.5, y + 0.5);
    ext.set(px, py - 4, rgb('#1a1f23'));
    ext.set(px + 1, py - 4, rgb('#1a1f23'));
    ext.set(px + 1, py - 5, rgb('#ff3b2f'));
    extNight.set(px + 1, py - 5, rgb('#ff3b2f'));
  }

  return {
    cutaway: bufferToCanvas(cut),
    cutawayEmissive: bufferToCanvas(cutEm),
    exterior: bufferToCanvas(ext),
    exteriorNight: bufferToCanvas(extNight),
    exteriorGlow: bufferToCanvas(extGlow),
    open: bufferToCanvas(open),
    x: -OX,
    y: -OY,
  };
}
