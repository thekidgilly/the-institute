"""
People for the map, built on the Anokolisa World Build Character Pack 0.2 body (Body_A: layered
legs, chest, arms and head, with idle and walk animations in three directions). The pack's files
are licensed (they may be altered and used in a commercial game, never redistributed), so like
every other pack they go only into the private atlas: this script writes no art into the repo.

Each layer is one sheet: rows = views (Down = front, Side = profile facing right, Top = back),
columns = idle 0-3, walk 0-5, sit (11 columns of 40x76 cells, feet on row 73, 32 px per tile).

  chr_body_<m|f>_<0|1|2>   body in the house outfit (white tee, grey sweatpants, white shoes),
                           by build (m: square, f: the pack's own) and skin tone (light, medium, dark)
  chr_hair_<style>         hair (and eyebrows), drawn in marker greys the app recolours to the
                           character's hair colour: deep 60, shade 110, base 170, light 230
  chr_fh_<style>           facial hair, the same markers
  chr_hazmat               the orange hazmat staff (sealed hood, visor, respirator)

Usage: python3 characters.py <Body_A dir> [preview.png]   (or import build(body_dir) -> [(name, image)])
"""
import math, os, sys, colorsys
from PIL import Image

FW, FH = 96, 128
CROP = (28, 22, 68, 98)          # 40x76 cell; feet on row 73
CW, CH = 40, 76
OUTL = (32, 32, 32)
SHADE = {(251, 207, 160): 3, (217, 160, 102): 2, (162, 101, 67): 1, (118, 61, 43): 0}
EYE_W, EYE_I, EYE_G = (250, 249, 249), (33, 129, 178), (156, 167, 175)
MARK = [(60, 60, 60), (110, 110, 110), (170, 170, 170), (230, 230, 230)]   # deep, shade, base, light
VIEWS = ['Down', 'Side', 'Top']
COLS = [('Idle', i) for i in range(4)] + [('Walk', i) for i in range(6)] + [('Sit', 0)]
PARTS = ['Legs', 'Chest', 'Arm_L', 'Arm_R', 'Head']
ROOT = None

SKINS = ['#efc29e', '#c68b5f', '#6b4431']
EYES = ['#3f74ac', '#5c3d24', '#3a2416']
MALE_HAIR = ['crew', 'short', 'side-part', 'messy', 'curly']
FEMALE_HAIR = ['long', 'bob', 'bun', 'ponytail', 'curly-long']
FACIAL = ['stubble', 'beard', 'goatee', 'mustache']

TEE = [(150, 156, 170), (198, 201, 210), (238, 238, 234), (252, 252, 248)]
SWEATS = [(70, 73, 82), (103, 106, 115), (136, 139, 147), (166, 169, 176)]
SHOE = [(150, 152, 162), (200, 202, 210), (238, 238, 236), (255, 255, 255)]
SOLE = (182, 184, 192)


