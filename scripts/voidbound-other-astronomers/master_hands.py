"""Editable Blender armatures with the same 50 joint slots as builder-arms.mjs."""
import json
from math import pi
from pathlib import Path

import bpy
from mathutils import Vector, Matrix
import numpy as np

from master_files import MODELS
from master_geometry import read_part


def bind_groups(obj, part):
    """Store native deformation groups beside the film's four packed influences."""
    if 'held' not in part.layers:
        return
    names = joint_names()
    groups = [obj.vertex_groups.new(name=name) for name in names]
    weights, bones = part.layers['held'], part.layers['bones']
    points, slots = np.nonzero(weights)
    keys = bones[points, slots].astype(np.int32)*256 + weights[points, slots]
    ordered = np.argsort(keys)
    same, starts = np.unique(keys[ordered], return_index=True)
    for key, ids in zip(same, np.split(points[ordered], starts[1:])):
        joint, value = divmod(int(key), 256)
        groups[joint].add(ids.tolist(), value/255, 'REPLACE')


def skeleton():
    return json.loads((MODELS/'builder.json').read_text())['bones']


def joint_names():
    names = ['body']
    for i, bone in enumerate(skeleton()):
        if i < 3:
            names.append(bone['name']+' half')
        names.append(bone['name'])
    return [name+'.'+side for side in ('R', 'L') for name in names]


def make_arm(edit, side, start):
    names, parents = joint_names(), []
    root = edit.new(names[start])
    root.head, root.tail = (0, 0, 0), (side*.18, 0, -.21)
    which = start
    for i, bone in enumerate(skeleton()):
        base = Vector(bone['at'])
        back, along = map(Vector, bone['axes'][1:])
        for v in (base, back, along):
            v.x *= side
        for length in ((.48, 1.) if i < 3 else (1.,)):
            which += 1
            joint = edit.new(names[which])
            joint.head = base
            joint.tail = base + along*(bone['long']*length)
            joint.align_roll(back)
            joint.parent = root if bone['parent'] < 0 else parents[bone['parent']]
        parents.append(joint)


def armature(objects):
    """Bind the film's right and mirrored left hand. Native pose mode can move either."""
    data = bpy.data.armatures.new('Builder')
    rig = bpy.data.objects.new('Builder rig', data)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.rotation_euler.x = pi/2
    data.display_type = 'STICK'
    bpy.ops.object.mode_set(mode='EDIT')
    make_arm(data.edit_bones, 1, 0)
    make_arm(data.edit_bones, -1, 25)
    bpy.ops.object.mode_set(mode='OBJECT')
    for obj in objects:
        if obj.vertex_groups:
            obj.rotation_euler.x = 0
            obj.parent = rig
            obj.modifiers.new('Six fingers per hand', 'ARMATURE').object = rig


def column_major(values):
    return Matrix(np.asarray(values).reshape(4, 4).T.tolist())


def pose(rig, controls):
    """Translate the runtime skin matrices to local rotations in Blender's bone frame."""
    transforms = {name: column_major(matrix) for name, matrix in zip(joint_names(), controls['joints'], strict=True)}
    rig.matrix_world = Matrix.Rotation(pi/2, 4, 'X') @ column_major(controls['at'])
    for bone in rig.pose.bones:
        rest = bone.bone.matrix_local
        target = transforms[bone.name] @ rest
        parent = {}
        if bone.parent:
            # Each thumb segment is sized in its own bind frame. Bending
            # it inside a scaled parent would stretch it a second time.
            bone.bone.inherit_scale = 'NONE'
            parent_rest = bone.parent.bone.matrix_local
            parent = dict(parent_matrix=transforms[bone.parent.name] @ parent_rest,
                          parent_matrix_local=parent_rest)
        bone.matrix_basis = bone.bone.convert_local_to_pose(target, rest, invert=True, **parent)


