"""A little weight on the heel of the hand. Knuckle and finger angles in degrees."""
from dataclasses import replace
import numpy as np
from carry_path import ease, mix
from seat_hands import RESTS

# Wrist offset, height, pitch, inward slope and roll. Then the three joint bends
# and spread of each digit. Pinky and ring pads carry the load while the index
# can lift. Measured on the seated skin over the actual galley enamel.
HOME = {
    'sophia.l':(.13,.03624,-.041,.194,.145,
        ((-16.749,-2,-1,-5.8),(-16.055,1,-1,-1),(-19.43,3,2,7.4),(-26.25,9,4,21.6),(-27,-9,-1,-4.9))),
    'sophia.r':(.119,.03685,.024,.382,.176,
        ((-14.83,10,3,-9.5),(-15.832,14,5,-1),(-18.886,16,5,10.9),(-24.304,21,6,25.5),(-19.5,-6,-1,-2))),
    'malik.l':(.12,.0499,.14,.79,.383,
        ((-1.969,17,6,-8.6),(-4.661,23,6,-1),(-9.931,25,8,9.8),(-10.819,28,9,26.5),(-12,-6,-1,-1))),
    'malik.r':(.17,.046,.155,.41,.25,
        ((4.376,11,3,-9.5),(-1.406,17,6,-1),(-6.356,21,8,9.8),(-7.826,27,9,26.5),(-12,-6,-1,-5))),
    'captain.l':(.168,.044,-.015,.284,.208,
        ((-13.547,6,2,-4.8),(-18.428,14,4,-.95),(-25.65,21,7,6.9),(-33.396,28,8,20),(-23,-7,-1,1))),
    'captain.r':(.174,.044,.07,.539,.231,
        ((-7.557,11,3,-6.4),(-11.573,18,5,-1),(-17.393,22,7,7.9),(-23.727,29,10,21.3),(-14,-6,-1,3))),
}

# The Captain draws a hand in while Kite speaks. Malik settles a moment later.
CURL = {
    'captain.r':(.174,.04429,.114,.516,.326,
        ((-8.084,27,9,-7),(-13.362,33,11,-1),(-19.398,35,12,8.8),(-23.414,39,11,24.5),(-10.1,-6,-1,1.4))),
    'malik.l':(.12,.0511,.145,.92,.41,
        ((-9.074,26,9,-6.35),(-8.545,31,12,-1),(-10.075,27,8,9.8),(-9.831,28,9,26.5),(-8,-6,-1,3))),
}


def hand(key,side,row=None):
    base = RESTS[key]['lr'.index(side)]
    if row is None:
        row = HOME.get(key+'.'+side)
    if row is None:
        return base
    reach,height,pitch,inward,roll,fingers = row
    # Lift the edge of the sleeve as it crosses the round table's bevel.
    adjust = {'malik.l':.013, 'captain.l':.00125, 'captain.r':.00335,
              'sophia.l':.0026, 'sophia.r':.00335}
    elbow = base.elbow+adjust.get(key+'.'+side,0.)
    return replace(base,elbow=elbow,reach=reach,height=height,pitch=pitch,inward=inward,
                   roll=roll,fingers=fingers)


def answer(rest,t,start,crest,hold,settle,changes):
    """A still palm carries the weight. Offsets and delay belong to individual digits."""
    angles = np.array(rest.fingers,dtype=float)
    for digit,(delay,bend) in changes.items():
        at = t-delay
        u = ease(at,start,crest)*(1.-ease(at,hold,settle))
        angles[digit] += u*np.array(bend)
    return replace(rest,fingers=angles)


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
        tap = .26*swell(12.81,13.13,13.39,13.93)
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
    # In the second view of Kite the Captain's right hand fills the frame.
    # He starts to count, then catches himself on hearing "ten years".
    if name=='captain.r' and 546.1<t<548.6:
        base = answer(base,t,546.37,546.955,547.35,548.26,{
            0:(.0,(-7.6,-5.1,-1.0,4.6)),
            1:(.089,(-3.2,2.,1.4,.68)),
            4:(.046,(-2.6,5.2,.8,4.3))})
    # The flowers on the table. A protective gathering of the fingers
    # trails "plant something new". The little finger bears the weight.
    if name=='sophia.l' and 678.6<t<683.5:
        base = answer(base,t,678.95,679.83,680.88,682.82,{
            0:(.0,(-19.,27.,8.,-6.)),
            1:(.11,(-13.,20.,8.,-4.)),
            2:(.18,(-6.,9.,3.,-1.1)),
            4:(.15,(-3.,5.,1.,4.))})
    return base


# Sample densely on the tap, sparingly on holds. Each gap is strictly static.
WINDOWS = {
    'captain':[(18.58,19.23,48),(537.7,538.64,18),(540.,541.8,12),(546.28,548.46,20)],
    'malik':[(535.9,536.72,16),(543.5,544.3,18),(546.,547.57,22)],
    'sophia':[(12.75,14.,16),(678.86,683.05,16)],
    'mara':[(568.44,569.49,16)],
}


def marks(key):
    rows = [[0.]]
    for a,b,fps in WINDOWS[key]:
        rows.append(np.linspace(a,b,int(np.ceil((b-a)*fps))+1))
    rows.append([684.326])
    return np.concatenate(rows)
