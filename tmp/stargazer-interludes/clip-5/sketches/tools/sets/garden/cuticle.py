"""Head, thorax and telescoping abdomen of a periodical cicada. Centimetres."""
from dataclasses import dataclass
import numpy as np
from numpy import cos, pi, sin
from sculpt import Sculpt, mix, patch, rotate, unit, xyz


@dataclass(frozen=True)
class Pigment:
    black: tuple
    rim: tuple
    ochre: tuple
    eye: tuple
    fresh: bool = False
    shed: bool = False


ADULT = Pigment((.004,.006,.009),(.035,.046,.061),(.661,.171,.014),(.609,.022,.006))
NEW = Pigment((.399,.191,.068),(.856,.667,.364),(.969,.383,.145),(.49,.074,.029),fresh=True)
SHELL = Pigment((.103,.042,.012),(.385,.179,.048),(.664,.283,.052),(.286,.155,.076),shed=True)
COAT = (.72,0.,0.)
LENS = (1.,1.,0.)
HAIR = (0.,0.,1.)


def raised_mesh(body, start, middle, stop, radius, color, *, sides=7):
    t = np.linspace(0.,1.,17)
    spline = mix(mix(start,middle,t),mix(middle,stop,t),t)
    n = unit(np.asarray(stop)-start)
    tangent = np.eye(3)[np.argmin(abs(n))]
    body.tube(spline,radius*(.47+.53*sin(t*pi)**.5),color,mask=COAT,ref=tangent,sides=sides)


def abdomen(body,dye):
    # The soft membrane under the interlocking tergites closes the underside
    # between the abdominal rings, even where a groove is seen edge on.
    t,v = patch(51,42,True)
    width = .057+.335*sin(t*pi*.61)**.69
    skin = xyz(width*sin(v*2*pi),.036+.091*(1.-t)**2+width*.856*cos(v*2*pi),-1.35+1.45*t)
    body.surface(skin,mix(dye.black,dye.ochre,.21),wrapped=True,mask=COAT)
    rings = 8
    for i in range(rings):
        t,v = patch(10,54,True)
        band = t**.93
        a = 2*pi*v
        ahead = np.clip((i+band*1.17)/rings,0.,1.)
        w = .079+.357*sin(ahead*pi*.61)**.69
        w *= 1.+.039*sin(pi*t)-.034*t**8
        long = -1.35+ahead*1.45
        edge = (.051*cos(2*a+pi)+.023*cos(a))*(1.-.13*t)
        edge += .009*sin(8.*a+1.29*i)*t
        y = (.036+.091*(1.-ahead)**2) + w*.874*cos(a)
        points = xyz(w*sin(a),y,long+edge)
        ribs = .45+.23*cos(a*4.6+t)-.13*cos(39*a+t)
        base = mix(dye.black,dye.rim,ribs)
        side = np.exp(-51.*(.26-cos(a))**2)
        rim = .29*np.exp(-138*(t-.175)**2)*(.19+.62*cos(a)**4+.3*side)
        rim += .58*side*(.18+.69*t**3)
        color = mix(base,dye.ochre,rim)
        body.surface(points,color,wrapped=True,mask=COAT)
        for sign in (-1,1):
            x = sign*(.089+.347*sin((i+.54)/rings*pi*.61)**.69)
            z = -1.35+(i+.5)*1.45/rings
            body.bead((x,.052,z),(.013,.027,.015),dye.black,steps=5,sides=8)
    body.bead((0.,.142,-1.323),(.078,.075,.102),dye.black,sides=16)
    for sign in (-1.,1.):
        raised_mesh(body,(sign*.046,.14,-1.27),(sign*.132,.093,-1.35),(sign*.071,.102,-1.427),
                    .019,dye.rim)


