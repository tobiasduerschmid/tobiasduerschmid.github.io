"""Shallow contact ripples and refracted rays to the linked three-dimensional sea."""

import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

from coordinates import UP, matrix, xyz, MATERIALS, triangles
from assemble import group
from currents import control
from linked import put
from optics import Graph, image
from other_shore import ISLAND
from pond import smooth, xyz as point


class Interface(Graph):
    def vector(self,mode,a,b,label=''):
        unit=self.node('VectorMath',label,operation=mode)
        self.link(a,unit.inputs[0])
        self.link(b,unit.inputs[1])
        return unit.outputs['Value' if mode in ('DOT_PRODUCT','DISTANCE') else 'Vector']

    def ripples(self,uv):
        source=next((im for im in bpy.data.images if im.name.startswith('listeners-ripples')),None)
        if source is None:
            source=image(MATERIALS/'listeners-ripples.webp')
            source.pack()
        node=self.node('TexImage','Fine current',image=source)
        self.link(uv,node.inputs[0])
        return self.vector('SUBTRACT',node.outputs['Color'],(.5,.5,.5))

    def turbulent(self,x,y,t):
        mul=lambda a,b:self.math('MULTIPLY',a,b)
        add=lambda a,b:self.math('ADD',a,b)
        def plane(u,v,period,du,dv,origin=0.):
            return point(self,add(add(mul(period,u),mul(du,t)),origin),add(add(mul(period,v),mul(dv,t)),origin),0.)
        curl=self.ripples(plane(x,y,.026,.0013,-.002))
        whirl=self.ripples(self.vector('ADD',plane(y,x,.057,.00079,.0011,.24),self.scale(curl,.18)))
        fine=self.ripples(self.vector('ADD',plane(x,y,.247,-.0031,-.0031),self.scale(whirl,.21)))
        return curl,whirl,fine


def projected_sea(g,run,view,distort):
    """For each taking camera, solve a ray into the physical sky on the far side."""
    visitor=run.key=='19'
    origin=xyz((.18,.64,1.74) if visitor else (.11,.76,1.28))
    target=xyz((.21,2.5,-10.26) if visitor else (.04,1.64,-9.29))
    turn=(target-origin).to_track_quat('-Z','Y').to_matrix()
    portal=g.node('BsdfRayPortal','The world below')
    place=g.node('CombineXYZ','Moving eye over the far sea')
    g.link(place.outputs[0],portal.inputs['Position'])
    rows=[]
    for i in range(3):
        unit=g.node('VectorMath','Window axis '+str(i+1),operation='DOT_PRODUCT')
        g.link(view,unit.inputs[0])
        rows.append(unit)
    direction=point(g,*(row.outputs['Value'] for row in rows))
    g.link(g.vector('ADD',direction,distort),portal.inputs['Direction'])
    g.link((1.07,1.64,2.14),portal.inputs['Color'])
    for frame,world,fov,_,_ in run.script['lenses']:
        eye=UP@matrix(world)
        if visitor:
            zoom=math.tan(math.radians(27.5))/(1.19*math.tan(math.radians(fov*.5)))
            location=origin+ISLAND
        else:
            zoom=math.tan(math.radians(27.))/math.tan(math.radians(.565*fov))
            location=origin+ISLAND+Vector(((eye.translation.x-1.44)*.245,
                                           (eye.translation.y+16.48)*.294,0.))
        transform=turn@Matrix.Diagonal(Vector((-zoom,-zoom,-1.)))@eye.to_3x3().transposed()
        for i,row in enumerate(rows):put(row.inputs[1],frame,transform[i])
        for port,v in zip(place.inputs,location):put(port,frame,v)
    return portal.outputs[0]


def submerged(run,cast,signal):
    """A second refracting boundary behind the actual submerged cutting.

    The film uses two lenses with complementary clipping at the interface.
    In Cycles a single cutting continues underwater. Keep the remote sea behind
    those leaves and roots until the moment the instrument closes.
    """
    rings,segments=20,144
    a,b=np.meshgrid(np.arange(segments+1)*math.tau/segments,np.arange(rings+1)*math.pi/(rings*2))
    r=np.sin(b)*(10.9+.31*np.sin(3*a+2)+.19*np.cos(5*a)+.47*np.sin(2*a)-.21*np.cos(8*a-.49))
    positions=np.column_stack([(1.12*r*np.cos(a)).ravel(),(.89*r*np.sin(a)).ravel(),
                              (1.565-4.9*np.cos(b)).ravel()])
    a=np.arange(len(positions)).reshape(rings+1,segments+1)[:-1,:-1]
    b=a+segments+1
    faces=np.stack((a,b,a+1,b,b+1,a+1),axis=2).reshape(-1,3)
    mesh=triangles('Shallows below the cutting',positions,faces)
    actor=bpy.data.objects.new('Shallows below the cutting',mesh)
    group(cast.scene,'47 · The far shallows').objects.link(actor)
    actor.visible_shadow=False
    for at,hide in [(211.4,True),(211.8,False),(218.8,False),(219.1,True)]:
        actor.hide_render=actor.hide_viewport=hide
        actor.keyframe_insert('hide_render',frame=run.frame(at))
        actor.keyframe_insert('hide_viewport',frame=run.frame(at))
    g=Interface('Below the surface')
    lens=g.node('NewGeometry')
    clock=control(g,'Clock',signal['brineTime'])
    x,y,_=g.separate(lens.outputs['Position'])
    broad,detail,_=g.turbulent(x,y,clock)
    shift=g.vector('ADD',g.scale(broad,.043),g.scale(detail,.019))
    direction=projected_sea(g,run,lens.outputs['Incoming'],shift)
    g.link(direction,g.end.inputs[0])
    mesh.materials.append(g.finish())


