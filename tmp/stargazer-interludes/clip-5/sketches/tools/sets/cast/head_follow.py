"""Shoulders and chest go along with the head, late and damped.

  nice -n 15 node --import ./sketches/tools/sets/lounge/modules.mjs film/crew-check/acting/tracks.mjs film/crew-check/bodies-follow/heads.csv 24
  python3 sketches/tools/sets/cast/head_follow.py          then build the takes again (sit_stage.py, drape.py --fit)

The first line writes how the four skulls turn in their chairs (the acting's own
numbers); this file turns them into small additions to the trunk. The player takes
the trunk's turn off the neck again, so the head and the eyes stay where the acting
put them: only the neck has less to do.
"""
import csv
from collections import defaultdict
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[4]
HEADS = ROOT/'film/crew-check/bodies-follow/heads.csv'
STORE = Path(__file__).with_name('head-follow.npz')
KEYS = ('sophia','mara','malik','captain')
# Of a small movement of the head the trunk makes this part (turn, pitch, lean to the own left) …
SHARE = np.array([.30,.26,.34])
# … and of a large one never more than this, in degrees.
MOST = np.array([2.4,1.8,1.8])
# The Captain sits back with a long reach to the plate: his arm leaves him less room.
ROOM = {'captain':.72}
# It starts late: a spring without overshoot, this many seconds behind.
LAG = .44
# What the head has held this long belongs to the attitude and its cues already.
SETTLED = 7.


def spring(values,step,lag):
    """Critically damped second-order follower, started at rest on the first value."""
    out = np.empty_like(values)
    x,v,w = values[0].copy(),np.zeros(values.shape[1]),2./lag
    for i,goal in enumerate(values):
        for _ in range(4):
            h = step/4.
            v += h*(w*w*(goal-x)-2.*w*v)
            x = x+h*v
        out[i] = x
    return out


def follow(times,head,key):
    step = np.median(np.diff(times))
    slow = spring(head,step,SETTLED)
    # Begin a scene from the attitude, not from a head already turned.
    slow = slow+(head.mean(0)-head[0])*np.exp(-(times-times[0])/SETTLED)[:,None]
    late = spring(head-slow,step,LAG*(1.3 if key=='captain' else 1.))
    def soft(x):
        x = np.clip(x,0.,1.)
        return x*x*(3.-2.*x)
    # Beyond the passage nothing is known: go in and come out softly.
    edge = soft((times-times[0])/1.1)*soft((times[-1]-times)/.9)
    if times[0]<.1:
        edge = soft((times[-1]-times)/.9)
    return MOST*np.tanh(SHARE*late/MOST)*edge[:,None]


def build():
    rows = defaultdict(list)
    with open(HEADS) as f:
        for r in csv.DictReader(f):
            # The skull's roll counts the left ear up; a lean to the own left takes it down.
            rows[r['key']].append([float(r['time']),float(r['yaw']),float(r['pitch']),-float(r['roll'])])
    store = {}
    for key in KEYS:
        a = np.array(rows[key]); a = a[np.unique(a[:,0],return_index=True)[1]]
        cuts = np.flatnonzero(np.diff(a[:,0])>.25)+1
        parts = []
        for part in np.split(a,cuts):
            if len(part)<12:
                continue
            t,h = part[:,0],part[:,1:]
            h[:,0] = np.degrees(np.unwrap(np.radians(h[:,0])))
            parts.append(np.column_stack((t,ROOM.get(key,1.)*follow(t,h,key))))
        a = np.concatenate(parts)
        store[key] = a.astype('f4')
        print(key,len(parts),'passages, largest turn %.1f, pitch %.1f, lean %.1f degrees; usual %.2f %.2f %.2f'%(
            *abs(a[:,1:]).max(0),*a[:,1:].std(0)))
    np.savez_compressed(STORE,**store)


def follower(key):
    """time → (pitch, lean, turn) in the words of body_direction.py."""
    with np.load(STORE) as z:
        a = z[key].astype(float)
    ends = np.flatnonzero(np.diff(a[:,0])>.25)
    breaks = [(a[i,0],a[i+1,0]) for i in ends]
    def at(t):
        if not a[0,0]<=t<=a[-1,0] or any(p<t<q for p,q in breaks):
            return np.zeros(3)
        turn,pitch,lean = [np.interp(t,a[:,0],a[:,k]) for k in (1,2,3)]
        return np.array([pitch,lean,turn])
    return at


if __name__=='__main__':
    build()