def thorax(body,dye):
    body.bead((0.,.129,.245),(.465,.244,.585),dye.black,sides=46,steps=28)
    plates = []
    # Dorsal join remains open in the brown cast skin.
    for lower,upper,span,front in [(-.17,.469,.519,False),(.395,.755,.56,True)]:
        t,v = patch(32,95)
        seam = .23+.13*t+.07*sin(11*t) if dye.shed else 0.
        a = -pi+seam+v*(2*pi-2*seam)
        w = span*(.91+.133*sin(pi*t)**.5-.108*t**2)
        d = (.395 if front else .428)*(.86+.21*sin(pi*t)**.67)
        channel = np.exp(-96.*(abs(sin(a))-.385-.16*t)**2)
        crease = np.exp(-210.*sin(a)**2)
        dorsal = np.maximum(0.,-cos(a))
        h = d*(1.-(.082*crease+.064*channel)*dorsal+.009*sin(a*11.+t))
        z = lower+(upper-lower)*t+.064*cos(2.*a)+.036*cos(4.*a+.18)
        if front:
            z += .053*sin(a)**4*(.82-t)
        else:
            z -= .111*dorsal**12*(1.-t)**2
        points = xyz(w*sin(a),h*cos(a),z)
        plates.append(points)
        color = mix(dye.black,dye.rim,.34+.22*dorsal+.09*sin(a*9.)+.12*t-.26*channel)
        if front:
            border = .26*np.exp(-260.*(t-.11)**2)+.09*np.exp(-113.*(t-.91)**2)
        else:
            border = .12*np.exp(-162.*(t-.16)**2)+.18*channel*dorsal**3
        body.surface(points,mix(color,dye.ochre,border),mask=COAT)
        if dye.shed:
            for edge in (0,-1):
                margin = points[:,edge]
                body.tube(margin,.014+.007*sin(19.*t[:,0]),dye.ochre,sides=9)
                inner = margin.copy()
                inner[:,1] += .046
                body.surface(np.stack([margin,inner],axis=1),dye.black)
    for sign in (-1,1):
        # Shoulder caps and the pale crux on the mesonotum.
        body.bead((.41*sign,-.163,.274),(.129,.18,.225),dye.rim,roll=.31*sign,
                  sides=27,steps=20,mask=COAT)
        raised_mesh(body,(.071*sign,-.387,-.123),(.236*sign,-.481,-.062),
                    (.391*sign,-.294,.133),.021,mix(dye.rim,dye.ochre,.36))
        raised_mesh(body,(.287*sign,-.335,.398),(.108*sign,-.461,.631),
                    (.335*sign,-.303,.769),.013,dye.black)
        for n in range(3):
            body.bead((sign*(.203+.076*n),.212,.551-.331*n),(.108,.131,.134),
                      mix(dye.rim,dye.ochre,.33),sides=21,steps=10,mask=COAT)
    return plates


def head(body,dye):
    # Broad vertex between the compound eyes, forehead and ribbed clypeus.
    body.bead((0.,.021,.823),(.529,.318,.252),mix(dye.rim,dye.black,.55),
              sides=47,steps=25,mask=COAT)
    body.bead((0.,.035,1.008),(.243,.27,.151),dye.black,sides=42,steps=21,mask=COAT)
    for j in range(11):
        z = .949+j*.019
        w = .176*np.sqrt(max(.04,1.-((z-1.008)/.157)**2))
        raised_mesh(body,(-w,.192,z),(0.,.343,z+.04),(w,.192,z),.009,dye.rim)
    for side in (-1.,1.):
        body.bead((.427*side,-.005,.87),(.21,.239,.186),dye.black,roll=.39*side,
                  sides=29,steps=18,mask=COAT)
        eye = np.array((.505*side,-.109,.914))
        body.bead(eye,(.149,.183,.154),dye.eye,roll=.41*side,
                  sides=60,steps=42,mask=LENS if not dye.shed else COAT)
        body.bead((.282*side,-.086,1.008),(.058,.071,.067),mix(dye.black,dye.ochre,.29),
                  sides=17,steps=12,mask=COAT)
        raised_mesh(body,(.058*side,-.26,.869),(.214*side,-.317,.909),
                    (.382*side,-.229,.881),.023,dye.black)
        raised_mesh(body,(.193*side,-.24,.949),(.249*side,-.294,.934),
                    (.343*side,-.18,.966),.008,dye.ochre)
    for x,z in ((-.086,.874),(.086,.874),(0.,.962)):
        r = .026 if not x else .024
        y = -.279 if x else -.265
        body.bead((x,y,z),(r+.011,r+.01,r+.011),dye.black,sides=14)
        body.bead((x,y-.015,z),(r,.87*r,r),dye.eye,sides=20,steps=12,mask=COAT)
    raised_mesh(body,(0.,.216,1.026),(.03,.45,.67),(0.,.386,-.174),.021,
                mix(dye.ochre,dye.black,.5))


