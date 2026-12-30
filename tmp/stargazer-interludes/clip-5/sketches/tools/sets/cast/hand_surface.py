"""Editable Cycles nail beds and skin response, limited to the two hands."""
import bpy
import numpy as np
from cast_seated import DIRECTORY
from cast_pigment import albedo


def tissue_map(key,tile):
    """Pack the equivalent WebGL height and pigment in a Cycles data image."""
    height,width = tile.shape[:2]
    source = bpy.data.images.new(key+' • Extensors and flexion lines',
                                 width=width,height=height,alpha=True,is_data=True)
    source.alpha_mode = 'CHANNEL_PACKED'
    def ease(t):
        v = np.clip(t,0.,1.)
        return v*v*(3.-2.*v)
    rise,vascular = np.moveaxis(tile.astype('f4')/255.,2,0)
    vascular = 2.*vascular-1.
    veins = ease((-vascular-.012)/.868)
    crease = ease((vascular-.08)/.78)
    skin = (1.-.22*crease)[...,None]*(1.-veins[...,None]*[.27,.14,.01])
    rgba = np.dstack((skin,rise))
    source.pixels.foreach_set(rgba.astype('f4').ravel())
    source.update()
    source.pack()
    return source


def relief_nodes(material,image,shader,pigment,pores):
    """The original body UV tile 1002 has both hands in its upper half."""
    nodes = material.node_tree.nodes
    link = material.node_tree.links.new
    x,y = shader.location
    uv = nodes.new('ShaderNodeUVMap')
    uv.uv_map = 'UVMap'
    uv.location = (x-1360,y+7)
    hands = nodes.new('ShaderNodeVectorMath')
    hands.operation = 'MULTIPLY_ADD'
    hands.label = 'Hands on tile 1002'
    hands.location = (x-1147,y+8)
    hands.inputs[1].default_value = (1.,2.,0.)
    hands.inputs[2].default_value = (-1.,-1.,0.)
    link(uv.outputs[0],hands.inputs[0])
    image_node = nodes.new('ShaderNodeTexImage')
    image_node.image = image
    image_node.location = (x-912,y+108)
    link(hands.outputs[0],image_node.inputs['Vector'])
    colour = nodes.new('ShaderNodeMixRGB')
    colour.blend_type = 'MULTIPLY'
    colour.location = (x-275,y+167)
    colour.label = 'Blood beneath thin skin'
    colour.inputs[0].default_value = 1.
    link(pigment.outputs['Color'],colour.inputs[1])
    link(image_node.outputs['Color'],colour.inputs[2])
    link(colour.outputs[0],shader.inputs['Base Color'])
    relief = nodes.new('ShaderNodeBump')
    relief.location = (x-530,y-143)
    relief.label = 'Knuckles and extensor cords'
    relief.inputs['Distance'].default_value = .004
    relief.inputs['Strength'].default_value = 1.
    link(image_node.outputs['Alpha'],relief.inputs['Height'])
    link(relief.outputs['Normal'],pores.inputs['Normal'])


def tint(member,*,directory=DIRECTORY):
    mesh = member.body.data
    title = 'Hands • Natural nail and skin'
    if mesh.color_attributes.get(title):
        return
    name = member.key+'-palms.npz'
    # A staged gesture can use the installed skin without a new texture bake.
    path = directory/name
    with np.load(path if path.is_file() else DIRECTORY/name) as data:
        u,v,normal,fold = data['nail'].T
        _,_,pad,amount = data['tone'].T/255.
        image = tissue_map(member.key,data['relief']) if 'relief' in data else None
    if len(u)!=len(mesh.vertices):
        raise ValueError('Expected the original MetaHuman body order')
    width = abs(u)**3.86+abs(v)**2.91
    cap = np.clip((1.41-width)*1.54,0.,1.)*np.clip((normal-.27)*3.3,0.,1.)
    edge = cap*np.clip((u-.66-.117*v*v)*4.8,0.,1.)
    flush = .62*pad+.53*fold
    shared = mesh.materials[0].get('Body tissue')
    base = mesh.color_attributes['Base tissue'].data[0].color[:3] if shared else albedo(member.key)
    tone = np.asarray(base)*(1.+flush[:,None]*[.046,-.182,-.18])
    if not shared:
        tone += cap[:,None]*[.051,.028,.027]+edge[:,None]*[.13,.122,.107]
    rough = .52-.212*cap
    attr = mesh.color_attributes.new(name=title,type='FLOAT_COLOR',domain='POINT')
    attr.data.foreach_set('color',np.column_stack((tone,rough)).astype('f4').ravel())
    if shared:
        # The assembled portrait carries pore coordinates over the wrist.
        # Use its continuous shader and preserve the supplied relief tile.
        from body_surface import hands
        hands(member, title, image, amount, cap, np.c_[u, v, normal])
        return
    # The wrist and below use a copy of the existing tissue shader. Its rest
    # coordinates, nail masks and colour attributes stay editable independently.
    material = mesh.materials[0].copy()
    material.name = member.key.capitalize()+' • Fingers and natural nails'
    material.use_nodes = True
    nodes = material.node_tree.nodes
    link = material.node_tree.links.new
    base = next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    x,y = base.location
    pigment = nodes.new('ShaderNodeVertexColor')
    pigment.layer_name = title
    pigment.location = (x-530,y+152)
    link(pigment.outputs['Color'],base.inputs['Base Color'])
    link(pigment.outputs['Alpha'],base.inputs['Roughness'])
    texture = nodes.new('ShaderNodeTexNoise')
    texture.location = (x-912,y-287)
    texture.inputs['Scale'].default_value = 1540.
    texture.inputs['Detail'].default_value = 2.
    texture.inputs['Roughness'].default_value = .71
    bump = nodes.new('ShaderNodeBump')
    bump.location = (x-253,y-209)
    bump.inputs['Strength'].default_value = .31
    bump.inputs['Distance'].default_value = .000039
    link(texture.outputs['Fac'],bump.inputs['Height'])
    link(bump.outputs['Normal'],base.inputs['Normal'])
    if image:
        relief_nodes(material,image,base,pigment,bump)
    target = len(mesh.materials)
    mesh.materials.append(material)
    corners = np.empty(len(mesh.loops),dtype='i4')
    mesh.loops.foreach_get('vertex_index',corners)
    fingers = (amount[corners].reshape(-1,3)>.05).any(1)
    index = np.empty(len(mesh.polygons),dtype='i4')
    mesh.polygons.foreach_get('material_index',index)
    index[fingers] = target
    mesh.polygons.foreach_set('material_index',index)
