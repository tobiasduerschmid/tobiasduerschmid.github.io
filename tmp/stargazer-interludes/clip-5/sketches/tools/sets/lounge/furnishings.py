"""Place the full native sets under their original handles. All units are metres."""
import bpy
import numpy as np
from coordinates import FILES, xyz
from curves import trace
from ship_finish import dress_fittings


def furnishing(scene):
    """Append the instrument walls and retain three chair parts for instancing."""
    with bpy.data.libraries.load(str(FILES/'lounge/Cabin.blend'), link=False) as (src, dest):
        dest.collections = [name for name in src.collections if name[:2].isdigit() and int(name[:2]) >= 10]
    for group in dest.collections:
        scene.collection.children.link(group)
        for obj in group.objects:
            if 'stage_id' in obj:
                del obj['stage_id']
    dress_fittings(scene.collection.children)
    chairs = bpy.data.collections.new('16 • Five places')
    scene.collection.children.link(chairs)
    parts = []
    for name in ('06 • Seat', '12 • Seat pan', '11 • Foot support'):
        group = bpy.data.collections[name]
        scene.collection.children.unlink(group)
        parts.append(group)
    return chairs, parts


def handle(group, name):
    obj = bpy.data.objects.new(name, None)
    obj.empty_display_size = .067
    group.objects.link(obj)
    return obj


def convert(array):
    return array[:, [0, 2, 1]] * (1., -1., 1.)


def chair(furniture, key, height, moves):
    group, parts = furniture
    station = handle(group, key.title()+' • Floor mark')
    rail = handle(group, key.title()+' • Runners')
    rail.parent = station
    if key == 'guest':
        station.location = xyz(moves.guest[:3])
        station.rotation_euler.z = moves.guest[3]
    else:
        actor = moves.actor(key)
        track = convert(actor['station'])
        station.location = track[0]
        station.rotation_euler.z = actor['origin'][0, 3]
        if key == 'captain':
            trace(station, 'location', moves.frames, track)
        elif key == 'sophia':
            trace(rail, 'location', moves.frames, convert(moves.stage['slide']))
    offsets = [(0., .919+height-.647, -.226), (0., height, 0.), (0., 0., 0.)]
    for origin, source in zip(offsets, parts, strict=True):
        pivot, = [obj for obj in source.objects if not obj.parent]
        instance = handle(group, key.title()+' • '+pivot.name)
        instance.parent = rail
        instance.instance_type = 'COLLECTION'
        instance.instance_collection = source
        instance.location = xyz(origin)-pivot.location
    return station


def reflected_ceiling(group, energy):
    """Broad return from the curved ceiling and the star chart above the table."""
    # The native scene has no radiance atlas. Replace its large reflected
    # sources with area emitters. Leave point-light and hair highlights free
    # to move with the actual lamp. All positions are in the cabin frame.
    bounces = (
        ('Chart • underside', (.72, 1.82, .66), (.68, 1.39, -.39), .71, (.73, .82, 1.), 1.24),
        ('Chart • deck', (.73, 1.72, -.02), (.69, 1.27, 1.05), .85, (1., .843, .687), 1.09),
        ('Skylight • reflected stars', (.28, 1.865, -.511), (.912, 1.432, .193), .24, (.36, .54, 1.), .924),
    )
    for name, origin, aim, gain, tint, size in bounces:
        disk = bpy.data.lights.new(name, 'AREA')
        disk.shape, disk.size = 'DISK', size
        disk.color, disk.energy = tint, gain * energy
        obj = bpy.data.objects.new(name, disk)
        group.objects.link(obj)
        obj.location = xyz(origin)
        obj.rotation_euler = (xyz(aim)-obj.location).to_track_quat('-Z','Y').to_euler()
        obj.visible_camera = False


