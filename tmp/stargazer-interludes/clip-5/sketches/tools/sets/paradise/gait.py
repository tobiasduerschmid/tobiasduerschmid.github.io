"""Glider flight and swimming. Flex the articulated body in object space."""
from articulation import Control, attach
from stagecraft import move, local


def fluke(name,poses,wing=False,school=False,plate=False):
    """Match swim() in film-glider-surface. The trailing axis is Blender -Y."""
    c=Control(name)
    phase=c.animate('Phase',poses,lambda p:p['phase'])
    flex=c.animate('Tail stroke',poses,lambda p:p['flex'])
    fold=c.animate('Fold',poses,lambda p:p['fold'])
    if school:
        c.input('School index')
        index=c.start.outputs['School index']
        rate=c.add(1.,c.mul(.113,c.sin(c.mul(6.8521,index))))
        phase=c.add(c.mul(phase,rate),c.mul(5.234,index))
        phase=c.add(phase,c.mul(.59,c.sin(c.add(c.mul(.258,phase),c.mul(3.13,index)))))
    trail=c.mul(c.y,-1.)
    side=c.math('SIGN',c.x)
    dx=dy=dz=0.
    if wing or school:
        span=c.math('MAXIMUM',0.,c.sub(c.math('ABSOLUTE',c.x),.072))
        if school: span=c.mul(span,c.number('Pectoral'))
        lag=c.sin(c.sub(c.mul(.48,phase),c.mul(3.,span)))
        angle=c.add(c.mul(1.328,fold),c.mul(.042,lag))
        sweep=c.math('MINIMUM',1.46,c.math('MAXIMUM',0.,angle))
        bias=c.sin(c.add(c.mul(.487,phase),c.mul(.93,side),c.mul(-2.7,span),c.mul(-4.32,trail)))
        dx=c.mul(side,c.sub(c.cos(sweep),1.),span)
        dy=c.mul(-.744,c.sin(sweep),span)
        dz=c.mul(span,c.add(c.mul(.087,bias),c.mul(-.322,fold),c.mul(-.088,span,span)))
        trail=c.sub(trail,dy)
    if plate:
        hinge=c.soft(-.35,-.27,c.add(trail,c.mul(4.8,c.z,c.z),c.mul(-.17,c.z)))
        shell=c.sub(1.,c.soft(.027,.070,c.math('ABSOLUTE',c.sub(c.z,.006))))
        breath=c.add(.5,c.mul(.5,c.sin(c.sub(c.mul(.831,phase),1.13))))
        dx=c.mul(side,.0062,hinge,shell,fold,breath,breath)
    lever=c.soft(-.238,.545,trail)
    whip=c.add(phase,c.mul(-6.9,trail),c.mul(-.35,lever))
    flick=c.mul(.102,lever,lever,c.sin(whip))
    pivot=c.mul(.0064,c.sin(c.sub(phase,c.mul(2.42,trail))))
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
    timing=tree.interface.items_tree['School index'].identifier
    getattr(control.properties.inputs,timing).value=index
    for i,pose in enumerate(poses):
        if i%2 and i!=len(poses)-1: continue
        transform=pose['matrices'][16*index:16*(index+1)]
        move(obj,pose['f'],local(transform))
