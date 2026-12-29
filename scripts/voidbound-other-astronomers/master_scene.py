"""Present editable parts under studio lights without changing film coordinates."""
from math import pi, ceil, sqrt

import bpy
from mathutils import Vector

from master_hands import armature
from master_instances import place


def show(family, name):
    if family == 'builder':
        return name == 'near2'
    if family == 'deep-eye':
        return name in ('core', 'cage', 'dish', 'glass')
    if family in ('reef-city', 'reef-life', 'reef-road'):
        return name.endswith('-0') or name == 'links'
    if family == 'building-girder':
        return name == 'metal'
    if family == 'glass-plate':
        return name == 'plate'
    if family == 'listeners-fan':
        return not name.endswith('-light') and name not in ('ray', 'drop', 'pits')
    if family in ('launch-cradle', 'vessel'):
        return name != 'light'
    if family == 'lantern-outside':
        return not name.startswith('rings-')
    if family == 'deep-works':
        return not name.endswith('0')
    return True


def assemble(family, source, objects):
    for obj in objects:
        key = obj['filmPart']
        obj.rotation_euler.x = pi/2
        if family == 'glass-world':
            if key == 'furnace':
                obj.rotation_euler.z = pi/6
            if key in ('furnace', 'burner', 'combs'):
                obj.location.x = -4.3
            if key == 'harp':
                obj.location.x = 4.8
        if family == 'glass-grown' and key != 'rack':
            obj.location = (-.84 if key == 'stand' else .84, -.5, -1.12)
        if family in ('ship', 'ship-pod'):
            part = source['meshes'][int(key)]
            obj.scale = (part['half'],)*3
            x, y, z = part['middle']
            obj.location = (x,-z,y)
            if family == 'ship-pod':
                obj.rotation_euler.x = 0
                obj.location = (x,y,z)
        if not show(family, key):
            obj.hide_set(True)
            obj.hide_render = True
    if family in ('builder', 'builder-band', 'recording-swimmer', 'suit'):
        armature(objects)
    place(family, source)
    if family in ('reef-life', 'reef-city', 'reef-road', 'tide-things', 'deep-works'):
        lay_out([obj for obj in objects if not obj.hide_render])


