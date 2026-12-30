"""The Skeptics' calendar. The pale seven-petalled plant and the coral eleven share an anatomy."""
from dataclasses import dataclass
import numpy as np
from numpy import cos, pi, sin
from sculpt import Sculpt, axis, mix, patch, rotate, xyz

TUFT = (0.0, 1.0, 0.0)
SILK = (1.0, 0.0, 0.0)
GOLD = (0.0, 0.0, 1.0)


@dataclass(frozen=True)
class Detail:
    stem: tuple
    blade: tuple
    corolla: tuple
    threads: int


HERO = Detail((142, 28), (39, 12), (49, 26), 36)
NEAR = Detail((44, 12), (15, 5), (18, 10), 13)
BED = Detail((21, 7), (8, 2), (10, 5), 9)
FAR = Detail((9, 4), (4, 1), (6, 3), 0)


class Lotus:
    """One specimen rooted at the origin. Angle of the flower head is independent of plant lean."""

    def __init__(self, seed, *, age=7, kind=7, detail=HERO, bitten=False):
        self.random = np.random.default_rng(seed)
        self.detail = detail
        self.age = age
        self.kind = kind
        self.bitten = bitten
        self.body = Sculpt()
        self.late = kind == 11
        self.phase = self.random.uniform(0, 2*pi)
        self.lean = self.random.uniform(.028, .065)
        self.height = (.43 + .27*age/kind)*self.random.uniform(.96, 1.06)
        self.pitch = self.random.uniform(.14, .32)
        self.spin = self.random.uniform(-.6, .6)
        self.tip = self.spine(1.)

    def spine(self, t):
        return xyz(self.lean*(t + .64*sin(5*t+self.phase)*t), .036*t*sin(5*t+.65), self.height*t)

    def stem(self):
        count, sides = self.detail.stem
        t, v = patch(count, sides, True)
        at = t * (.9 if self.bitten else 1.035) - .035
        rib = (1+cos(2*pi*((at-.04)*self.age)))**5 / 32.
        radius = .018 + .012*(at-.58)**2 + .044*np.exp(-27*at) + .021*np.exp(14*(at-1)) + .005*soften(rib)
        radius *= 1+.09*sin(10*pi*v-7*at)
        stem = self.spine(at)+axis(2*pi*v)*radius[..., None]
        if self.bitten:
            stem[..., 2] += .017*at**17*(sin(8*pi*v)+.45*cos(v*4*pi)+sin(12*pi*v+.2))
        dye = mix((.012, .064, .043), (.175, .43, .185), .88*at+.12*sin(12*pi*v)*cos(2*pi*at))
        self.body.surface(stem, mix(dye, (.73, .49, .175), soften(rib)*.81), wrapped=True, outward=-1, mask=TUFT)
        if self.bitten:
            self.scar(stem[-1])
        if self.detail in (HERO, NEAR):
            self.annuli()

    def annuli(self):
        # The thickening at the base of each old leaf makes the year's growth countable.
        for j in range(self.age):
            at = .04+j/self.age
            if self.bitten and at > .83:
                continue
            base = .019+.012*(at-.58)**2+.044*np.exp(-27*at)+.021*np.exp(14*(at-1))
            t, v = patch(8 if self.detail == HERO else 4, 24 if self.detail == HERO else 10, True)
            radius = base+.004+.004*cos(2*pi*t)+.0017*cos(10*pi*v-7*at)
            points = self.spine(at)+axis(2*pi*v)*radius[..., None]
            points[..., 2] += .005*sin(2*pi*t)+.0015*cos(4*pi*v+j)
            dye = mix((.125, .108, .045), (.76, .58, .23), .5+.5*sin(2*pi*t+.5))
            self.body.surface(points, dye, wrapped=True, outward=-1, mask=GOLD)

    def scar(self, ends):
        center = self.spine(.859)
        self.body.surface(np.stack((ends, ends*.01+center*.99)), (.95, .59, .27), wrapped=True, outward=-1)
        for j in range(8):
            a = 2*pi*j/8
            root = center + .015*axis(a)
            tip = root + .017*axis(a+.4) + (0, 0, self.random.uniform(.01, .043))
            self.body.tube(np.linspace(root, tip, 4), np.linspace(.003, .00065, 4),
                           (.61, .48, .235), sides=6, mask=GOLD)

    def blade(self, j, turn, at):
        t, v = patch(*self.detail.blade)
        w = 2*v-1
        length = self.random.uniform(.205, .365)*(1.18-.58*at)
        angle = turn+.34*sin(t*3.+j)*t
        outward = length*(.53*t+.21*(t**2)+.05*sin(pi*t))
        shape = (.016+.045*sin(pi*t)**.65)*(1.-t**4)+.00022
        folded = shape*(1.+.06*sin(t*14.+j)*w)
        roll = angle+j+t*4.
        run = self.spine(at)+outward[..., None]*axis(angle)
        run += (w*folded*(.70+.27*cos(roll)))[..., None]*axis(angle+pi/2)
        run[..., 2] += length*(1.14*t-.72*t**3 + .08*sin(6.*t)*t)
        run[..., 2] += folded*(.32*w*w + .48*w*sin(roll) + .09*cos(3*pi*w))
        dye = mix((.004, .047, .039), (.065, .325, .182), np.sqrt(t))
        stripe = .27*np.exp(-65*w*w)+.33*t**5+.11*w**10
        self.body.surface(run, mix(dye, (.54, .618, .119), stripe), mask=TUFT)

    def leaves(self):
        count = {HERO:8, NEAR:6, BED:4, FAR:2}[self.detail]
        for j in range(count):
            at = .036 + (.65*j/count if j >= count//2 else .02*j)
            self.blade(j, self.phase+j*2.39996, at)
        if self.detail == HERO:
            for j in range(11):
                a = j*2.4+self.phase
                t = np.linspace(0, 1, 27)
                run = self.spine(.065)+(.16*t)[:, None]*axis(a+.45*sin(pi*t))
                run[:, 2] += .048*sin(pi*t)-.10*t*t
                self.body.tube(run, .0095*(1.-t)**2+.001, (.046, .134, .057), sides=7)

    def head(self, vectors):
        return self.tip + rotate(np.asarray(vectors), self.pitch, self.spin)

    def sepal(self, j, opened):
        t, v = patch(*self.detail.blade)
        w = 2*v-1
        angle = 2*pi*j/7 + .48 + .52*t
        wide = (.024+.031*sin(pi*t))*(1.-t**1.8)+.0003
        radius = .025 + .078*t+.032*sin(pi*t)
        z = -.044 + .20*t-.08*t*t-.134*t*t*opened
        radius += .058*opened*t + .016*w*w*sin(pi*t)
        tongue = xyz(0., 0., z+.013*sin(t*6+j)*t*t)
        tongue += axis(angle)*radius[..., None] + axis(angle+pi/2)*(w*wide)[..., None]
        colors = mix((.069, .106, .04), (.50,.078,.036), np.sqrt(t))
        self.body.surface(self.head(tongue), mix(colors, (.84,.408,.19), w**8*.36), mask=TUFT, outward=-1)

    def petal(self, j, whorl, opened):
        steps, sides = self.detail.corolla
        t, v = patch(steps, sides)
        w = 2*v-1.
        petal_count = self.kind
        turn = j*2*pi/petal_count + .415*whorl+.025*self.random.normal()
        angle = turn + (.14+.03*cos(j))*(t**1.4) + .47*(1-opened)*(1.-t)
        width = (.016+.081*sin(pi*t**1.38)**.70)*(1.-.17*whorl) * np.sqrt(7/petal_count)
        width *= (1.-.94*t**14)*(.71+.29*opened)*(1.+.07*sin(13*t+j))
        ruffle = .024*sin(11.*w+3.*t+j)+.008*sin(21*w-8*t+j)
        length = self.random.uniform(.30,.341)*(1.-.164*whorl)
        stretch = length*(1.-.065*whorl)*(.84*t+.12*sin(pi*t)+.13*t**4)
        rise = length*((.89+.27*whorl)*t-(1.32-.12*whorl)*t*t+.48*t**3+.08*t**8)
        closed = (.014*(1.-t)+.087*sin(pi*t)**.65)*(1.-.15*whorl)
        radius = opened*stretch+(1.-opened)*closed+.006*(1.-.95*t)
        radius += opened*(.016*whorl*(1.-t)+.007*self.random.normal()*sin(t*pi))
        z = opened*(rise+.026*np.cos(j*3.)*t*t)+(1.-opened)*length*.82*t
        z += ((.040*opened)*t*w*w*(1.-.63*t)+(ruffle*.28+.007*sin(j+w*5))*t**4)*(1.-.96*t**8)
        z += .0025*sin(w*19.+sin(t*4.+.51))*sin(t*pi)
        radius -= (1.-opened)*.015*w*w*sin(pi*t)
        # A folded fan at the end of each blade. The pale tips divide around
        # a shallow notch, like two lobes of a small swimming fin.
        lobe = np.exp(-((np.abs(w)-.47)/.34)**2)
        fan = opened*(1.-.17*whorl)
        distal = fan*t**7
        width += .041*distal*(1.-.47*t**13)
        radius += .025*distal*(lobe-.45*np.exp(-14*w*w))
        z += distal*(.020*lobe+.022*w-.009*cos(2*pi*w))
        z += .009*fan*t**2*np.exp(-((t-.73)/.16)**2)*cos(9*w+1.6*t)
        p = axis(angle)*radius[..., None] + axis(angle+pi/2)*(width*w)[..., None]
        p[..., 2] += z
        tint = (.98, .96, .83) if not self.late else (1., .187, .099)
        root = (.71, .201, .029) if not self.late else (.39, .036, .028)
        color = mix(root, tint, 1.-np.exp(-5.2*t))
        rim = (.55, .86, 1.) if not self.late else (1., .56, .26)
        dyes = mix(color, rim, .33*w**4+.49*t**3)
        dyes *= (.78+.14*t+.07*cos(w*14.+j*.1)+.032*cos(w*26.+t*1.5))[..., None]
        # The ribs split just below the fan and leave a small opalescent crescent.
        rib = np.exp(-225*(np.abs(w)-(.05+.44*t**2))**2)
        edge = (.26*fan*rib+.68*distal*lobe)
        film = (.24,.84,.81) if not self.late else (.99,.46,.22)
        dyes = mix(dyes, film, edge)
        self.body.surface(self.head(p), dyes, mask=SILK)

    def feelers(self, opened):
        """Seven branching stamens bend back over the rim and carry pearl-like droplets."""
        if self.detail == FAR:
            return
        count,steps,sides = {HERO:(7,23,8),NEAR:(7,10,5),BED:(4,6,4)}[self.detail]
        for j in range(count):
            a = self.phase + j*2*pi/count
            rise = .121+.042*cos(a*3.+.61)
            t = np.linspace(0,1,steps)
            r = .032+.118*t**1.56
            z = .072+rise*(t+.31*sin(pi*t))
            # The long styles fit inside the closed bud by curling over the
            # cup. They lift before their ends spread over the petal rim.
            spread = opened**(1.74+.44*sin(a*2.+.47))
            lift = opened**(.83+.24*cos(a*3.))
            if opened < 1.:
                furled = .032+.017*sin(pi*t)+.004*t
                r = furled + spread*(r-furled)
                tucked = .072+(.059+.009*cos(a*3.))*t+.009*sin(pi*t)
                z = tucked + lift*(z-tucked)
            curve = self.head(axis(a-(.77+.71*(1.-spread))*t)*r[:,None]+xyz(0.,0.,z))
            shaft = mix((.87,.52,.155),(.38,.88,.91),t)[:,None,:]
            self.body.tube(curve,.0035-.0013*t,shaft,sides=sides,mask=GOLD)
            pearl = np.array((.0087,.0087,.0134))*(.74+.26*lift)
            self.body.bead(curve[-1],pearl,(.43,.91,.86),
                           tilt=.87,roll=a+1.05,sides=sides,steps=max(3,sides-2),mask=GOLD)
            if self.detail == BED:
                continue
            branch = curve[int(.71*steps)]
            run = np.linspace(0.,1.,steps//2)
            arm = axis(a+.18-.88*run)*(.060*run)[:,None]+xyz(0.,0.,.049*run**1.6)
            if opened < 1.:
                folded = axis(a+.12)*(.009*run)[:,None]+xyz(0.,0.,.014*run)
                arm = folded+spread*(arm-folded)
            twig = branch+rotate(arm,self.pitch,self.spin)
            self.body.tube(twig,.00253-.00115*run,(.52,.86,.81),sides=sides,mask=GOLD)
            self.body.bead(twig[-1],(.0059,.0059,.0098),(.85,1.,.83),
                           tilt=.58,roll=a+.57,sides=sides,steps=max(3,sides-2),mask=GOLD)

    def corona(self, opened):
        # The receptacle is already present in the bud. Keep the filament
        # roots seated in it while the outer ranks uncurl ahead of the inner.
        sides = 22 if self.detail == HERO else 9
        self.body.bead(self.head([0.,0.,.069]), (.054,.054,.040), (.83,.274,.027),
                       tilt=self.pitch, roll=self.spin, sides=sides, steps=sides//2, mask=GOLD)
        for j in range(self.detail.threads):
            a = j*2.39996
            t = np.linspace(0, 1, 14 if self.detail == HERO else 6)
            layer = np.sqrt((j+1)/self.detail.threads)
            r = layer*(.035+.061*t**1.6)
            variation = self.random.uniform(0.,.028)
            z = .063 + (.156-.069*layer + variation)*t
            spread = opened**(2.32-1.26*layer+.32*sin(a+self.phase))
            if opened < 1.:
                lift = opened**(1.22-.56*layer+.19*cos(a*2.))
                rest = layer*(.035+.007*t+.004*sin(pi*t))
                r = rest+spread*(r-rest)
                tucked = .063+(.078-.042*layer+.48*variation)*t
                z = tucked+lift*(z-tucked)
            curve = self.head(axis(a+(.35+.44*(1.-spread))*t)*r[:,None]+xyz(0.,0.,z))
            self.body.tube(curve, .002+.0014*(1.-t), (.89,.391,.047), sides=7, mask=GOLD)
            sides = 10 if self.detail == HERO else 6
            anther = np.array((.0071, .0061, .0128))*(.8+.2*opened)
            self.body.bead(curve[-1], anther, (1., .562, .094),
                           tilt=layer*(.21+.79*spread), roll=a+pi/2, sides=sides, steps=sides//2, mask=GOLD)

    def crown(self, opening=None):
        opened = 1. if self.age == self.kind else .007+.011*self.age/self.kind
        if opening is not None:
            opened = opening
        for j in range(7 if self.detail in (HERO, NEAR) else 3):
            self.sepal(j, opened)
        whorls = 3 if self.detail in (HERO, NEAR) else 2 if self.detail == BED else 1
        for whorl in range(whorls):
            for j in range(self.kind):
                # Give the outer petals room to roll back first. At both
                # ends of the motion keep the original folded and open poses.
                phase = opened
                if opening is not None and .017 < opened < 1.:
                    wave = sin(self.phase+j*2*pi/self.kind+.52*whorl)
                    phase += (opened-.017)*(1.-opened)*(.88-.61*whorl+.29*wave)
                self.petal(j, whorl, phase)
        if opened > .9 or opening is not None:
            self.corona(opened)
            self.feelers(opened)

    def grow(self):
        self.stem()
        self.leaves()
        if not self.bitten:
            self.crown()
        return self.body


def soften(value):
    return value * .84 + .16*np.sqrt(value)
