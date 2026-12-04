"""Synthetic line drawings for exercising the real pixel judge and API."""
from io import BytesIO
from PIL import Image, ImageDraw
import base64
import json


def line(draw, points, color='#352e26', width=8):
    draw.line(points, width=width, fill=color, joint='curve')
    for x, y in (points[0], points[-1]):
        draw.ellipse((x-width/2, y-width/2, x+width/2, y+width/2), fill=color)


def lamp(*, rays=0, knob=False, half_knob=False, warm=False, rough=False, other=False):
    im=Image.new('RGBA',(512,624))
    d=ImageDraw.Draw(im)
    ink='#a14d35' if warm else '#231e1b'
    outline=[(254,111),(284,120),(298,151),(311,201),(345,243),(365,286),(363,329),
             (341,356),(302,373),(246,379),(192,367),(155,343),(143,303),(156,272),
             (187,230),(213,199),(224,153),(234,124),(254,111)]
    if rough:
        outline=[(x+(i%3-1)*10,y+(i%4-2)*5) for i,(x,y) in enumerate(outline)]
        outline[-1]=outline[0]
    if other:
        d.ellipse((144,111,363,379),outline=ink,width=8)
    else:
        line(d,outline,ink)
    for n,points in enumerate([[(213,402),(177,464)],[(253,409),(252,473)],[(288,401),(331,467)]]):
        if n<rays:line(d,points,'#cb8b22' if warm else ink)
    if knob or half_knob:
        d.ellipse((165,517,350,569),outline=ink,width=7)
        if half_knob:
            d.ellipse((312,508,330,526),outline=ink,width=3)
        else:
            d.ellipse((305,501,330,524),outline=ink,width=5)
    return im


def tiny():
    im=Image.new('RGBA',(512,624));ImageDraw.Draw(im).ellipse((110,110,120,120),fill='black')
    return im


def fruit(warm=False):
    im=Image.new('RGBA',(512,624));d=ImageDraw.Draw(im);ink='#ab3e37' if warm else '#24221e'
    d.ellipse((80,185,280,390),outline=ink,width=8)
    d.ellipse((300,223,455,398),outline=ink,width=8)
    d.ellipse((360,266,407,360),outline=ink,width=7)
    for x,y in [(150,232),(208,228),(130,275),(186,277),(235,301),(157,344),(201,331)]:
        d.ellipse((x-8,y-8,x+8,y+8),outline=ink,width=3)
    return im


def png(im):
    blob=BytesIO();im.save(blob,format='PNG')
    return base64.b64encode(blob.getvalue()).decode('ascii')


if __name__=='__main__':
    print(json.dumps({name:png(value) for name,value in {
        'first':lamp(),'light':lamp(rays=3),'colorRough':lamp(rays=3,warm=True,rough=True),
        'knob':lamp(knob=True),'halfKnob':lamp(half_knob=True),'near':lamp(rays=1),'ordinaryFruit':lamp(other=True),
        'blank':Image.new('RGBA',(512,624)),'dot':tiny(),'fruit':fruit(),'fruitColor':fruit(warm=True),
    }.items()}))
