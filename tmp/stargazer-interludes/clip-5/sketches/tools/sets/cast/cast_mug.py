"""Append Mara's independent galley mug at a floor-relative player mark."""
import bpy
from cast_source import ARCHIVE

NAME = 'Mara • Galley mug'
FILE = ARCHIVE/'seated'/'GalleyMug.blend'


def mug(scene, marks, *, filled=True):
    """Return the prop handle. Its child meshes keep the solid wall and drink separate."""
    from ship_finish import dress_fittings
    with bpy.data.libraries.load(str(FILE), link=False) as (_, selection):
        selection.collections = [NAME]
    dress_fittings(selection.collections)
    group, = selection.collections
    scene.collection.children.link(group)
    handle, = [obj for obj in group.objects if obj.type=='EMPTY']
    x,y,z = marks['mug']
    handle.location = (x,-z,y)
    for part in group.objects:
        if part.get('drink'):
            part.hide_render = part.hide_viewport = not filled
    return handle
