"""Measurements of the lounge table and seats, in player metres."""
import json
from dataclasses import dataclass
import numpy as np
from cast_source import ROOT


@dataclass(frozen=True)
class Foot:
    step: float
    offset: float = .135
    out: float = 10.


@dataclass(frozen=True)
class Place:
    drop: float
    pan: float
    foot: tuple[Foot,Foot]
    rail: float = .158
    table: float = .983
    distance: float = .849
    radius: float = .634


# Keep the hip marks fixed when a facial sculpt changes the eye centre.
# Sophia tucks her heels in to leave space for Mara and the Captain.
# Malik draws his right boot back from the Captain's left.
PLACEMENTS = {
    'sophia':Place(.1180125408,.647,(Foot(-.034,.085,.5),Foot(-.042,.073,-1.))),
    'mara':Place(.1516600440,.624,(Foot(-.040,.108,5.),Foot(.026))),
    'malik':Place(.2711116255,.615,(Foot(.013),Foot(-.099,.067,-2.))),
    'captain':Place(.1909289089,.602,(Foot(.033),Foot(-.010))),
}


def markers(key):
    p = PLACEMENTS[key]
    file = ROOT/'sketches/assets/clip5/faces'/(key+'.json')
    eye = np.mean(json.loads(file.read_text())['eyes'],axis=0)
    marks = dict(origin=[0.,-p.drop,0.],eye=eye.tolist(),seat=[0.,p.pan,.061],
                 table=[0.,p.table,p.distance],radius=p.radius,rail=[0.,p.rail,.463])
    if key=='malik':
        # At his seated height the uppermost cushion rib bears on the
        # backs of both shoulders, most on his right as he turns.
        marks['shoulder_padding'] = [.020,.037]
    if key=='captain':
        # The left shoulder bears on the top rib when he turns into
        # the conversation. The right sleeve settles on the headrest.
        marks['shoulder_padding'] = [.0175,.020]
    if key=='mara':
        marks['mug'] = [0.,p.table,.468]
        # The left forearm settles farther into the inlay as she leans.
        marks['forearm_clearance'] = [.00145,.00079]
    return marks
