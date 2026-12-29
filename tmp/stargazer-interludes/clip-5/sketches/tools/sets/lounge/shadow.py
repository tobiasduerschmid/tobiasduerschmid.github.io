"""Integrate the occlusion of the round table from the actual seated meshes.

Each channel has a separate lifetime: stationary cast and props, Sophia,
portable lamp. Light changes and the specular response stay live.
"""
from pathlib import Path
from math import radians, cos, sin
import json
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'cast'))
from hand_sample import sample
import numpy as np
from numba import njit
from scipy.ndimage import gaussian_filter
from PIL import Image

ROOT = Path(__file__).resolve().parents[4]
ASSETS = ROOT / 'sketches/assets'
N = 1536
PIXEL = 1.28/N
CENTRE = np.array([.689,.983,.298])
BULB = np.array([.186,1.227,.195]) - CENTRE


@njit
def raster(depth,points,triangles):
    for abc in triangles:
        a,b,c=abc
        x,y,h=points[a]
        u,v,i=points[b]
        w,z,j=points[c]
        if min(h,i,j)>.53 or max(h,i,j)<-.005:
            continue
        xmin=max(0,int(np.floor(min(x,u,w))))
        xmax=min(N-1,int(np.ceil(max(x,u,w))))
        ymin=max(0,int(np.floor(min(y,v,z))))
        ymax=min(N-1,int(np.ceil(max(y,v,z))))
        u-=x
        w-=x
        v-=y
        z-=y
        det=u*z-w*v
        if abs(det)<1e-12:
            continue
        for cy in range(ymin,ymax+1):
            for cx in range(xmin,xmax+1):
                s=((cx-x)*z-(cy-y)*w)/det
                t=((cy-y)*u-(cx-x)*v)/det
                if min(s,t,1-s-t)>=-1e-6:
                    height=h+s*(i-h)+t*(j-h)
                    if height>=-.005:
                        depth[cy,cx]=min(depth[cy,cx],max(height,0.))


def screen(points):
    p=points[:,[0,2,1]].copy()
    p[:,:2]=p[:,:2]/PIXEL + .5*N-.5
    return np.ascontiguousarray(p,dtype=float)


def geometry(where):
    return json.loads(where.with_suffix('.json').read_text()),where.with_suffix('.bin').read_bytes()


def read(raw,dtype,field,width=3):
    offset,count=field
    return np.frombuffer(raw,dtype=dtype,count=count,offset=offset).reshape(-1,width)


def prop(name,center=0,parts=None):
    meta,raw=geometry(ASSETS / 'models' / name)
    for obj in meta['meshes']:
        if parts is not None and obj['name'] not in parts:
            continue
        attrs=obj['attributes']['position']
        index=obj['index']
        yield (read(raw,'f4',(attrs['offset'],attrs['count']*3))+center,
               read(raw,index['type'],(index['offset'],index['count'])))


def player(key,heading):
    meta,raw=geometry(ASSETS / 'clip5/costumes/seated' / key)
    y=radians(heading)
    pose=sample(key,12.5)
    turn=np.array([[cos(y),0,-sin(y)],[0,1,0],[sin(y),0,cos(y)]])
    chair=CENTRE-[0,.983,0]-np.array([0,0,.849])@turn
    for part in [meta['body'],*meta['wardrobe']]:
        if 'scale' in part:
            xyz=part['origin']+read(raw,'u2',part['position'])*part['scale']
        else:
            xyz=read(raw,'f4',part['position'])
        xyz=pose(part.get('name','MetaHuman body'),xyz)
        yield (xyz+meta['seating']['origin'])@turn+chair,read(raw,'u2',part['triangles'])
    if 'mug' in meta['seating']:
        for xyz,index in prop('film-mara-mug',meta['seating']['mug']):
            yield xyz@turn+chair,index


def shade(objects):
    depth=np.full((N,N),1,dtype='f4')
    cast=np.ones_like(depth)
    for p,tri in objects:
        xyz=p-CENTRE
        raster(depth,screen(xyz),tri)
        # Table lamp penumbra. Limit far projections above the lamp.
        low=(xyz[:,1]>=-.006)&(xyz[:,1]<.213)
        select=tri[low[tri].all(axis=1)]
        factor=BULB[1]/np.maximum(.031,BULB[1]-xyz[:,1:2])
        q=xyz.copy()
        q[:,[0,2]]=BULB[[0,2]]+(q[:,[0,2]]-BULB[[0,2]])*factor
        raster(cast,screen(q),select)
    result=np.ones_like(depth)
    for h,sigma,strength in [(.004,.0017,.73),(.017,.006,.65),(.047,.016,.53),(.12,.033,.35)]:
        result*=1-strength*gaussian_filter(np.exp(-depth/h),sigma/PIXEL)
    warmth=1-.42*gaussian_filter(np.exp(-cast/.162),.015/PIXEL)
    return np.stack([result,warmth])


def stationary():
    for name,degrees in [('mara',105),('malik',-105)]:
        yield from player(name,degrees)
    yield from prop('film-annex',parts={'13 • Night alloy'})


if __name__=='__main__':
    fixed,shade_fixed=shade(stationary())
    lead,shade_lead=shade(player('sophia',34))
    captain,shade_chair=shade(player('captain',-34))
    lamp,_=shade(prop('film-lounge',parts={'Power cell','Ring • lower'}))
    pixels=np.stack([fixed,lead,lamp*captain,shade_fixed*shade_lead*shade_chair],axis=-1)
    target=ASSETS/'clip5'/'table-contact.png'
    Image.fromarray(np.rint(np.clip(pixels,0,1)*255).astype('u1')).save(target)
    print('Contact maps',target.stat().st_size,pixels.min(axis=(0,1)))
