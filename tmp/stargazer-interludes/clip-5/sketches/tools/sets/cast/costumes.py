"""Pack the same native clothes and body geometry for both live and master rendering."""
from collections import defaultdict
from pathlib import Path
import sys

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE),str(HERE.parent/'faces')]
from assemble_cast import surface
from cast_source import ARCHIVE, IDENTITIES, ROOT, TONE
from cast_skin import clusters
from cast_yarn import add_weaves
from cast_response import changes,calibration,ROLL
from cast_shade import solids, visibility
from crew import load, read
from packet import Stream, PIVOTS, xyz
from tissues import bone_families

OUTPUT = ROOT/'sketches/assets/clip5/costumes'


def triangles(obj):
    flat = np.empty(len(obj.data.loops),dtype='i4')
    obj.data.loops.foreach_get('vertex_index',flat)
    if len(flat)!=3*len(obj.data.polygons):
        raise ValueError(f'{obj.name} needs triangulation before packing')
    return flat.reshape(-1,3)


def uv_corners(data):
    """Split UV seams in exactly the same order for the costume and its actions."""
    index = data['body_tri'].ravel()
    uv = data['body_uv']-[1.,0.]
    corners,lookup = np.unique(np.column_stack((index,uv)),axis=0,return_inverse=True)
    return corners,lookup


def body_skin(data,member,stream,owners,edge_surface):
    """Retain every body triangle and split UV corner. Mirror the head skinning at the join."""
    head_edge,body_edge = data['seam'].T
    points = surface(member.body)
    if np.abs(points[body_edge]-edge_surface[head_edge]).max()>.000005:
        raise ValueError('Arm pose affected the head seam')
    points[body_edge] = edge_surface[head_edge]
    reduction = np.eye(len(PIVOTS))[owners]
    weights = clusters(data,'body')@reduction
    weights[body_edge] = clusters(data,'head')[head_edge]@reduction
    sums = weights.sum(1,keepdims=True)
    if np.abs(sums-1.).max()>.01:
        raise ValueError('Missing neutral body weights')
    weights /= sums
    # The original UV tile is 1002. A duplicate at a UV seam keeps its corner split.
    corners,lookup = uv_corners(data)
    ids = corners[:,0].astype(int)
    if len(ids)>=65536:
        raise ValueError('Split UV body exceeds 16-bit index range')
    mobile = np.flatnonzero(weights[ids,1:].max(1)>0.)
    return dict(position=stream.pack(xyz(points[ids])),
                uv=stream.pack(np.rint(corners[:,1:]*65535),'<u2'),
                triangles=stream.pack(lookup,'<u2'),
                skin=stream.pack(weights[ids[mobile]]),
                moving=stream.pack(mobile,'<u2'))


def batch_cloth(material,parts,stream,tree):
    """Store fabric at 16-bit precision within each material's own bounding box."""
    offset = 0
    vertices,faces = [],[]
    for obj in parts:
        points = surface(obj)
        vertices.append(points)
        faces.append(triangles(obj)+offset)
        offset += len(points)
    indices = np.concatenate(faces)
    points = np.concatenate(vertices)
    ambient = visibility(tree,points,indices)
    points = xyz(points)
    if offset>=65536 or not np.isfinite(points).all():
        raise ValueError('Invalid costume geometry for '+material.name)
    origin = points.min(0)
    scale = np.maximum(np.ptp(points,axis=0),1.e-7)/65535.
    packed = np.rint((points-origin)/scale)
    return dict(name=material['crew_slot'],type=material['crew_material'],
                colour=list(material.diffuse_color)[:3],roughness=material.roughness,
                metallic=material.metallic,origin=origin.tolist(),scale=scale.tolist(),
                position=stream.pack(packed,'<u2'),triangles=stream.pack(indices,'<u2'),
                ambient=stream.pack(ambient,'u1'),collar=changes(parts,stream))


def export(key,sitting=False,*,directory=ARCHIVE,output=OUTPUT):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    actor = load(bpy.context.scene,key,directory=directory)
    data = read(key)
    posed_skin = data['head_v']
    if sitting:
        from cast_seated import seated
        marks = seated(actor,directory=directory/'seated')
    else:
        neutral = surface(actor.head)
        actor.standing()
        shift = surface(actor.head)-neutral
        posed_skin = posed_skin+shift
    stream = Stream()
    owners = bone_families(data,PIVOTS)
    owner = dict(zip(data['bones'],owners))
    body = body_skin(data,actor,stream,owners,posed_skin)
    wardrobe = defaultdict(list)
    for item in actor.wardrobe:
        if any(owner[group.name] for group in item.vertex_groups):
            raise ValueError('Neck would pull on '+item.name)
        wardrobe[item.active_material].append(item)
    all_meshes = [actor.head,actor.body,*actor.wardrobe]
    tree = solids((surface(obj),triangles(obj)) for obj in all_meshes)
    pieces = [batch_cloth(m,p,stream,tree) for m,p in wardrobe.items()]
    packet = dict(name=IDENTITIES[key],tone=TONE[key],body=body,wardrobe=pieces)
    if sitting:
        packet['seating'] = marks
    else:
        # The FBX splits the shoulders between body and head. Use exactly
        # the relaxed armature's residual on the upper side of the seam.
        active = np.flatnonzero(np.max(np.abs(shift),axis=1)>.0000005)
        packet['standing'] = [stream.pack(active,'<u2'),stream.pack(xyz(shift[active]))]
    if key in ROLL:
        packet['roll'] = [*calibration(key),ROLL[key][2]]
    add_weaves(packet)
    stream.write(key,packet,output/'seated' if sitting else output)
    print(key,len(pieces),'finishes,',body['moving'][1],'mobile skin points,',len(stream.data),'bytes',flush=True)


if __name__=='__main__':
    args = sys.argv[1:]
    for key in [a for a in args if a!='--seated'] or IDENTITIES:
        export(key,'--seated' in args)
