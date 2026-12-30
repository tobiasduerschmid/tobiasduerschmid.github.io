"""Attach the editable Clip 5 groom to an appended neutral MetaHuman.

Native Blender needs only its bundled Python and NumPy. Head geometry and
groom guides share one rest space, even when loading a posed character.
"""
from pathlib import Path
import json
import bpy
from mathutils import Matrix
import numpy as np
from .binding import bind_axes, follower, attach_surface


ASSETS = Path(__file__).resolve().parents[4] / 'sketches/assets/clip5/groom'
THICK = {'Hairline','Beard','Temple fade','Crest','Parting','Silk','Sweep','Underlayer',
         'Twist','Chignon','Loops','Crown','Ringlets','Waves','Coils','Fade','Twists','Temples',
         'Loose curls'}
COLOURS = {
    'sophia': (.964,.071,.041), 'mara': (.968,.074,.032),
    'malik': (.983,.109,.014),
}


class Packet:
    def __init__(self, key):
        self.data = json.loads((ASSETS/(key+'.json')).read_text())
        self.buffer = (ASSETS/(key+'.bin')).read_bytes()
        if key != self.data['key'] or self.data['live']:
            raise ValueError('Expected full-density groom for '+key)
        self.origin = np.array(self.data['origin'],dtype='f4')

    def points(self, part):
        shape = (part['n'],part['m'],3) if 'm' in part else (part['n'],3)
        packed = np.frombuffer(self.buffer,'<u2',np.prod(shape),part['xyz'])
        return packed.reshape(shape).astype('f4')*self.data['step']+self.origin

    def silver(self, lock):
        if 'grey' in lock:
            n,m = lock['n'],lock['m']
            values = np.frombuffer(self.buffer,'u1',n*m,lock['grey'])
            return values.astype('f4').reshape(n,m)/255

    def faces(self, part):
        idx = np.frombuffer(self.buffer,'<u2',part['count'],part['index'])
        return idx.astype('i4').reshape(-1,3)


def silver_colour(graph, shade, variation):
    """Silver streaks continue across the crest and blend into the dark roots."""
    pigment = graph.nodes.new('ShaderNodeAttribute')
    pigment.attribute_name = 'silver'
    pigment.location = (-890,-185)
    def mix(a,b,driver,x,y):
        node = graph.nodes.new('ShaderNodeMixRGB')
        node.location = (x,y)
        graph.links.new(driver,node.inputs[0])
        for socket,source in zip(node.inputs[1:],(a,b)):
            if isinstance(source,tuple):
                socket.default_value = (*source,1.)
            else:
                graph.links.new(source,socket)
        return node.outputs[0]
    dark = mix((.0009,.0008,.0012),(.0065,.0064,.0074),variation,-660,390)
    silver = mix((.041,.051,.065),(.260,.29,.334),variation,-660,110)
    graph.links.new(mix(dark,silver,pigment.outputs['Fac'],-410,200),shade.inputs['Color'])


def shaft_material(key, colour, *, vellus=False):
    label = ' • Vellus' if vellus else ' • Keratin'
    mat = bpy.data.materials.new(key.title()+label)
    mat.diffuse_color = (*colour,1.)
    mat.use_nodes = True
    graph = mat.node_tree
    graph.nodes.clear()
    shade = graph.nodes.new('ShaderNodeBsdfHairPrincipled')
    shade.model = 'HUANG'
    shade.location = (-158,190)
    output = graph.nodes.new('ShaderNodeOutputMaterial')
    output.location = (135,190)
    graph.links.new(shade.outputs[0],output.inputs['Surface'])
    info = graph.nodes.new('ShaderNodeHairInfo')
    info.location = (-900,400)
    if key=='captain' and not vellus:
        shade.parametrization = 'COLOR'
        silver_colour(graph,shade,info.outputs['Random'])
    else:
        shade.parametrization = 'MELANIN'
        # Fine down is translucent. Its low pigment lets the window
        # light travel through the strand and emerge along the cheek.
        melanin, red, variation = (.128, .246, .519) if vellus else COLOURS[key]
        shade.inputs['Melanin'].default_value = melanin
        shade.inputs['Melanin Redness'].default_value = red
        if 'Random Color' in shade.inputs:
            shade.inputs['Random Color'].default_value = variation
    # The peripheral lamps break into short glints on the outer sweep, while
    # the pilot's tight coils scatter more broadly than the combed waves.
    roughness = .414 if vellus else {
        'sophia': .246, 'mara': .273, 'captain': .258, 'malik': .328
    }[key]
    for prop,value in [('Reflection',.65),('Transmission',.66),('Secondary Reflection',.72),
                       ('Roughness',roughness),('Radial Roughness',.38),('IOR',1.55),('Random Roughness',.19)]:
        if prop in shade.inputs:
            shade.inputs[prop].default_value = value
    if 'Random' in shade.inputs:
        graph.links.new(info.outputs['Random'],shade.inputs['Random'])
    return mat