def hx(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def ramp(base, k=1.0, hue_shift=True):
    r, g, b = [c / 255 for c in hx(base)]
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    out = []
    for dl, dh, ds in ((-0.26 * k, 0.03, 0.08), (-0.13 * k, 0.015, 0.04), (0, 0, 0), (0.12 * k, -0.02, -0.04)):
        hh = (h + (dh if hue_shift else 0)) % 1
        rr, gg, bb = colorsys.hls_to_rgb(hh, max(0.03, min(0.97, l + dl)), max(0, min(1, s + ds)))
        out.append((round(rr * 255), round(gg * 255), round(bb * 255)))
    return out


def tint(c, t, k):
    return tuple(round(c[i] + (t[i] - c[i]) * k) for i in range(3))


# ---------------------------------------------------------------------------------------- parts

def layer(part, anim, view, f):
    d = {'Idle': 'Idle', 'Walk': 'Walk'}[anim] + '_' + view
    im = Image.open(f'{ROOT}/{part}/{anim}/{d}.png').convert('RGBA')
    return im.crop((f * FW, 0, f * FW + FW, FH))


def shifted(im, dx, dy):
    out = Image.new('RGBA', im.size)
    out.alpha_composite(im, (dx, dy))
    return out


def parts(view, col):
    anim, f = col
    if anim == 'Sit':
        return sitting(view)
    return {p: layer(p, anim, view, f) for p in PARTS}


def sitting(view):
    """No sitting frames in the pack: the standing body lowered onto a seat. From the front and
    back the thighs come towards (or away from) us and shorten; in profile they run forwards."""
    P = {p: layer(p, 'Idle', view, 0) for p in PARTS}
    D = 8
    for p in ('Chest', 'Arm_L', 'Arm_R', 'Head'):
        P[p] = shifted(P[p], 0, D)
    L = P['Legs']
    lb = L.getbbox()
    out = Image.new('RGBA', L.size)
    if view in ('Down', 'Top'):
        cut = lb[1] + 3
        out.alpha_composite(L.crop((0, 0, FW, cut)), (0, D))
        out.alpha_composite(L.crop((0, cut + D, FW, FH)), (0, cut + D))
        # knees: the front of the thighs catches the light
        y = cut + D
        for x in range(lb[0], lb[2]):
            px = out.getpixel((x, y))
            if px[3] and px[:3] != OUTL:
                out.putpixel((x, y), (251, 207, 160, 255) if view == 'Down' else (162, 101, 67, 255))
    else:
        hip = lb[1] + D
        x0 = lb[0] + 1
        knee = x0 + 13
        for y in range(hip, hip + 6):
            for x in range(x0, knee + 1):
                edge = y in (hip, hip + 5) or x in (x0, knee)
                out.putpixel((x, y), OUTL + (255,) if edge else ((217, 160, 102, 255) if y < hip + 4 else (162, 101, 67, 255)))
        # shins and feet under the knee
        shin = L.crop((0, hip + 5, FW, FH))
        sx = knee - 6 - lb[0]
        tmp = Image.new('RGBA', L.size)
        tmp.alpha_composite(shin, (sx, hip + 5))
        # keep only the near leg (the lighter one) and the far foot
        out.alpha_composite(tmp)
        for x in range(x0, knee + 1):
            if out.getpixel((x, hip + 5))[3] == 0:
                out.putpixel((x, hip + 5), OUTL + (255,))
    P['Legs'] = out
    return P


def bbox(im):
    return im.getbbox()


def row_span(im, y, solid_only=False):
    xs = [x for x in range(im.width) if im.getpixel((x, y))[3] and not (solid_only and im.getpixel((x, y))[:3] == OUTL)]
    return (min(xs), max(xs)) if xs else None


def masculine(P, view):
    """Square build for men: a flat chest, shoulders a pixel wider, a torso that tapers a little,
    and hips no wider than the waist."""
    P = dict(P)
    ch = P['Chest'].copy()
    lg = P['Legs'].copy()
    cb = ch.getbbox()
    lb = lg.getbbox()
    clear = (0, 0, 0, 0)
    base, side, line = (217, 160, 102, 255), (162, 101, 67, 255), OUTL + (255,)
    if view in ('Down', 'Top'):
        ref = row_span(ch, cb[1] + 5)
        if not ref:
            return P
        A, B = ref[0] - 1, ref[1] + 1
        top = cb[1] + 2
        for y in range(top, cb[3]):
            u = (y - top) / max(1, cb[3] - 1 - top)
            a = A - 1 + round(u)
            b = B + 1 - round(u)
            for x in range(cb[0] - 2, cb[2] + 2):
                ch.putpixel((x, y), clear)
            for x in range(a, b + 1):
                ch.putpixel((x, y), line if x in (a, b) else side if x == b - 1 or (x == a + 1 and y > top + 2) else base)
        for y in range(lb[1], min(lb[3], lb[1] + 10)):
            sp = row_span(lg, y)
            if not sp:
                continue
            for x in range(sp[0], A):
                lg.putpixel((x, y), clear)
            for x in range(B + 1, sp[1] + 1):
                lg.putpixel((x, y), clear)
            if lg.getpixel((A, y))[3]:
                lg.putpixel((A, y), line)
            if lg.getpixel((B, y))[3]:
                lg.putpixel((B, y), line)
        for arm, dx in (('Arm_R', -1), ('Arm_L', 1)):
            P[arm] = shifted(P[arm], dx, 0)
    else:
        # Profile: a straight front from collar to belt, no curve; soften the shading under it.
        low = [row_span(ch, y) for y in range(cb[3] - 4, cb[3])]
        front = max(s[1] for s in low if s)
        for y in range(cb[1] + 2, cb[3]):
            sp = row_span(ch, y)
            if not sp:
                continue
            f = min(sp[1], front + 1)
            for x in range(f + 1, sp[1] + 1):
                ch.putpixel((x, y), clear)
            if sp[1] > front + 1:
                ch.putpixel((f, y), line)
            for x in range(sp[0] + 1, f):
                c = ch.getpixel((x, y))
                if c[3] and (c[:3] == (118, 61, 43) or (c[:3] == OUTL and y > cb[1] + 2)):
                    ch.putpixel((x, y), side if x < (sp[0] + f) / 2 else base)
    P['Chest'] = ch
    P['Legs'] = lg
    return P


# ------------------------------------------------------------------------------------- canvas

class Canvas:
    def __init__(self):
        self.im = Image.new('RGBA', (FW, FH))
        self.px = self.im.load()

    def get(self, x, y):
        if 0 <= x < FW and 0 <= y < FH:
            return self.px[x, y]
        return (0, 0, 0, 0)

    def set(self, x, y, c):
        if 0 <= x < FW and 0 <= y < FH:
            self.px[x, y] = tuple(c[:3]) + (255,)

    def solid(self, x, y):
        return self.get(x, y)[3] > 0


def spans(im):
    bb = im.getbbox()
    out = {}
    for y in range(bb[1], bb[3]):
        s = row_span(im, y, True)
        if s:
            out[y] = s
    return out


def shaded(r, sp, x, y, s):
    """A body shade (0-3) to a cloth or skin colour, with the mid tone shaded across the part
    (lit from the upper left) so it reads round."""
    if not isinstance(s, int):
        return None
    k = s
    if s == 2 and y in sp:
        a, b = sp[y]
        t = (x - a) / max(1, b - a)
        k = 3 if t < 0.22 else 2 if t < 0.72 else 1
    return r[k]


def paint(cv, im, colour_at):
    bb = im.getbbox()
    if not bb:
        return
    p = im.load()
    for y in range(bb[1], bb[3]):
        for x in range(bb[0], bb[2]):
            c = p[x, y]
            if not c[3]:
                continue
            if c[:3] == OUTL:
                cv.set(x, y, OUTL)
                continue
            s = SHADE.get(c[:3], c[:3])
            out = colour_at(x, y, s)
            if out is None:
                if isinstance(s, int):
                    continue
                out = s
            cv.set(x, y, out)


def order(view, col):
    # In profile the far arm (Arm_L) goes behind the body.
    if view == 'Side':
        return ['Arm_L', 'Legs', 'Chest', 'Arm_R', 'Head']
    return PARTS


def leg_runs(L):
    """Per row, the separate runs of solid leg pixels (each leg shaded on its own)."""
    out = {}
    lb = L.getbbox()
    p = L.load()
    for y in range(lb[1], lb[3]):
        runs, cur = [], []
        for x in range(lb[0], lb[2]):
            if p[x, y][3] and p[x, y][:3] != OUTL:
                if cur and x != cur[-1] + 1:
                    runs.append(cur)
                    cur = []
                cur.append(x)
        if cur:
            runs.append(cur)
        out[y] = runs
    return out


def feet_rows(L):
    """Per column, the bottom row of the foot in it (columns that only reach the crotch have none)."""
    lb = L.getbbox()
    lp = L.load()
    low = {}
    for x in range(lb[0], lb[2]):
        ys = [y for y in range(lb[1], lb[3]) if lp[x, y][3]]
        low[x] = max(ys) if ys and max(ys) >= lb[3] - 9 else 999
    return low


def body(P, view, col, skin_i, female):
    cv = Canvas()
    S = ramp(SKINS[skin_i], 0.85, hue_shift=False)
    L = P['Legs']
    lb = L.getbbox()
    lp = L.load()
    low = feet_rows(L)
    runs = leg_runs(L)

    def legs(x, y, s):
        r = SWEATS
        lowx = low.get(x, 999)
        if y >= lowx - 3:
            # plain white shoes, a light grey sole along the bottom
            if y == lowx - 1 and s != 3:
                return SOLE
            return SHOE[3] if y == lowx - 3 else SHOE[2] if s >= 2 else SHOE[1]
        if y == lowx - 4:
            return SWEATS[0] if s >= 1 else SWEATS[0]      # elastic cuff
        if y == lowx - 5 and s == 2:
            return SWEATS[3] if x % 3 == 0 else SWEATS[2]   # the cloth bunching above the cuff
        sp = {}
        for run in runs.get(y, []):
            if run[0] <= x <= run[-1]:
                sp = {y: (run[0], run[-1])}
        out = shaded(r, sp, x, y, s)
        if y < lb[1] + 2 and isinstance(s, int):
            out = SWEATS[1] if s >= 2 else SWEATS[0]         # waistband
        return out

    chest_sp = spans(P['Chest'])

    def tee(x, y, s):
        return shaded(TEE, chest_sp, x, y, s)

    for part in order(view, col):
        im = P[part]
        if part == 'Legs':
            paint(cv, im, legs)
        elif part == 'Chest':
            paint(cv, im, tee)
        elif part in ('Arm_L', 'Arm_R'):
            ab = im.getbbox()
            asp = spans(im)
            sleeve = ab[1] + 6

            def arm(x, y, s, asp=asp, sleeve=sleeve):
                if y < sleeve:
                    return TEE[0] if y == sleeve - 1 and isinstance(s, int) and s < 3 else shaded(TEE, asp, x, y, s)
                return shaded(S, asp, x, y, s)
            paint(cv, im, arm)
        else:
            face(cv, im, view, S, skin_i, female)
    details(cv, P, view, female)
    return cv


def face(cv, H, view, S, skin_i, female):
    iris = ramp(EYES[skin_i])
    hp = H.load()

    def col(x, y, s):
        c = hp[x, y][:3]
        if c == EYE_I:
            return iris[1]
        if c == EYE_G:
            return iris[3]
        if c == EYE_W:
            return (246, 244, 240)
        return S[s] if isinstance(s, int) else None
    paint(cv, H, col)
    hb = H.getbbox()
    x0, y0 = hb[0], hb[1]
    if view == 'Down':
        mouth = [(x, y0 + 16) for x in (x0 + 7, x0 + 8)]
        if female:
            for x, y in mouth:
                cv.set(x, y, (186, 92, 92) if skin_i < 2 else (142, 66, 62))
            cv.set(x0 + 3, y0 + 11, OUTL)          # lashes at the outer corners
            cv.set(x0 + 12, y0 + 11, OUTL)
            blush = tint(S[2], (226, 120, 120), 0.35)
            cv.set(x0 + 3, y0 + 14, blush)
            cv.set(x0 + 12, y0 + 14, blush)
    elif view == 'Side':
        if female:
            cv.set(x0 + 11, y0 + 16, (186, 92, 92) if skin_i < 2 else (142, 66, 62))
            cv.set(x0 + 11, y0 + 11, OUTL)


def details(cv, P, view, female):
    """Crew neck, drawstrings, a seam or two."""
    cb = P['Chest'].getbbox()
    hb = P['Head'].getbbox()
    lb = P['Legs'].getbbox()
    mx = round((cb[0] + cb[2] - 1) / 2)
    if view == 'Down':
        # crew neck: a darker rib under the chin
        y = cb[1] + 1
        for x in range(mx - 3, mx + 4):
            c = cv.get(x, y)
            if c[3] and c[:3] != OUTL and c[:3] in TEE:
                cv.set(x, y, TEE[1])
        for x in (mx - 4, mx + 4):
            c = cv.get(x, cb[1])
            if c[3] and c[:3] in TEE:
                cv.set(x, cb[1], TEE[1])
        # drawstrings hanging from the waistband
        for dx in (-1, 1):
            x = mx + (dx if dx > 0 else 0) - (1 if dx < 0 else 0)
            for y in (lb[1] + 1, lb[1] + 2, lb[1] + 3):
                c = cv.get(x, y)
                if c[3] and c[:3] != OUTL:
                    cv.set(x, y, (236, 236, 232) if y < lb[1] + 3 else (200, 200, 204))
    elif view == 'Top':
        y = cb[1] + 1
        for x in range(mx - 2, mx + 3):
            c = cv.get(x, y)
            if c[3] and c[:3] in TEE:
                cv.set(x, y, TEE[1])
    else:
        # profile: the side seam of the sweats
        for y in range(lb[1] + 2, lb[1] + 12):
            sp = row_span(P['Legs'], y, True)
            if not sp:
                continue


def outline_layer(lay, under):
    """Outline a layer (hair, beard) where it meets empty space: dark line on the outside."""
    lp = lay.load()
    up = under.load()
    add = []
    for y in range(FH):
        for x in range(FW):
            if lp[x, y][3] or up[x, y][3]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < FW and 0 <= ny < FH and lp[nx, ny][3] and lp[nx, ny][:3] != OUTL:
                    add.append((x, y))
                    break
    for x, y in add:
        lp[x, y] = OUTL + (255,)


# --------------------------------------------------------------------------------------- hair

def head_mask(H):
    hb = H.getbbox()
    p = H.load()
    m = set()
    for y in range(hb[1], hb[3]):
        for x in range(hb[0], hb[2]):
            if p[x, y][3]:
                m.add((x - hb[0], y - hb[1]))
    return m, hb


def dilate(m, n=1):
    out = set(m)
    for _ in range(n):
        out |= {(x + dx, y + dy) for x, y in out for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))}
    return out


