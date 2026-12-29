"""Fit the entire groom to the same 3D head sculpt as the performance."""
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
from faces.sculpt import deform, fit


def move_roots(anchor, change):
    """Every strand stays on its original triangle as the reference shape changes."""
    indices, weights = anchor
    return np.sum(change[indices]*weights[...,None],axis=1)


def conform(head, locks, parts, bind):
    """The cast archive is untouched. Only the two exported guide packets are fitted."""
    before,after,_,_ = fit(head.key)
    if not np.allclose(before,head.v[:len(before)],rtol=0.,atol=1.e-7):
        raise ValueError('Expected the original cast bind shape for '+head.key)
    change = after-before
    for strand in locks:
        p = strand.points
        if strand.name in bind:
            # Short facial hairs translate on the same triangle used for expressions.
            p += move_roots(bind[strand.name],change)[:,None,:]
        else:
            p[:] = deform(head.key,p.reshape(-1,3)).reshape(p.shape)
    for mesh in parts:
        if mesh.name in bind:
            mesh.vertices += move_roots(bind[mesh.name],change)
        else:
            mesh.vertices[:] = deform(head.key,mesh.vertices)


def inspection_fit(member):
    """Apply the neutral sculpt to the in-memory inspection rig only."""
    before,after,_,_ = fit(member.key)
    head = member.head.data
    if len(head.vertices)!=len(before):
        raise ValueError('Expected the full neutral head for '+member.key)
    head.vertices.foreach_set('co',np.ascontiguousarray(after,dtype='f4').ravel())
    head.update()