def light(scene, moves):
    """Physical lamp and disks for the first reflected light from the set."""
    specs = moves.lamps
    target = xyz((.695, 1.299, .194))
    areas = {
        'Window sill': (.633, 1.363, -.16),
        'Library rail': (1.371, 1.412, .496),
        'Service rail': (-.042, 1.391, .476)
    }
    group = bpy.data.collections.new('17 • Reflected light')
    scene.collection.children.link(group)
    reflected_ceiling(group, 21.6*specs['ambient'])
    for ceiling in group.objects:
        trace(ceiling.data, 'energy', moves.frames, ceiling.data.energy*moves.stage['ambientGain'])
    scene.view_settings.exposure = .387
    for item in specs['directors']:
        name = item['name']
        if name in areas:
            disk = bpy.data.lights.new(name, 'AREA')
            disk.shape = 'DISK'
            obj = bpy.data.objects.new(name, disk)
            group.objects.link(obj)
            aim = xyz(areas[name])
        else:
            obj = scene.objects[name]
            # Keep the actual housing where the set modeller put it.
            world = obj.matrix_world.copy()
            obj.parent = None
            obj.matrix_world = world
            disk = obj.data
            aim = target
        obj.location = xyz(item['at'])
        obj.rotation_euler = (aim-obj.location).to_track_quat('-Z','Y').to_euler()
        if 'focus' in item:
            aim = xyz(item['focus'])
            obj.rotation_euler = (aim-obj.location).to_track_quat('-Z','Y').to_euler()
        if 'reach' in item:
            disk.use_custom_distance = True
            disk.cutoff_distance = item['reach']
        disk.size = 2.*item['radius']
        disk.energy = item['power'] * (6.11 if name in areas else 6.52)
        rgb = [((item['tint'] >> j) & 255)/255. for j in (16,8,0)]
        disk.color = [v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in rgb]
        disk['Radiant power'] = item['power']
        obj.visible_camera = False
        if name == 'Blue window return':
            trace(disk, 'energy', moves.frames, disk.energy*moves.stage['blueGain'])
    warm = scene.objects['Lamplight'].data
    trace(warm, 'energy', moves.frames, specs['practical']*3.14*moves.stage['lampGain'])
    background = scene.world.node_tree.nodes['Background'].inputs['Strength']
    trace(background, 'default_value', moves.frames, specs['ambient']*moves.stage['ambientGain'])


def glass(scene, moves):
    """The actual glass is in the edit. Optical projections run in the film renderer."""
    vertices = [(x, d, z) for x in (-.226,.226) for d in (-.0044,.0044) for z in (-.12975,.12975)]
    faces = [(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
    mesh = bpy.data.meshes.new('Laminated edge')
    mesh.from_pydata(vertices, [], faces)
    obj = bpy.data.objects.new('Reading glass', mesh)
    scene.collection.objects.link(obj)
    bevel = obj.modifiers.new('Filleted edge', 'BEVEL')
    bevel.width, bevel.segments = .0031, 5
    material = bpy.data.materials.new('Reading glass • low reflection')
    material.use_nodes = True
    node = material.node_tree.nodes.get('Principled BSDF')
    node.inputs['Base Color'].default_value = (.34,.65,.95,1.)
    node.inputs['Roughness'].default_value = .08
    node.inputs['Transmission Weight'].default_value = .96
    node.inputs['IOR'].default_value = 1.28
    mesh.materials.append(material)
    states = [(s['view']=='wide' or s['number']==1, s['number']==5) for s in moves.shots]
    hide = np.array([not visible for visible, _ in states], dtype=float)
    for path in ('hide_render','hide_viewport'):
        trace(obj, path, moves.cuts, hide, hold=True)
    heights = [(.689, -.246, 1.19 if dock else 1.326) for _,dock in states]
    sizing = [(.49,)*3 if dock else (1.,)*3 for _,dock in states]
    trace(obj, 'location', moves.cuts, heights, hold=True)
    trace(obj, 'scale', moves.cuts, sizing, hold=True)
    return obj
