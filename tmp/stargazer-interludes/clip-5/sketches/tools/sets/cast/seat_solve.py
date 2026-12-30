"""Solve paired arms and legs around a fixed thorax, in the native bind frame."""
import numpy as np
from cut_pose import body, controls
from cast_source import BODY, IDENTITIES
from seat_points import PLACEMENTS, markers
from seat_hands import RESTS


def arm(actor,side,hand,table):
    sign = 1 if side=='l' else -1
    shoulder,elbow,wrist = [actor.at(joint+side) for joint in ('upperarm_','lowerarm_','hand_')]
    length = np.linalg.norm(wrist-elbow)
    span = np.linalg.norm(elbow-shoulder)
    lift = table+hand.elbow-shoulder[2]
    reach = np.sqrt(span*span-hand.splay**2-lift*lift)
    rest = shoulder+[sign*hand.splay,-reach,lift]
    dx = hand.reach*sign-rest[0]
    dz = table+hand.height-rest[2]
    forearm = np.sqrt(length*length-dx*dx-dz*dz)
    palm = rest+[dx,-forearm,dz]
    return dict(to=palm,pole=rest-shoulder,aim=(-hand.inward*sign,-1.,hand.pitch),
                palm=(-np.sin(hand.roll)*sign,.0,-np.cos(hand.roll)))


def legs(actor,side,place,sole):
    sign = 1 if side=='l' else -1
    hip,knee,ankle = [actor.at(joint+side) for joint in ('thigh_','calf_','foot_')]
    span = np.linalg.norm(knee-hip)
    foot = place.foot['lr'.index(side)]
    support = [sign*foot.offset,hip[1]-span*.92-foot.step,place.rail+place.drop+sole+ankle[2]]
    return dict(to=support,pole=(.098*sign,-1.,.04),out=foot.out,heel=0.)


def pose(member):
    key = member.key
    actor = body.Body(BODY/(IDENTITIES[key]+'.npz'))
    place = PLACEMENTS[key]
    sole = .021 if key in ('malik','mara') else .018
    plan = {}
    for i,side in enumerate('lr'):
        plan['leg_'+side] = legs(actor,side,place,sole)
        hand = RESTS[key][i]
        plan['fingers_'+side] = hand.flexion()
        plan['arm_'+side] = arm(actor,side,hand,place.table+place.drop)
    return dict(controls(actor,member.rig,plan)),markers(key)
