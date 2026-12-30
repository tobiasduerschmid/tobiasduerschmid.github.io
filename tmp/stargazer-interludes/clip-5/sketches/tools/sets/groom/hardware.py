"""Small-scale jewellery and crew communication hardware. Dimensions in mm."""
from collections import defaultdict
from dataclasses import dataclass
import numpy as np
from scipy.interpolate import CubicSpline

# Linear reflectance, roughness, metallic, optional emission strength.
FINISHES = {
    'Padding': ((.012,.011,.011),.63, .00,0),
    'Ceramic': ((.019,.022,.031),.32, .43,0),
    'Black nickel': ((.076,.079,.086),.23, .87,0),
    'Grille': ((.002,.002,.003),.77,.06,0),
    'Microphone mesh': ((.004,.004,.005),.74,.83,0),
    'Silicone': ((.020,.024,.031),.48,.15,0),
    'Copper': ((.203,.084,.036),.31,.70,0),
    'Gold': ((.86,.37,.067),.138,.95,0),
    'Platinum': ((.19,.17,.15),.19,.92,0),
    'Brilliant': ((.63,.60,.56),.093,.72,.123),
    'Indicator': ((.004,.37,.52),.24,.19,.78),
    'Lens': ((.002,.058,.087),.27,.18,.11),
}
UP = np.array([0.,0.,1.])


def finishes(key):
    """The two radios have different light pipes and grille materials."""
    if key=='mara':
        return {**FINISHES,
                'Ceramic': ((.02,.024,.026),.275,.48,0),
                'Black nickel': ((.097,.099,.102),.279,.87,0),
                'Padding': ((.019,.018,.017),.57,.02,0),
                'Silicone': ((.012,.014,.016),.30,.14,0),
                'Brushed steel': ((.116,.119,.124),.234,.84,0),
                'Indicator': ((.004,.419,.553),.20,.13,2.12),
                'Signal core': ((.009,.655,.835),.14,.13,2.62),
                'Black capsule': ((.009,.011,.012),.162,.47,0),
                'Monitor': ((.012,.162,.183),.25,.21,.72),
                'Gold': ((.562,.299,.149),.125,.94,0),
                'Microphone mesh': ((.003,.003,.004),.81,.015,0)}
    if key!='sophia':
        return FINISHES
    return {**FINISHES,
            'Ceramic': ((.039,.046,.052),.209,.36,0),
            'Black nickel': ((.13,.143,.158),.253,.876,0),
            'Indicator': ((.01,.5,.72),.21,.13,1.58),
            'Signal core': ((.083,.73,1.),.17,.11,2.23),
            'Platinum': ((.249,.21,.179),.154,.954,0),
            'Brilliant': ((.847,.831,.809),.041,.917,0)}


@dataclass
class Part:
    name: str
    finish: str
    vertices: np.ndarray
    faces: np.ndarray
    smooth: bool = True


def unit(v):
    return v / np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1.e-8)


def frame(out,up=UP):
    n = unit(np.asarray(out,dtype=float))
    ex = unit(np.cross(up,n))
    return ex, np.cross(n,ex), n


def join_rings(coords,closed=False):
    rows, steps = coords.shape[:2]
    a = np.arange((rows if closed else rows-1)*steps)
    b = np.where(a%steps==steps-1,a-steps+1,a+1)
    sides = np.vstack([np.stack((a,b,b+steps),axis=1),np.stack((a,b+steps,a+steps),axis=1)])
    points = coords.reshape(-1,3)
    if closed:
        return points, sides%(rows*steps)
    # Cap the two ends of a turned case or cable, including ends hidden
    # inside the hinge or the microphone capsule.
    i = np.arange(steps)
    low = np.stack((i,(i-1)%steps,np.full(steps,len(points))),axis=1)
    high = np.stack((len(points)-steps+i,len(points)-steps+(i+1)%steps,
                     np.full(steps,len(points)+1)),axis=1)
    points = np.vstack((points,coords[0].mean(0),coords[-1].mean(0)))
    return points,np.vstack((sides,low,high))


