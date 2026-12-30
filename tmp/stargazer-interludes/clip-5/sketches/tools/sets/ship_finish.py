"""Shared player and Cycles stock for the cabin, last port and receiving bay."""
import json
import re
from math import atan2, tau
import bpy
from mathutils import Vector
from coordinates import ASSETS
from optics import Graph
from port_sky import distant_arm
from port_trim import install as trim

ROOT = ASSETS/'clip5'
SURFACE = 'Stargazer · Finishing marks'
SERVICE = 'Stargazer · Service collar'
# Matched to film-ship-finish.mjs. A single non-colour image is shared by
# every instance, even in a self-contained .blend with packed resources.
PARAMETERS = ('scale', 'polish', 'patina', 'cloth')
LAYERS = {name: tuple(row[k] for k in PARAMETERS)
          for row in json.loads((ROOT/'ship-finishes.json').read_text()) for name in row['stock']}
LAYERS.update({'Table • enamel': (1.47, .32, .87, 0),
               'Opal': (4.21, 0, .24, 0), 'Glass': (4.21, 0, .17, 0)})


class Finish(Graph):
    """One editable material group, retaining the original upstream channels."""

    title = SURFACE
    parameters = PARAMETERS

    def __init__(self):
        self.tree = self.material = bpy.data.node_groups.new(self.title, 'ShaderNodeTree')
        for label, kind in [('Base Color', 'Color'), ('Roughness', 'Float'), ('Normal', 'Vector')]:
            for direction in ('INPUT', 'OUTPUT'):
                self.tree.interface.new_socket(name=label, in_out=direction, socket_type='NodeSocket'+kind)
        for key in self.parameters:
            self.tree.interface.new_socket(name=key.title(), in_out='INPUT', socket_type='NodeSocketFloat')
        self.coat = self.tree.nodes.new('NodeGroupInput')
        self.end = self.tree.nodes.new('NodeGroupOutput')

    def build(self):
        src, dest = self.coat.outputs, self.end.inputs
        def amplitude(a, factor):
            return self.math('MULTIPLY', a, factor)

        def add(a, b):
            return self.math('ADD', a, b)

        p = self.node('TexCoord', 'Local metres').outputs['Object']
        at = self.scale(p, src['Scale'])
        tile = ROOT/'ship-grain.png'
        red, green, blue = self.separate(self.texture(tile, at, box=True))
        wide = self.separate(self.texture(tile, self.scale(at, .237), box=True))[0]
        patina = amplitude(add(add(amplitude(red, .63), amplitude(wide, .37)), -.5), src['Patina'])
        tooth = add(green, -.5)
        cuts = amplitude(blue, add(.26, amplitude(wide, 1.08)))
        # A second fine crossed weave raises only the fabric fibres.
        thread = self.node('TexWave', 'Warp', bands_direction='X')
        self.link(p, thread.inputs['Vector'])
        self.link(356, thread.inputs['Scale'])
        slub = self.node('TexWave', 'Weft', bands_direction='Z')
        self.link(p, slub.inputs['Vector'])
        self.link(461, slub.inputs['Scale'])
        yarn = amplitude(src['Cloth'], add(add(thread.outputs[0], slub.outputs[0]), -1.))
        pigment = add(add(amplitude(patina, .61), amplitude(tooth, .17)), amplitude(yarn, .16))
        tone = self.mix(src['Base Color'], add(1., pigment), 1., 'MULTIPLY', 'Oxide and fibres')
        self.link(tone, dest['Base Color'])
        grain = add(amplitude(patina, .27), amplitude(tooth, .19))
        wear = add(amplitude(cuts, add(.19, amplitude(src['Polish'], -.15))), amplitude(yarn, .071))
        rough = add(src['Roughness'], add(grain, wear))
        self.link(self.math('MINIMUM', .978, self.math('MAXIMUM', .086, rough)), dest['Roughness'])
        height = add(add(amplitude(tooth, .78), patina), add(amplitude(cuts, -1.), amplitude(yarn, .84)))
        self.link(self.bump(height, .00019, 1., src['Normal']), dest['Normal'])
        return self.finish()


