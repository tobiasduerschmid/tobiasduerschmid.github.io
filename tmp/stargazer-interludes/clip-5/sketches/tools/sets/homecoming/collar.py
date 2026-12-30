"""The pressure flange and blind fasteners of the last illuminated port."""
from math import pi, sin, cos
import numpy as np

OUT=(0,0,-1)


def outline(size,z,offset=0.):
    x,y,r=np.asarray(size)+offset
    # Quadratic shoulders match the original rolled profile of the window.
    t=np.linspace(0.,1.,17)[:,None]
    corners=[[(x-r,-y),(x,-y),(x,-y+r)],[(x,y-r),(x,y),(x-r,y)],
             [(-x+r,y),(-x,y),(-x,y-r)],[(-x,-y+r),(-x,-y),(-x+r,-y)]]
    ring=np.concatenate([(1.-t)**2*a+2.*t*(1.-t)*b+t*t*c for a,b,c in np.array(corners)])
    return np.column_stack((ring,np.full(len(ring),z)))


def flange(s,name,metal,outer,inner,z,depth,edge):
    angles=np.linspace(0.,pi/2,5)
    def return_lip(size,side):
        sections=[outline(size,z+depth+edge,-side*.002)]
        sections.extend(outline(size,z+depth+edge*cos(a),side*edge*sin(a)) for a in angles)
        sections.extend(outline(size,z-edge*sin(a),side*edge*cos(a)) for a in angles)
        sections.append(outline(size,z-edge,-side*.002))
        return sections
    skin=return_lip(outer,1)+return_lip(inner,-1)[::-1]
    s.skin(name,metal,np.asarray(skin+[skin[0]])[:,::-1])


def bolt_pattern():
    for side in (-1,1):
        for i in range(-6,7):
            yield .158*i,.595*side,-.048,1.
        for i in range(-2,3):
            yield 1.124*side,.162*i,-.051,1.
        for i in range(-4,5):
            yield 1.647*side,.18*i,-.1627,1.91
        for i in range(-6,7):
            yield .175*i,.873*side,-.1627,1.91


def mounting(s):
    s.group('Starboard • pressure flange')
    s.material('Port bronze',0xb38d5c,metal=.62,rough=.328)
    s.material('Port gasket',0x21212b,metal=.648,rough=.45)
    s.material('Port steel',0x737b8e,metal=.584,rough=.473)
    flange(s,'Outer gasket','Port gasket',(1.83,.968,.31),(1.242,.687,.324),-.113,.116,.019)
    flange(s,'Compression plate','Port steel',(1.782,.921,.292),(1.253,.708,.327),-.144,.048,.0141)
    flange(s,'Witness lip','Port bronze',(1.371,.839,.447),(1.347,.815,.423),-.161,.023,.0043)
    flange(s,'Inner gasket','Port gasket',(1.248,.707,.314),(1.166,.626,.249),-.152,.05,.0092)
    for side in (-1,1):
        s.bar('Bond','Port bronze',[side*1.35,0,-.1582],[.038,1.81,.0028],radius=.0011)
        s.bar('Joint','Port gasket',[side*1.476,0,-.1582],[.012,1.817,.0022],radius=.001)
    disk=np.array([(14,-6.4),(14,1.2),(13.2,3.),(11.4,3.8),(6.7,3.8),(5.9,1.)])
    cap=np.array([(6.9,.1),(6.9,3.5),(6.2,3.68),(.01,3.68)])
    for i,(x,y,z,scale) in enumerate(bolt_pattern()):
        size=np.array([scale*.001,.001])
        s.turn('Stud','Port bronze',(x,y,z),disk*size,axis=OUT,count=16)
        # Rotate only the hex recess, leaving the bearing shoulder concentric.
        socket=s.turn('Keyway','Port gasket',(0,0,0),cap*size,axis=OUT,count=6)
        socket.rotation_euler.y=i*1.725
        socket.location=x,-z,y
