import sys
sys.argv=['x','_']
src=open('doc2.py').read().split("tag=sys.argv[1]")[0]
d={}; exec(compile(src,'doc2','exec'), d)
from PIL import Image, ImageDraw
W,H=d['W'],d['H']; OUT=d['OUT']
MARK={60:0,110:1,170:2,230:3}
BROWN=[(52,32,22),(84,54,36),(120,82,54),(160,116,78)]
def hair_cell(name, col, row):
    im=Image.open(f'chr_hair_{name}.png').convert('RGBA').crop((col*W,row*H,col*W+W,row*H+H))
    p=im.load()
    for y in range(H):
        for x in range(W):
            q=p[x,y]
            if q[3] and q[0]==q[1]==q[2] and q[0] in MARK: p[x,y]=BROWN[MARK[q[0]]]+(255,)
    return im
def lower_fringe(img, base, drop, jag):
    """Bring the fringe down over the forehead to just above the brows."""
    px=img.load(); bp=base.load()
    iris=[(x,y) for y in range(H) for x in range(W) if bp[x,y][3] and bp[x,y][:3] in d['IRIS']]
    ey=min(y for x,y in iris)
    target=ey-3
    hairc=set(BROWN)
    xs=[x for x in range(W) if bp[x,ey-4][3]]
    L,R=min(xs)+1,max(xs)-1
    for x in range(L,R+1):
        # bottom of the hair in this column (scan down from the top while hair or its outline)
        y=0
        while y<H and not px[x,y][3]: y+=1
        b=None
        while y<H and px[x,y][3] and (px[x,y][:3] in hairc or px[x,y][:3]==OUT):
            if px[x,y][:3] in hairc: b=y
            y+=1
        if b is None: continue
        t=min(target, b+drop) - (jag(x) if jag else 0)
        # clean vertical strands: lighter at the root, darker toward the tips
        strand = BROWN[3] if x%4==1 else BROWN[2] if x%4!=3 else BROWN[1]
        for yy in range(b, t+1):
            k=(yy-b)/max(1,t-b)
            c=strand if k<0.45 else (BROWN[2] if strand!=BROWN[1] else BROWN[1]) if k<0.8 else BROWN[1]
            px[x,yy]=c+(255,)
        px[x,t]=BROWN[0]+(255,)
    return img
STY=[('Crew cut','crew',0,None),('Short','short',0,None),('Side part','side-part',0,None),('Messy','messy',0,None),('Curly','curly',0,None),
     ('Crew, low fringe','crew',4,lambda x:x%2),('Short, low fringe','short',4,None),('Side part, swept low','side-part',4,lambda x:(x//2)%2),('Messy, low fringe','messy',5,lambda x:(x*7)%3//2),('Curly, low fringe','curly',4,lambda x:x%2)]
def make(name,drop,jag,view='front',row=0,col=0):
    base=d['cell'](col,row)
    im=d['dress'](base,view,col)
    h=hair_cell(name,col,row)
    im.alpha_composite(h)
    if drop: im=lower_fringe(im,base,drop,jag)
    im=d['shades'](im,view,base)
    return im
if __name__=='__main__':
    base=d['cell'](0,0)
    p=base.load(); top=min(y for y in range(H) if any(p[x,y][3] for x in range(W)))
    y0,y1=max(0,top-4),top+40
    S=9; cw=W*S; chh=(y1-y0)*S; pad=14; lh=24
    out=Image.new('RGB',(5*(cw+pad)+pad,2*(chh+lh+pad)+pad),(96,108,124)); dr=ImageDraw.Draw(out)
    for i,(lab,n,drop,jag) in enumerate(STY):
        im=make(n,drop,jag).crop((0,y0,W,y1)).resize((cw,chh),Image.NEAREST)
        x=pad+(i%5)*(cw+pad); y=pad+(i//5)*(chh+lh+pad)
        out.paste(im,(x,y+lh),im); dr.text((x+6,y+6),f"{i+1}. {lab}",fill=(240,244,248))
    out.save('hair_options2.png')
