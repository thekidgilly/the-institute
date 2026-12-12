"""The Head Doctor's map sprite sheet (hooded robe): 6 poses x 4 facings of 40x76 cells, two tiles tall at
32 px per tile. Writes robe_sheet.png and sheet_rows.json (paste into apps/web/src/game/art/doctorRobe.ts)."""
from PIL import Image
CW, CH, FOOT = 40, 76, 73
SY = 1.4  # design rows -> art rows (two tiles tall at 32 px per tile)
HH = round(47 * SY) + 1
def I(arr, y):
    i = int(y); f = y - i
    a = arr[min(i, len(arr) - 1)]; b = arr[min(i + 1, len(arr) - 1)]
    return a * (1 - f) + b * f
W = 34
C = 16.5
COL = {'o': (14, 12, 22), 'v': (0, 0, 0), 'D': (66, 66, 124), 'M': (68, 114, 220), 'L': (140, 160, 240),
       'w': (234, 242, 250), 'p': (198, 210, 244)}
HOOD = [2, 4, 6, 7, 8, 8, 9, 9, 9, 9, 9, 9, 9, 9]
FACE = [-1, -1, 1, 3, 4, 5, 5, 6, 6, 6, 5, 4, 3, 1]
SIDE_FACE = [0, 0, 0, 1, 2, 3, 3, 4, 4, 4, 3, 2, 1, 0]

def blank(h=HH): return [['.'] * W for _ in range(h)]
def d_of(x): return abs(x - C) - 0.5
def left(x): return x < C

def upper(view):
    g = blank(round(26 * SY))
    for Y in range(round(len(HOOD) * SY)):
        y = Y / SY
        hood = round(I(HOOD, y))
        for x in range(W):
            dx = x - C
            if view == 'side':
                lo, hi = -hood + 0.5, hood - 1.5
                if not (lo <= dx <= hi): continue
                f = round(I(SIDE_FACE, y))
                if f and dx > hi - f: g[Y][x] = 'v'; continue
                if f and dx > hi - f - 1: g[Y][x] = 'p'; continue
                u = (dx - lo) / max(1, hi - lo)
                g[Y][x] = 'L' if u < 0.45 else ('M' if u < 0.8 else 'D')
                continue
            d = d_of(x)
            if d > hood: continue
            fr = I(FACE, y)
            f = round(fr) if (view == 'front' and fr >= 0) else -1
            if d < f: g[Y][x] = 'v'
            elif d == f: g[Y][x] = 'w' if left(x) else 'p'
            else:
                k = d - max(f, 0)
                if view == 'back' and d < 0.6 and 2 < y < 12: g[Y][x] = 'D'; continue   # back seam
                if left(x): g[Y][x] = 'L' if k <= 2 + (2 if view == 'back' else 0) else 'M'
                else: g[Y][x] = 'M' if k <= 1 + (2 if view == 'back' else 0) else 'D'
    # Capelet.
    for Y in range(round(12 * SY), round(24 * SY)):
        y = Y / SY
        for x in range(W):
            dx = x - C
            d = d_of(x)
            if view == 'side':
                lo, hi = -min(13, 8 + (y - 12) * 1.2), min(11, 6 + (y - 12) * 1.0)
                bottom = 21 + dx * 0.12
                if not (lo <= dx <= hi) or y > bottom + 1: continue
                if y > bottom: g[Y][x] = 'w' if dx < 0 else 'p'
                else:
                    u = (dx - lo) / max(1, hi - lo)
                    g[Y][x] = 'L' if u < 0.5 else ('M' if u < 0.85 or bottom - y > 2 else 'D')
                continue
            reach = min(15, 9 + (y - 12) * 1.3)
            bottom = 22 - d * 0.38
            if d > reach or y > bottom + 1: continue
            if y > bottom: g[Y][x] = 'w' if left(x) else 'p'
            else:
                u = bottom - y
                if left(x): g[Y][x] = 'M' if (u < 1.5 or d > 13) else 'L'
                else: g[Y][x] = 'D' if (u < 1.5 or d > 12) else 'M'
    if view == 'front':
        tip = round(18 * SY)
        for Y in range(round(12 * SY), tip + 1):
            for x in range(W):
                d = d_of(x)
                if d <= 1: g[Y][x] = ('p' if Y == tip else 'L') if left(x) else ('p' if Y == tip else 'M')
                elif d < 2.1 and Y < tip: g[Y][x] = 'D'
    if view == 'side':
        # Throat tab seen edge-on at the front of the capelet.
        for Y in range(round(12 * SY), round(18 * SY)):
            x = int(C + 5)
            if g[Y][x] != '.': g[Y][x] = 'D'
    return g

