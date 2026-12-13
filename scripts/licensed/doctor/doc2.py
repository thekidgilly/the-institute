from PIL import Image, ImageDraw
import sys
SK=[(232,132,52),(234,163,106),(239,194,158),(245,222,204)]
TEE=[(150,156,170),(198,201,210),(238,238,234),(252,252,248)]
SWE=[(70,73,82),(103,106,115),(136,139,147),(166,169,176)]
SHO={(200,202,210):1,(238,238,236):2,(255,255,255):3,(182,184,192):1,(150,152,162):0}
OUT=(32,32,32)
COAT=[(128,140,160),(184,194,210),(226,231,239),(248,250,253)]
SHIRT=[(78,112,150),(112,150,190),(150,186,220),(190,216,240)]
TIE=[(18,26,48),(28,40,72),(44,60,102)]
PANT=[(30,32,38),(44,47,55),(60,64,74),(80,85,97)]
SHOE=[(14,14,18),(26,26,32),(44,44,52),(76,78,90)]
BELT=(20,20,24); BUCKLE=(196,200,210)
src=Image.open('/home/claude/atlas-live/body_m0.png').convert('RGBA')
W,H=40,76
SWAY={4:1,5:2,6:1,7:-1,8:-2,9:-1}
def comps(pts):
    pts=set(pts); out=[]
    while pts:
        s=pts.pop(); st=[s]; c=[s]
        while st:
            x,y=st.pop()
            for n in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
                if n in pts: pts.remove(n); st.append(n); c.append(n)
        out.append(c)
    return out
