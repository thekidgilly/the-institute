"""Preview sheet: every piece on a dark tiled floor at 2x, with its name and footprint."""
import sys

from PIL import Image, ImageDraw, ImageFont

import items

SCALE = 2
FONT = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 15)
SMALL = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 12)


def floor(w, h):
    im = Image.new('RGB', (w, h), (30, 32, 38))
    d = ImageDraw.Draw(im)
    for y in range(0, h, 32 * SCALE):
        for x in range(0, w, 32 * SCALE):
            shade = 34 + ((x // 64 + y // 64) % 2) * 4
            d.rectangle([x, y, x + 32 * SCALE - 1, y + 32 * SCALE - 1], fill=(shade, shade + 2, shade + 7))
            d.line([x, y, x + 32 * SCALE - 1, y], fill=(24, 26, 31))
            d.line([x, y, x, y + 32 * SCALE - 1], fill=(24, 26, 31))
    return im


def sheet(only=None, cols=5, out='/tmp/occult_preview.png'):
    rendered = []
    for it in items.ITEMS:
        if only and it['id'] not in only:
            continue
        spr = it['draw']()
        rendered.append((it, spr.im))
    cell_w = max(max(im.width for _, im in rendered) * SCALE, 140) + 40
    rows = [rendered[i:i + cols] for i in range(0, len(rendered), cols)]
    heights = [max(im.height for _, im in row) * SCALE + 84 for row in rows]
    W = cell_w * min(cols, len(rendered))
    H = sum(heights)
    page = Image.new('RGB', (W, H), (18, 19, 23))
    d = ImageDraw.Draw(page)
    y = 0
    for row, rh in zip(rows, heights):
        for i, (it, im) in enumerate(row):
            x = i * cell_w
            big = im.resize((im.width * SCALE, im.height * SCALE), Image.NEAREST)
            # Floor tiles under the footprint (and a bit around it).
            fw, fh = (it['w'] + 2) * 32 * SCALE, (it['h'] + 1) * 32 * SCALE
            fx = x + (cell_w - big.width) // 2 - 32 * SCALE
            fy = y + rh - 46 - fh
            page.paste(floor(fw, fh), (fx, fy))
            bx = x + (cell_w - big.width) // 2
            by = fy + fh - 16 * SCALE - big.height
            page.paste(big, (bx, by), big)
            d.text((x + 12, y + rh - 40), it['name'], fill=(236, 230, 214), font=FONT)
            d.text((x + 12, y + rh - 21), f"{it['w']}x{it['h']} tiles" + ("  · floor piece" if it['flat'] else ''), fill=(150, 156, 170), font=SMALL)
        y += rh
    page.save(out)
    return out


if __name__ == '__main__':
    print(sheet(only=set(sys.argv[1:]) or None))
