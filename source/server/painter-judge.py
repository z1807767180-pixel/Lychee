"""Evaluate the authored sketch puzzles by visible, spatially related motifs.
Coordinates are normalized to the artwork, not the paper. No model download is required.
"""
from io import BytesIO
import base64
import json
import math
import sys
import cv2
import numpy as np
from PIL import Image

CASES={'night-lamp','opening-bell','spring-postcards','shadow-stage','rain-fruit'}
cv2.setNumThreads(1)

def prepare_picture(image):
    if max(image.size)>1000 or min(image.size)<16:
        raise ValueError('size')
    surface=image.convert('RGBA')
    paper=Image.new('RGBA',surface.size,'white')
    paper.alpha_composite(surface)
    rgb=np.array(paper.convert('RGB'))
    ink=np.min(rgb,axis=2)<220
    ys,xs=np.where(ink)
    if not xs.size:return None
    if xs.size<3 or np.ptp(xs)<2 or np.ptp(ys)<2:return False
    x1,x2=int(xs.min()),int(xs.max())+1
    y1,y2=int(ys.min()),int(ys.max())+1
    rgb=rgb[y1:y2,x1:x2]
    scale=156/max(rgb.shape[:2])
    rgb=cv2.resize(rgb,(max(2,round(rgb.shape[1]*scale)),max(2,round(rgb.shape[0]*scale))),interpolation=cv2.INTER_AREA)
    rgb=cv2.copyMakeBorder(rgb,5,5,5,5,cv2.BORDER_CONSTANT,value=(255,255,255))
    hsv=cv2.cvtColor(rgb,cv2.COLOR_RGB2HSV)
    mask=((rgb.min(axis=2)<214)*255).astype('uint8')
    return mask,hsv

def shapes(mask):
    h,w=mask.shape
    items=[]
    for gap in [0,3,5]:
        filled=cv2.morphologyEx(mask,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(gap,gap))) if gap else mask
        contours,_=cv2.findContours(filled,cv2.RETR_LIST,cv2.CHAIN_APPROX_SIMPLE)
        for c in contours:
            a=cv2.contourArea(c);p=cv2.arcLength(c,True)
            if a<4 or not p:continue
            x,y,b,d=cv2.boundingRect(c)
            if b<3 or d<3:continue
            if any(abs(x-v['x'])<=2 and abs(y-v['y'])<=2 and abs(b-v['w'])<=3 and abs(d-v['h'])<=3 for v in items):continue
            hull=cv2.contourArea(cv2.convexHull(c))
            items.append(dict(x=x,y=y,w=b,h=d,cx=x+b/2,cy=y+d/2,rx=(x+b/2)/w,ry=(y+d/2)/h,
                         rw=b/w,rh=d/h,ratio=b/d,area=a,extent=a/(b*d),solid=a/max(hull,1),circ=4*math.pi*a/p**2,
                         contour=c,poly=cv2.approxPolyDP(c,.022*p,True).reshape(-1,2)))
    return items

def inside(s,b):
    return b['x']<s['cx']<b['x']+b['w'] and b['y']<s['cy']<b['y']+b['h']

def roundish(s):
    return .53<=s['ratio']<=1.8 and s['extent']>.48 and s['solid']>.79 and s['circ']>.39

def color_patch(hsv,lo,hi,section):
    h,w=hsv.shape[:2];x0,y0,x1,y1=section
    patch=hsv[round(h*y0):round(h*y1),round(w*x0):round(w*x1)]
    if not patch.size:return False
    hue,sat,val=cv2.split(patch)
    hue_match=(hue>=lo)&(hue<=hi) if lo<=hi else (hue>=lo)|(hue<=hi)
    active=np.uint8(hue_match&(sat>75)&(val>55))
    _,_,stats,_=cv2.connectedComponentsWithStats(active,8)
    return any(s[cv2.CC_STAT_AREA]>=8 and s[cv2.CC_STAT_WIDTH]>=w*.055 and s[cv2.CC_STAT_HEIGHT]>=h*.027 for s in stats[1:])

def alike_points(points,spacing):
    distinct=[]
    for p in points:
        if all(math.dist(p,q)>spacing for q in distinct):distinct.append(p)
    return distinct