def body(view, sit=0, hem=0, stride=0):
    g = blank()
    top, bot = 18 + sit, 44
    TOPY, BOTY = round(top * SY), round(bot * SY)
    for Y in range(TOPY, BOTY + 1):
        y = Y / SY
        t = (Y - TOPY) / max(1, BOTY - TOPY)
        for x in range(W):
            dx = x - C
            d = d_of(x)
            if view == 'side':
                lo = -(10 + 2 * t + sit * 0.5) - (stride < 0) * max(0, y - 36) * 0.3
                hi = (8 + 2.5 * t + sit * 0.5) + (stride > 0) * max(0, y - 36) * 0.3
                if not (lo <= dx <= hi): continue
                if dx > hi - 1 and y > 30: g[Y][x] = 'v'; continue
                u = (dx - lo) / max(1, hi - lo)
                fold = int(dx) in (-6, -2, 3) and y > 24
                c = 'D' if u < 0.12 else ('L' if u < 0.45 else ('M' if u < 0.85 else 'D'))
                if fold: c = 'M' if c == 'L' else 'D'
                g[Y][x] = c
                continue
            half = 12 + 2.5 * t + sit * 0.6
            if d > half: continue
            if view == 'front':
                opening = 1.5 + 3 * t
                if d < opening: g[Y][x] = 'v'; continue
                k = d - opening
            else:
                if d < 0.6: g[Y][x] = 'D'; continue        # back seam
                k = d + 1
            fold = int(d) in (8, 12) and y > 24
            if left(x):
                c = 'L' if k < 3 else ('D' if d > half - 1 else 'M')
                if fold: c = 'M' if c == 'L' else 'D'
            else:
                c = 'L' if k < 1.5 else ('D' if d > half - 2 else 'M')
                if fold: c = 'D'
            g[Y][x] = c
    # Ragged hem; its strips shift as he walks.
    for x in range(W):
        if g[BOTY][x] == 'v' and view == 'front': continue
        seed = (x * 7 + 3 + hem) % 5
        stop = BOTY - (seed in (1, 3)) - (seed == 3)
        for y in range(stop + 1, HH - 1):
            if g[y][x] != 'v' or view != 'front': g[y][x] = '.'
    # Front/back walking sway: the lower robe swings a pixel or two.
    if stride and view != 'side':
        for y in range(round(34 * SY), HH):
            s = round(stride * (y - 34 * SY) / (10 * SY))
            row = g[y]
            g[y] = (['.'] * s + row[:W - s]) if s > 0 else (row[-s:] + ['.'] * (-s)) if s < 0 else row
    return g

def figure(view, up=0, sit=0, hem=0, stride=0):
    g = body(view, sit, hem, stride)
    u = upper(view)
    off = 1 + sit + up
    for y in range(26):
        for x in range(W):
            if u[y][x] != '.' and 0 <= y + off < 48: g[y + off][x] = u[y][x]
    # Shift the body down one row too (the 1-row top margin for the outline).
    g = [['.'] * W] + [row for row in g[:-1]]
    # The upper part was already placed with the margin: undo the double shift for it.
    return g

def figure2(view, up=0, sit=0, hem=0, stride=0):
    b = body(view, sit, hem, stride)
    b = [['.'] * W] + b[:-1]
    u = upper(view)
    off = 1 + round(sit * SY) + up
    for y in range(len(u)):
        for x in range(W):
            if u[y][x] != '.' and 0 <= y + off < HH: b[y + off][x] = u[y][x]
    return b

def to_cell(g):
    cell = [['.'] * CW for _ in range(CH)]
    ox, oy = (CW - W) // 2, FOOT - (HH - 1)
    for y in range(HH):
        for x in range(W):
            if g[y][x] != '.' and 0 <= oy + y < CH: cell[oy + y][ox + x] = g[y][x]
    # Outline.
    fig = [[c != '.' for c in r] for r in cell]
    for y in range(CH):
        for x in range(CW):
            if fig[y][x]: continue
            if any(0 <= y + dy < CH and 0 <= x + dx < CW and fig[y + dy][x + dx] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                cell[y][x] = 'o'
    return cell

def lying(cell):
    out = [['.'] * CW for _ in range(CH)]
    CX = 20
    for y in range(CH):
        for x in range(CW):
            if cell[y][x] == '.': continue
            nx = round(2 + (y - (FOOT - HH)) * 0.55)
            ny = round(FOOT - 6 - (x - CX) * 0.55)
            if 0 <= nx < CW and 0 <= ny < CH: out[ny][nx] = cell[y][x]
    return out

def mirror(cell): return [r[::-1] for r in cell]

POSES = [dict(), dict(up=-1, hem=2, stride=1), dict(up=-1, hem=4, stride=-1), dict(up=1), dict(sit=3), None]
sheet = {}
for view, facing in (('front', 'down'), ('side', 'right'), ('back', 'up')):
    cells = []
    for p in POSES:
        if p is None: cells.append(lying(to_cell(figure2('front'))) if view != 'back' else lying(to_cell(figure2('back'))))
        else: cells.append(to_cell(figure2(view, **p)))
    sheet[facing] = cells
sheet['left'] = [mirror(c) for c in sheet['right']]
sheet['left'][5] = sheet['right'][5]
ORDER = ['down', 'left', 'right', 'up']
img = Image.new('RGBA', (CW * 6, CH * 4), (0, 0, 0, 0))
px = img.load()
for r, f in enumerate(ORDER):
    for i, cell in enumerate(sheet[f]):
        for y in range(CH):
            for x in range(CW):
                c = cell[y][x]
                if c != '.': px[i * CW + x, r * CH + y] = COL[c] + (255,)
img.save('robe_sheet.png')
bg = Image.new('RGBA', img.size, (60, 64, 72, 255)); bg.alpha_composite(img)
bg.resize((img.width * 4, img.height * 4), Image.NEAREST).save('robe_sheet_big.png')
# Encode: rows of the whole sheet, run-length (char + count when >1).
def rle(row):
    out, i = [], 0
    while i < len(row):
        j = i
        while j < len(row) and row[j] == row[i]: j += 1
        n = j - i
        out.append(row[i] + (str(n) if n > 1 else ''))
        i = j
    return ''.join(out)
rows = []
for r, f in enumerate(ORDER):
    for y in range(CH):
        rows.append(rle(''.join(''.join(sheet[f][i][y]) for i in range(6))))
open('sheet_rows.json', 'w').write(__import__('json').dumps(rows))
print(sum(len(r) for r in rows))