class Workshop:
    """Combine repeated screws, grille pores and prongs into one mesh per finish."""
    def __init__(self):
        self.meshes = defaultdict(list)

    def parts(self):
        for (name,finish), rows in self.meshes.items():
            count = 0
            indices = []
            for v,t in rows:
                indices.append(t+count)
                count += len(v)
            vertices = np.vstack([v for v,_ in rows])*.001
            yield Part(name,finish,vertices,np.vstack(indices),finish!='Brilliant')

    def case(self,label,finish,at,axis,profile,*,aspect=1.,extend=0.,up=UP,steps=40,roundness=1.):
        """Spin a cut profile around the case axis. Extend straight sides for switches."""
        x,y,n = frame(axis,up)
        angle = 2*np.pi*(np.arange(steps)+.5)/steps
        def arc(a):
            return np.sign(a)*np.abs(a)**roundness
        al = arc(np.cos(angle))[:,None]*x + aspect*arc(np.sin(angle))[:,None]*y
        extension = extend*np.sign(np.sin(angle))[:,None]*y
        rings = np.stack([np.asarray(at)+z*n+al*r+extension for z,r in profile])
        self.meshes[label,finish].append(join_rings(rings))

    def dome(self,label,finish,centre,normal,radius,height,steps=24):
        profile = [(height*np.sin(a),radius*np.cos(a)) for a in np.linspace(-.22,1.47,8)]
        self.case(label,finish,centre,normal,profile,steps=steps)

    def tube(self,label,finish,path,radius,steps=14,*,plane=None):
        centre = np.asarray(path)
        if plane is not None:
            # A closed wire has one shared ring at the join. Transport both
            # axes across that ring to avoid a break in the metal highlight.
            tangent = unit(np.roll(centre,-1,axis=0)-np.roll(centre,1,axis=0))
            x = unit(np.cross(plane,tangent))
        else:
            tangent = unit(np.gradient(centre,axis=0))
            guide = np.array([1.,0.,0.]) if abs(tangent[0,0])<.72 else UP
            x = []
            for t in tangent:
                guide = unit(guide-t*np.dot(guide,t))
                x.append(guide)
            x = np.asarray(x)
        phase = 2*np.pi*np.arange(steps)[None,:,None]/steps
        y = np.cross(tangent,x)
        out = np.cos(phase)*x[:,None,:]+np.sin(phase)*y[:,None,:]
        rings = centre[:,None,:]+np.asarray(radius).reshape(-1,1,1)*out
        self.meshes[label,finish].append(join_rings(rings,closed=plane is not None))

    def band(self,label,finish,centre,axis,radius,thickness,aspect=1.,steps=64):
        x,y,_ = frame(axis)
        angle = np.linspace(0,2*np.pi,steps,endpoint=False)[:,None]
        path = centre+radius*(x*np.cos(angle)+aspect*y*np.sin(angle))
        self.tube(label,finish,path,thickness,steps=9,plane=axis)

    def indicator(self,label,centre,axis,tilt,length,width):
        for metal,level,r in [('Black nickel',.34,2.01),('Grille',.59,1.69),('Lens',.74,1.34),('Indicator',.85,.74)]:
            self.case(label,metal,centre,axis,
                      [((level-.47)*width,r*width*.9),((level-.24)*width,r*width),
                       (level*width,r*width*.89),(level*width+.02,r*width*.66)],
                      up=tilt,extend=length*.5,steps=18)


def brilliant(work,label,seat,normal,radius,phase):
    # The octagonal table, crown and girdle have offset cuts. Each pair
    # of adjacent star facets catches the cabin from different directions.
    x,y,n = frame(normal)
    step = np.pi/4
    profile = [(-.32,.48,0.),(-.003,.985,-.5),(.082,1.,-.5),(.431,.74,-1.),(.601,.45,-1.5)]
    rings = []
    for z,r,offset in profile:
        angle = phase+step*(np.arange(8)[:,None]+offset)
        rim = np.cos(angle)*x+np.sin(angle)*y
        rings.append(seat+radius*(z*n+r*rim))
    work.meshes[label,'Brilliant'].append(join_rings(np.asarray(rings)))


