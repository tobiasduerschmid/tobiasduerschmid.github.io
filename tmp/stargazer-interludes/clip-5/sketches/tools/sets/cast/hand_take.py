"""Sample the conversational gestures for the room, including the live renderer."""
from pathlib import Path
import sys
import json
import bpy
import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parent))
from carry_skin import skin,coverage
from carry_take import continuous
from cast_seated import seated,set_controls,package
from cast_source import ARCHIVE,BODY,IDENTITIES
from costumes import Stream,OUTPUT
from crew import load,read
from cut_pose import body,controls
from seat_points import PLACEMENTS
from sit_attitudes import sitting
from sit_pose import marks


def figure(key):
    """The actor's skeleton and the attitudes they take at the table."""
    actor = body.Body(BODY/(IDENTITIES[key]+'.npz'))
    place = PLACEMENTS[key]
    return actor,sitting(key,actor,place.table+place.drop)


def fingers(member,actor,attitudes):
    key = member.key
    for t in marks(key,attitudes):
        plan = {}
        for side in 'lr':
            pose = attitudes.pose(side,t)
            plan['fingers_'+side] = pose.flexion()
            plan['arm_'+side] = pose.target()
        yield dict(controls(actor,member.rig,plan))
        for side in 'lr':
            if plan['arm_'+side].get('_short',0.)>.00001:
                raise ValueError(f'{key} {side} wrist out of reach at {t:.3f}')


def lining(key,capsule,stream):
    """Keep the Captain's skin under the wool when he turns into a sleeve."""
    if key!='captain':
        return {}
    body = read(key)
    x,_,height = body['body_v'].T
    # The lined sleeves cover the underarms through the elbows. Stop
    # short of the cuff and the first row shared with the neck.
    hidden = (abs(x)>.1)&(abs(x)<.38)&(height>1.06)&(height<1.37)
    capsule['covered'] = coverage(body,hidden,stream)
    return {'covered':np.flatnonzero(hidden)}


def build(key,*,directory=ARCHIVE,output=OUTPUT,direction=None,native=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    member = load(bpy.context.scene,key,directory=directory)
    folder = directory/'seated'
    seated(member,directory=folder)
    actor,attitudes = figure(key)
    rows = list(fingers(member,actor,attitudes))
    # A relaxed last joint may have zero rotation. Include it so its distal
    # vertices inherit the moving palm instead of the original seated pose.
    digits = {f'{digit}_0{n}_{side}' for side in 'lr'
              for digit in ('index','middle','ring','pinky','thumb') for n in (1,2,3)}
    names = sorted(digits.union(*(p.keys() for p in rows)))
    poses = continuous([[row.get(n,(1.,0.,0.,0.)) for n in names] for row in rows])
    times = marks(key,attitudes)
    if direction is not None:
        from body_packet import solve,topology
        times,names,posed = solve(member,direction,times,names,poses)
        poses = continuous(posed)
    set_controls(member,dict(zip(names,poses[0],strict=True)))
    stream = Stream()
    # A few vertices on a one-piece suit blend the sleeve and the lap. Keep
    # the seated leg transforms in that skin palette, never in the hand keys.
    with np.load(package(key,folder)) as source:
        original = json.loads(str(source['meta']))['bones']
    extra = sorted(set(original)-set(names))
    rest = np.broadcast_to([original[n] for n in extra],(len(times),len(extra),4))
    bank = np.concatenate([poses,rest],axis=1)
    capsule = skin(member,names+extra,bank,stream,mobile=set(names))
    if direction is not None:
        capsule['torso'] = topology(member,names+extra,stream)
    hold = np.max(np.abs(np.diff(poses,axis=0)),axis=(1,2))<1.e-7
    capsule['hold'] = stream.pack(hold,'u1')
    capsule['times'] = stream.pack(times)
    lining_data = lining(key,capsule,stream)
    stream.write(key+'-hands',capsule,output/'seated')
    target = native if native is not None else folder
    target.mkdir(parents=True,exist_ok=True)
    np.savez_compressed(target/(key+'-hands.npz'),times=times,joints=names,rotations=poses,**lining_data)
    print(key,len(names),'controls,',len(times),'samples,',
          sum(p['index'][1] for p in capsule['parts']),'mobile vertices,',len(stream.data),'bytes',flush=True)


if __name__=='__main__':
    from lounge_direction import lounge
    for key in sys.argv[1:] or IDENTITIES:
        build(key,direction=lounge(key))
