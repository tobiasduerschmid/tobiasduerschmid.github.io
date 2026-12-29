"""Geometry, skinning and the common neutral pose of one crew member."""
import numpy as np
from cast_source import ARCHIVE, SOURCE, FBX, IDENTITIES

EPS = 2.e-6


def skeletal_mesh(fbx):
    shape, = fbx.of_type('Geometry')
    points = shape.find('Vertices').value.reshape(-1,3)*.01
    indices = shape.find('PolygonVertexIndex').value.reshape(-1,3).copy()
    if not np.all(indices[:,2]<0):
        raise ValueError('Expected the original triangulated mesh')
    indices[:,2] = ~indices[:,2]
    uv_layer = shape.find('LayerElementUV')
    uv_table = uv_layer.find('UV').value.reshape(-1,2)
    uv = uv_table[uv_layer.find('UVIndex').value]
    normals = shape.find('LayerElementNormal')
    table = normals.find('Normals').value.reshape(-1,3)
    normal = table[normals.find('NormalsIndex').value]
    material = shape.find('LayerElementMaterial').find('Materials').value
    if len(material)==1:
        material = np.full(len(indices),material[0])
    names = [node.values[1] for node in fbx.of_type('Material')]
    return dict(v=points.astype('f4'),tri=indices.astype('i4'),uv=uv.astype('f4'),
                normal=normal.astype('f4'),mat=material.astype('i2'),materials=np.asarray(names))


def skeleton(fbx):
    bones = {n.value:n.values[1] for n in fbx.of_type('Model') if n.values[2] in ('Root','LimbNode')}
    parents = {bones[a]:bones[b] for a,b in fbx.edges if a in bones and b in bones}
    bind = {n.find('Node').value:n.find('Matrix').value.reshape(4,4).T.copy()
            for n in fbx.of_type('Pose')[0].children if n.label=='PoseNode'}
    # The bind pose contains every influencing bone together with its ancestors.
    # Non-influencing marker bones are omitted from the bind pose by Unreal.
    frames = {}
    for identifier,name in bones.items():
        if identifier not in bind:
            continue
        matrix = bind[identifier]
        matrix[:3,3] *= .01
        frames[name] = matrix
    return frames,parents


def influences(fbx, bone_index):
    rows,cols,weights = [],[],[]
    for link,parent in fbx.edges:
        if parent not in fbx.objects or fbx.objects[link].label!='Model':
            continue
        node = fbx.objects[parent]
        if node.label!='Deformer' or node.values[2]!='Cluster':
            continue
        name = fbx.objects[link].values[1]
        points = node.find('Indexes').value
        scale = node.find('Weights').value
        rows.append(points)
        cols.append(np.full(len(points),bone_index[name]))
        weights.append(scale)
    return dict(w_row=np.concatenate(rows).astype('i4'),w_col=np.concatenate(cols).astype('i2'),
                w_val=np.concatenate(weights).astype('f4'))


def boundary(mesh):
    tri = mesh['tri'][mesh['mat']==0]
    edges = tri[:,[0,1,1,2,2,0]].reshape(-1,2)
    edges,counts = np.unique(np.sort(edges,axis=1),axis=0,return_counts=True)
    return np.unique(edges[counts==1])


def seam(head,body):
    a,b = boundary(head),boundary(body)
    if len(a)!=len(b) or not len(a):
        raise ValueError('Expected matching shoulder edges')
    lengths = np.linalg.norm(head['v'][a,None,:]-body['v'][None,b,:],axis=2)
    links = lengths.argmin(axis=1)
    if lengths.min(axis=1).max()>EPS or len(np.unique(links))!=len(links):
        raise ValueError('MetaHuman head and body belong to different shoulder shapes')
    return np.column_stack([a,b[links]])


def extract(key):
    identity = IDENTITIES[key]
    pair = {part:FBX(SOURCE/f'{identity}_{part.capitalize()}.fbx') for part in ('body','head')}
    frames,parents = {},{}
    for fbx in pair.values():
        joints,tree = skeleton(fbx)
        for name,frame in joints.items():
            if name in frames and not np.allclose(frame,frames[name],atol=.00005):
                raise ValueError('Incompatible neutral frame for '+name)
            frames[name] = frame
        parents.update(tree)
    names = list(frames)
    ids = {name:i for i,name in enumerate(names)}
    packet = dict(bones=np.asarray(names),rest=np.array(list(frames.values())),
                  parent=np.array([ids.get(parents.get(name),-1) for name in names]))
    meshes = {}
    for part,fbx in pair.items():
        mesh = skeletal_mesh(fbx)
        mesh.update(influences(fbx,ids))
        meshes[part] = mesh
        packet.update({part+'_'+name:value for name,value in mesh.items()})
    packet['seam'] = seam(meshes['head'],meshes['body'])
    return packet


def archive(key):
    return ARCHIVE/'source'/(IDENTITIES[key]+'.npz')


def read(key):
    path = archive(key)
    if not path.exists():
        packet = extract(key)
        path.parent.mkdir(exist_ok=True,parents=True)
        np.savez_compressed(path,**packet)
        return packet
    with np.load(path) as data:
        return dict(data)


if __name__=='__main__':
    import sys
    for key in sys.argv[1:] or IDENTITIES:
        packet = read(key)
        print(key,len(packet['bones']),'joints,',len(packet['seam']),'matched edges',flush=True)
        for part in ('head','body'):
            vertices = packet[part+'_v']
            totals = np.bincount(packet[part+'_w_row'],packet[part+'_w_val'], minlength=len(vertices))
            print(part,len(vertices),'vertices',len(packet[part+'_tri']),'faces, weights',totals.min(),totals.max(),flush=True)