def finish(key,name,settings):
    rgb,rough,metal,strength = settings
    mat = bpy.data.materials.new(key.title()+' • '+name)
    mat.diffuse_color = (*rgb,1.)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*rgb,1.)
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Roughness'].default_value = rough
    if strength:
        bsdf.inputs['Emission Color'].default_value = (*rgb,1.)
        bsdf.inputs['Emission Strength'].default_value = strength
    if name=='Brilliant':
        bsdf.inputs['Coat Weight'].default_value = .64
        bsdf.inputs['IOR'].default_value = 2.37
    return mat


def twine(points, rng):
    """Secondary hairs follow the authored locks but separate at the tips."""
    n,m = points.shape[:2]
    a = rng.normal(0,.00017,(n,1,3)).astype('f4')
    b = rng.normal(0,.00026,(n,1,3)).astype('f4')
    phase = rng.uniform(0,2*np.pi,(n,1,1)).astype('f4')
    t = np.linspace(0.,1.,m,dtype='f4')[None,:,None]
    # Both hairs follow one follicle. Fade the separation in over 1.8 mm
    # so even a close beard and clipped temple fade stay on the skin.
    gap = np.linalg.norm(points-points[:,:1],axis=2,keepdims=True)
    free = np.minimum(1.,gap/.0018)
    free = free*free*(3.-2.*free)
    companion = points + free*(a + b*np.sin(8.*t+phase)*(.2+.8*t))
    return np.concatenate((points,companion))


def strands(bundle, lock, shaft, rng):
    p = bundle.points(lock)
    grey = bundle.silver(lock)
    if lock['name'] in THICK:
        p = twine(p,rng)
        if grey is not None:
            grey = np.tile(grey,(2,1))
    n,m = p.shape[:2]
    data = bpy.data.hair_curves.new(lock['name'])
    data.add_curves([m]*n)
    data.points.foreach_set('position',p.ravel())
    radius = data.attributes.get('radius') or data.attributes.new('radius','FLOAT','POINT')
    r = np.asarray(lock['radius'],dtype='f4')[None,:]
    r = r*rng.uniform(.92,1.34,(n,1)).astype('f4')
    if 'width' in lock:
        width = np.frombuffer(bundle.buffer,'u1',lock['n'],lock['width']).astype('f4')/128.
        # A twined companion shares its parent's taper and diameter.
        r *= np.tile(width,n//lock['n'])[:,None]
    radius.data.foreach_set('value',r.ravel())
    if grey is not None:
        data.attributes.new('silver','FLOAT','POINT').data.foreach_set('value',grey.ravel())
    data.materials.append(shaft)
    return data


def metalwork(bundle, part, material):
    mesh = bpy.data.meshes.new(part['name'])
    p,t = bundle.points(part),bundle.faces(part)
    mesh.vertices.add(len(p))
    mesh.vertices.foreach_set('co',p.ravel())
    mesh.loops.add(t.size)
    mesh.loops.foreach_set('vertex_index',t.ravel())
    mesh.polygons.add(len(t))
    mesh.polygons.foreach_set('loop_start',np.arange(0,t.size,3,dtype='i4'))
    mesh.polygons.foreach_set('use_smooth',np.full(len(t),part['smooth'],dtype=bool))
    mesh.update(calc_edges=True)
    mesh.materials.append(material)
    return mesh


def attach(member):
    """Return the groom collection. The head rest matrix includes the bone tail."""
    key = member.key
    bundle = Packet(key)
    label = key.title()+' • Groom'
    group = bpy.data.collections.new(label)
    member.group.children.link(group)
    group['keyColor'] = bundle.data['keyColor']
    group['member'] = key
    bone = member.rig.data.bones['head']
    rest = bone.matrix_local @ Matrix.Translation((0,bone.length,0))
    face = np.empty((len(member.head.data.vertices),3),dtype='f4')
    member.head.data.vertices.foreach_get('co',face.ravel())
    axes = bind_axes(member.head.data)
    attachment = follower(member.head,orient=True)

    def link(data,record):
        obj = bpy.data.objects.new(data.name,data)
        group.objects.link(obj)
        obj.parent = member.rig
        obj.parent_type = 'BONE'
        obj.parent_bone = 'head'
        obj.matrix_parent_inverse = rest.inverted()
        obj['part'] = 'Groom'
        attach_surface(obj,attachment,record,bundle,face,axes)
    materials = {}
    coatings = bundle.data['finishes']
    coatings['Hair'] = [bundle.data['keyColor'],.675,.0,.0]
    for part in bundle.data['hardware']:
        name = part['finish']
        if name not in materials:
            materials[name] = finish(key,name,coatings[name])
        link(metalwork(bundle,part,materials[name]),part)
    rng = np.random.default_rng(7285)
    shaft = shaft_material(key,bundle.data['keyColor'])
    for lock in bundle.data['locks']:
        surface = shaft
        if lock['name'] == 'Vellus':
            surface = shaft_material(key, bundle.data['keyColor'], vellus=True)
        link(strands(bundle, lock, surface, rng), lock)
    return group
