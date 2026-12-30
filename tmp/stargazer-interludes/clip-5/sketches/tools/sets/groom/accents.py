"""The fine overlapping locks by the radios and below the hair ties.

A named sweep is a fan of nearby guide families. Their bases share existing
follicles common to the two packets. Controls are given in ear-relative mm.
"""
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree

from clumps import ramp, unit


class Sweep:
    def __init__(self,key,origin,locks,samples,step):
        self.key = key
        self.origin = origin
        self.follicles = {}
        for lock in locks:
            n,_,share = samples[lock.name]
            count = min(n,int(len(lock.points)*share+.5))
            q = np.rint((lock.points[:count,0]-origin+.25)/step)
            self.follicles[lock.name] = cKDTree(q*(1000.*step)-250.)
        self.rng = np.random.default_rng(546203)
        self.t = np.linspace(0.,1.,39)
        self.families = []

    def fan(self,name,low,high,strands,locks,*,space=1.36,flex=1.,width=1.,silver=0.,light=.91):
        """The central paths curve together, then part over the last third."""
        low,high = np.array(low,dtype=float),np.array(high,dtype=float)
        rng = self.rng
        t = self.t
        patch = self.follicles[name]
        for i in range(locks):
            n = int(strands*rng.uniform(.71,1.32))
            lane = (i+rng.random())/locks
            path = (1.-lane)*low + lane*high
            weave = rng.uniform(-np.pi,np.pi)
            path += rng.normal(0.,space,path.shape)
            start = path[0]+rng.normal(0.,space,(n,3))
            anchors = patch.data[patch.query(start)[1]]
            path[1] += .25*(anchors.mean(axis=0)-path[0])
            path[0] = anchors.mean(axis=0)
            span = np.r_[0.,np.cumsum(np.linalg.norm(np.diff(path,axis=0),axis=1))]
            length = rng.uniform(.78,1.,(n,1))
            u = t[None,:]*length
            line = CubicSpline(span/span[-1],path,bc_type='natural')(u)
            tangent = unit(np.gradient(line,axis=1))
            direction = unit(np.cross(tangent,rng.normal(size=(1,1,3))))
            side = np.cross(tangent,direction)
            phase = u*rng.uniform(8.,16.)+weave
            shoulder = ramp(u/.17)
            wave = (np.sin(phase)*.73+np.sin(phase*1.53)*.27)*flex
            swing = np.cos(phase*1.14)*flex
            line += (shoulder*wave)[...,None]*direction
            line += (shoulder*swing)[...,None]*side
            line += (anchors-path[0])[:,None,:]*(1.-ramp(u/.23))[...,None]
            curl = rng.normal(0.,space*.52,(n,1,3))
            angle = u[...,None]*rng.uniform(7.,14.,(n,1,1))
            drift = curl*np.sin(angle+rng.uniform(-np.pi,np.pi,(n,1,3)))
            loose = rng.normal(0.,space*.74,(n,1,3))+drift
            line += shoulder[...,None]*loose*(.58+.79*ramp((u-.57)/.43))[...,None]
            # Keep the narrowest wisps in the darker and brighter groups.
            thread = width*rng.uniform(.71,1.19,n)
            grey = rng.random(n)<np.clip(silver*(1.+.67*np.sin(lane*27.)),0.,.78)
            tone = light*np.clip(.87+.53*np.cos(lane*23.+weave*.4),.52,1.71)
            self.families.append((line,thread,grey,np.full(n,tone)))

    def finish(self):
        p,width,grey,exposure = [np.concatenate(v) for v in zip(*self.families)]
        self.families.clear()
        order = self.rng.permutation(len(p))
        smooth = ramp(self.t/.1)
        silver = None
        if self.key=='captain':
            silver = grey[order,None]*(.13+.81*smooth)
        radius = 4.47e-5*(.49+.51*smooth)*(1.-.87*ramp((self.t-.57)/.43))
        points = self.origin+p[order]*.001
        return dict(points=points,radius=radius,silver=silver,width=width[order],
                    exposure=np.clip(exposure[order],.12,1.98))


