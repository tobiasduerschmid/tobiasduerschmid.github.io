"""The faint band seen through the pressure window from the reading room."""
import bpy
from optics import Graph


def sky_surface():
    g=Graph('Outer arm · Dust and starlight')
    incoming=g.node('NewGeometry','Sightline').outputs['Incoming']
    # Incoming points at the observer. Native Y points out through the glass.
    dot=g.node('VectorMath','Galactic latitude',operation='DOT_PRODUCT')
    g.link(incoming,dot.inputs[0])
    g.link((.448,.115,-.894),dot.inputs[1])
    knots=g.noise(incoming,14.,6,.62,'Distant arm')
    clouds=g.noise(incoming,58.,5,.58,'Dark lane')
    drift=g.math('MULTIPLY',.042,g.math('SUBTRACT',knots,.5))
    width=g.math('ABSOLUTE',g.math('ADD',drift,dot.outputs['Value']))
    stain=g.math('MAXIMUM',0.,g.math('SUBTRACT',.016,width))
    lane=g.math('MULTIPLY',g.math('MULTIPLY',stain,clouds),69.)
    shape=g.math('SUBTRACT',knots,g.math('MULTIPLY',4.12,width))
    d=g.math('SUBTRACT',shape,lane)
    ramp=g.node('ValToRGB','Cold gas and old stars')
    low,high=ramp.color_ramp.elements
    low.color=(.00026,.00046,.0018,1.)
    high.position=.89
    high.color=(.081,.041,.038,1.)
    for level,tone in ((.18,(.001,.003,.012)),(.42,(.007,.016,.043)),(.63,(.033,.024,.055))):
        ramp.color_ramp.elements.new(level).color=(*tone,1.)
    g.link(d,ramp.inputs[0])
    g.radiance(ramp.outputs['Color'])
    return g.finish()


def distant_arm(night):
    if night.objects.get('Outer arm'):
        return
    mesh=bpy.data.meshes.new('Outer arm')
    mesh.from_pydata([(-66,44,-34.5),(66,44,-34.5),(66,44,37.5),(-66,44,37.5)],[],[(0,1,2,3)])
    arm=bpy.data.objects.new('Outer arm',mesh)
    night.objects.link(arm)
    mesh.materials.append(sky_surface())
    # Preserve the original room light and the separate actor-driven star.
    arm.visible_diffuse=arm.visible_glossy=arm.visible_shadow=False
    arm.display_type='WIRE'
