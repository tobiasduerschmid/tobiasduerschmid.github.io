"""The sea is a displaced surface over a bounded volume. The mask only changes
how much sun gets through. Fish and sand remain lit in their own positions."""
import bpy
import numpy as np
from mathutils import Vector
from optics import Graph
from coordinates import triangles, layer, xyz, MATERIALS
from caustics import LEVEL, SPAN, mask, waves
from tide import net_faces


def gleam(g, sun):
    """Look up through the surface, broken by long troughs and short capillary waves."""
    geo = g.node('NewGeometry')
    incoming = geo.outputs['Incoming']
    _, _, z = g.separate(incoming)
    up = g.math('MAXIMUM', 0, g.math('MULTIPLY', z, -1))
    normal = g.separate(geo.outputs['Normal'])
    slope = g.math('ADD',normal[0],g.math('MULTIPLY',normal[1],.73))
    tex = MATERIALS/'listeners-ripples.webp'
    uv = g.uv('Wave coordinates')
    large = g.separate(g.texture(tex,g.scale(uv,.35)))[0]
    small = g.separate(g.texture(tex,g.scale(uv,2.4)))[1]
    phase = g.math('ADD',g.math('MULTIPLY',large,.76),g.math('MULTIPLY',small,.24))
    curl = g.math('ADD',phase,g.math('MULTIPLY',slope,.63))
    dot = g.node('VectorMath', 'Solar disc', operation='DOT_PRODUCT')
    g.link(incoming,dot.inputs[0])
    g.link(tuple(-sun),dot.inputs[1])
    align = g.math('MAXIMUM',0,dot.outputs['Value'])
    # Cool rays fill the far distance. Warm light comes through the opening.
    blue = g.mix((.004,.068,.156),(.043,.348,.71),up)
    blue = g.scale(blue,g.math('ADD',.34,g.math('MULTIPLY',curl,1.08)))
    strength = g.math('POWER',align,24)
    sky = g.mix(blue,(.91,.86,.73),g.math('MULTIPLY',curl,strength),'ADD','Warm shallows')
    bright = g.math('ADD',.021,g.math('POWER',align,136))
    broken = g.math('POWER',g.math('MAXIMUM',0,curl),2.5)
    patch = g.math('GREATER_THAN',g.math('ADD',up,g.math('MULTIPLY',curl,.39)),.836)
    glints = g.math('ADD',g.math('MULTIPLY',bright,broken),g.math('MULTIPLY',patch,.071))
    return g.mix(sky,(15.1,12.8,8.21),glints,method='ADD',label='Snell window')


def surface_material(sun):
    g = Graph('Sun window • golden shallows', (.08,.52,.75), rough=.083)
    pattern = g.node('TexImage', 'Light gathered by wave crests', image=mask(sun))
    g.link(g.uv('Wave coordinates'),pattern.inputs[0])
    light = g.mix((.084,.098,.116),pattern.outputs['Color'],1,'ADD')
    through = g.node('BsdfTransparent','Light into the sea')
    g.link(light,through.inputs[0])
    visible = g.node('Emission','Sun and sky')
    g.link(gleam(g,sun),visible.inputs[0])
    layer = g.node('MixShader','Shadow transmission')
    g.link(g.node('LightPath').outputs['Is Shadow Ray'],layer.inputs[0])
    g.link(visible.outputs[0],layer.inputs[1])
    g.link(through.outputs[0],layer.inputs[2])
    g.link(layer.outputs[0],g.end.inputs['Surface'])
    return g.finish()


def free_surface(collection, sun):
    # Resolve each foreground ripple and open into broader swells farther out.
    x = np.r_[np.linspace(-56,-8,32,endpoint=False),np.linspace(-8,8,360,endpoint=False),np.geomspace(8,56,32)]
    x, y = np.meshgrid(x,x+3.)
    h, _, _ = waves(x,y)
    vertices = np.column_stack([x.ravel(), y.ravel(), h.ravel()+LEVEL])
    indices = net_faces(*h.shape)[:,::-1]
    mesh = triangles('Wave field', vertices, indices)
    layer(mesh,'Wave coordinates',vertices[:,:2]/SPAN,indices)
    obj = bpy.data.objects.new('Refracting window • 3.83 m',mesh)
    mesh.materials.append(surface_material(sun))
    collection.objects.link(obj)


