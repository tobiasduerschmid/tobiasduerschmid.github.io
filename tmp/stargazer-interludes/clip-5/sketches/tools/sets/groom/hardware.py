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
    'Silicone': ((.020,.024,.031),.48,.15,0),
    'Copper': ((.203,.084,.036),.31,.70,0),
    'Gold': ((.79,.43,.087),.185,.95,0),
    'Platinum': ((.62,.64,.71),.19,.92,0),
    'Brilliant': ((.54,.60,.70),.093,.67,.043),
    'Indicator': ((.004,.67,1.),.18,.16,4.7),
    'Lens': ((.002,.126,.162),.25,.12,.41),
}
UP = np.array([0.,0.,1.])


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


def join_rings(coords):
    rows, steps = coords.shape[:2]
    a = np.arange((rows-1)*steps)
    b = np.where(a%steps==steps-1,a-steps+1,a+1)
    sides = np.vstack([np.stack((a,b,b+steps),axis=1),np.stack((a,b+steps,a+steps),axis=1)])
    return coords.reshape(-1,3), sides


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

    def case(self,label,finish,at,axis,profile,*,aspect=1.,extend=0.,up=UP,steps=40):
        """Spin a cut profile around the case axis. Extend straight sides for switches."""
        x,y,n = frame(axis,up)
        angle = 2*np.pi*(np.arange(steps)+.5)/steps
        al = np.cos(angle)[:,None]*x + aspect*np.sin(angle)[:,None]*y
        extension = extend*np.sign(np.sin(angle))[:,None]*y
        rings = np.stack([np.asarray(at)+z*n+al*r+extension for z,r in profile])
        # Cap with triangle fans, preserving the flat end of a turned case.
        points,faces = join_rings(rings)
        i = np.arange(steps)
        low = np.stack((i,(i-1)%steps,np.full(steps,len(points))),axis=1)
        high = np.stack((len(points)-steps+i,len(points)-steps+(i+1)%steps,
                         np.full(steps,len(points)+1)),axis=1)
        points = np.vstack((points, rings[0].mean(0), rings[-1].mean(0)))
        self.meshes[label,finish].append((points,np.vstack((faces,low,high))))

    def dome(self,label,finish,centre,normal,radius,height,steps=24):
        profile = [(height*np.sin(a),radius*np.cos(a)) for a in np.linspace(-.22,1.47,8)]
        self.case(label,finish,centre,normal,profile,steps=steps)

    def tube(self,label,finish,path,radius,steps=14):
        centre = np.asarray(path)
        tangent = unit(np.gradient(centre,axis=0))
        guide = np.array([1.,0.,0.]) if abs(tangent[0,0])<.72 else UP
        x = []
        for t in tangent:
            guide = unit(guide-t*np.dot(guide,t))
            x.append(guide)
        phase = 2*np.pi*np.arange(steps)[None,:,None]/steps
        x = np.asarray(x)
        y = np.cross(tangent,x)
        out = np.cos(phase)*x[:,None,:]+np.sin(phase)*y[:,None,:]
        rings = centre[:,None,:]+np.asarray(radius).reshape(-1,1,1)*out
        self.meshes[label,finish].append(join_rings(rings))

    def band(self,label,finish,centre,axis,radius,thickness,aspect=1.,steps=64):
        x,y,_ = frame(axis)
        angle = np.linspace(0,2*np.pi,steps+1)[:,None]
        path = centre+radius*(x*np.cos(angle)+aspect*y*np.sin(angle))
        self.tube(label,finish,path,thickness,steps=9)

    def indicator(self,label,centre,axis,tilt,length,width):
        for metal,level,r in [('Black nickel',.34,2.01),('Grille',.59,1.69),('Lens',.74,1.34),('Indicator',.85,.74)]:
            self.case(label,metal,centre,axis,
                      [((level-.47)*width,r*width*.9),((level-.24)*width,r*width),
                       (level*width,r*width*.89),(level*width+.02,r*width*.66)],
                      up=tilt,extend=length*.5,steps=18)


