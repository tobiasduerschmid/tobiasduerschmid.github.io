"""Glider flight and swimming. Flex the articulated body in object space."""
from articulation import Control, attach
from stagecraft import move, local


def fluke(name,poses,wing=False,school=False):
    c=Control(name)
    phase=c.animate('Phase',poses,lambda p:p['phase'])
    flex=c.animate('Tail stroke',poses,lambda p:p['flex'])
    fold=c.animate('Fold',poses,lambda p:p['fold'])
    if school:
        c.input('Beat offset')
        phase=c.add(phase,c.start.outputs['Beat offset'])
    trail=c.mul(c.y,-1.)
    dx=dy=dz=0.
    if wing or school:
        reach=c.math('MAXIMUM',0.,c.sub(c.math('ABSOLUTE',c.x),.072))
        if school: reach=c.mul(reach,c.number('Pectoral'))
        dx=c.mul(-.86,c.math('SIGN',c.x),fold,reach)
        dy=c.mul(-.52,fold,reach)
        trail=c.sub(trail,dy)
        flutter=c.sin(c.add(c.mul(.37,phase),c.mul(3.,trail)))
        dz=c.mul(reach,c.sub(c.mul(.056,flutter),c.mul(.39,fold)))
    lever=c.soft(-.284,.59,trail)
    flick=c.mul(.076,lever,lever,c.sin(c.sub(phase,c.mul(6.43,trail))))
    pivot=c.mul(.009,c.sin(c.sub(phase,c.mul(2.42,trail))))
    dx=c.add(dx,c.mul(flex,c.add(flick,pivot)))
    return c.finish(c.displace(c.vector(dx,dy,dz)))


def channels(take,index):
    return [dict(f=k['f'],**k['swimmers'][index]) for k in take['view']]


def path(obj,poses):
    last=None
    for pose in poses:
        visible=pose['visible']
        if visible!=last:
            for key in ('hide_render','hide_viewport'):
                setattr(obj,key,not visible)
                obj.keyframe_insert(data_path=key,frame=pose['f'])
            last=visible
        move(obj,pose['f'],local(pose['m']))


def arrange(obj,tree,index,poses):
    control=attach(obj,tree)
    timing=tree.interface.items_tree['Beat offset'].identifier
    getattr(control.properties.inputs,timing).value=5.234*index
    for i,pose in enumerate(poses):
        if i%2 and i!=len(poses)-1: continue
        transform=pose['matrices'][16*index:16*(index+1)]
        move(obj,pose['f'],local(transform))
