"""
The facility grade: one look for every piece of pack art, so pieces from different artists read
as one set (applied when the atlas is built; the app draws the frames as they are).

  - saturation x0.82 and contrast x1.08 around mid grey;
  - a cool tint in the shadows (towards #1a2440);
  - one shared outline colour, #11111a, round every free-standing piece (the outermost ring of
    pixels; tiles and other edge-to-edge rectangles are left alone so they still join seamlessly).

Characters (hazmat_*, chr_*) and vehicles (veh_*) are not graded: the jumpsuits must stay bright orange
and the cars keep their paint.

Usage on an existing atlas: python3 grade.py <atlas dir> <out dir>
  (skips an atlas already marked "graded" in atlas.json).
"""
import json, os, sys
import numpy as np
from PIL import Image

OUTLINE = np.array([17, 17, 26], dtype=np.float32)
SHADOW = np.array([26, 36, 64], dtype=np.float32) / 255.0
SKIP = ('hazmat_', 'veh_', 'chr_')


def skip(name):
    return name.startswith(SKIP)


def grade(im):
    """Grade one frame (RGBA PIL image) and return a new image of the same size."""
    a = np.asarray(im.convert('RGBA')).astype(np.float32)
    rgb, al = a[..., :3] / 255.0, a[..., 3]
    lum = (rgb * [0.299, 0.587, 0.114]).sum(-1, keepdims=True)
    rgb = lum + (rgb - lum) * 0.82                      # saturation x0.82
    rgb = 0.5 + (rgb - 0.5) * 1.08                      # contrast x1.08
    lum = (np.clip(rgb, 0, 1) * [0.299, 0.587, 0.114]).sum(-1, keepdims=True)
    t = np.clip((0.35 - lum) / 0.35, 0, 1) * 0.3        # cool shadows
    rgb = rgb * (1 - t) + SHADOW * t
    out = np.clip(rgb * 255, 0, 255)
    solid = al >= 128
    h, w = solid.shape
    border = np.concatenate([solid[0], solid[-1], solid[:, 0], solid[:, -1]])
    rect = border.mean() > 0.6                          # a tile or rug: leave its edges
    if not rect and min(h, w) >= 10:
        pad = np.pad(solid, 1, constant_values=False)
        edge = solid & ~(pad[:-2, 1:-1] & pad[2:, 1:-1] & pad[1:-1, :-2] & pad[1:-1, 2:])
        out[edge] = OUTLINE
        al = np.where(edge, 255, al)
    return Image.fromarray(np.dstack([out, al]).astype(np.uint8), 'RGBA')


if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    meta = json.load(open(f'{src}/atlas.json'))
    if meta.get('graded'):
        sys.exit('already graded')
    atlas = Image.open(f'{src}/atlas.png').convert('RGBA')
    for k, (x, y, w, h) in meta['frames'].items():
        if not skip(k):
            atlas.paste(grade(atlas.crop((x, y, x + w, y + h))), (x, y))
    meta['graded'] = True
    os.makedirs(dst, exist_ok=True)
    atlas.save(f'{dst}/atlas.png')
    json.dump(meta, open(f'{dst}/atlas.json', 'w'))
    print('graded', len(meta['frames']))
