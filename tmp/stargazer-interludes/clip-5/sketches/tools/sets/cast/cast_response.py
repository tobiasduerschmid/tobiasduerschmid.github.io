"""A padded collar gives under the jaw and rolls outward when the wearer looks down."""
from math import radians,sin
import numpy as np

PRESS = 'Collar • Under the chin'
# The driver reads the signed bend at neck_01 in the actor's anatomical axes.
# Start and finish in degrees of total head pitch, then lip travel in metres.
ROLL = {'captain':(4.5,24.,.0268),'malik':(10.,22.,.0118)}


def calibration(key):
    return [sin(radians(.27*angle)*.5) for angle in ROLL[key][:2]]


def ease(rig,key,shape):
    start,end = calibration(key)
    joint = rig.data.bones['neck_01']
    axes = joint.matrix_local.to_3x3().normalized()[0]
    expression = []
    driver = shape.driver_add('value').driver
    driver.type = 'SCRIPTED'
    for i,axis in enumerate('xyz'):
        read = driver.variables.new()
        read.type = 'SINGLE_PROP'
        read.name = axis
        target = read.targets[0]
        target.id = rig
        target.data_path = f'pose.bones["neck_01"].rotation_quaternion[{i+1}]'
        expression.append(f'{axes[i]:.11g}*{axis}')
    blend = '+'.join(expression)
    driver.expression = f'min(1,max(0,(({blend})-{start:.11g})/{end-start:.11g}))'


def draft(obj,points,rig,key):
    if key not in ROLL:
        return
    actor = rig.data.bones['neck_01'].head_local
    x,y,z = points.T
    width = np.abs(x)/.08
    reach = np.clip((-y-.016)/.051,0.,1.)
    active = reach*reach*(3.-2.*reach)*np.clip(1.-.43*width**2,0.,1.)
    height = np.clip((z-actor.z+.029)/(.047+.016*width**2),0.,1.)
    gain = active*height
    if gain.max()<.0001:
        return
    # The lower seam stays in place. The curved facing and its braid move
    # together, with a small outward swell where the cloth is compressed.
    delta = points.copy()
    delta[:,2] -= ROLL[key][2]*gain
    delta[:,1] -= .0046*active*np.sin(height*2.51)
    delta[:,0] += .0018*gain*np.tanh(30*x)
    obj.shape_key_add(name='Basis')
    shape = obj.shape_key_add(name=PRESS,from_mix=False)
    shape.data.foreach_set('co',np.ascontiguousarray(delta,dtype='f4').ravel())
    ease(rig,key,shape)


def changes(parts,stream):
    """Pack sparse bind-space displacements in micrometres. Preserve the mesh order."""
    offset = 0
    indices,vectors = [],[]
    for obj in parts:
        size = len(obj.data.vertices)
        keys = obj.data.shape_keys
        shape = keys.key_blocks.get(PRESS) if keys else None
        if shape:
            def positions(data):
                xyz = np.empty(size*3,dtype='f4')
                data.foreach_get('co',xyz)
                return xyz.reshape(-1,3)
            delta = positions(shape.data)-positions(obj.data.vertices)
            stage = delta[:,[0,2,1]]*[1.,1.,-1.]
            packed = np.rint(1.e6*stage)
            if np.abs(packed).max()>32767:
                raise ValueError('Collar travel exceeds packet precision')
            active = np.flatnonzero(np.abs(packed).max(1)>1)
            indices.append(active+offset)
            vectors.append(packed[active])
        offset += size
    if not indices:
        return None
    return [stream.pack(np.concatenate(indices),'<u2'),stream.pack(np.concatenate(vectors),'<i2')]
