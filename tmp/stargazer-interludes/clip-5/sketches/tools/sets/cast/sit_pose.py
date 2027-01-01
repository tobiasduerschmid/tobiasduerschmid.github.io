"""How each of the four sits at the lounge table, and when that changes.

A Pose is one arm's target in the actor's own frame (x to their left, y to
their back, z up, table top at `table`). Poses are written in table words:
the wrist's place (towards the own side, forward of the seat, above the
table), where the hand points and where its palm looks, and the height of
the elbow joint above the table or the direction it hangs. An Attitude is
one pose for each arm; a Shift blends into another attitude at a moment of
the story. The legacy rows of hand_pose.py (flat hands, the Captain's count,
Sophia's flowers, taps) remain available as moving poses.
"""
from dataclasses import dataclass
import numpy as np
from scipy.spatial.transform import Rotation
from cut_pose import body
from carry_path import ease
from hand_pose import gesture, marks as contact_marks
from seat_solve import arm

DIGITS = ('index','middle','ring','pinky','thumb')


@dataclass(frozen=True)
class Pose:
    to: np.ndarray
    pole: np.ndarray
    aim: np.ndarray
    palm: np.ndarray
    fingers: np.ndarray

    def target(self):
        return dict(to=self.to.copy(),pole=self.pole.copy(),aim=self.aim.copy(),palm=self.palm.copy())

    def flexion(self):
        return dict(zip(DIGITS,self.fingers,strict=True))


def legacy(actor,key,side,t,table):
    """The earlier row for this hand at film time t, taps and answers included."""
    rest = gesture(key,side,t)
    goal = arm(actor,side,rest,table)
    return Pose(*(np.asarray(goal[k],float) for k in ('to','pole','aim','palm')),
                np.asarray(rest.fingers,float))


def elbow_at(shoulder,wrist,upper,lower,height,sign):
    """The elbow on its circle about the shoulder–wrist line at a given height, on the outer side."""
    d = wrist-shoulder
    full = np.linalg.norm(d)
    if full>=(upper+lower)*.998:
        raise ValueError('Wrist %.0f mm beyond the arm'%(1000.*(full-upper-lower)))
    u = d/full
    cut = (upper**2-lower**2+full**2)/(2.*full)
    centre = shoulder+u*cut
    radius = np.sqrt(max(0.,upper**2-cut**2))
    up = body.unit(body.Z-u*u[2])
    across = np.cross(u,up)
    c = np.clip((height-centre[2])/max(1.e-9,radius*up[2]),-1.,1.)
    s = np.sqrt(1.-c*c)
    pair = [centre+radius*(up*c+across*q) for q in (s,-s)]
    return max(pair,key=lambda p:sign*p[0])


def place(actor,side,table,*,wrist,aim,palm,fingers,elbow=None,pole=None,rest=None,heel=False):
    """wrist = (towards the own side, forward, above the table). aim and palm likewise
    (own side, forward, up). elbow = height of the joint above the table, or
    pole = (own side, forward, up) for the direction the elbow hangs.
    rest = gap in metres between the table and the lowest point of the hand; the
    wrist's height is then found, whatever was given. heel: only the palm is
    settled, then every finger is laid on the table by its knuckle."""
    sign = 1. if side=='l' else -1.
    def own(v):
        x,forward,up = v
        return np.array([sign*x,-forward,up],float)
    shoulder,hinge,hand = [actor.at(joint+side) for joint in ('upperarm_','lowerarm_','hand_')]
    to = own(wrist)+[0.,0.,table]
    if pole is None:
        joint = elbow_at(shoulder,to,np.linalg.norm(hinge-shoulder),np.linalg.norm(hand-hinge),
                         table+elbow,sign)
        direction = joint-shoulder
    else:
        direction = own(pole)
    pose = Pose(to,direction,own(aim),own(palm),np.asarray(fingers,float))
    if rest is not None:
        pose = settle(actor,side,table,pose,rest,heel)
    return pads(actor,side,table,pose,rest) if heel else pose


def hand_points(actor,side,palm_only=False):
    """Skin points that belong to the hand and fingers of one side, or to the palm alone."""
    def belongs(name):
        stem,*rest = name.split('_')
        if not name.endswith('_'+side):
            return False
        if palm_only:
            return stem=='hand' or (stem in ('index','middle','ring','pinky','thumb') and
                                    (rest[0]=='metacarpal' or name.startswith(stem+'_01_palm')))
        return stem in ('hand','index','middle','ring','pinky','thumb')
    names = [i for i,name in enumerate(actor.names) if belongs(name)]
    return np.flatnonzero(np.asarray(actor.w[:,names].sum(axis=1)).ravel()>.5)


