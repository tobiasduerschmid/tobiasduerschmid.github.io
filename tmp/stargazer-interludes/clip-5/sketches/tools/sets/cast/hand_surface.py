"""Editable Cycles nail beds and skin response, limited to the two hands."""
import numpy as np
from cast_seated import DIRECTORY
from cast_source import TONE


def tint(member):
    mesh = member.body.data
    title = 'Hands • Natural nail and skin'
    if mesh.color_attributes.get(title):
        return
    with np.load(DIRECTORY/(member.key+'-palms.npz')) as data:
        u,v,normal,fold = data['nail'].T
        _,_,pad,amount = data['tone'].T/255.
    if len(u)!=len(mesh.vertices):
        raise ValueError('Expected the original MetaHuman body order')
    width = abs(u)**3.86+abs(v)**2.91
    cap = np.clip((1.41-width)*1.54,0.,1.)*np.clip((normal-.27)*3.3,0.,1.)
    edge = cap*np.clip((u-.66-.117*v*v)*4.8,0.,1.)
    flush = .62*pad+.53*fold
    tone = np.array(TONE[member.key])*(1.+flush[:,None]*[.046,-.182,-.18])
    tone += cap[:,None]*[.051,.028,.027]+edge[:,None]*[.13,.122,.107]
    rough = .52-.212*cap
    attr = mesh.color_attributes.new(name=title,type='FLOAT_COLOR',domain='POINT')
    attr.data.foreach_set('color',np.column_stack((tone,rough)).astype('f4').ravel())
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
    pigment.location = (x-264,y+102)
    link(pigment.outputs['Color'],base.inputs['Base Color'])
    link(pigment.outputs['Alpha'],base.inputs['Roughness'])
    texture = nodes.new('ShaderNodeTexNoise')
    texture.location = (x-504,y-222)
    texture.inputs['Scale'].default_value = 1540.
    texture.inputs['Detail'].default_value = 2.
    texture.inputs['Roughness'].default_value = .71
    bump = nodes.new('ShaderNodeBump')
    bump.location = (x-253,y-209)
    bump.inputs['Strength'].default_value = .31
    bump.inputs['Distance'].default_value = .000039
    link(texture.outputs['Fac'],bump.inputs['Height'])
    link(bump.outputs['Normal'],base.inputs['Normal'])
    target = len(mesh.materials)
    mesh.materials.append(material)
    corners = np.empty(len(mesh.loops),dtype='i4')
    mesh.loops.foreach_get('vertex_index',corners)
    fingers = (amount[corners].reshape(-1,3)>.05).any(1)
    index = np.empty(len(mesh.polygons),dtype='i4')
    mesh.polygons.foreach_get('material_index',index)
    index[fingers] = target
    mesh.polygons.foreach_set('material_index',index)
