"""Occult Set A: twenty large pieces for Artificial Kontrol (32 px per tile), drawn in code and approved
2026-12-14. Each item lists its footprint in tiles (w x h); the picture rises above it."""
import math

from px import (BONE, BRASS, FLAME, GLOWS, GREEN, IRON, OBSID, OUT, PARCH, RED, STONE, TEAL, VIOLET, WAX, WOOD,
                Spr, pick, polish)

KEEP_GLOW = 0.35  # lights keep a little of their own brightness through the grade

ITEMS = []


def item(id, name, w, h, category, flat=False, blocking=True):
    def deco(fn):
        ITEMS.append(dict(id=id, name=name, w=w, h=h, category=category, flat=flat, blocking=blocking, draw=fn))
        return fn
    return deco


def finish(s, glow=True, radius=4, strength=0.55):
    return polish(s, GLOWS if glow else {}, radius, strength, keep_glow=KEEP_GLOW)


def skull(s, cx, cy, r=4, look=0):
    """A small skull: cranium, eye sockets, cheekbones, teeth."""
    s.sphere(cx, cy, r, BONE, 0.05)
    s.rect(cx - r + 1, cy + 1, cx + r - 1, cy + r, lambda x, y: pick(BONE, 0.55 - 0.1 * (x - cx) / r, x, y))
    s.rect(cx - r + 2, cy + r + 1, cx + r - 2, cy + r + 2, lambda x, y: BONE[5] if x % 2 else BONE[2])
    for ex in (cx - 2 + look, cx + 1 + look):
        s.rect(ex, cy, ex + 1, cy + 1, OUT)
    s.set(cx + look, cy + 3, OUT)


def book(s, x, y, w, h, cover, glow=False):
    """An open book seen from above: two pages with text lines, cover showing at the edges."""
    s.rect(x - 1, y + 1, x + w, y + h + 1, cover[2])
    half = w // 2
    for side in (0, 1):
        x0 = x + side * half
        s.rect(x0, y, x0 + half - 1, y + h, lambda xx, yy: pick(PARCH, 0.82 - 0.25 * abs(xx - (x + half - 0.5)) / half * (1 if side else -1) * 0 - (0.18 if (side == 0 and xx > x + half - 3) or (side == 1 and xx < x + half + 2) else 0), xx, yy))
        for ly in range(y + 2, y + h - 1, 2):
            for lx in range(x0 + 2, x0 + half - 2):
                if s.rng.random() < 0.7:
                    s.set(lx, ly, VIOLET[5] if glow else PARCH[2], 'rune' if glow else None)
    s.line(x + half, y, x + half, y + h, PARCH[1])


# ---------------------------------------------------------------------------------------------- 1
@item('oc_obsidian_altar', 'Obsidian altar', 3, 2, 'Rituals')
def obsidian_altar():
    s = Spr(96, 90, seed=11)
    # Two-step stone dais.
    s.box(1, 62, 94, 8, 15, STONE, tex=0.06)
    s.box(5, 56, 86, 7, 8, STONE, light=0.05, tex=0.06)
    # The altar block, on clawed gold feet.
    for x in (9, 80):
        s.box(x, 60, 8, 2, 4, BRASS, light=0.05)
    s.box(10, 22, 76, 18, 38, OBSID, light=0.06)
    s.noise(10, 22, 85, 60, 0.07, 0.3)
    # Marble veins on the lid.
    for _ in range(5):
        x, y = s.rng.randint(12, 84), s.rng.randint(23, 38)
        for _ in range(8):
            s.set(x, y, OBSID[5])
            x += s.rng.choice((1, 1, 2))
            y += s.rng.choice((-1, 0, 1))
            if not (23 <= y <= 38 and x < 85):
                break
    # Gold edging and corner pillars.
    s.trim(10, 40, 85, 40)
    s.trim(10, 57, 85, 57)
    for x in (10, 84):
        s.trim(x, 41, x, 56)
    for x in (10, 82):
        s.box(x, 18, 4, 3, 2, BRASS, light=0.1)
    # Carved panels with runes either side of the runner.
    for (x0, x1) in ((15, 34), (61, 80)):
        s.panel(x0, 44, x1, 54, OBSID, 0.28)
        for i, gx in enumerate(range(x0 + 3, x1 - 2, 5)):
            s.glyph(gx, 48, VIOLET[5 + (i % 2)], kind=i + x0)
    # Crimson runner over the top and down the front, trimmed in gold, with an eye sigil.
    s.rect(39, 22, 56, 41, lambda x, y: pick(RED, 0.66 - 0.28 * (x - 39) / 18, x, y))
    s.poly([(39, 41), (57, 41), (57, 64), (48, 71), (39, 64)], lambda x, y: pick(RED, 0.5 - 0.22 * (x - 39) / 18 - 0.12 * (y - 41) / 30, x, y))
    for y in range(22, 65):
        s.set(39, y, BRASS[6])
        s.set(56, y, BRASS[4])
    s.line(39, 64, 48, 71, BRASS[6])
    s.line(48, 71, 56, 64, BRASS[4])
    for y in (26, 30, 34):
        for x in range(41, 55, 3):
            s.set(x, y, RED[7])
    s.ellipse(48, 55, 6, 3.5, BRASS[6])
    s.ellipse(48, 55, 4.5, 2.4, BONE[7])
    s.ellipse(48, 55, 2, 2, RED[6], 'red')
    s.set(48, 54, RED[7], 'red')
    for dy in (-6, 6):
        s.set(48, 55 + dy, BRASS[6])
    for dx in (-8, 8):
        s.set(48 + dx, 55, BRASS[6])
    # On the altar: candle clusters with puddled wax, a skull, a glowing grimoire, a blood bowl, a dagger.
    for (x, h) in ((15, 20), (20, 14), (24, 9), (81, 20), (76, 14), (72, 9)):
        s.candle(x, 36, h)
    s.ellipse(19, 37, 7, 1.5, WAX[3])
    s.ellipse(77, 37, 7, 1.5, WAX[3])
    skull(s, 31, 28, 5)
    book(s, 60, 24, 14, 9, RED, glow=True)
    s.ellipse(48, 31, 6.5, 3, lambda x, y: pick(BRASS, 0.8 - 0.4 * (x - 41) / 13, x, y))
    s.ellipse(48, 30, 4.5, 1.8, RED[6], 'red')
    s.set(46, 30, RED[7], 'red')
    s.line(40, 38, 51, 34, IRON[7])
    s.line(41, 39, 51, 35, IRON[4])
    s.rect(52, 33, 54, 35, BRASS[5])
    s.set(55, 34, BRASS[3])
    return finish(s)


