"""Cicada forewing, hindwing and raised costa. Each web follows the veins in 3D."""
import numpy as np
from numpy import sin, cos, pi
from cuticle import COAT
from sculpt import Sculpt, mix, patch, unit, xyz


def hinge(side,hind):
    return np.array((side*(.349 if hind else .363),-.283,.112 if hind else .367))


def foil(side,t,v,*,hind,fresh):
    """The radius lies along the leading edge. The trailing edge folds over the back."""
    span = np.maximum(.0005,sin(t*pi))**.649
    arc = 1.-v
    if hind:
        width = span*(.72-.22*t)
        long = 1.93
    else:
        width = span*(.943+.083*t)
        long = 2.83
    # Tranverse camber, folds and the thicker edge all affect the glancing highlight.
    contour = width*(.61*arc-.347*v)+.016*sin(3.7*t)
    depth = width*(.684*arc-.218*v)-.16*width*sin(v*pi)-.068*t
    contour += .089*width*sin(v*pi)+.043*sin(t*2*pi)
    relief = .013*sin(26.*v+5.*t)+.0042*sin(63.*v-7.*t+.55*sin(v*31.))
    if fresh:
        contour = .92*contour+.071*t
        band = 22.*t+1.43*sin(6.23*t+.42*side)+2.36*v
        ripple = 17.*v-5.*t+1.74*sin(5.*t+.4*side)
        relief += .047*sin(band)+.047*sin(ripple)+.017*sin(3.1*ripple)
        depth -= .068*t
    depth -= span*relief
    stroke = -long*t-.169*span*arc
    return xyz(side*(contour-.204*t), depth, stroke)


def panels(dye,side,hind=False):
    membrane,veins = Sculpt(),Sculpt()
    t,v = patch(88 if hind else 142,39 if hind else 58)
    def at(u,w):
        return foil(side,u,w,hind=hind,fresh=dye.fresh)
    raised = .28+.25*cos(v*18.+3.*t)+.13*sin(128.*v+33.*t)+.11*sin(33.*t)
    gleam = mix((.252,.274,.242),(.927,.637,.338),raised)
    pigment = mix(gleam,(.936,.762,.482),.61 if dye.fresh else .08)
    membrane.surface(at(t,v),pigment,mask=xyz(t,v,.93 if dye.fresh else .05),outward=side)

    def rib(path,radius,tone,steps=24):
        t = np.linspace(0.,1.,steps)
        u,w = np.array(path).T
        sites = np.linspace(0.,1.,len(path))
        p = at(np.interp(t,sites,u),np.interp(t,sites,w))
        tangent = unit(p[-1]-p[0])
        ref = np.eye(3)[np.argmin(abs(tangent))]
        thick = radius*(.50+.324*(1.-t)+.049*sin(16*t))
        if dye.fresh:
            tone = mix(tone,(.89,.74,.385),.6)
        veins.tube(p,thick,tone,sides=8,mask=COAT,ref=ref)

    ochre = (.727,.216,.012)
    amber = (.464,.119,.009)
    iron = (.086,.026,.007)
    honey = (.431,.21,.042)
    rib([(0.,0.),(.62,0.),(.842,0.),(1.,0.)],.016 if hind else .023,ochre,89)
    rib([(0.,1.),(.53,1.),(.84,1.),(1.,1.)],.0085,amber,77)
    rib([(0.,.041),(.34,.053),(.6,.072),(.84,.026)],.008,iron,57)
    rib([(0.,.124),(.157,.17),(.46,.137),(.612,.073)],.0134,ochre,45)
    rib([(0.,.22),(.21,.264),(.47,.294),(.596,.202),(.696,.155)],.013,amber,44)
    rib([(0.,.38),(.235,.49),(.479,.53),(.593,.459),(.65,.332)],.012,amber,44)
    rib([(0.,.6),(.186,.665),(.39,.684),(.565,.81),(.676,.818)],.012,honey,39)
    rib([(.015,.779),(.181,.823),(.361,.873),(.54,1.)],.0078,iron,39)
    rib([(.22,.26),(.235,.49)],.009,iron)
    rib([(.19,.665),(.181,.823)],.009,honey)
    rib([(.389,.684),(.478,.53)],.008,iron)
    rib([(.46,.137),(.47,.294)],.009,iron)
    rib([(.597,.201),(.61,.073)],.008,iron)
    # The apical cells form a fan of long polygons with irregular cross-veins.
    nodes = [(.697,.155),(.653,.332),(.587,.457),(.562,.611),(.565,.81),(.63,.936)]
    ends = [(.795,0.),(.937,.077),(.994,.25),(.987,.748),(.885,.98),(.734,1.)]
    rib(nodes,.0088,iron,48)
    for i,((a,b),(c,d)) in enumerate(zip(nodes,ends)):
        f = .34+.13*sin(i*2.91)
        knee = (a+(c-a)*f,b+(d-b)*f+.036*sin(i*1.67-.42))
        rib([(a,b),knee,(c,d)],.0067,mix(honey,iron,.47+.36*cos(i*1.79)),28)
    rib([(.592,.457),(.479,.53)],.009,amber)
    rib([(.562,.611),(.476,.531)],.008,amber)
    rib([(.555,.83),(.541,.99)],.0068,iron)
    rib([(.569,.588),(.716,.686),(.864,.937)],.0062,iron)
    rib([(.688,.188),(.762,.276),(.997,.452)],.0059,iron)
    if not hind:
        rib([(.633,.027),(.669,.032),(.718,.021)],.023,iron,19)
        rib([(.656,.042),(.699,.037),(.729,.034)],.009,ochre,14)
    return membrane,veins