def diamond_studs(work, skin):
    """Angle each rosette along its own lobe, keeping only the post inside."""
    for side in (-1,1):
        label = 'Rosette • '+('right' if side<0 else 'left')
        base,normal = skin.front(71.82*side,1513.2)
        x,y,n = frame(normal)
        # The smiling cheeks carry the lobes by different amounts. The
        # bezel stands just proud of each lobe at full jaw travel.
        base = base+n*(.12 if side<0 else .28)
        work.case(label,'Platinum',base,n,[(-2.,.39),(.19,.4),(.43,.91),
                                          (.94,1.03),(1.18,.91)],steps=24)
        # A cluster of small cuts gives a broken reflection in the centre.
        for i in range(4):
            phase = .29+i*np.pi/2.
            direction = x*np.cos(phase)+y*np.sin(phase)
            brilliant(work,label,base+n*1.264+.527*direction,
                      unit(n+.31*direction),.368,phase)
        for j in range(7):
            phase = .36+j*np.pi*2./7.
            radial = np.cos(phase)*x+np.sin(phase)*y
            across = np.cross(n,radial)
            angle = np.linspace(0.,np.pi*2.,24,endpoint=False)[:,None]
            lift = .99+.22*np.cos(angle)+.08*np.sin(angle+phase)
            rise = 2.14+1.32*np.cos(angle)
            bow = .753*np.sin(angle)*(1.+.18*np.cos(angle))
            wire = base+n*lift+radial*rise+across*bow
            work.tube(label,'Platinum',wire,.163,steps=10,plane=n)
            facet = unit(n+.28*radial+.165*np.cos(phase*3.)*across)
            seat = base+n*(1.14+.076*np.sin(phase*3.))+radial*2.22
            work.case(label,'Platinum',seat,facet,[(-.36,.477),(-.27,.781),
                                                   (-.07,.792),(.036,.672)],steps=12)
            brilliant(work,label,seat+.031*facet,facet,.545,phase)
            # Alternate high and low facets. Small prongs hold the bright
            # stones along the outside of the open petals.
            for at,tangent,z,radius in [(3.11,.06,1.35,.368),(1.43,.25,1.14,.272),
                                        (2.31,-.684,1.23,.241)]:
                centre = base+at*radial+tangent*across+z*n
                axis = unit(n+.38*radial+tangent*across)
                work.dome(label,'Platinum',centre-.14*n,axis,radius*1.11,.14,steps=8)
                brilliant(work,label,centre,axis,radius,phase+tangent)
            work.dome(label,'Platinum',seat+.61*across+.074*n,facet,.173,.243,steps=9)


def cushion(work,label,seat,profile):
    """Close the foam around the opening, leaving room for the ear inside."""
    centre,x,y,n,cap,heights = seat
    # Heights are measured axially on the unposed skull at 7.5 degree
    # intervals. A periodic spline keeps the edge continuous at the seam.
    samples = np.arange(49)
    depth = CubicSpline(samples,[*heights,heights[0]],bc_type='periodic')
    arc = np.arange(96)[:,None]*np.pi/48
    rim = x*np.cos(arc)+y*np.sin(arc)
    contact = depth(np.arange(96)[:,None]*.5)
    rings = np.stack([centre+radius*rim+n*(contact+t*(cap-contact))
                      for radius,t in profile])
    work.meshes[label,'Padding'].append(join_rings(rings,closed=True))