# ---------------------------------------------------------------------------------------------- 2
@item('oc_rune_obelisk', 'Rune obelisk', 2, 1, 'Rituals')
def rune_obelisk():
    s = Spr(64, 150, seed=12)
    s.box(3, 124, 58, 8, 17, STONE, tex=0.06)
    s.box(9, 113, 46, 7, 12, STONE, light=0.05, tex=0.06)
    s.box(15, 106, 34, 5, 8, OBSID, light=0.1)
    s.trim(15, 111, 48, 111)
    # Tapered shaft: a lit front face with a bright left edge, and a darker right side.
    s.poly([(19, 107), (41, 107), (37, 32), (24, 32)], lambda x, y: pick(OBSID, 0.66 - 0.32 * (x - 19) / 22 + 0.1 * (107 - y) / 75, x, y))
    s.poly([(41, 107), (46, 107), (39, 32), (37, 32)], lambda x, y: pick(OBSID, 0.16, x, y))
    for y in range(32, 108):
        xl = 24 + (19 - 24) * (y - 32) / 75
        s.set(xl, y, OBSID[6])
    s.noise(19, 32, 46, 107, 0.06, 0.35)
    # Brass bands.
    for y, (xa, xb) in ((60, (22, 43)), (86, (21, 45))):
        for x in range(xa, xb + 1):
            s.set(x, y, BRASS[6] if x < xb - 4 else BRASS[3])
            s.set(x, y + 1, BRASS[3])
    # Capstone.
    s.poly([(24, 32), (39, 32), (32, 13)], lambda x, y: pick(BRASS, 0.95 - 0.5 * (x - 24) / 15, x, y))
    s.line(32, 14, 25, 31, BRASS[7])
    s.trim(23, 32, 39, 32)
    # Runes down the face and an eye beneath the capstone.
    for i, y in enumerate(range(66, 104, 6)):
        s.glyph(30, y, VIOLET[5 + (i % 2)], kind=i)
    for i, y in enumerate(range(44, 58, 6)):
        s.glyph(30, y, VIOLET[6], kind=i + 5)
    s.ellipse(31.5, 38, 4.5, 2.5, VIOLET[6], 'rune')
    s.ellipse(31.5, 38, 1.6, 1.8, OUT)
    s.set(30, 37, VIOLET[7], 'rune')
    # A shard floating over the tip, and motes.
    s.poly([(32, 0), (36, 5), (32, 10), (28, 5)], lambda x, y: pick(VIOLET, 0.95 - 0.5 * (x - 28) / 8, x, y), 'rune')
    for (x, y) in ((22, 6), (42, 12), (18, 20), (46, 24)):
        s.set(x, y, VIOLET[6], 'rune')
    # Chains and a sigil lock round the base.
    s.chain(19, 98, 45, 99, 3)
    s.chain(19, 92, 45, 94, 2)
    s.rect(28, 98, 36, 105, BRASS[3])
    s.rect(29, 99, 35, 104, BRASS[6])
    s.glyph(31, 100, RED[6], 'red', kind=4)
    for x in (7, 57):
        s.candle(x, 130, 10)
    return finish(s, strength=0.65)


# ---------------------------------------------------------------------------------------------- 3
@item('oc_iron_candelabra', 'Grand candelabra', 2, 1, 'Rituals')
def iron_candelabra():
    s = Spr(64, 116, seed=13)
    # Heavy round foot with three claws.
    s.ellipse(32, 104, 14, 5, lambda x, y: pick(IRON, 0.75 - 0.5 * (x - 18) / 28, x, y))
    s.rect(18, 104, 46, 107, lambda x, y: pick(IRON, 0.35 - 0.2 * (x - 18) / 28, x, y))
    s.ellipse(32, 107, 14, 3, lambda x, y: pick(IRON, 0.3 - 0.2 * (x - 18) / 28, x, y) if y > 106 else None)
    for (x, d) in ((15, -1), (49, 1), (32, 0)):
        s.ellipse(x, 109 if d else 111, 4, 2.2, lambda xx, yy: pick(IRON, 0.7 - 0.4 * (xx - x + 4) / 8, xx, yy))
    s.ellipse(32, 99, 8, 3, lambda x, y: pick(BRASS, 0.85 - 0.5 * (x - 24) / 16, x, y))
    # Stem with ornate knops.
    s.rect(30, 36, 34, 99, lambda x, y: pick(IRON, [0.8, 0.62, 0.45, 0.3, 0.18][x - 30], x, y))
    for (y, r) in ((90, 5), (74, 4), (58, 4.5), (44, 3.5)):
        s.sphere(32, y, r, BRASS if r == 5 else IRON, 0.05)
    # Arms: scrolled, two pixels thick, in three tiers.
    tips = []
    for (y, span, lift) in ((70, 26, 14), (54, 19, 12), (40, 11, 9)):
        for side in (-1, 1):
            pts = []
            for i in range(0, 31):
                t = i / 30
                x = 32 + side * span * t
                yy = y - lift * math.sin(math.pi * t * 0.85) + 3 * t * t
                pts.append((x, yy))
            for (a1, b1) in zip(pts, pts[1:]):
                s.line(a1[0], a1[1], b1[0], b1[1], IRON[6])
                s.line(a1[0], a1[1] + 1, b1[0], b1[1] + 1, IRON[3])
            # A curl under the arm.
            cx, cy = pts[10][0], pts[10][1] + 4
            for k in range(10):
                ang = k / 10 * math.tau * 0.8
                s.set(cx + side * 2.2 * math.cos(ang), cy + 2.2 * math.sin(ang), IRON[5])
            tips.append(pts[-1])
    tips.append((32, 34))
    for (x, y) in tips:
        x, y = int(round(x)), int(round(y))
        s.ellipse(x, y + 1, 4, 1.8, lambda xx, yy: pick(BRASS, 0.85 - 0.5 * (xx - x + 4) / 8, xx, yy))
        s.rect(x - 1, y + 2, x + 1, y + 3, BRASS[3])
        h = 8 + (x * 7 + y) % 5
        s.candle(x, y - 1, h)
        if (x + y) % 2 == 0:
            s.set(x - 2, y, WAX[4])
            s.set(x - 2, y + 1, WAX[3])
    return finish(s, strength=0.6)