def diamond_studs(work, skin):
    for side in (-1,1):
        label = 'Rosette • '+('right' if side<0 else 'left')
        base,_ = skin.front(71.82*side,1513.2)
        x,y,n = frame((side*.48,-.84,.009))
        work.case(label,'Platinum',base,n,[(-2.,.52),(-.14,.56),(0.,2.3),(.68,2.84),(.88,2.56)],steps=22)
        for j in range(7):
            w = (j+1)*np.pi/3
            offset = np.cos(w)*x+np.sin(w)*y
            centre = base+n*(1.16 if j==6 else .88)+(0. if j==6 else 1.99)*offset
            axis = n if j==6 else unit(n+.32*offset)
            work.case(label,'Brilliant',centre,axis,[(-.55,.42),(.07,.96),(.23,.95),(.82,.54)],steps=8)
            work.dome(label,'Platinum',base+n*.87+2.76*offset,n,.225,.46,steps=10)


def receiver(work):
    label = 'Communicator'
    axis = (-.74,-.67,.04)
    up = (-.53,.39,.86)
    x,y,n = frame(axis,up)
    base = np.array([-74.6,-5.5,1533.4])
    work.case(label,'Padding',base,n,[(-5.2,2.9),(-4.,5.4),(-2.1,6.8),(.34,6.6),(1.3,5.8)],
              up=up,aspect=1.16)
    work.case(label,'Ceramic',base,n,[(.95,5.85),(1.26,6.35),(2.7,6.97),(5.1,6.98),
                                     (6.48,6.17),(7.12,4.62)],extend=1.84,up=up)
    work.case(label,'Black nickel',base,n,[(2.7,6.82),(3.,7.15),(3.54,7.21),(3.76,6.9)],
              up=up,extend=1.84)
    work.case(label,'Silicone',base,n,[(6.75,4.87),(7.21,4.86),(7.66,4.16),(7.82,2.27)],
              up=up,extend=1.47)
    work.indicator('Cyan earpiece lamp', base+7.72*n-1.38*x, n, up, 8.34, .71)
    for i in range(4):
        for j in range(2):
            spot = base+n*7.81+(1.11+j*.84)*x+(i-1.5)*.89*y
            work.dome(label,'Grille',spot,n,.223,.065,steps=8)
    work.tube('Ear hook','Silicone',np.array([[-76.,-8.,1537.],[-75.,-9.,1544.],
                                              [-76.,-9.,1551.],[-76.,-4.,1557.],
                                              [-76.,3.,1559.],[-75.,11.,1554.]]),.86)


