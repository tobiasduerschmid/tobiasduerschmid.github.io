"""Small node-building operations shared by the physiology and fluid modifiers."""
import bpy
from stagecraft import knob


class Control:
    def __init__(self,name):
        self.tree=bpy.data.node_groups.new(name,'GeometryNodeTree')
        for direction in ('INPUT','OUTPUT'):
            self.tree.interface.new_socket(name='Geometry',in_out=direction,socket_type='NodeSocketGeometry')
        self.start=self.node('NodeGroupInput')
        self.end=self.node('NodeGroupOutput')
        self.base=self.node('GeometryNodeInputPosition').outputs[0]
        self.x,self.y,self.z=self.split(self.base)

    def node(self,kind,title='',**settings):
        node=self.tree.nodes.new(kind)
        if title: node.label=title
        for key,value in settings.items(): setattr(node,key,value)
        return node

    def wire(self,source,socket):
        if isinstance(source,bpy.types.NodeSocket): self.tree.links.new(source,socket)
        else: socket.default_value=source

    def animate(self,title,frames,get):
        return knob(self.tree,title,frames,get)

    def input(self,title):
        return self.tree.interface.new_socket(name=title,in_out='INPUT',socket_type='NodeSocketFloat')

    def number(self,title):
        node=self.node('GeometryNodeInputNamedAttribute',title,data_type='FLOAT')
        node.inputs['Name'].default_value=title
        return node.outputs[0]

    def split(self,vector):
        node=self.node('ShaderNodeSeparateXYZ')
        self.wire(vector,node.inputs[0])
        return node.outputs[:]

    def vector(self,*values):
        node=self.node('ShaderNodeCombineXYZ')
        for value,slot in zip(values,node.inputs): self.wire(value,slot)
        return node.outputs[0]

    def math(self,key,a,b=None,title=''):
        node=self.node('ShaderNodeMath',title,operation=key)
        self.wire(a,node.inputs[0])
        if b is not None: self.wire(b,node.inputs[1])
        return node.outputs[0]

    def add(self,v,*others):
        for other in others: v=self.math('ADD',v,other)
        return v

    def mul(self,v,*others):
        for other in others: v=self.math('MULTIPLY',v,other)
        return v

    def sub(self,a,b): return self.math('SUBTRACT',a,b)
    def sin(self,x): return self.math('SINE',x)
    def cos(self,x): return self.math('COSINE',x)

    def soft(self,a,b,v):
        node=self.node('ShaderNodeMapRange',interpolation_type='SMOOTHSTEP')
        self.wire(v,node.inputs['Value'])
        node.inputs['From Min'].default_value=a
        node.inputs['From Max'].default_value=b
        node.clamp=True
        return node.outputs[0]

    def displace(self,offset):
        op=self.node('GeometryNodeSetPosition')
        self.wire(self.start.outputs[0],op.inputs['Geometry'])
        self.wire(offset,op.inputs['Offset'])
        return op.outputs[0]

    def finish(self,result):
        self.wire(result,self.end.inputs[0])
        # Align each stage once, including shared branches of a wave network.
        depths={}
        def visit(node,rank):
            if depths.get(node,-1)>=rank: return
            depths[node]=rank
            for socket in node.inputs:
                for edge in socket.links: visit(edge.from_node,rank+1)
        visit(self.end,0)
        heights={}
        for node in list(self.tree.nodes):
            if node not in depths: self.tree.nodes.remove(node)
        for node,rank in depths.items():
            top=heights.get(rank,0)
            node.location=(-209*rank,top)
            heights[rank]=top-(350 if node.type=='MAP_RANGE' else 247)
        return self.tree


def attach(obj,tree):
    modifier=obj.modifiers.new(tree.name,'NODES')
    modifier.node_group=tree
    return modifier