def lay_out(objects):
    """Parts that occupy the same origin in the archive can be edited side by side."""
    bpy.context.view_layer.update()
    columns = int(ceil(sqrt(len(objects))))
    for i, obj in enumerate(objects):
        extent = max(obj.dimensions)
        obj.scale = (1/extent,)*3
        midpoint = sum((Vector(corner) for corner in obj.bound_box), Vector())/8
        center = Vector((1.22*(i % columns), 0, -1.22*(i//columns)))
        obj.location = center - obj.rotation_euler.to_matrix() @ midpoint/extent


def view_from(family):
    if family == 'camera-operator':
        return Vector((-.16, 1., -.018))
    if family in ('recording-swimmer', 'builder', 'suit'):
        return Vector((.13, .42, .99))
    if family == 'recording-camera':
        return Vector((-.23, 1., .21))
    if family in ('glass-bench', 'glass-grown', 'glass-world'):
        return Vector((.3, -.94, .27))
    if family == 'listeners-fan':
        return Vector((.16, -.97, .16))
    if family == 'launch-cradle':
        return Vector((.27, -.86, .58))
    if family == 'builder-band':
        return Vector((.3, 1, .88))
    if family in ('reef-life', 'reef-city', 'reef-road', 'tide-things', 'deep-works'):
        return Vector((0, -1, .19))
    if family in ('ship', 'ship-pod'):
        return Vector((.52, -.91, .31))
    if family == 'lantern-inside':
        return Vector((0, -.95, .08))
    return Vector((.48, .97, .31))


def rig_object(data, center, offset, collection=None):
    obj = bpy.data.objects.new(data.name, data)
    if collection is None:
        collection = bpy.context.collection
    collection.objects.link(obj)
    obj.location = center+offset
    obj.rotation_euler = (-offset).to_track_quat('-Z', 'Y').to_euler()
    return obj


def studio(family, points):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 128
    scene.cycles.max_bounces = 12
    scene.render.resolution_x, scene.render.resolution_y = 2048, 1536
    scene.world = bpy.data.worlds.new('Twilight')
    scene.world.color = (.0028, .008, .022)
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = *scene.world.color, 1.
    low = Vector(map(min, zip(*points)))
    high = Vector(map(max, zip(*points)))
    center = (low+high)/2
    diameter = (high-low).length
    data = bpy.data.cameras.new('Inspection')
    data.clip_start, data.clip_end = diameter*.001, diameter*20
    data.type = 'ORTHO'
    camera = rig_object(data, center, view_from(family).normalized()*diameter*1.6)
    orient = camera.rotation_euler.to_quaternion()
    projected = [orient.inverted() @ (corner-center) for corner in points]
    data.ortho_scale = max(max(abs(p.x), abs(p.y)*4/3) for p in projected)*2.18
    scene.camera = camera
    softboxes(center, diameter, orient, family == 'camera-operator')
    if family == 'camera-operator':
        operator_accents(center, diameter, orient)
    frame_viewports(center, diameter, orient)


def operator_accents(center, d, orient):
    """Switch off this collection for the cooler take of the operator."""
    group = bpy.data.collections.new('Bench rim and lens strip')
    bpy.context.scene.collection.children.link(group)
    for name, target, offset, tint, power, width, height in [
            ('Bench rim', center, (.49,.64,-.39), (1.,.50,.126), 26.,.16,.58),
            ('Objective strip', Vector((0,.03,0)), (-.61,-.16,.68), (.42,.72,1.), 2.,.025,.38)]:
        light = bpy.data.lights.new(name, 'AREA')
        light.shape = 'RECTANGLE'
        light.color, light.energy = tint, d*d*power
        light.size, light.size_y = d*width, d*height
        rig_object(light, target, orient @ Vector(offset)*d, collection=group)


def softboxes(center, d, orient, off_axis):
    for name, offset, color, power in [
            ('Amber key', (-.56,.65,.83), (1.,.71,.44), 22),
            ('Water fill', (.86,.32,.34), (.23,.58,1.), 12),
            ('Cyan edge', (.03,.68,-.52), (.40,.87,1.), 25)]:
        light = bpy.data.lights.new(name, 'AREA')
        light.energy = d*d*power
        light.shape = 'RECTANGLE'
        light.size, light.size_y = .31*d, .73*d
        if off_axis and name == 'Cyan edge':
            offset = (-.52,.66,-.45)
            light.energy *= .59
            light.size *= .6
        light.color = color
        rig_object(light, center, orient @ Vector(offset)*d)


def frame_viewports(center, diameter, orientation):
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type != 'VIEW_3D':
                continue
            space = area.spaces.active
            space.clip_end = max(1000, diameter*20)
            space.overlay.show_overlays = False
            space.shading.color_type = 'MATERIAL'
            region = space.region_3d
            region.view_rotation, region.view_location = orientation, center
            region.view_distance = 1.35*diameter


def stage(family, source):
    objects = list(bpy.context.scene.objects)
    assemble(family, source, objects)
    bpy.context.view_layer.update()
    points = [obj.matrix_world @ Vector(corner) for obj in bpy.context.scene.objects
              if obj.type == 'MESH' and not obj.hide_render for corner in obj.bound_box]
    # Keep long support cables, ice fields and ground planes out of the framing calculation.
    bounds = {
        'builder-band': ((.418,.572,-.427), (.556,.663,-.306)),
        'deep-ice': ((-9.5, -3, -13.2), (9.5, 3, 3.4)),
        'glass-bench': ((-1.25, -.6, -.74), (1.25, .9, .74)),
        'launch-cradle': ((-51, -25, -83), (51, 25, 14)),
        'lantern-outside': ((-13, -3, -11), (13, 3, 9)),
        'listeners-fan': ((-11, -2, -3.2), (11, 0, 13.2)),
    }
    if family in bounds:
        points = [Vector(point) for point in bounds[family]]
    studio(family, points)
