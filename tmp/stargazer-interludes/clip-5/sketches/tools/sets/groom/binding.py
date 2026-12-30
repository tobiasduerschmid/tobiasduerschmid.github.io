"""Keep the brow, stubble and nose stud attached to the evaluated skin.

Every root stores its own triangle and barycentric weights. The modifier
samples in the groom's local space. Attached curves can also follow the
minimal change of normal about the contact point. No scene or camera is
part of the asset.
"""
import bpy
import numpy as np


def bind_axes(mesh):
    """Use the same area-weighted normal convention as the player."""
    vectors = np.empty((len(mesh.polygons),3),dtype='f4')
    areas = np.empty(len(vectors),dtype='f4')
    count = np.empty(len(vectors),dtype='i4')
    mesh.polygons.foreach_get('normal',vectors.ravel())
    mesh.polygons.foreach_get('area',areas)
    mesh.polygons.foreach_get('loop_total',count)
    corners = np.empty(len(mesh.loops),dtype='i4')
    mesh.loops.foreach_get('vertex_index',corners)
    axes = np.zeros((len(mesh.vertices),3),dtype='f4')
    area = np.repeat(vectors*areas[:,None],count,axis=0)
    np.add.at(axes,corners,area)
    return axes / np.maximum(1.e-20,np.linalg.norm(axes,axis=1,keepdims=True))


class SurfaceFields:
    """Build the fields once per actor. No Python callbacks during animation."""
    def __init__(self, tree, head):
        self.tree = tree
        info = self.node('GeometryNodeObjectInfo',-1540,418,'Head in this object’s space')
        info.transform_space = 'RELATIVE'
        info.inputs['Object'].default_value = head
        self.skin = info.outputs['Geometry']
        self.position = self.node('GeometryNodeInputPosition',-1290,116,'Position').outputs[0]

    def node(self, kind, x, y, label):
        n = self.tree.nodes.new(kind)
        n.location = x,y
        n.label = label
        return n

    def attr(self, name, kind, x, y):
        n = self.node('GeometryNodeInputNamedAttribute',x,y,name)
        n.data_type = kind
        n.inputs['Name'].default_value = name
        return n.outputs['Attribute']

    def vector(self, mode, x, y, a, b=None):
        n = self.node('ShaderNodeVectorMath',x,y,mode.capitalize())
        n.operation = mode
        self.tree.links.new(a,n.inputs[0])
        if b is not None:
            self.tree.links.new(b,n.inputs['Scale'] if mode=='SCALE' else n.inputs[1])
        return n.outputs['Value' if mode=='DOT_PRODUCT' else 'Vector']

    def sample(self, field, y):
        corners = []
        for i in range(3):
            row = y-340*i
            n = self.node('GeometryNodeSampleIndex',-700,row,'Corner '+str(i+1))
            n.data_type = 'FLOAT_VECTOR'
            n.domain = 'POINT'
            index = self.attr('vertex_'+str(i),'INT',-917,row-80)
            weight = self.attr('weight_'+str(i),'FLOAT',-667,row-188)
            self.tree.links.new(self.skin,n.inputs['Geometry'])
            self.tree.links.new(field,n.inputs['Value'])
            self.tree.links.new(index,n.inputs['Index'])
            corners.append(self.vector('SCALE',-422,row,n.outputs['Value'],weight))
        together = self.vector('ADD',-222,y-140,corners[0],corners[1])
        return self.vector('ADD',-22,y-250,together,corners[2])

    def normal(self):
        # Recover each face's area vector directly from evaluated triangle
        # corners. Imported split normals may deliberately shade wrinkled
        # skin differently. Only the physical triangle may turn a follicle.
        index = self.node('GeometryNodeInputIndex',-2350,-1160,'Face corner')
        edges = []
        for step in (1,-1):
            y = -1490+208*step
            neighbour = self.node('GeometryNodeOffsetCornerInFace',-2100,y,'Adjacent corner')
            self.tree.links.new(index.outputs[0],neighbour.inputs[0])
            neighbour.inputs[1].default_value = step
            corner = self.node('GeometryNodeFieldAtIndex',-1880,y,'Endpoint')
            corner.data_type = 'FLOAT_VECTOR'
            corner.domain = 'CORNER'
            self.tree.links.new(neighbour.outputs[0],corner.inputs['Index'])
            self.tree.links.new(self.position,corner.inputs['Value'])
            edges.append(self.vector('SUBTRACT',-1682,y,corner.outputs[0],self.position))
        area = self.vector('CROSS_PRODUCT',-1490,-1390,*edges)
        face = self.node('GeometryNodeFieldOnDomain',-1290,-1210,'Area at each corner')
        face.data_type = 'FLOAT_VECTOR'
        face.domain = 'CORNER'
        self.tree.links.new(area,face.inputs['Value'])
        axis = self.vector('NORMALIZE',-1100,-1240,face.outputs['Value'])
        return self.vector('NORMALIZE',179,-1280,self.sample(axis,-875))

    def turn(self, root):
        # Smooth out severe local folds in the lip as in film-groom-binding.
        # A rigid attachment has no root_axis, so the cross product is zero.
        vec = self.vector
        live = self.normal()
        axis = self.attr('root_axis','FLOAT_VECTOR',175,-723)
        cosine = vec('DOT_PRODUCT',406,-956,axis,live)
        amount = self.node('ShaderNodeMapRange',625,-980,'Follow natural bends')
        amount.interpolation_type = 'SMOOTHSTEP'
        amount.clamp = True
        amount.inputs['From Max'].default_value = .71
        self.tree.links.new(cosine,amount.inputs['Value'])
        delta = vec('SUBTRACT',632,-669,live,axis)
        step = vec('SCALE',829,-704,delta,amount.outputs['Result'])
        facing = vec('NORMALIZE',1246,-669,vec('ADD',1031,-689,axis,step))
        spin = vec('CROSS_PRODUCT',1472,-507,axis,facing)
        # Rodrigues in cross-product form keeps a zero turn exactly finite.
        # The first step is k × r, the second k × (k × r)/(1 + cos).
        dot = vec('DOT_PRODUCT',1472,-777,axis,facing)
        denom = self.node('ShaderNodeMath',1669,-840,'1 + cosine')
        denom.operation = 'ADD'
        denom.inputs[1].default_value = 1.
        self.tree.links.new(dot,denom.inputs[0])
        scale = self.node('ShaderNodeMath',1871,-855,'Inverse')
        scale.operation = 'DIVIDE'
        scale.inputs[0].default_value = 1.
        self.tree.links.new(denom.outputs[0],scale.inputs[1])
        arc = vec('SUBTRACT',1453,-168,self.position,root)
        first = vec('CROSS_PRODUCT',1678,-312,spin,arc)
        bend = vec('CROSS_PRODUCT',1880,-550,spin,first)
        second = vec('SCALE',2089,-519,bend,scale.outputs[0])
        return vec('ADD',2284,-263,first,second)


