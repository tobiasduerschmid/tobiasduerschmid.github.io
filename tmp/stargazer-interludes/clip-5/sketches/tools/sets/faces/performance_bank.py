"""Portable MetaHuman take compiler. Run with rig_sdk.py's evaluator built.

The joint solve and exact skinning are offline. Retain a basis for the motion
that actually occurs on this particular performer, plus independently
playable action units. Both applications evaluate identical quantized poses.
Do not project a new voice onto an existing clip's limited span. Compile the
new recording once from its own control curves.
"""
from dataclasses import dataclass
import numpy as np
from scipy.linalg import eigh

import diction
from articulation import sounds, envelopes, controls, engage, LipContact
from portrait_uv import smooth
from rig_motion import Retarget


@dataclass(frozen=True)
class Recording:
    number: int
    start: float
    length: float
    phones: str
    take: dict


def evaluate(engine,curves,n):
    delta,maps = engine.rig.evaluate(curves,n)
    return engine.affine(delta),maps


def wrinkles(rig,maps):
    signals = {}
    parts = dict(furrow=('browsDown',),forehead=('browsRaiseInner','browsRaiseOuter'),
                 crow=('squintInner','cheekRaiseUpper','cheekRaiseOuter'),
                 folds=('noseWrinkler','smile','cheekRaiseInner','mouthStretch'))
    for side in ('L','R'):
        for region,features in parts.items():
            ids = [i for i,name in enumerate(rig.maps) if 'color.' in name
                   and any(name.endswith('_'+f+'_'+side) for f in features)]
            signals[region+side] = np.clip(maps[:,ids].max(1),0.,1.)
    return signals


# Bilateral acting layers are named separately for subtle asymmetry. The eye
# aperture itself is fitted to the portrait and has its own orbital controls.
ACTIONS = {
    'lift': {'mouthCornerPull':.58,'mouthSharpCornerPull':.14,'mouthDimple':.12,
             'eyeCheekRaise':.28,'noseNasolabialDeepen':.21},
    'sink': {'mouthCornerDepress':.69,'jawChinRaiseD':.17},
    'worry': {'browRaiseIn':.76,'browDown':.13},
    'question': {'browRaiseOuter':.83,'browLateral':.11},
    'knit': {'browDown':.69,'eyeSquintInner':.25},
    'breathe': {'noseNostrilDilate':.47,'noseNasolabialDeepen':.06},
    'resolve': {'mouthLipsPress':.43,'mouthDimple':.12,'jawChinRaiseD':.36},
    'cheek': {'eyeCheekRaise':.76,'noseNasolabialDeepen':.46,'noseWrinkle':.10},
}


def actions(engine,contact,mouth):
    names,slots = [],{}
    count = len(ACTIONS)*2
    for name,controls_here in ACTIONS.items():
        for side in 'LR':
            for stem,amount in controls_here.items():
                slots.setdefault(stem+side,np.zeros(count))[len(names)] = amount
            names.append(name+side)
    matrices,_ = evaluate(engine,slots,count)
    shapes = engine.motion(matrices)[:,:28295].copy()
    shapes[:,:len(mouth.guard),1:] *= mouth.guard[None,:,None]
    # Acting independently over speech must preserve an existing seal.
    change = (contact.gaps(shapes)-contact.neutral).astype('f4')
    shapes[:,contact.ids,2] -= change@contact.field
    return names,shapes


def dialogue_motion(engine,contact,record,level,out,mouth):
    take = record.take
    count,fps = take['count'],take['fps']
    if abs(record.length-count/fps)>.10 or take['duration']!=record.length:
        raise ValueError('Changed speech duration on line '+str(record.number))
    lead = 6
    frames = len(out)
    # The solved minimum of the lip gap leads the centre of the annotated
    # closure by ~30 ms. Keep a slight visual lead ahead of the sound.
    sec = (np.arange(frames)-lead)/fps+.021
    phones = list(sounds(record.phones,record.length))
    active,seal = envelopes(sec,phones,record.length)
    raw = take['channels']
    live = slice(lead,lead+count)
    c = engage(controls(raw),seal[live])
    accents = diction.envelopes(sec[live],phones,seal[live])
    purse,_,tip,unvoiced = accents
    diction.shape_controls(c,purse,tip,unvoiced)
    aff,wrinkle = evaluate(engine,c,count)
    idx = np.clip(np.arange(frames)-lead,0,count-1)
    for i in range(0,frames,36):
        subset = slice(i,i+36)
        out[subset] = engine.motion(aff[idx[subset]])[:,:28295]
    # Pose in the actor's space before the lead and tail are faded.
    # Extend the first and last pressure samples with their source poses.
    out *= np.float32(level)
    mouth.finish(engine,c,out[live],level,contact,accents)
    out[:lead] = out[lead]
    out[lead+count:] = out[lead+count-1]
    out *= active[:,None,None].astype('f4')
    correction = contact.resolve(out,seal)
    mouth.support.resolve(out)
    # Measured blinks are exported separately. The runtime coordinates
    # them with listening and changing gaze, including the lid follow-through.
    blink = np.mean([raw.get('eyeBlink'+s,np.zeros(count)) for s in 'LR'],axis=0)
    layer = {name:values[idx]*active for name,values in wrinkles(engine.rig,wrinkle).items()}
    layer['solvedBlink'] = blink[idx]*active
    return dict(n=record.number,fps=fps,start=round(record.start+sec[0],7),
                onset=record.start,end=record.start+record.length,until=round(record.start+sec[-1],7),
                channels=layer),seal,correction