def headset(work):
    label = 'Headset • right'
    base = np.array([-73.5,-6.,1588.0])
    x,y,n = frame((-.982,-.18,.069),(-.16,.16,.96))
    # Compress the ear cushion against the skull and build the transducer outwards.
    work.case(label,'Padding',base,n,[(-3.,17.),(-1.,21.),(2.,23.2),(8.,24.8),
                                      (11.,24.1),(14.,21.)],aspect=1.24,steps=64)
    for j in range(6):
        work.band(label,'Ceramic',base+n*(4.+.89*j),n,24.7-.039*(j-3)**2,.19,1.24)
    work.case(label,'Black nickel',base,n,[(10.,20.),(11.9,24.2),(14.8,24.5),(16.,23.)],aspect=1.22)
    work.case(label,'Ceramic',base,n,[(15.,22.8),(17.,24.2),(21.,24.2),(23.,23.5),
                                     (24.8,21.),(25.6,18.8)],aspect=1.20,steps=56)
    for z,r in [(15.,24.),(17.4,24.2),(22.3,23.86),(24.8,20.75)]:
        work.band(label,'Black nickel',base+n*z,n,r,.44,1.20)
    work.case(label,'Grille',base,n,[(25.,18.),(26.,18.2),(26.74,17.85)],aspect=1.13)
    work.band(label,'Copper',base+n*26.62,n,17.91,.24,1.13)
    work.case(label,'Black nickel',base,n,[(26.,14.),(27.,14.5),(27.75,13.45),(28.,11.25)])
    work.band(label,'Ceramic',base+n*27.94,n,12.27,.45)
    for row in range(-5,6):
        for col in range(-5,6):
            u,v = (col+.5*(row%2))*2.12,row*1.82
            if u*u+v*v < 10.66**2:
                work.dome(label,'Grille',base+n*28.+x*u+y*v,n,.745,.14,steps=9)
    for i in range(8):
        a = i*np.pi/4
        spot = base+n*24.14+(x*np.cos(a)+1.19*y*np.sin(a))*21.57
        work.case(label,'Black nickel',spot,n,[(0.,1.6),(.64,1.54),(1.1,1.21)],steps=12)
        work.case(label,'Grille',spot,n,[(1.,.68),(1.12,.64)],steps=6)
    # The lamp sits on the forward rim so it stays visible in a front portrait.
    front = unit(x+.10*n)
    switch = base+18.7*n+x*24.15-y*5.
    work.indicator('Cyan radio lamp',switch,front,(-.18,.1,.99),13.6,1.53)
    for k in range(3):
        spot = base+(16.4+2.17*k)*n+24.*x+7.8*y
        work.case(label,'Black nickel',spot,x,[(-2.,.84),(.26,.88),(.62,.75)],
                  up=y,extend=2.42,steps=14)
    axle = base+12.*n+18.*x-21.*y
    work.case('Hinge','Silicone',axle,n,[(-10.,3.),(-9.,7.),(5.,7.2),(7.,6.5),(8.,5.)])
    work.case('Hinge','Black nickel',axle,n,[(7.7,4.5),(8.4,4.48),(9.3,3.3),(9.4,2.6)])
    work.dome('Hinge','Grille',axle+9.4*n,n,2.,.16)
    boom(work,axle)


def boom(work,axle):
    label = 'Microphone'
    points = np.array([axle,[-83.,-38.,1558.],[-78.,-57.,1544.],[-68.,-87.,1534.],
                       [-52.,-112.,1528.],[-42.,-122.,1526.],[-31.,-126.,1525.]])
    u = np.linspace(0.,1.,88)
    path = CubicSpline(np.linspace(0.,1.,len(points)),points)(u)
    work.tube(label,'Silicone',path,2.19-.41*u,steps=14)
    for i in (2,9,15,18,21,24,74):
        n = unit(path[i+1]-path[i-1])
        r = 4.4 if i<13 else 2.52
        work.case(label,'Black nickel',path[i],n,[(-1.,r*.92),(-.8,r),(.78,r),(1.,r*.94)],steps=22)
    work.tube(label,'Ceramic',path[:15],np.linspace(5.48,3.50,15))
    centre = path[-1]+np.array([1.7,0.,-.38])
    front = (-.11,-.97,.14)
    long_axis = (1.,-.11,-.14)
    work.case(label,'Ceramic',centre,front,[(-4.4,2.8),(-3.4,4.3),(-1.3,4.99),
                  (1.5,4.99),(3.2,4.63),(4.26,3.56),(4.49,2.93)],extend=5.89,up=long_axis)
    work.case(label,'Grille',centre,front,[(4.2,2.65),(4.56,2.55),(4.62,2.2)],
              extend=5.58,up=long_axis)
    for i in range(9):
        at = centre + unit(np.asarray(front))*4.55+unit(np.asarray(long_axis))*(i-4)*1.48
        work.case(label,'Silicone',at,front,[(0.,.21),(.22,.22)],extend=1.89,steps=8)


def equipment(key, skin):
    shop = Workshop()
    if key=='sophia':
        receiver(shop)
        diamond_studs(shop,skin)
    if key=='mara':
        headset(shop)
        spot, normal = skin.front(-13.2,1586.2)
        shop.dome('Nose stud','Gold',spot,normal,1.04,.93)
    return list(shop.parts())
