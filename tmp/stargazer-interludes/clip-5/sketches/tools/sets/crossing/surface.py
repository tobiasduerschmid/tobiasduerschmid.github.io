"""Native Cycles materials. Values are scene-linear, including the brassy rim lights."""

import bpy

METALS = {
    'Old bronze': ((.305, .119, .049), .79, .31),
    'Polish': ((.77, .46, .143), .85, .22),
    'Braid': ((.637, .349, .178), .82, .23),
    'Oxide': ((.046, .071, .087), .7, .39),
    'Pearly growth': ((.185, .274, .39), .62, .21),
    'Reinforcement tape': ((.42, .488, .511), .87, .32),
    'Carbon composite': ((.067, .076, .099), .46, .34),
    'Gills': ((.007, .084, .136), .45, .31),
    'Night metal': ((.03, .041, .097), .79, .26),
}
EMISSIVE = {
    'Windows': ((1., .37, .056), 4.4),
    'Work lights': ((1., .71, .29), 12.),
    'Plankton': ((.037, .59, 1.), 2.6),
    'Wings': ((1., .236, .027), 2.5),
    'Star dust': ((.48, .6, .96), 2.5),
    'Far glints': ((1., .45, .143), 4.),
}


def material(title, color, **defaults):
    mat = bpy.data.materials.new(title)
    mat.use_nodes = True
    mat.diffuse_color = (*color, 1)
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = mat.diffuse_color
    for name, val in defaults.items():
        shader.inputs[name.replace('_', ' ')].default_value = val
    return mat, shader


def node(tree, kind, at):
    item = tree.nodes.new('ShaderNode'+kind)
    item.location = at
    return item


def texture(tree, scale):
    noise = node(tree, 'TexNoise', (-950, -350))
    noise.inputs['Scale'].default_value = scale
    noise.inputs['Detail'].default_value = 6.
    noise.inputs['Roughness'].default_value = .61
    coords = node(tree, 'TexCoord', (-1200, -350))
    tree.links.new(coords.outputs['Object'], noise.inputs['Vector'])
    return noise


def bump(mat, shader, frequency, depth):
    tree = mat.node_tree
    grain = texture(tree, frequency)
    rough = node(tree, 'Bump', (-540, -350))
    rough.inputs['Distance'].default_value = depth
    rough.inputs['Strength'].default_value = .45
    tree.links.new(grain.outputs['Fac'], rough.inputs['Height'])
    tree.links.new(rough.outputs['Normal'], shader.inputs['Normal'])


def foil(title, night):
    mat, shader = material(title, night, Metallic=.89, Roughness=.225,
                           Transmission_Weight=.017, IOR=1.61, Coat_Weight=.2, Coat_Roughness=.22)
    tree = mat.node_tree
    face = node(tree, 'NewGeometry', (-1140, 380))
    color = node(tree, 'MixRGB', (-740, 330))
    color.inputs[1].default_value = (*night, 1.)
    color.inputs[2].default_value = (.96, .515, .136, 1.)
    tree.links.new(face.outputs['Backfacing'], color.inputs[0])
    tree.links.new(color.outputs[0], shader.inputs['Base Color'])
    tree.links.new(color.outputs[0], shader.inputs['Emission Color'])
    levels = node(tree, 'Math', (-448, 685))
    levels.operation = 'MULTIPLY'
    levels.inputs[1].default_value = .23
    crumple = texture(tree, .028)
    crumple.location = (-805,840)
    tree.links.new(crumple.outputs['Fac'], levels.inputs[0])
    tree.links.new(levels.outputs[0], shader.inputs['Emission Strength'])
    # Roll boundaries are overlaid on the irregular, finer creases.
    grain=texture(tree,.047)
    ridges=node(tree,'TexWave',(-935,-551))
    ridges.inputs['Scale'].default_value=.036
    ridges.inputs['Distortion'].default_value=1.74
    ridges.inputs['Detail Scale'].default_value=.032
    space=node(tree,'TexCoord',(-1290,-552))
    tree.links.new(space.outputs['Object'],ridges.inputs['Vector'])
    folds=node(tree,'Math',(-608,-285))
    folds.operation='MULTIPLY_ADD'
    tree.links.new(ridges.outputs['Fac'],folds.inputs[0])
    folds.inputs[1].default_value=.12
    tree.links.new(grain.outputs['Fac'],folds.inputs[2])
    bump_map=node(tree,'Bump',(-413,-296))
    bump_map.inputs['Distance'].default_value=.32
    bump_map.inputs['Strength'].default_value=.61
    tree.links.new(folds.outputs[0],bump_map.inputs['Height'])
    tree.links.new(bump_map.outputs['Normal'],shader.inputs['Normal'])


def palette():
    for name, (color, metal, rough) in METALS.items():
        mat, shader = material(name, color, Metallic=metal, Roughness=rough, Coat_Weight=.24)
        bump(mat, shader, 16., .012)
        glow = {'Polish': .45, 'Braid': .19, 'Old bronze': .093, 'Gills': .34}.get(name, .03)
        shader.inputs['Emission Color'].default_value = (*color, 1.)
        shader.inputs['Emission Strength'].default_value = glow
    for name, (color, power) in EMISSIVE.items():
        material(name, color, Emission_Color=(*color, 1.), Emission_Strength=power)
    foil('Deposited aluminium', (.287, .252, .218))
    foil('Splice foil', (.411, .343, .294))
    sea, shader = material('Sea glass', (.48, .75, .94), Roughness=.052, IOR=1.345,
                           Transmission_Weight=.95, Coat_Weight=.31,
                           Emission_Color=(.012, .101, .314, 1.), Emission_Strength=.143)
    bump(sea, shader, 1.8, .0032)
    material('Ocean panes', (.57, .71, .93), Roughness=.05, IOR=1.365, Transmission_Weight=.92)