def seawater(collection):
    corners = [(x,y,z) for z in [-.50,LEVEL-.032] for x,y in [(-32,-14),(32,-14),(32,44),(-32,44)]]
    polygons = [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    mesh = bpy.data.meshes.new('Lagoon')
    mesh.from_pydata(corners, [], polygons)
    obj = bpy.data.objects.new('Clear water', mesh)
    obj.display_type = 'WIRE'
    # Clear tropical water. Most of the absorption is on the red end of the
    # spectrum. Scattered sunlight is stronger on the shafts themselves.
    g = Graph('Warm current')
    g.tree.nodes.remove(g.coat)
    dark = g.node('VolumeAbsorption', 'Selective absorption')
    g.link((.052,.436,.472), dark.inputs['Color'])
    g.link(.119, dark.inputs['Density'])
    haze = g.node('VolumeScatter', 'Particles')
    g.link((.12,.53,.87), haze.inputs['Color'])
    g.link(.0054, haze.inputs['Density'])
    g.link(.38, haze.inputs['Anisotropy'])
    radiance = g.node('Emission', 'Light returned by the sea')
    g.link((.00036,.0098,.0205), radiance.inputs['Color'])
    combined = g.node('AddShader')
    g.link(dark.outputs[0],combined.inputs[0])
    g.link(haze.outputs[0],combined.inputs[1])
    result = g.node('AddShader')
    g.link(combined.outputs[0],result.inputs[0])
    g.link(radiance.outputs[0],result.inputs[1])
    g.link(result.outputs[0],g.end.inputs['Volume'])
    mesh.materials.append(g.finish())
    collection.objects.link(obj)


def veil():
    g = Graph('Soft shafts of light')
    g.tree.nodes.remove(g.coat)
    x,y,z = g.separate(g.node('TexCoord').outputs['Object'])
    r2 = g.math('ADD',g.math('MULTIPLY',x,x),g.math('MULTIPLY',y,y))
    radius = g.math('MAXIMUM',0,g.math('SUBTRACT',1.,r2))
    strength = g.math('MULTIPLY',g.math('MULTIPLY',radius,radius),
                      g.math('ADD',.58,g.math('MULTIPLY',.64,z)))
    glow = g.node('Emission','Scattered sunlight')
    g.link(g.node('ObjectInfo').outputs['Color'],glow.inputs['Color'])
    g.link(strength,glow.inputs['Strength'])
    g.link(glow.outputs[0],g.end.inputs['Volume'])
    return g.finish()


def shaft(collection, material, sun, origin, radius, value, index):
    ring = np.arange(32)*np.pi/16
    circle = np.column_stack([np.cos(ring),np.sin(ring),np.zeros_like(ring)])
    positions = np.vstack([circle,circle+(0.,0.,1.)])
    faces = [[i, (i+1)%32, (i+1)%32+32, i+32] for i in range(32)]
    faces.extend([list(reversed(range(32))), list(range(32,64))])
    mesh = bpy.data.meshes.new('Light column')
    mesh.from_pydata(positions.tolist(), [], faces)
    obj = bpy.data.objects.new(f'Crepuscular ray {index:02}',mesh)
    obj.display_type = 'WIRE'
    # Keep the beam's coordinates regular for radial falloff. Put its axis
    # along the refracted sun direction with a rotation, followed by scale.
    obj.location = Vector(origin)-sun*(origin[2]+radius+.43)/sun.z
    obj.rotation_euler = sun.to_track_quat('Z','Y').to_euler()
    obj.scale = (radius,radius*.54,(LEVEL+radius+.43)/sun.z)
    colour = (.35,.81,.99) if radius>.44 else (1.07,1.,.72)
    obj.color = (*[c*value for c in colour],1)
    mesh.materials.append(material)
    collection.objects.link(obj)


def light_paths(collection, sun):
    bunches = [(-2.17,-.10,.68,.135),(-1.58,-.16,.16,.635),(-1.28,-.11,.060,.47),
               (-.87,-1.13,.211,.394),(.26,-1.49,.92,.118),(1.76,-3.2,.223,.403),
               (-5.16,-4.72,.65,.12),(3.73,-4.10,.322,.327),(.21,-1.47,.105,.34)]
    shading = veil()
    for i,(x,z,radius,power) in enumerate(bunches):
        shaft(collection,shading,sun,xyz((x,1.22,z)),radius,power,i+1)
