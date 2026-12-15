"""Build the private Library atlas from the five environment ZIPs and lab ZIP."""
import hashlib
import io
import json
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from collections import Counter
from functools import lru_cache
from pathlib import Path

from PIL import Image

from experimental_lab import ARCHIVE, append_set
from goat_experiment import SOURCE as GOAT_SOURCE, append_goat

ROOT = Path(__file__).resolve().parents[2]
INPUT = Path(sys.argv[1])
OUT = ROOT / 'apps/web/public/licensed'
OUT.mkdir(parents=True, exist_ok=True)
legacy = json.loads((ROOT / 'apps/web/src/editor/facilityCollection.json').read_text())
images, items, density, animations = {}, [], {}, {}
seen = {}


@lru_cache(maxsize=65536)
def color(rgb):
    r, g, b = rgb
    l = (.2126*r + .7152*g + .0722*b)/255
    value = 255*(.041 + .90*l**1.35)
    return tuple(max(0, min(255, round(value + (c-255*l)*(.72+.12*l) + tint*(1-l))))
                 for c, tint in zip(rgb, (-4, 2, 10)))


def grade(im):
    result = im.copy()
    result.putdata([(*color(p[:3]), p[3]) if p[3] else (0, 0, 0, 0) for p in im.getdata()])
    return result


def png(z, path):
    return Image.open(io.BytesIO(z.read(path))).convert('RGBA')


def slug(name):
    return re.sub('[^a-z0-9]+', '_', name.lower()).strip('_')


def add(key, name, pack, cat, im, scale, flat=False, keep=False, animated=False, trim=True):
    bounds = im.getbbox()
    if not bounds:
        return
    if trim:
        im = im.crop(bounds)
    signature = (pack, scale, im.size, flat, animated, hashlib.sha256(im.tobytes()).digest())
    if not keep and signature in seen:
        return None
    seen[signature] = key
    assert key not in images, key
    images[key] = im
    density[key] = scale
    items.append(dict(id=key, name=name, pack=pack, category=cat, w=max(1, round(im.width/scale)),
                      h=max(1, round(im.height/scale)) if flat else 1, blocking=not flat and 'tree' not in name.lower()))
    return key


for entry in legacy:
    with zipfile.ZipFile(INPUT / entry['zip']) as z:
        sheet = next(n for n in z.namelist() if Path(n).name == entry['sheet'])
        im = png(z, sheet)
    if 'box' in entry:
        im = grade(im.crop(entry['box']))
    add(entry['id'], entry['name'], entry['pack'], entry['category'], im, 32, keep=True,
        trim='box' in entry)


def cells(im, step):
    for y in range(0, im.height, step):
        for x in range(0, im.width, step):
            box = (x, y, min(x+step, im.width), min(y+step, im.height))
            if im.crop(box).getbbox():
                yield box


def prop_boxes(im, step):
    """Join occupied author grid cells only where opaque pixels cross the shared edge."""
    alpha = im.getchannel('A')
    remaining = {(x, y) for x, y, _, _ in cells(im, step)}
    while remaining:
        start = min(remaining, key=lambda p: (p[1], p[0]))
        remaining.remove(start)
        group = [start]
        for x, y in group:
            for dx, dy in ((step, 0), (-step, 0), (0, step), (0, -step)):
                nx, ny = x+dx, y+dy
                if (nx, ny) not in remaining:
                    continue
                if dx:
                    edge = max(x, nx)
                    pairs = [((edge-1, yy), (edge, yy)) for yy in range(y, min(im.height, y+step))]
                else:
                    edge = max(y, ny)
                    pairs = [((xx, edge-1), (xx, edge)) for xx in range(x, min(im.width, x+step))]
                if any(alpha.getpixel(a) and alpha.getpixel(b) for a, b in pairs):
                    remaining.remove((nx, ny))
                    group.append((nx, ny))
        left, top = min(x for x,y in group), min(y for x,y in group)
        right, bottom = max(x for x,y in group)+step, max(y for x,y in group)+step
        piece = Image.new('RGBA', (right-left, bottom-top))
        for x,y in group:
            piece.paste(im.crop((x,y,x+step,y+step)),(x-left,y-top))
        yield start[0], start[1], piece


def prop_name(title, x, y):
    if title.startswith('Coastal furniture'):
        if y < 64: family = 'Sofa' if x < 384 else 'Armchair'
        elif y < 192: family = 'Wardrobe' if y >= 128 and 64 <= x < 320 else 'Dining furniture'
        elif y < 288: family = 'Bed' if x < 130 else 'Shelf' if x >= 200 and x < 384 else 'Bedroom furnishing'
        elif y < 352: family = 'Table or chair'
        else: family = 'Coastal accessory'
    elif 'restroom set' in title.lower():
        if y < 64: family = 'Washroom fixture'
        elif y < 128 and x < 224: family = 'Toilet'
        elif x < 200 and y >= 128: family = 'Restroom partition'
        else: family = 'Bathroom accessory'
    elif title.startswith('Office furniture'):
        family = 'Office furnishing'
    else: return title
    variant = ' · worn' if 'dirty' in title.lower() else ''
    if 'shadow' in title.lower(): variant += ' · shadow'
    return family + variant


