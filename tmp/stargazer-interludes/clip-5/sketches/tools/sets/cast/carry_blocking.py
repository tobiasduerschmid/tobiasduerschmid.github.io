"""Sophia stands, turns with the light and finds the window ledge."""
from dataclasses import dataclass
import numpy as np
from cut_pose import body, controls
from cast_source import BODY, IDENTITIES
from seat_points import PLACEMENTS
from seat_solve import legs
from carry_path import CHAIR_YAW, PICKUP, PLACE, END, FPS, Lamp, cubic, ease, mix, portable
from carry_gesture import Hands, ORIGIN, SITTING, grasp

# Allow her elbow to lead the arc, opening her shoulders just before the turn.
TURN = cubic((0.,CHAIR_YAW),(1.,CHAIR_YAW),(1.92,23.),(2.79,4.),(3.35,20.),
             (4.15,80.),(5.1,131.),(PLACE,161.),(END,146.))


def travel(t,lamp):
    lift = ease(t,1.72,3.085)
    step = ease(t,2.09,2.98)
    yaw = body.turn(body.Z,TURN(t)[0])
    wire = lamp if t<PLACE else portable(PLACE)
    grip,_ = grasp(wire,min(t,PLACE))
    hip = grip-yaw@[-.11,-.36,0.]
    hip[2] = 0.
    root = mix(ORIGIN,hip,step)
    # Roll off the back pad before turning across the seat bolster.
    release = ease(t,1.24,1.91)*(1.-ease(t,1.97,2.37))
    root += SITTING@[0.,-.010*release,0.]
    # Put her weight over the planted heel until the left hip clears
    # the table. Her wrist stays on the loop throughout this side step.
    clearance = ease(t,2.39,2.86)*(1.-ease(t,2.86,3.46))
    root += np.array([-.058,.062,0.])*clearance
    root[2] = ORIGIN[2]*(1.-lift)
    root[2] += .009*np.sin(10.*(t-3.02))*ease(t,3.,3.32)*(1.-ease(t,5.27,5.93))
    root += np.array([-.143,-.073,0.])*ease(t,6.34,7.453)
    return root,yaw


@dataclass
class Mark:
    time: float
    lamp: Lamp
    root: np.ndarray
    yaw: np.ndarray
    plan: dict


class Action:
    def __init__(self):
        self.actor = body.Body(BODY/(IDENTITIES['sophia']+'.npz'))
        self.hands = Hands(self.actor)
        self.place = PLACEMENTS['sophia']

    def stride(self,t,side):
        # Two feet leave the foot rail in succession. The right takes the load
        # as the handle rises. Keep the sway below the height of the lamp.
        left = side=='l'
        sign = 1 if left else -1
        place = self.place
        sole = .018
        leg = legs(self.actor,side,place,sole)
        lift = ease(t,2.36,3.24) if left else ease(t,2.38,3.06)
        plant = self.actor.at('foot_'+side)
        neutral = [sign*.109,plant[1]-.054,sole+plant[2]+.022]
        step = np.pi*((t-3.26)/.604 + (1. if left else 0.))
        phase = ease(t,2.95,3.5)*(1.-ease(t,5.27,5.97))
        pass_height = max(0.,np.cos(step))
        delta = np.array([.022*sign,-.164*np.sin(step),.057*pass_height**2])
        leg['to'] = mix(leg['to'],neutral,lift)+phase*delta
        leg['to'][2] += .061*np.sin(np.pi*lift)
        leg['out'] = mix(leg['out'],10.,lift)
        leg['heel'] = -17.*pass_height*phase
        return leg

    def mark(self,t):
        lamp = portable(t)
        root,yaw = travel(t,lamp)
        right,clasp = self.hands.right_arm(t,root,yaw,lamp)
        left,relax = self.hands.left_arm(t)
        plan = dict(arm_r=right,arm_l=left,fingers_r=clasp,fingers_l=relax,
                    leg_l=self.stride(t,'l'),leg_r=self.stride(t,'r'))
        return Mark(t,lamp,root,yaw,plan)

    def take(self,member):
        times = np.unique(np.r_[np.arange(0.,END,1./FPS),PICKUP,PLACE,END])
        for t in times:
            mark = self.mark(t)
            rotations = dict(controls(self.actor,member.rig,mark.plan))
            error = mark.plan['arm_r'].get('_short',0.)
            if error>.00004:
                raise ValueError(f'Lamp hand misses grip by {error:.6f} m at {t:.3f}')
            yield mark,rotations