def skin(run,signal):
    g=Interface('Brine · reflected and transmitted light',(.005,.016,.046),.08,.012)
    m=g.math
    mul=lambda a,b:m('MULTIPLY',a,b)
    add=lambda a,b:m('ADD',a,b)
    sub=lambda a,b:m('SUBTRACT',a,b)
    node=g.node('NewGeometry','The moving surface')
    t=control(g,'Time in the basin',signal['brineTime'])
    flux=control(g,'Spring',signal.get('flux',.23))
    opening=control(g,'Opening',signal.get('opening',1.))
    memory=control(g,'Memory of the Skeptic',signal.get('remnant',0.))
    shelf=g.node('Attribute','Distance to the shelf',attribute_name='Shelf').outputs['Fac']
    pos=node.outputs['Position']
    x,y,_=g.separate(pos)
    z=mul(-1.,y)
    curl,whirl,grain=g.turbulent(x,z,t)
    cx,cy,_=g.separate(curl)
    wx,wy,_=g.separate(whirl)
    fx,fy,_=g.separate(grain)
    margin=add(shelf,add(mul(.79,cx),add(mul(.24,wx),mul(.12,fy))))
    shore=smooth(g,margin,.02,1.39,'Suspension near the shelf')
    cloud=sub(1.,smooth(g,margin,-.04,1.55,'Luminous edge'))
    fluff=add(add(.41,mul(.71,cy)),add(mul(.76,wy),mul(.48,fx)))
    drift=g.vector('ADD',g.scale(curl,add(.024,mul(.042,cloud))),g.scale(whirl,.019))
    dx,dy,_=g.separate(g.vector('ADD',drift,g.scale(grain,.004)))
    normal=g.vector('ADD',node.outputs['Normal'],point(g,dx,mul(-1.,dy),0.))
    g.set('Normal',normal)
    g.set('Coat Normal',normal)
    g.set('Coat Weight',.72)
    g.set('Coat Roughness',.042)
    g.set('IOR',1.394/1.337)
    g.set('Thin Film Thickness',121.)
    refraction=g.vector('SUBTRACT',normal,(0.,0.,1.))
    n1,n2,_=g.separate(refraction)
    distortion=point(g,mul(.37,n1),0.,mul(-.53,n2))
    sky=projected_sea(g,run,node.outputs['Incoming'],distortion)
    p=point(g,x,z,0.)
    memory_radius=g.vector('DISTANCE',p,(-.72,8.5,0.))
    life=mul(memory,m('EXPONENT',mul(-.14,m('POWER',memory_radius,2.))))
    rings=add(.5,mul(.5,m('COSINE',sub(mul(8.9,memory_radius),mul(2.44,t)))))
    glint=mul(life,add(.072,mul(.169,mul(rings,rings))))
    tint=g.scale((.025,.27,.192),glint)
    bank=g.scale((.075,.128,.175),mul(add(.1,mul(.71,cloud)),add(.32,mul(.69,fluff))))
    cold=g.scale((.041,.079,.166),mul(.5,flux))
    g.illuminate(g.vector('ADD',g.vector('ADD',tint,bank),cold),.71)
    clear=mul(opening,add(.14,mul(.76,shore)))
    if run.key=='19':
        # A transparent lens over the handoff exposes the unbroken cutting
        # and then the living forest just under the refracting surface.
        reveals=[(t,v) for t,v in [(211.9,0.),(213.65,.93),(216.79,.93),
                                    (218.68,0.),(223.68,0.),(224.42,.92)]]
        reveal=control(g,'See through to living water',[[run.frame(t),v] for t,v in reveals])
        thin=g.node('BsdfTransparent','Physical shallows')
        g.link((.65,.91,.88),thin.inputs[0])
        under=g.node('MixShader','The sprig under the surface')
        g.link(mul(opening,reveal),under.inputs[0])
        g.link(g.coat.outputs[0],under.inputs[1])
        g.link(thin.outputs[0],under.inputs[2])
        lower=under.outputs[0]
        clear=mul(clear,sub(1.,reveal))
    else:
        lower=g.coat.outputs[0]
    both=g.node('MixShader','Reflected and transmitted ray')
    g.link(clear,both.inputs[0])
    g.link(lower,both.inputs[1])
    g.link(sky,both.inputs[2])
    g.link(both.outputs[0],g.end.inputs[0])
    return g.finish()
