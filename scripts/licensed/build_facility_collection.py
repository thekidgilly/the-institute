"""Build private graded atlas from the four supplied ZIPs. Pass their directory as argv[1]."""
import io
import json
import sys
import zipfile
from pathlib import Path
from PIL import Image

def grade(im):
 out=im.copy()
 for y in range(im.height):
  for x in range(im.width):
   r,g,b,a=im.getpixel((x,y));l=(.2126*r+.7152*g+.0722*b)/255
   v=255*(.041+.90*l**1.35);sat=.72+.12*l
   channels=[v+(c-255*l)*sat+shift*(1-l) for c,shift in zip((r,g,b),(-4,2,10))]
   out.putpixel((x,y),tuple(max(0,min(255,round(c))) for c in channels)+(a,))
 return out

root = Path(__file__).resolve().parents[2]
entries = json.loads((root/'apps/web/src/editor/facilityCollection.json').read_text())
out = root/'apps/web/public/licensed'
out.mkdir(parents=True, exist_ok=True)
images = []
frames = {}
for entry in entries:
    with zipfile.ZipFile(Path(sys.argv[1])/entry['zip']) as archive:
        name = next(n for n in archive.namelist() if n.rsplit('/', 1)[-1] == entry['sheet'])
        source = Image.open(io.BytesIO(archive.read(name))).convert('RGBA')
    if 'box' in entry:
        piece = source.crop(entry['box'])
        images.append(grade(piece.crop(piece.getbbox())))
    else:
        # Individual lab sprites already carry the approved grade.
        images.append(source)
atlas = Image.new('RGBA', (sum(im.width for im in images), max(im.height for im in images)))
x = 0
for entry, im in zip(entries, images):
    atlas.paste(im, (x, 0))
    frames[entry['id']] = [x, 0, im.width, im.height]
    x += im.width
atlas.save(out/'collection.png')
(out/'collection.json').write_text(json.dumps({'frames': frames}))
