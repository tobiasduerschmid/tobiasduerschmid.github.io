"""Individual suns, luminous suspended particles and optically thin gas."""
import bpy
import numpy as np
from coordinates import paint, positions, scalar, triangles
from optics import Graph


def to_points(obj, material):
    tree=bpy.data.node_groups.new('Stellar radii · '+obj.name,'GeometryNodeTree')
    tree.interface.new_socket(name='Geometry',in_out='INPUT',socket_type='NodeSocketGeometry')
    tree.interface.new_socket(name='Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry')
    def node(kind,x,y=0):
        n=tree.nodes.new(kind)
        n.location=x,y
        return n
    start=node('NodeGroupInput',-290)
    end=node('NodeGroupOutput',440)
    radius=node('GeometryNodeInputNamedAttribute',-290,-160)
    radius.data_type='FLOAT'
    radius.inputs['Name'].default_value='Radius'
    points=node('GeometryNodeMeshToPoints',-20)
    shade=node('GeometryNodeSetMaterial',210)
    shade.inputs['Material'].default_value=material
    link=tree.links.new
    link(start.outputs[0],points.inputs['Mesh'])
    link(radius.outputs['Attribute'],points.inputs['Radius'])
    link(points.outputs[0],shade.inputs['Geometry'])
    link(shade.outputs[0],end.inputs[0])
    obj.modifiers.new('Star catalogue','NODES').node_group=tree


def catalogue(stage, desc, name, collection):
    if not desc.get('diameter'):return
    coords=positions(stage.read(desc['position'],3))
    tint=stage.read(desc.get('spectrum') or desc['tint'],3)
    sizes=stage.read(desc['diameter'])
    if name=='Spiral stars':
        radii=sizes*.79
        keep=np.where((tint.max(axis=1)>.025) & np.isfinite(coords).all(axis=1))[0]
        coords=coords[keep]
        scaled=np.where(sizes[keep]>.003,.48,1)
        radii=radii[keep]*scaled
        colours=tint[keep]*np.where(sizes[keep]>.003,4.2,3.4)
    elif name=='Test stars':
        radii=sizes*.58
        colours=tint*1.31
    else:
        radii=sizes*.57
        colours=tint*1.26
    mesh=triangles(name,coords,None)
    scalar(mesh,'Radius',radii)
    paint(mesh,'Spectrum',colours)
    obj=bpy.data.objects.new(name,mesh)
    collection.objects.link(obj)
    g=Graph('Radiance · '+name)
    g.radiance(g.attribute('Spectrum'),1)
    mat=g.finish()
    mat.cycles.emission_sampling='NONE'
    to_points(obj,mat)
    obj.visible_shadow=False
    obj.visible_diffuse=False
    return obj


def gas():
    """A separate 3D density field. Gas follows the two arms even viewed edge on."""
    g=Graph('Interstellar medium')
    p=g.node('TexCoord').outputs['Object']
    x,z,y=g.separate(p)
    m=g.math
    mul=lambda a,b:m('MULTIPLY',a,b)
    add=lambda a,b:m('ADD',a,b)
    sub=lambda a,b:m('SUBTRACT',a,b)
    sq=lambda x:mul(x,x)
    bell=lambda x:m('EXPONENT',mul(-1,x))
    r=m('SQRT',add(sq(x),sq(y)))
    theta=m('ARCTAN2',y,x)
    granules=g.noise(p,67,5,.66,'Interstellar dust')
    dust=g.noise(p,7,6,.7,'Knots')
    start=add(.079,mul(.5,add(sub(r,.079),m('SQRT',add(sq(sub(r,.079)),.068**2)))))
    turn=mul(3.68,m('LOGARITHM',start,2.7182818))
    tilt=add(.28,add(mul(.147,m('SINE',add(mul(12,r),.28))),mul(.064,m('SINE',sub(mul(29,r),.28)))))
    swirl=add(sub(sub(theta,turn),tilt),mul(.89,sub(dust,.5)))
    ridge=m('POWER',add(.5,mul(.5,m('COSINE',mul(2,swirl)))),6)
    center=bell(mul(42,add(sq(r),mul(2.5,sq(z)))))
    disc=mul(bell(mul(3.2,sq(r))),bell(mul(245,sq(z))))
    arms=mul(mul(mul(ridge,dust),granules),disc)
    luminous=add(mul(3.4,disc),add(mul(53.,arms),mul(12.,center)))
    volume=g.node('VolumePrincipled','Warm core · cold arms')
    g.link(mul(6,arms),volume.inputs['Density'])
    spectrum=g.node('CombineXYZ','Warm stars at centre')
    for socket,low,change in zip(spectrum.inputs,(.245,.461,1.),(.875,.21,-.795)):
        g.link(add(low,mul(change,center)),socket)
    g.link(spectrum.outputs[0],volume.inputs['Emission Color'])
    g.link(luminous,volume.inputs['Emission Strength'])
    g.link(volume.outputs[0],g.end.inputs['Volume'])
    g.tree.links.remove(g.end.inputs['Surface'].links[0])
    return g.finish()


def meniscus():
    g=Graph('Still water · reflected light',(.11,.22,.45),.069,.55)
    uv=g.uv('Surface')
    ripple=g.noise(uv,4,6,.53,'Capillary ripples')
    g.set('Normal',g.bump(ripple,.018,.39))
    g.set('IOR',1.339)
    g.set('Coat Weight',.59)
    g.set('Coat Roughness',.095)
    x,y,_=g.separate(uv)
    m=g.math
    norm=lambda v:m('POWER',m('ABSOLUTE',m('SUBTRACT',v,.5)),2)
    r=m('SQRT',m('ADD',norm(x),norm(y)))
    v=g.node('ObjectInfo').outputs['Color']
    falloff=m('POWER',m('MAXIMUM',m('SUBTRACT',1.,m('MULTIPLY',r,1.99)),0),2)
    g.illuminate(v,m('ADD',.28,m('MULTIPLY',falloff,2.21)))
    g.thin(.881)
    return g.finish()
