"""Fit the entire groom to the same 3D head sculpt as the performance."""
from functools import lru_cache
import json
from pathlib import Path
import sys

import numpy as np

SETS = Path(__file__).resolve().parent.parent
sys.path.insert(0,str(SETS))
# The face tools also import one another as command-line scripts. Leave
# the local groom sculpt ahead of the face script of the same name.
sys.path.append(str(SETS/'faces'))
from faces.portrait_uv import OUTPUT
from faces.sculpt import deform, fit


@lru_cache(maxsize=4)
def performance(key):
    """Recover the final neutral face, including the separate eyelid fit."""
    meta = json.loads((OUTPUT/(key+'.json')).read_text())
    offset,count = meta['position']
    xyz = np.fromfile(OUTPUT/(key+'.bin'),'<f4',count=count,offset=offset).reshape(-1,3)
    rest = xyz[:,[0,2,1]]*[1.,-1.,1.]
    before,sculpt,_,_ = fit(key)
    if rest.shape!=before.shape or np.max(abs(rest[16958]-sculpt[16958]))>.0001:
        raise ValueError('Rebuild the neutral face packet before the groom for '+key)
    return before,rest,meta['samples']


def move_roots(anchor, change):
    """Every strand stays on its original triangle as the reference shape changes."""
    indices, weights = anchor
    return np.sum(change[indices]*weights[...,None],axis=1)


def conform(head, locks, parts, bind):
    """The cast archive is untouched. Only the two exported guide packets are fitted."""
    before,after,_ = performance(head.key)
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
        elif mesh.name=='Microphone':
            # Follow the fitted hinge under the transducer. The projecting
            # arm and turned capsule are rigid, even beside a moving chin.
            weight = np.clip((mesh.vertices[:,1]+.067)/.026,0.,1.)
            weight = weight*weight*(3.-2.*weight)
            mesh.vertices += (deform(head.key,mesh.vertices)-mesh.vertices)*weight[:,None]
        else:
            mesh.vertices[:] = deform(head.key,mesh.vertices)


def inspection_fit(member):
    """Apply the neutral sculpt to the in-memory inspection rig only."""
    before,after,_ = performance(member.key)
    head = member.head.data
    if len(head.vertices)!=len(before):
        raise ValueError('Expected the full neutral head for '+member.key)
    head.vertices.foreach_set('co',np.ascontiguousarray(after,dtype='f4').ravel())
    head.update()
