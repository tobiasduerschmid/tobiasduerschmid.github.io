"""Articulated cicada and its empty case. All placements are centimetres in Blender axes."""
from dataclasses import dataclass
from math import cos,sin,exp
from mathutils import Matrix,Vector
from cuticle import ADULT,NEW,SHELL,feeler,insect
from grip import bend,body_mark,claw,legs,segment,turn
from venation import hinge,panels


@dataclass(frozen=True)
class Specimen:
    name: str
    dye: object
    s: float
    z: float
    yaw: float
    size: float


CAST = (
    Specimen('Periodical',ADULT,.136,.268,-.231,1.033),
    Specimen('Old case',SHELL,2.964,-1.16,.038,.884),
    Specimen('Emerging',NEW,2.962,-.334,.036,.89)
)


def body(which,t):
    if which.dye.shed:
        return body_mark(which.s,which.z,which.yaw,.423)@Matrix.Scale(which.size,4)
    if not which.dye.fresh:
        shift = .008*sin(2.7*t)+.005*sin(6.2*t)
        return body_mark(which.s,which.z,which.yaw+.009*cos(1.88*t),.505+shift)@Matrix.Scale(which.size,4)
    # The abdomen pivots inside the split dorsal seam until the forefeet take hold.
    free = bend((t-.47)/5.41)
    pull = .041*sin(4.82*t-.36)+.016*sin(10.2*t)
    pitch = .273+.145*sin(.845*t)-.214*free+.38*pull
    out = .868-.265*free+.49*pull
    lift = .953*free+.49*pull
    mark = body_mark(which.s+.046*free,which.z+lift,which.yaw+.054*free,out)
    return mark@turn('X',pitch)@Matrix.Scale(which.size,4)


def wing(which,t,side,hind):
    phase = .88*t+.613*side+.39*hind
    # One small lift keeps the membrane highlights steady at 24 fps.
    lift = exp(-3.31*(t-2.21)**2)
    opening = .012*sin(phase)+.024*lift
    size = [1.,1.,1.]
    if which.dye.fresh:
        flex = bend((t-.86)/5.532)
        opening = .069+.127*flex+.054*sin(2.22*t+.42*side)
        size = [.601+.296*flex,.656+.205*flex,.271+.139*flex]
    if hind:
        opening *= .413
    # The shoulder is local to the thorax, so the costa never separates.
    return (Matrix.Translation(Vector(hinge(side,hind)))@turn('Y',-side*opening)
            @turn('X',-.028+.02*cos(phase))@Matrix.Diagonal(Vector((*size,1.))))


def whiskers(which,t,side):
    origin = Matrix.Translation(Vector((side*.271,-.095,1.021)))
    if which.dye.shed:
        return origin@turn('Z',.21*side)@Matrix.Scale(.49,4)
    sweep = .074*sin(t*2.39+side)+.027*cos(9.74*t)+.166*exp(-2.18*(t-3.1)**2)
    return origin@turn('Y',side*sweep)@turn('X',.1*sin(t*2.6-side))


def rig(library,which,paints):
    dye,name = which.dye,which.name
    parts = {}
    def add(key,shape,material='Cuticle'):
        library.add(name+' | '+key,shape,paints[material])
        return name+' | '+key
    parts['Body'] = add('Body',insect(dye))
    for label,skin in [('Thigh',segment(dye,'Thigh')),('Shin',segment(dye,'Shin')),('Claw',claw(dye))]:
        model = add(label,skin)
        for letter in 'LR':
            for j in range(3):
                parts[f'{label} {letter}{j+1}'] = model
    for side,letter in ((-1,'L'),(1,'R')):
        parts['Antenna '+letter] = add('Antenna '+letter,feeler(dye,side))
        if dye.shed:
            continue
        for hind,row in ((True,'hind'),(False,'fore')):
            membrane,ribs = panels(dye,side,hind=hind)
            key = f'{row} {letter}'
            parts['Foil '+key] = add('Foil '+key,membrane,'Membrane')
            parts['Ribs '+key] = add('Ribs '+key,ribs)
    return parts


def motion(which,t):
    pose = body(which,t)
    yield 'Body',pose
    yield from legs(which,pose,t)
    for side,letter in ((-1,'L'),(1,'R')):
        yield 'Antenna '+letter,pose@whiskers(which,t,side)
        if which.dye.shed:
            continue
        for hind,row in ((True,'hind'),(False,'fore')):
            location = pose@wing(which,t,side,hind)
            yield f'Foil {row} {letter}',location
            yield f'Ribs {row} {letter}',location
