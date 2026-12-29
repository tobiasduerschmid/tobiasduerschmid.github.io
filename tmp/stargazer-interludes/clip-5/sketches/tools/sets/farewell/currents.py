"""Physical displacement from film-halocline, including all six entries."""

import math

import bpy
import numpy as np

from coordinates import scalar, triangles
from linked import put
from optics import Graph
from pond import smooth, xyz


def shelf(body,opened):
    """Same staged mesh density and measured, signed distance to the shelf."""
    rows,columns=108,384
    a,u=np.meshgrid(np.arange(columns+1)*math.tau/columns,np.arange(rows+1)/rows)
    radius=10.9+.31*np.sin(3*a+2)+.19*np.cos(5*a)+.47*np.sin(2*a)-.21*np.cos(8*a-.49)
    d=u*(radius+(1.02 if opened else .29))-radius
    r=radius+d
    x=1.12*r*np.cos(a)
    y=.89*r*np.sin(a)
    points=np.column_stack([x.ravel(),y.ravel(),np.full(x.size,1.58)])
    a=np.arange(points.shape[0]).reshape(rows+1,columns+1)[:-1,:-1]
    b=a+columns+1
    faces=np.stack([a,b,a+1,b,b+1,a+1],axis=2).reshape(-1,3)
    mesh=triangles('Brine · interface',points,faces)
    scalar(mesh,'Shelf',.235-d)
    body.data=mesh
    body.name='Brine · two water layers'
    body.visible_shadow=False


def arrange(graph,end):
    """Arrange from the output, leaving the readable labels at each junction."""
    ranks={}
    def push(node,depth):
        if ranks.get(node,-1)>=depth:return
        ranks[node]=depth
        for port in node.inputs:
            for line in port.links:push(line.from_node,depth+1)
    push(end,0)
    levels={}
    for node,column in ranks.items():
        node.width=166
        node.location=-222*column,levels.get(column,0)
        levels[column]=node.location.y-246


class Waves(Graph):
    def __init__(self,body):
        self.tree=bpy.data.node_groups.new('Brine · internal waves','GeometryNodeTree')
        self.tree.interface.new_socket(name='Geometry',in_out='INPUT',socket_type='NodeSocketGeometry')
        self.tree.interface.new_socket(name='Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry')
        self.start=self.tree.nodes.new('NodeGroupInput')
        self.end=self.tree.nodes.new('NodeGroupOutput')
        body.modifiers.new('Passing through the brine','NODES').node_group=self.tree
        point=self.tree.nodes.new('GeometryNodeInputPosition').outputs[0]
        self.x,y,_=self.separate(point)
        self.z=self.math('MULTIPLY',-1.,y)

    def height(self,value):
        shift=self.tree.nodes.new('GeometryNodeSetPosition')
        self.link(self.start.outputs[0],shift.inputs['Geometry'])
        self.link(xyz(self,0.,0.,value),shift.inputs['Offset'])
        self.link(shift.outputs[0],self.end.inputs[0])
        arrange(self,self.end)

    def radius(self,x,z):
        m=self.math
        dx,dz=m('SUBTRACT',self.x,x),m('SUBTRACT',self.z,z)
        return m('SQRT',m('ADD',m('MULTIPLY',dx,dx),m('MULTIPLY',dz,dz)))

    def bell(self,x):
        return self.math('EXPONENT',self.math('MULTIPLY',x,self.math('MULTIPLY',x,-1.)))

    def mode(self,clock,kx,kz,dz,phase):
        m=self.math
        dot=m('ADD',m('MULTIPLY',self.x,kx),m('MULTIPLY',self.z,kz))
        frequency=math.sqrt(.71*math.hypot(kx,kz))
        theta=m('SUBTRACT',m('ADD',dot,phase),m('MULTIPLY',clock,frequency))
        return m('MULTIPLY',dz,m('SINE',theta),'Wave height')

    def front(self,clock,x,z,time,size):
        m=self.math
        age=m('SUBTRACT',clock,time,'Seconds since entry')
        radius=m('SUBTRACT',self.radius(x,z),m('MULTIPLY',.67,age))
        elapsed=m('MAXIMUM',age,0.)
        width=m('ADD',.51,m('MULTIPLY',.08,elapsed))
        damping=m('EXPONENT',m('MULTIPLY',-.51,elapsed))
        onset=smooth(self,age,-.25,.45,'Impulse at the interface')
        pressure=m('MULTIPLY',m('MULTIPLY',-size,onset),damping)
        band=m('MULTIPLY',self.bell(m('DIVIDE',radius,width)),m('COSINE',m('MULTIPLY',4.7,radius)))
        return m('MULTIPLY',pressure,band,'Ring left by swimmer')

    def spring(self,clock,power,x,z):
        m=self.math
        radius=self.radius(x,z)
        intensity=m('MINIMUM',1.,m('DIVIDE',1.,m('ADD',.12,m('MULTIPLY',.34,radius))))
        falloff=self.bell(m('DIVIDE',m('SUBTRACT',radius,1.85),3.46))
        bank=m('SUBTRACT',1.,smooth(self,m('SUBTRACT',x,self.x),.36,1.76,'Bank'))
        amplitude=m('MULTIPLY',.0128,m('MULTIPLY',power,m('MULTIPLY',intensity,m('MULTIPLY',bank,falloff))))
        angle=m('SUBTRACT',m('MULTIPLY',5.4,radius),m('MULTIPLY',1.96,clock))
        return m('MULTIPLY',amplitude,m('SINE',angle),'Return at the source')


def control(graph,name,values):
    point=graph.node('Value',name).outputs[0]
    if isinstance(values,list):
        for frame,n in values:put(point,frame,n)
    else:point.default_value=values
    return point


def displace(body,info,signal):
    g=Waves(body)
    clock=control(g,'Time in the basin',signal['brineTime'])
    power=control(g,'Current at the spring',signal.get('flux',.23))
    x,_,z=info['source']
    offset=g.spring(clock,power,x,z)
    modes=[(.38,.71,.030,1.8),(-1.1,.17,.015,.1),(.18,-1.63,.0081,.35),(.81,.56,.019,2.15)]
    for mode in modes:offset=g.math('ADD',offset,g.mode(clock,*mode))
    for x,z,t,weight in np.reshape(info['contacts'],(-1,4)):
        if weight:offset=g.math('ADD',offset,g.front(clock,x,z,t,weight))
    g.height(offset)
