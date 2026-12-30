"""The real exterior, 1.6 km along +X. One port still shows a light."""
import sys
import numpy as np
import bpy
from mathutils import Matrix, Vector
from workshop import CLIP, SETS, native, Workshop
from ship_finish import dress_fittings
from shutters import shutters
from optics import Graph
from assemble import group
from coordinates import local
from plating import vessel
sys.path.append(str(SETS/'crossing'))
from surface import palette
from cathedral import cathedral
from night import galaxy


def cabin_frame(shelf,cabin):
    marker=bpy.data.objects.new('Starboard · Lounge in pressure hull',None)
    shelf.objects.link(marker)
    marker.matrix_world=Matrix.Translation(native(cabin['anchor'])) @ local(cabin['frame'])
    return marker


def cabin(shelf,frame,light):
    source=CLIP/'film/blender/lounge/03.blend'
    names=['05 • Window','03 • Portable lamp','04 • Table','06 • Seat']
    with bpy.data.libraries.load(str(source),link=False) as (_,load):
        load.collections=list(names)
    # The recorded light sits 244 mm above the base on shot 75's shelf.
    bulb=frame.matrix_world.inverted() @ native(light['at'])
    origin=next(obj.location.copy() for obj in load.collections[0].objects
                if obj.type=='EMPTY' and obj.parent is None)
    for part in load.collections:
        shelf.children.link(part)
        for obj in list(part.objects):
            if obj.type=='LIGHT':
                bpy.data.objects.remove(obj,do_unlink=True)
            elif obj.parent is None:
                obj.parent=frame
                obj.location=bulb-native((0,.244,0)) if part.name==names[1] else obj.location-origin
    dress_fittings(load.collections)
    glow=bpy.data.materials.get('Window glow')
    if glow:
        glow.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=0.
    # The hull stays dark behind the real chair and table. Only the opal
    # diffuser is bright enough to read as a source through the pressure pane.
    surface=Graph('Lounge · Return',(.011,.021,.038),.73)
    surface.illuminate((.057,.042,.031),.108)
    mesh=bpy.data.meshes.new('Return')
    corners=[(x*2.2,-d,y*1.945) for d in (.106,3.112) for y in (-1,1) for x in (-1,1)]
    faces=[(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5),(4,5,7,6)]
    mesh.from_pydata(corners,[],faces)
    mesh.materials.append(surface.finish())
    lining=bpy.data.objects.new('Warm return',mesh)
    shelf.objects.link(lining)
    lining.parent=frame
    return bulb


def lens_light(shelf,frame,bulb,radius_m,tint,title):
    # Optical response to an emitter well under a pixel in the long shot.
    # The real pressure window and emitter remain visible in the close lens.
    g=Graph('Lens · '+title)
    c=g.node('CameraData','Distance to emitter').outputs['View Distance']
    distant=g.math('GREATER_THAN',c,250.)
    surface=g.node('NewGeometry')
    dot=g.node('VectorMath','Rays to the centre',operation='DOT_PRODUCT')
    g.link(surface.outputs['Incoming'],dot.inputs[0])
    g.link(surface.outputs['Normal'],dot.inputs[1])
    cosine=dot.outputs['Value']
    radius=g.math('SQRT',g.math('MAXIMUM',g.math('SUBTRACT',1.,g.math('MULTIPLY',cosine,cosine)),0.))
    def bell(size,gain):
        return g.math('MULTIPLY',gain,g.math('EXPONENT',g.math('MULTIPLY',size,radius)))
    brightness=g.math('ADD',bell(-19.,48.),bell(-5.7,.96))
    glow=g.math('MULTIPLY',brightness,g.math('MULTIPLY',distant,g.math('GREATER_THAN',cosine,0.)))
    add=g.node('AddShader','Veiling glare')
    source=g.node('Emission')
    g.link(tint,source.inputs[0])
    g.link(glow,source.inputs[1])
    g.link(source.outputs[0],add.inputs[0])
    g.link(g.node('BsdfTransparent').outputs[0],add.inputs[1])
    g.link(add.outputs[0],g.end.inputs['Surface'])
    bpy.ops.mesh.primitive_uv_sphere_add(segments=72,ring_count=40,radius=radius_m)
    halo=bpy.context.object
    for collection in list(halo.users_collection): collection.objects.unlink(halo)
    shelf.objects.link(halo)
    halo.name='Lens · '+title
    halo.data.materials.append(g.finish())
    for face in halo.data.polygons: face.use_smooth=True
    halo.parent=frame
    halo.location=bulb
    halo.visible_shadow=halo.visible_diffuse=halo.visible_glossy=halo.visible_transmission=False
    halo.display_type='WIRE'


def build_hull(scene,take):
    lounge=group(scene,'03 · One occupied room')
    frame=cabin_frame(lounge,take['cabin'])
    lamp=next(spec for spec in take['lamps'] if spec['kind']=='PointLight')
    bulb=cabin(lounge,frame,lamp)
    fittings=Workshop(scene)
    shutters(fittings)
    dress_fittings(fittings.collections.values())
    for collection in fittings.collections.values():
        scene.collection.children.unlink(collection)
        lounge.children.link(collection)
        for part in collection.objects:
            part.parent=frame
    lens_light(lounge,frame,bulb,29.,(1.,.409,.086),'Light from the window')
    exterior=group(scene,'01 · Stargazer')
    bridge=group(scene,'02 · Bridge and hall')
    for mesh in vessel(frame):
        part=bpy.data.objects.new(mesh.name,mesh)
        (exterior if mesh.name=='Hull' else bridge).objects.link(part)
    palette()
    at=np.asarray(native((.733,.124,-.669)),dtype=np.float64)
    middle=at*407000/np.linalg.norm(at)
    cathedral(middle,.18)
    lens_light(bpy.data.collections['09   /   Their star'],None,middle,7420.,(1.,.88,.79),'Solar diffraction')
    # A wide blue return from the Milky Way keeps the lower hull legible.
    sky=bpy.data.lights.new('Light from the sky','SUN')
    sky.color=(.353,.472,.78)
    sky.energy=.626
    sky.angle=1.75
    fill=bpy.data.objects.new('Blue return',sky)
    exterior.objects.link(fill)
    fill.rotation_euler=native((-.38,.094,1.)).to_track_quat('Z','Y').to_euler()
    # Neither the photosphere nor its distant shell should eclipse the
    # co-located parallel source in this long shot.
    for shelf in ('09   /   Their star','10   /   Cathedral','11   /   The night'):
        for obj in bpy.data.collections[shelf].objects: obj.visible_shadow=False


def open_sky(scene):
    for cam in bpy.data.cameras: cam.clip_end=800000
    bpy.context.view_layer.update()
    galaxy(scene.world,scene.camera)
    normal=scene.camera.matrix_world.to_3x3() @ Vector((1.,-.49,-.54)).normalized()
    for node in scene.world.node_tree.nodes:
        if node.type=='VECT_MATH' and node.operation=='DOT_PRODUCT':
            node.inputs[1].default_value=normal