def disc(cx, cy, r):
    return {(x, y) for x in range(math.floor(cx - r), math.ceil(cx + r) + 1) for y in range(math.floor(cy - r), math.ceil(cy + r) + 1) if (x - cx) ** 2 + (y - cy) ** 2 <= r * r + 0.3}


def ellipse(cx, cy, rx, ry):
    return {(x, y) for x in range(math.floor(cx - rx), math.ceil(cx + rx) + 1) for y in range(math.floor(cy - ry), math.ceil(cy + ry) + 1) if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.02}


def hair_shape(style, view, M, W):
    """The hair as a set of head-local pixels (0,0 = head box corner), plus a set of pixels to
    force to the deep tone (partings, lines between locks). W = head width."""
    top = {(x, y) for x, y in M if y <= 9}
    dome1 = {(x, y) for x, y in dilate(M, 1) if y <= 9}
    dome2 = {(x, y) for x, y in dilate(M, 2) if y <= 9}
    lines = set()
    lights = set()
    c = (W - 1) / 2
    S = set()

    def below(sh, f):
        return {(x, y) for x, y in sh if y <= f(x)}

    if view == 'Down':
        if style == 'crew':
            S = below(dome1, lambda x: 4 if 2 <= x <= W - 3 else 7) | {(x, y) for x, y in M if y <= 4}
            S -= {(x, y) for x, y in S if y < 0 and (x < 3 or x > W - 4)}
        elif style == 'short':
            jag = [7, 6, 7, 8, 6, 7, 5, 6, 7, 6, 7, 8, 6, 7, 6, 7, 7]
            S = below(dome1, lambda x: (9 if x <= 1 or x >= W - 2 else jag[x % len(jag)] - 1))
        elif style == 'side-part':
            def f(x):
                if x <= 1 or x >= W - 2:
                    return 9
                return 4 if x < 5 else 4 + min(3, (x - 4) * 0.6)
            S = below(dome2, f)
            S |= {(x, y) for x, y in dome2 if y < 0 and x >= 4}
            lines = {(5, y) for y in range(-2, 3)}
        elif style == 'messy':
            jag = [8, 7, 6, 8, 7, 5, 7, 8, 6, 7, 8, 6, 7, 5, 7, 8, 7]
            S = below(dome1, lambda x: 9 if x <= 1 or x >= W - 2 else jag[x % len(jag)] - 1)
            for sx, h in ((1, 2), (4, 3), (7, 3), (10, 3), (13, 2)):
                for k in range(h):
                    S |= {(sx + k // 2, -2 - k), (sx + 1 + k // 2, -2 - k)} if k < h - 1 else {(sx + k // 2 + 1, -2 - k)}
            lines = strands(S, (3, 6, 9, 12), 1, 6)
        elif style == 'curly':
            S = set()
            for cx, cy, r in ((2, 1, 3), (6, -1, 3.2), (10, -1, 3.2), (13, 1, 3), (1, 5, 2.6), (14, 5, 2.6), (8, 2, 3)):
                S |= disc(cx, cy, r)
            S = {(x, y) for x, y in S if y <= 6 or x <= 1 or x >= W - 2}
            S |= {(x, y) for x, y in dilate(M, 1) if y <= 5}
            S |= {(x, y) for x in (3, 5, 8, 10, 12) for y in (6,) if (x, y) in M}
            lines, lights = curls(S)
        elif style == 'long':
            S = below(dome2, lambda x: 5 + abs(x - c) * 0.35 if 1 < x < W - 2 else 99)
            S |= {(x, y) for x in range(-2, 2) for y in range(3, 28) if not (x == -2 and y > 25) and not (x == 1 and y > 13)}
            S |= {(x, y) for x in range(W - 2, W + 2) for y in range(3, 28) if not (x == W + 1 and y > 25) and not (x == W - 2 and y > 13)}
            lines = {(round(c), y) for y in range(-2, 2)} | {(0, y) for y in range(10, 24)} | {(W - 1, y) for y in range(10, 24)}
        elif style == 'bob':
            S = below(dome2, lambda x: 7 if 1 < x < W - 2 else 99)
            S |= {(x, y) for x in range(-2, 2) for y in range(3, 18) if not (x == -2 and y > 16) and not (x == 1 and y > 15)}
            S |= {(x, y) for x in range(W - 2, W + 2) for y in range(3, 18) if not (x == W + 1 and y > 16) and not (x == W - 2 and y > 15)}
            lines = {(x, 7) for x in range(3, W - 3, 3)}
        elif style == 'bun':
            S = below(dome1, lambda x: 4 + abs(x - c) * 0.2 if 1 < x < W - 2 else 8)
            S |= disc(c, -4, 3.6)
            lines = {(round(c), y) for y in range(0, 3)} | {(x, -1) for x in range(round(c) - 2, round(c) + 3)}
        elif style == 'ponytail':
            S = below(dome1, lambda x: 4 + max(0, 5 - x) * 0.6 if 1 < x < W - 2 else 8)
            S |= {(x, y) for x in range(W - 2, W + 1) for y in range(6, 16) if not (x == W and y > 13)}
            lines = strands(S, (7, 10, 13), -1, 3)
        elif style == 'curly-long':
            S = set()
            for cx, cy, r in ((1, 2, 3.4), (5, -1, 3.4), (10, -1, 3.4), (14, 2, 3.4), (-1, 8, 3), (16, 8, 3), (-1, 14, 3), (16, 14, 3), (0, 19, 2.6), (15, 19, 2.6), (8, 1, 3)):
                S |= disc(cx, cy, r)
            S = {(x, y) for x, y in S if y <= 6 or x <= 1 or x >= W - 2}
            lines, lights = curls(S)
    elif view == 'Top':
        full = dilate(M, 1)
        if style in ('crew', 'short', 'side-part', 'messy'):
            nape = {'crew': 13, 'short': 14, 'side-part': 14, 'messy': 15}[style]
            S = {(x, y) for x, y in full if y <= nape - (1 if x in (0, 1, W - 2, W - 1) else 0)}
            if style == 'crew':
                S = {(x, y) for x, y in S if y >= 0 or 3 <= x <= W - 4}
            if style == 'messy':
                for sx, h in ((2, 2), (5, 3), (9, 3), (12, 2)):
                    for k in range(h):
                        S |= {(sx + k // 2, -2 - k), (sx + 1 + k // 2, -2 - k)} if k < h - 1 else {(sx + k // 2 + 1, -2 - k)}
            if style == 'side-part':
                S |= {(x, y) for x, y in dilate(M, 2) if y < 2 and x >= 4}
            lines = strands(S, (3, 7, 11), 3, nape - 1) if style != 'crew' else set()
        elif style == 'curly':
            for cx, cy, r in ((2, 1, 3), (6, -1, 3.2), (10, -1, 3.2), (13, 1, 3), (1, 6, 3), (14, 6, 3), (4, 10, 3), (11, 10, 3), (7, 5, 4)):
                S |= disc(cx, cy, r)
            S = {(x, y) for x, y in S if y <= 13}
            lines, lights = curls(S)
        elif style == 'long':
            S = {(x, y) for x, y in dilate(M, 2) if y <= 14}
            S |= {(x, y) for x in range(-2, W + 2) for y in range(10, 30) if (x - c) ** 2 / (9.5 - max(0, y - 22) * 0.6) ** 2 <= 1}
            lines = {(x, y) for x in (3, 6, 10, 13) for y in range(6, 28) if (x, y) in S}
        elif style == 'bob':
            S = {(x, y) for x, y in dilate(M, 2) if y <= 17}
            lines = {(x, y) for x in (4, 8, 12) for y in range(8, 17) if (x, y) in S}
        elif style == 'bun':
            S = {(x, y) for x, y in full if y <= 14}
            S |= disc(c, 2, 3.6)
            lines = ring(c, 2)
        elif style == 'ponytail':
            S = {(x, y) for x, y in full if y <= 14}
            S |= {(x, y) for x in range(round(c) - 2, round(c) + 3) for y in range(6, 27) if abs(x - c) <= 2.4 - max(0, y - 20) * 0.3}
            lines = {(x, 7) for x in range(round(c) - 2, round(c) + 3)} | {(round(c), y) for y in range(9, 25, 2)}
        elif style == 'curly-long':
            for cx, cy, r in ((2, 1, 3.4), (6, -1, 3.4), (10, -1, 3.4), (13, 1, 3.4), (0, 7, 3.2), (15, 7, 3.2), (1, 13, 3.2), (14, 13, 3.2), (4, 18, 3), (11, 18, 3), (7.5, 10, 5), (7.5, 19, 3)):
                S |= disc(cx, cy, r)
            lines, lights = curls(S)
    else:  # Side, facing right; the face is at the right (x 9..14)
        back = 7
        if style in ('crew', 'short', 'side-part', 'messy'):
            vol = dilate(M, 2 if style == 'side-part' else 1)
            fr = {'crew': 4, 'short': 6, 'side-part': 6, 'messy': 7}[style]
            nape = {'crew': 12, 'short': 13, 'side-part': 13, 'messy': 14}[style]

            def f(x):
                if x <= 3:
                    return nape
                if x <= back:
                    return nape - 3 if x >= 5 else nape - 1
                return fr - (1 if x >= W - 2 else 0)
            S = {(x, y) for x, y in vol if y <= f(x)}
            S -= {(x, y) for x in (4, 5, 6) for y in range(10, 14)}   # the ear
            if style == 'crew':
                S = {(x, y) for x, y in S if (x, y) in M or y < 0 and 2 <= x <= W - 3}
            if style == 'side-part':
                S |= {(x, y) for x, y in dilate(M, 2) if y < 0 and x >= 3}
                S |= {(W, 3), (W, 4), (W + 1, 4)}
            if style == 'messy':
                for sx, h in ((2, 2), (5, 3), (8, 3), (11, 3)):
                    for k in range(h):
                        S |= {(sx + k // 2, -2 - k), (sx + 1 + k // 2, -2 - k)} if k < h - 1 else {(sx + k // 2 + 1, -2 - k)}
                S |= {(W - 1, 6), (W, 5), (W, 6)}
            if style == 'short':
                S |= {(W - 1, 5), (W, 4), (W, 5)}
            lines = strands(S, (2, 5), 3, nape - 1) | strands(S, (W - 4,), 1, fr) if style != 'crew' else set()
        elif style == 'curly':
            for cx, cy, r in ((2, 2, 3), (5, -1, 3.2), (9, -1, 3), (12, 1, 2.8), (1, 7, 3), (3, 11, 2.6), (6, 3, 3)):
                S |= disc(cx, cy, r)
            S = {(x, y) for x, y in S if y <= 5 or x <= 5}
            S -= {(x, y) for x in (4, 5, 6) for y in range(10, 14)}
            lines, lights = curls(S)
        elif style in ('long', 'bob', 'curly-long'):
            if style == 'curly-long':
                for cx, cy, r in ((2, 1, 3.4), (6, -1, 3.4), (10, 0, 3), (13, 3, 2.6), (0, 7, 3.2), (1, 13, 3.2), (2, 19, 3), (5, 8, 3)):
                    S |= disc(cx, cy, r)
                S = {(x, y) for x, y in S if y <= 5 or x <= 7}
            else:
                S = {(x, y) for x, y in dilate(M, 2) if y <= (6 if x > back else 99)}
                end = 28 if style == 'long' else 17
                S |= {(x, y) for x in range(-2, back + 1) for y in range(4, end + 1) if x <= back - max(0, y - 14) * (0.35 if style == 'long' else 0) and not (x == -2 and y > end - 2)}
                S |= {(W - 1, 5), (W, 5), (W, 6)}
            S -= {(x, y) for x in range(7, 9) for y in range(9, 14)} if style == 'bob' else set()
            if style == 'curly-long':
                lines, lights = curls(S)
            else:
                lines = strands(S, (0, 3, 6), 5, 30) | strands(S, (W - 4,), 1, 6)
        elif style in ('bun', 'ponytail'):
            S = {(x, y) for x, y in dilate(M, 1) if y <= (5 if x > back else 12 if x > 3 else 13)}
            S -= {(x, y) for x in (4, 5, 6) for y in range(10, 14)}
            if style == 'bun':
                S |= disc(0, 1, 3.6)
                lines = ring(0, 1)
            else:
                S |= {(x, y) for x in range(-4, 1) for y in range(1, 22) if abs(x + 2 - max(0, y - 6) * 0.08) <= 1.8 - max(0, y - 16) * 0.25}
                lines = {(-1, 2), (0, 2), (-1, 3), (0, 3)} | {(-2, y) for y in range(6, 20, 2)}
    return S, lines, lights


def strands(S, cols, y0, y1):
    """Lines between locks of hair, running down from y0."""
    return {(x, y) for x in cols for y in range(y0, y1) if (x, y) in S}


def curls(S):
    """Curl texture: a dark fleck with a lit pixel above and left of it, staggered."""
    deep = {(x, y) for x, y in S if y % 3 == 1 and (x + (y // 3) * 2) % 4 == 0}
    lit = {(x - 1, y - 1) for x, y in deep if (x - 1, y - 1) in S}
    return deep, lit


def ring(cx, cy):
    """The coil of a bun."""
    return {(x, y) for x, y in disc(cx, cy, 2.4) if (x - cx) ** 2 + (y - cy) ** 2 >= 1.6 and (x >= cx or y >= cy)}


def brows(view, female):
    if view == 'Down':
        if female:
            return {(3, 9), (4, 8), (5, 8), (10, 8), (11, 8), (12, 9)}
        return {(3, 9), (4, 9), (5, 9), (10, 9), (11, 9), (12, 9), (4, 8), (11, 8)}
    if view == 'Side':
        return {(9, 9), (10, 8), (11, 8)} if female else {(9, 9), (10, 9), (11, 9), (10, 8)}
    return set()


def hair_layer(P, view, style, under):
    """One frame of hair (and brows) in marker greys over the given body image."""
    H = P['Head']
    M, hb = head_mask(H)
    W = hb[2] - hb[0]
    S, lines, lights = hair_shape(style, view, M, W)
    lay = Image.new('RGBA', (FW, FH))
    lp = lay.load()
    up = under.load()
    if not S:
        return lay
    xs = [x for x, y in S]
    ys = [y for x, y in S]
    minx, maxx, miny = min(xs), max(xs), min(ys)
    female = style in FEMALE_HAIR
    for (x, y) in S:
        X, Y = hb[0] + x, hb[1] + y
        if not (0 <= X < FW and 0 <= Y < FH):
            continue
        t = (x - minx) / max(1, maxx - minx)
        k = 2
        if t < 0.3 and y < miny + 6:
            k = 3
        if t > 0.72:
            k = 1
        # edge against skin or clothes: the deep tone
        edge = any((x + dx, y + dy) not in S and 0 <= X + dx < FW and 0 <= Y + dy < FH and up[X + dx, Y + dy][3] and up[X + dx, Y + dy][:3] != OUTL for dx, dy in ((0, 1), (1, 0), (-1, 0)))
        if edge:
            k = 0 if y > 3 else 1
        if (x, y) in lines:
            k = max(0, k - 1) if k > 1 else 0
        elif (x, y) in lights and not edge:
            k = 3
        # a soft shine across the crown
        if view != 'Side' and y in (miny + 2, miny + 3) and 3 <= x - minx <= 6 and k >= 2:
            k = 3
        if view == 'Side' and y in (miny + 2,) and 4 <= x <= 8 and k >= 2:
            k = 3
        lp[X, Y] = MARK[k] + (255,)
    for x, y in brows(view, female):
        X, Y = hb[0] + x, hb[1] + y
        if up[X, Y][3]:
            lp[X, Y] = MARK[0] + (255,)
    outline_layer(lay, under)
    return lay


def facial_layer(P, view, style, under):
    if view == 'Top':
        return Image.new('RGBA', (FW, FH))
    H = P['Head']
    M, hb = head_mask(H)
    lay = Image.new('RGBA', (FW, FH))
    lp = lay.load()
    up = under.load()
    S, k_at = set(), {}
    if view == 'Down':
        jaw = {(x, y) for x, y in M if y >= 13 and y <= 17}
        if style == 'stubble':
            S = {(x, y) for x, y in jaw if 2 <= x <= 13 and not (6 <= x <= 9 and y == 16) and not (y == 13 and 4 <= x <= 11)}
        elif style == 'beard':
            S = {(x, y) for x, y in dilate(jaw, 1) if y >= 12 and (x, y) in dilate(M, 1) and not (6 <= x <= 9 and y == 16) and y <= 18}
            S -= {(x, y) for x, y in S if y == 12 and 3 <= x <= 12}
            S |= {(x, 15) for x in range(5, 11)}
        elif style == 'goatee':
            S = {(x, 15) for x in range(5, 11)} | {(x, y) for x in range(5, 11) for y in (17, 18)} | {(5, 16), (10, 16)}
        elif style == 'mustache':
            S = {(x, 15) for x in range(4, 12)} | {(4, 16), (11, 16)}
    else:
        if style == 'stubble':
            S = {(x, y) for x, y in M if 13 <= y <= 17 and 5 <= x <= 13}
        elif style == 'beard':
            S = {(x, y) for x, y in dilate(M, 1) if 11 <= y <= 18 and 4 <= x <= 14 and not (x >= 12 and y == 16)}
            S -= {(x, y) for x in (4, 5, 6) for y in range(10, 13)}
        elif style == 'goatee':
            S = {(x, y) for x in range(11, 15) for y in (15, 17, 18)} | {(12, 16)}
        elif style == 'mustache':
            S = {(x, 15) for x in range(11, 15)} | {(14, 16)}
        S = {(x, y) for x, y in S if (x, y) in dilate(M, 1)}
    for x, y in S:
        X, Y = hb[0] + x, hb[1] + y
        if not (0 <= X < FW and 0 <= Y < FH):
            continue
        if style == 'stubble':
            # a shadow of stubble: translucent, so the skin shows through it
            lp[X, Y] = MARK[1] + (95 if (x + y) % 2 else 70,)
            continue
        k = 2 if y < max(yy for xx, yy in S if xx == x) else 0
        if (x, y - 1) not in S and k == 2:
            k = 1
        lp[X, Y] = MARK[k] + (255,)
    if style == 'beard':
        outline_layer(lay, under)
    return lay


# ------------------------------------------------------------------------------------- hazmat

def hazmat(P, view, col):
    O = ramp('#e8762c', 1.0)
    cv = Canvas()
    tape = ramp('#9aa0a6', 0.7)
    boot = ramp('#22201e', 0.6)
    glove = ramp('#2a2422', 0.7)
    L = P['Legs']
    lb = L.getbbox()
    lp = L.load()
    low = feet_rows(L)
    runs = leg_runs(L)

    def legs(x, y, s):
        if y >= low.get(x, 999) - 4:
            return boot[s] if isinstance(s, int) else None
        if y == low.get(x, 999) - 5:
            return tape[2] if isinstance(s, int) else None
        sp = {}
        for run in runs.get(y, []):
            if run[0] <= x <= run[-1]:
                sp = {y: (run[0], run[-1])}
        return shaded(O, sp, x, y, s)
    csp = spans(P['Chest'])
    for part in order(view, col):
        im = P[part]
        if part == 'Legs':
            paint(cv, im, legs)
        elif part == 'Chest':
            paint(cv, im, lambda x, y, s: shaded(O, csp, x, y, s))
        elif part in ('Arm_L', 'Arm_R'):
            ab = im.getbbox()
            asp = spans(im)

            def arm(x, y, s, ab=ab, asp=asp):
                if y >= ab[3] - 5:
                    return glove[s] if isinstance(s, int) else None
                if y == ab[3] - 6:
                    return tape[2] if isinstance(s, int) else None
                return shaded(O, asp, x, y, s)
            paint(cv, im, arm)
        else:
            paint(cv, im, lambda x, y, s: None)   # the head, covered below
    cb = P['Chest'].getbbox()
    hb = P['Head'].getbbox()
    mx = round((cb[0] + cb[2] - 1) / 2)
    for x in range(cb[0], cb[2]):
        c = cv.get(x, cb[3] - 1)
        if c[3] and c[:3] != OUTL:
            cv.set(x, cb[3] - 1, tape[2] if x < mx else tape[1])
    if view == 'Down':
        for y in range(cb[1] + 1, lb[1] + 3):
            if cv.solid(mx, y) and cv.get(mx, y)[:3] != OUTL:
                cv.set(mx, y, O[0])
        cv.set(mx, cb[1] + 2, tape[3])
        for y in range(cb[1] + 3, cb[1] + 6):
            for x in range(mx + 2, mx + 6):
                cv.set(x, y, (236, 234, 226))
        cv.set(mx + 3, cb[1] + 4, (40, 40, 44))
        cv.set(mx + 4, cb[1] + 4, (40, 40, 44))
        ar = P['Arm_R'].getbbox()
        for (x, y), c in {(ar[0] + 4, ar[1] + 3): (24, 24, 24), (ar[0] + 5, ar[1] + 3): (240, 200, 40), (ar[0] + 4, ar[1] + 4): (240, 200, 40), (ar[0] + 5, ar[1] + 4): (24, 24, 24)}.items():
            if cv.solid(x, y):
                cv.set(x, y, c)
    elif view == 'Top':
        # a hazard patch across the shoulders
        for x in range(mx - 3, mx + 4):
            for y in (cb[1] + 4, cb[1] + 5):
                cv.set(x, y, (240, 200, 40) if (x + y) % 2 else (24, 24, 24))
    # Sealed hood.
    M, _ = head_mask(P['Head'])
    hood = {(hb[0] + x, hb[1] + y) for x, y in dilate(M, 1)}
    hx0, hy0, hx1 = hb[0], hb[1], hb[2] - 1
    for x, y in hood:
        t = (x - hx0 + 1) / max(1, hx1 - hx0 + 2)
        cv.set(x, y, O[3] if (t < 0.28 and y < hy0 + 8) else O[2] if t < 0.7 else O[1])
    Hp = P['Head'].load()
    glass = (130, 200, 228)
    if view == 'Down':
        for y in range(hy0 + 5, hy0 + 16):
            sp = row_span(P['Head'], y)
            if not sp:
                continue
            a, b = sp[0] + 1, sp[1] - 1
            for x in range(a, b + 1):
                if y in (hy0 + 5, hy0 + 15) or x in (a, b):
                    cv.set(x, y, (52, 58, 66))
                    continue
                src = Hp[x, y]
                skin = ramp(SKINS[1], 0.85, False)
                base = skin[SHADE[src[:3]]] if src[3] and src[:3] in SHADE else (src[:3] if src[3] and src[:3] != OUTL else (30, 40, 50))
                if src[:3] == EYE_I:
                    base = (70, 50, 34)
                c = tint(base, glass, 0.5)
                d = (x - a) + (y - hy0 - 5)
                if d in (3, 4, 9):
                    c = tint(c, (240, 250, 255), 0.6)
                cv.set(x, y, c)
        mxh = round((hx0 + hx1) / 2)
        for x in range(mxh - 2, mxh + 3):
            cv.set(x, hy0 + 16, (44, 48, 54))
            cv.set(x, hy0 + 17, (30, 32, 36))
        cv.set(mxh, hy0 + 16, (120, 126, 134))
    elif view == 'Side':
        for y in range(hy0 + 5, hy0 + 16):
            a, b = hx0 + 8, hx1 + 1
            for x in range(a, b + 1):
                if (x, y) not in hood:
                    continue
                if y in (hy0 + 5, hy0 + 15) or x == a:
                    cv.set(x, y, (52, 58, 66))
                    continue
                c = tint((196, 150, 110), glass, 0.55)
                if (x - a) + (y - hy0 - 5) in (2, 3):
                    c = tint(c, (240, 250, 255), 0.6)
                cv.set(x, y, c)
        for y in (hy0 + 16, hy0 + 17):
            for x in range(hx1 - 3, hx1 + 2):
                cv.set(x, y, (44, 48, 54) if y == hy0 + 16 else (30, 32, 36))
        cv.set(hx0 + 2, hy0 + 8, (40, 40, 44))      # filter valve at the back
        cv.set(hx0 + 2, hy0 + 9, (120, 126, 134))
    else:
        for x in range(hx0 + 3, hx1 - 2):
            cv.set(x, hy0 + 12, O[0])                 # seam where the hood meets the suit
    # outline round the hood
    lay = cv.im
    add = []
    p = lay.load()
    for y in range(FH):
        for x in range(FW):
            if p[x, y][3]:
                continue
            if any((x + dx, y + dy) in hood for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                add.append((x, y))
    for x, y in add:
        p[x, y] = OUTL + (255,)
    return cv.im


# -------------------------------------------------------------------------------------- build

def sheet(frames):
    """frames[view][col] -> 96x128 image; returns the 11x3 sheet of 40x76 cells."""
    out = Image.new('RGBA', (CW * len(COLS), CH * len(VIEWS)))
    for r, v in enumerate(VIEWS):
        for c in range(len(COLS)):
            out.alpha_composite(frames[v][c].crop(CROP), (c * CW, r * CH))
    return out


def build(body_dir):
    global ROOT
    ROOT = body_dir
    raw = {v: [parts(v, col) for col in COLS] for v in VIEWS}
    men = {v: [masculine(P, v) for P in raw[v]] for v in VIEWS}
    out = []
    bodies = {}
    for sex, src in (('m', men), ('f', raw)):
        for s in range(3):
            fr = {v: [body(P, v, COLS[i], s, sex == 'f').im for i, P in enumerate(src[v])] for v in VIEWS}
            bodies[(sex, s)] = fr
            out.append((f'chr_body_{sex}_{s}', sheet(fr)))
    for sex, styles, src in (('m', MALE_HAIR, men), ('f', FEMALE_HAIR, raw)):
        for st in styles:
            fr = {v: [hair_layer(P, v, st, bodies[(sex, 1)][v][i]) for i, P in enumerate(src[v])] for v in VIEWS}
            out.append((f'chr_hair_{st}', sheet(fr)))
    for st in FACIAL:
        fr = {v: [facial_layer(P, v, st, bodies[('m', 1)][v][i]) for i, P in enumerate(men[v])] for v in VIEWS}
        out.append((f'chr_fh_{st}', sheet(fr)))
    fr = {v: [hazmat(P, v, COLS[i]) for i, P in enumerate(men[v])] for v in VIEWS}
    out.append(('chr_hazmat', sheet(fr)))
    return out


if __name__ == '__main__':
    items = build(sys.argv[1])
    if len(sys.argv) > 2:
        prev = Image.new('RGBA', (CW * len(COLS), CH * len(VIEWS) * len(items)), (48, 52, 46, 255))
        for i, (k, im) in enumerate(items):
            prev.alpha_composite(im, (0, i * CH * len(VIEWS)))
        prev.save(sys.argv[2])
    print(len(items), 'sheets')
