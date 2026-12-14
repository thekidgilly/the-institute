"""Put Occult Set A into the private Library art: its frames go into atlas.png (32 px per tile) and its
pieces into collection.json as the "Occult Set A" pack. The art stays in the private store like every
other set; this script and the drawing code are what is kept in git.

Usage: python3 add_to_library.py <dir with atlas.png, atlas.json, collection.json> <out dir>
"""
import json
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import items  # noqa: E402

PACK = 'Occult Set A'


def main(src, out):
    atlas = Image.open(f'{src}/atlas.png').convert('RGBA')
    meta = json.load(open(f'{src}/atlas.json'))
    coll = json.load(open(f'{src}/collection.json'))
    frames, density = meta['frames'], meta.setdefault('density', {})
    # Again from scratch if the set is already in (a redraw replaces it).
    for k in [k for k in frames if k.startswith('oc_')]:
        del frames[k]
        density.pop(k, None)
    coll['items'] = [i for i in coll['items'] if i['pack'] != PACK]
    # The set's frames on new shelves under everything already in the atlas.
    used = max([y + h for (x, y, w, h) in frames.values()] + [0])
    x, y, shelf = 0, used + 2, 0
    placed = []
    for it in items.ITEMS:
        im = it['draw']().im
        im = im.crop(im.getbbox())
        if x + im.width + 2 > atlas.width:
            x, y, shelf = 0, y + shelf, 0
        placed.append((it, im, x + 1, y + 1))
        x += im.width + 2
        shelf = max(shelf, im.height + 2)
    height = y + shelf
    if height > 4096:
        raise SystemExit(f'atlas would be {height} px tall (phones hold 4096)')
    res = Image.new('RGBA', (atlas.width, max(atlas.height, height)))
    res.paste(atlas.crop((0, 0, atlas.width, min(atlas.height, used + 2))), (0, 0))
    for it, im, fx, fy in placed:
        res.paste(im, (fx, fy))
        frames[it['id']] = [fx, fy, im.width, im.height]
        density[it['id']] = 32
        coll['items'].append(dict(id=it['id'], name=it['name'], pack=PACK, category=it['category'],
                                  w=it['w'], h=it['h'], blocking=it['blocking']))
    os.makedirs(out, exist_ok=True)
    res.save(f'{out}/atlas.png')
    json.dump(meta, open(f'{out}/atlas.json', 'w'))
    json.dump(coll, open(f'{out}/collection.json', 'w'))
    print(f'{len(placed)} pieces; atlas {res.size[0]}x{res.size[1]}')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