def radio(s):
    curly = s.key=='mara'
    for side in (-1.,1.):
        # Running above the pinna, the inner edge lies close to the skull.
        # A handful of the outer locks rise over the headset instead.
        low = np.array([[59,-72,27],[70,-60,16],[74,-49,6],[78,-35,3],
                        [80,-21,6],[82,-7,11],[83,12,15],[82,30,19],[75,46,27]],float)
        high = np.array([[55,-74,46],[67,-71,42],[74,-60,39],[83,-48,36],
                         [89,-33,31],[93,-17,35],[96,1,38],[95,23,53],[83,49,63]],float)
        if curly and side<0:
            low[:,2] += [0.,1.,4.,7.,7.,8.,6.,4.,2.]
            high[:,2] += [0.,3.,6.,7.,9.,6.,3.,2.,2.]
        low[:,0] *= side
        high[:,0] *= side
        s.fan('Temples',low,high,17,61,space=1.8,flex=1.15 if curly else .62,width=1.06)
    if not curly:
        # A dark thread turns in front of the communicator and softens the
        # transition from the fine hair at the temple into the long loose end.
        s.fan('Temples',
              [(-56,-77,32),(-65,-69,17),(-70,-53,7),(-73,-40,-6),
               (-71,-34,-17),(-70,-33,-31),(-71,-31,-42),(-72,-33,-49)],
              [(-60,-76,42),(-66,-73,24),(-71,-62,8),(-74,-52,-5),
               (-77,-44,-27),(-78,-36,-48),(-74,-31,-61),(-70,-28,-77)],
              6,21,space=1.24,flex=.68,width=.76)
        # A few uneven bands of short side hair continue in front of
        # the ear. The lowest tips peel away from the skin at the jaw.
        s.fan('Temples',
              [(-55,-76,33),(-64,-66,16),(-69,-55,1),(-73,-47,-10),
               (-72,-42,-22),(-71,-41,-31),(-69,-43,-43),(-68,-43,-53),
               (-65,-41,-64)],
              [(-57,-78,47),(-64,-73,25),(-68,-65,6),(-70,-58,-9),
               (-71,-55,-23),(-70,-52,-37),(-68,-48,-53),(-69,-46,-67),
               (-72,-45,-83)],
              6,21,space=1.59,flex=1.18,width=.87,light=.84)
        s.fan('Temples',
              [(-56,-77,39),(-62,-72,30),(-67,-64,12),(-69,-58,-8),
               (-71,-54,-21),(-71,-49,-36),(-73,-46,-53),(-74,-44,-71),
               (-73,-41,-96),(-71,-39,-117),(-64,-36,-140)],
              [(-57,-75,42),(-62,-76,29),(-66,-71,9),(-66,-63,-12),
               (-67,-60,-24),(-67,-56,-39),(-67,-53,-54),(-68,-48,-71),
               (-67,-42,-89),(-63,-36,-113),(-58,-32,-137)],
              4,23,space=1.56,flex=1.49,width=.85,light=.88)
        # The opposite temple winds softly down toward the lit cheek.
        s.fan('Temples',
              [(58,-74,39),(65,-75,26),(69,-69,9),(71,-62,-7),
               (74,-59,-23),(80,-52,-41),(80,-47,-57),(72,-47,-77)],
              [(58,-76,46),(69,-81,33),(78,-79,19),(80,-73,4),
               (83,-63,-11),(89,-58,-31),(94,-47,-57),(89,-42,-85)],
              5,22,space=1.75,flex=1.63,width=.9,light=1.36)


def pinned(s):
    """A few long sleeves of hair hang just below the knot, behind both ears."""
    for side in (-1.,1.):
        low = np.array([[68,26,10],[75,36,3],[80,36,-14],[79,32,-30],
                        [71,36,-41],[67,42,-61],[68,43,-74],[70,45,-91],[64,49,-110]],float)
        high = np.array([[69,29,21],[83,27,21],[96,30,13],[102,35,-5],
                         [95,43,-25],[93,53,-45],[99,53,-68],[94,48,-84],[81,50,-103]],float)
        low[:,0] *= side
        high[:,0] *= side
        s.fan('Behind ears',low,high,5,33,space=2.48,flex=3.03,width=.93,light=1.46)
    # A soft triangular fringe closes the space below the lobe. The
    # outside of each small bend catches the cooler light from the window.
    s.fan('Behind ears',
          [(-66,27,9),(-72,24,-5),(-74,22,-22),(-73,21,-35),
           (-67,19,-52),(-64,15,-65),(-65,14,-80),(-66,15,-104),
           (-65,17,-116),(-59,15,-125)],
          [(-69,25,10),(-82,31,-6),(-90,32,-23),(-90,34,-39),
           (-83,32,-52),(-80,29,-68),(-86,25,-82),(-90,23,-96),
           (-83,27,-110),(-81,32,-117)],
          8,41,space=2.24,flex=3.11,width=.98,light=1.22)
    s.fan('Behind ears',
          [(-66,28,7),(-75,22,-5),(-83,23,-23),(-86,22,-39),
           (-76,21,-57),(-73,21,-74),(-71,16,-84),(-76,14,-101),
           (-75,18,-119),(-67,24,-132)],
          [(-64,26,10),(-81,23,-7),(-87,21,-21),(-95,31,-46),
           (-94,40,-56),(-88,36,-68),(-90,36,-89),(-95,29,-103),
           (-89,24,-111),(-88,20,-121)],
          3,27,space=2.75,flex=3.36,width=.89,light=1.36)
    s.fan('Twist',
          [(-73,22,29),(-82,32,27),(-96,45,42),(-102,51,51),(-101,55,61),
           (-93,68,61),(-86,76,51),(-85,76,42),(-93,65,26)],
          [(-66,28,41),(-87,34,59),(-97,46,76),(-103,53,70),(-111,58,54),
           (-110,71,23),(-117,67,4),(-108,60,-18),(-93,56,-39)],
          4,25,space=3.12,flex=3.79,width=.92,light=1.31)