# ---------------------------------------------------------------------------------------------- 4
@item('oc_scrying_orb', 'Scrying orb', 2, 1, 'Rituals')
def scrying_orb():
    s = Spr(64, 108, seed=14)
    s.box(6, 92, 52, 7, 12, STONE, tex=0.06)
    s.box(12, 84, 40, 6, 8, STONE, light=0.05, tex=0.06)
    # Fluted column.
    s.cyl(32, 52, 9, 3.5, 32, STONE)
    for x in (26, 30, 34, 38):
        for y in range(54, 84):
            s.set(x, y, pick(STONE, 0.15 if x > 32 else 0.3, x, y))
    s.cracks(24, 60, 40, 82, 3, STONE[1])
    # Capital and a brass collar.
    s.box(19, 46, 26, 4, 5, STONE, light=0.1)
    s.ellipse(32, 46, 11, 3, BRASS[5])
    s.ring(32, 46, 11, 3, 1, BRASS[7])
    # Four brass claws (back pair first).
    def claw(x0, side, front):
        for i in range(14):
            t = i / 13
            x = x0 + side * 9 * math.sin(math.pi * t * 0.95)
            y = 45 - 24 * t
            s.set(x, y, BRASS[6] if front else BRASS[4])
            s.set(x + 1, y, BRASS[3] if front else BRASS[2])
        s.set(x0 + side * 1, 21, BRASS[7])
    claw(27, -1, False)
    claw(37, 1, False)
    s.sphere(32, 31, 15, VIOLET, 0.0, 'rune')
    for i in range(110):
        a = i * 0.19
        rr = 1.5 + i * 0.11
        x = 32 + rr * math.cos(a)
        y = 31 + rr * math.sin(a) * 0.85
        if (x - 32) ** 2 + (y - 31) ** 2 < 13 ** 2:
            s.set(x, y, TEAL[6] if i % 3 else VIOLET[7], 'teal')
    for (x, y) in ((25, 23), (26, 23), (25, 24), (24, 25)):
        s.set(x, y, (250, 246, 255), 'rune')
    # The cradle: a brass cup and three prongs gripping the glass.
    s.ellipse(32, 45, 10, 3, lambda x, y: pick(BRASS, 0.85 - 0.5 * (x - 22) / 20, x, y))
    for (pts, lit) in (([(23, 44), (19, 38), (18, 31), (19, 25)], True), ([(41, 44), (45, 38), (46, 31), (45, 25)], False), ([(32, 46), (32, 40)], True)):
        for (p0, p1) in zip(pts, pts[1:]):
            s.line(p0[0], p0[1], p1[0], p1[1], BRASS[7] if lit else BRASS[5])
            s.line(p0[0] + 1, p0[1], p1[0] + 1, p1[1], BRASS[4] if lit else BRASS[2])
    for (x, y) in ((8, 14), (56, 20), (12, 40), (52, 6), (44, 2), (18, 4)):
        s.set(x, y, VIOLET[6], 'rune')
    return finish(s, radius=5, strength=0.6)


# ---------------------------------------------------------------------------------------------- 5
@item('oc_summoning_circle', 'Summoning circle', 4, 4, 'Rituals', flat=True, blocking=False)
def summoning_circle():
    s = Spr(128, 128, seed=15)
    c = 63.5
    s.ring(c, c, 61, 61, 9, lambda x, y: pick(RED, 0.12, x, y))
    s.ring(c, c, 61, 61, 2, lambda x, y: pick(RED, 0.72, x, y))
    s.ring(c, c, 53, 53, 2, lambda x, y: pick(RED, 0.6, x, y))
    # Runes round the band.
    for i in range(30):
        a = i / 30 * math.tau
        s.glyph(c + 56.5 * math.cos(a) - 1, c + 56.5 * math.sin(a) - 1, VIOLET[6], kind=i)
    # The star.
    pts = [(c + 51 * math.cos(-math.pi / 2 + k * math.tau / 5), c + 51 * math.sin(-math.pi / 2 + k * math.tau / 5)) for k in range(5)]
    for k in range(5):
        a, b = pts[k], pts[(k + 2) % 5]
        s.line(a[0], a[1], b[0], b[1], RED[6], w=2)
    s.ring(c, c, 18, 18, 2, lambda x, y: pick(RED, 0.55, x, y))
    # The eye at the middle.
    s.ellipse(c, c, 9, 5, lambda x, y: VIOLET[2])
    s.ellipse(c, c, 7, 3.5, VIOLET[5], 'rune')
    s.ellipse(c, c, 2.5, 2.5, OUT)
    s.set(c - 1, c - 1, VIOLET[7], 'rune')
    # Chalk dust and drips.
    for _ in range(140):
        a = s.rng.uniform(0, math.tau)
        r = s.rng.choice((s.rng.uniform(49, 64), s.rng.uniform(0, 50)))
        x, y = c + r * math.cos(a), c + r * math.sin(a)
        if s.rng.random() < 0.4:
            s.set(x, y, (170, 165, 160) if s.rng.random() < 0.6 else RED[3])
    # Candles at the points of the star.
    for (x, y) in pts:
        s.candle(round(x), round(y) + 2, 7)
    return finish(s, radius=5, strength=0.6)


# ---------------------------------------------------------------------------------------------- 6
@item('oc_sealed_sarcophagus', 'Sealed sarcophagus', 3, 2, 'Rituals')
def sealed_sarcophagus():
    s = Spr(96, 86, seed=16)
    s.box(1, 64, 94, 6, 14, STONE, tex=0.06)
    # The stone chest.
    s.box(8, 34, 80, 6, 32, STONE, light=0.02, tex=0.05)
    for x0 in (8, 82):
        s.box(x0, 34, 6, 2, 34, STONE, light=0.12)
    s.panel(16, 44, 79, 62, STONE, 0.3)
    # A frieze of skulls between runes.
    for i, x in enumerate(range(22, 76, 12)):
        skull(s, x, 50, 3)
        if x + 6 < 76:
            s.glyph(x + 5, 52, VIOLET[5], kind=i)
    s.cracks(10, 40, 86, 66, 5, STONE[1])
    # Light spilling from the gap where the lid has been pushed aside.
    for x in range(9, 15):
        s.set(x, 34, VIOLET[7], 'rune')
        s.set(x, 35, VIOLET[5], 'rune')
    # The heavy lid, pitched, shifted to the right.
    s.box(14, 18, 80, 12, 8, STONE, light=0.14, tex=0.04)
    s.poly([(18, 18), (90, 18), (86, 11), (22, 11)], lambda x, y: pick(STONE, 0.92 - 0.25 * (x - 18) / 72, x, y))
    s.line(22, 11, 86, 11, STONE[7])
    # A carved seal on the lid.
    cx, cy = 54, 23
    s.ellipse(cx, cy, 10, 4.2, STONE[3])
    s.ring(cx, cy, 10, 4.2, 1, STONE[7])
    pts = [(cx + 8 * math.cos(-math.pi / 2 + k * math.tau / 7), cy + 3.3 * math.sin(-math.pi / 2 + k * math.tau / 7)) for k in range(7)]
    for k in range(7):
        a1, b1 = pts[k], pts[(k + 3) % 7]
        s.line(a1[0], a1[1], b1[0], b1[1], VIOLET[5], 'rune')
    for gx in list(range(22, 42, 6)) + list(range(68, 88, 6)):
        s.set(gx + 1, 21, STONE[2])
        s.set(gx, 22, STONE[2])
        s.set(gx + 2, 22, STONE[2])
        s.set(gx + 1, 23, STONE[2])
        s.set(gx + 1, 22, STONE[6])
    # Chains round the chest, with a padlock.
    for x in (30, 70):
        for y in range(18, 64):
            c = IRON[6] if y % 3 == 0 else (IRON[4] if y % 3 == 1 else IRON[2])
            s.set(x, y, c)
            s.set(x + 1, y, IRON[2] if y % 3 else IRON[5])
    s.box(66, 56, 10, 2, 9, BRASS, light=0.1)
    s.ring(71, 55, 3, 3, 1, IRON[6])
    s.rect(70, 60, 71, 62, OUT)
    for x in (4, 92):
        s.candle(x, 68, 10)
    return finish(s, strength=0.6)