class Turned(Finish):
    title = SERVICE
    parameters = ()

    def build(self):
        src, dest = self.coat.outputs, self.end.inputs
        depth, exposed, cuts = self.separate(self.texture(ROOT/'lamp-turning.png', self.uv(SERVICE)))
        glaze = self.mix(src['Base Color'], self.math('SUBTRACT', 1., cuts), 1., 'MULTIPLY')
        brass = self.math('MULTIPLY', .79, exposed)
        self.link(self.mix(glaze, (.598,.321,.116), brass), dest['Base Color'])
        tooth = self.math('SUBTRACT', self.math('MULTIPLY', .093, cuts),
                          self.math('MULTIPLY', .171, exposed))
        rough = self.math('ADD', src['Roughness'], tooth)
        self.link(self.math('MINIMUM', .68, self.math('MAXIMUM', .12, rough)), dest['Roughness'])
        self.link(self.bump(depth, .000947, 1., src['Normal']), dest['Normal'])
        return self.finish()


def collar(shelf):
    for obj in shelf.objects:
        if obj.name.split('.')[0] not in ('Power cell','Crown') or obj.type!='MESH':
            continue
        if obj.data.uv_layers.get(SERVICE):
            continue
        # The mesh origin is at its individual bounding box centre, with the
        # battery base at the parent origin. Unroll each face across its seam.
        mesh = obj.data
        layer = mesh.uv_layers.new(name=SERVICE)
        for face in mesh.polygons:
            first = None
            for index in face.loop_indices:
                x,y,z = mesh.vertices[mesh.loops[index].vertex_index].co
                angle = atan2(-y, x)/tau
                if first is None:
                    first = angle
                u = angle-round(angle-first)
                layer.uv[index].vector = (u, (z+obj.location.z-.244+.25)*2.5)
        # The wall panels use the same stock as the battery. Only the lamp
        # receives this second finish, without duplicating the shared node tree.
        metal = obj.active_material.copy()
        metal.name = 'Blue alloy • '+obj.name
        obj.active_material = metal
        apply_finish(metal, (), Turned)


def apply_finish(material, values, recipe=Finish):
    """Chain behind existing varnish, normal maps and animation without reassigning anything."""
    nodes, links = material.node_tree.nodes, material.node_tree.links
    if nodes.get(recipe.title):
        return
    shader = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not shader:
        return
    group = nodes.new('ShaderNodeGroup')
    group.name = group.label = recipe.title
    group.node_tree = bpy.data.node_groups.get(recipe.title) or recipe().build()
    group.location = shader.location + Vector((-310, -490 if recipe is Finish else -964))
    group.width = 239
    for key, value in zip(recipe.parameters, values, strict=True):
        group.inputs[key.title()].default_value = value
    for key in ('Base Color', 'Roughness', 'Normal'):
        source = shader.inputs[key]
        if source.is_linked:
            links.new(source.links[0].from_socket, group.inputs[key])
        elif key == 'Normal':
            face = nodes.new('ShaderNodeNewGeometry')
            face.location = group.location + Vector((-218, -310))
            links.new(face.outputs[key], group.inputs[key])
        else:
            group.inputs[key].default_value = source.default_value
        links.new(group.outputs[key], source)


def dress_fittings(collections):
    """Only named set materials. Exclude the cast, lights and animated contents."""
    for shelf in collections:
        if shelf.name == '05 • Window':
            trim(shelf)
        if shelf.name == '09 • Outside':
            distant_arm(shelf)
    materials = {slot.material for c in collections for obj in c.objects
                 if obj.type == 'MESH' for slot in obj.material_slots if slot.material}
    for material in materials:
        name = re.sub(r'\.\d{3}$', '', material.name)
        if name in LAYERS and material.node_tree:
            apply_finish(material, LAYERS[name])
    for shelf in collections:
        if shelf.name == '03 • Portable lamp':
            collar(shelf)
