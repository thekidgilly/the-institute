import sys
from PIL import Image, ImageDraw
exec(open('hair2.py').read().split("if __name__=='__main__':")[0])
FR=(246,246,242); FR_S=(198,200,206)
RED=[(196,34,48),(232,62,72),(255,140,140)]
CYAN=[(24,150,190),(52,200,232),(170,240,255)]
BLUE=[(30,96,196),(52,140,235),(160,205,255)]
def glasses3d(img, view, base):
    """3D glasses the size of the sunglasses: just the lenses, a thin white top bar and bridge."""
    px=img.load(); bp=base.load()
    iris=[(x,y) for y in range(H) for x in range(W) if bp[x,y][3] and bp[x,y][:3] in d['IRIS']]
    if not iris: return img
    ey=min(y for x,y in iris)
    def put(x,y,c):
        if 0<=x<W and 0<=y<H: px[x,y]=c+(255,)
    if view=='front':
        xs=[x for x in range(W) if bp[x,ey][3]]
        L,R=min(xs)+1,max(xs)-1
        cxm=(L+R)/2
        for j,y in enumerate((ey-1,ey,ey+1)):
            for x in range(L,R+1):
                if j==2 and abs(x-cxm)<1: continue                 # nose notch under the bridge
                if abs(x-cxm)<0.6: put(x,y,FR); continue          # white bridge
                col=BLUE if x<cxm else RED
                put(x,y,col[0] if j==0 else col[1])
        for x in range(L,R+1): put(x,ey-2,FR)                     # thin white top bar
        put(L+1,ey-1,BLUE[2]); put(int(cxm)+2,ey-1,RED[2])
    elif view=='side':
        ex=max(x for x,y in iris); xs=[x for x in range(W) if bp[x,ey][3]]
        L=ex-2; R=max(xs)
        for j,y in enumerate((ey-1,ey,ey+1)):
            for x in range(L,R+1):
                put(x,y,RED[0] if j==0 else RED[1])
        for x in range(L-1,R+1): put(x,ey-2,FR)
        for x in range(L-8,L): put(x,ey-1,FR)
        put(L+1,ey-1,RED[2])
    return img
def strays(img, col, view):
    """A few hairs out of place, sticking up from the top."""
    px=img.load()
    hairc=set(BROWN)
    tops={}
    for x in range(W):
        for y in range(H):
            if px[x,y][3] and px[x,y][:3] in hairc: tops[x]=y; break
    if not tops: return img
    xs=sorted(tops); L,R=xs[0],xs[-1]; c=(L+R)//2
    # two thin wisps that curl a little, in dark brown, no outline (like real strands)
    picks=[(c+2,[(0,1),(0,2),(1,3)]),(c-3,[(0,1),(-1,2)])] if view!='side' else [(c,[(0,1),(-1,2),(-1,3)]),(c-4,[(0,1),(-1,2)])]
    for x,path in picks:
        if x not in tops: continue
        y0=tops[x]
        if px[x,y0-1][:3]==OUT: px[x,y0-1]=BROWN[1]+(255,)
        for i,(dx,dy) in enumerate(path):
            if dy==1: continue
            px[x+dx,y0-dy]=(BROWN[1] if i<len(path)-1 else BROWN[0])+(255,)
    return img
def doctor(view,row,col):
    base=d['cell'](col,row)
    im=d['dress'](base,view,col)
    im.alpha_composite(hair_cell('short',col,row))
    return glasses3d(im,view,base)
if __name__=='__main__':
    tag='v17'
    S=8; bg=(96,108,124)
    out=Image.new('RGB',(3*W*S+80,H*S+40),bg); dr=ImageDraw.Draw(out)
    for i,(n,r) in enumerate([('front',0),('side',1),('back',2)]):
        b=doctor(n,r,0).resize((W*S,H*S),Image.NEAREST); x=20+i*(W*S+20); out.paste(b,(x,30),b); dr.text((x,8),n.upper(),fill=(230,235,240))
    rows=[]
    for r,n in ((0,'front'),(1,'side')):
        strip=Image.new('RGB',(6*W*4+70,H*4+20),bg)
        for i in range(6):
            b=doctor(n,r,4+i).resize((W*4,H*4),Image.NEAREST); strip.paste(b,(10+i*(W*4+10),10),b)
        rows.append(strip)
    c=Image.new('RGB',(out.width,out.height+2*(rows[0].height+10)),bg); c.paste(out,(0,0))
    for i,s in enumerate(rows): c.paste(s,((out.width-s.width)//2,out.height+10+i*(s.height+10)))
    c.save(f'doctor_{tag}.png')
    c.crop((0,100,1040,420)).save(f'doctor_{tag}_face.png')