def person_features(ss,mask,hsv):
    faces=[s for s in ss if s['ry']<.66 and s['ry']>.18 and s['rw']>.26 and .17<s['rh']<.67 and roundish(s)]
    eye=[s for s in ss if .045<s['rw']<.32 and .025<s['rh']<.24 and .15<s['ry']<.67 and roundish(s)]
    glasses=False
    for l in eye:
        for r in eye:
            diam=(r['w']+l['w'])/2
            if 1.02*diam<r['cx']-l['cx']<2.35*diam and abs(r['cy']-l['cy'])<.4*diam and .64<r['w']/l['w']<1.55 and diam/mask.shape[1]>.075:
                if faces and not any(inside(l,f) and inside(r,f) for f in faces):continue
                glasses=True
    pom=any(s['ry']<.23 and .045<s['rw']<.35 and .03<s['rh']<.20 and roundish(s) and .15<s['rx']<.85 for s in ss)
    cap=any(s['ry']<.43 and s['rw']>.32 and 1.35<s['ratio']<7 and .05<s['rh']<.40 and s['solid']>.64 for s in ss)
    star=False
    for s in ss:
        if not(.38<s['ry']<.94 and .05<s['rw']<.40 and .025<s['rh']<.29 and .55<s['ratio']<1.85 and .32<s['solid']<.86):continue
        pts=s['poly'];r=np.linalg.norm(pts-[s['cx'],s['cy']],axis=1)
        peaks=sum(v>r[(i-1)%len(r)]*1.15 and v>r[(i+1)%len(r)]*1.15 for i,v in enumerate(r))
        hull=cv2.convexHull(pts,returnPoints=False)
        try: notches=cv2.convexityDefects(pts,hull) if len(pts)>=5 else None
        except cv2.error:notches=None
        depth_count=sum(v[3]/256>min(s['w'],s['h'])*.105 for v in np.asarray(notches).reshape(-1,4)) if notches is not None else 0
        if 4<=peaks<=6 or 4<=depth_count<=6:star=True
    scarf=any(.39<s['ry']<.78 and .22<s['rw']<.85 and .045<s['rh']<.26 and 1.65<s['ratio']<9 and s['solid']>.47 for s in ss)
    # The umbrella may be drawn open beside the sitter, or as a long folded triangular shape.
    umbrella=any(len(s['poly']) in (3,4,5) and s['extent']<.73 and s['solid']>.75 and s['rh']>.25 and (s['rx']<.33 or s['rx']>.67) for s in ss)
    green_hat=color_patch(hsv,34,91,(0,0,1,.42))
    red_neck=color_patch(hsv,171,10,(.12,.35,.88,.85))
    yellow_pin=color_patch(hsv,13,35,(.04,.40,.96,.97))
    yellow_hat=color_patch(hsv,13,35,(0,0,1,.45))
    red_side=color_patch(hsv,171,10,(0,.35,.36,1)) or color_patch(hsv,171,10,(.64,.35,1,1))
    return dict(face=bool(faces),glasses=glasses,pom=pom,cap=cap,star=star,scarf=scarf,umbrella=umbrella,
                green_hat=green_hat,red_neck=red_neck,yellow_pin=yellow_pin,yellow_hat=yellow_hat,red_side=red_side)

def fruit_features(ss,mask,hsv):
    body=[s for s in ss if .34<s['rw']<1 and .30<s['rh']<1 and .60<s['ratio']<1.58 and s['solid']>.74 and s['extent']>.49]
    best=(0,False,False,False)
    for b in body:
        marks=[]
        for s in ss:
            if inside(s,b) and .016<s['w']/b['w']<.24 and .015<s['h']/b['h']<.22:
                # Texture lies inside the peel, not along its silhouette.
                if math.hypot((s['cx']-b['cx'])/(b['w']/2),(s['cy']-b['cy'])/(b['h']/2))<.92:
                    marks.append((s['cx'],s['cy']))
        marks=alike_points(marks,max(3,.08*b['w']))
        inner=any(math.hypot((x-b['cx'])/(b['w']/2),(y-b['cy'])/(b['h']/2))<.59 for x,y in marks)
        texture=len(marks)>=4 and inner and np.ptp([p[0] for p in marks])>.22*b['w'] and np.ptp([p[1] for p in marks])>.16*b['h']
        leaf=any(s['cy']<b['cy']-.23*b['h'] and .16<s['w']/b['w']<1.08 and s['h']<.57*b['h'] and (s['ratio']>1.4 or s['ratio']<.7) and .17<s['extent']<.82 for s in ss)
        pit=any(inside(s,b) and .14<s['w']/b['w']<.62 and .19<s['h']/b['h']<.69 and roundish(s) for s in ss)
        paired=any(o['cx']>b['cx']+.51*b['w'] or o['cx']<b['cx']-.51*b['w'] for o in body)
        score=3*texture+1.5*leaf+1.5*(pit and paired)
        if score>best[0]:best=score,texture,leaf,pit and paired
    near=len([s for s in ss if .35<s['rw']<.98 and .3<s['rh']<.96 and .5<s['ratio']<1.7])>0
    return bool(body),*best[1:],near

