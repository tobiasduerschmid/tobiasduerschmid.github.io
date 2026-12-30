"""Match the flight model's painted sections, relief and weathered plate stock."""
import numpy as np
from coordinates import MATERIALS, scalar, layer
from optics import Graph
from ship_finish import apply_finish
from plates import models, assign


def opening(g,port,*,liner):
    # Match the film's splayed reveal. The glass sets the true aperture.
    # Without a wider inner return the liner cuts across the table at an angle.
    half_width,half_height=(2.,.84) if liner else (.947,.411)
    x,y,z=g.separate(g.node('TexCoord','Starboard sill',object=port).outputs['Object'])
    def square(axis,limit):
        d=g.math('MAXIMUM',g.math('SUBTRACT',g.math('ABSOLUTE',axis),limit),0.)
        return g.math('MULTIPLY',d,d)
    radius=g.math('ADD',square(x,half_width),square(z,half_height))
    aperture=g.math('LESS_THAN',radius,.205**2)
    front=g.math('LESS_THAN',g.math('ABSOLUTE',y),1.03)
    g.thin(g.math('MULTIPLY',aperture,front))


def swatch(code):
    if code in (0,14,18,22,'plates'):
        return 'plates',(.19,.24,.31),.46,.54
    if code in (3,8,9,25,'bronze'):
        return 'bronze',(.69,.51,.28),.34,.84
    if code in (1,4,15,17,'works','deck'):
        return 'works',(.058,.069,.087) if code==17 else (.182,.206,.255),.48,.53
    if code in (5,'glass'):
        return 'glass',(.013,.022,.038),.16,.10
    if code==2: return 'plates',(.65,.68,.73),.28,.74
    if code==23: return 'insignia',(.010,.013,.020),.9,.0
    if code==24: return 'warning',(.81,.39,.045),.38,.64
    if code==26: return 'plates',(.57,.29,.15),.31,.95
    return 'plates',(.33,.37,.42),.36,.74


def tile(g,texture,channel,color=False):
    path=MATERIALS/f'ship-{texture}-{channel}.webp'
    return g.texture(path,g.uv('Hull panels'),linear=not color)


def stock(code,port):
    texture,paint,rough,metal=swatch(code)
    g=Graph('Hull · '+str(code)+' · '+texture,paint,rough,metal)
    shade=g.node('Attribute','Plate batch',attribute_name='Batch').outputs['Fac']
    if code in (0,14,18,22):
        t=shade if code==22 else {14:.42,18:.22}.get(code,.10)
        paint=g.mix(paint,(.54,.56,.60),t)
    if code==26: paint=g.mix(paint,(.18,.24,.40),shade)
    if code==23: paint=g.mix(paint,(.86,.80,.68),g.math('GREATER_THAN',shade,.50))
    if texture in ('plates','works','bronze'):
        grain=tile(g,texture,'colour',True)
        wear=tile(g,texture,'finish')
        opacity=g.separate(tile(g,texture,'form'))[2]
        relief=g.bump(opacity,.16,.28)
        g.set('Normal',relief)
        roughness=g.math('ADD',rough-.158,g.math('MULTIPLY',g.separate(wear)[0],.36))
        g.set('Roughness',roughness)
        stock=g.mix((.34,.34,.34),g.scale(grain,2.25),1.,'ADD','Pigment and coating')
        paint=g.mix(paint,stock,1.,'MULTIPLY')
        paint=g.mix(paint,opacity,.39,'MULTIPLY','Rivet shadows')
    if code in (5,15): opening(g,port,liner=code==15)
    if code==15: paint=g.scale(paint,.44)
    g.set('Base Color',paint)
    material=g.finish()
    if texture in ('plates','works','bronze'):
        apply_finish(material,(.463,.54,1.0,0))
    return material


def panel_map(p,kinds):
    normal=np.abs(p[:,3:6])
    u=np.where(normal[:,0]>normal[:,1:].max(axis=1),p[:,2],p[:,0])
    v=np.where(normal[:,1]>normal[:,[0,2]].max(axis=1),p[:,2],p[:,1])
    scale=np.full_like(u,1/26.)
    scale[np.isin(kinds,(0,14,18,22))]=1/76.
    scale[np.isin(kinds,(3,8,9,25))]=1.43/26.
    scale[np.isin(kinds,(1,4,15,17))]=1.07/26.
    return np.stack((u*scale,v*scale),axis=1)


def vessel(port):
    coatings={}
    def finish(code):
        if code not in coatings: coatings[code]=stock(code,port)
        return coatings[code]
    for mesh,name,p,faces,_ in models('stargazer'):
        layer(mesh,'Original coordinates',p[:,6:8],faces)
        if name=='Hull':
            kinds=np.floor(p[:,9]+.008).astype(int)
            scalar(mesh,'Batch',np.clip(p[:,9]-kinds,0,1))
            layer(mesh,'Hull panels',panel_map(p,kinds),faces)
            assign(mesh,faces,kinds,finish)
        else:
            layer(mesh,'Hull panels',p[:,6:8],faces)
            mesh.materials.append(finish(name))
        yield mesh
