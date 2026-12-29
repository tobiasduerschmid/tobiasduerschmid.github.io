"""Keep the brow, stubble and nose stud attached to the evaluated skin.

Every root stores its own triangle and barycentric weights. The native
modifier samples the animated head, subtracts the bind position and applies
that displacement to the entire hair. Edit the original curves normally.
"""
import bpy
import numpy as np


def follower(head):
    tree = bpy.data.node_groups.new('Facial hair • '+head.name,'GeometryNodeTree')
    tree.interface.new_socket(name='Groom',in_out='INPUT',socket_type='NodeSocketGeometry')
    tree.interface.new_socket(name='Groom',in_out='OUTPUT',socket_type='NodeSocketGeometry')
    tree.is_modifier = True

    def node(kind, x, y, label):
        it = tree.nodes.new(kind)
        it.location = x,y
        it.label = label
        return it

    def read(name,kind,x,y):
        it = node('GeometryNodeInputNamedAttribute',x,y,name)
        it.data_type = kind
        it.inputs['Name'].default_value = name
        return it.outputs['Attribute']

    def combine(mode,x,y,first,second):
        it = node('ShaderNodeVectorMath',x,y,mode.capitalize())
        it.operation = mode
        tree.links.new(first,it.inputs[0])
        tree.links.new(second,it.inputs['Scale'] if mode=='SCALE' else it.inputs[1])
        return it.outputs[0]

    source = node('NodeGroupInput',-240,515,'Editable rest shape')
    output = node('NodeGroupOutput',670,515,'Skin contact')
    geometry = node('GeometryNodeObjectInfo',-1190,357,'Head in this object’s space')
    geometry.transform_space = 'RELATIVE'
    geometry.inputs['Object'].default_value = head
    position = node('GeometryNodeInputPosition',-1180,42,'Skin')
    corners = []
    for i in range(3):
        y = 206-346*i
        sample = node('GeometryNodeSampleIndex',-704,y,'Corner '+str(i+1))
        sample.data_type = 'FLOAT_VECTOR'
        sample.domain = 'POINT'
        index = read('vertex_'+str(i),'INT',-950,y-77)
        weight = read('weight_'+str(i),'FLOAT',-684,y-192)
        tree.links.new(geometry.outputs['Geometry'],sample.inputs['Geometry'])
        tree.links.new(position.outputs['Position'],sample.inputs['Value'])
        tree.links.new(index,sample.inputs['Index'])
        corners.append(combine('SCALE',-421,y,sample.outputs['Value'],weight))
    together = combine('ADD',-218,126,corners[0],corners[1])
    current = combine('ADD',-14,112,together,corners[2])
    rest = read('root_rest','FLOAT_VECTOR',-35,-152)
    delta = combine('SUBTRACT',176,118,current,rest)
    offset = node('GeometryNodeSetPosition',411,515,'Translate all points of the strand')
    tree.links.new(source.outputs[0],offset.inputs['Geometry'])
    tree.links.new(delta,offset.inputs['Offset'])
    tree.links.new(offset.outputs['Geometry'],output.inputs[0])
    return tree


def attach_surface(obj, tree, record, packet, points):
    if 'surface' not in record:
        return
    curve = obj.type=='CURVES'
    domain = 'CURVE' if curve else 'POINT'
    n = record['n'] if curve else 1
    indices = np.frombuffer(packet.buffer,'<u2',3*n,record['surface']).reshape(n,3)
    weights = np.frombuffer(packet.buffer,'<u2',2*n,record['weights']).reshape(n,2).astype('f4')/65535
    weights = np.column_stack((weights,1.-weights.sum(axis=1)))
    rest = (points[indices]*weights[...,None]).sum(axis=1)
    count = len(obj.data.curves) if curve else len(obj.data.vertices)
    copies = count//n
    if count != n*copies:
        raise ValueError('Incorrect number of facial anchors for '+obj.name)

    def attr(name,kind,values):
        field = obj.data.attributes.new(name,kind,domain)
        dtype = 'i4' if kind=='INT' else 'f4'
        result = np.tile(values.ravel(),copies).astype(dtype)
        field.data.foreach_set('vector' if kind=='FLOAT_VECTOR' else 'value',result)
    for i in range(3):
        attr('vertex_'+str(i),'INT',indices[:,i])
        attr('weight_'+str(i),'FLOAT',weights[:,i])
    attr('root_rest','FLOAT_VECTOR',rest)
    modifier = obj.modifiers.new('Stay on skin','NODES')
    modifier.node_group = tree
