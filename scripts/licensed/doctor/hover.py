from PIL import Image, ImageDraw
_s=open('final.py').read(); exec(_s[:_s.rindex("if __name__")])
DECK=[(26,28,36),(40,43,54),(62,66,80),(96,102,120)]
TIRE=(16,16,20); RIM=(84,88,100); RIM_HI=(150,156,170)
LED=(70,235,255); LED_HI=(200,252,255)
RAISE=5
FY=73
def rider(view,row):
    col={'side':5}.get(view,0)          # the coat trails back while gliding
    base=d['cell'](0,row)
    im=d['dress'](base,view,col)
    im.alpha_composite(hair_cell('short',0,row))
    im=glasses3d(im,view,base)
    return im
def board(view, f):
    b=Image.new('RGBA',(W,H+RAISE+2),(0,0,0,0)); p=b.load()
    def put(x,y,c,a=255):
        if 0<=x<W and 0<=y<b.height: p[x,y]=c+(a,)
    gy=FY+1   # floor
    # glow on the floor
    for x in range(4,36):
        for y in range(gy-1,gy+2):
            dx=abs(x-20)/16; a=int(90*(1-dx)) if dx<1 else 0
            if a>0: put(x,y,(60,200,255),a)
    if view in ('front','back'):
        # deck across, wheels at both ends seen edge-on
        for x in range(9,31):
            put(x,gy-5,DECK[3] if x%5 else DECK[2]); 
            for y in range(gy-4,gy-1): put(x,y,DECK[1])
            put(x,gy-1,DECK[0])
            put(x,gy-3,LED if (x+f)%6 else LED_HI)
        for x0 in (5,31):
            for y in range(gy-8,gy+1):
                for x in range(x0,x0+4):
                    edge = y in (gy-8,gy) and x in (x0,x0+3)
                    if edge: continue
                    put(x,y,TIRE)
            # tread highlight that moves as the wheel turns
            hy=gy-7+((f*2)%7)
            put(x0+1,hy,RIM); put(x0+2,hy,RIM)
            # fender
            for x in range(x0-1,x0+5): put(x,gy-9,DECK[2])
        # outline
        q=[(x,y) for y in range(b.height) for x in range(W) if p[x,y][3]==255]
        S=set(q)
        for x,y in q:
            for n in ((x+1,y),(x-1,y),(x,y-1),(x,y+1)):
                if n not in S and 0<=n[0]<W and 0<=n[1]<b.height and p[n][3]<255: p[n]=OUT+(255,)
    else:
        # side: one wheel face with spokes that turn, the fender and the deck behind
        cx,cy,r=20,gy-4,4
        for x in range(cx-7,cx+8):
            for y in range(gy-6,gy-3): put(x,y,DECK[1] if y>gy-6 else DECK[3])
            put(x,gy-4,LED if (x+f)%5 else LED_HI)
        for y in range(cy-r,cy+r+1):
            for x in range(cx-r,cx+r+1):
                d2=(x-cx)**2+(y-cy)**2
                if d2<=r*r+1: put(x,y,TIRE)
                if d2<=(r-2)**2+1: put(x,y,RIM)
        put(cx,cy,RIM_HI)
        import math
        for k in range(3):
            a=f*0.7+k*2.094
            put(round(cx+math.cos(a)*1.6),round(cy+math.sin(a)*1.6),RIM_HI)
        for x in range(cx-r-1,cx+r+2): put(x,cy-r-1,DECK[2])
        put(cx-r-1,cy-r,DECK[2]); put(cx+r+1,cy-r,DECK[2])
        for x in range(cx-r,cx+r+1): put(x,cy-r-2,LED if (x+f)%4 else LED_HI)
        q=[(x,y) for y in range(b.height) for x in range(W) if p[x,y][3]==255]
        S=set(q)
        for x,y in q:
            for n in ((x+1,y),(x-1,y),(x,y-1),(x,y+1)):
                if n not in S and 0<=n[0]<W and 0<=n[1]<b.height and p[n][3]<255: p[n]=OUT+(255,)
    return b
def frame(view,row,f,bob=0):
    out=Image.new('RGBA',(W,H+RAISE+2),(0,0,0,0))
    r=rider(view,row)
    # standing on the deck: raise him, crop his feet below the deck top
    out.alpha_composite(r,(0,RAISE-RAISE*2-bob+RAISE))
    out.alpha_composite(board(view,f))
    return out
if __name__=='__main__':
    S=8; bg=(96,108,124)
    views=[('front',0),('side',1),('back',2)]
    fh=H+RAISE+2
    sheet=Image.new('RGB',(3*W*S+80,fh*S+40),bg); dr=ImageDraw.Draw(sheet)
    for i,(n,r) in enumerate(views):
        im=frame(n,r,0).resize((W*S,fh*S),Image.NEAREST); x=20+i*(W*S+20); sheet.paste(im,(x,30),im); dr.text((x,8),n.upper(),fill=(235,240,245))
    sheet.save('hover_sheet.png')
    # animation: gliding across a lab floor, side view, then toward the camera
    TW=32
    floor=Image.new('RGB',(320,fh*3),(0,0,0)); fp=ImageDraw.Draw(floor)
    for ty in range(0,floor.height,TW):
        for tx in range(0,floor.width,TW):
            fp.rectangle([tx,ty,tx+TW-1,ty+TW-1],fill=(63,96,129)); fp.line([tx,ty,tx+TW-1,ty],fill=(102,136,168)); fp.line([tx,ty,tx,ty+TW-1],fill=(102,136,168)); fp.line([tx,ty+TW-1,tx+TW-1,ty+TW-1],fill=(22,36,58)); fp.line([tx+TW-1,ty,tx+TW-1,ty+TW-1],fill=(22,36,58))
    frames=[]
    for i in range(36):
        f=floor.copy()
        bob=1 if (i//4)%2 else 0
        im=frame('side',1,i,bob).resize((W*2,fh*2),Image.NEAREST)
        x=-80+i*11
        f.paste(im,(x,floor.height-fh*2-6),im)
        frames.append(f.resize((f.width*2,f.height*2),Image.NEAREST))
    for i in range(18):
        f=floor.copy()
        im=frame('front',0,i,1 if (i//4)%2 else 0).resize((W*2,fh*2),Image.NEAREST)
        f.paste(im,(120,-40+i*6),im)
        frames.append(f.resize((f.width*2,f.height*2),Image.NEAREST))
    frames[0].save('hover_ride.gif',save_all=True,append_images=frames[1:],duration=70,loop=0)
