"""A little weight on the heel of the hand. Knuckle and finger angles in degrees."""
from dataclasses import replace
import numpy as np
from carry_path import ease, mix
from seat_hands import RESTS

# Wrist offset, height, pitch, inward slope and roll. Then the three joint bends
# and spread of each digit. Pinky and ring pads carry the load while the index
# can lift. Measured on the seated skin over the actual galley enamel.
HOME = {
    'sophia.l':(.17,.039,.124,.4,.319,
        ((-6.532,18,5,-9.5),(-6.78,21,8,-1),(-12.072,25,7,10.9),(-15.686,30,8,26.5),(-12,-6,-1,-5))),
    'sophia.r':(.112,.0395,.086,.458,.14,
        ((-6.691,9,3,-9.5),(-6.498,13,5,-1),(-9.841,17,5,10.9),(-11.35,20,5,26.5),(-18,-6,-1,-2))),
    'mara.l':(.125,.0405,.129,.53,.189,
        ((-2.864,13,4,-9.5),(-3.721,16,5,-1),(-8.215,21,5,9.8),(-7.774,22,5,26.5),(-12,-6,-1,-5))),
    'malik.l':(.12,.0499,.14,.79,.383,
        ((-1.969,17,6,-8.6),(-4.661,23,6,-1),(-9.931,25,8,9.8),(-10.819,28,9,26.5),(-12,-6,-1,-1))),
    'malik.r':(.17,.046,.155,.41,.25,
        ((4.376,11,3,-9.5),(-1.406,17,6,-1),(-6.356,21,8,9.8),(-7.826,27,9,26.5),(-12,-6,-1,-5))),
    'captain.l':(.183,.046,.155,.37,.226,
        ((1.545,18,4,-8.6),(-1.882,23,7,-1),(-6.664,28,7,9.8),(-6.783,32,9,26.5),(-12,-6,-1,-5))),
    'captain.r':(.159,.048,.14,.305,.35,
        ((7.502,11,4,-9.5),(-4.333,28,7,-1),(-9.491,31,9,9.8),(-10.986,35,11,26.5),(-12,-6,-1,4))),
}

# The Captain draws a hand in while Kite speaks. Malik settles a moment later.
CURL = {
    'captain.r':(.153,.0492,.148,.4,.374,
        ((-.494,28,9,-9.5),(-7.799,43,13,-1),(-10.71,39,12,9.8),(-10.427,39,11,26.5),(-10.1,-6,-1,1.4))),
    'malik.l':(.12,.0511,.145,.92,.41,
        ((-9.074,26,9,-8.6),(-8.545,31,12,-1),(-10.075,27,8,9.8),(-9.831,28,9,26.5),(-8,-6,-1,3))),
}


def hand(key,side,row=None):
    base = RESTS[key]['lr'.index(side)]
    if row is None:
        row = HOME.get(key+'.'+side)
    if row is None:
        return base
    reach,height,pitch,inward,roll,fingers = row
    # Lift the edge of the sleeve as it crosses the round table's bevel.
    adjust = {'malik.l':.013,'captain.r':.0058,'captain.l':.0031}
    elbow = base.elbow+adjust.get(key+'.'+side,0.)
    return replace(base,elbow=elbow,reach=reach,height=height,pitch=pitch,inward=inward,
                   roll=roll,fingers=fingers)


def gesture(key,side,t):
    def swell(start,rise,fall,end):
        return ease(t,start,rise)*(1.-ease(t,fall,end))
    name = key+'.'+side
    reach = 0.
    tap = 0.
    if name=='captain.r':
        tap = swell(18.625,18.866,18.895,18.994)+.19*swell(18.999,19.044,19.063,19.174)
        reach = swell(537.75,538.56,540.04,541.73)
    if name=='malik.l':
        reach = swell(535.96,536.64,546.73,547.51)
        tap = .46*swell(543.54,543.77,543.93,544.24)+.62*swell(546.04,546.28,546.42,546.761)
    if name=='sophia.l':
        tap = .26*swell(12.81,13.13,13.39,13.93)+.22*swell(681.82,682.23,682.55,683.34)
    if name=='mara.l':
        tap = .27*swell(568.51,568.95,569.14,569.44)
    base = hand(key,side)
    if reach:
        first,last = HOME[name],CURL[name]
        row = (*mix(first[:5],last[:5],reach),mix(first[5],last[5],reach))
        base = hand(key,side,row)
    if tap:
        angles = np.array(base.fingers,float)
        angles[0] += np.array([-5.32,1.77,.94,-.89])*tap
        angles[1] += np.array([-.81,.62,.42,0.])*tap
        angles[4] += np.array([-1.06,1.4,-.14,-1.3])*tap
        base = replace(base,fingers=angles)
    return base


# Sample densely on the tap, sparingly on holds. Each gap is strictly static.
WINDOWS = {
    'captain':[(18.58,19.23,48),(537.7,538.64,18),(540.,541.8,12)],
    'malik':[(535.9,536.72,16),(543.5,544.3,18),(546.,547.57,22)],
    'sophia':[(12.75,14.,16),(681.8,683.45,16)],
    'mara':[(568.44,569.49,16)],
}


def marks(key):
    rows = [[0.]]
    for a,b,fps in WINDOWS[key]:
        rows.append(np.linspace(a,b,int(np.ceil((b-a)*fps))+1))
    rows.append([684.326])
    return np.concatenate(rows)
