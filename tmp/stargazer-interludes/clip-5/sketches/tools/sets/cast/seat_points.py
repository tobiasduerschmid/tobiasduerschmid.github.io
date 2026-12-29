"""Measurements of the lounge table and seats, in player metres."""
import json
from dataclasses import dataclass
import numpy as np
from cast_source import ROOT


@dataclass(frozen=True)
class Place:
    drop: float
    pan: float
    foot: tuple
    rail: float = .158
    table: float = .983
    distance: float = .849
    radius: float = .634


# Keep the hip marks fixed when a facial sculpt changes the eye centre.
PLACEMENTS = {
    'sophia':Place(.1180125408,.647,(.048,-.011)),
    'mara':Place(.1516600440,.624,(-.034,.026)),
    'malik':Place(.2711116255,.615,(.013,-.043)),
    'captain':Place(.1909289089,.602,(.033,-.010)),
}


def markers(key):
    p = PLACEMENTS[key]
    file = ROOT/'sketches/assets/clip5/faces'/(key+'.json')
    eye = np.mean(json.loads(file.read_text())['eyes'],axis=0)
    marks = dict(origin=[0.,-p.drop,0.],eye=eye.tolist(),seat=[0.,p.pan,.061],
                 table=[0.,p.table,p.distance],radius=p.radius,rail=[0.,p.rail,.463])
    if key=='mara':
        marks['mug'] = [0.,p.table,.468]
    return marks
