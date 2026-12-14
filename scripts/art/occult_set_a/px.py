"""A small pixel-art toolkit for the Artificial Kontrol in-house sets (32 px per tile, front-facing top-down).

Light comes from the upper left and the front. Shapes are shaded by their surface normal and quantised to
a colour ramp with ordered dithering, then the sprite gets a dark outline and baked glows around its
emissive pixels (runes, flames, liquids), so every pixel stays fully opaque or fully clear.
"""
import math
import random

from PIL import Image

OUT = (12, 11, 16)
BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


def hx(s):
    s = s.lstrip('#')
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


def ramp(*cols):
    return [hx(c) for c in cols]


STONE = ramp('#17191f', '#22252d', '#2f333c', '#3f444e', '#535863', '#6a7079', '#878d96', '#a9aeb5')
OBSID = ramp('#0b0a10', '#13111a', '#1c1826', '#272135', '#352c48', '#463a60', '#5d4e7e')
WOOD = ramp('#170f0b', '#22170f', '#311f16', '#422b1e', '#573928', '#6f4a33', '#8a5f42')
BRASS = ramp('#21190d', '#3a2c15', '#5a4420', '#7c5e2c', '#9e7a3a', '#c09a52', '#dcbf78', '#f1dfa6')
IRON = ramp('#111216', '#1b1d22', '#272a31', '#353943', '#464b56', '#5b616d', '#767c88', '#959aa5')
RED = ramp('#1d070b', '#300a12', '#4a0f1a', '#661824', '#842030', '#a52c3a', '#c9444c', '#e2706c')
VIOLET = ramp('#1e1236', '#33205c', '#4c2f8a', '#6b44b8', '#8f63e0', '#b48cff', '#d6bfff', '#f3ebff')
GREEN = ramp('#0c2416', '#14402a', '#1e6a3c', '#32a055', '#5cd47a', '#9af2a8', '#dcffe2')
BONE = ramp('#2c271e', '#463f31', '#655b47', '#877b62', '#a99d80', '#c9bfa2', '#e3dcc6', '#f4efe2')
PARCH = ramp('#3a2e1e', '#57452c', '#7a6340', '#9c845a', '#bba477', '#d6c299', '#ebdcb8')
WAX = ramp('#5b5346', '#80776a', '#a59c8a', '#c6bfab', '#e2dccb', '#f4f0e4')
FLAME = ramp('#8c2a0c', '#d0541a', '#ff8a2a', '#ffc04a', '#ffe48a', '#fff8d8')
CHAIN = IRON
TEAL = ramp('#0c2226', '#123840', '#1a5560', '#25787f', '#3ea2a2', '#74cfc4', '#bff0e6')


def pick(r, t, x, y):
    """A ramp colour for brightness t (0..1), dithered between neighbouring steps."""
    t = max(0.0, min(1.0, t))
    f = t * (len(r) - 1)
    i = int(f)
    frac = f - i
    if i >= len(r) - 1:
        return r[-1]
    # Clean bands: dither only in a narrow seam between two steps.
    if frac < 0.38:
        return r[i]
    if frac > 0.62:
        return r[i + 1]
    return r[i + 1] if (x + y) % 2 else r[i]


