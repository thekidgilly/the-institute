"""Characters from craftpix's "Ruined Temple" pack, made ready for the app.

    python3 scripts/licensed/temple_characters.py <the pack's zip or its unpacked PNG folder> <out dir>

Writes characters.png and characters.json (a private atlas: never commit them; upload them to the
licensed-assets store like atlas.png). Each character becomes one finished sprite sheet in the
app's layout (apps/web/src/game/iso/isoCharacters.ts): rows down, left, right, up; columns stand,
step A, step B, breathe, sit, lie, walk 0-5, idle 0-3. Plus a 40 x 40 face for its portrait.

Sizing: the pack is drawn for 16 px tiles and the map's art is 32 px per tile, so people are
doubled (whole pixels, no smoothing) and stand about 1.7 tiles tall, as the pack intends. The
pack's own drop shadow is taken out (the map draws its own). Feet sit on the cell's foot row
(73 of 76), the same fraction in taller cells. The Ghost is a giant summoned spirit: it stays at
the pack's size (about 2.5 tiles tall) in a taller cell, bobbing as it floats above its shadow.
"""
import io
import json
import sys
import zipfile
from pathlib import Path

from PIL import Image

CELL_W, CELL_H, FOOT_Y = 40, 76, 73
COLS = 16
SHADOW = (51, 47, 57, 79)  # the pack's drop shadow, one exact colour


class Pack:
    def __init__(self, src: str):
        self.zip = zipfile.ZipFile(src) if src.endswith('.zip') else None
        self.dir = Path(src)

    def png(self, name: str) -> Image.Image:
        if self.zip:
            path = next(n for n in self.zip.namelist() if n.endswith('PNG/' + name) and '__MACOSX' not in n)
            im = Image.open(io.BytesIO(self.zip.read(path)))
        else:
            im = Image.open(self.dir / name)
        im = im.convert('RGBA')
        px = im.load()
        for y in range(im.height):
            for x in range(im.width):
                if px[x, y] == SHADOW:
                    px[x, y] = (0, 0, 0, 0)
        return im


