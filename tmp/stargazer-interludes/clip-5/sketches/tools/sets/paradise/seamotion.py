"""Native capillary-gravity orbits, crest particles and the glider's spray."""
from math import cos, sin, sqrt, tau
import numpy as np
from stagecraft import rig
from coordinates import scalar, positions, triangles
from optics import Graph
from articulation import Control, attach


def tide_time(row):
    # Older performance files were sampled directly on the film clock.
    return row.get('tide', row['f']/24.-193.)


def swell(meta,frame,baked=True):
    # The original Blender surface already contains the waves at t = 0.
    # Subtract the reference pose under the swimmer and keep its sculpt.
    c=Control('Wave trains' if baked else 'Life beneath the surface')
    clock=c.animate('Time from the glide',frame,tide_time)
    x,z=c.x,c.mul(-1.,c.y)
    d2=c.add(c.mul(x,x),c.mul(z,z))
    dx=dy=dz=0.
    for period,angle,phase,height in meta['waves']:
        k=tau/period
        wx,wz=cos(angle),sin(angle)
        omega=sqrt(meta['gravity']*k+.000074*k**3)
        q=c.add(c.mul(k*wx,x),c.mul(k*wz,z),phase)
        origin=c.add(q,c.mul(.21,c.sin(c.add(c.mul(.84,q),c.mul(.2,z)))))
        now=c.sub(origin,c.mul(omega,clock))
        falloff=c.mul(-(.039/period)**2,d2)
        if not baked: falloff=c.add(falloff,c.mul(c.z,k))
        amplitude=c.mul(height,c.math('EXPONENT',falloff,title='Wave · %.3g m'%period))
        rise,drift=c.sin(now),c.cos(now)
        if baked:
            rise=c.sub(rise,c.sin(origin))
            drift=c.sub(drift,c.cos(origin))
        run=c.mul(.66,drift,amplitude)
        dy=c.add(dy,c.mul(rise,amplitude))
        dx=c.sub(dx,c.mul(wx,run))
        dz=c.sub(dz,c.mul(wz,run))
    return c.finish(c.displace(c.vector(dx,c.mul(dz,-1.),dy)))


def spray(shelf,take,gravity):
    data=take['spray']
    source=positions(np.array(data['position']))
    velocity=positions(np.array(data['velocity']))
    stride=take.get('emergenceSize',2)
    samples=np.asarray(data['emergence']).reshape(len(source),stride)
    birth,size=samples[:,:2].T
    mesh=triangles('Glider · droplets',source,None)
    for axis,motion in zip('xyz',velocity.T): scalar(mesh,'Speed '+axis,motion)
    scalar(mesh,'Emergence',birth)
    scalar(mesh,'Radius',size)
    if stride==3:
        scalar(mesh,'Lifetime',samples[:,2])
    scalar(mesh,'Power',np.asarray(data['lumens']))
    drops=rig(shelf,'Light shed from the wing',mesh)
    drops.visible_shadow=drops.visible_diffuse=False
    g=Graph('Light from the falling drops')
    power=g.node('Attribute','Lumens',attribute_name='Power').outputs['Fac']
    z=g.separate(g.node('NewGeometry').outputs['Position'])[2]
    hue=g.mix((.057,.69,1.48),(1.45,1.26,1.),z)
    g.radiance(hue,g.math('MULTIPLY',power,1.78))
    material=g.finish()
    material.cycles.emission_sampling='NONE'
    mesh.materials.append(material)

    c=Control('Release, flight and re-entry')
    time=c.animate('Time from the glide',take['view'],tide_time)
    age=c.sub(time,c.number('Emergence'))
    dx,dy,dz=[c.mul(age,c.number('Speed '+k)) for k in 'xyz']
    dz=c.sub(dz,c.mul(.5*gravity*.52**2,age,age))
    # Evaluate size before moving the points, so their height is counted once.
    if stride==3:
        # Death is the intersection with the moving swell at this drop.
        remaining=c.sub(c.number('Lifetime'),age)
        light=c.mul(c.soft(0.,.038,age),c.soft(0.,.058,remaining))
    else:
        light=c.mul(c.soft(0.,.066,age),c.sub(1.,c.soft(1.06,1.49,age)),
                    c.soft(-.03,.07,c.add(c.z,dz)))
    emitter=c.node('GeometryNodeMeshToPoints')
    c.wire(c.start.outputs['Geometry'],emitter.inputs['Mesh'])
    c.wire(c.math('GREATER_THAN',light,.003),emitter.inputs['Selection'])
    c.wire(c.mul(c.number('Radius'),light,.96),emitter.inputs['Radius'])
    place=c.node('GeometryNodeSetPosition')
    c.wire(emitter.outputs[0],place.inputs['Geometry'])
    c.wire(c.vector(dx,dy,dz),place.inputs['Offset'])
    pigment=c.node('GeometryNodeSetMaterial')
    pigment.inputs['Material'].default_value=material
    c.wire(place.outputs[0],pigment.inputs['Geometry'])
    attach(drops,c.finish(pigment.outputs[0]))