def separated_pieces(image, offset=(0, 0)):
    """Resolve adjacent props packed inside a shared grid cell, using transparent gutters."""
    bounds = image.getbbox()
    if not bounds:
        return
    image = image.crop(bounds)
    x, y = offset[0]+bounds[0], offset[1]+bounds[1]
    for axis, projection in enumerate(image.getchannel('A').getprojection()):
        for cut in range(5, len(projection)-5):
            if projection[cut]:
                continue
            w, h = image.size
            boxes = ((0,0,cut,h),(cut+1,0,w,h)) if axis == 0 else ((0,0,w,cut),(0,cut+1,w,h))
            parts = [image.crop(box) for box in boxes]
            if any(part.getbbox() is None or min(part.crop(part.getbbox()).size) < 5 for part in parts):
                continue
            for part, box in zip(parts, boxes):
                yield from separated_pieces(part, (x+box[0], y+box[1]))
            return
    yield x, y, image


def sheet_items(im, pack, title, cat, step, mode, prefix, scale=None):
    tile = mode == 'tile'
    flat = tile and ('terrain' in title.lower() or pack == 'Undead' or 'floor' in title.lower())
    parts = ((x,y,im.crop((x,y,r,b))) for x,y,r,b in cells(im,step)) if tile else prop_boxes(im,step)
    for x,y,piece in parts:
        pos = f'{y//step+1}.{x//step+1}'
        key = ('ak_flat_' if flat else 'ak_') + prefix + f'_{x}_{y}'
        label = title if tile else prop_name(title, x, y)
        add(key, f'{label} {pos}', pack, cat, piece, scale or step, flat, trim=not tile)
        if not tile:
            parts = list(separated_pieces(piece))
            if len(parts) > 1:
                for j, (dx, dy, part) in enumerate(parts, 1):
                    add(f'{key}_part{dx}_{dy}', f'{label} {pos} · {j}', pack, cat, part, scale or step)


for pack, archive in [('Coastal Furniture','Coastal_Furniture.zip'),('Public Bathroom','Public_Bathroom.zip'),
                      ('Post Apoc Office','Post Apoc Office - Asset Pack.zip'),('Graveyard','Graveyard.zip')]:
    with zipfile.ZipFile(INPUT/archive) as z:
        for path in sorted(z.namelist(), key=lambda n: ('16x16' in n, n)):
            if not path.endswith('.png'):
                continue
            stem = Path(path).stem
            im = grade(png(z,path))
            office = pack == 'Post Apoc Office'
            step = 32 if '32x32' in stem else 16
            source = stem.lower()
            prefix = slug(pack+'_'+stem)
            if 'buildings_premade' in source:
                bounds=[(0,0,192,352),(192,0,384,192),(384,0,608,192),(192,192,384,416),(384,192,608,416)]
                for i, box in enumerate(bounds):
                    add(f'ak_{prefix}_{i}', f'Office building {i+1}',pack,'Grounds & buildings',im.crop(box),32)
                continue
            if pack == 'Graveyard':
                # Author groups: upper left fences, upper right headstones, lower terrain and trees.
                for label,box,mode in [('Fence',(0,0,256,216),'prop'),('Iron fence',(224,0,432,80),'prop'),
                      ('Headstone',(256,80,432,256),'prop'),('Memorial',(0,216,256,304),'prop'),
                      ('Burial detail',(256,256,432,384),'prop'),('Cemetery decor',(0,304,256,384),'prop'),
                      ('Graveyard terrain',(0,384,256,448),'tile'),('Bare tree',(240,368,432,448),'prop'),
                      ('Ground detail',(0,448,432,480),'prop')]:
                    sheet_items(im.crop(box),pack,label,'Outdoors',16,mode,prefix+'_'+slug(label))
                continue
            title = re.sub(r'_(16|32)x(16|32)','',stem).replace('_',' ').replace('furnitureset','furniture').replace('publicbathroom','restroom').replace('withshadow','with shadow').replace('WhiteOL','white outline')
            tile = any(s in source for s in ['terrain','walls','door_tiles','buildingtiles','icons'])
            cat = ('Doors & windows' if 'door' in source else 'Grounds & buildings' if tile and 'icons' not in source or 'exterior' in source else 'Office' if office else 'Living room')
            sheet_items(im,pack,title.capitalize(),cat,step,'tile' if tile else 'prop',prefix,32 if office else 16)
            if 'door_tiles' in source or 'buildingtiles' in source or 'walls' in source:
                sheet_items(im,pack,title.capitalize()+' module',cat,step,'prop',prefix+'_module',32 if office else 16)