def load_models(directory):
    for name in ('recording-swimmer', 'recording-camera'):
        with bpy.data.libraries.load(str(directory/f'{name}.blend')) as (source, selected):
            selected.objects = source.objects
        for obj in selected.objects:
            if obj.type in ('MESH', 'ARMATURE'):
                bpy.context.collection.objects.link(obj)


def grip_scene(cache):
    """Load both editable models in a separate scene with the operator holding the camera."""
    directory = Path(cache)/'blender'
    controls = json.loads((Path(cache)/'operator-pose.json').read_text())
    bpy.ops.wm.read_factory_settings(use_empty=True)
    load_models(directory)
    rig = bpy.context.scene.objects['Builder rig']
    pose(rig, controls)
    bpy.context.view_layer.update()
    verify_grip(cache, controls, rig)


def film_pose(part, controls):
    """Apply the four packed influences independently of Blender's armature."""
    joints = np.asarray(controls['joints']).reshape(-1, 4, 4).transpose(0, 2, 1)
    rest = np.column_stack((part.positions, np.ones(len(part.positions))))
    posed = np.zeros_like(rest)
    for ids, weight in zip(part.layers['bones'].T, part.layers['held'].T):
        posed += np.einsum('ijk,ik->ij', joints[ids], rest) * (weight[:, None]/255.)
    return (posed @ np.asarray(controls['at']).reshape(4, 4))[:, :3]


def native_pose(obj):
    """Read evaluated Blender geometry in the film's Y-up coordinate system."""
    native = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    vertices = native.data.vertices
    xyz = np.empty((len(vertices), 3), np.float32)
    vertices.foreach_get('co', xyz.ravel())
    world = np.column_stack((xyz, np.ones(len(xyz)))) @ np.asarray(native.matrix_world).T
    return world[:, [0, 2, 1]] * (1, 1, -1)


def verify_grip(cache, controls, rig):
    """Catch misplaced joint slots, detached fingers and unit or axis changes at build time."""
    if len(rig.data.bones) != len(controls['joints']):
        raise ValueError('The operator armature and film have different joint counts')
    models = cache/'models'
    index = json.loads((models/'recording-swimmer.json').read_text())
    part = read_part(index['meshes'][0], (models/'recording-swimmer.bin').read_bytes())
    actual = native_pose(bpy.context.scene.objects[part.name])
    largest = np.max(np.linalg.norm(actual-film_pose(part, controls), axis=1))
    # The film and Blender each round a chain of transforms to float32.
    if not np.isfinite(largest) or largest > .00002:
        raise ValueError(f'Blender operator diverged from film pose by {largest:.7f} m')
    grip = json.loads((models/'recording-camera.json').read_text())['source']['handle']
    x, y, z = actual.T
    bones, weights = part.layers['bones'], part.layers['held']
    names = joint_names()
    # A little compression into the soft pads is intentional. Measure only
    # the working part of the grip, excluding the two metal end stops.
    for side, suffix in ((1, 'R'), (-1, 'L')):
        distance = np.hypot(x-side*grip['x_center'], z-grip['depth'])
        for finger in range(6):
            first = names.index(f'finger{finger}0.{suffix}')
            skin = ((bones >= first) & (bones < first+3) & (weights > 12)).any(axis=1)
            radius = distance[skin & (abs(y) < .10)].min(initial=np.inf)
            if abs(radius-grip['radius']) > .12*grip['radius']:
                raise ValueError(f'Finger {finger}.{suffix} misses the grip radius at {radius:.6f} m')
            # A one-sided touch passes the radius check but cannot hold the camera.
            # Require actual skin near the cylinder in the opposing half of its arc.
            sign = 1 if finger in (0, 5) else -1
            seated = skin & (abs(y) < .10) & (distance <= 1.06*grip['radius'])
            if not np.any(seated & (sign*(z-grip['depth']) > .5*grip['radius'])):
                raise ValueError(f'Finger {finger}.{suffix} does not oppose the far side of the grip')
    print(f'Verified both grips and {len(actual):,} posed vertices within {largest*1e6:.1f} µm', flush=True)