def eartip(work,base,frame_axes):
    x,y,n = frame_axes
    # The front wall compresses against the tragus. The rear skirt extends
    # into the bowl, with its central bore left open for the speaker.
    contour = [.30,-.07,-.58,-1.1,-1.9,-2.9,-3.8,-4.1,-4.4,-4.6,-4.9,-5.1,
               -5.2,-5.2,-5.2,-5.2,-5.2,-5.2,-5.2,-5.2,-5.2,-5.2,-5.2,-5.2,
               -5.2,-5.2,-5.2,-5.2,-5.2,-5.1,-4.6,-3.1,-1.25,-.61,-.33,-.1,
               .11,.24,.36,.51,.69,.84,1.01,1.10,1.16,1.09,.93,.68]
    seat = base,x,1.16*y,n,1.72,contour
    cushion(work,'Communicator',seat,[(3.1,0.),(4.3,.02),(5.69,.18),(6.41,.45),
            (6.47,.68),(6.,.91),(5.29,1.),(2.1,.96),(1.84,.79),(1.9,.19),(2.3,.035)])


def earcup(work,pad,n):
    x,y,_ = frame(n)
    # The upper rear seam lifts over the helix. On the temple, the lip
    # spreads against the face instead of filling the volume of the pinna.
    contour = [-.58,-1.13,-1.94,-2.47,-2.72,-2.81,-2.82,-2.74,-2.61,-2.55,-2.52,-2.51,
               -2.46,-1.53,2.1,6.73,8.07,8.62,9.03,9.37,9.54,9.51,9.13,8.37,
               7.68,7.93,8.34,8.32,8.20,7.84,7.38,7.16,6.97,6.88,6.83,6.44,
               5.65,4.54,3.22,1.36,-.47,-.80,-.49,.11,.23,.10,-.01,-.16]
    seat = pad,x,1.445*y,n,14.,contour
    cushion(work,'Headset • right',seat,[(20.,0.),(23.,0.),(24.,.03),(24.82,.11),
            (25.41,.34),(25.27,.62),(24.14,.85),(21.,1.),(18.,.98),(16.98,.73),
            (16.78,.24),(17.5,.072),(18.45,.011)])


def receiver(work):
    label = 'Communicator'
    axis = (-.74,-.67,.04)
    up = (-.45,.34,.90)
    x,y,n = frame(axis,up)
    base = np.array([-73.35,-12.95,1535.38])
    eartip(work,base,(x,y,n))
    work.case(label,'Ceramic',base,n,[(.95,5.85),(1.26,6.35),(2.7,6.97),(5.1,6.98),
                                     (6.48,6.17),(7.12,4.62)],extend=1.84,up=up)
    work.case(label,'Black nickel',base,n,[(2.7,6.82),(3.,7.15),(3.54,7.21),(3.76,6.9)],
              up=up,extend=1.84)
    work.case(label,'Silicone',base,n,[(6.75,4.87),(7.21,4.86),(7.66,4.16),(7.82,2.27)],
              up=up,extend=1.47)
    # Thin nickel trim sits at the change of curvature in the hard dome.
    work.case(label,'Black nickel',base,n,[(6.62,5.91),(6.79,5.84),(6.94,5.42),(7.08,4.82)],
              up=up,extend=1.81)
    # A short two-piece stem turns down into the concha. Its visible
    # notch separates the flexible foot from the hard lamp housing.
    foot = base+4.1*n-5.14*y+.65*x
    axis = unit(.19*n-.95*y-.13*x)
    work.case(label,'Ceramic',foot,axis,[(-2.5,3.3),(.61,3.6),(3.5,3.13),(4.38,2.72)])
    work.case(label,'Black nickel',foot,axis,[(3.64,3.13),(3.91,3.22),(4.41,3.03)])
    work.case(label,'Silicone',foot,axis,[(4.28,2.79),(4.86,3.04),(6.53,2.34),(7.51,1.37)])
    # The return above the light runs into the upper fold of the ear.
    neck = base+3.55*n+5.59*y+.54*x
    bend = unit(-.65*n+.67*y+.41*x)
    work.case(label,'Ceramic',neck,bend,[(-1.7,3.5),(1.,4.24),(2.64,4.12),(4.3,3.54),(5.7,2.27)])
    light = base+7.72*n-2.11*x-.25*y
    work.indicator('Cyan earpiece lamp',light,n,up,10.95,1.57)
    work.case('Cyan earpiece lamp','Signal core',light,n,[(1.33,.526),(1.44,.431)],
              up=up,extend=5.17,steps=12)
    for i in range(4):
        for j in range(2):
            spot = base+n*7.81+(1.11+j*.84)*x+(i-1.5)*.89*y
            # Sink every grille port into the curved cap.
            work.case(label,'Grille',spot,n,[(-.20,.18),(-.012,.22),(.014,.222),
                                             (.041,.185),(.059,.111),(.065,.037)],steps=8)
    # Seat the stem in the concha, with the lamp centred on the exposed rim.
    for (item,_),pieces in work.meshes.items():
        if item in {label,'Cyan earpiece lamp'}:
            for points,_ in pieces:
                points -= .28*((points-base)@x)[:,None]*x
    # The short hook catches beneath the helix, clear of the upper fold.
    hook = np.array([[.2,-2.,4.],[-1.,1.,6.],[-2.,2.1,8.],[-2.55,3.3,9.6],
                     [-2.1,4.6,10.7],[-1.6,6.,11.2]])
    guide = CubicSpline(np.arange(len(hook)),hook)(np.linspace(0.,5.,21))
    work.tube('Ear hook','Silicone',base+guide,np.linspace(.88,.56,len(guide)))
    work.dome('Ear hook','Silicone',base+guide[-1],unit(guide[-1]-guide[-2]),.56,.58)


