"""Packed flight geometry, survey labels and their editable finishes in Cycles."""
import gzip
import json
import numpy as np
from workshop import MODELS, colour
from coordinates import triangles, positions, layer, scalar
from optics import Graph


def models(name):
    manifest=json.loads((MODELS/(name+'.json')).read_text())
    raw=gzip.decompress((MODELS/(name+'.bin')).read_bytes())
    def read(info,dtype,stride):
        offset,count=info
        return np.frombuffer(raw,dtype=dtype,count=count,offset=offset).reshape((-1,stride))
    for part in manifest['meshes']:
        points=read(part['points'],'<f4',manifest['stride'])
        faces=read(part['faces'],'<u4',3).copy()
        p=positions(points[:,:3])
        n=positions(points[:,3:6])
        # The web model uses both sides of a face. Give Cycles a consistent
        # outside across the bevels and the backs of the folded wings.
        a,b,c=p[faces].transpose(1,0,2)
        flipped=(np.cross(b-a,c-a)*n[faces].mean(axis=1)).sum(axis=-1)<0
        faces[flipped]=faces[flipped,::-1]
        mesh=triangles(part['name'],p,faces,n)
        yield mesh,part.get('finish'),points,faces,manifest


def assign(mesh,faces,indices,finish):
    integers=indices[faces[:,0]]
    used,slots=np.unique(integers,return_inverse=True)
    for code in used: mesh.materials.append(finish(code))
    mesh.polygons.foreach_set('material_index',np.ascontiguousarray(slots,dtype=np.int32))


def lettering(points,kind):
    uv=points[:,6:8].copy()
    x,y=100*points[:,:2].T
    thermal=(x>0.)
    across=x-np.where(thermal,17.,-17.)
    up=y+61.
    strip=kind==18
    uv[strip,0]=(.5*(1.-(across+15.)/30.)+.5*thermal)[strip]
    uv[strip,1]=(.759765+.240235*(up+22.5)/7.2)[strip]
    note=kind==21
    uv[note,0]=.80078125*((uv[note,0]+3.)/56.+.5)
    uv[note,1]=.439453+.32*((uv[note,1]+7.)/-11.2+.5)
    stickers=kind==35
    uv[stickers]=uv[stickers]*(.08203125,-.08203125)+(0.,.328125)
    ring=kind==36
    uv[ring,0]=(.25+np.arctan2(up,across)/(2*np.pi))[ring]
    distance=np.hypot(across,up)
    uv[ring,1]=(np.where(thermal,.333984,.386719)+.05078*np.clip((distance-12.1)/1.6,0.,1.))[ring]
    return uv


def survey_material(code,coat):
    rgb,rough,metal,*power=coat
    label={16:'Optical',17:'Thermal',18:'Instrument name',21:'Mission plate',23:'Vacuum blanket',
           30:'Collector',35:'Sticker',36:'Aperture',38:'Amber telltale',39:'Cool telltale'}
    base=colour(rgb)
    g=Graph('Survey %02d · '%code+label.get(code,'Panel'),base,rough,metal)
    paint=base
    if code in (18,21,35,36):
        ink=g.texture(MODELS/'labels.png',g.uv('Instrument plate'))
        paint=g.mix(paint,(.84,.77,.69) if code in (18,36) else (.006,.009,.016),ink)
    p=g.node('TexCoord').outputs['Object']
    if code in (16,17):
        # Concentric shells behind the actual curved window.
        x,_,z=g.separate(p)
        dx=g.math('ADD',x,.17 if code==16 else -.17)
        dz=g.math('ADD',z,.61)
        d=g.math('SQRT',g.math('ADD',g.math('MULTIPLY',dx,dx),g.math('MULTIPLY',dz,dz)))
        paint=g.mix((.003,.008,.014),base,g.math('GREATER_THAN',d,.038))
        lip=g.math('ABSOLUTE',g.math('SUBTRACT',d,.0544))
        paint=g.mix(paint,(.083,.143,.18),g.math('LESS_THAN',lip,.0011))
        g.set('Thin Film IOR',1.32)
        g.set('Thin Film Thickness',g.math('MULTIPLY',d,6370))
    elif not power:
        mark=g.noise(p,36 if code==23 else 173,3,.67,'Crumpled foil' if code==23 else 'Salt')
        cells=g.node('TexVoronoi','Condensation')
        g.link(p,cells.inputs['Vector'])
        g.link(65,cells.inputs['Scale'])
        bead=g.math('MAXIMUM',g.math('SUBTRACT',.18,cells.outputs['Distance']),0)
        g.set('Normal',g.bump(mark,.0013 if code==23 else .00028,.28))
        g.set('Coat Normal',g.bump(bead,.005,.93))
    if power: g.illuminate(base,power[0])
    occlusion=g.node('Attribute','Joint shade',attribute_name='Openness').outputs['Fac']
    g.set('Base Color',g.mix(paint,occlusion,.71,'MULTIPLY'))
    g.set('Coat Weight',.75 if code in (16,17) else .42)
    g.set('Coat Roughness',min(rough,.19))
    return g.finish()


def survey():
    materials={}
    for mesh,_,p,faces,manifest in models('survey'):
        def finish(code):
            if code not in materials:
                materials[code]=survey_material(code,manifest['coats'][str(code)])
            return materials[code]
        ids=np.floor(p[:,9]+.001).astype(int)
        layer(mesh,'Instrument plate',lettering(p,ids),faces)
        scalar(mesh,'Openness',np.clip(p[:,8],0.,1.))
        assign(mesh,faces,ids,finish)
        yield mesh