with zipfile.ZipFile(next(INPUT.glob('craftpix-net-*-free-undead-tileset-top-down-pixel-art.zip'))) as z:
    for path in sorted(z.namelist()):
        if not path.startswith('PNG/Objects_separately/') or not path.endswith('.png'):
            continue
        name = Path(path).stem
        add('ak_undead_'+slug(name),re.sub(r'_?shadow(\d+)_?',r' · shadow \1 · ',name,flags=re.I).replace('_',' ').strip().capitalize(),
            'Undead','Outdoors',grade(png(z,path)),16)
    for i, label in enumerate(['Ancient tree','Twisted tree','Fallen limb','Skull effigy','Shrine gate','Skull sentinel'],1):
        im = grade(png(z,f'PNG/Animation{i}.png'))
        for row in range(3):
            height = im.height//3
            # Animation1 is a 96-pixel sequence with an outer margin; align all six frames.
            width = (im.width//6)//16*16
            pad = (im.width-width*6)//2
            frames = [im.crop((pad+j*width,row*height,pad+(j+1)*width,(row+1)*height)) for j in range(6)]
            key = f'ak_undead_anim{i}_{row}'
            add(key,f'{label} · shadow {row+1}','Undead','Outdoors',frames[0],16,animated=True,trim=False)
            animations[key] = [key]
            for j,frame in enumerate(frames[1:],1):
                frame_key = key+f'_frame{j}'
                images[frame_key]=frame
                density[frame_key]=16
                animations[key].append(frame_key)
    # The packed Objects sheet includes set pieces beyond the separately named files.
    sheet_items(grade(png(z,'PNG/Objects.png')),'Undead','Undead set piece','Outdoors',16,'prop','undead_set_piece')
    for sheet in ('Details','Ground_rocks','Water_coasts','water_detilazation','water_detilazation_v2'):
        sheet_items(grade(png(z,'PNG/'+sheet+'.png')),'Undead',sheet.replace('_',' ').capitalize(),
                    'Outdoors',16,'tile','undead_raw_'+slug(sheet))
    # Tiled definitions identify complete water animation sequences and their original tile grid.
    tmx = ET.fromstring(z.read('Tiled_files/Undead_land.tmx'))
    visited=set()
    for tile_set in tmx.findall('tileset'):
        if tile_set.get('source'):
            tile_set=ET.fromstring(z.read('Tiled_files/'+tile_set.get('source')))
        source=tile_set.find('image').get('source')
        if source in visited or source.lower().startswith('objects'):
            continue
        visited.add(source)
        im=grade(png(z,'Tiled_files/'+source))
        cols=im.width//16
        def frame(n):
            x,y=(n%cols)*16,(n//cols)*16
            return im.crop((x,y,x+16,y+16))
        seqs={int(t.get('id')):[int(f.get('tileid')) for f in t.findall('animation/frame')]
              for t in tile_set.findall('tile') if t.find('animation') is not None}
        members={n for seq in seqs.values() for n in seq[1:]}
        for n in range(cols*(im.height//16)):
            if n in members and n not in seqs:
                continue
            key='ak_flat_undead_'+slug(source)+f'_{n}'
            seq=seqs.get(n,[])
            first=frame(n)
            if seq and not first.getbbox():
                first=next((frame(k) for k in seq if frame(k).getbbox()),first)
            # Animate visually distinct sequences even when their initial frames are identical.
            added=add(key,Path(source).stem.replace('_',' ').capitalize()+f' {n//cols+1}.{n%cols+1}',
                      'Undead','Outdoors',first,16,True,keep=bool(seq),animated=bool(seq),trim=False)
            if added and seq:
                animations[key]=[]
                for j,k in enumerate(seq):
                    kname=f'{key}_frame{j}'
                    images[kname]=frame(k);density[kname]=16;animations[key].append(kname)

# Shelf packing with an inset pixel on all sides avoids interpolation across frame edges.
width=2048
frames={}
x=y=row_h=0
for key, im in sorted(images.items(),key=lambda p:-p[1].height):
    if x+im.width+2>width:
        x=0; y+=row_h; row_h=0
    frames[key]=[x+1,y+1,im.width,im.height]
    x+=im.width+2;row_h=max(row_h,im.height+2)
atlas=Image.new('RGBA',(width,y+row_h))
assert atlas.height<=4096,atlas.size
for key,(x,y,w,h) in frames.items():
    atlas.paste(images[key],(x,y))
metadata = dict(frames=frames, density=density, items=items, animations=animations)
atlas = append_set(atlas, metadata, INPUT / ARCHIVE)
atlas = append_goat(atlas, metadata, INPUT / GOAT_SOURCE)
atlas.save(OUT/'collection.png',optimize=True)
(OUT/'collection.json').write_text(json.dumps(metadata,separators=(',',':')))
print(atlas.size, len(items),Counter(i['pack'] for i in items))
