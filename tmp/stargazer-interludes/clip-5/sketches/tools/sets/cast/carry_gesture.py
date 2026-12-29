"""Sophia's right hand relative to the arch, and her two arm targets."""
import numpy as np
from cut_pose import body
from carry_path import CHAIR,CHAIR_YAW,PLACE,portable,native,mix,ease,interpolate
from seat_points import PLACEMENTS
from hand_pose import hand
from seat_solve import arm

# The grip is calibrated against the real hand surface and 5.7 mm rubber.
# Index, middle and ring curl beneath the wire. The little finger lies
# outside the arc and the thumb comes across the pads from behind.
WRIST = np.array([-.0028328,.0852905,.0015917])
GRIP = body.turn(body.Z,.9277)@body.turn(body.X,-20.073)@body.turn(body.Y,-7.2289)
CLASP = np.array([
    (40.85,58.807,48.16,-.512),
    (41.502,69.008,45.582,-1.327),
    (30.687,66.67,39.857,1.34),
    (7.958,28.727,13.644,3.124),
    (36.09,25.88,24.63,24.32)])
OPEN = np.array([(1,9,5,1),(1,6,6,1),(3,8,6,2),(4,7,5,2),(11,16,3,30)])
RELAXED = np.array([(11,14,5,0),(14,19,7,0),(17,22,7,0),(17,28,9,0),(5,8,3,-4)])
SEATED = tuple(hand('sophia',side) for side in 'lr')
DIGITS = tuple(SEATED[1].flexion())
TABLE = PLACEMENTS['sophia'].table+PLACEMENTS['sophia'].drop
ORIGIN = native(CHAIR)-body.Z*PLACEMENTS['sophia'].drop
SITTING = body.turn(body.Z,CHAIR_YAW)
RELEASE = portable(PLACE)


def fingers(values):
    return dict(zip(DIGITS,values,strict=True))


def hand_frame(aim,palm):
    return body.frame(aim,palm)@body.frame(-body.Y,-body.Z).T


def target(point,pole,orientation):
    return dict(to=point,pole=pole,aim=-orientation[:,1],palm=-orientation[:,2])


def held(t):
    return ease(t,1.91,2.38)*(1.-ease(t,6.017,6.361))


def grasp(lamp,t):
    close = held(t)
    opening = np.array([.0,.004,.014])*(1.-close)**2
    return lamp.arch+lamp.axis@(WRIST+opening),lamp.axis@GRIP


class Hands:
    def __init__(self,actor):
        self.left,self.right = (arm(actor,side,rest,TABLE) for side,rest in zip('lr',SEATED))
        self.start = ORIGIN+SITTING@self.right['to']
        self.basis = SITTING@hand_frame(self.right['aim'],self.right['palm'])
        self.left_basis = hand_frame(self.left['aim'],self.left['palm'])

    def right_arm(self,t,root,yaw,lamp):
        arrive = ease(t,1.013,1.967)
        drop = ease(t,6.295,7.396)
        wire = lamp if t<PLACE else RELEASE
        grip,orientation = grasp(wire,t)
        up = np.sin(np.pi*arrive)
        p = mix(self.start,grip,arrive)+np.array([-.046,.066,.069])*up
        # The pads pass behind the rubber on the way up, then peel clear of
        # the moving arch before the handle drops against its upper stop.
        p += np.array([.0013,.0111,.0075])*ease(t,1.193,1.613)*(1.-ease(t,1.613,1.921))
        q = interpolate(self.basis,orientation,arrive)
        arm_pos = yaw.T@(p-root)
        arm_dir = yaw.T@q
        rest = hand_frame((.13,-.54,-.91),(.92,-.14,-.05))
        arm_pos = mix(arm_pos,[-.245,-.154,1.019],drop)
        arm_pos += np.array([-.106,.052,.096])*np.sin(np.pi*drop)
        retreat = ease(t,6.29,6.516)*(1.-ease(t,6.516,7.06))
        arm_pos += yaw.T@np.array([.0015,-.027,.0183])*retreat
        arm_dir = interpolate(arm_dir,rest,drop)
        # Rest the palm over the arch, keeping the forearm aligned with
        # the middle finger as the loop pivots. Tuck the elbow for the lift.
        approach = arm_dir[:,1]-.4*arm_dir[:,2]+[-.089,0.,0.]
        pull = mix(approach,[-.077,.122,-.393],ease(t,2.29,2.77))
        pull = mix(pull,[-.162,.174,-.255],ease(t,4.28,5.24))
        pole = mix(self.right['pole'],pull,arrive)
        pole = mix(pole,[-.132,.24,-.045],drop)
        wrist = target(arm_pos,pole,arm_dir)
        ready = mix(SEATED[1].fingers,OPEN,ease(t,.927,1.826))
        grip = mix(ready,CLASP,held(t))
        return wrist,fingers(mix(grip,RELAXED,drop))

    def left_arm(self,t):
        slide = ease(t,1.99,3.865)
        point = mix(self.left['to'],[.211,-.117,.863],slide)
        point += np.array([.039,.029,.075])*np.sin(np.pi*slide)
        roll = hand_frame((-.13,-.26,-.99),(-1.,-.16,0.))
        arm_dir = interpolate(self.left_basis,roll,slide)
        pole = mix(self.left['pole'],[.095,.194,-.075],slide)
        part = target(point,pole,arm_dir)
        return part,fingers(mix(SEATED[0].fingers,RELAXED,slide))
