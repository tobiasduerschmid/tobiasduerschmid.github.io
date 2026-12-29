"""Packed studio finishes for the editable Stargazer.

Use the film's own coating tiles in the same metre scale as ship-skin.
These nodes are for lighting and look development inside Blender. The
game loads its own shader and never ships these copies of the textures.
"""
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[2] / "assets" / "voidbound"


def packed(path, data=False):
    name = path.name
    if name in bpy.data.images:
        return bpy.data.images[name]
    image = bpy.data.images.load(str(path))
    if data:
        image.colorspace_settings.name = "Non-Color"
    image.pack()
    image.filepath = "//textures/" + name
    return image


def node(tree, kind, x, y, label):
    item = tree.nodes.new("ShaderNode" + kind)
    item.location = (x, y)
    item.label = label
    return item


def finish(mat, code):
    tree = mat.node_tree
    shader = tree.nodes["Principled BSDF"]
    connect = tree.links.new
    if code == 5:
        # Individual warm panes with dark mullions in the cabin strips.
        windows = node(tree, "TexBrick", -485, -350, "Cabin glass")
        window_uv = node(tree, "TexCoord", -720, -350, "Pane coordinates")
        connect(window_uv.outputs["UV"], windows.inputs["Vector"])
        windows.offset = 0
        for name, value in (("Color1",(1.,.56,.22,1.)), ("Color2",(.28,.12,.044,1.)),
                            ("Mortar",(.008,.009,.011,1.)), ("Scale",1.),
                            ("Mortar Size",.035), ("Brick Width",.5), ("Row Height",1.)):
            windows.inputs[name].default_value = value
        connect(windows.outputs["Color"], shader.inputs["Emission Color"])
        connect(windows.outputs["Color"], shader.inputs["Base Color"])
        return
    if code in (0,14,18,22):
        stock, span = "plates", 76.
    elif code in (1,4,15,17):
        stock, span = "works", 26./1.07
    elif code in (3,8,9,25):
        stock, span = "bronze", 26./1.43
    elif code in (2,16):
        stock, span = "plates", 26.
    else:
        return
    finish_map = ROOT / "other-astronomers" / "textures"
    coord = node(tree, "TexCoord", -1200, 20, "Ship coordinates")
    size = node(tree, "VectorMath", -990, 20, "Repeat every %.1f metres" % span)
    size.operation = "SCALE"
    size.inputs["Scale"].default_value = 1./span
    connect(coord.outputs["Object"],size.inputs[0])

    def tile(kind,y):
        image = node(tree, "TexImage", -785, y, stock.title()+" · "+kind)
        image.image = packed(finish_map / f"ship-{stock}-{kind}.webp", kind!="colour")
        image.projection = "BOX"
        image.projection_blend = .055
        connect(size.outputs[0], image.inputs["Vector"])
        return image.outputs["Color"]

    coat = node(tree, "MixRGB", -296, 420, "Enamel and wear")
    coat.blend_type = "MULTIPLY"
    coat.inputs[0].default_value = .83
    gain = 2.15 if stock == "works" else 1.52
    coat.inputs[1].default_value = (*[min(1,c*gain) for c in mat.diffuse_color[:3]], 1.)
    connect(tile("colour",420),coat.inputs[2])
    connect(coat.outputs[0],shader.inputs["Base Color"])
    sheen = node(tree, "SeparateColor", -482, 98, "Machining")
    connect(tile("finish",90),sheen.inputs[0])
    ramp = node(tree, "Math", -277, 85, "Roughness")
    ramp.operation = "MULTIPLY_ADD"
    ramp.inputs[1].default_value = .39
    ramp.inputs[2].default_value = max(.13,mat.roughness-.17)
    connect(sheen.outputs[0],ramp.inputs[0])
    connect(ramp.outputs[0],shader.inputs["Roughness"])
    relief = node(tree, "SeparateColor", -480, -232, "Recesses")
    connect(tile("form",-244),relief.inputs[0])
    mould = node(tree, "Bump", -272, -222, "Milled edges")
    mould.inputs["Distance"].default_value = .148
    mould.inputs["Strength"].default_value = .53
    connect(relief.outputs[2],mould.inputs["Height"])
    connect(mould.outputs[0],shader.inputs["Normal"])


def starlight(world):
    # The painting is a single field of view. Use window coordinates so
    # the outer edge of the painting never wraps across the studio shot.
    if world.node_tree is None:
        world.use_nodes = True
    tree = world.node_tree
    sky = ROOT / "retina" / "space.webp"
    field = node(tree, "TexImage", -352, 20, "Deep sky")
    field.image = packed(sky if sky.exists() else ROOT / "space.webp")
    position = node(tree, "TexCoord", -851, 20, "Camera")
    fit = node(tree, "VectorMath", -642, 20, "Frame")
    fit.operation = "MULTIPLY_ADD"
    fit.inputs[1].default_value = (.754, 1., 1.)
    fit.inputs[2].default_value = (.123, 0., 0.)
    tree.links.new(position.outputs["Window"],fit.inputs[0])
    tree.links.new(fit.outputs[0],field.inputs["Vector"])
    background = tree.nodes.get("Background")
    background.inputs["Strength"].default_value = .58
    tree.links.new(field.outputs["Color"], background.inputs["Color"])
