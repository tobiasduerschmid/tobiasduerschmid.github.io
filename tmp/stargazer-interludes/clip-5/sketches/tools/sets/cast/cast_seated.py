"""Optional, reversible seating for Blender cast members. No changes to neutral templates."""
import json
import bpy
import numpy as np
from cast_source import ARCHIVE, IDENTITIES

CONTACT = 'Lounge • Seat and tabletop'
DIRECTORY = ARCHIVE/'seated'


def package(key,directory=DIRECTORY):
    return directory/(IDENTITIES[key]+'.npz')


def set_controls(member,angles):
    for joint,q in angles.items():
        member.rig.pose.bones[joint].rotation_quaternion = q
    bpy.context.view_layer.update()


def correction(piece,indices,displacement):
    if piece.data.shape_keys is None:
        piece.shape_key_add(name='Basis')
    keys = piece.data.shape_keys.key_blocks
    shape = keys.get(CONTACT)
    if shape is None:
        shape = piece.shape_key_add(name=CONTACT,from_mix=False)
    values = np.empty(len(piece.data.vertices)*3,dtype='f4')
    piece.data.vertices.foreach_get('co',values)
    values.reshape(-1,3)[indices] += displacement
    shape.data.foreach_set('co',values)
    shape.value = 1.


def seated(member,enabled=True,*,directory=DIRECTORY):
    """Apply the seated limbs and contact correctives, leaving root placement with the caller.

    Return JSON-compatible marks in the player's coordinates. Apply origin as
    (x,-z,y) to the Blender rig. A False second argument restores standing neutral.
    """
    with np.load(package(member.key,directory)) as packet:
        data = json.loads(str(packet['meta']))
        member.rest_arms(False)
        if enabled:
            set_controls(member,data['bones'])
        else:
            set_controls(member,{name:(1.,0.,0.,0.) for name in data['bones']})
        pieces = [member.body,*member.wardrobe]
        for block in data['contacts']:
            i = block['piece']
            obj = pieces[i]
            if len(obj.data.vertices)!=block['size']:
                raise ValueError('Seated and standing cuts differ for '+obj.name)
            if enabled:
                correction(obj,packet[f'i{i}'],packet[f'd{i}'])
            elif obj.data.shape_keys:
                shape = obj.data.shape_keys.key_blocks.get(CONTACT)
                if shape is not None:
                    shape.value = 0.
    bpy.context.view_layer.update()
    return data['marks']
