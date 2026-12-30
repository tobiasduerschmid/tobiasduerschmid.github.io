"""Write the lightweight rest mesh and sparse facial poses used for both lenses."""
from pathlib import Path
import json
import shutil
import sys
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
sys.path.insert(0,str(HERE.parent/'cast'))
sys.path.insert(0,str(HERE.parent/'complexion'))
from reflectance import fit_views, surface, field, projected
from diffusion import feather, complexion_base
from cast_source import ARCHIVE, IDENTITIES
from portrait_uv import DATA, SOURCE, OUTPUT, IDENTITY, bind
from sculpt import fit
from enamel import contour_incisors, oral_tissues, inner_mouth
from microphone import recover_jaw
from tissue_fields import albedo_stops
from lid_contour import curve_lids
from lid_contact import roll_margin
from lid_glide import horizontal_gaze
from skin_regions import opposite
from comparison import rest_view, turn_skin
from aperture import fit_lids
from lid_rest import finish_rest
from blink_interaction import corrections
from articulation import LipContact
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


def register_skin(data,eyes,rings,key,uv,paint,colors):
    points = xyz(data['head_v'])
    tri = data['head_tri'][data['head_mat']==0]
    turn = turn_skin(key,data,rings,eyes)
    operator = feather(data,eyes,paint,turn)
    front_path = SOURCE/(IDENTITY[key]+'-master.png')
    turn_path = SOURCE/(key+'-turn.png')
    exposure = fit_views(key,points,tri,xyz(eyes*.001),np.c_[paint,colors],uv,turn,front_path,turn_path)
    data['exposure'] = exposure
    views = [('front',front_path,uv,paint),('turn',turn_path,turn[:,:2],turn[:,2])]
    normals = surface(points,tri)[0]
    base = complexion_base(operator,exposure,views,normals,projected,field)
    if key=='mara':
        base = recover_jaw(operator,points,normals,views,exposure,base)
    data['base'] = base
    data['quarter'] = turn


def acting(folder,key,n):
    # The packed player and editable Blender rig use the same basis. Leave
    # the two globes out of speech. They follow independent aiming joints.
    with np.load(folder/(key+'-acting.npz')) as bank:
        values = bank['shapes']
        result = {}
        for name,motion in zip(bank['names'],values):
            delta = np.zeros((n,3),'f4')
            delta[:len(motion)] = motion*1.e-6
            result[str(name)] = delta
        return result


def study(key,bank=None):
    name = IDENTITIES[key]
    with np.load(ARCHIVE/'source'/(name+'.npz')) as npz:
        data = dict(npz)
    data['head_v'] = fit(key)[1].copy()
    contour_incisors(data)
    fit_lids(data,key)
    uv,paint,eyes,rings = bind(data,key)
    colors = complexion(data,eyes,rings)
    ao = np.load(DATA/(key+'-visibility.npy'))
    colors[:,0] *= np.maximum(.06,ao)**.95
    register_skin(data,eyes,rings,key,uv,paint,colors)
    muscles_for_face = muscles(data,eyes,rings)
    # The MetaHuman neutral expression is wide awake. Each performer rests
    # part-way down the arc, keeping the full range to a closed eyelid.
    relax = .012
    muscles_for_face['restLids'] = muscles_for_face['blink']*relax
    muscles_for_face['blink'] = muscles_for_face['blink']*(1.-relax)
    for apply in (finish_rest,curve_lids,roll_margin,horizontal_gaze):
        apply(key,data['head_v'],eyes,rings,muscles_for_face)
    if bank is not None:
        gestures = acting(bank,key,len(data['head_v']))
        muscles_for_face.update(gestures)
        triangles = data['head_tri'][data['head_mat']==0]
        muscles_for_face.update(corrections(data['head_v'], triangles, rings, gestures))
    return data,uv,paint,colors,eyes,rings,muscles_for_face


def export(key,bank=DATA,output=OUTPUT):
    data,uv,paint,colors,eyes,rings,poses = study(key,bank)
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
    turn = data['quarter']
    pinna=clusters(data)@np.array(['_Ear' in n for n in data['bones']],float)
    tissue=np.c_[paint,colors]
    # Eyes and inner cheek are disjoint. Their shared wetness channel
    # carries positive values for eyelids and negative for the buccal wall.
    tissue[:,3] -= inner_mouth(data,rings[2])
    tissue[24049:28295]=oral_tissues(data)
    margin=LipContact(data)
    meta = dict(pinna=stream.pack(pinna),name=IDENTITIES[key],position=stream.pack(xyz(data['head_v'])),
                complexionBase=stream.pack(data['base']),
                turning=stream.pack(turn),reverse=stream.pack(opposite(data,eyes,turn)),samples=samples,
                uv=stream.pack(uv),tint=stream.pack(tissue),
                joints=xyz(centers).tolist(),eyes=xyz(eyes*.001).tolist(),
                skin=stream.pack(skin),components=parts,shapes=shapes,
                aperture=[margin.upper.tolist(),margin.lower.tolist()],
                rings=[row.tolist() for row in rings],teeth=[24049,28295],
                texture=key+'.png')
    meta['cartilage'] = stream.pack(np.load(DATA/(key+'-cartilage.npy')))
    meta['albedoStops'] = stream.pack(albedo_stops(key,xyz(data['head_v']),xyz(eyes)))
    stream.write(key,meta,output)
    source = IDENTITY[key]+'-master.png'
    shutil.copyfile(SOURCE/source,output/meta['texture'])
    shutil.copyfile(SOURCE/(key+'-turn.png'),output/(key+'-turn.png'))
    print(key,len(tri),'triangles',len(poses),'controls',len(stream.data),'bytes')


if __name__=='__main__':
    for who in sys.argv[1:] or IDENTITIES:
        export(who)
