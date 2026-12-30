"""Native, articulated skin relief for the eight expression channels.

Store signed distances to each crease, never a flattened image of the face.
A sub-millimetre crease may lie between two forehead vertices. Interpolate
its distance first, then evaluate its full profile in the material.
"""
import bpy
import numpy as np

from coordinates import paint
from portrait_uv import smooth


DEPTH = {'sophia': .68, 'mara': .78, 'malik': .86, 'captain': 1.16}
REGIONS = ('folds', 'furrow', 'forehead', 'crow')


def bind(member, packet):
    """Replicate film-crew-folds.mjs in millimetres on this specific actor."""
    head = member.head
    for region in REGIONS:
        for side in ('L', 'R'):
            name = region+side
            head[name] = 0.
            head.id_properties_ui(name).update(min=0., max=1., description='Skin contraction, '+name)
    p = packet[0]['head_v']*1000.
    jaw, nose, lip = p[[16958, 17088, 2883]]
    eye = packet[4][1]
    scale = 30./max(20., abs(eye[0]-jaw[0]))
    horizontal = (p[:, 0]-jaw[0])*scale
    vertical = (p[:, 2]-eye[2])*scale
    visible = smooth(-34., -4., eye[1]-p[:, 1])
    drift = .36*np.sin(.17*horizontal+.21*vertical)
    x, y = abs(horizontal)+drift, vertical+drift
    u = np.clip((nose[2]-p[:, 2])/max(10., nose[2]-lip[2]), -.12, 1.42)
    wing = x-13.4-u*(19.4-6.3*u)
    stem = x-3.5-.0054*(y-8.)**2
    arch = vertical+.0021*horizontal**2+.75*np.sin(.18*horizontal)+.27*np.sin(.31*horizontal)
    orbital = x-30.
    flank = orbital-13.

    def paths(name, *terms):
        # Signed normalised offsets in [-8, 8]. Beyond this support both
        # the narrow hollow and its broad shoulders have faded to zero.
        paint(head.data, name, np.clip(.5+np.column_stack(terms)/16., 0., 1.))

    paths('Mouth and chin', wing/1.29, (wing-2.7)/.75, (stem-5.4)/.84)
    paths('Brow furrows', (arch-32.3)/.68, (arch-39.1-.8*np.sin(.145*horizontal))/.81,
          (arch-46.8-.022*horizontal)/.67)
    paths('Outer canthus', (y+1.6+.05*flank)/.72, (y+3.3+.44*flank)/.73,
          (y+2.8-.39*flank)/.51)
    paths('Inner canthus', stem/.87, (y+8.8-.009*orbital**2)/.81, .0*x)
    cheek = smooth(-.06, .26, u)*smooth(1.32, .84, u)
    bridge = smooth(1., 12., y)*smooth(33., 18., y)
    forehead = smooth(45., 22., abs(horizontal))
    fan = smooth(-1.9, 3.4, flank)*smooth(17., 9., flank)
    lid = smooth(-13., -5., orbital)*smooth(16., 8., orbital)
    paint(head.data, 'Muscle support', visible[:, None]*np.column_stack([cheek, bridge, forehead]))
    paint(head.data, 'Eye support', np.column_stack([visible*fan, visible*lid, smooth(-4., 4., horizontal)]))


def profile():
    """One shared analytic section, with broad shoulders beside the hollow."""
    tree = bpy.data.node_groups.new('Film · Crease profile', 'ShaderNodeTree')
    for name, direction in (('Distance', 'INPUT'), ('Relief', 'OUTPUT')):
        tree.interface.new_socket(name=name, in_out=direction, socket_type='NodeSocketFloat')
    source = tree.nodes.new('NodeGroupInput')
    source.location = (-1100., 0.)

    def op(x, y, mode, a, b):
        node = tree.nodes.new('ShaderNodeMath')
        node.location = (x, y)
        node.operation = mode
        for item, socket in zip((a, b), node.inputs):
            if isinstance(item, bpy.types.NodeSocket):
                tree.links.new(item, socket)
            else:
                socket.default_value = item
        return node.outputs[0]

    signed = op(-875., 0., 'SUBTRACT', source.outputs[0], .5)
    squared = op(-655., 0., 'MULTIPLY', signed, signed)
    exponent = op(-441., 0., 'MULTIPLY', squared, -256.)
    broad = op(-218., -185., 'MULTIPLY', exponent, .18)
    hollow = op(0., 115., 'POWER', np.e, exponent)
    shoulder = op(0., -185., 'POWER', np.e, broad)
    positive = op(215., 115., 'MULTIPLY', hollow, 1.16)
    negative = op(215., -185., 'MULTIPLY', shoulder, .28)
    relief = op(427., 0., 'SUBTRACT', positive, negative)
    end = tree.nodes.new('NodeGroupOutput')
    end.location = (682., 0.)
    tree.links.new(relief, end.inputs[0])
    return tree


def driven(g, title, obj, path):
    value = g.node('Value', title).outputs[0]
    driver = value.driver_add('default_value').driver
    driver.type = 'AVERAGE'
    control = driver.variables.new()
    control.type = 'SINGLE_PROP'
    target = control.targets[0]
    target.id_type = 'KEY' if isinstance(obj, bpy.types.Key) else 'OBJECT'
    target.id = obj
    target.data_path = path
    return value


def contraction(g, member):
    head = member.head
    section = profile()
    blink = driven(g, 'Blink', head.data.shape_keys, 'key_blocks["blink"].value')

    def plus(a, b):
        return g.math('ADD', a, b)

    def times(a, b):
        return g.math('MULTIPLY', a, b)

    def trio(name):
        return g.separate(g.attribute(name))

    def tracks(name, count=3):
        for distance in trio(name)[:count]:
            node = g.node('Group', name, node_tree=section)
            g.link(distance, node.inputs[0])
            yield node.outputs[0]

    cheek, bridge, forehead = trio('Muscle support')
    corner, lid, left = trio('Eye support')

    def control(region):
        def side(letter):
            name = region+letter
            amount = driven(g, name, head, '["'+name+'"]')
            response = times(amount, plus(1.75, times(-.75, amount)))
            if region == 'crow':
                return g.math('MAXIMUM', response, times(.22, blink))
            return response
        return g.mix(side('R'), side('L'), left, label=region.title())

    a, b, second = tracks('Mouth and chin')
    stem, tear = tracks('Inner canthus', 2)
    cheek_fold = times(control('folds'), times(cheek, plus(a, times(.29, b))))
    glabella = times(control('furrow'), times(bridge, plus(stem, times(.37, second))))
    a, b, c = tracks('Brow furrows')
    brow_arc = plus(plus(times(.72, a), times(.83, b)), times(.41, c))
    brow = times(control('forehead'), times(forehead, brow_arc))
    a, b, c = tracks('Outer canthus')
    fan = plus(plus(times(.76, a), times(.92, b)), times(.49, c))
    eyelid = times(control('crow'), plus(times(corner, fan), times(.56, times(lid, tear))))
    return times(DEPTH[member.key], plus(plus(cheek_fold, glabella), plus(brow, eyelid)))