def headset(work):
    label = 'Headset • right'
    # Tip the upper edge away from the skull and back toward the hair.
    base = np.array([-75.9,-10.7,1597.8])
    x,y,n = frame((-.987,-.106,-.135),(-.14,.09,.96))
    # Compress the ear cushion against the skull and build the transducer outwards.
    # The lower edge of the cushion seats under the lobe at the hinge.
    pad = base-3.4*y+1.9*x
    earcup(work,pad,n)
    for j in range(6):
        work.band(label,'Ceramic',base+n*(8.25+.67*j),n,24.7-.039*(j-3)**2,.19,1.24)
    # The fork of the clip folds into a low tab above the cushion.
    tab = base+n*7.2+y*29.5+x*1.8
    work.case(label,'Silicone',tab,n,[(-6.,5.2),(-3.,8.),(1.3,8.1),(4.,6.95)],aspect=1.14)
    work.case(label,'Black nickel',tab,n,[(3.9,6.1),(4.35,6.24),(4.53,4.87)])
    work.case(label,'Black nickel',base,n,[(10.,20.),(11.9,24.2),(14.8,24.5),(16.,23.)],aspect=1.22)
    work.case(label,'Ceramic',base,n,[(15.,22.8),(17.,24.2),(21.,24.2),(23.,23.5),
                                     (24.8,21.),(25.6,18.8)],aspect=1.20,steps=56)
    for z,r in [(15.,24.),(17.4,24.2),(22.3,23.86),(24.8,20.75)]:
        work.band(label,'Black nickel',base+n*z,n,r,.44,1.20)
    work.case(label,'Grille',base,n,[(25.,18.),(26.,18.2),(26.74,17.85)],aspect=1.13)
    work.band(label,'Copper',base+n*26.62,n,17.91,.24,1.13)
    # Recess the grille inside a turned lip. Only the thin forward edge
    # should take the blue window reflection in a full-face portrait.
    work.case(label,'Ceramic',base,n,[(26.,14.),(27.,14.5),(28.8,13.45),(29.1,11.25)])
    work.band(label,'Black nickel',base+n*29.,n,12.27,.26)
    work.case(label,'Microphone mesh',base,n,[(29.,11.35),(29.24,10.92),(29.31,10.7)])
    for row in range(-5,6):
        for col in range(-5,6):
            u,v = (col+.5*(row%2))*2.12,row*1.82
            if u*u+v*v < 10.66**2 and not (3.<u<8.6 and abs(v)<6.8):
                work.dome(label,'Grille',base+n*29.3+x*u+y*v,n,.745,.14,steps=9)
    for i in range(8):
        a = i*np.pi/4
        spot = base+n*24.14+(x*np.cos(a)+1.19*y*np.sin(a))*21.57
        work.case(label,'Black nickel',spot,n,[(0.,1.6),(.64,1.54),(1.1,1.21)],steps=12)
        work.case(label,'Grille',spot,n,[(1.,.68),(1.12,.64)],steps=6)
    # The lamp sits on the forward rim so it stays visible in a front portrait.
    front = unit(x+.27*n)
    switch = base+18.6*n+x*24.72-y*8.8
    tilt = (-.16,.07,.99)
    work.case(label,'Silicone',switch,front,[(-3.,5.),(-.64,4.56),(.12,4.04)],
              up=tilt,extend=8.67)
    work.indicator('Cyan radio lamp',switch,front,tilt,15.9,1.82)
    work.case('Cyan radio lamp','Signal core',switch,front,[(1.56,.65),(1.65,.53)],
              up=tilt,extend=7.17,steps=12)
    # A narrow service cover follows the curvature over the lamp. Its
    # edge, two screw collars and the wire lip break up the broad shell.
    def shoulder(z,angle):
        radial = x*np.cos(angle)+1.2*y*np.sin(angle)
        normal = x*np.cos(angle)+y*np.sin(angle)/1.2
        return base+z*n+24.23*radial,unit(normal)
    rocker,outward = shoulder(18.96,.273)
    work.case(label,'Grille',rocker,outward,[(-.92,1.83),(.07,1.96),(.11,1.81)],
              up=y,extend=1.39,roundness=.61,steps=20)
    work.case(label,'Ceramic',rocker,outward,[(.06,1.61),(.41,1.61),(.68,1.43),(.71,1.29)],
              up=y,extend=1.42,roundness=.67,steps=20)
    seam = [(16.26,.062),(16.26,.402),(16.54,.488),(16.99,.502),
            (20.7,.502),(21.37,.491),(21.7,.475),(21.7,.066),
            (21.4,.033),(20.7,.023),(17.4,.023),(16.6,.036)]
    work.tube(label,'Grille',[shoulder(z,a)[0] for z,a in seam],.221,steps=9,plane=x)
    for z,a in [(17.3,.089),(20.48,.437)]:
        location,normal = shoulder(z,a)
        work.case(label,'Brushed steel',location,normal,[(-.43,.73),(.16,.88),(.33,.72)],steps=12)
        work.case(label,'Grille',location,normal,[(.28,.43),(.35,.39)],steps=6)
    work.band(label,'Brushed steel',base+n*26.89,n,15.1,.23,1.095)
    # Two rows of dim ports under the pickup grille. The lens has a
    # milled recess on the same radius as the holes alongside it.
    meter = base+n*29.29+x*5.89
    work.case(label,'Grille',meter,n,[(-.23,2.45),(.16,2.43),(.29,2.17)],
              up=y,extend=4.31,roundness=.56,steps=20)
    for col in (-1,1):
        for row in range(6):
            port = meter+.28*n+.99*col*x+1.87*(row-2.5)*y
            work.dome(label,'Monitor',port,n,.57,.24,steps=10)
    axle = base+13.*n+18.*x-26.*y
    work.case('Hinge','Silicone',axle,n,[(-10.,3.),(-9.,7.),(5.,7.2),(7.,6.5),(8.,5.)])
    work.case('Hinge','Black nickel',axle,n,[(7.7,4.5),(8.4,4.48),(9.3,3.3),(9.4,2.6)])
    work.case('Hinge','Grille',axle,n,[(9.36,1.85),(9.58,1.7)],extend=.74,up=y)
    work.case('Hinge','Copper',axle,n,[(9.51,1.24),(9.64,1.32),(9.88,1.15),(9.92,1.)],
              extend=.22,steps=20,roundness=.49,up=y)
    work.case('Hinge','Grille',axle,n,[(9.87,.52),(9.94,.39)],steps=6)
    boom(work,axle)