# ---------------------------------------------------------------------------------------------- 7
@item('oc_seance_table', 'Séance table', 3, 2, 'Rituals')
def seance_table():
    s = Spr(96, 84, seed=17)
    # Round table on a heavy pedestal.
    s.cyl(48, 52, 9, 3, 18, WOOD)
    s.ellipse(48, 74, 18, 5, lambda x, y: pick(WOOD, 0.55 - 0.4 * (x - 30) / 36, x, y))
    s.rect(30, 74, 66, 76, lambda x, y: pick(WOOD, 0.25, x, y))
    s.ellipse(48, 46, 44, 19, lambda x, y: pick(WOOD, 0.35 - 0.2 * (x - 4) / 88, x, y))
    s.ellipse(48, 42, 44, 18, lambda x, y: pick(WOOD, 0.72 - 0.35 * (x - 4) / 88 + 0.1 * (42 - y) / 18, x, y))
    s.ring(48, 42, 44, 18, 2, lambda x, y: pick(BRASS, 0.75 - 0.4 * (x - 4) / 88, x, y))
    # Velvet cloth.
    s.ellipse(48, 42, 34, 13.5, lambda x, y: pick(RED, 0.5 - 0.25 * (x - 14) / 68, x, y))
    # The talking board: letters in two arcs, YES/NO corners, the numbers row.
    s.rect(28, 33, 68, 51, lambda x, y: pick(PARCH, 0.62 - 0.2 * (x - 28) / 40, x, y))
    for x in range(28, 69):
        s.set(x, 33, PARCH[6])
        s.set(x, 51, PARCH[1])
    for i in range(13):
        t = i / 12
        s.set(31 + 34 * t, 40 - 4 * math.sin(math.pi * t), OUT)
        s.set(31 + 34 * t, 44 - 3 * math.sin(math.pi * t), OUT)
    for x in range(34, 63, 3):
        s.set(x, 48, PARCH[1])
    s.ellipse(32, 36, 2, 1.2, OUT)
    s.ellipse(64, 36, 2, 1.2, OUT)
    # The planchette, glowing at its window.
    s.poly([(45, 39), (54, 41), (47, 47)], lambda x, y: pick(BONE, 0.75 - 0.3 * (x - 45) / 9, x, y))
    s.set(48, 42, VIOLET[7], 'rune')
    s.set(49, 42, VIOLET[6], 'rune')
    # Candles, a crystal, a dish of salt and a pocket watch.
    for (x, y, h) in ((16, 40, 12), (20, 47, 9), (80, 40, 12), (76, 47, 9), (48, 30, 7)):
        s.candle(x, y, h)
    s.poly([(73, 31), (76, 26), (79, 31), (76, 34)], lambda x, y: pick(VIOLET, 0.9 - 0.5 * (x - 73) / 6, x, y), 'rune')
    s.ellipse(22, 33, 4, 2, BONE[6])
    s.ellipse(22, 33, 2.5, 1.2, BONE[7])
    s.ellipse(30, 55, 3, 2, BRASS[6])
    s.set(30, 55, OUT)
    s.line(33, 55, 38, 53, BRASS[4])
    return finish(s, strength=0.6)


# ---------------------------------------------------------------------------------------------- 8
@item('oc_ritual_brazier', 'Ritual brazier', 2, 1, 'Rituals')
def ritual_brazier():
    s = Spr(64, 96, seed=18)
    # Three legs ending in hooves.
    for (x0, x1) in ((24, 12), (40, 52), (32, 32)):
        s.line(x0, 62, x1, 90, IRON[5], w=2)
        s.line(x0 + 1, 62, x1 + 1, 90, IRON[2])
        s.box(x1 - 2, 88, 5, 2, 3, IRON, light=0.1)
    s.ellipse(32, 76, 9, 2.5, IRON[4])
    s.ring(32, 76, 9, 2.5, 1, IRON[6])
    # The bowl: a wide iron cauldron with a brass rim and rune band.
    s.ellipse(32, 52, 22, 12, lambda x, y: pick(IRON, 0.55 - 0.45 * (x - 10) / 44 - 0.1 * (y - 52) / 12, x, y) if y >= 50 else None)
    s.rect(10, 44, 54, 52, lambda x, y: pick(IRON, 0.6 - 0.45 * (x - 10) / 44, x, y))
    for i, x in enumerate(range(14, 50, 7)):
        s.glyph(x, 50, GREEN[4], 'green', kind=i)
    s.ellipse(32, 44, 23, 6, lambda x, y: pick(BRASS, 0.9 - 0.5 * (x - 9) / 46, x, y))
    s.ellipse(32, 44, 20, 4.5, lambda x, y: pick(GREEN, 0.2, x, y))
    # Coals and green fire.
    for _ in range(40):
        x = s.rng.uniform(14, 50)
        y = s.rng.uniform(41, 47)
        if ((x - 32) / 19) ** 2 + ((y - 44) / 4) ** 2 < 1:
            s.set(x, y, GREEN[s.rng.randint(3, 6)], 'green')
    # Green fire: layered teardrop tongues, bright at the core.
    tongues = [(17, 16), (23, 26), (29, 34), (35, 30), (41, 24), (47, 15), (26, 18), (38, 20), (32, 22)]
    for layer, (col, shrink) in enumerate(((GREEN[3], 1.0), (GREEN[5], 0.66), (GREEN[6], 0.36))):
        for k, (x0, h) in enumerate(tongues):
            h2 = h * (1 - 0.18 * layer)
            for y in range(int(45 - h2), 46):
                t = (45 - y) / h2
                w = 4.2 * shrink * (max(0.0, math.sin(math.pi * min(1, (1 - t) * 0.95 + 0.05))) ** 0.8) * (1 - t * 0.55)
                sway = 2.2 * t * t * math.sin(k * 1.9)
                for x in range(int(round(x0 + sway - w)), int(round(x0 + sway + w)) + 1):
                    s.set(x, y, col, 'green')
    for (x, y) in ((20, 8), (40, 4), (30, 12), (46, 14), (14, 16)):
        s.set(x, y, GREEN[5], 'green')
    # Handles.
    s.ring(8, 48, 4, 4, 1, IRON[6])
    s.ring(56, 48, 4, 4, 1, IRON[4])
    return finish(s, radius=6, strength=0.7)


