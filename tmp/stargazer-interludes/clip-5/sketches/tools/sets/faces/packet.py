"""Write the lightweight rest mesh and sparse facial poses used for both lenses."""
from pathlib import Path
import json
import shutil
import sys
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
sys.path.insert(0,str(HERE.parent/'cast'))
from cast_source import ARCHIVE, IDENTITIES
from portrait_uv import DATA, SOURCE, OUTPUT, IDENTITY, bind
from sculpt import fit
from comparison import rest_view, turn_skin
from aperture import fit_lids
from tissues import muscles, clusters, bone_families, complexion

PIVOTS = ['root','neck_01','neck_02','head']


def xyz(points):
    return np.asarray(points)[:,[0,2,1]]*[1.,1.,-1.]


class Stream:
    """All offsets are bytes. Round each block to a 4-byte boundary."""
    def __init__(self):
        self.data = bytearray()

    def pack(self,array,dtype='<f4'):
        block = np.asarray(array,dtype=dtype)
        self.data.extend(bytes(-len(self.data)%4))
        offset = len(self.data)
        self.data.extend(block.tobytes())
        return [offset, block.size]

    def write(self,name,meta,output=OUTPUT):
        output.mkdir(exist_ok=True,parents=True)
        for ext,content in [('bin',self.data),('json',json.dumps(meta,separators=(',',':'),allow_nan=False).encode())]:
            dst = output/(name+'.'+ext)
            tmp = dst.with_suffix('.part')
            tmp.write_bytes(content)
            tmp.replace(dst)


def study(key):
    name = IDENTITIES[key]
    with np.load(ARCHIVE/'source'/(name+'.npz')) as npz:
        data = dict(npz)
    data['head_v'] = fit(key)[1].copy()
    fit_lids(data,key)
    uv,paint,eyes,rings = bind(data,key)
    colors = complexion(data,eyes,rings)
    ao = np.load(DATA/(key+'-visibility.npy'))
    colors[:,0] *= np.maximum(.06,ao)**.95
    muscles_for_face = muscles(data,eyes,rings)
    # The MetaHuman neutral expression is wide awake. Each performer rests
    # part-way down the arc, keeping the full range to a closed eyelid.
    relax = .012
    muscles_for_face['restLids'] = muscles_for_face['blink']*relax
    muscles_for_face['blink'] = muscles_for_face['blink']*(1.-relax)
    return data,uv,paint,colors,eyes,rings,muscles_for_face


def export(key):
    data,uv,paint,colors,eyes,rings,poses = study(key)
    names = data['bones'].tolist()
    centers = [data['rest'][names.index(b),:3,3] for b in PIVOTS]
    reduction = np.eye(len(PIVOTS))[bone_families(data,PIVOTS)]
    skin = clusters(data)@reduction
    if abs(skin.sum(axis=1)-1.).max()>.01:
        raise ValueError('Missing joint weights')
    skin /= skin.sum(axis=1,keepdims=True)
    stream = Stream()
    tri = data['head_tri']
    # Preserve UE slots. Replace masked eyelash cards with separate fine
    # filaments. Each sclera now has a single shaded cornea.
    parts = {str(slot):stream.pack(tri[data['head_mat']==slot],'<u2') for slot in (0,1,3,4)}
    shapes = {}
    for label,delta in poses.items():
        micro = np.rint(xyz(delta)*1.e6)
        use = np.where(abs(micro).max(axis=1)>5)[0]
        if np.max(abs(micro))>=32767:
            raise ValueError(label)
        shapes[label] = [stream.pack(use,'<u2'),stream.pack(micro[use],'<i2')]
    samples = {view:rest_view(key,data['head_v'],eyes,view=='front')[0] for view in ('front','turn')}
    meta = dict(name=IDENTITIES[key],position=stream.pack(xyz(data['head_v'])),
                turning=stream.pack(turn_skin(key,data['head_v'],eyes)),samples=samples,
                uv=stream.pack(uv),tint=stream.pack(np.c_[paint,colors]),
                joints=xyz(centers).tolist(),eyes=xyz(eyes*.001).tolist(),
                skin=stream.pack(skin),components=parts,shapes=shapes,
                rings=[row.tolist() for row in rings],teeth=[24049,28295],
                texture=key+'.png')
    stream.write(key,meta)
    source = IDENTITY[key]+'-master.png'
    shutil.copyfile(SOURCE/source,OUTPUT/meta['texture'])
    shutil.copyfile(SOURCE/(key+'-turn.png'),OUTPUT/(key+'-turn.png'))
    print(key,len(tri),'triangles',len(poses),'controls',len(stream.data),'bytes')


if __name__=='__main__':
    for who in sys.argv[1:] or IDENTITIES:
        export(who)