def ok(px,x,y): return 0<=x<W and 0<=y<H
def dress(cell, view, col):
    base=cell.copy(); bp=base.load()
    tee=[(x,y) for y in range(H) for x in range(W) if bp[x,y][3] and bp[x,y][:3] in TEE]
    swe=[(x,y) for y in range(H) for x in range(W) if bp[x,y][3] and bp[x,y][:3] in SWE]
    t0=min(y for x,y in tee); w0=min(y for x,y in swe)
    hem=w0+(8 if col==10 else 15)   # seated: the coat drapes over the lap
    row=lambda pts,y:[x for x,yy in pts if yy==y]
    mid=row(tee,t0+5); cx=(min(mid)+max(mid))/2
    # arms: skin below the shoulders down to the hands, with their outline
    armskin=[(x,y) for y in range(t0,w0+10) for x in range(W) if bp[x,y][3] and bp[x,y][:3] in SK]
    arms=[c for c in comps(armskin) if len(c)>=4]
    # 1. clothes under the coat
    for y in range(H):
        for x in range(W):
            p=bp[x,y]
            if not p[3]: continue
            q=p[:3]
            if q in TEE: bp[x,y]=SHIRT[TEE.index(q)]+(255,)
            elif q in SWE: bp[x,y]=PANT[SWE.index(q)]+(255,)
            elif q in SHO: bp[x,y]=SHOE[SHO[q]]+(255,)
            elif q not in SK and q!=OUT and w0<=y<w0+6 and sum(q)>500: bp[x,y]=PANT[2]+(255,)
    icx=int(round(cx-0.5))
    if view=='front':
        for y in range(t0+1,w0):
            for x in (icx,icx+1):
                bp[x,y]=(TIE[2] if x==icx else TIE[1])+(255,)
        for x in range(icx-3,icx+5): 
            if bp[x,w0][3] and bp[x,w0][:3]!=OUT: bp[x,w0]=BELT+(255,)
        bp[icx,w0]=BUCKLE+(255,); bp[icx+1,w0]=BUCKLE+(255,)
    # Slim arms: the coat's outer edge runs straight from the shoulder to the top of each forearm
    # (the old tee sleeves made the upper arms balloon out).
    lefts=[c for c in arms if sum(x for x,y in c)/len(c)<cx]
    rights=[c for c in arms if sum(x for x,y in c)/len(c)>=cx]
    def armtop(cs, side):
        if not cs: return None
        c=max(cs,key=len); ya=min(y for x,y in c)
        xs=[x for x,y in c if y==ya]
        return ya, (min(xs) if side<0 else max(xs))
    sh=row(tee,t0+1)
    edge={}
    for side,cs in (((-1,lefts),(1,rights)) if view!='side' else ()):
        at=armtop(cs,side)
        if not at or not sh: continue
        ya,xa=at; x1=min(sh) if side<0 else max(sh)
        for y in range(t0+1, ya+1):
            k=(y-t0-1)/max(1,ya-t0-1)
            edge[(side,y)]=round(x1+(xa-x1)*k)
    armset=set(p for c in arms for p in c)
    for (side,y),ex in edge.items():
        for x in range(W):
            if (side<0 and x<ex-1) or (side>0 and x>ex+1):
                if (x,y) not in armset: bp[x,y]=(0,0,0,0)
    # 2. the coat, row by row
    coat=Image.new('RGBA',(W,H),(0,0,0,0)); cp=coat.load()
    sway=SWAY.get(col,0)
    for y in range(t0,hem+1):
        xs=row(tee,y) if y<w0 else (row(swe,w0+1) if view=='side' else row(swe,y))
        if not xs: xs=row(swe,w0) or row(tee,w0-1)
        L,R=min(xs),max(xs)
        if y<t0+2: L+=1; R-=1          # shoulders round off
        elif y>=w0: L-=1; R+=1          # the skirt hangs a little wider than the legs
        if (-1,y) in edge: L=edge[(-1,y)]
        if (1,y) in edge: R=edge[(1,y)]
        if y>=w0:
            k=(y-w0)
            fl=k//6
            s=round(sway*k/(hem-w0))
            if view=='side':
                L-=fl+(1 if abs(sway)==2 and k>7 else 0); R+=(1 if k>9 else 0)
            else:
                L-=fl; R+=fl; L+=s; R+=s
        for x in range(L,R+1):
            if not (0<=x<W): continue
            sh=2
            if x<=L+1: sh=1
            if x>=R-1: sh=1 if view!='side' else 2
            if x==L+2 and y>t0+1: sh=3
            cp[x,y]=COAT[sh]+(255,)
        # opening down the middle
        if view=='front':
            d=y-t0
            g= 1 if d<2 else 2 if y<w0 else 2+(y-w0)//6+ (1 if abs(sway)==2 and y>w0+6 else 0)
            for x in range(icx-g+1, icx+g+1):
                if 0<=x<W: cp[x,y]=(0,0,0,0)
            # lapels: shaded edges along the opening, wider near the chest
            lap=2 if d<7 else 1
            for x in range(icx-g+1-lap, icx-g+1): cp[x,y]=COAT[1]+(255,)
            for x in range(icx+g+1, icx+g+1+lap): cp[x,y]=COAT[1]+(255,)
            if 3<=d<7: cp[icx-g+1-lap-1,y]=COAT[0]+(255,); cp[icx+g+lap+1,y]=COAT[0]+(255,)
        if view=='side':
            # the front edge stays open: a strip of shirt shows
            if y<w0: cp[R,y]=(0,0,0,0)
        if view=='back' and y>=hem-4:
            cp[icx,y]=COAT[0]+(255,)
    # pockets and pen
    if view=='front':
        for y in (w0+3,):
            for x in list(range(icx-7,icx-3))+list(range(icx+5,icx+9)):
                if cp[x,y][3]: cp[x,y]=COAT[1]+(255,)
        for y in range(t0+5,t0+8):
            if cp[icx-5,y][3]: cp[icx-5,y]=(TIE[2] if y>t0+5 else (210,180,90))+(255,)
    # coat outline
    cpx=[(x,y) for y in range(H) for x in range(W) if cp[x,y][3]]
    S=set(cpx)
    for x,y in cpx:
        for n in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
            if n not in S and 0<=n[0]<W and 0<=n[1]<H:
                if n[1]>=t0+1: cp[n]=OUT+(255,)
    # 3. compose: body, coat, then the arms (white sleeves, bare hands) on top
    outimg=base.copy(); outimg.alpha_composite(coat); op=outimg.load()
    for c in arms:
        bottom=max(y for x,y in c)
        cs=set(c)
        ring=set()
        for x,y in c:
            for n in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
                if n not in cs and 0<=n[0]<W and 0<=n[1]<H: ring.add(n)
        top=min(y for x,y in c)
        coatcols=set(COAT)
        for x,y in ring:
            if y<t0+2: continue
            under=op[x,y]
            if under[3] and under[:3] in coatcols:
                # sleeve against the coat: one piece of cloth, a soft fold at most
                if y>top+2: op[x,y]=COAT[1]+(255,)
            else:
                op[x,y]=OUT+(255,)
        for x,y in c:
            if y<=bottom-4:
                i=SK.index(cell.getpixel((x,y))[:3]); op[x,y]=COAT[min(3,i+1)]+(255,)
            elif y==bottom-3: op[x,y]=COAT[1]+(255,)
            else: op[x,y]=cell.getpixel((x,y))
    # close the small gaps between a hanging sleeve and the coat (no dark holes under the arms)
    whites=set(COAT)
    for y in range(t0+2, w0+3):
        for x in range(1,W-1):
            p=op[x,y]
            if p[3] and p[:3]!=OUT: continue
            l=any(op[x-d,y][3] and op[x-d,y][:3] in whites for d in (1,2) if x-d>=0)
            r=any(op[x+d,y][3] and op[x+d,y][:3] in whites for d in (1,2) if x+d<W)
            if l and r: op[x,y]=COAT[1]+(255,)
    return outimg