class Spr:
    def __init__(self, w, h, seed=1):
        self.W, self.H = w, h
        self.im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        self.p = self.im.load()
        self.emit = {}
        self.rng = random.Random(seed)

    # ------------------------------------------------------------------ pixels
    def inb(self, x, y):
        return 0 <= x < self.W and 0 <= y < self.H

    def set(self, x, y, c, emit=None):
        x, y = int(round(x)), int(round(y))
        if self.inb(x, y):
            self.p[x, y] = (*c[:3], 255)
            if emit:
                self.emit[(x, y)] = emit
            elif (x, y) in self.emit:
                del self.emit[(x, y)]

    def get(self, x, y):
        return self.p[x, y] if self.inb(x, y) else (0, 0, 0, 0)

    def solid(self, x, y):
        return self.inb(x, y) and self.p[x, y][3] > 0

    # ------------------------------------------------------------------ fills
    def fill(self, pts, f, emit=None):
        for (x, y) in pts:
            c = f(x, y) if callable(f) else f
            if c is not None:
                self.set(x, y, c, emit)

    def rect(self, x0, y0, x1, y1, f, emit=None):
        self.fill([(x, y) for y in range(int(y0), int(y1) + 1) for x in range(int(x0), int(x1) + 1)], f, emit)

    def ellipse_pts(self, cx, cy, rx, ry):
        out = []
        for y in range(int(math.floor(cy - ry)), int(math.ceil(cy + ry)) + 1):
            for x in range(int(math.floor(cx - rx)), int(math.ceil(cx + rx)) + 1):
                if ((x + 0.5 - cx) / max(rx, 0.01)) ** 2 + ((y + 0.5 - cy) / max(ry, 0.01)) ** 2 <= 1.0:
                    out.append((x, y))
        return out

    def ellipse(self, cx, cy, rx, ry, f, emit=None):
        self.fill(self.ellipse_pts(cx, cy, rx, ry), f, emit)

    def ring(self, cx, cy, rx, ry, w, f, emit=None):
        inner = set(self.ellipse_pts(cx, cy, rx - w, ry - w * ry / max(rx, 1)))
        self.fill([q for q in self.ellipse_pts(cx, cy, rx, ry) if q not in inner], f, emit)

    def poly_pts(self, pts):
        ys = [p[1] for p in pts]
        out = []
        for y in range(int(math.floor(min(ys))), int(math.ceil(max(ys))) + 1):
            yc = y + 0.5
            xs = []
            n = len(pts)
            for i in range(n):
                (x1, y1), (x2, y2) = pts[i], pts[(i + 1) % n]
                if (y1 <= yc < y2) or (y2 <= yc < y1):
                    xs.append(x1 + (yc - y1) * (x2 - x1) / (y2 - y1))
            xs.sort()
            for a, b in zip(xs[::2], xs[1::2]):
                for x in range(int(math.ceil(a - 0.5)), int(math.floor(b - 0.5)) + 1):
                    out.append((x, y))
        return out

    def poly(self, pts, f, emit=None):
        self.fill(self.poly_pts(pts), f, emit)

    def line(self, x0, y0, x1, y1, c, emit=None, w=1):
        n = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
        for i in range(n + 1):
            t = i / max(n, 1)
            x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            for dx in range(w):
                for dy in range(w):
                    self.set(x + dx - w // 2, y + dy - w // 2, c, emit)

    # ------------------------------------------------------------------ shaded forms
    def box(self, x0, y0, w, top, front, r, light=0.0, tex=0.0, bevel=True):
        """A block seen from the front and above: `top` rows of lid, then `front` rows of face."""
        rng = self.rng
        x1 = x0 + w - 1
        for y in range(y0, y0 + top):
            for x in range(x0, x1 + 1):
                t = 0.78 + light - 0.10 * (x - x0) / max(w, 1) + 0.06 * (y0 + top - y) / max(top, 1)
                if tex and rng.random() < tex:
                    t -= 0.12
                self.set(x, y, pick(r, t, x, y))
        for y in range(y0 + top, y0 + top + front):
            for x in range(x0, x1 + 1):
                t = 0.42 + light - 0.16 * (y - y0 - top) / max(front, 1) - 0.06 * (x - x0) / max(w, 1)
                if tex and rng.random() < tex:
                    t -= 0.1
                self.set(x, y, pick(r, t, x, y))
        if bevel:
            for x in range(x0, x1 + 1):
                self.set(x, y0, pick(r, 0.95 + light, x, y0))
                self.set(x, y0 + top, pick(r, 0.62 + light, x, y0 + top))
            for y in range(y0 + top, y0 + top + front):
                self.set(x0, y, pick(r, 0.55 + light, x0, y))
                self.set(x1, y, pick(r, 0.22 + light, x1, y))

    def cyl(self, cx, y0, rx, ry, h, r, light=0.0, cap=None, tex=0.0):
        """An upright cylinder: body from y0 down `h` rows, with an elliptical cap on top."""
        for x in range(int(cx - rx), int(cx + rx) + 1):
            u = (x + 0.5 - cx) / rx
            if abs(u) > 1:
                continue
            nz = math.sqrt(max(0.0, 1 - u * u))
            lam = max(0.0, -0.62 * u + 0.78 * nz)
            yb = y0 + h + ry * nz
            for y in range(int(y0), int(math.ceil(yb))):
                t = 0.12 + 0.72 * lam + light - 0.08 * (y - y0) / max(h, 1)
                if tex and self.rng.random() < tex:
                    t -= 0.1
                self.set(x, y, pick(r, t, x, y))
        if cap is not False:
            cr = cap or r
            self.ellipse(cx, y0, rx, ry, lambda x, y: pick(cr, 0.80 + light - 0.25 * (x - cx + rx) / (2 * rx) + 0.1 * (y0 - y) / max(ry, 1), x, y))

    def sphere(self, cx, cy, rad, r, light=0.0, emit=None, spec=True):
        for (x, y) in self.ellipse_pts(cx, cy, rad, rad):
            nx = (x + 0.5 - cx) / rad
            ny = (y + 0.5 - cy) / rad
            nz = math.sqrt(max(0.0, 1 - nx * nx - ny * ny))
            lam = max(0.0, -0.5 * nx - 0.55 * ny + 0.67 * nz)
            self.set(x, y, pick(r, 0.1 + 0.85 * lam + light, x, y), emit)
        if spec:
            self.set(cx - rad * 0.4, cy - rad * 0.45, r[-1], emit)

    def cone(self, cx, ytop, rb, ybot, r, light=0.0):
        for y in range(int(ytop), int(ybot) + 1):
            rr = rb * (y - ytop) / max(ybot - ytop, 1)
            for x in range(int(cx - rr), int(cx + rr) + 1):
                u = (x + 0.5 - cx) / max(rr, 0.5)
                if abs(u) > 1.05:
                    continue
                nz = math.sqrt(max(0.0, 1 - min(1, u * u)))
                lam = max(0.0, -0.62 * u + 0.78 * nz)
                self.set(x, y, pick(r, 0.15 + 0.7 * lam + light, x, y))

    # ------------------------------------------------------------------ details
    def noise(self, x0, y0, x1, y1, amount, delta, r=None):
        """Speckle a region (stone grain, wood grain) by stepping pixels darker or lighter on their ramp."""
        for y in range(int(y0), int(y1) + 1):
            for x in range(int(x0), int(x1) + 1):
                if self.solid(x, y) and self.rng.random() < amount and (x, y) not in self.emit:
                    c = self.get(x, y)
                    k = 1 + delta
                    self.set(x, y, tuple(max(0, min(255, int(v * k))) for v in c[:3]))

    def cracks(self, x0, y0, x1, y1, n, col):
        for _ in range(n):
            x = self.rng.uniform(x0, x1)
            y = self.rng.uniform(y0, y1)
            for _ in range(self.rng.randint(3, 7)):
                if self.solid(int(x), int(y)):
                    self.set(x, y, col)
                x += self.rng.choice((-1, 0, 1))
                y += self.rng.choice((0, 1, 1))

    def candle(self, x, ybase, h, wax=WAX, lit=True):
        """A candle 3 px wide standing on ybase, `h` px of wax, with a flame and drips."""
        for y in range(ybase - h, ybase + 1):
            self.set(x - 1, y, wax[3])
            self.set(x, y, wax[5] if y < ybase - h + 2 else wax[4])
            self.set(x + 1, y, wax[1])
        self.set(x + 1, ybase - h + 2, wax[3])
        if lit:
            self.flame(x, ybase - h - 1)

    def flame(self, x, y, big=False, r=FLAME):
        self.set(x, y, r[5], 'flame')
        self.set(x, y - 1, r[4], 'flame')
        self.set(x, y - 2, r[3], 'flame')
        self.set(x - 1, y, r[3], 'flame')
        self.set(x + 1, y, r[2], 'flame')
        if big:
            self.set(x, y - 3, r[2], 'flame')
            self.set(x - 1, y - 1, r[3], 'flame')
            self.set(x + 1, y - 1, r[2], 'flame')
            self.set(x, y + 1, r[4], 'flame')

    def glyph(self, x, y, c, emit='rune', kind=None):
        """A tiny 3x3 or 3x4 rune."""
        g = kind if kind is not None else self.rng.randrange(10)
        shapes = [
            [(1, 0), (1, 1), (1, 2), (0, 1), (2, 1)],
            [(0, 0), (1, 1), (2, 2), (2, 0), (0, 2)],
            [(0, 0), (1, 0), (2, 0), (1, 1), (1, 2)],
            [(0, 0), (0, 1), (0, 2), (1, 1), (2, 0), (2, 2)],
            [(1, 0), (0, 1), (2, 1), (1, 2)],
            [(0, 2), (1, 1), (2, 0), (1, 0), (1, 2)],
            [(0, 0), (2, 0), (1, 1), (1, 2), (0, 2), (2, 2)],
            [(0, 0), (0, 1), (0, 2), (1, 2), (2, 2), (2, 1)],
            [(1, 0), (1, 1), (0, 2), (2, 2)],
            [(0, 1), (1, 0), (2, 1), (1, 2), (1, 1)],
        ]
        for dx, dy in shapes[g % len(shapes)]:
            self.set(x + dx, y + dy, c, emit)

    def panel(self, x0, y0, x1, y1, r, t=0.3):
        """A carved inset panel: dark upper-left edge, lit lower-right edge."""
        self.rect(x0, y0, x1, y1, lambda x, y: pick(r, t, x, y))
        for x in range(x0, x1 + 1):
            self.set(x, y0, pick(r, t - 0.22, x, y0))
            self.set(x, y1, pick(r, t + 0.3, x, y1))
        for y in range(y0, y1 + 1):
            self.set(x0, y, pick(r, t - 0.22, x0, y))
            self.set(x1, y, pick(r, t + 0.22, x1, y))

    def trim(self, x0, y0, x1, y1, r=None):
        """A gold strip (horizontal or vertical) with a highlight."""
        r = r or BRASS
        if y1 == y0:
            for x in range(x0, x1 + 1):
                self.set(x, y0, r[6] if x % 4 else r[7])
                self.set(x, y0 + 1, r[3])
        else:
            for y in range(y0, y1 + 1):
                self.set(x0, y, r[6])
                self.set(x0 + 1, y, r[3] if y % 3 else r[5])

    def chain(self, x0, y0, x1, y1, sag=4):
        n = int(math.hypot(x1 - x0, y1 - y0))
        for i in range(0, n + 1):
            t = i / max(n, 1)
            x = x0 + (x1 - x0) * t
            y = y0 + (y1 - y0) * t + sag * math.sin(math.pi * t)
            c = CHAIN[6] if i % 3 == 0 else (CHAIN[4] if i % 3 == 1 else CHAIN[2])
            self.set(x, y, c)

    # ------------------------------------------------------------------ finishing
    def outline(self, col=OUT):
        add = []
        for y in range(self.H):
            for x in range(self.W):
                if self.p[x, y][3] == 0 and any(self.solid(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    add.append((x, y))
        for (x, y) in add:
            self.p[x, y] = (*col, 255)

    def glow(self, colors, radius=4, strength=0.55):
        """Light the pixels around emissive ones (opaque pixels only: the sprite keeps its outline)."""
        light = {}
        for (ex, ey), kind in self.emit.items():
            col = colors.get(kind)
            if not col:
                continue
            for dy in range(-radius, radius + 1):
                for dx in range(-radius, radius + 1):
                    d = math.hypot(dx, dy)
                    if d == 0 or d > radius:
                        continue
                    k = strength * (1 - d / radius) ** 2
                    q = (ex + dx, ey + dy)
                    a = light.get(q, (0.0, 0.0, 0.0))
                    light[q] = (a[0] + col[0] * k, a[1] + col[1] * k, a[2] + col[2] * k)
        for (x, y), (r, g, b) in light.items():
            if self.solid(x, y) and (x, y) not in self.emit:
                c = self.p[x, y]
                self.p[x, y] = (min(255, int(c[0] + r * 0.35)), min(255, int(c[1] + g * 0.35)), min(255, int(c[2] + b * 0.35)), 255)

    def shadow(self, cx, cy, rx, ry, col=(8, 7, 12)):
        """A soft ground shadow under the piece (drawn first, under everything)."""
        for (x, y) in self.ellipse_pts(cx, cy, rx, ry):
            if not self.solid(x, y):
                self.set(x, y, col)


OUTLINE = (17, 17, 26)


def graphite(rgb):
    """The Library's graphite grade (build_facility_collection.py), the filter on every pack."""
    r, g, b = rgb
    l = (.2126 * r + .7152 * g + .0722 * b) / 255
    value = 255 * (.041 + .90 * l ** 1.35)
    return tuple(max(0, min(255, round(value + (c - 255 * l) * (.72 + .12 * l) + tint * (1 - l)))) for c, tint in zip(rgb, (-4, 2, 10)))


def polish(s, glows, radius=4, strength=0.55, keep_glow=0.0):
    """The final pass for an Artificial Kontrol piece, in order:
    stray specks cleared, glows baked, the graphite grade, a soft rim inside the edge, then one
    clean outline of #11111a round the silhouette (also on any edge touching the frame)."""
    W, H = s.W, s.H
    # 1. Specks with no solid neighbour (motes) would become outlined dots: clear them.
    for y in range(H):
        for x in range(W):
            if s.solid(x, y) and not any(s.solid(x + dx, y + dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1) if dx or dy):
                s.p[x, y] = (0, 0, 0, 0)
                s.emit.pop((x, y), None)
    # 2. Glow.
    s.glow(glows, radius, strength)
    # 3. Grade (lights keep a little of their own brightness when keep_glow > 0). Shadows are lifted
    #    a touch first so dark materials stay clear of the outline once graded.
    lift = 0.7     # shadows lifted so dark materials stay clear of the outline once graded
    desat = 0.72   # materials a little greyer than the lights
    for y in range(H):
        for x in range(W):
            c = s.p[x, y]
            if c[3]:
                if (x, y) in s.emit:
                    src = c[:3]
                else:
                    src = tuple(round(255 * (v / 255) ** lift) for v in c[:3])
                    # Materials a little greyer than the lights, like the lab sets (colour lives in the lights).
                    m = sum(src) / 3
                    r_, g_, b_ = src
                    brass = r_ >= g_ >= b_ and r_ - b_ > 45 and (0.299 * r_ + 0.587 * g_ + 0.114 * b_) > 85
                    k = 0.95 if brass else desat  # gold stays gold
                    src = tuple(round(m + (v - m) * k) for v in src)
                g = graphite(src)
                if keep_glow and (x, y) in s.emit:
                    g = tuple(round(gv * (1 - keep_glow) + cv * keep_glow) for gv, cv in zip(g, c[:3]))
                s.p[x, y] = (*g, 255)
    # 4. A soft rim: pixels just inside the edge are a shade darker (not the lights).
    edge = [(x, y) for y in range(H) for x in range(W) if s.solid(x, y) and any(not s.solid(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
    for (x, y) in edge:
        if (x, y) not in s.emit:
            c = s.p[x, y]
            s.p[x, y] = (int(c[0] * 0.78), int(c[1] * 0.78), int(c[2] * 0.8), 255)
    # 5. The outline: one ring outside the silhouette, and the frame's own edge where pixels touch it.
    add = [(x, y) for y in range(H) for x in range(W) if not s.solid(x, y) and any(s.solid(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
    for (x, y) in add:
        s.p[x, y] = (*OUTLINE, 255)
    for x in range(W):
        for y in (0, H - 1):
            if s.solid(x, y):
                s.p[x, y] = (*OUTLINE, 255)
    for y in range(H):
        for x in (0, W - 1):
            if s.solid(x, y):
                s.p[x, y] = (*OUTLINE, 255)
    return s


GLOWS = {'flame': (255, 170, 60), 'rune': (170, 120, 255), 'green': (90, 240, 130), 'red': (230, 60, 70), 'teal': (90, 220, 210), 'gold': (255, 210, 120)}
