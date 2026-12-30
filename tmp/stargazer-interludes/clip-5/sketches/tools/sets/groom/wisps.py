"""Loose ends from the same rooted guides at both groom resolutions.

Comb these after the head fit. Coordinates are local millimetres in the
actor's neutral pose. Positive X is the actor's left, positive Y the nape.
"""
import numpy as np
from scipy.interpolate import CubicSpline


def smooth(t):
    x = np.clip(t,0.,1.)
    return x*x*(3.-2.*x)


class WispComb:
    def __init__(self,key,origin,locks,samples,step):
        self.rng = np.random.default_rng(85593)
        self.origin = origin
        self.guides = {}
        for group in locks:
            count,_,share = samples[group.name]
            # The player truncates the shuffled guides after loading a full
            # packet. Pick roots present even in the smaller of both prefixes.
            retained = max(1,int(len(group.points)*share+.5))
            self.guides[group.name] = group.points[:min(count,retained)]
        self.step = step
        self.packed = {}
        self.t = np.linspace(0.,1.,21 if key=='malik' else 43)
        self.rows = []

    def local(self,name):
        # Sample the same quantised roots in the full and preview packets.
        if name not in self.packed:
            points = self.guides[name]
            bins = np.rint((points-self.origin+.25)/self.step)
            self.packed[name] = bins*(1000.*self.step)-250.
        return self.packed[name]

    def strand(self,p,width,exposure,grey=0.):
        # A cropped guide can turn too tightly for its sampled radius.
        # Round only those bends and leave both endpoints fixed.
        for _ in range(24):
            segments = np.diff(p,axis=0)
            tangents = segments/np.maximum(np.linalg.norm(segments,axis=1,keepdims=True),1.e-6)
            tight = np.sum(tangents[1:]*tangents[:-1],axis=1)<.02
            if not np.any(tight):
                break
            middle = (p[:-2]+p[2:])*.5
            inside = p[1:-1]
            inside[tight] += .71*(middle[tight]-inside[tight])
        self.rows.append((p,width,exposure,grey))

    def loose(self,name,count,path,spread=3.,width=1.,light=1.,silver=0.):
        """Fan out a few strands independently along an authored fall."""
        rng = self.rng
        path = np.array(path,dtype=float)
        roots = self.local(name)[:,0]
        for i in range(count):
            lead = i==0
            radius = spread*(.24 if lead else rng.uniform(.6,1.23))
            knots = path + rng.normal(0.,radius,path.shape)
            # An exact shared root lies under every new fibre. Move the
            # adjacent control with it to preserve the emerging tangent.
            anchor = roots[np.argmin(np.sum((roots-knots[0])**2,axis=1))]
            # Keep the first bend close to the borrowed tangent. The full
            # spread near the temple can send a new strand under the skin.
            knots[1] = .68*path[1]+.32*knots[1]+.18*(anchor-knots[0])
            knots[0] = anchor
            lengths = np.linalg.norm(np.diff(knots,axis=0),axis=1)
            u = np.r_[0.,np.cumsum(lengths)]/lengths.sum()
            reach = 1. if lead else rng.uniform(.58,1.)
            strand = CubicSpline(u,knots,bc_type='natural')(self.t*reach)
            if not lead:
                phase = rng.uniform(-np.pi,np.pi,(1,3))
                arc = np.sin(phase+self.t[:,None]*rng.uniform(6.,16.))
                strand += smooth(self.t[:,None]/.17)*arc*radius*.49
            size = width*(1.29 if lead else rng.uniform(.76,1.13))
            grey = rng.uniform(.42,.86) if silver and rng.random()<silver else 0.
            self.strand(strand,size,light*rng.uniform(1.09,1.83),grey)

    def lift(self,name,count,amount,scatter=.5,silver=0.):
        """Release the outer arc of a guide and let its end turn back in."""
        p = self.local(name)
        rng = self.rng
        t = self.t
        # Identify peaks in a range of radial directions, including
        # oblique views of the curls at the sides and behind the ears.
        for i in range(count):
            side = 1. if i%2 else -1.
            theta = rng.uniform(-.35,1.61)
            out = np.array([side*np.cos(theta),rng.uniform(-.71,.72),np.sin(theta)])
            out /= np.linalg.norm(out)
            distances = p@out
            peaks = distances.max(axis=1)
            pool = min(len(peaks),max(12,len(peaks)//15))
            index = rng.choice(np.argpartition(peaks,-pool)[-pool:])
            guide = p[index]
            crest = np.argmax(distances[index])/(len(guide)-1)
            start = max(0.,crest-rng.uniform(.2,.45))
            stop = min(1.,max(start+.31,crest+rng.uniform(.13,.33)))
            u = t*stop
            axis = CubicSpline(np.linspace(0.,1.,len(guide)),guide)(u)
            a = np.clip((u-start)/(stop-start),0.,1.)
            left = np.cross(out,[0.,1.,0.])
            slip = np.sin(a*rng.uniform(3.2,6.7))
            fly = smooth(a/.59)*(1.-rng.uniform(.21,1.)*smooth((a-.73)/.27))
            delta = out + left*slip[:,None]*scatter
            delta[:,1] += scatter*np.sin(a*5.6+rng.uniform(-3.,3.))
            axis += fly[:,None]*rng.uniform(.43,1.13)*amount*delta
            grey = rng.uniform(.34,.92) if rng.random()<silver else 0.
            self.strand(axis,rng.uniform(.82,1.27),rng.uniform(.86,1.72),grey)

    def unravel(self,count):
        """Let a few free ends continue the corkscrew at Mara's cheek."""
        t = self.t
        guides = self.local('Loose curls')
        front = guides[guides[:,0,0]>0.]
        for guide in front[self.rng.choice(len(front),count,replace=False)]:
            phase = self.rng.uniform(0.,np.pi*2.)
            angle = phase+t*self.rng.uniform(8.,13.)
            spread = smooth((t-.18)/.37)*self.rng.uniform(4.1,8.4)
            drift = np.stack((np.cos(angle),np.sin(angle),.53*np.sin(angle*.77)),axis=-1)
            axis = CubicSpline(np.linspace(0.,1.,len(guide)),guide)(t)
            self.strand(axis+drift*spread[:,None],self.rng.uniform(.89,1.24),1.42)

    def finish(self):
        # Keep the full set of individual hairs, including the thin tips.
        rng = self.rng
        points,width,exposure,grey = (np.array(field) for field in zip(*self.rows))
        order = rng.permutation(len(points))
        taper = 1.-.87*smooth((self.t-.51)/.49)
        taper *= .42+.58*smooth(self.t/.09)
        silver = None
        if np.any(grey):
            silver = grey[order,None]*(.38+.62*smooth(self.t/.27))
        return dict(points=self.origin+points[order]*.001,radius=4.16e-5*taper,
                    width=width[order],exposure=np.minimum(exposure[order],2.),silver=silver)


def pinned_back(c):
    # A few long strands fall over the temple. The shorter ones leave
    # that sweep at different heights, away from the eye.
    c.loose('Temples',4,[(56,-72,45),(67,-81,56),(79,-78,53),(87,-68,42),
                          (94,-61,30),(99,-54,15),(97,-44,3),(91,-37,-8)],2.65,.91)
    c.loose('Temples',3,[(57,-73,42),(72,-78,37),(82,-70,25),(86,-61,10),
                          (91,-57,-4),(102,-50,-16),(107,-42,-23)],2.83,.83)
    c.loose('Temples',5,[(58,-73,38),(76,-77,26),(81,-62,8),(84,-55,-14),
                          (88,-48,-37),(87,-47,-54),(71,-51,-79),(63,-51,-112)],3.27,1.07)
    c.loose('Face tendrils',4,[(54,-76,42),(65,-78,26),(74,-64,7),(73,-60,-12),
                                (80,-52,-34),(76,-51,-57),(70,-44,-74),(69,-42,-104)],2.92,1.04)
    c.loose('Temples',2,[(58,-76,36),(72,-74,31),(81,-71,14),(89,-62,-2),
                          (94,-55,-20),(105,-45,-33),(107,-30,-48)],3.31,.87)
    c.loose('Parting',5,[(5,-79,88),(18,-85,98),(43,-74,109),(60,-60,108),
                          (72,-43,97),(91,-30,81),(98,-15,67)],3.31,1.06)
    c.loose('Parting',4,[(7,-78,92),(34,-80,101),(54,-78,93),(79,-65,78),
                          (90,-59,65),(99,-47,56),(102,-36,40),(95,-22,27)],3.18,.97)
    # The short hairs travel in front of the ear. The lower ones tuck
    # behind it, leaving the receiver and the rosette free.
    c.loose('Temples',7,[(-58,-73,35),(-65,-70,26),(-75,-53,13),(-78,-42,3),
                          (-74,-35,-8),(-71,-32,-26)],2.5,.84)
    c.loose('Temples',5,[(-59,-73,25),(-66,-67,10),(-74,-48,-4),(-74,-40,-22),
                          (-73,-39,-37),(-70,-42,-49),(-69,-43,-63)],2.4,.79)
    c.loose('Behind ears',13,[(-68,25,13),(-79,33,9),(-84,36,-8),(-80,42,-26),
                              (-73,41,-45),(-80,39,-62),(-87,36,-79)],4.5,1.06,1.27)
    c.loose('Behind ears',11,[(-65,28,4),(-72,32,-16),(-72,31,-36),(-65,31,-53),
                              (-67,42,-70),(-58,52,-86),(-51,51,-107)],4.3,1.1,1.24)
    c.loose('Behind ears',6,[(-66,23,5),(-79,23,-8),(-78,25,-22),(-75,29,-38),
                             (-79,34,-52),(-74,42,-65),(-57,46,-85),(-52,40,-122)],3.77,.93,1.12)
    c.loose('Twist',9,[(-69,29,31),(-85,50,28),(-88,58,6),(-98,61,-9),
                        (-101,59,-27),(-92,53,-43),(-75,47,-46)],5.2,.87)
    # The roots remain in the pinned length. Loose curves pass the tie,
    # including a few hairpins turning in opposite directions.
    c.loose('Twist',6,[(-72,18,42),(-91,35,44),(-101,54,33),(-102,66,14),
                        (-113,69,3),(-121,67,-8),(-121,61,-15)],4.1,.86)
    c.loose('Twist',11,[(-72,27,39),(-79,41,59),(-93,55,77),(-108,66,74),
                         (-115,63,58),(-111,53,44),(-98,44,38)],5.3,.96)
    c.loose('Twist',10,[(-70,35,40),(-87,61,51),(-104,77,45),(-113,85,28),
                         (-108,89,12),(-95,81,8),(-89,72,21)],4.6,.89)
    c.lift('Parting',39,10.4)
    c.lift('Silk',32,12.6)
    c.lift('Twist',34,12.8,.87)
    # The fine rim starts at the temple and thins to a few loose ends
    # halfway down the cheek. Hold the return close to the hairline.
    c.loose('Temples',38,[(54,-76,42),(62,-76,32),(67,-72,19),(72,-63,7),
                           (76,-57,-6),(78,-52,-19),(83,-49,-39),(80,-47,-55)],
            spread=1.94,width=.94,light=.68)
    c.loose('Temples',14,[(54,-76,42),(63,-73,29),(68,-68,17),(72,-62,6),
                           (75,-55,-8),(77,-52,-27),(81,-44,-44),(73,-40,-61),
                           (66,-39,-78),(61,-46,-95),(66,-39,-118)],
            spread=2.71,width=.87,light=.79)
    c.lift('Parting',18,6.1,.58)
    c.lift('Silk',15,7.4,.72)


def tied_curls(c):
    # Keep the pulled hair close. Break the outline of the knot with
    # escaped loops and occasional loose ends.
    c.loose('Loops',7,[(11,69,161),(37,57,180),(48,52,196),(63,59,202),
                        (78,66,193),(78,69,177),(68,69,172)],4.2,.91)
    c.loose('Loops',9,[(18,68,158),(52,60,165),(71,49,163),(89,35,168),
                        (102,30,156),(102,29,141),(91,30,133),(77,32,141)],3.9,1.)
    c.loose('Crown',8,[(-15,48,128),(9,32,152),(48,11,150),(72,1,139),
                        (84,-3,128),(99,-4,125),(105,-7,112),(99,-12,101)],4.2,.96)
    c.loose('Parting',7,[(10,-49,97),(36,-52,108),(58,-46,122),(84,-38,116),
                          (99,-34,99),(98,-27,77),(90,-22,71)],4.6,.91)
    c.loose('Crown',9,[(-53,48,119),(-72,44,133),(-88,51,129),(-99,60,115),
                        (-103,52,99),(-99,38,85),(-104,25,70)],4.8,.9)
    c.loose('Loops',7,[(-41,66,138),(-70,69,165),(-85,70,172),(-99,75,156),
                        (-96,72,139),(-78,65,133)],3.9,.84)
    c.loose('Behind ears',8,[(-68,24,12),(-81,33,-13),(-91,36,-30),(-91,35,-45),
                             (-105,37,-60),(-112,44,-72),(-115,46,-86)],3.9,.84)
    c.loose('Ringlets',8,[(-64,35,-13),(-76,49,-29),(-89,58,-53),(-85,61,-67),
                           (-79,53,-83),(-91,48,-104)],5.6,.79)
    c.lift('Crown',33,10.1,.77)
    c.lift('Loops',25,11.7,.89)
    c.lift('Parting',22,11.2,.65)
    c.lift('Loose curls',28,8.7,1.14)
    c.unravel(13)
    # The loose curl splits and crosses at the cheekbone. One branch
    # continues underneath the principal lock and turns below the jaw.
    c.loose('Loose curls',34,[(52,-76,60),(60,-86,44),(66,-82,32),(69,-75,8),(75,-71,-9),
                               (83,-69,-24),(76,-65,-38),(71,-64,-52),
                               (76,-67,-63),(84,-67,-78),(74,-68,-93),
                               (65,-68,-104),(73,-70,-120),(66,-75,-133)],
            spread=3.62,width=1.03,light=.68)
    c.loose('Loose curls',24,[(52,-76,60),(59,-84,44),(67,-83,27),(72,-75,7),(84,-68,-4),
                               (91,-64,-15),(84,-66,-28),(72,-61,-40),
                               (74,-64,-58),(81,-68,-72),(71,-74,-90),
                               (59,-77,-107),(62,-69,-122)],
            spread=3.11,width=.88,light=.84)
    c.lift('Parting',24,7.9,.68)
    c.lift('Loops',19,8.7,.73)


def escaped(key,origin,locks,samples,step):
    comb = WispComb(key,origin,locks,samples,step)
    if key=='sophia':
        pinned_back(comb)
    elif key=='mara':
        tied_curls(comb)
    elif key=='captain':
        comb.lift('Crest',46,8.4,.62,.53)
        comb.lift('Waves',28,11.6,.79,.42)
        comb.lift('Feather',21,5.6,.62,.41)
        # A small fringe of silver ends lies loose behind the ear.
        comb.loose('Waves',7,[(-76,17,27),(-91,25,11),(-99,39,-4),(-100,51,-19),
                              (-95,64,-40),(-90,59,-58),(-95,57,-69)],3.92,.97,silver=.44)
        comb.loose('Waves',6,[(-74,18,22),(-91,19,14),(-102,22,3),(-110,34,-9),
                              (-109,38,-22),(-102,39,-32)],2.71,.91,silver=.54)
        comb.loose('Crest',5,[(77,-42,44),(94,-32,43),(106,-24,33),(111,-21,17),
                              (119,-16,9),(121,-4,11)],2.37,.91,silver=.53)
    elif key=='malik':
        comb.lift('Twists',79,3.4,.46)
        comb.lift('Coils',46,4.6,.61)
    return comb.finish()
