"""Sample the conversational gestures for the room, including the live renderer."""
from pathlib import Path
import sys
import json
import bpy
import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parent))
from carry_skin import skin
from carry_take import continuous
from cast_seated import seated,set_controls,package,DIRECTORY
from cast_source import BODY,IDENTITIES
from costumes import Stream,OUTPUT
from crew import load
from cut_pose import body,controls
from hand_pose import marks,gesture
from seat_points import PLACEMENTS
from seat_solve import arm


def fingers(member):
    key = member.key
    actor = body.Body(BODY/(IDENTITIES[key]+'.npz'))
    place = PLACEMENTS[key]
    for t in marks(key):
        plan = {}
        for side in 'lr':
            pose = gesture(key,side,t)
            plan['fingers_'+side] = pose.flexion()
            plan['arm_'+side] = arm(actor,side,pose,place.table+place.drop)
        yield dict(controls(actor,member.rig,plan))
        for side in 'lr':
            if plan['arm_'+side].get('_short',0.)>.00001:
                raise ValueError(f'{key} {side} wrist out of reach at {t:.3f}')


def build(key):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    member = load(bpy.context.scene,key)
    seated(member)
    rows = list(fingers(member))
    names = sorted(set().union(*(p.keys() for p in rows)))
    poses = continuous([[row.get(n,(1.,0.,0.,0.)) for n in names] for row in rows])
    times = marks(key)
    set_controls(member,dict(zip(names,poses[0],strict=True)))
    stream = Stream()
    # A few vertices on a one-piece suit blend the sleeve and the lap. Keep
    # the seated leg transforms in that skin palette, never in the hand keys.
    with np.load(package(key)) as source:
        original = json.loads(str(source['meta']))['bones']
    extra = sorted(set(original)-set(names))
    rest = np.broadcast_to([original[n] for n in extra],(len(rows),len(extra),4))
    bank = np.concatenate([poses,rest],axis=1)
    capsule = skin(member,names+extra,bank,stream,mobile=set(names))
    hold = np.max(np.abs(np.diff(poses,axis=0)),axis=(1,2))<1.e-7
    capsule['hold'] = stream.pack(hold,'u1')
    capsule['times'] = stream.pack(times)
    stream.write(key+'-hands',capsule,OUTPUT/'seated')
    np.savez_compressed(DIRECTORY/(key+'-hands.npz'),times=times,joints=names,rotations=poses)
    print(key,len(names),'controls,',len(times),'samples,',
          sum(p['index'][1] for p in capsule['parts']),'mobile vertices,',len(stream.data),'bytes',flush=True)


if __name__=='__main__':
    for key in sys.argv[1:] or IDENTITIES:
        build(key)