def frames(sheet: Image.Image, fw: int, fh: int) -> list[list[Image.Image]]:
    """Rows of frames, empty frames dropped."""
    out = []
    for r in range(sheet.height // fh):
        row = []
        for c in range(sheet.width // fw):
            f = sheet.crop((c * fw, r * fh, (c + 1) * fw, (r + 1) * fh))
            if f.getbbox():
                row.append(f)
        out.append(row)
    return out


def union_box(imgs):
    boxes = [i.getbbox() for i in imgs if i.getbbox()]
    return min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)


def build_sheet(poses: dict, scale: int, hover: int = 0, cell_h: int = CELL_H):
    """poses[facing] = list of 16 source frames (same size). Returns the sheet and its cell size."""
    allf = [f for row in poses.values() for f in row]
    x0, _, x1, y1 = union_box(allf)
    fw = allf[0].width
    cell_w = max(CELL_W, (x1 - x0) * scale + 4)
    cell_w += cell_w % 2
    foot = round(cell_h * FOOT_Y / CELL_H)
    sheet = Image.new('RGBA', (cell_w * COLS, cell_h * 4))
    # One anchor for every frame (no jitter): the union's middle on the cell's middle, its lowest
    # pixel row on the foot row.
    cx = (x0 + x1) / 2
    for r, facing in enumerate(['down', 'left', 'right', 'up']):
        for c, f in enumerate(poses[facing]):
            big = f.resize((fw * scale, f.height * scale), Image.NEAREST)
            dx = round(cell_w / 2 - cx * scale)
            dy = foot + 1 - hover - y1 * scale
            if c == 4 and facing != 'up':
                dy += 2  # sitting: a little lower, the robe over the seat
            cell = Image.new('RGBA', (cell_w, cell_h))
            cell.alpha_composite(big, (dx, dy)) if dx >= 0 and dy >= 0 else cell.paste(big, (dx, dy), big)
            sheet.alpha_composite(cell, (c * cell_w, r * cell_h))
    return sheet, (cell_w, cell_h)


def face(front: Image.Image, scale: int) -> Image.Image:
    """A 40 x 40 portrait: the head and shoulders of the front standing frame."""
    x0, y0, x1, _ = front.getbbox()
    side = 40 // scale
    cx = (x0 + x1) // 2
    crop = front.crop((cx - side // 2, y0 - 1, cx - side // 2 + side, y0 - 1 + side))
    return crop.resize((side * scale, side * scale), Image.NEAREST)


def walker(pack: Pack, prefix: str, act: str):
    """Cultists and the Leader: idle, walk and a third action (pray or summon), four facings."""
    idle = frames(pack.png(f'{prefix}_Idle.png'), 32, 32)
    walk = frames(pack.png(f'{prefix}_Walk.png'), 32, 32)
    extra = frames(pack.png(f'{prefix}_{act}.png'), 32, 32) if act == 'Pray' else None
    poses = {}
    for r, facing in enumerate(['down', 'left', 'right', 'up']):
        i, w = idle[r], walk[r]
        n = len(i)
        sit = extra[r][0] if extra and facing != 'up' else i[0]
        poses[facing] = [i[0], w[1], w[4], i[n // 2], sit, i[0], *w[:6], *[i[k * n // 4] for k in range(4)]]
    return poses, idle[0][0]


def one_facing(seq_idle, seq_walk, mirror_right: bool):
    stand = seq_idle[0]
    n = len(seq_idle)
    row = [stand, seq_walk[1 % len(seq_walk)], seq_walk[(len(seq_walk) * 2 // 3) % len(seq_walk)], seq_idle[n // 2], stand, stand,
           *[seq_walk[k * len(seq_walk) // 6] for k in range(6)], *[seq_idle[k * n // 4] for k in range(4)]]
    flip = [f.transpose(Image.FLIP_LEFT_RIGHT) for f in row]
    return {'down': row, 'left': row, 'right': flip if mirror_right else row, 'up': row}


def main(src: str, out_dir: str):
    pack = Pack(src)
    looks = []  # (id, label, poses, front, scale, hover, cell_h)
    for i in range(1, 7):
        poses, front = walker(pack, f'Cultist{i}', 'Pray')
        looks.append((f'rt-cultist-{i}', f'Cultist {i}', poses, front, 2, 0, CELL_H))
    poses, front = walker(pack, 'Leader', 'summon')
    looks.append(('rt-leader', 'Leader', poses, front, 2, 0, CELL_H))
    # Discoverer 1 sits on the ground writing (one facing, no walk): writing stands in for a walk.
    d1_idle = [f for row in frames(pack.png('Discoverer1_idle.png'), 48, 48) for f in row]
    d1_write = [f for row in frames(pack.png('Discoverer1_writing.png'), 48, 48) for f in row]
    looks.append(('rt-discoverer-1', 'Discoverer 1', one_facing(d1_idle, d1_write, True), d1_idle[0], 2, 0, CELL_H))
    # Discoverer 2 holds a lantern and looks around (one facing): exploring stands in for a walk.
    d2_idle = [f for row in frames(pack.png('Discoverer2_Idle.png'), 32, 32) for f in row]
    d2_explore = [f for row in frames(pack.png('Discoverer2_exploring.png'), 32, 32) for f in row]
    looks.append(('rt-discoverer-2', 'Discoverer 2', one_facing(d2_idle, d2_explore, True), d2_idle[0], 2, 0, CELL_H))
    # The Ghost: the frames where it is fully formed, floating; arms out to arms in for the walk.
    g = [f for row in frames(pack.png('Ghost.png'), 96, 128) for f in row]
    g_float = [g[9], g[10], g[11], g[12], g[11], g[10]]
    looks.append(('rt-ghost', 'Ghost', one_facing([g[10], g[11], g[12], g[11]], g_float, False), g[10], 1, 6, 104))

    sheets = []
    for lid, label, poses, front, scale, hover, cell_h in looks:
        sheet, cell = build_sheet(poses, scale, hover, cell_h)
        sheets.append((lid, label, sheet, cell, face(front, scale if scale > 1 else 1)))

    # Shelf-pack the sheets, then the faces in one row at the bottom.
    W = max(1536, max(s.width for _, _, s, _, _ in sheets))
    placed, x, y, shelf = {}, 0, 0, 0
    for lid, _, s, _, _ in sheets:
        if x + s.width > W:
            x, y, shelf = 0, y + shelf, 0
        placed[lid] = (x, y, s.width, s.height)
        x += s.width
        shelf = max(shelf, s.height)
    y += shelf
    faces_y = y
    H = faces_y + 40
    atlas = Image.new('RGBA', (W, H))
    frames_json, looks_json = {}, {}
    for k, (lid, label, s, cell, f) in enumerate(sheets):
        px, py, w, h = placed[lid]
        atlas.alpha_composite(s, (px, py))
        frames_json[f'look_{lid}'] = [px, py, w, h]
        fx = k * 40
        atlas.alpha_composite(f.crop((0, 0, 40, 40)) if f.width >= 40 else f.resize((40, 40), Image.NEAREST), (fx, faces_y))
        frames_json[f'look_{lid}_face'] = [fx, faces_y, 40, 40]
        looks_json[lid] = {'label': label, 'cell': list(cell), 'pack': 'Ruined Temple'}
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    atlas.save(out / 'characters.png', optimize=True)
    (out / 'characters.json').write_text(json.dumps({'frames': frames_json, 'looks': looks_json}, separators=(',', ':')))
    print(f'{len(sheets)} characters, atlas {W} x {H}')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
