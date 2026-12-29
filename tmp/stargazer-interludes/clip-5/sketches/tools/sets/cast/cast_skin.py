"""Keep the FBX positions, point order, split normals, UV corners and skin clusters."""
from dataclasses import dataclass
import bpy
import numpy as np
from scipy.sparse import csr_matrix
from cast_source import TONE

HEAD_SLOTS = ('Skin','Teeth','Saliva','Left eye','Right eye','Eye shell','Lashes','Eye edge','Cartilage')


def placeholder(name,slot,rgb,rough=.57):
    mat = bpy.data.materials.new(name+' · '+slot)
    mat.diffuse_color = (*rgb,1.)
    mat.roughness = rough
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*rgb,1.)
    bsdf.inputs['Roughness'].default_value = rough
    mat['crew_slot'] = slot
    return mat


def finish_skin(material,key):
    """Use one pigment on both sides of the seam and carry it down to the hands."""
    material.diffuse_color = (*TONE[key],1.)
    material.roughness = .52
    bsdf = material.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*TONE[key],1.)
    bsdf.inputs['Roughness'].default_value = material.roughness
    bsdf.inputs['Subsurface Weight'].default_value = .16
    bsdf.inputs['Subsurface Radius'].default_value = (1.,.37,.21)
    bsdf.inputs['Subsurface Scale'].default_value = .00134
    bsdf.inputs['Specular IOR Level'].default_value = .32


def skin_materials(name,key):
    light = TONE[key]
    slots = [light,(.78,.691,.537),(.24,.065,.060),(.18,.267,.29),(.18,.267,.29),
             (.415,.486,.50),(.022,.009,.006),(.325,.104,.078),light]
    return [placeholder(name,slot,dye) for slot,dye in zip(HEAD_SLOTS,slots)]


def mesh_object(group,name,points,faces,materials,*,mat=None,uv=None,normal=None):
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(points))
    mesh.vertices.foreach_set('co',np.ascontiguousarray(points,dtype='f4').ravel())
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set('vertex_index',np.ascontiguousarray(faces,dtype='i4').ravel())
    mesh.polygons.add(len(faces))
    mesh.polygons.foreach_set('loop_start',np.arange(0,faces.size,faces.shape[1],dtype='i4'))
    mesh.polygons.foreach_set('use_smooth',np.ones(len(faces),dtype=bool))
    for material in materials:
        mesh.materials.append(material)
    if mat is not None:
        mesh.polygons.foreach_set('material_index',np.ascontiguousarray(mat,dtype='i4'))
    mesh.update(calc_edges=True)
    if uv is not None:
        layer = mesh.uv_layers.new(name='UVMap',do_init=False)
        layer.uv.foreach_set('vector',np.ascontiguousarray(uv,dtype='f4').ravel())
    if normal is not None:
        mesh.normals_split_custom_set(np.ascontiguousarray(normal,dtype='f4'))
    obj = bpy.data.objects.new(name,mesh)
    group.objects.link(obj)
    return obj


def bind(obj,rig,names,weights):
    """Create only the contributing bone groups, leaving all source point IDs in place."""
    table = weights.tocsc()
    for i in np.where(np.diff(table.indptr)>0)[0]:
        a,b = table.indptr[i:i+2]
        group = obj.vertex_groups.new(name=str(names[i]))
        indices,values = table.indices[a:b],table.data[a:b]
        rigid = values==1.
        if rigid.any():
            group.add(indices[rigid].tolist(),1.,'REPLACE')
        for point,value in zip(indices[~rigid],values[~rigid]):
            group.add([int(point)],float(value),'REPLACE')
    obj.parent = rig
    modifier = obj.modifiers.new('MetaHuman · Bind','ARMATURE')
    modifier.object = rig
    modifier.use_deform_preserve_volume = False
    return obj


def clusters(packet,part):
    def array(key):
        return packet[part+'_'+key]
    return csr_matrix((array('w_val'),(array('w_row'),array('w_col'))),
                      shape=(len(array('v')),len(packet['bones'])))


def match_neck(data,head,body):
    """Unreal quantises the two skin clusters separately. Match just the body's 92 rim points."""
    head_edge,body_edge = data['seam'].T
    data['body_v'][body_edge] = data['head_v'][head_edge]
    corrected = body.tolil()
    corrected[body_edge] = head[head_edge]
    # Copy the split normals across the join too, so there is no grazing highlight on the cut.
    mapping = np.full(len(data['body_v']),-1,dtype=int)
    mapping[body_edge] = head_edge
    body_corners = mapping[data['body_tri'].ravel()]
    head_normals = np.zeros_like(data['head_v'])
    head_normals[data['head_tri'].ravel()] = data['head_normal']
    valid = body_corners>=0
    data['body_normal'][valid] = head_normals[body_corners[valid]]
    return corrected.tocsr()


@dataclass
class Skin:
    head: object
    body: object
    head_weights: csr_matrix
    body_weights: csr_matrix


def make_skin(group,name,key,rig,data):
    head = clusters(data,'head')
    body = match_neck(data,head,clusters(data,'body'))
    def part(label,paints,weights):
        prefix = label.lower()+'_'
        obj = mesh_object(group,name+' · '+label,data[prefix+'v'],data[prefix+'tri'],paints,
                          mat=data[prefix+'mat'],uv=data[prefix+'uv'],normal=data[prefix+'normal'])
        obj['part'] = label
        return bind(obj,rig,data['bones'],weights)
    face = part('Head',skin_materials(name,key),head)
    torso = part('Body',[placeholder(name,'Body',TONE[key])],body)
    finish_skin(face.data.materials[0],key)
    finish_skin(torso.data.materials[0],key)
    return Skin(face,torso,head,body)
