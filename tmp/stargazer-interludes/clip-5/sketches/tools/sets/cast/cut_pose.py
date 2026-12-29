"""Move Clip 2's individually cut uniforms from the tailor's pose into FBX bind space."""
from importlib.util import module_from_spec,spec_from_file_location
import numpy as np
from scipy.sparse import csr_matrix
from scipy.spatial import cKDTree
from cast_source import BODY, IDENTITIES


def workshop(script):
    path = BODY.parent/'src'/(script+'.py')
    spec = spec_from_file_location('crew_'+script, path)
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


body = workshop('body')
cloth = workshop('cloth_mesh')


class Tailor(body.Body):
    """Retain the original skin matrices for the inverse fit."""
    def rebase(self, pose):
        self.to_cut = pose
        return super().rebase(pose)

    def __init__(self,key):
        super().__init__(BODY/(IDENTITIES[key]+'.npz'))
        self.lower = self.lowered()
        self.samples = cKDTree(self.lower.v)

    def remember_arms(self,rig):
        """Keep a reversible resting stance, including wrist roll and finger flexion."""
        stance = {}
        for s,sign in (('l',1),('r',-1)):
            shoulder,elbow,wrist = [self.at(joint+s) for joint in ('upperarm_','lowerarm_','hand_')]
            upper = np.linalg.norm(elbow-shoulder)
            lower = np.linalg.norm(wrist-elbow)
            d1 = body.unit([.286*sign,.035,-1.])
            d2 = body.unit([.071*sign,-.328,-1.])
            stance['arm_'+s] = dict(to=shoulder+d1*upper+d2*lower,pole=(0,1,0),
                                    aim=(.047*sign,-.24,-1.),palm=(-sign,-.123,0.))
            stance['fingers_'+s] = dict(index=(8,12,6),middle=(13,17,8),ring=(17,21,9),
                                         pinky=(19,25,10),thumb=(4,6,4))
        for name,q in controls(self,rig,stance):
            rig.data.bones[name]['resting_pose'] = q

    def restore(self,points):
        # Reuse the full-body weights at the cloth, including the arm twists. Blended
        # skinning matrices are inverted after interpolation to keep the cuffs snug.
        distance,index = self.samples.query(points,k=9)
        part = (distance+.003)**-2
        part /= part.sum(1,keepdims=True)
        rows = np.repeat(np.arange(len(points)),index.shape[1])
        blend = csr_matrix((part.ravel(),(rows,index.ravel())),shape=(len(points),len(self.v)))
        influence = blend@self.w
        transforms = (influence@self.to_cut.reshape(-1,16)).reshape(-1,4,4)
        local = points-transforms[:,:3,3]
        return np.linalg.solve(transforms[:,:3,:3],local[...,None])[...,0]

    def shorten_cuff(self,points,side,extra_long):
        """Stop each sleeve just above the wrist and ease the excess over the forearm."""
        wrist = self.at('hand_'+side)
        axis = wrist-self.at('lowerarm_'+side)
        axis /= np.linalg.norm(axis)
        d = (points-wrist)@axis
        transverse = np.linalg.norm(points-wrist-d[:,None]*axis,axis=1)
        excess = .085 if extra_long else .029
        ease = np.clip((d+.195)/(.195+excess),0.,1.)
        amount = (excess+.008)*ease**2*(3.-2.*ease)*np.clip((.175-transverse)/.05,0.,1.)
        side = points-wrist-d[:,None]*axis
        # The lower sleeve hangs free of the palm even when it rotates inward.
        zone = np.exp(-((d+.065)/.089)**2)*np.clip((.155-transverse)/.064,0.,1.)
        return points-amount[:,None]*axis+side*(.081*zone)[:,None]

    def uniform(self,key):
        garments = {}
        with np.load(BODY/(key+'-cut.npz')) as patterns:
            for part in ('trousers','jacket','suit'):
                if part+'_v' not in patterns:
                    continue
                cut = patterns[part+'_v'].astype(float)
                indices = patterns[part+'_f']
                rest = self.restore(cut)
                if part=='jacket':
                    rest = self.shorten_cuff(rest,'l',key=='captain')
                    rest = self.shorten_cuff(rest,'r',False)
                garments[part] = cloth.Cloth(rest,cloth.calm_edges(rest,indices,along=.94,reach=.011),
                                             indices,rounds=0)
        return garments


def controls(actor,rig,stance):
    """Convert an anatomical pose to editable local MetaHuman bone rotations."""
    from mathutils import Matrix
    posed = actor.solve(stance)[:,:3,:3]
    # The five shoulder correctives on each side share the humerus pivot.
    # Counter-rotate them as a unit so the exported neck stays in bind space.
    for side in 'lr':
        for name in ('correctiveRoot','bck','fwd','in','out'):
            posed[actor.id[f'upperarm_{name}_{side}']] = np.eye(3)
    for index,name in enumerate(actor.names):
        if name not in rig.data.bones:
            continue
        parent = actor.parent[index]
        if parent<0:
            continue
        relative = posed[parent].T@posed[index]
        if np.allclose(relative,np.eye(3),atol=1.e-6):
            continue
        joint = rig.data.bones[name]
        basis = joint.matrix_local.to_3x3().normalized()
        q = basis.transposed()@Matrix(relative)@basis
        yield name,tuple(q.to_quaternion())
