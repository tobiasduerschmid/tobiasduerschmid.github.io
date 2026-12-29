"""The Skeptic's cutting and its first generations in the new sea."""

import bpy
import numpy as np

from assemble import group
from coordinates import local, surface
from optics import Graph
from pond import smooth


def chlorophyll(meadow=False):
    g=Graph('Growing blades' if meadow else 'The cutting',rough=.47)
    u,v,_=g.separate(g.uv('Surface'))
    m=g.math
    mid=m('ABSOLUTE',m('SUBTRACT',m('MULTIPLY',2.,v),1.))
    along=m('ADD',m('MULTIPLY',215.,u),m('SINE',m('MULTIPLY',37.,u)))
    angle=m('SUBTRACT',along,m('MULTIPLY',9.8,mid))
    rib=m('POWER',m('ADD',.5,m('MULTIPLY',.5,m('SINE',angle))),13.)
    rim=smooth(g,mid,.89,1.,'Translucent margin')
    thin=m('ADD',m('MULTIPLY',.13,rim),m('MULTIPLY',.29,m('EXPONENT',m('MULTIPLY',-62.,mid))))
    vein=m('ADD',m('MULTIPLY',.09,rib),thin)
    tissue=g.attribute('Spectrum')
    if meadow:tissue=g.scale(g.mix(tissue,g.node('ObjectInfo').outputs['Color'],1.,'MULTIPLY'),.29)
    colour=g.mix(tissue,g.scale((.36,.68,.074),vein),1.,'ADD','Veins')
    g.set('Base Color',colour)
    g.illuminate(colour,m('ADD',.088 if meadow else .127,vein))
    g.set('Normal',g.bump(vein,.00042,.46))
    g.set('Transmission Weight',.08)
    g.set('IOR',1.19)
    return g.finish()


def motion(run,body,desc,first,last):
    """The exact blade stroke in film-seagrass in the local coordinates of the leaf."""
    uv=run.read(desc['uv'],2)[:,0]
    rest=np.asarray([v.co[:] for v in body.data.vertices],dtype=np.float32)
    body.shape_key_add(name='Still',from_mix=False)
    keys=np.arange(first,last+.25,.25)
    for i,t in enumerate(keys):
        pose=body.shape_key_add(name=f'{t:.2f}',from_mix=False)
        xyz=rest.copy()
        xyz[:,0]+=uv*uv*(.077*np.sin(7.7*uv-t*1.6)+.089*np.sin(.97*t))
        xyz[:,1]-=.064*uv*np.sin(.81*t+3.43*uv)
        pose.data.foreach_set('co',xyz.ravel())
        for delta,factor in [(-1,0.),(0,1.),(1,0.)]:
            pose.value=factor
            pose.keyframe_insert('value',frame=run.frame(t+.25*delta))


def tender(run,cast):
    collection=group(cast.scene,'42 · A cutting from home')
    root=bpy.data.objects.new('Cutting',None)
    root.empty_display_size=.07
    collection.objects.link(root)
    cast.ids['s.42']=root
    # The renderer clips the upper half at 215.23. The same living sprig
    # continues on the other side until 218.55, here through actual brine.
    run.curves['s.42']['visible']=[[run.start,1],[run.frame(218.55),0]]
    leaves=chlorophyll()
    g=Graph('New roots',(.438,.682,.249),.67)
    g.illuminate((.018,.053,.005))
    roots=g.finish()
    for i,desc in enumerate(run.extras['sprig']):
        name=('Blade' if 'color' in desc else 'Root')+' '+str(i+1).zfill(2)
        mesh=surface(run,name,desc)
        mesh.materials.append(leaves if 'color' in desc else roots)
        part=bpy.data.objects.new(name,mesh)
        collection.objects.link(part)
        part.parent=root
        part.matrix_basis=local(desc['matrix'])
        if 'color' in desc:motion(run,part,desc,202.5,218.55)


def forest(run,cast):
    collection=group(cast.scene,'43 · A billion springs')
    g=Graph('Stems',(.024,.066,.006),.63)
    g.illuminate((.016,.035,.003))
    trunk=g.finish()
    leaf=chlorophyll(True)
    for desc in run.extras['forest']:
        mesh=surface(run,desc['name'],desc)
        a_leaf='colors' in desc
        mesh.materials.append(leaf if a_leaf else trunk)
        colours=run.read(desc['colors'],3) if a_leaf else None
        for i,raw in enumerate(run.read(desc['instances'],16)):
            child=bpy.data.objects.new(('Leaf ' if a_leaf else 'Stem ')+str(i+1).zfill(4),mesh)
            collection.objects.link(child)
            child.matrix_basis=local(raw)
            child.visible_shadow=not a_leaf
            start=223.85
            if a_leaf:
                child.color=(*colours[i],1.)
                current=child.scale.copy()
                x=child.location.x+11.
                begin=start+.011*x
                duration=1.76+.03*x
                for fraction in (0.,.25,.75,1.):
                    growth=fraction**2*(3.-2.*fraction)
                    child.scale=current*(.008+.992*growth)
                    child.keyframe_insert('scale',frame=run.frame(begin+duration*fraction))
            for moment,hidden in [(start-.75,True),(start-.67,False)]:
                child.hide_render=child.hide_viewport=hidden
                child.keyframe_insert('hide_render',frame=run.frame(moment))
                child.keyframe_insert('hide_viewport',frame=run.frame(moment))
        print(desc['name'],len(run.read(desc['instances'],16)),'linked forms')
