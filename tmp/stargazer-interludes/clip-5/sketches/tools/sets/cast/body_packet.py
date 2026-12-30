"""Link the torso parent and the shoulder portion of the detailed head to the seated skin."""
import numpy as np
from carry_skin import binding
from crew import read
from body_solve import PerformanceRig


def solve(member,direction,times,names,poses):
    rest = {b.name:np.asarray(b.matrix_local,dtype=float) for b in member.rig.data.bones}
    rig = PerformanceRig(rest,direction.clearance)
    return rig.performance(direction,times,names,poses)


def topology(member,names,stream):
    """Pose only the small residual weights that do not move with the fifth spine joint.

    The head is already posed on the upper spine before eye and jaw deformation.
    Some vertices at the shoulder seam are shared with the clavicle and upper back.
    Add the difference once, matching the same native armature as the garment.
    """
    data = read(member.key)
    owners = binding(member.rig,names)
    root = owners['spine_05']
    if root==0:
        raise ValueError('Missing thorax control')
    mapping = np.array([owners[str(n)] for n in data['bones']])
    parents = mapping[data['head_w_col']]
    rows = data['head_w_row']
    amounts = data['head_w_val']
    mask = (parents!=root)&(amounts>1.e-7)
    if np.any(parents[mask]==0):
        raise ValueError('Unbound shoulder weight on '+member.key)
    group,lookup = np.unique(np.stack([rows[mask],parents[mask]],axis=1),axis=0,return_inverse=True)
    total = np.bincount(lookup.ravel(),weights=amounts[mask])
    return dict(spine=int(root),points=stream.pack(group[:,0],'<u2'),
                owners=stream.pack(group[:,1],'u1'),weights=stream.pack(total))
