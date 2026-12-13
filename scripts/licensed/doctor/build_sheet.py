"""The Head Doctor's sprite sheet (11 columns: idle 0-3, ride 0-5, sit; rows front, side, back; 40x76),
built from the World Build male body in the art atlas: open lab coat, light-blue shirt and navy tie,
Short haircut in brown, 3D glasses, and a two-wheel hoverboard he rides everywhere (idle frames
stand on it, the walk frames glide with turning wheels; sitting is without it)."""
import sys
from PIL import Image
_s=open('hover.py').read(); exec(_s[:_s.rindex("if __name__")])
def rider2(view,row,srccol,swaycol):
    base=d['cell'](srccol,row)
    im=d['dress'](base,view,swaycol)
    im.alpha_composite(hair_cell('short',srccol,row))
    return glasses3d(im,view,base)
def cellframe(view,row,col):
    out=Image.new('RGBA',(W,H),(0,0,0,0))
    if col==10:
        out.alpha_composite(rider2(view,row,10,10)); return out
    riding=col>=4
    f=col-4 if riding else 0
    bob=(f%2) if riding else 0
    r=rider2(view,row, 0 if riding else col, (5 if view=='side' and riding else 0))
    b=board(view,f).crop((0,0,W,H))
    lift=6 if view=='side' else 4
    if view=='side':
        out.alpha_composite(r,(0,-lift-bob)); out.alpha_composite(b)
    else:
        out.alpha_composite(b); out.alpha_composite(r,(0,-lift-bob))
    return out
if __name__=='__main__':
    sheet=Image.new('RGBA',(W*11,H*3),(0,0,0,0))
    for row,view in enumerate(('front','side','back')):
        for col in range(11):
            sheet.alpha_composite(cellframe(view,row,col),(col*W,row*H))
    sheet.save('chr_doctor.png')
