"""Resolve a six-train swell with twelve independent relative shape keys."""
import math
import numpy as np


def billow(scene, action):
    ob=next(ob for ob in scene.objects if ob.get('ocean'))
    base=ob.shape_key_add(name='Surface at rest',from_mix=False)
    coords=np.empty(3*len(ob.data.vertices),'f4')
    base.data.foreach_get('co',coords)
    coords=coords.reshape(-1,3)
    x,z=coords[:,0],-coords[:,1]
    waves=np.asarray(ob['wave trains']).reshape(-1,4)
    for index,(period,angle,phase,amplitude) in enumerate(waves):
        k=2*math.pi/period
        rate=math.sqrt(ob['acceleration']*k+.000074*k**3)
        dx,dz=math.cos(angle),math.sin(angle)
        position=k*(x*dx+z*dz)+phase
        origin=position+.21*np.sin(.84*position+.2*z)
        size=amplitude*np.exp(-(.039/period)**2*(x*x+z*z))
        rising=size*np.sin(origin)
        falling=size*np.cos(origin)
        for unit,lift,horizontal in [('cos',rising,falling),('sin',-falling,rising)]:
            component=ob.shape_key_add(name=f'{index+1} · {period:g} m · {unit}',from_mix=False)
            delta=np.column_stack([-.66*dx*horizontal,.66*dz*horizontal,lift])
            component.data.foreach_set('co',(coords+delta).astype('f4').ravel())
            component.slider_min=-2.1
            component.slider_max=1.05
            drive=component.driver_add('value').driver
            drive.type='SCRIPTED'
            drive.expression=f'{unit}({rate:.10g}*(frame/24.-299.52))'+('-1.' if unit=='cos' else '')
    # The small surface roughness translates over the swell independently.
    tree=ob.data.materials[0].node_tree
    texture=next(node for node in tree.nodes if node.label=='Capillary waves')
    previous=texture.inputs['Vector'].links[0].from_socket
    shift=tree.nodes.new('ShaderNodeVectorMath')
    shift.operation='ADD'
    shift.label='Wind across the water'
    shift.location=texture.location
    shift.location.x-=260
    tree.links.new(previous,shift.inputs[0])
    tree.links.new(shift.outputs[0],texture.inputs['Vector'])
    for time in [scene.frame_start,scene.frame_end]:
        t=time/24.-299.52
        shift.inputs[1].default_value=(.012*t,-.036*t,0.)
        shift.inputs[1].keyframe_insert(data_path='default_value',frame=time)
    scene.frame_set(action.track['preview'])