IRIS={(42,76,127),(103,158,193),(33,129,178)}
FRAME=(18,18,24); FRAME_HI=(70,72,84)
LENS=[(40,210,255),(70,140,255),(130,90,255),(210,70,210),(255,80,150),(255,150,50)]
def lens_col(t, row):
    t=max(0,min(0.999,t)); i=t*(len(LENS)-1); a=int(i); f=i-a
    c=[LENS[a][k]+(LENS[min(a+1,len(LENS)-1)][k]-LENS[a][k])*f for k in range(3)]
    k=0.62 if row==0 else 1.0 if row==1 else 0.8
    return tuple(int(min(255,v*k)) for v in c)
BANDS=[(90,60,200),(225,60,170),(255,150,40)]
GLINT=(240,248,255)
def shades(img, view, srcimg):
    px=img.load(); sp=srcimg.load()
    iris=[(x,y) for y in range(H) for x in range(W) if sp[x,y][3] and sp[x,y][:3] in IRIS]
    if not iris: return img
    ey=min(y for x,y in iris)
    rows=[ey-1, ey, ey+1]
    def put(x,y,c):
        if 0<=x<W and 0<=y<H: px[x,y]=c+(255,)
    if view=='front':
        xs=[x for x in range(W) if px[x,ey][3]]
        L,R=min(xs)+1,max(xs)-1
        cxm=(L+R)/2
        for j,y in enumerate(rows):
            for x in range(L,R+1):
                if j==2 and (x in (L,R) or abs(x-cxm)<1): continue
                put(x,y,BANDS[j])
        for x in range(L,R+1): put(x,ey-2,FRAME)
        put(L-1,ey-1,FRAME); put(R+1,ey-1,FRAME)
        put(L,ey+1,FRAME); put(R,ey+1,FRAME)
        put(L+2,ey-1,GLINT); put(int(cxm)+3,ey-1,GLINT)
    elif view=='side':
        ex=max(x for x,y in iris)
        xs=[x for x in range(W) if px[x,ey][3]]
        L=ex-2; R=max(xs)
        for j,y in enumerate(rows):
            for x in range(L,R+1):
                if j==2 and x==R: continue
                put(x,y,BANDS[j])
        for x in range(L-1,R+1): put(x,ey-2,FRAME)
        for x in range(L-8,L): put(x,ey-1,FRAME)
        put(L-8,ey,FRAME)
        put(L+1,ey-1,GLINT)
    return img
def cell(c,r): return src.crop((c*W,r*H,c*W+W,r*H+H))
tag=sys.argv[1]
S=8; bg=(96,108,124)
out=Image.new('RGB',(3*W*S+80,H*S+40),bg); d=ImageDraw.Draw(out)
for i,(n,r) in enumerate([('front',0),('side',1),('back',2)]):
    b=shades(dress(cell(0,r),n,0),n,cell(0,r)).resize((W*S,H*S),Image.NEAREST); x=20+i*(W*S+20); out.paste(b,(x,30),b); d.text((x,8),n.upper(),fill=(230,235,240))
rows=[]
for r,n in ((0,'front'),(1,'side')):
    strip=Image.new('RGB',(6*W*4+70,H*4+20),bg)
    for i in range(6):
        b=shades(dress(cell(4+i,r),n,4+i),n,cell(4+i,r)).resize((W*4,H*4),Image.NEAREST); strip.paste(b,(10+i*(W*4+10),10),b)
    rows.append(strip)
c=Image.new('RGB',(out.width,out.height+2*(rows[0].height+10)),bg); c.paste(out,(0,0))
for i,s in enumerate(rows): c.paste(s,((out.width-s.width)//2,out.height+10+i*(s.height+10)))
c.save(f'doctor_{tag}.png')
