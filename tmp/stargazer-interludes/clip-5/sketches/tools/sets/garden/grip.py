"""Feet keep fixed purchase on the irregular bark while the knee and tibia articulate."""
import numpy as np
from math import sin,cos,pi
from mathutils import Matrix,Vector
from bark import RADIUS,point
from cuticle import COAT,raised_mesh
from sculpt import Sculpt,mix,xyz


def bend(n):
    n = min(1.,max(0.,n))
    return n*n*n*(10.+n*(-15.+n*6.))


def turn(axis,t):
    return Matrix.Rotation(t,4,axis)


def body_mark(s,z,angle,above=.49):
    return Matrix.Translation(Vector(point(s,z,above)))@turn('Z',s/RADIUS)@turn('Y',angle)


def segment(dye,part):
    mesh = Sculpt()
    t = np.linspace(0.,1.,28)
    if part=='Thigh':
        r = .046+.011*np.cos(8.*t)+.021*np.sin(np.pi*t)
        color = mix(dye.ochre,dye.black,.54+.31*np.sin(2.61*t))
        bend_y = .031*np.sin(np.pi*t)
    else:
        r = .024+.011*np.cos(np.pi*t)+.013*t**7
        color = mix(dye.ochre,dye.black,.34+.22*np.cos(t*13.1))
        bend_y = -.011*np.sin(np.pi*t)
        for x in (-1.,1.):
            for i in range(5):
                z = .224+.138*i
                tip = (x*(.062+.006*sin(i)),.016,z+.095)
                raised_mesh(mesh,(.016*x,.002,z),(.057*x,.003,z+.044),tip,.0076,dye.rim)
    mesh.tube(xyz(0.,bend_y,t),r,color[:,None],sides=13,mask=COAT)
    size = r[0]*1.19
    mesh.bead((0.,0.,0.),(size,size,.079),dye.rim,sides=15,steps=9,mask=COAT)
    mesh.bead((0.,0.,.974),(r[-1],r[-1],.072),dye.black,sides=13,steps=9,mask=COAT)
    return mesh


def claw(dye):
    mesh = Sculpt()
    t = np.linspace(0.,1.,24)
    for i in range(3):
        z = t*.331+.33*i
        r = (.031+.005*np.cos(6.28*t))*(1.-z*.33)
        mesh.tube(xyz(0.,.013*np.sin(pi*z),z),r,mix(dye.rim,dye.ochre,t)[:,None],
                  sides=10,mask=COAT)
    for sign in (-1.,1.):
        raised_mesh(mesh,(0.,0.,.784),(sign*.043,.027,.92),(sign*.024,-.028,1.043),
                    .011,dye.black)
    return mesh


def fitted(start,end,size):
    axis = end-start
    rotation = axis.normalized().to_track_quat('Z','Y')
    return Matrix.LocRotScale(start,rotation,Vector((size,size,max(.0001,axis.length))))


def foot(s,z,yaw,side,j,size):
    along = side*(.98,1.106,.998)[j]+side*.047*sin(j*3.7)
    up = (1.12,.117,-.968)[j]+.12*cos(side+j)
    return (s+size*(along*cos(yaw)+up*sin(yaw)),z+size*(up*cos(yaw)-along*sin(yaw)))


def foothold(mark,side,j,size):
    s,z = mark
    at = Vector(point(s,z,.007))
    start = Vector(point(s-side*.094*size,z-(.146,.052,-.123)[j]*size,.061*size))
    return start,at


def step(s,z,side,j,size,seconds):
    """Take the first three short alternating steps from the old case to the tree."""
    previous = foot(s,z+.02,.03,side,j,size)
    next_mark = foot(s,z+.897,.068,side,j,size)
    land = 1.48+j*1.18+(.76 if side<0 else 0.)
    forward = bend((seconds-land+.705)/1.16)
    a,b = foothold(previous,side,j,size)
    c,d = foothold(next_mark,side,j,size)
    arc = sin(pi*forward)
    lift = turn('Z',s/RADIUS).to_3x3()@Vector((side*.051,-.23,.058))
    return a.lerp(c,forward)+lift*arc,b.lerp(d,forward)+lift*arc


def joint(root,ankle,pose,side,j,size):
    """A two-segment inverse kinematic chain in the outward plane of the leg."""
    diff = ankle-root
    reach = max(1.e-5,diff.length)
    upper = (.482,.553,.611)[j]*size
    lower = (.566,.612,.727)[j]*size
    scale = max(1.,reach/(.988*(upper+lower)))
    upper *= scale
    lower *= scale
    direction = diff/reach
    along = (upper*upper-lower*lower+reach*reach)/(2.*reach)
    rise = max(0.,upper*upper-along*along)**.5
    preferred = pose.to_3x3()@Vector((side*.76,-.79,(.76,.42,-.84)[j]))
    plane = (preferred-direction*preferred.dot(direction)).normalized()
    return root+direction*along+rise*plane


def legs(performer,pose,t):
    size = performer.size
    for side,letter in ((-1,'L'),(1,'R')):
        for j in range(3):
            root = pose@Vector((side*(.251+.064*j),.21,.562-.337*j))
            if performer.dye.fresh:
                ankle,toe = step(performer.s,performer.z,side,j,size,t)
            else:
                location = foot(performer.s,performer.z,performer.yaw,side,j,size)
                ankle,toe = foothold(location,side,j,size)
            knee = joint(root,ankle,pose,side,j,size)
            yield f'Thigh {letter}{j+1}',fitted(root,knee,size)
            yield f'Shin {letter}{j+1}',fitted(knee,ankle,size)
            yield f'Claw {letter}{j+1}',fitted(ankle,toe,size)
