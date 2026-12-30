"""The cut patterns tailored to these exact MetaHuman bodies for the second film."""
import numpy as np
from scipy.sparse import csr_matrix, diags, vstack
from scipy.spatial import cKDTree
from cast_pattern import Dress
from cast_drape import shape_sleeve
from cast_skin import bind, mesh_object
from cast_textiles import ClothColours, grain
from cast_response import draft
from cast_fit import refit
from cast_relief import quilt


def sample_field(points,faces,neighbours,source):
    distance,index = neighbours.query(points,k=8)
    influence = (distance+.001)**-2.8
    influence /= influence.sum(1,keepdims=True)
    rows = np.repeat(np.arange(len(points)),index.shape[1])
    basis = csr_matrix((influence.ravel(),(rows,index.ravel())),shape=(len(points),source.shape[0]))
    matrix = basis@source
    # A crease follows its own side of a sleeve when the elbow folds. Filter
    # skinning along the cloth's edges, never across the gap to the torso.
    edges = faces[:,[0,1,1,2,2,0]].reshape(-1,2)
    edges = np.concatenate((edges,edges[:,::-1]))
    rows,cols = edges.T
    span = np.linalg.norm(points[rows]-points[cols],axis=1)
    graph = csr_matrix((1./(.003+span),(rows,cols)),shape=(len(points),)*2)
    degree = np.asarray(graph.sum(1)).ravel()
    adjacent = diags(1./np.maximum(degree,.001))@graph
    for _ in range(4):
        matrix = .39*matrix+.61*(adjacent@matrix)
    matrix.data[matrix.data<.002] = 0.
    matrix.eliminate_zeros()
    matrix.data /= np.repeat(np.asarray(matrix.sum(1)).ravel(),np.diff(matrix.indptr))
    return matrix


def attachment(weights,bones):
    """Attach the collar to the shirt beneath it. Looking aside should not twist a medal."""
    to_index = {name:i for i,name in enumerate(bones)}
    mapping = np.arange(len(bones))
    for i,name in enumerate(bones):
        side = name[-2:]
        if name.startswith(('FACIAL_','neck_','head')):
            mapping[i] = to_index['spine_05']
        elif name.startswith(('thumb_','index_','middle_','ring_','pinky_')):
            mapping[i] = to_index['hand'+side]
        elif name.startswith(('littletoe_','bigtoe_','indextoe_','middletoe_','ringtoe_')):
            mapping[i] = to_index['ball'+side]
    transfer = csr_matrix((np.ones(len(bones)),(np.arange(len(bones)),mapping)),shape=(len(bones),)*2)
    return weights@transfer


def dress(group,name,key,rig,skin,data):
    shoulder = np.unique(data['head_tri'][data['head_mat']==0])
    reference = np.concatenate((data['body_v'],data['head_v'][shoulder]))
    tree = cKDTree(reference)
    weights = vstack((skin.body_weights,skin.head_weights[shoulder]),format='csr')
    weights = attachment(weights,data['bones'])
    colours = ClothColours(key,name)
    clothes = []
    uniform = Dress(key,data)
    uniform.body.remember_arms(rig)
    for label,material,points,faces in uniform.construct(reference,tree):
        taper = key=='captain' and material in ('Uniform','Stitch')
        tailored = shape_sleeve(uniform.body,points) if taper else points
        # Measure the skin before fitting the cloth. The folded edges
        # inherit their own panel's weights, never the opposite sleeve.
        influence = sample_field(points,faces,tree,weights)
        if key=='malik':
            tailored,faces,influence = quilt(label,material,tailored,faces,influence)
        part = mesh_object(group,name+' · '+label,tailored,faces,[colours[material]])
        part['part'] = 'Wardrobe'
        grain(part,tailored)
        bind(part,rig,data['bones'],influence)
        draft(part,tailored,rig,key)
        # Set the final drape after binding, so pressure keys and sleeve
        # weights follow the same pattern in both native and player poses.
        refit(part,key,label,rig)
        clothes.append(part)
    return clothes
