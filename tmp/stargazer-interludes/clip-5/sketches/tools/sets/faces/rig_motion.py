"""Retarget RigLogic joint deltas to each character's original FBX skin.

All controls are evaluated before sampling the deformation. No projection,
portrait or camera enters the joint solve. The original rest pose and the
sculpted rest pose share the same neutral-relative displacement field.
"""
import numpy as np
from scipy.sparse import csr_matrix
from scipy.spatial.transform import Rotation

from portrait_uv import smooth


def lineage(parents):
    depth = np.zeros(len(parents),dtype=int)
    for i,parent in enumerate(parents):
        if parent<0:
            continue
        if parent>=i:
            raise ValueError('Non-topological face hierarchy')
        depth[i] = depth[parent]+1
    return [np.flatnonzero(depth==level) for level in range(depth.max()+1)]


class Retarget:
    """Cache one sparse point-weight matrix and one joint hierarchy per actor."""
    def __init__(self,rig,archive):
        self.rig = rig
        names = archive['bones'].tolist()
        rest = archive['rest']
        parent = archive['parent']
        self.order = np.array([i for i,n in enumerate(names) if n.startswith('FACIAL_')])
        ids = [names[i] for i in self.order]
        self.channels = np.array([rig.joints.index(n) for n in ids])
        remap = np.full(len(names),-1)
        remap[self.order] = np.arange(len(ids))
        self.parents = remap[parent[self.order]]
        self.layers = lineage(self.parents)
        self.inverse = np.linalg.inv(rest[self.order])
        self.local = self.inverse.copy()
        for level,rows in enumerate(self.layers):
            up = parent[self.order[rows]]
            base = rest[self.order[rows]]
            self.local[rows] = np.linalg.inv(rest[up])@base if level else base
            # The rig's root is attached to the shot-specific neck. All
            # lower transforms must agree in the undeformed bind pose.
            if not level:
                continue
            neutral = rig.neutral[self.channels[rows]]
            if not np.allclose(self.local[rows,:3,3],neutral[:,:3]*.01,atol=2.e-6):
                raise ValueError('Incompatible face rest translation')
            orientation = Rotation.from_quat(neutral[:,3:7]).as_matrix()
            if not np.allclose(self.local[rows,:3,:3],orientation,atol=2.e-5):
                raise ValueError('Incompatible face rest orientation')
        self.raw = archive['head_v'].astype(float)
        self.skin = self.weights(archive,remap)

    def weights(self,data,remap):
        # Displacements are linear in each 3 x 4 matrix. The skull and
        # the two eye globes are animated separately in the shot.
        indices = data['head_w_row']
        joints = remap[data['head_w_col']]
        valid = (joints>=0)&(indices<28295)
        i,j = indices[valid],joints[valid]
        w = data['head_w_val'][valid,None]
        point = np.column_stack((self.raw,np.ones(len(self.raw))))
        return csr_matrix(((w*point[i]).astype('f4').ravel(),
                          (i.repeat(4),(j[:,None]*4+np.arange(4)).ravel())),
                          shape=(len(point),len(self.order)*4))

    def world(self,delta):
        # Quaternions are xyzw. RigLogic returns local translations in cm,
        # *relative* rotations and offsets from unit scale.
        current = delta[:,self.channels,:].astype(float)
        n = len(delta)
        rotation = Rotation.from_quat(current[:,:,3:7].reshape(-1,4))
        value = np.broadcast_to(self.local,(n,*self.local.shape)).copy()
        value[:,:,:3,3] += current[:,:,:3]*.01
        value[:,:,:3,:3] = value[:,:,:3,:3]@rotation.as_matrix().reshape(n,-1,3,3)
        value[:,:,:3,:3] *= 1.+current[:,:,None,7:10]
        for layer in self.layers[1:]:
            value[:,layer] = value[:,self.parents[layer]]@value[:,layer]
        return value

    def affine(self,delta):
        return ((self.world(delta)@self.inverse)[:,:,:3]-np.eye(4)[:3]).astype('f4')

    def motion(self,matrices):
        """Return the unposed-cast displacements in metres, Blender Z up."""
        frames = len(matrices)
        blocks = matrices.transpose(1,3,0,2).reshape(-1,frames*3)
        return (self.skin@blocks).reshape(len(self.raw),frames,3).transpose(1,0,2)