def fish_features(ss,mask):
    best=(0,0,0)
    for body in sorted(ss,key=lambda s:-s['area']):
        if not (body['rw']>.41 and body['rh']>.20 and 1.22<body['ratio']<4.4 and body['extent']>.41 and body['solid']>.73):continue
        holes=[s for s in ss if roundish(s) and inside(s,body) and .05<s['w']/body['w']<.41 and .105<s['h']/body['h']<.71]
        central=any(abs(s['cx']-body['cx'])<.32*body['w'] for s in holes)
        tail=any(.12<s['w']/body['w']<.85 and .28<s['h']/body['h']<1.85 and .26<s['extent']<.85 and
                 .32*body['w']<abs(s['cx']-body['cx'])<1.0*body['w'] and abs(s['cy']-body['cy'])<.44*body['h'] for s in ss)
        bottom=round(body['y']+body['h']+.05*body['h'])
        region=mask[bottom:,body['x']+round(.14*body['w']):body['x']+round(.88*body['w'])]
        fringe=0
        if region.size and region.shape[0]>.17*body['h']:
            _,_,stats,_=cv2.connectedComponentsWithStats(np.uint8(region>0),8)
            drops=[s for s in stats[1:] if s[3]>.16*body['h'] and s[2]<.32*body['w'] and s[3]>.9*s[2]]
            centers=alike_points([(s[0]+s[2]/2,0) for s in drops],max(3,body['w']*.07))
            fringe=min(2,len(centers))
        result=(2 if tail else 1,2 if central else int(bool(holes)),fringe)
        if sum(result)>sum(best):best=result
    return best

def lamp_features(ss,mask,hsv):
    h,w=mask.shape
    pear=[]
    for s in ss:
        if not (.30<s['rw'] and .24<s['rh'] and .52<s['ratio']<1.72 and .29<s['extent']<.89 and s['solid']>.70):
            continue
        canvas=np.zeros((s['h'],s['w']),dtype=np.uint8)
        contour=s['contour']-np.array([s['x'],s['y']],dtype=np.int32)
        cv2.drawContours(canvas,[contour],0,1,-1)
        top,bottom=[max(np.sum(canvas[round(s['h']*low):round(s['h']*high)],axis=1))/s['w']
                    for low,high in ((.12,.36),(.61,.84))]
        if bottom>.68 and top<bottom*.88:
            pear.append((2 if top<bottom*.76 else 1,s))
    full=max(pear,key=lambda i:(i[0],i[1]['solid'],i[1]['area']),default=(0,None))
    centered=full[1]
    if centered:
        x,y,wide,tall=[centered[k] for k in ('x','y','w','h')]
        left=max(0,round(x-wide*.19))
        right=min(w,round(x+wide*1.19))
        split=round(y+tall)+1
    else:
        left,right,split=0,w,round(.37*h)
    region=mask[split:,left:right]
    lengths=[]
    if region.size:
        _,_,stats,_=cv2.connectedComponentsWithStats(np.uint8(region>0),8)
        for l,t,b,d,a in stats[1:]:
            if (d>=max(4,h*.042) and d<h*.41 and .18<b/d<1.7 and a/(b*d)<.86
                and (centered is None or t<max(15,h*.24))):
                lengths.append((l+b/2,0))
    rays=len(alike_points(lengths,max(4,(right-left)*.055)))
    light=min(2,rays)
    # A filled pale pool and an outlined fan are equivalent ways of showing the downward light.
    if centered:
        for shape in ss:
            if not (split-4<=shape['y']<=split+tall*.29 and left<shape['cx']<right and shape['w']>wide*.43
                    and shape['h']<tall*.45 and .25<shape['extent']<.75):continue
            pts=shape['poly']
            upper=pts[pts[:,1]<shape['y']+shape['h']*.40,0]
            lower=pts[pts[:,1]>shape['y']+shape['h']*.61,0]
            if len(lower)>1 and (len(upper)<2 or np.ptp(lower)>1.28*np.ptp(upper)):
                light=2
        hue,saturation,value=cv2.split(hsv)
        pool=((hue>=14)&(hue<=42)&(saturation>46)&(value>180)).astype('uint8')[split:,left:right]
        if pool.size:
            _,_,stats,_=cv2.connectedComponentsWithStats(pool,8)
            if any(b>wide*.42 and d>=6 and t<tall*.28 and a>wide*.8 for _,t,b,d,a in stats[1:]):
                light=max(light,1)
    knob=0
    bases=[s for s in ss if s['ry']>.60 and s['rw']>.26 and 1.7<s['ratio']<10 and .38<s['extent']<.91]
    for b in bases:
        for s in ss:
            near_rim=(abs(s['cx']-b['cx'])>.22*b['w'] and abs(s['cx']-b['cx'])<.71*b['w']
                      and b['y']-.92*b['h']<s['cy']<b['y']+.87*b['h'])
            if near_rim and .04<s['w']/b['w']<.30 and .21<s['h']/b['h']<1.22:
                knob=max(knob,2 if roundish(s) and s['area']>6 else 1)
    return full[0],light,knob


