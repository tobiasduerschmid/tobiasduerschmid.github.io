"""Light through the tide above the old neighbourhood, for the native set."""
import bpy
import numpy as np
from assemble import group
from coordinates import positions, triangles
from optics import Graph


def late_houses(scene, archive):
    """Instance the city's real ceramic pieces with the dinner lights at dusk."""
    bpy.context.view_layer.update()
    distant=Graph('Twilight in the houses',(.086,.042,.021),.43,.44)
    distant.set('Base Color',distant.attribute('Surface colour'))
    p=distant.node('TexCoord').outputs['Object']
    distant.set('Normal',distant.bump(distant.noise(p,21.4,detail=4),.037))
    rooms=distant.node('ObjectInfo','A separate household').outputs['Random']
    strength=distant.math('MULTIPLY',.36,distant.math('POWER',rooms,4.8))
    distant.illuminate(distant.attribute('Warm panes'),strength)
    windows=distant.finish()
    tower=Graph('Nacre in the evening',(.12,.072,.048),.46,.13)
    at=tower.node('TexCoord').outputs['Object']
    ripples=tower.noise(at,3.74,6,.58)
    tower.set('Normal',tower.bump(ripples,.013))
    tower.illuminate(tower.mix((.23,.044,.007),(1.16,.44,.12),ripples),.87)
    inside=tower.finish()
    shelf=group(scene,'04 · The last suppers')
    for other in archive.objects:
        if other.type!='MESH': continue
        ob=other.copy()
        ob.parent=None
        ob.matrix_world=other.matrix_world
        shelf.objects.link(ob)
        for slot in ob.material_slots:
            if slot.material.name.startswith('House shells'):
                slot.link='OBJECT'
                slot.material=windows
            elif ob.name.startswith('panes-nacre'):
                slot.link='OBJECT'
                slot.material=inside
    scene.collection.children.unlink(archive)


def glimmer():
    g=Graph('Through fathoms of water',(.008,.011,.079),.22,.03)
    p=g.node('NewGeometry','Ray under the surface').outputs['Position']
    r=g.node('VectorMath','Where the star reaches the water',operation='DISTANCE')
    g.link(p,r.inputs[0])
    g.link((-17.,-1.,17.),r.inputs[1])
    falloff=g.math('DIVIDE',1.,g.math('ADD',1.,g.math('MULTIPLY',.00129,
        g.math('MULTIPLY',r.outputs[1],r.outputs[1]))))
    water=g.noise(p,1.62,5,.51,'Wind')
    facet=g.math('POWER',water,6.)
    dim=g.mix((.006,.011,.083),(.281,.122,.342),falloff)
    scatter=g.node('Emission','Violet scattered by the water')
    g.link(g.mix(dim,(.128,.184,.36),facet,'ADD'),scatter.inputs[0])
    scatter.inputs[1].default_value=.48
    through=g.node('BsdfTransparent','Sunlight through the swells')
    g.link(g.mix((.111,.097,.254),(.178,.125,.236),water),through.inputs[0])
    both=g.node('AddShader')
    g.link(scatter.outputs[0],both.inputs[0])
    g.link(through.outputs[0],both.inputs[1])
    g.link(both.outputs[0],g.end.inputs['Surface'])
    return g.finish()


def surface(scene):
    # Swells have two different bearings. Their relative phase lifts and
    # twists the highlights as the observer moves below this stretch of sea.
    n=144
    # Coordinates on the portion of the refracted sky seen from below.
    # Leave clearance behind the spire, and in front of the shell.
    theta,elevation=np.meshgrid(np.linspace(-1.78,.88,n),np.linspace(-.38,1.47,n))
    x=18.+81.*np.cos(elevation)*np.sin(theta)
    y=-16.+81.*np.sin(elevation)
    z=66.-81.*np.cos(elevation)*np.cos(theta)
    x,y,z=x.ravel(),y.ravel(),z.ravel()
    ids=np.arange(n*n).reshape(n,n)
    a=ids[:-1,:-1].flatten()
    faces=np.vstack([np.column_stack([a,a+n,a+n+1]),np.column_stack([a,a+n+1,a+1])])
    def tide(t):
        height=y+.19*np.sin(1.28*x+.41*z+t)+.067*np.cos(1.66*z-1.31*x-t)
        return positions(np.column_stack([x,height,z]))
    mesh=triangles('Wind chop',tide(0.),faces)
    mesh.materials.append(glimmer())
    water=bpy.data.objects.new('The changing surface',mesh)
    group(scene,'05 · Ocean').objects.link(water)
    water.visible_shadow=False
    for name,phase in [('Base',0),('Crest',np.pi),('Crossing',np.pi*.5)]:
        key=water.shape_key_add(name=name,from_mix=False)
        if not phase:continue
        key.data.foreach_set('co',np.ascontiguousarray(tide(phase).ravel(),dtype='f4'))
        key.slider_min=-2.
        key.slider_max=2.
        drive=key.driver_add('value').driver
        drive.type='SCRIPTED'
        t='(frame/24.-474.8)'
        drive.expression=f'sin({t})' if name=='Crossing' else f'.5*(1.-sin({t})-cos({t}))'
