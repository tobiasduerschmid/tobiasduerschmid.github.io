"""Editable local origins and placement marks for the shared film lens."""
from pathlib import Path
import sys
import bpy
from mathutils import Matrix, Vector
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from coordinates import columns, DOWN
from blocking import export
from studio import native


def anchor(group, objects, pivot):
    handle = bpy.data.objects.new(group.name.split(' • ')[1], None)
    handle.empty_display_type = 'PLAIN_AXES'
    handle.empty_display_size = .07
    handle.location = pivot
    group.objects.link(handle)
    for obj in objects:
        obj.parent = handle
        obj.location -= pivot
    return handle


def grouping(stage, pivots):
    handles = stage.layout['origins'] = {}
    for i, group in enumerate(stage.collections.values()):
        if group.name not in pivots:
            continue
        pivot = native(pivots[group.name])
        handles[group.name] = list(DOWN @ pivot)
        children = list(group.objects)
        handle = anchor(group, children, pivot)
        handle['stage_id'] = f'0.{i}'
        for j, part in enumerate(stage.layout['groups'][group.name]):
            obj = bpy.data.objects[part]
            mid = sum((Vector(v) for v in obj.bound_box), Vector()) / 8
            obj.data.transform(Matrix.Translation(-mid))
            obj.location += mid
            obj['stage_id'] = f'0.{i}.{j}'
            handles[part] = list(DOWN @ (obj.location+pivot))
        for obj in children:
            if obj.type == 'LIGHT':
                attach_light(stage, handle, obj, group)


def attach_light(stage, handle, obj, group):
    lamp = next(spec for spec in stage.layout['lamps'] if spec['name'] == obj.name)
    index = len(stage.layout['groups'][group.name])
    index += sum(spec.get('group') == group.name for spec in stage.layout['lamps'])
    lamp['group'] = group.name
    obj['stage_id'] = handle['stage_id'] + '.' + str(index)
    obj['watts per unit'] = obj.data.energy/lamp['power']
    obj['source power'] = lamp['power']


def prepare(stage, pivots):
    bpy.context.view_layer.update()
    grouping(stage, pivots)
    bpy.context.view_layer.update()
    stage.scene['study'] = '03'
    for obj in stage.scene.objects:
        if obj.type == 'CAMERA':
            obj['pupil'] = .46
        if 'stage_id' in obj:
            obj['start'] = columns(obj.matrix_basis)
    export(stage.scene)
