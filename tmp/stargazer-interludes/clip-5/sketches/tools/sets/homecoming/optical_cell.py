"""A pair of recessed diaphragm stops and coated windows, dimensions in millimetres."""
from math import pi, cos, sin
import numpy as np
from workshop import Workshop

OUT = (0, 0, -1)
RETAINING = [ (111.38,481), (111.38,486.9), (110.2,490.2), (104,494), (102,496.4),
              (95.6,496.4), (94,495.4), (91.4,495.4), (90.7,496.8),
              (86,497.8), (85,498.7), (82,498.7), (81,497.8), (80,494.8),
              (77.2,493.3), (76,490.6), (76,484.8), (106.9,481), (111.38,481) ]


def diaphragm(s, x, aperture, count):
    # A rounded polygon at the entrance pupil. Each leaf sweeps behind
    # its neighbour with a rolled edge and a slight change in pitch.
    width=2*pi/count
    r,t=np.meshgrid(np.linspace(0.,1.,10),[0.,.024,.08,.31,.58,.8,.98,1.],indexing='ij')
    radius=(1-r)*aperture/np.cos(width*(t-.5))+r*78.
    sweep=.46*r+.13*r*r
    depth=489.+1.23*t+.45*r-.52*np.exp(-t*39.)-.35*np.exp((t-1.)*93.)
    for i in range(count):
        a=(i+t)*width+sweep
        points=np.stack([radius*np.cos(a)+x,radius*np.sin(a)-610,-depth],axis=-1)
        s.skin('Diaphragm leaf','Obsidian vanes',points*.001,closed=False)


def objective(s,x,colour):
    lens=s.material(colour,0xa5d9ff if x<0 else 0xffc183,rough=.069,metal=.02)
    p=lens.node_tree.nodes.get('Principled BSDF').inputs
    p['Transmission Weight'].default_value=.982
    p['IOR'].default_value=1.496
    p['Thin Film Thickness'].default_value=370 if x<0 else 253
    p['Thin Film IOR'].default_value=1.36
    center=(x*.001,-.61,0)
    def turn(name,finish,profile):
        s.turn(name,finish,center,np.asarray(profile)*.001,axis=OUT,count=96)
    turn('Lens carrier','Light trap',RETAINING)
    turn('Retaining wire','Beryllium',
         [(90.4,495.9),(90.,498.),(89.,498.6),(87.3,498.3),(86.9,497.1),(90.4,495.9)])
    turn('Inner rebate','Light trap',
         [(76,489),(76,492),(73,492),(72,490.8),(72,489),(76,489)])
    turn('Index ring','Beryllium',[(73,491.9),(72.4,492.4),(71.8,491.8),(71.8,490)])
    # Both sides of the 2.1 mm meniscus. The edge is seated in the carrier.
    r=np.linspace(0.,81.,17)
    sag=np.sqrt(318.**2-r**2)-318.
    surface=list(zip(r,sag+504.1))+list(zip(r[::-1],sag[::-1]+506.2))
    turn('Meniscus',colour,surface)
    for i in range(6):
        angle=pi*(i/3+.13)
        at=(.001*(x+98.55*cos(angle)),-.61+.09855*sin(angle),-.4963)
        s.turn('Pin spanner hole','Obsidian vanes',at,
               [(.0027,0),(.0025,.00053),(.0019,.00059),(.0016,.00022),(0,.00022)],
               axis=OUT,count=12)
    diaphragm(s,x,33.2 if x<0 else 42.8,9 if x<0 else 7)


def build(scene=None):
    s=Workshop(scene)
    s.group('Survey • paired objectives')
    s.material('Light trap',0x272a33,rough=.311,metal=.82,grain=260)
    s.material('Beryllium',0xb8a787,rough=.203,metal=.872)
    s.material('Obsidian vanes',0x353e51,rough=.278,metal=.646,grain=602)
    objective(s,-170,'Sapphire coat')
    objective(s,170,'Amber coat')
    s.weld_profiles()
    return s


if __name__=='__main__':
    build().to_player('objectives')