def granules(body,dye):
    """Low relief at the impressed lines of the pronotum and cast head."""
    random = np.random.default_rng(902)
    for side in (-1,1):
        for i in range(29):
            t = i/28.
            angle = side*(.363+.686*t+.054*sin(21.*t))
            x = .49*sin(angle)
            z = .514+.094*cos(angle*2)+.021*sin(t*18.)
            y = -.401*cos(angle)
            r = random.uniform(.006,.016)
            body.bead((x,y,z),(r,.78*r,1.4*r),mix(dye.ochre,dye.black,.638+.23*t),
                      steps=4,sides=6)
        for _ in range(91):
            phase = random.uniform(-.29,2.63)
            n = unit(xyz(side*cos(phase),-sin(phase),random.uniform(-.34,.57)))
            base = rotate(n*[.21,.239,.186],0.,.39*side)
            n = unit(base)
            here = np.array((side*.427,-.005,.87))+base-.004*n
            length = random.uniform(.025,.073)
            t = np.linspace(0.,1.,4)
            spine = here+t[:,None]*(n*length+[side*.021,-.026,-.031])
            body.tube(spine,.0022*(1.-.973*t),
                      mix(dye.rim,(.83,.642,.471),random.uniform(.23,.63)),sides=4,mask=HAIR,
                      ref=(0.,0.,1.))
        if dye.shed:
            # Dry wing pads are still attached to the skin left behind.
            u,w = patch(18,12)
            edge = np.sqrt(sin(u*pi))*(1.+.081*sin(u*14.))
            panel = xyz(side*(.397+.046*edge+.082*w*edge),
                        -.194+.289*w*edge+.082*u,
                        .39-.811*u+.027*sin(8*w)*edge)
            body.surface(panel,mix(dye.ochre,dye.black,.76-.27*w-.16*sin(w*16.)),mask=COAT)
            for j in (0,3,10,12):
                body.tube(panel[:,j],.006,mix(dye.ochre,dye.rim,.4),sides=6)


def pile(body,dye,plates):
    # Short, individually tapered setae along the collar catch the sunset.
    random = np.random.default_rng(747)
    t = np.linspace(0.,1.,4)
    for _ in range(780):
        turn = random.uniform(-1.74,1.74)
        n = xyz(sin(turn),-cos(turn),random.uniform(-.18,.17))
        # Follow the actual rolled exoskeleton, including its raised seam.
        ring = random.integers(3)
        plate = plates[int(ring!=2)]
        row = np.clip((.43,.225,.69)[ring]+.1*random.normal(),0.,.999)*(len(plate)-1)
        col = (-turn/(2*pi)%1)*(plate.shape[1]-1)
        i,j = int(row),int(col)
        a,b = row-i,col-j
        near = (1.-b)*plate[i,j]+b*plate[i,j+1]
        far = (1.-b)*plate[i+1,j]+b*plate[i+1,j+1]
        at = (1.-a)*near+a*far-.003*n
        course = at+t[:,None]*(n*random.uniform(.024,.084)+[0.,0.,-.034])
        body.tube(course,.0021*(1.-.972*t),
                  mix(dye.rim,(.843,.719,.549),random.uniform(.12,.52)),sides=4,mask=HAIR,ref=(0.,0.,1.))


def insect(dye):
    body = Sculpt()
    abdomen(body,dye)
    plates = thorax(body,dye)
    head(body,dye)
    granules(body,dye)
    if not dye.shed:
        pile(body,dye,plates)
    return body


def feeler(dye,sign):
    shape = Sculpt()
    t = np.linspace(0.,1.,34)
    p = xyz(sign*(.193*t+.044*sin(2.86*t)),.11*t**2-.046*sin(t*pi),.477*t-.132*t**2)
    r = .015*(1.-t)**1.2+.0026+.0039*np.exp(-483*(t-.261)**2)
    shape.tube(p,r,mix(dye.black,dye.rim,.76*t)[:,None],sides=9,mask=COAT)
    return shape
