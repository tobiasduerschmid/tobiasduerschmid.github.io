"""Editable eyelashes anchored to the moving lid margins.

The root distribution and taper match film-eyelids.mjs at full quality.
Actual skin motion drives the roots. Closing the upper lid also lowers the
tips via the blink control on the same head, with no additional keyframes.
"""
import json
from pathlib import Path
import subprocess

import bpy
from mathutils import Matrix
import numpy as np

from groom.binding import follower
from optics import Graph


def fibres(key, rings, points):
    """Use the same IDs, taper, fan and pivot as the runtime mesh."""
    loops = [np.asarray(r, dtype=int).tolist() for r in rings[:2]]
    positions = {i: points[i].tolist() for row in loops for i in row}
    payload = json.dumps(dict(key=key, rings=loops, points=positions))
    source = Path(__file__).with_suffix('.mjs')
    return json.loads(subprocess.check_output(['node', source], input=payload, text=True))


def bind(curves, name, kind, values, domain='CURVE'):
    field = curves.attributes.get(name) or curves.attributes.new(name, kind, domain)
    channel = 'vector' if kind=='FLOAT_VECTOR' else 'value'
    field.data.foreach_set(channel, np.ascontiguousarray(values, dtype='i4' if kind=='INT' else 'f4').ravel())


def arch_on_blink(head, nodes):
    """Append a driver to the ordinary facial-hair attachment node group."""
    tree = nodes.nodes
    end = next(n for n in tree if n.type == 'GROUP_OUTPUT')
    current = end.inputs[0].links[0].from_socket
    def field(name, kind, x, y):
        prop = tree.new('GeometryNodeInputNamedAttribute')
        prop.data_type = kind
        prop.inputs['Name'].default_value = name
        prop.location = (x, y)
        return prop.outputs['Attribute']

    arc = field('Bind shaft', 'FLOAT_VECTOR', 474, 284)
    hinge = field('Upper roll', 'FLOAT', 474, 76)
    amount = tree.new('ShaderNodeMath')
    amount.operation = 'MULTIPLY'
    amount.location = (709, 67)
    amount.label = 'Eyelash angle at full blink'
    nodes.links.new(hinge, amount.inputs[0])
    motion = amount.inputs[1].driver_add('default_value').driver
    motion.type = 'AVERAGE'
    blink = motion.variables.new()
    blink.type = 'SINGLE_PROP'
    blink.targets[0].id_type = 'KEY'
    blink.targets[0].id = head.data.shape_keys
    blink.targets[0].data_path = 'key_blocks["blink"].value'
    swing = tree.new('ShaderNodeVectorRotate')
    swing.rotation_type = 'X_AXIS'
    swing.location = (936, 254)
    nodes.links.new(arc, swing.inputs['Vector'])
    nodes.links.new(amount.outputs[0], swing.inputs['Angle'])
    delta = tree.new('ShaderNodeVectorMath')
    delta.operation = 'SUBTRACT'
    delta.location = (1171, 317)
    nodes.links.new(swing.outputs['Vector'], delta.inputs[0])
    nodes.links.new(arc, delta.inputs[1])
    position = tree.new('GeometryNodeSetPosition')
    position.location = (1389, 516)
    nodes.links.new(current, position.inputs['Geometry'])
    nodes.links.new(delta.outputs[0], position.inputs['Offset'])
    nodes.links.new(position.outputs[0], end.inputs[0])
    end.location = (1610, 516)


def install_lashes(member, rings, points):
    specs = fibres(member.key, rings, points)
    a, b, weight, thickness, hinge = [
        np.asarray([record[name] for record in specs]) for name in ('a','b','t','thickness','hinge')
    ]
    roots = points[a]*(1.-weight[:, None])+points[b]*weight[:, None]
    arc = np.asarray([record['arc'] for record in specs])
    u = np.linspace(0., 1., arc.shape[1])[None, :]

    curves = bpy.data.hair_curves.new(member.key.title()+' · Lash follicles')
    curves.add_curves([u.size]*len(specs))
    shape = (arc+roots[:, None]).astype('f4', copy=False)
    curves.points.foreach_set('position', shape.ravel())
    bind(curves, 'radius', 'FLOAT', thickness[:, None]*(1.-.97*u), 'POINT')
    bind(curves, 'Bind shaft', 'FLOAT_VECTOR', arc, 'POINT')
    bind(curves, 'Upper roll', 'FLOAT', hinge)
    bind(curves, 'root_rest', 'FLOAT_VECTOR', roots)
    for i, (index, factor) in enumerate(((a, 1.-weight), (b, weight), (a, weight*0.))):
        bind(curves, 'vertex_'+str(i), 'INT', index)
        bind(curves, 'weight_'+str(i), 'FLOAT', factor)
    hair = Graph('Cilia · Keratin', (.006, .003, .002), .51)
    hair.set('Specular IOR Level', .21)
    curves.materials.append(hair.finish())

    obj = bpy.data.objects.new(curves.name, curves)
    member.group.objects.link(obj)
    bone = member.rig.data.bones['head']
    obj.parent = member.rig
    obj.parent_type = 'BONE'
    obj.parent_bone = 'head'
    obj.matrix_parent_inverse = (bone.matrix_local@Matrix.Translation((0., bone.length, 0.))).inverted()
    nodes = follower(member.head)
    arch_on_blink(member.head, nodes)
    obj.modifiers.new('Follow eyelids', 'NODES').node_group = nodes
    return obj