def boom(work,axle):
    label = 'Microphone'
    # As the arm approaches the mouth it curls across the cheek. Hold the
    # capsule several millimetres off the jaw even at the inside corner.
    points = np.array([axle,[-83.,-42.,1558.],[-78.,-62.,1543.],[-70.,-77.,1533.],
                       [-62.,-91.,1525.],[-51.,-103.,1520.],[-38.2,-109.4,1517.7]])
    u = np.linspace(0.,1.,88)
    path = CubicSpline(np.linspace(0.,1.,len(points)),points)(u)
    work.tube(label,'Silicone',path,2.28-.43*u,steps=14)
    for i in (2,9,15,18,21,24,74):
        n = unit(path[i+1]-path[i-1])
        r = 4.4 if i<13 else 2.52
        work.case(label,'Black nickel',path[i],n,[(-1.,r*.92),(-.8,r),(.78,r),(1.,r*.94)],steps=22)
    work.tube(label,'Ceramic',path[:15],np.linspace(5.48,3.50,15))
    bearing = unit(path[15]-path[13])
    work.case(label,'Brushed steel',path[14],bearing,[(-.53,3.48),(-.28,3.82),(.01,3.86),(.28,3.31)])
    work.case(label,'Black nickel',path[75],unit(path[76]-path[74]),
              [(-1.47,2.03),(-1.32,2.31),(.24,2.41),(.51,2.14)])
    centre = path[-1]+np.array([1.45,0.,-.42])
    # The painted capsule has softened square corners and a slightly
    # raised seam. Its pickup slots face the mouth.
    front = unit(np.array([-.20,-.968,-.146]))
    long_axis = (1.,-.14,-.245)
    shell = dict(extend=4.76,up=long_axis,roundness=.64)
    work.case(label,'Black capsule',centre,front,[(-4.4,2.9),(-3.9,4.52),(-2.,5.62),
                  (1.3,5.63),(3.1,5.14),(4.26,4.47),(4.73,3.68),(4.86,2.2)],**shell)
    work.case(label,'Microphone mesh',centre,front,[(-.9,5.57),(-.78,5.78),(-.53,5.72)],**shell)
    work.case(label,'Black nickel',centre,front,[(3.02,5.14),(3.19,5.21),(3.36,5.03)],**shell)
    # Keep all pickup slots flush with the plane of the capsule back.
    along = unit(long_axis-front*np.dot(long_axis,front))
    for i in range(11):
        at = centre-front*4.39+along*(i-5)*1.05
        work.case(label,'Microphone mesh',at,-front,[(-.24,.24),(0.,.27),(.22,.26)],
                  extend=1.73,steps=8)


def equipment(key, skin):
    shop = Workshop()
    if key=='sophia':
        receiver(shop)
        diamond_studs(shop,skin)
    if key=='mara':
        headset(shop)
        spot, normal = skin.front(-12.1,1583.15)
        # A post seats the bead into the ala. Keep these in a single mesh
        # so the original triangular attachment carries both during speech.
        shop.case('Nose stud','Gold',spot,normal,[(-.79,.24),(.11,.27),
                  (.22,.53),(.44,.59),(.59,.53)],steps=20)
        # A fine burnished lip surrounds the hammered central bead.
        # The shaft follows the ala and the bezel tips forward.
        axis = unit(.8*normal+np.array([.1,-.471,-.19]))
        profile = [(-.68,.39),(-.51,.73),(-.37,.926),(-.16,1.02),(.03,1.063),
                   (.175,1.015),(.303,.92),(.386,.833),(.399,.729),
                   (.361,.645),(.304,.586),(.275,.537),(.31,.456),
                   (.38,.396),(.433,.269),(.453,.115)]
        shop.case('Nose stud','Gold',spot+1.15*normal,axis,profile,steps=28)
    return list(shop.parts())