def level(clear,partial=False):
    return 2 if clear else int(bool(partial))


def judge(image,case_id):
    if case_id not in CASES:
        raise ValueError('case')
    prepared=prepare_picture(image)
    if prepared is None:return {'empty':True}
    if prepared is False:return {'levels':[0,0,0]}
    mask,hsv=prepared;ss=shapes(mask)
    # Channel edges preserve a light peel mark on red or a pit inside colored flesh.
    if np.any(hsv[:,:,1]>65):
        rgb=cv2.cvtColor(hsv,cv2.COLOR_HSV2RGB)
        boundaries=np.maximum.reduce([cv2.Canny(np.ascontiguousarray(channel),32,74) for channel in cv2.split(rgb)])
        ss.extend(shapes(boundaries))
    if case_id=='night-lamp':
        levels=lamp_features(ss,mask,hsv)
    elif case_id in ('opening-bell','spring-postcards'):
        p=person_features(ss,mask,hsv)
        if case_id=='opening-bell':
            levels=(level(p['cap'],any(s['ry']<.37 and s['rw']>.28 and 1.1<s['ratio']<7 and .05<s['rh']<.40 for s in ss)),
                    level(p['scarf'],any(.40<s['ry']<.80 and .18<s['rw']<.85 and .035<s['rh']<.27 and s['ratio']>1.5 for s in ss)),
                    level(p['star']))
        else:
            mono_ring=any(.035<s['rw']<.29 and .04<s['rh']<.22 and .22<s['ry']<.58 and roundish(s) for s in ss)
            slim=any(s['rw']<.25 and s['rh']>.35 and (s['rx']<.25 or s['rx']>.75) and s['ratio']<.8 for s in ss)
            levels=(level(p['pom'] and (p['cap'] or p['face']),p['pom'] or p['cap']),
                    level(p['glasses'],mono_ring),level(p['umbrella'],slim))
    elif case_id=='rain-fruit':
        body,texture,leaf,pit,near=fruit_features(ss,mask,hsv)
        circles=any(s['rw']>.32 and s['rh']>.32 and roundish(s) for s in ss)
        marks=sum(1 for s in ss if .025<s['rw']<.125 and .025<s['rh']<.125 and .2<s['rx']<.8)
        inner=any(any(o is not b and inside(o,b) and .14<o['w']/b['w']<.55 and .19<o['h']/b['h']<.69 and roundish(o)
                      for o in ss) for b in ss if .32<b['rw'] and .32<b['rh'] and roundish(b))
        levels=(level(body or circles,near),level(texture,marks>=2),level(pit,inner))
    else:
        levels=fish_features(ss,mask)
    return {'levels':list(levels)}


def open_image(value, formats):
    raw=base64.b64decode(value,validate=True)
    with Image.open(BytesIO(raw),formats=formats) as image:
        if min(image.size)<16 or max(image.size)>4096 or getattr(image,'n_frames',1)!=1:
            raise ValueError('size')
        image.load()
        return image.copy()


if __name__=='__main__':
    try:
        request=json.load(sys.stdin)
        if request.get('mode')=='art':
            image=open_image(request['picture'],['JPEG','PNG','WEBP'])
            image.thumbnail((768,768))
            out=BytesIO()
            image.convert('RGB').save(out,format='WEBP',quality=86,method=4)
            result={'picture':base64.b64encode(out.getvalue()).decode()}
        else:
            drawing=open_image(request['drawing'],['PNG'])
            result=judge(drawing,request['caseId']) if request.get('caseId') else ({'empty':True} if prepare_picture(drawing) is None else {'valid':True})
    except (ValueError,OSError,KeyError):
        result={'invalid':True}
    print(json.dumps(result,ensure_ascii=True))
