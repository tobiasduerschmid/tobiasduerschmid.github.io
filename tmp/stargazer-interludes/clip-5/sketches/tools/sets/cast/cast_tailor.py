"""Take in a finished jacket: sleeves and chest come closer to the body they are worn on.

  blend.sh light cast_tailor.py <key> …     reads film/blender/cast/<Name>.blend, writes film/blender/cast/tailored/<Name>.blend

The cut stood about 20 mm off the arms all round, which reads as padding.
Every point of the jacket moves part of the way towards the nearest skin,
never closer than 7 mm; trims sewn to the jacket follow the cloth under them.
Point order, weights, seams and the collar's shape keys are untouched.
"""
from pathlib import Path
import shutil
import sys
import bpy
import numpy as np
from scipy.sparse import csr_matrix
from scipy.spatial import cKDTree

sys.path.insert(0,str(Path(__file__).resolve().parent))
from cast_source import ARCHIVE,IDENTITIES

STAGE = ARCHIVE/'tailored'
# Part of the gap that is taken in on the sleeves and over the chest.
TAKE_IN = {'captain':(.5,.22),'malik':(.5,.15)}
CLOSEST = .007


def ease(t):
    t = np.clip(t,0.,1.)
    return t*t*(3.-2.*t)


def coordinates(block,count):
    values = np.empty(count*3,dtype='f4')
    block.foreach_get('co',values)
    return values.reshape(-1,3).astype(float)


def move(obj,delta):
    count = len(obj.data.vertices)
    keys = obj.data.shape_keys
    blocks = [k.data for k in keys.key_blocks] if keys else []
    for block in [obj.data.vertices,*blocks]:
        values = coordinates(block,count)+delta
        block.foreach_set('co',values.astype('f4').ravel())
    obj.data.update()


def tailor(key):
    name = IDENTITIES[key]
    STAGE.mkdir(exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(ARCHIVE/(name+'.blend')))
    objects = [o for o in bpy.data.objects if o.type=='MESH']
    body, = [o for o in objects if o.get('part')=='Body']
    jacket, = [o for o in objects if o.name.endswith(' · Jacket')]
    rig, = [o for o in bpy.data.objects if o.type=='ARMATURE']
    shoulder = rig.data.bones['upperarm_l'].head_local
    skin = coordinates(body.data.vertices,len(body.data.vertices))
    cloth = coordinates(jacket.data.vertices,len(jacket.data.vertices))
    distance,nearest = cKDTree(skin).query(cloth)
    x,z = abs(cloth[:,0]),cloth[:,2]
    sleeves,chest = TAKE_IN[key]
    # Nothing moves under the shoulder boards or at the collar.
    arm = ease((x-shoulder.x-.035)/.06)
    front = ease((shoulder.z-.045-z)/.06)*(1.-arm)
    part = sleeves*arm+chest*front
    wanted = np.maximum(np.minimum(distance,CLOSEST),distance*(1.-part))
    gap = cloth-skin[nearest]
    delta = gap*((wanted-distance)/np.maximum(distance,1.e-6))[:,None]
    # A fold keeps its shape: neighbours move alike.
    edges = np.empty(2*len(jacket.data.edges),dtype='i4')
    jacket.data.edges.foreach_get('vertices',edges)
    a,b = edges.reshape(-1,2).T
    links = csr_matrix((np.ones(2*len(a)),(np.r_[a,b],np.r_[b,a])),shape=(len(cloth),)*2)
    degree = np.maximum(1.,np.asarray(links.sum(1)).ravel())[:,None]
    for _ in range(16):
        delta = .4*delta+.6*(links@delta)/degree
    move(jacket,delta)
    tree = cKDTree(cloth)
    for item in objects:
        if item in (body,jacket) or item.get('part')=='Head':
            continue
        points = coordinates(item.data.vertices,len(item.data.vertices))
        away,under = tree.query(points)
        follow = ease((.03-away)/.015)[:,None]
        if follow.max()>0.:
            move(item,delta[under]*follow)
    after = cKDTree(skin).query(coordinates(jacket.data.vertices,len(cloth)))[0]
    on = arm>.9
    print(key,'sleeve gap %.1f -> %.1f mm (median), least %.1f mm; moved at most %.1f mm'%(
        1000.*np.median(distance[on]),1000.*np.median(after[on]),1000.*after.min(),
        1000.*np.linalg.norm(delta,axis=1).max()),flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(STAGE/(name+'.blend')),copy=True)
    # The rest of a cast folder that the builders expect beside the .blend.
    (STAGE/'seated').mkdir(exist_ok=True)


def fit(key):
    """Seat the tailored jacket and pack everything the player needs, all inside the stage."""
    from assemble_seated import assemble
    from costumes import export
    from hand_take import build
    from lounge_direction import lounge
    assemble(key,directory=STAGE)
    export(key,directory=STAGE,output=STAGE/'player')
    export(key,True,directory=STAGE,output=STAGE/'player')
    build(key,directory=STAGE,output=STAGE/'player',direction=lounge(key),native=STAGE/'seated')


def activate(keys):
    """Install the staged files; each replaced file is kept beside it under before/."""
    from cast_source import ROOT
    from hand_finish import keep
    player = ROOT/'sketches/assets/clip5/costumes'
    jobs = []
    for key in keys:
        name = IDENTITIES[key]
        jobs += [(STAGE/(name+'.blend'),ARCHIVE/(name+'.blend')),
                 (STAGE/'seated'/(name+'.npz'),ARCHIVE/'seated'/(name+'.npz')),
                 (STAGE/'seated'/(key+'-hands.npz'),ARCHIVE/'seated'/(key+'-hands.npz'))]
        for base in (key,'seated/'+key,'seated/'+key+'-hands'):
            jobs += [(STAGE/'player'/(base+ext),player/(base+ext)) for ext in ('.bin','.json')]
    for source,_ in jobs:
        if not source.is_file() or source.stat().st_size==0:
            raise ValueError('Missing staged file '+str(source))
    for source,destination in jobs:
        keep(destination)
        shutil.copy2(source,destination)
    print('Installed the tailored',*keys)


if __name__=='__main__':
    args = sys.argv[1:]
    keys = [a for a in args if a in IDENTITIES]
    if '--activate' in args:
        activate(keys)
    else:
        for key in keys:
            if '--fit' in args:
                fit(key)
            else:
                tailor(key)