def follower(head, *, orient=False):
    tree = bpy.data.node_groups.new('Facial hair • '+head.name,'GeometryNodeTree')
    tree.interface.new_socket(name='Groom',in_out='INPUT',socket_type='NodeSocketGeometry')
    tree.interface.new_socket(name='Groom',in_out='OUTPUT',socket_type='NodeSocketGeometry')
    tree.is_modifier = True
    fields = SurfaceFields(tree,head)
    source = fields.node('NodeGroupInput',-240,515,'Editable rest shape')
    surface = fields.sample(fields.position,215)
    rest = fields.attr('root_rest','FLOAT_VECTOR',-35,-279)
    shift = fields.vector('SUBTRACT',182,118,surface,rest)
    x = 414
    if orient:
        shift = fields.vector('ADD',2474,109,shift,fields.turn(rest))
        x = 2704
    offset = fields.node('GeometryNodeSetPosition',x,515,'Maintain contact')
    tree.links.new(source.outputs[0],offset.inputs['Geometry'])
    tree.links.new(shift,offset.inputs['Offset'])
    output = fields.node('NodeGroupOutput',x+247,515,'Skin contact')
    tree.links.new(offset.outputs['Geometry'],output.inputs[0])
    return tree


def attach_surface(obj, tree, record, packet, points, axes=None):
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
    if curve and axes is not None:
        axis = (axes[indices]*weights[...,None]).sum(axis=1)
        unit = axis/np.maximum(1.e-20,np.linalg.norm(axis,axis=1,keepdims=True))
        attr('root_axis','FLOAT_VECTOR',unit)
    modifier = obj.modifiers.new('Stay on skin','NODES')
    modifier.node_group = tree
