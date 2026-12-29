"""Procedural night environment for Cycles, with real reflections on both faces of the leaf."""

import bpy
from mathutils import Vector
from surface import node


def mix_math(tree, kind, a, b, at):
    operation = node(tree, 'Math', at)
    operation.operation = kind
    for i, value in enumerate((a,b)):
        if isinstance(value, (int,float)):
            operation.inputs[i].default_value = value
        else:
            tree.links.new(value, operation.inputs[i])
    return operation.outputs[0]


def clouds(tree, normal, scale, height):
    spatial = node(tree, 'TexNoise', (-1570,height))
    spatial.inputs['Scale'].default_value = scale
    spatial.inputs['Roughness'].default_value = .659
    spatial.inputs['Detail'].default_value = 7.
    spatial.inputs['Distortion'].default_value = .6
    tree.links.new(normal, spatial.inputs['Vector'])
    return spatial.outputs['Fac']


def disk(tree, normal, galactic_pole):
    direction = node(tree, 'VectorMath', (-1570,430))
    direction.operation = 'DOT_PRODUCT'
    tree.links.new(normal, direction.inputs[0])
    direction.inputs[1].default_value = galactic_pole
    offset = mix_math(tree, 'ABSOLUTE',direction.outputs[1],0.,(-1340,450))
    width = mix_math(tree, 'MULTIPLY',offset,4.4,(-1100,450))
    knots = clouds(tree, normal, 6.7, 95)
    stars = clouds(tree, normal, 53., -385)
    dust = mix_math(tree, 'MULTIPLY',stars,.42,(-1280,-300))
    depth = mix_math(tree, 'ADD',knots,dust,(-1050,-25))
    return mix_math(tree, 'SUBTRACT',depth,width,(-788,130))


def galaxy(world, camera):
    world.use_nodes = True
    tree = world.node_tree
    coords = node(tree, 'TexCoord', (-1830,0))
    frame = camera.matrix_world.to_3x3()
    pole = frame @ Vector((1.,.155,-.337)).normalized()
    factor = disk(tree,coords.outputs['Normal'],pole)
    colors = node(tree, 'ValToRGB', (-527,125))
    darkness, nebula = colors.color_ramp.elements
    darkness.color = (.00031,.00042,.00269,1.)
    nebula.position = .97
    nebula.color = (.429,.19,.18,1.)
    for location, color in [
            (.19,(.00122,.00201,.0124)), (.47,(.009,.0088,.0364)),
            (.71,(.049,.029,.083)), (.854,(.213,.09,.097))]:
        colors.color_ramp.elements.new(location).color = (*color,1.)
    tree.links.new(factor, colors.inputs[0])
    background = next(n for n in tree.nodes if n.type == 'BACKGROUND')
    tree.links.new(colors.outputs[0],background.inputs[0])
    background.inputs[1].default_value = 1.