# ---------------------------------------------------------------------------------------------- 9
@item('oc_containment_cage', 'Containment cage', 2, 2, 'Rituals')
def containment_cage():
    s = Spr(64, 120, seed=19)
    # Base plate with a sigil, and the cage behind / in front of the energy.
    s.box(2, 92, 60, 14, 12, IRON, light=0.06)
    s.ellipse(32, 99, 24, 6, lambda x, y: pick(IRON, 0.35, x, y))
    s.ring(32, 99, 24, 6, 1, RED[5], 'red')
    s.ring(32, 99, 16, 4, 1, RED[4], 'red')
    for k in range(6):
        a = k / 6 * math.tau
        s.glyph(32 + 20 * math.cos(a) - 1, 98 + 5 * math.sin(a) - 1, RED[6], 'red', kind=k)
    s.trim(2, 105, 61, 105)
    # Back bars.
    for x in range(8, 57, 6):
        s.rect(x, 26, x + 1, 99, IRON[2])
    # The thing inside: a knot of violet light.
    s.sphere(32, 64, 13, VIOLET, 0.1, 'rune')
    for i in range(60):
        a = i * 0.5
        rr = 13 + 6 * math.sin(i * 1.7)
        s.set(32 + rr * math.cos(a), 64 + rr * math.sin(a), VIOLET[6], 'rune')
    for (x, y) in ((28, 60), (36, 60)):
        s.set(x, y, (255, 255, 255), 'rune')
        s.set(x + 1, y, VIOLET[7], 'rune')
    # Front bars, rings, and a brass dome with a crank on top.
    for x in range(5, 60, 6):
        s.rect(x, 26, x + 1, 101, lambda xx, y: IRON[6] if xx == x else IRON[3])
    for y in (40, 70):
        s.rect(4, y, 60, y + 1, lambda x, yy: pick(IRON, 0.7 - 0.4 * (x - 4) / 56, x, yy))
    s.ellipse(32, 26, 29, 7, lambda x, y: pick(BRASS, 0.82 - 0.5 * (x - 3) / 58, x, y))
    s.cone(32, 4, 27, 26, BRASS, 0.05)
    s.ring(32, 26, 29, 7, 1, BRASS[7])
    for gx in range(16, 50, 7):
        s.glyph(gx, 18, VIOLET[5], kind=gx)
    s.sphere(32, 4, 3, BRASS, 0.1)
    # Warning plate.
    s.box(22, 80, 20, 2, 9, BRASS, light=0.1)
    for x in range(24, 40, 2):
        s.set(x, 85, OUT)
    return finish(s, radius=5, strength=0.6)


# ---------------------------------------------------------------------------------------------- 10
@item('oc_bone_throne', 'Bone throne', 2, 2, 'Rituals')
def bone_throne():
    s = Spr(64, 118, seed=20)
    s.box(2, 92, 60, 10, 14, STONE, tex=0.06)
    # A tall back of stacked bones fanning out, crowned with horns.
    for k in range(13):
        t = k / 12
        x = 6 + 52 * t
        top = 14 + 26 * abs(t - 0.5) ** 1.4 * 2
        s.rect(x - 1.5, top, x + 1.5, 70, lambda xx, y: pick(BONE, 0.85 - 0.45 * abs(xx - x) / 2 - 0.25 * (y - top) / 60, xx, y))
        s.ellipse(x, top, 2.6, 2.2, BONE[6])
        for y in range(int(top) + 8, 70, 9):
            s.rect(x - 2, y, x + 2, y + 1, BONE[3])
    for side in (-1, 1):
        for i in range(18):
            t = i / 17
            x = 32 + side * (14 + 14 * t)
            y = 18 - 16 * math.sin(math.pi * t * 0.7) + 6 * t
            r = 3.2 * (1 - t) + 0.8
            s.ellipse(x, y, r, r, lambda xx, yy: pick(BONE, 0.9 - 0.4 * (xx - x + r) / (2 * r), xx, yy))
    # Skulls set into the back.
    for (x, y) in ((32, 26), (20, 40), (44, 40), (32, 50)):
        skull(s, x, y, 4)
    # Seat with crimson velvet and skull armrests.
    s.box(8, 64, 48, 12, 18, BONE, light=-0.1)
    s.box(12, 62, 40, 10, 6, RED, light=0.05)
    for x in range(13, 52, 4):
        s.set(x, 66, RED[7])
    for x in (8, 50):
        s.box(x, 56, 7, 5, 22, BONE, light=0.0)
        skull(s, x + 3, 56, 4)
    for x in range(12, 53, 5):
        s.ellipse(x, 84, 2, 1.5, BONE[6])
    for x in (4, 60):
        s.candle(x, 98, 10)
    return finish(s, strength=0.55)


def jar(s, x, ybase, w, h, liquid, emit=None, lid=BRASS):
    """A glass jar with a coloured liquid and a lid."""
    s.rect(x, ybase - h, x + w - 1, ybase, lambda xx, y: pick(STONE, 0.65 if xx == x else 0.4, xx, y))
    s.rect(x + 1, ybase - h + 3, x + w - 2, ybase - 1, lambda xx, y: pick(liquid, 0.7 - 0.4 * (xx - x) / w, xx, y), emit)
    s.set(x + 1, ybase - h + 3, liquid[-1], emit)
    s.rect(x, ybase - h - 1, x + w - 1, ybase - h, lid[5])
    s.set(x + w - 1, ybase - h, lid[3])


# ---------------------------------------------------------------------------------------------- 11
@item('oc_occult_bookcase', 'Occult bookcase', 3, 1, 'Storage')
def occult_bookcase():
    s = Spr(96, 118, seed=21)
    # A tall carved case with a pointed crest.
    s.box(2, 14, 92, 4, 100, WOOD, light=0.02)
    s.poly([(2, 15), (94, 15), (78, 4), (48, 0), (18, 4)], lambda x, y: pick(WOOD, 0.7 - 0.35 * (x - 2) / 92, x, y))
    s.ellipse(48, 7, 5, 4, BRASS[5])
    s.ellipse(48, 7, 3, 2, VIOLET[5], 'rune')
    s.set(48, 7, OUT)
    for x in (2, 90):
        s.box(x, 14, 4, 0, 101, WOOD, light=0.14, bevel=False)
    shelves = [20, 44, 68, 92]
    for i, y0 in enumerate(shelves):
        y1 = y0 + 21
        s.rect(6, y0, 89, y1, lambda x, y: pick(WOOD, 0.08 + 0.05 * (y - y0) / 21, x, y))
        s.rect(6, y1 + 1, 89, y1 + 2, lambda x, y: pick(WOOD, 0.75 if y == y1 + 1 else 0.4, x, y))
        x = 7
        r = s.rng
        while x < 88:
            kind = r.random()
            if kind < 0.72:
                w = r.randint(3, 5)
                h = r.randint(13, 20)
                col = r.choice((RED, VIOLET, GREEN, WOOD, BRASS, TEAL, OBSID))
                lean = 1 if r.random() < 0.08 else 0
                s.rect(x, y1 - h + 1, x + w - 1, y1, lambda xx, y: pick(col, 0.62 - 0.4 * (xx - x) / w, xx, y))
                s.rect(x, y1 - h + 3, x + w - 1, y1 - h + 3, BRASS[6])
                s.rect(x, y1 - 3, x + w - 1, y1 - 3, BRASS[4])
                x += w + (1 if r.random() < 0.3 else 0) + lean
            elif kind < 0.82 and x < 80:
                skull(s, x + 4, y1 - 6, 4)
                x += 10
            elif kind < 0.93 and x < 82:
                liquid = r.choice((GREEN, RED, VIOLET))
                jar(s, x + 1, y1, 6, 10, liquid, 'green' if liquid is GREEN else ('red' if liquid is RED else 'rune'))
                x += 9
            elif x < 84:
                s.candle(x + 2, y1, 7)
                x += 6
            else:
                x += 2
    # A grimoire lying open on the top shelf's edge, chained.
    s.chain(6, 30, 26, 34, 2)
    return finish(s, strength=0.55)


