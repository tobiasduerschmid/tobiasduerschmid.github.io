"""Smooth gain in linear-light stops over facial regions in neutral space."""
import json
from pathlib import Path

import numpy as np
from portrait_uv import SOURCE


def ramp(a,b,x):
    t=np.clip((x-a)/(b-a),0.,1.)
    return t*t*(3.-2.*t)


def fields(neutral, pupil):
    """Low spatial frequency and bilateral by construction.

    No image coordinates or camera dependencies. Both sides of a face have
    the same tissue response but preserve their own actual pigment marks.
    """
    skin=neutral[:24049]
    tip=neutral[17088]
    bite=neutral[2883]
    chin=neutral[16958]
    x,y,z=(skin-chin).T
    x=abs(x)
    dx,dy,dz=(pupil[1]-chin)
    dx=abs(dx)
    bridge=tip[1]-chin[1]
    philtrum=bite[1]-chin[1]
    plate=dy-bridge
    width=abs((neutral[11424]-tip)[0])
    # Soft basis size follows the sitter's eye line, nose width and bite.
    def lobe(x0,y0,s,t):
        return np.exp(-.5*(((x-x0)/s)**2+((y-y0)/t)**2))
    cheek=dx*1.41
    support=ramp(dz-24.,dz+1.,z)
    support*=ramp(dy+46.,dy+22.,y)*ramp(-16.,-4.,y)*ramp(2.35,1.89,x/dx)
    return support[:,None]*np.stack([
        lobe(dx*.55,dy+22.,24.,18.),                       # forehead
        lobe(dx,dy+4.,16.,6.8),                            # upper orbit
        lobe(dx,dy-8.,13.,5.25),                           # lower orbit
        lobe(cheek,dy-.54*plate,14.,11.),                  # cheekbone
        lobe(.94*cheek,bridge-13.,17.3,15.7),              # buccal
        lobe(0.,bridge+13.,9.,17.),                        # bridge
        lobe(0.,bridge-2.,7.,6.1),                         # nose
        lobe(width,bridge-5.,6.2,6.6),                     # alar
        lobe(0.,.5*(bridge+philtrum),12.1,6.4),            # philtrum
        lobe(dx*.68,philtrum+2.,7.,8.),                    # smile
        lobe(0.,philtrum,15.,6.8),                         # vermilion
        lobe(0.,.42*philtrum,11.3,5.1),                    # labiomental
        lobe(0.,.027*philtrum,18.,10.2),                   # menton
        lobe(dx*1.32,philtrum*.38,13.,17.)                 # jaw
    ],axis=1)


def transfer(neutral,eyes,gains):
    result=np.zeros_like(neutral,dtype='<f4')
    value=fields(neutral, eyes)@np.asarray(gains)
    result[:24049]=np.clip(value,-.41,.43)
    return result


def albedo_stops(key,points,eyes):
    """Low-frequency balance and residual pigment follow the moving skin."""
    balances = json.loads(Path(__file__).with_name('pigmentation.json').read_text())
    gains = transfer(1000.*points,eyes,balances[key])
    with np.load(SOURCE/'skin-residuals.npz',allow_pickle=False) as residuals:
        gains[:24049] += residuals[key]
    return gains
