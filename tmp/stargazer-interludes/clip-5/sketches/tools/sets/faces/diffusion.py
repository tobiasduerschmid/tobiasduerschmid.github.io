"""Extend measured complexion along the head mesh into hidden skin.

Geometry is in metres. Edge weights are defined by the spacing of the samples
in millimetres so that the dense eyelid tessellation doesn't shorten a fade.
A screened Laplacian leaves freckles, eyes and fine expression lines in the
source projection. Its output supplies broad colour in the gaps.
"""
import numpy as np
from scipy.sparse import coo_matrix,diags
from scipy.sparse.linalg import spsolve
from portrait_uv import smooth


def surface_operator(points,triangles):
    start = triangles.ravel()
    end = np.roll(triangles,-1,axis=1).ravel()
    lengths = np.linalg.norm(points[start]-points[end],axis=1)*1000.
    edge = 1./np.maximum(1.8,lengths)**2
    weights = coo_matrix((edge,(start,end)),shape=(len(points),)*2).tocsr()
    weights = (weights+weights.T)*.4
    return diags(weights.sum(axis=1).A1)-weights


def diffuse(operator,samples,weights,radius):
    """Minimise colour gradients where there is no trustworthy measurement."""
    data = weights/radius**2
    return spsolve((operator+diags(data)).tocsc(),data[:,None]*samples)


def feather(data,eyes,paint,turn):
    points = data['head_v']
    tri = data['head_tri'][data['head_mat']==0]
    operator = surface_operator(points,tri)
    source = np.c_[paint,turn[:,2]]
    large = diffuse(operator,source,np.ones(len(source)),5.8)
    small = diffuse(operator,source,np.ones(len(source)),1.9)
    x,d,h = (points*1000.-eyes.mean(0)).T
    radius = (eyes[1,0]-eyes[0,0])*.5
    # Reduce the transition width right by a lid or nostril. Fade into the
    # estimated diffuse base much earlier at a shallow cheek or temple.
    local = smooth(1.83,1.21,abs(x)/radius)*smooth(8.,-12.,d)*smooth(-88.,-49.,h)
    blurred = large+(small-large)*local[:,None]
    result = source*smooth(.20,.80,blurred)
    # Never trust a strip of pigment folded across the hair or receiver.
    # Behind the ear and below the mouth the tint comes from adjacent skin.
    paint[:] = result[:,0]
    turn[:,2] = result[:,1]
    return operator


def complexion_base(operator,fit,views,normals,projected,field):
    ref = np.array(fit['mid'])
    size = normals.shape[0]
    basis = field(normals)
    confidence = np.full(size,.033)
    weighted = np.tile(ref,(size,1))*confidence[:,None]
    for name,path,uv,mask in views:
        radiance,alpha = projected(path,uv)
        pigment = radiance / np.exp2(basis@np.asarray(fit[name]))
        # Reject strong directional rims, black contours and reflective
        # hardware, especially those on the unobserved side of the face.
        error = np.log2(np.maximum(pigment/ref,.001))
        spread = np.ptp(error,axis=1)
        agreement = smooth(2.1,.67,abs(error.mean(1)))*smooth(1.72,.6,spread)
        w = (mask*alpha)**2*agreement
        # Limit the excursion where a broad penumbra agrees in both views.
        pigment = ref*np.exp2(np.clip(error,-1.05,.72))
        weighted += w[:,None]*pigment
        confidence += w
    return diffuse(operator,weighted/confidence[:,None],confidence,6.5)