def settle(actor,side,table,pose,gap,palm_only=False):
    """Lower or raise the wrist until the lowest point of the hand lies `gap` above the table."""
    ids = hand_points(actor,side,palm_only)
    for _ in range(3):
        plan = {'arm_'+side:pose.target(),'fingers_'+side:pose.flexion()}
        low = actor.skin(actor.solve(plan),actor.v[ids],actor.w[ids])[:,2].min()
        pose = Pose(pose.to+[0.,0.,table+gap-low],pose.pole,pose.aim,pose.palm,pose.fingers)
    return pose


def finger_points(actor,side,digit):
    names = [i for i,name in enumerate(actor.names) if name.endswith('_'+side) and
             name.startswith((digit+'_02',digit+'_03'))]
    return np.flatnonzero(np.asarray(actor.w[:,names].sum(axis=1)).ravel()>.5)


def pads(actor,side,table,pose,gap=.0004,limits=(-18.,45.)):
    """Lay every finger on the table: at its knuckle first, then by opening its middle joints.

    The wrist stays where it is: the heel of the hand carries the weight and
    the fingers follow the surface, each with its own arch. A knuckle bends back
    by limits[0] at most; a finger that would still go through the table top
    straightens. The thumb comes down on its side.
    """
    fingers = pose.fingers.copy()
    points = {digit:finger_points(actor,side,digit) for digit in DIGITS}

    def low(row,values):
        trial = fingers.copy()
        trial[row] = values
        plan = {'arm_'+side:pose.target(),'fingers_'+side:dict(zip(DIGITS,trial,strict=True))}
        ids = points[DIGITS[row]]
        return actor.skin(actor.solve(plan),actor.v[ids],actor.w[ids])[:,2].min()-table-gap

    def settle_down(row,shape,a,b):
        """shape(u) runs from clear of the table at a to through it at b; the last clear one."""
        if low(row,shape(a))<=0.:
            return a
        if low(row,shape(b))>=0.:
            return b
        for _ in range(14):
            middle = .5*(a+b)
            if low(row,shape(middle))>0.:
                a = middle
            else:
                b = middle
        return a

    for row in range(4):
        _,first,last,spread = fingers[row]
        knuckle = lambda u: np.array([u,first,last,spread])
        fingers[row] = knuckle(settle_down(row,knuckle,*limits))
        if low(row,fingers[row])<-.0002:
            opened = lambda u: np.array([limits[0],first*u-14.*(1.-u),last*u-6.*(1.-u),spread])
            fingers[row] = opened(settle_down(row,opened,0.,1.))
    thumb = fingers[4].copy()
    side_on = lambda u: thumb+[u,0.,0.,0.]
    fingers[4] = side_on(settle_down(4,side_on,-26.,14.))
    return Pose(pose.to,pose.pole,pose.aim,pose.palm,fingers)


def basis(pose):
    return body.frame(pose.aim,pose.palm)


def blend(a,b,u,arc=0.):
    """Part of the way from a to b. The wrist rises by arc metres in the middle."""
    if u<=0.:
        return a
    if u>=1.:
        return b
    first,last = basis(a),basis(b)
    turn = first@Rotation.from_rotvec(Rotation.from_matrix(first.T@last).as_rotvec()*u).as_matrix()
    to = a.to*(1.-u)+b.to*u+[0.,0.,arc*np.sin(np.pi*u)**2]
    pole = body.unit(a.pole)*(1.-u)+body.unit(b.pole)*u
    return Pose(to,pole,turn[:,0],turn[:,1],a.fingers*(1.-u)+b.fingers*u)


def relaxed(curl=1.,fan=0.,thumb=(6,8,4,-2)):
    """Fingers of a hand at rest: each bends a little more than its neighbour."""
    rows = [(10+4*i,26+5*i,9+2*i,fan*(i-1.2)) for i in range(4)]
    return np.array([[curl*a,curl*b,curl*c,s] for a,b,c,s in rows]+[list(thumb)],float)


def renewed(actor,key,side,table,fingers):
    """The earlier row's place and movements, with a more natural resting hand under them.

    The wrist, its orientation and every tap, curl and answer of the old row
    stay; only the resting finger angles are replaced and laid on the table.
    """
    home = legacy(actor,key,side,0.,table)
    natural = pads(actor,side,table,Pose(home.to,home.pole,home.aim,home.palm,np.asarray(fingers,float)))
    shift = natural.fingers-home.fingers
    def pose(t):
        p = legacy(actor,key,side,t,table)
        return Pose(p.to,p.pole,p.aim,p.palm,p.fingers+shift)
    return pose


