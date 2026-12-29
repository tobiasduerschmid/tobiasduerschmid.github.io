"""Static contact shadows for the fitted folds, metal tabs and under straps."""
import numpy as np
from mathutils.bvhtree import BVHTree
from scipy.sparse import csr_matrix
from cut_pose import cloth


def solids(parts):
    corners,faces = [],[]
    offset = 0
    for position,index in parts:
        corners.append(position)
        faces.append(index+offset)
        offset += len(position)
    return BVHTree.FromPolygons(np.concatenate(corners).tolist(),np.concatenate(faces).tolist(),
                                all_triangles=True)


def visibility(tree,points,faces,count=17):
    """Cosine-weight a short hemisphere. Its radius scales from a buckle to a whole sleeve."""
    n = cloth.normals(points,faces)
    t = np.cross(n,np.where((abs(n[:,2])>.9)[:,None],[0.,1.,0.],[0.,0.,1.]))
    t /= np.maximum(np.linalg.norm(t,axis=1,keepdims=True),1.e-9)
    b = np.cross(n,t)
    phase = np.random.default_rng(7103).uniform(0.,2.*np.pi,len(points))
    origins = (points+n*.00019).tolist()
    ray = tree.ray_cast
    received = np.ones(len(points))
    reach = .091
    for i in range(count):
        around = phase+i*2.39996
        elev = (i+.5)/count
        direction = (np.cos(around)[:,None]*t+np.sin(around)[:,None]*b)*np.sqrt(elev)+n*np.sqrt(1.-elev)
        for j,(start,way) in enumerate(zip(origins,direction.tolist())):
            distance = ray(start,way,reach)[3]
            if distance is not None:
                received[j] -= (.84/count)*(1.-distance/reach)**2
    # A single adjacency pass removes Monte Carlo speckle without crossing seams.
    edge = faces[:,[0,1,1,2,2,0]].reshape(-1,2)
    matrix = csr_matrix((np.ones(len(edge)),(edge[:,0],edge[:,1])),shape=(len(points),)*2)
    neighbours = (matrix@received)/np.maximum(1.,np.asarray(matrix.sum(1)).ravel())
    return np.rint(255*np.clip(.33*received+.67*neighbours,.15,1.)).astype('u1')