# ---------------------------------------------------------------------------------------------- 12
@item('oc_apothecary_cabinet', 'Apothecary cabinet', 2, 1, 'Storage')
def apothecary_cabinet():
    s = Spr(64, 108, seed=22)
    s.box(2, 12, 60, 5, 94, WOOD, light=0.04)
    s.poly([(2, 13), (62, 13), (54, 4), (10, 4)], lambda x, y: pick(WOOD, 0.72 - 0.35 * (x - 2) / 60, x, y))
    s.trim(2, 13, 61, 13)
    # Glass doors with jars of glowing things behind them.
    s.rect(6, 20, 57, 62, lambda x, y: pick(STONE, 0.18, x, y))
    for (y1) in (39, 61):
        s.rect(6, y1, 57, y1 + 1, WOOD[5])
    r = s.rng
    for y1 in (38, 60):
        x = 8
        while x < 53:
            liquid = r.choice((GREEN, RED, VIOLET, TEAL, BRASS))
            emit = {id(GREEN): 'green', id(RED): 'red', id(VIOLET): 'rune', id(TEAL): 'teal'}.get(id(liquid))
            w, h = r.randint(5, 7), r.randint(9, 15)
            jar(s, x, y1, w, h, liquid, emit)
            if r.random() < 0.3:
                s.ellipse(x + w // 2, y1 - h // 2 + 1, 1.5, 1.5, BONE[7])
                s.set(x + w // 2, y1 - h // 2 + 1, OUT)
            x += w + 1
    for x in (31, 32):
        s.rect(x, 20, x, 62, WOOD[4] if x == 31 else WOOD[2])
    for x in (6, 57):
        s.rect(x, 20, x, 62, WOOD[5])
    s.rect(6, 19, 57, 19, WOOD[5])
    # Glass shine.
    for k in range(8):
        s.set(10 + k, 22 + k, (220, 230, 240))
        s.set(36 + k, 42 + k, (220, 230, 240))
    # Drawers with brass pulls and labels.
    for row in range(3):
        for col in range(3):
            x0, y0 = 6 + col * 18, 66 + row * 12
            s.panel(x0, y0, x0 + 16, y0 + 10, WOOD, 0.45)
            s.rect(x0 + 5, y0 + 2, x0 + 11, y0 + 4, PARCH[5])
            s.rect(x0 + 7, y0 + 6, x0 + 9, y0 + 7, BRASS[6])
    # On top: a dried bundle and a small skull.
    skull(s, 48, 6, 3)
    for k in range(5):
        s.line(14 + k, 10, 12 + k * 2, 2, GREEN[2 + k % 3])
    return finish(s, strength=0.55)


# ---------------------------------------------------------------------------------------------- 13
@item('oc_sigil_banner', 'Sigil banner', 2, 1, 'Speeches & ceremony')
def sigil_banner():
    s = Spr(64, 126, seed=23)
    # Iron stand: weighted base, two uprights and a crossbar with finials.
    s.box(6, 110, 52, 5, 9, IRON, light=0.05)
    for x in (8, 54):
        s.rect(x, 12, x + 2, 112, lambda xx, y: IRON[6] if xx == x else (IRON[4] if xx == x + 1 else IRON[2]))
        s.cone(x + 1, 2, 3, 10, BRASS)
    s.rect(6, 12, 58, 14, lambda x, y: pick(IRON, 0.75 if y == 12 else 0.4, x, y))
    # The banner: crimson with gold border, a swallowtail, and an eye in a triangle.
    s.poly([(13, 15), (51, 15), (51, 98), (42, 90), (32, 100), (22, 90), (13, 98)], lambda x, y: pick(RED, 0.62 - 0.32 * (x - 13) / 38 - 0.12 * ((x // 6) % 2), x, y))
    for y in range(15, 97):
        s.set(15, y, BRASS[6])
        s.set(49, y, BRASS[4])
    s.trim(13, 18, 51, 18)
    s.poly([(32, 30), (46, 58), (18, 58)], lambda x, y: BRASS[3])
    s.poly([(32, 33), (43, 56), (21, 56)], lambda x, y: pick(RED, 0.3, x, y))
    s.line(32, 30, 18, 58, BRASS[7])
    s.line(32, 30, 46, 58, BRASS[5])
    s.line(18, 58, 46, 58, BRASS[5])
    s.ellipse(32, 48, 6, 3.4, BONE[7])
    s.ellipse(32, 48, 2.6, 2.6, VIOLET[5], 'rune')
    s.ellipse(32, 48, 1, 1, OUT)
    for k in range(7):
        a = -math.pi / 2 + (k - 3) * 0.32
        s.line(32 + 9 * math.cos(a), 42 + 9 * math.sin(a), 32 + 13 * math.cos(a), 42 + 13 * math.sin(a), BRASS[6])
    for i, y in enumerate(range(64, 86, 6)):
        s.glyph(30, y, BRASS[6], 'gold', kind=i)
    # Tassels.
    for x in (13, 51):
        s.rect(x - 1, 98, x + 1, 104, BRASS[5])
        s.set(x, 105, BRASS[3])
    return finish(s, strength=0.45)


# ---------------------------------------------------------------------------------------------- 14
@item('oc_horned_idol', 'Horned idol', 2, 1, 'Rituals')
def horned_idol():
    s = Spr(64, 124, seed=24)
    s.box(4, 102, 56, 8, 14, STONE, tex=0.06)
    s.box(12, 72, 40, 6, 30, STONE, light=0.06, tex=0.06)
    s.panel(17, 82, 46, 98, STONE, 0.3)
    for i, x in enumerate(range(20, 44, 6)):
        s.glyph(x, 88, RED[6], 'red', kind=i)
    # The head: a long pale ram's skull in stone, eye sockets lit red, a third eye carved above.
    s.poly([(21, 36), (43, 36), (39, 58), (35, 72), (29, 72), (25, 58)], lambda x, y: pick(BONE, 0.62 - 0.38 * (x - 21) / 22 + 0.12 * (58 - y) / 36, x, y))
    s.ellipse(32, 32, 13, 11, lambda x, y: pick(BONE, 0.78 - 0.42 * (x - 19) / 26 + 0.1 * (32 - y) / 11, x, y))
    for ex in (25, 39):
        s.ellipse(ex, 42, 4, 3.2, OUT)
        s.ellipse(ex, 42.5, 2, 1.5, RED[6], 'red')
        s.set(ex - 1, 42, RED[7], 'red')
    s.poly([(29, 60), (35, 60), (33, 67), (31, 67)], OUT)
    s.rect(30, 52, 34, 53, BONE[2])
    s.ellipse(32, 27, 3, 2, VIOLET[5], 'rune')
    s.set(32, 27, OUT)
    for x in range(27, 38, 2):
        s.set(x, 70, BONE[6])
    s.cracks(22, 24, 42, 60, 4, BONE[2])
    # Horns spiralling out from the crown to either side.
    for side in (-1, 1):
        cxh, cyh = 32 + side * 18, 34
        for i in range(48):
            t = i / 47
            ang = math.pi + 1.75 * math.pi * t
            rr = 14 * (1 - 0.62 * t)
            x = cxh + side * rr * math.cos(ang)
            y = cyh + rr * math.sin(ang)
            w = 4.4 * (1 - 0.72 * t) + 0.9
            s.ellipse(x, y, w, w, lambda xx, yy: pick(BONE, 0.86 - 0.42 * (xx - x + w) / (2 * w) - 0.25 * t + (0.1 if i % 5 == 0 else 0), xx, yy))
    # Offerings at its feet.
    for x in (8, 56):
        s.candle(x, 108, 12)
    s.ellipse(32, 76, 7, 2.5, BRASS[5])
    s.ellipse(32, 75.5, 5, 1.5, RED[6], 'red')
    return finish(s, strength=0.6)


# ---------------------------------------------------------------------------------------------- 15
@item('oc_blood_font', 'Blood font', 2, 2, 'Rituals')
def blood_font():
    s = Spr(64, 92, seed=25)
    s.box(4, 74, 56, 10, 12, STONE, tex=0.06)
    s.cyl(32, 52, 8, 3, 22, STONE)
    for y in (58, 66):
        s.ellipse(32, y, 9, 3, lambda x, yy: pick(STONE, 0.7 - 0.4 * (x - 23) / 18, x, yy))
    # The basin: a wide octagonal bowl, carved, brimming with something dark red.
    pts = [(32 + 28 * math.cos(k * math.tau / 8 + math.pi / 8), 36 + 12 * math.sin(k * math.tau / 8 + math.pi / 8)) for k in range(8)]
    s.poly([(4, 36), (60, 36), (54, 54), (10, 54)], lambda x, y: pick(STONE, 0.55 - 0.35 * (x - 4) / 56 - 0.1 * (y - 36) / 18, x, y))
    for i, x in enumerate(range(14, 50, 8)):
        s.glyph(x, 43, RED[6], 'red', kind=i)
    s.poly(pts, lambda x, y: pick(STONE, 0.85 - 0.3 * (x - 4) / 56, x, y))
    inner = [(32 + 23 * math.cos(k * math.tau / 8 + math.pi / 8), 36 + 9 * math.sin(k * math.tau / 8 + math.pi / 8)) for k in range(8)]
    s.poly(inner, lambda x, y: pick(RED, 0.4 - 0.2 * (x - 9) / 46, x, y), 'red')
    for (x, y) in ((24, 33), (25, 33), (38, 37), (30, 39)):
        s.set(x, y, RED[7], 'red')
    s.ellipse(40, 35, 3, 1.2, RED[2])
    # Drips over the rim, and candles round it.
    for x in (12, 21, 44, 52):
        for y in range(44, 44 + s.rng.randint(3, 8)):
            s.set(x, y, RED[4])
    for (x, y) in ((8, 33), (56, 33), (20, 27), (44, 27)):
        s.candle(x, y, 7)
    return finish(s, strength=0.6)


# ---------------------------------------------------------------------------------------------- 16
@item('oc_psychic_resonator', 'Psychic resonator', 2, 2, 'Lab equipment')
def psychic_resonator():
    s = Spr(64, 122, seed=26)
    # Steel console base with dials and a sigil dial: where the Institute meets the occult.
    s.box(2, 86, 60, 12, 22, IRON, light=0.1)
    s.panel(6, 101, 28, 106, IRON, 0.35)
    for (x, c) in ((9, GREEN), (14, RED), (19, BRASS), (24, TEAL)):
        s.set(x, 103, c[5], 'green' if c is GREEN else ('red' if c is RED else 'teal'))
    s.ellipse(44, 103, 6, 3.5, IRON[2])
    s.ring(44, 103, 6, 3.5, 1, BRASS[6])
    for k in range(7):
        a = k / 7 * math.tau
        s.set(44 + 4.5 * math.cos(a), 103 + 2.5 * math.sin(a), VIOLET[6], 'rune')
    s.line(44, 103, 47, 101, RED[6])
    # Coil column: copper windings between brass rings.
    s.cyl(32, 34, 9, 3, 54, BRASS, light=-0.05)
    for y in range(38, 86, 3):
        for x in range(23, 42):
            if s.solid(x, y):
                s.set(x, y, pick(BRASS, 0.45 - 0.3 * (x - 23) / 18 + 0.25, x, y))
    for y in (40, 62, 84):
        s.ellipse(32, y, 11, 3.5, lambda x, yy: pick(IRON, 0.8 - 0.5 * (x - 21) / 22, x, yy))
    # Cables.
    for (x0, x1) in ((24, 8), (40, 56)):
        for i in range(20):
            t = i / 19
            s.set(x0 + (x1 - x0) * t, 66 + 22 * t * t, OUT)
            s.set(x0 + (x1 - x0) * t, 67 + 22 * t * t, RED[3])
    # The crystal crown: a violet crystal held in iron prongs, sparking.
    s.poly([(32, 2), (40, 14), (37, 32), (27, 32), (24, 14)], lambda x, y: pick(VIOLET, 0.95 - 0.55 * (x - 24) / 16, x, y), 'rune')
    s.line(32, 3, 28, 30, VIOLET[7], 'rune')
    for x0 in (22, 42):
        s.line(x0, 36, x0 + (3 if x0 < 32 else -3), 20, IRON[6], w=2)
    # Arcs of energy crackling between the prongs and the crystal.
    for (x0, side) in ((23, -1), (41, 1)):
        for i in range(7):
            s.set(x0 - side * (1 + i * 0.6), 22 - i * 1.4 + (i % 2), TEAL[6], 'teal')
    return finish(s, radius=5, strength=0.6)


# ---------------------------------------------------------------------------------------------- 17
@item('oc_black_mirror', 'Black mirror', 2, 1, 'Rituals')
def black_mirror():
    s = Spr(64, 126, seed=27)
    s.box(8, 110, 48, 6, 10, OBSID, light=0.1)
    # Clawed stand.
    for x in (14, 50):
        s.rect(x - 1, 92, x + 1, 112, lambda xx, y: IRON[6] if xx == x - 1 else IRON[3])
    # Ornate gilt frame, arched, with a crest.
    s.ellipse(32, 36, 26, 24, lambda x, y: pick(BRASS, 0.75 - 0.4 * (x - 6) / 52, x, y))
    s.rect(6, 36, 58, 98, lambda x, y: pick(BRASS, 0.7 - 0.4 * (x - 6) / 52, x, y))
    for (x, y) in ((6, 98), (58, 98)):
        s.ellipse(x, y, 4, 3, BRASS[5])
    s.ellipse(32, 38, 21, 20, OBSID[1])
    s.rect(11, 38, 53, 94, OBSID[1])
    # The glass: black, with a slow violet whirl and a pale reflection.
    s.ellipse(32, 39, 19, 18, lambda x, y: pick(OBSID, 0.35 - 0.2 * (x - 13) / 38, x, y))
    s.rect(13, 39, 51, 92, lambda x, y: pick(OBSID, 0.35 - 0.2 * (x - 13) / 38 - 0.1 * (y - 39) / 53, x, y))
    for i in range(160):
        a = i * 0.16
        rr = 1 + i * 0.13
        x = 32 + rr * math.cos(a) * 0.9
        y = 60 + rr * math.sin(a) * 1.3
        if 14 <= x <= 50 and 24 <= y <= 91:
            s.set(x, y, VIOLET[4 + (i % 3)] if i % 2 else VIOLET[3], 'rune')
    for k in range(14):
        s.set(16 + k, 28 + k * 2, (180, 186, 200))
        s.set(17 + k, 28 + k * 2, (110, 112, 130))
    # Crest: a horned skull and filigree.
    skull(s, 32, 12, 5)
    for side in (-1, 1):
        for i in range(12):
            t = i / 11
            s.set(32 + side * (6 + 10 * t), 12 - 6 * math.sin(math.pi * t), BRASS[7])
    for y in range(44, 92, 8):
        s.set(8, y, BRASS[7])
        s.set(56, y, BRASS[3])
    return finish(s, strength=0.55)


# ---------------------------------------------------------------------------------------------- 18
@item('oc_armillary_orrery', 'Armillary orrery', 2, 2, 'Rituals')
def armillary_orrery():
    s = Spr(64, 112, seed=28)
    s.box(6, 90, 52, 10, 12, WOOD, light=0.06)
    s.trim(6, 100, 57, 100)
    s.cyl(32, 70, 5, 2, 22, BRASS)
    s.ellipse(32, 92, 11, 3.5, lambda x, y: pick(BRASS, 0.8 - 0.5 * (x - 21) / 22, x, y))
    # Rings round a glowing core.
    cx, cy, R = 32, 40, 26
    def ring_at(tilt, rot, col, front):
        for i in range(260):
            a = i / 260 * math.tau
            x3 = R * math.cos(a)
            y3 = R * math.sin(a) * math.cos(tilt)
            z3 = R * math.sin(a) * math.sin(tilt)
            x = x3 * math.cos(rot) - y3 * math.sin(rot)
            y = x3 * math.sin(rot) + y3 * math.cos(rot)
            if (z3 >= 0) == front:
                s.set(cx + x, cy + y * 0.95, col[6] if front else col[3])
                s.set(cx + x, cy + y * 0.95 + 1, col[3] if front else col[1])
    rings = [(1.25, 0.0, BRASS), (1.1, 1.05, BRASS), (1.2, -1.05, IRON), (0.2, 0.35, BRASS)]
    for (tl, rt, col) in rings:
        ring_at(tl, rt, col, False)
    s.sphere(cx, cy, 8, FLAME, 0.0, 'flame')
    for k in range(5):
        a = k / 5 * math.tau + 0.4
        s.sphere(cx + 17 * math.cos(a), cy + 9 * math.sin(a), 2.2, VIOLET if k % 2 else TEAL, 0.1, 'rune' if k % 2 else 'teal', spec=False)
    for (tl, rt, col) in rings:
        ring_at(tl, rt, col, True)
    # Zodiac band marks on the horizon ring.
    for k in range(12):
        a = k / 12 * math.tau
        s.set(cx + (R + 1) * math.cos(a), cy + (R + 1) * math.sin(a) * 0.2 + 4, BRASS[7])
    s.line(32, 12, 32, 68, BRASS[5])
    s.sphere(32, 11, 2.5, BRASS, 0.1)
    return finish(s, radius=5, strength=0.55)


# ---------------------------------------------------------------------------------------------- 19
@item('oc_ritual_gong', 'Ritual gong', 2, 1, 'Speeches & ceremony')
def ritual_gong():
    s = Spr(64, 116, seed=29)
    # A dark wooden gate frame with up-turned ends.
    for x in (5, 53):
        s.box(x - 2, 104, 10, 3, 6, WOOD, light=0.05)
        s.rect(x, 14, x + 5, 106, lambda xx, y: pick(WOOD, [0.8, 0.65, 0.5, 0.38, 0.25, 0.15][xx - x], xx, y))
    s.poly([(0, 10), (64, 10), (61, 17), (3, 17)], lambda x, y: pick(WOOD, 0.7 - 0.3 * (x / 64), x, y))
    s.poly([(0, 10), (4, 4), (8, 10)], WOOD[6])
    s.poly([(56, 10), (60, 4), (64, 10)], WOOD[4])
    s.rect(4, 22, 60, 25, lambda x, y: pick(WOOD, 0.6 - 0.3 * x / 64, x, y))
    for x in (12, 52):
        s.chain(x, 25, 32 + (x - 32) * 0.5, 34, 0)
    # The gong: bronze disc with rings, a boss and an engraved seal.
    s.ellipse(32, 60, 22, 22, lambda x, y: pick(BRASS, 0.7 - 0.45 * ((x - 10) / 44) - 0.2 * ((y - 38) / 44), x, y))
    s.ring(32, 60, 22, 22, 2, lambda x, y: pick(BRASS, 0.95 - 0.5 * (x - 10) / 44, x, y))
    s.ring(32, 60, 15, 15, 1, BRASS[2])
    s.sphere(32, 60, 5, BRASS, 0.15)
    for k in range(8):
        a = k / 8 * math.tau
        s.glyph(32 + 10.5 * math.cos(a) - 1, 60 + 10.5 * math.sin(a) - 1, RED[6], 'red', kind=k)
    # A mallet leaning on the frame.
    s.line(48, 106, 58, 72, WOOD[5], w=2)
    s.ellipse(58, 70, 4, 3.5, RED[5])
    s.ellipse(57, 69, 2, 1.5, RED[7])
    return finish(s, strength=0.5)


# ---------------------------------------------------------------------------------------------- 20
@item('oc_bound_crystal', 'Bound crystal', 2, 2, 'Rituals')
def bound_crystal():
    s = Spr(64, 116, seed=30)
    s.box(2, 92, 60, 10, 14, STONE, tex=0.06)
    s.ellipse(32, 98, 26, 6, STONE[2])
    s.ring(32, 98, 26, 6, 1, VIOLET[5], 'rune')
    # A cluster of violet crystals, the tallest held by iron bands.
    shards = [(14, 96, 7, 70, -0.3), (50, 96, 7, 66, 0.35), (22, 98, 8, 54, -0.15), (42, 98, 8, 50, 0.2), (32, 99, 11, 6, 0.0)]
    for (bx, by, hw, top, lean) in shards:
        tipx = bx + lean * (by - top)
        s.poly([(bx - hw, by), (bx + hw, by), (tipx + hw * 0.6, top + 8), (tipx, top), (tipx - hw * 0.6, top + 8)],
               lambda x, y: pick(VIOLET, 0.9 - 0.6 * (x - (bx - hw)) / (2 * hw) + 0.1 * (by - y) / max(by - top, 1), x, y), 'rune')
        s.line(tipx, top + 1, bx - hw * 0.4, by - 2, VIOLET[7], 'rune')
    # Iron bands with sigil plates round the great crystal.
    for y in (36, 64):
        s.rect(19, y, 45, y + 2, lambda x, yy: pick(IRON, 0.75 - 0.5 * (x - 19) / 26 if yy == y else 0.3, x, yy))
        s.rect(29, y - 1, 35, y + 4, BRASS[5])
        s.glyph(31, y, RED[6], 'red', kind=y)
    s.chain(4, 94, 22, 70, 4)
    s.chain(60, 94, 42, 70, 4)
    for (x, y) in ((8, 30), (56, 22), (14, 12), (48, 4), (30, 0)):
        s.set(x, y, VIOLET[6], 'rune')
    return finish(s, radius=6, strength=0.65)
