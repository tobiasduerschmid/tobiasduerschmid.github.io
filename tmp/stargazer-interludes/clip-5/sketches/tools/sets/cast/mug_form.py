"""Glazed vacuum vessel in millimetres, with a rolled lip and a moulded grip."""
from math import sin,cos,pi
import numpy as np
from studio import cells, circle

BASE = np.zeros(3)
FORWARD = np.array([cos(.51),0.,sin(.51)])
ACROSS = np.array([-sin(.51),0.,cos(.51)])
UP = np.array([0.,1.,0.])


def spin(stage,name,finish,profile,centre=BASE,axis=UP,steps=128):
    section = np.asarray(profile,dtype=float)*.001
    return stage.turn(name,finish,centre,section,axis=axis,count=steps)


def shell(stage):
    # Constant radius between the drawn base and lip to match the finger pads.
    spin(stage,'Cobalt shell','Marine enamel',[
        (0,3.1),(24,3.1),(33,2.8),(37,2.7),(40.6,3.1),(42,3.6),(43.4,4.5),
        (44.25,5.72),(44.82,7.1),(45,9.5),(45,98.5),(44.87,100.3),
        (44.3,101.7),(43.3,103.1),(42.6,103.3),(41.45,103.3),(41.6,8.5),
        (39,7.25),(0,7.25)])
    spin(stage,'Stoneware liner','Bone glaze',[
        (0,7),(38,7),(40,7.5),(41.9,8.9),(42.3,103.7),(41.2,104.8),
        (40.8,104.9),(40.35,104.5),(40.1,103.6),(40.1,14.4),
        (39.4,12.4),(37.95,10.7),(36.1,9.7),(34,9.35),(0,9.3)])
    spin(stage,'Polished roll','Brushed steel',[
        (42.3,100.2),(44.5,100.2),(45.2,100.5),(45.7,101.4),(45.75,103.3),
        (45.36,104.6),(44.37,105.48),(43.1,105.86),(41.84,105.79),
        (40.7,105.36),(40.13,104.7),(40.2,103.75),(42.3,103.5),(42.3,100.2)])
    spin(stage,'Magnetic foot','Soft graphite',[
        (0,1.4),(17,1.4),(18,.92),(25,.92),(26,.3),(27,0),(37,0),
        (38.2,.24),(39.2,1.01),(39.4,2.4),(39.3,3.81),(0,3.81)])
    spin(stage,'Maker’s ferrule','Satin brass',[
        (41.6,3.5),(42.4,3.5),(43.7,4.08),(44.7,5.24),(44.87,6.11),
        (44.75,6.64),(42,6.64),(41.6,3.5)])
    for y,width,material in [(91.8,2.2,'Burnt orange'),(95.3,.64,'Bone glaze'),(12.8,.56,'Satin brass')]:
        spin(stage,'Fired line',material,[(44.91,y),(45.04,y),(45.06,y+width*.12),
            (45.06,y+width*.88),(45.04,y+width),(44.91,y+width),(44.91,y)])
    tea = spin(stage,'Last tea','Tea',[
        (0,82.2),(40.25,82.2),(40.25,86.2),(40.05,86.1),
        (39.61,85.18),(38.8,84.8),(36,84.7),(0,84.7)])
    tea['drink'] = True


def section(points,count):
    a,b,c,d = np.asarray(points,dtype=float)
    t = np.arange(count)[:,None]/count
    return (1-t)**3*a+3*t*(1-t)**2*b+3*t*t*(1-t)*c+t**3*d


def grip(stage):
    # The grip is flattened across the thumb and broadens into the two sockets.
    profile = np.vstack((
        section([(43.1,85),(66,88.5),(79,88),(79,69)],22),
        section([(79,69),(79,49),(75,36),(68,30)],21),
        section([(68,30),(60.5,23),(50,23.3),(43.1,23)],17),
        [42.,23.]))
    spine = (profile[:,0,None]*FORWARD + profile[:,1,None]*UP)*.001
    tangent = np.gradient(spine,axis=0)
    wide = np.cross(tangent,ACROSS)
    wide /= np.linalg.norm(wide,axis=1,keepdims=True)
    x,y = circle(28)
    x,y = [np.sign(q)*abs(q)**.64 for q in (x,y)]
    t = np.linspace(-1,1,len(profile))
    bulge = (1+.34*t**8)[:,None,None]
    normal = .0085*x[:,None]*ACROSS+.00495*y[None,:,None]*wide[:,None,:]
    mesh = spine[:,None,:]+normal*bulge
    stage.mesh('Carry loop','Marine enamel',mesh,cells(len(profile),len(x)))
    band = slice(12,47)
    wrap = spine[band,None,:]+normal[band]*1.054
    stage.mesh('Thumb rest','Soft graphite',wrap,cells(len(wrap),len(x)))
    for level in (23,85):
        base = (level*UP+43*FORWARD)*.001
        spin(stage,'Loop washer','Brushed steel',[
            (0,-.6),(11.62,-.6),(11.7,.68),(11.52,1.38),(10.5,2.77),
            (9.28,3.14),(8,3.2),(0,3.2)],base,FORWARD,48)


def insignia(stage):
    """A little gold horizon and its rising planet, fired into the same curved wall."""
    def patch(name,finish,u,v):
        angle = 1.24+u/45
        radius = 45.105 if finish=='Satin brass' else 45.075
        point = np.stack([radius*np.cos(angle),51.+v,radius*np.sin(angle)],axis=-1)*.001
        return stage.mesh(name,finish,point,cells(len(point),point.shape[1],loop=False)[:,::-1])
    for radius,height,width,finish in [(13.,6.,.88,'Bone glaze'),(13.,6.,.43,'Satin brass')]:
        t = np.linspace(-.92*pi,.88*pi,78)[None,:]
        d = np.linspace(-width/2,width/2,2)[:,None]
        u = (radius+d)*np.cos(t)
        v = (height+d)*np.sin(t)
        patch('Orbital trail',finish,.92*u-.38*v,.38*u+.92*v)
    angle = np.linspace(0,2*pi,40)[None,:]
    rad = np.linspace(.02,3.35,6)[:,None]
    patch('Sun','Burnt orange',rad*np.cos(angle),5.75+rad*np.sin(angle))
