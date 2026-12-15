"""Append the supplied goat experiment sheet to a private collection at native map density."""
from PIL import Image, ImageDraw

PACK = 'Goat Communication Experiment Tileset'
SOURCE = '1000009528.png'
# Final width in art pixels and walk-blocking floor footprint.
PIECES = [
    ('Experiment goat', 42, 1, False), ('Leash anchor', 24, 1, False),
    ('Observation chair', 42, 1, True), ('Feed bucket', 20, 1, True), ('Hay bale', 45, 1, True),
    ('Signal monitor', 57, 1, True), ('Goat display', 35, 1, True), ('Reel recorder', 37, 1, True),
    ('Listening microphone', 38, 1, True), ('Ceiling speaker', 22, 1, False),
    ('Listening dish', 37, 1, True), ('Sensor crown', 30, 1, True), ('Coiled cable', 34, 1, False),
    ('Instrument cart', 40, 1, True), ('Observation clipboard', 25, 1, True),
    ('Warning beacon', 20, 1, False), ('Security camera', 28, 1, False), ('Spotlight', 31, 1, True),
    ('Signal generator', 58, 1, True), ('Waveform display', 38, 1, False),
]


def append_goat(atlas, meta, source):
    sheet = Image.open(source).convert('RGBA')
    if sheet.size != (1448, 1086):
        raise ValueError('Expected the approved 1448 by 1086 sheet')
    frames = {}
    for i, (name, width, depth, solid) in enumerate(PIECES):
        col, row = i % 5, i // 5
        xs = [0, 310, 585, 861, 1150, 1448]
        ys = [0, 280, 548, 808, 1086]
        im = sheet.crop((xs[col], ys[row], xs[col+1], ys[row+1]))
        if i == 0:
            ImageDraw.Draw(im).polygon([(147,171),(181,193),(199,211),(202,226),(227,226),(231,191),(310,190),(310,280),(155,280),(156,233),(169,203)], fill=(0,0,0,0))
        alpha = im.getchannel('A').point(lambda v: 255 if v >= 150 else 0)
        im.putalpha(alpha)
        im = im.crop(alpha.getbbox())
        im = im.resize((width, round(im.height * width / im.width)), Image.Resampling.BOX)
        im.putdata([(max(0, round(r*.90)), max(0, round(g*.92)), min(255, round(b*.94+2)), 255)
                    if a >= 115 else (0,0,0,0) for r,g,b,a in im.getdata()])
        key = 'ak_goat_' + name.lower().replace(' ', '_')
        if key in meta['frames']:
            raise ValueError('Goat pack already installed')
        frames[key] = im
        meta['items'].append(dict(id=key,name=name,pack=PACK,category='Secret base & security' if i==16 else 'Lab equipment',
                                  w=max(1,round(width/32)),h=depth,blocking=solid))
    x, y = 1, atlas.height + 1
    result = Image.new('RGBA',(atlas.width,y+max(im.height for im in frames.values())+1))
    if result.height > 4096 or sum(im.width+2 for im in frames.values()) > result.width:
        raise ValueError('Pack does not fit on the final atlas shelf')
    result.paste(atlas)
    for key, im in frames.items():
        result.paste(im,(x,y))
        meta['frames'][key] = [x,y,*im.size]
        meta['density'][key] = 32
        x += im.width+2
    return result