def living(actor,key,side,table,pose):
    """A new resting pose that keeps every tap, curl and answer of the old row on top of it."""
    home = legacy(actor,key,side,0.,table)
    first = basis(home)
    own = basis(pose)
    def moving(t):
        p = legacy(actor,key,side,t,table)
        turn = basis(p)@first.T@own
        return Pose(pose.to+p.to-home.to,pose.pole,turn[:,0],turn[:,1],pose.fingers+p.fingers-home.fingers)
    return moving


def draped(curl=1.,thumb=(-10,1,6,-1),spread=(-5.,-1.,5.5,14.),uneven=(0.,0.,0.,0.)):
    """A relaxed hand, palm down: heel and finger pads on the table, the knuckles arched up
    between them. Flexion grows from index to ring; the little finger lies looser beside it.
    Use with heel=True. uneven: degrees more or less at the middle joint of each finger."""
    rows = [(0,17,7),(0,29,11),(0,37,14),(0,35,14)]
    return np.array([[a,curl*b+e,curl*c+.35*e,s] for (a,b,c),s,e in zip(rows,spread,uneven)]+[list(thumb)],float)


def loose(curl=1.,thumb=(4,10,8,6)):
    """A hand lying on its little-finger edge: an open fist, the index least bent."""
    rows = [(22+7*i,38+7*i,14+3*i,-1.5+1.*i) for i in range(4)]
    return np.array([[curl*a,curl*b,curl*c,s] for a,b,c,s in rows]+[list(thumb)],float)


def flat(curl=1.,thumb=(-14,-4,2,-6),spread=(-6.,-1.5,4.,12.)):
    """A palm lying on the table. Use with heel=True: the knuckle angles are then found
    so that each pad touches. The outer fingers arch more, and they lie unevenly apart."""
    rows = [(0,15,6),(0,19,8),(0,24,9),(0,30,11)]
    return np.array([[a,curl*b,curl*c,s] for (a,b,c),s in zip(rows,spread)]+[list(thumb)],float)


@dataclass(frozen=True)
class Shift:
    """From `start` the arms move into attitude `name`, there at `end`.

    lead: the named side starts first by that many seconds (the other trails).
    arc: how far the wrists rise on the way, in metres.
    """
    start: float
    end: float
    name: str
    arc: float = .012
    lead: tuple = ('l',0.)


# When the four can be seen, and until when Sophia's fingers may stir before the lamp's row begins.
SEEN = ((.2,26.9),(526.,610.2),(618.,624.),(636.,645.5),(655.,683.))


def stir(t,phase):
    """Nobody's hand is a stone: with every breath the middle joints of the fingers give a
    degree or so while the knuckles take it back, so that each pad stays where it lies."""
    near = max(ease(t,a,a+1.2)*(1.-ease(t,b-1.2,b)) for a,b in SEEN)
    out = np.zeros((5,4))
    if near<=0.:
        return out
    for i in range(5):
        slow = np.sin(2.*np.pi*t/(5.3+.9*i)+phase+1.7*i)+.6*np.sin(2.*np.pi*t/(8.7-.6*i)+2.3*phase+.8*i)
        give = near*(.85+.2*i if i<4 else .7)*slow
        out[i] = (-.45*give,give,.35*give,.12*give) if i<4 else (.3*give,.6*give,.4*give,0.)
    return out


class Sitting:
    """One person's attitudes over the film. attitudes: name -> {side: t -> Pose}."""
    def __init__(self,opening,attitudes,shifts=(),phase=0.):
        self.phase = phase
        self.opening = opening
        self.attitudes = attitudes
        self.shifts = tuple(sorted(shifts,key=lambda s:s.start))

    def pose(self,side,t):
        current = self.attitudes[self.opening][side](t)
        for shift in self.shifts:
            first,delay = shift.lead
            late = 0. if side==first else delay
            u = ease(t,shift.start+late,shift.end+late)
            if u>0.:
                current = blend(current,self.attitudes[shift.name][side](t),u,shift.arc)
        restless = stir(t,self.phase+(0. if side=='l' else 2.1))
        return Pose(current.to,current.pole,current.aim,current.palm,current.fingers+restless)

    def marks(self,contacts):
        rows = [np.asarray(contacts,float)]
        for shift in self.shifts:
            end = shift.end+shift.lead[1]
            rows.append(np.linspace(shift.start,end,int(np.ceil((end-shift.start)*12))+1))
        rows += [np.arange(a,b+.2,.4) for a,b in SEEN]
        times = np.unique(np.concatenate(rows))
        # Keys closer than a film frame would collide on the player's 32-bit clock.
        keep = [times[0]]
        for t in times[1:]:
            if t-keep[-1]>=.02 or t in contacts:
                keep.append(t)
        return np.array(keep)


def marks(key,sitting):
    return sitting.marks(contact_marks(key))
