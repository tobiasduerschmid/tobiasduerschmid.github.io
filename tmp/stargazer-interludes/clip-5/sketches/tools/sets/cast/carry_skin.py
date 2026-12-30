"""Reproduce the actual armature skinning at the UV corners of the seated costume."""
from collections import defaultdict
import numpy as np
from scipy.spatial.transform import Rotation
from scipy.sparse import csr_matrix
from cast_seated import CONTACT
from costumes import uv_corners, surface, xyz
from crew import read

TO_STAGE = np.eye(4)[[0,2,1,3]]
TO_STAGE[2] *= -1.


def binding(rig,names):
    """Static children share their last active ancestor's exact skin transform."""
    lookup = {name:i+1 for i,name in enumerate(names)}
    owners = {}
    def ancestor(b):
        if b is None:
            return 0
        if b.name not in owners:
            owners[b.name] = lookup[b.name] if b.name in lookup else ancestor(b.parent)
        return owners[b.name]
    for b in rig.data.bones:
        ancestor(b)
    return owners


def palette(rig,names,poses,owners):
    count = len(poses)
    bones = rig.data.bones
    frames = np.broadcast_to(np.eye(4),(count,len(names)+1,4,4)).copy()
    complete = {0}
    def solve(name):
        bone = bones[name]
        n = owners[name]
        if n in complete:
            return
        parent = owners[bone.parent.name] if bone.parent else 0
        if parent and parent not in complete:
            solve(names[parent-1])
        q = poses[:,n-1,:]
        rest = np.asarray(bone.matrix_local)
        local = np.broadcast_to(np.eye(4),(count,4,4)).copy()
        local[:,:3,:3] = Rotation.from_quat(q[:,[1,2,3,0]]).as_matrix()
        frames[:,n] = frames[:,parent]@rest@local@np.linalg.inv(rest)
        complete.add(n)
    for name in names:
        solve(name)
    return (TO_STAGE@frames@TO_STAGE.T)[:,:,:3,:]


def neutral(obj):
    count = len(obj.data.vertices)
    keys = obj.data.shape_keys
    shape = keys.key_blocks.get(CONTACT) if keys else None
    points = shape.data if shape is not None else obj.data.vertices
    array = np.empty(count*3,dtype='f4')
    points.foreach_get('co',array)
    return xyz(array.reshape(count,3))


def weights(obj,owners,count):
    lookup = {g.index:owners[g.name] for g in obj.vertex_groups}
    weight = [(v.index,lookup[g.group],g.weight) for v in obj.data.vertices for g in v.groups if g.weight>0.]
    rows,cols,val = np.array(weight).T
    matrix = csr_matrix((val,(rows,cols)),shape=(len(obj.data.vertices),count))
    sums = matrix.sum(axis=1).A1
    if np.any(sums<1.e-5):
        raise ValueError('Missing skin weights on '+obj.name)
    matrix.data /= np.repeat(sums,np.diff(matrix.indptr))
    return matrix


def costume_parts(member):
    yield 'MetaHuman body',[member.body],uv_corners(read(member.key))[0][:,0].astype(int)
    by_finish = defaultdict(list)
    for item in member.wardrobe:
        by_finish[item.active_material['crew_slot']].append(item)
    for finish,parts in by_finish.items():
        yield finish,parts,None


def coverage(body,region,stream):
    """Use the same hidden points on both sides of every body UV split."""
    vertices = uv_corners(body)[0][:,0].astype(int)
    return stream.pack(np.flatnonzero(region[vertices]),'<u2')


def covered(data):
    # Keep the full body. A nondestructive wardrobe mask hides skin inside
    # the sewn armhole when the upper arm lifts beyond the shoulder line.
    x,_,z = data['body_v'].T
    return (x<-.066)&(x>-.284)&(z>1.032)&(z<1.318)


def skin(member,names,poses,stream,*,lift=False,mobile=None):
    from scipy.sparse import vstack
    owners = binding(member.rig,names)
    matrices = palette(member.rig,names,poses,owners)
    moving = np.array([n+1 for n,key in enumerate(names) if mobile is None or key in mobile])
    if len(names)>=255:
        raise ValueError('Carry palette requires more than 8 bits')
    batches = []
    for name,parts,ids in costume_parts(member):
        raw = np.concatenate([neutral(o) for o in parts])
        posed = xyz(np.concatenate([surface(o) for o in parts]))
        blend = vstack([weights(obj,owners,len(names)+1) for obj in parts],format='csr')
        if ids is not None:
            blend,raw,posed = blend[ids],raw[ids],posed[ids]
        active = np.flatnonzero(blend[:,moving].getnnz(axis=1))
        if not len(active):
            continue
        raw = raw[active]
        blend = blend[active]
        check = (blend@matrices[0].reshape(-1,12)).reshape(-1,3,4)
        result = np.einsum('nij,nj->ni',check[:,:,:3],raw)+check[:,:,3]
        gap = np.linalg.norm(result-posed[active],axis=1).max()
        if gap>.000016:
            raise ValueError(f'{name} differs from seated Blender skin by {gap:.7f} m')
        batches.append(dict(name=name,index=stream.pack(active,'<u2'),
            rest=stream.pack(raw),offsets=stream.pack(blend.indptr,'<u4'),
            joints=stream.pack(blend.indices,'u1'),weights=stream.pack(blend.data)))
    packet = dict(parts=batches,palette=stream.pack(matrices),stride=matrices[0].size)
    if not lift:
        return packet
    body = read(member.key)
    packet['covered'] = coverage(body,covered(body),stream)
    return packet