def exposed_temple(s):
    """Sweep Mara's temple curls out of the part and into the knot.

    The upper group crosses the convex shoulder of the skull. Shorter,
    looser groups break up the edge where the bun pulls on the hairline.
    All lengths are in mm relative to the line through the ears.
    """
    s.fan('Fine hair',
          [(14,-96,71),(23,-100,70),(31,-98,67),(39,-94,62),
           (48,-88,56),(55,-84,51),(60,-79,44),(66,-76,37),(70,-68,27)],
          [(15,-85,80),(25,-90,79),(35,-87,78),(45,-82,73),
           (55,-72,70),(62,-62,66),(72,-53,62),(77,-37,61),(85,-26,65)],
          19,37,space=1.4,flex=1.35,width=.91,light=.84)
    s.fan('Fine hair',
          [(27,-94,64),(33,-98,63),(39,-95,58),(41,-96,53),
           (47,-93,47),(55,-86,43),(62,-79,37),(64,-77,27),(67,-73,22)],
          [(31,-88,70),(38,-95,66),(42,-94,64),(48,-88,61),
           (53,-86,58),(56,-81,54),(60,-78,51),(65,-71,50),(73,-55,55)],
          8,20,space=1.19,flex=1.63,width=.74,light=.9)


def ringlets(s):
    # Thin filaments braid and cross as the loose curl rolls past the jaw.
    s.fan('Loose curls',
          [(51,-77,58),(59,-87,41),(63,-85,22),(68,-76,4),(75,-70,-15),
           (74,-66,-25),(66,-72,-47),(71,-78,-61),(76,-74,-79),(71,-72,-96),
           (61,-69,-111),(66,-71,-136)],
          [(49,-77,58),(65,-88,42),(72,-82,26),(77,-76,0),(89,-68,-11),
           (93,-65,-25),(77,-68,-50),(83,-69,-61),(89,-71,-77),(78,-75,-91),
           (76,-75,-106),(79,-73,-118)],
          5,34,space=2.04,flex=3.57,width=1.04,light=1.41)
    s.fan('Ringlets',
          [(-67,32,-8),(-76,42,-18),(-81,46,-28),(-80,57,-45),(-74,61,-61),
           (-76,54,-75),(-81,58,-93),(-78,55,-111)],
          [(-69,34,2),(-87,33,-15),(-102,40,-25),(-107,51,-38),(-101,56,-55),
           (-114,61,-70),(-109,74,-86),(-98,70,-104)],
          6,41,space=2.81,flex=4.66,width=1.06,light=1.48)


def returns(s):
    # A silver return rolls forward beside the ear. Follow the head
    # backwards with shorter, broken ends, independent of the top quiff.
    for side in (-1.,1.):
        low = np.array([[70,-73,31],[75,-66,20],[81,-52,11],[85,-44,8],
                        [93,-35,9],[101,-25,13],[107,-15,18],[113,-6,21],[117,1,21]],float)
        high = np.array([[55,-94,57],[65,-92,55],[77,-78,49],[85,-65,41],
                         [95,-53,37],[104,-40,35],[113,-25,39],[118,-7,46],[118,9,48]],float)
        low[:,0] *= side
        high[:,0] *= side
        s.fan('Crest',low,high,21,67,space=1.91,flex=2.65,width=1.09,silver=.37,light=.84)


def nape(s):
    for side in (-1.,1.):
        low = np.array([[74,17,15],[80,24,16],[86,25,7],[85,25,-9],
                        [84,26,-25],[87,36,-45],[84,48,-59],[81,51,-73],
                        [78,51,-93],[68,52,-110]],float)
        high = np.array([[77,-17,28],[90,-3,29],[104,11,24],[111,21,11],
                         [115,26,-9],[111,31,-26],[107,34,-44],[108,39,-57],
                         [101,45,-74],[93,53,-89]],float)
        low[:,0] *= side
        high[:,0] *= side
        s.fan('Waves',low,high,22,82,space=2.46,flex=3.1,width=1.21,silver=.19,light=.84)
        s.fan('Waves',low,high,3,33,space=3.56,flex=5.41,width=.91,silver=.31,light=1.32)


def accents(key,origin,locks,samples,step):
    if key=='malik':
        return
    sweep = Sweep(key,origin,locks,samples,step)
    styles = {'captain': (returns,nape),'sophia': (radio,pinned),'mara': (radio,ringlets)}
    for name,style in zip(('Ear sweep','Nape'),styles[key]):
        style(sweep)
        if key=='mara' and name=='Ear sweep':
            exposed_temple(sweep)
        yield name,sweep.finish()