def basis_for(frames,contact,rank,blade):
    # Use a spatial sketch to make the eigensolve affordable. Fit every
    # vertex to the resulting temporal basis, holding out the rest for QA.
    vertices = np.unique(np.r_[np.arange(0,28295,13),contact.upper,contact.lower,
                               contact.ids[::5],np.arange(24049,28295,7),blade])
    subsample = frames[:,vertices].reshape(len(frames),-1)
    covariance = (subsample@subsample.T).astype('f8')
    _,u = eigh(covariance,subset_by_index=(len(frames)-rank,len(frames)-1),check_finite=False)
    u = u[:,::-1].astype('f4')
    unit = np.max(abs(u),axis=0)
    rows = frames.reshape(len(frames),-1)
    poses = ((u*unit).T@rows).reshape(-1,28295,3)
    return np.round(u/unit,6),poses


def quantize(poses):
    q = np.rint(1.e6*poses)
    if not np.isfinite(q).all() or np.max(abs(q))>32766:
        raise ValueError('A pose is too large for signed micrometres')
    q[np.max(abs(q),axis=2)<=5] = 0
    return q.astype('<i2')


def residual(frames,basis,coefficients,contact,seal):
    # Reread the actual representation, not the unquantized SVD.
    rows = basis.astype('f4').reshape(len(basis),-1)*1.e-6
    total,maximum,lip,sealed,sq = 0.,0.,0.,0.,0.
    for i in range(0,len(frames),32):
        s = slice(i,i+32)
        result = (coefficients[s]@rows).reshape(-1,28295,3)
        error = (frames[s]-result)*1.e3
        lengths = np.sum(error**2,axis=2)
        total += float(lengths.sum())
        maximum = max(maximum,float(lengths.max()))
        diff = contact.gaps(frames[s])-contact.gaps(result)
        lip = max(lip,1.e3*abs(diff).max())
        closed = seal[s]>.97
        if closed.any():
            sealed = max(sealed,1.e3*contact.gaps(result[closed]).max())
        sq += lengths.size
    return np.sqrt(total/sq), np.sqrt(maximum),lip,sealed


def compile_bank(rig,archive,sculpt,records,level,rank=48):
    fitted = {**archive,'head_v':sculpt}
    engine = Retarget(rig,fitted)
    contact = LipContact(fitted)
    mouth = diction.Dentition(fitted)
    sizes = [r.take['count']+16 for r in records]
    tracks,spans = [],[]
    total = sum(sizes)
    frames = np.empty((total,28295,3),dtype='f4')
    closure,correction = np.empty((2,total))
    i = 0
    for record,n in zip(records,sizes):
        s = slice(i,i+n)
        line,closure[s],correction[s] = dialogue_motion(engine,contact,record,level,frames[s],mouth)
        spans.append(s)
        tracks.append(line)
        i += n
    print('Solved',total,'frames,',int(np.sum(closure>.97)),'labial holds, mm offset p95 and max',
          np.round(1000.*np.quantile(correction,[.95,1]),3),flush=True)
    weights,poses = basis_for(frames,contact,min(rank,total),mouth.blade)
    packed = quantize(poses)
    error = residual(frames,packed,weights,contact,closure)
    print('Replayed RMS, worst vertex, gap error, positive gap at seal (mm)',np.round(error,4),flush=True)
    action_names,action_shapes = actions(engine,contact,mouth)
    labels = ['voice%02d'%i for i in range(len(poses))]
    for line,span in zip(tracks,spans):
        line['channels'].update(zip(labels,weights[span].T))
        line['channels'] = {k:np.round(v.astype(float),6).tolist() for k,v in line['channels'].items()}
    return tracks,action_names+labels,np.concatenate((quantize(action_shapes),packed)),error
