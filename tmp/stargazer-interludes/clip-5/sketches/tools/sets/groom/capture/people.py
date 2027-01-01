"""What the paintings cannot say, per person: the rough direction from root to tip (it only decides which of the
two ways along a painted line is forward), how long hair is before and after the place where it is seen, how high it
rises from the scalp. Space: the player's (x to the person's left, y up, z out of the face)."""
import numpy as np

from surface import smooth, unit


def tangent(v, n):
    return unit(v-n*(v*n).sum(1, keepdims=True))


def azimuth(d):
    """0 at the forehead, 90 at the ear, 180 at the nape; and the height angle."""
    return np.degrees(np.arctan2(np.abs(d[:, 0]), d[:, 2])), np.degrees(np.arcsin(np.clip(d[:, 1], -1, 1)))


class Captain:
    seed = 7
    same_sides = .85
    count = 17000        # wisps
    hairs = (3, 7)       # hairs in a wisp
    wisp = .00016        # metres from the wisp's middle to its hairs (one standard deviation)
    fan = 3.5            # how much further apart the hairs of a wisp stand where they leave the scalp
    fine_hairs = 15000    # single hairs along the hairline
    fine_length = (.008, .05)
    line = (.0085, .0045) # half the width of that band and its middle, metres behind the painted line
    top = .66            # share of the wisps that lie in the outer layer
    uneven = .45         # how deep under the surface wisps of the outer layer may lie, as a share of the thickness
    rise = .016          # metres of hair from the scalp to the layer it lies in, where the hair is 18 mm thick
    relief = .0045       # metres a lock stands out per stop of painted lightness
    stray = .0006
    replanted, long, shortest, even = .5, .06, .022, .9
    keeps_in = True
    each = 1.1           # how much the hairs of one wisp differ, as a share of `grain`
    ramp = .011          # metres behind the hairline over which the mass begins
    grain = .9          # how much wisps lying side by side differ (white hairs beside dark ones)
    pepper = .3         # share of the wisps that stay dark
    tips = .009          # metres a tip may stand off
    ragged = .006        # metres tips may end outside the painted mass
    flyaways = 4500
    loose_lift = .0032
    loose_smooth = 3.
    coat = .4            # height of the dark coat under the strands, as a share of the thickness

    lead = .016                 # metres a traced hair goes on into the mass
    lines = dict(least=.16)     # painted single hairs: how dark a line has to be (stops)
    front_line = .92            # share of the hair left out that would hang over the forehead (swept-up hair does not)
    over_edge = .0011           # metres wisps beside the edge of the hair stray over it (one standard deviation)
    untidy = .1                 # share of the wisps that lie a little across the others
    dense = 9
    thin_out = 0.               # share of the wisps left out at the far edge of hair that hangs over bare skin
    thick_edge = 1.4
    curl = None                 # (radius on the head, radius in the pile, one turn) in metres
    curl_locks = 700
    falls = (126, 44)           # degrees from the face at which hair begins to turn down at the back, and over how many
    back_waves = (46, .062)     # at the middle of the back, which no painting shows: swing in degrees, length of a wave
    # curls: (least and largest radius, shortest and longest turn, half the breadth of a band, shortest and longest length)
    ringlet_shape = (.0065, .0125, .028, .042, .0024, .045, .085)
    clump = 0.                  # how far the wisps of a winding lock are drawn together
    curtain = .012              # metres of bare skin over which a curtain thins out to single wisps
    hanging_tone = 0.
    hanging = None              # loose hair at the nape: (wisps, hairs in each, length, radius of the curl, one turn)
    # fine hairs on the neck: from this azimuth back, metres above and below the edge of the hair, length, how far they lean to the
    # middle of the back, spread, angle off the skin, sideways bow, radius of a curl and its turn, tone (stops)
    nape = {'count': 3000, 'from': 96, 'above': .016, 'below': .0050, 'length': .017, 'back': .25, 'spread': .3, 'angle': (6, 26), 'bow': .35, 'curl': 0., 'turn': None, 'tone': .1}
    farthest = .014    # metres a loose hair may stand off the mass
    same_sides = 0.     # how far both sides of the back are made alike
    balls = None        # tight coils: radius, hairs in each, how close they stand, thinnest hair that has them, light against shade (stops), share of the hair under them
    veil = None         # single hairs beside the traced ones of the fringe
    bare_parting = None
    bun = bridge = None         # see drape.py
    front_ends = 0              # row of the front painting (pixels) where its hairs end
    hangs = True                # tendrils fall free from cheek and jaw
    sink = 0.
    clear_brow = False          # no loose or traced hair lies sideways over forehead and brow
    notch = .022
    rounder = 0                 # passes that smooth the fitted surface (2 degrees each)
    pile_share = 1.
    baby = None                 # short curled hairs along the hairline of the forehead
    # replanted: share kept of the wisps whose root has to be moved more than 4 mm
    # long: metres: shorter wisps wander less
    trust = 0.                  # how much more the rough direction counts on top of the head
    soft_edge = 0.              # metres over which the mass thins out towards its edge on forehead and temple
    ear_points = None           # points of a hair that may lie across an ear
    fine_stray = .0009
    trace_calm = 40
    calm = 2.                   # samples over which a wisp that strays over the edge begins to do so
    # even: samples over which the way of a wisp is smoothed
    stand_off = (.004, .014)    # metres the loose hair at the nape stands off the neck
    free_curls, curl_stray = 0., .0007
    ringlets, ringlet_hairs = 0, 60      # curls laid as bands of hair, and hairs in each
    beside, apart, band = .1, .009, .55   # how many of them outside the pile, how far apart, light against shade along them (stops)
    most = 12                   # hairs in one of them
    off_front, off_side = (.005, .002), (.0025, .0012)      # metres off the skin: along the way, at the tip
    ceiling = None              # stops: nothing lighter than this is hair (skin seen through a thin edge)

    def lobes(self, atlas):
        return 0.

    def first_hairs(self, atlas, d, rng):
        """How far inside the painted hairline a wisp starts: few at the line itself, most a little behind it."""
        return self.ramp*rng.beta(1.2, 1.5, len(d))-.0015

    def template(self, p, n):
        back = smooth(-n[:, 2]/.75)[:, None]
        v = np.array([0, -.15, -1.])*(1-back)+np.array([0, -1., -.15])*back
        return tangent(v, n)

    def closing(self, atlas, edge):
        """Share of the fitted thickness near the hairline: the crest stands up at once, the temples start flat."""
        az, el = azimuth(atlas.d)
        crest = smooth((62-az)/44)*smooth((el-0)/18)
        nape = smooth((az-110)/20)
        reach = .016*(1-crest)*(1-.8*nape)+.007*crest
        return smooth((edge+.004+.003*crest)/reach)

    def grows(self, atlas):
        az, el = azimuth(atlas.d)
        nape = np.where(az > 100, el > -52, True)
        return (atlas.skin_cover > .5) & nape

    def lined(self, atlas):
        """Where the hairline hairs grow: not where hair only hangs over the neck."""
        az, el = azimuth(atlas.d)
        corner = smooth(1-np.abs(az-52)/22)*smooth((el-12)/14)            # where the crest meets the temple the line runs back
        return np.where((az > 95) & (el < -50), 0., 1.+2.5*corner)

    def before(self, atlas, d, rng):
        return rng.uniform(.02, .10, len(d))

    def after(self, atlas, d, rng):
        return rng.uniform(.02, .10, len(d))


class Knotted(Captain):
    """Hair drawn back into a knot: every hair runs to it, sideways first where it leaves the parting."""
    replanted, long, shortest, even = 1., .001, .007, 0.
    ramp = .0045
    notch = 0.
    keeps_in = False
    each = .4
    knot = np.array([0, 1.6155, -.0850])
    middle = np.array([0, 1.5924, -.0089])
    front_line = 0.
    part = .05            # length of the parting from the front hairline back
    pepper = .25
    tips = .003
    falls = (150, 26)
    round_from = 30       # degrees round the knot's middle inside which hair circles
    back_waves = None

    def template(self, p, n):
        to = unit(self.knot+unit(self.knot-self.middle)*.02-p)
        r = unit(p-self.middle)
        front = smooth((r[:, 2]-.05)/.5)*smooth((r[:, 1]-.3)/.4)*smooth((.05-np.abs(p[:, 0]))/.05)
        side = np.stack((np.sign(p[:, 0]+1e-9), np.zeros(len(p)), np.zeros(len(p))), 1)
        # In the knot itself the hair goes round.
        axis = unit(self.knot-self.middle)
        inner = smooth((r@axis-np.cos(np.radians(self.round_from)))/.08)[:, None]
        return tangent((to+side*front[:, None]*1.6)*(1-inner)+np.cross(axis, r)*3*inner, n)

    def closing(self, atlas, edge):
        az, el = azimuth(atlas.d)
        reach = np.where(az > 100, .009, .015)
        return smooth((edge+.004)/reach)

    def grows(self, atlas):
        return atlas.skin_cover > .5

    def lobes(self, atlas):
        near = np.degrees(np.arccos(np.clip(atlas.d@unit(self.knot-self.middle), -1, 1)))
        return 5*smooth((46-near)/18)

    def lined(self, atlas):
        return np.ones(len(atlas.d))

    def before(self, atlas, d, rng):
        return rng.uniform(.03, .15, len(d))

    def after(self, atlas, d, rng):
        return rng.uniform(.03, .15, len(d))


class Sophia(Knotted):
    seed = 17
    bun = dict(middle=(-.021, 1.6170, -.1020), radii=(.068, .049, .033), axis=(0, .25, -1.), ropes=27, hairs=240, wide=(.0060, .0135), thick=(.0034, .0062), loops=.3, flying=1700,
               stray=.0021, tone=0.)
    bridge = dict(above=.005, inner=(20, 46), outer=(46, 78), where=(1.5, 1.), wisps=58, hairs=(1, 7), wide=.0012, short=.55, off=(.0015, .0045))
    front_ends = 468
    calm, even = 5., 1.4
    soft_edge = .009
    ragged = .011
    replanted, long, trust, shortest = .04, .09, 2.2, .035
    sink = .5                  # the surface under the knot lies this much deeper than the painted outline, which is the knot's
    thin_out = .85
    nape = {'count': 1100, 'from': 92, 'above': .016, 'below': .0036, 'length': .021, 'back': .05, 'spread': .5, 'angle': (8, 44), 'bow': .4, 'curl': .0016, 'turn': (.03, .07), 'tone': .1}
    hanging = (300, (1, 4), (.02, .105), (.001, .0038), (.06, .14))
    hanging_tone = 1.5
    stand_off = (.004, .034)
    curtain = .013
    ear_points = 1
    fine_stray = .0005
    veil = {'count': 760, 'spread': 3.2, 'towards_side': 6., 'short': .45}
    bare_parting = {'x': 0., 'half': .0013, 'from': .03}
    top = .74
    count = 18000
    wisp = .00018
    relief = .004
    grain = 1.1
    stray = .0009
    untidy = .22
    over_edge = .007
    dense, most = 13, 18
    lines = dict(least=.16, upright=.9, deep=42)
    lead = .005
    flyaways = 12000
    farthest = .020
    loose_lift = .0050
    loose_smooth = 3.6
    ceiling = -4.4
    fine_hairs = 9000
    fine_length = (.012, .06)


class Mara(Knotted):
    """Curls drawn up into a loose pile high on the back of the head."""
    seed = 31
    clear_brow, keeps_in, lead = True, True, .006
    replanted, long, shortest, even = .08, .06, .02, 1.1
    soft_edge, ragged, calm, ear_points = .0065, .009, 5., 2
    pile_share = .4             # of the plain hair where the curls of the pile lie over it
    baby = dict(count=420, length=(.008, .026), curl=(.0008, .0026), turn=(.010, .022), tone=.2)
    nape = {'count': 2300, 'from': 90, 'above': .016, 'below': .0045, 'length': .026, 'back': .05, 'spread': .5, 'angle': (6, 34), 'bow': .4, 'curl': .0022, 'turn': (.014, .03), 'tone': .0}
    thin_out = .7
    hanging = (84, (5, 15), (.050, .135), (.0035, .0090), (.030, .052))
    hanging_tone = .5
    stand_off = (.005, .034)
    knot = np.array([-.004, 1.7250, -.0680])
    middle = np.array([0, 1.6473, -.0036])
    wisp = .0002
    stray = .0007
    relief = .0062
    curl = (.0013, .0016, .027)
    ringlets, ringlet_hairs = 270, 150
    ringlet_shape = (.0080, .0160, .032, .052, .0032, .055, .110)
    free_curls, curl_stray = .28, .0003
    top = .5
    count = 19500
    lines = dict(least=.24, shortest=44)
    grain = 1.05
    untidy = .12
    over_edge = .0065
    dense, most = 18, 26
    flyaways = 7000
    loose_lift = .0034
    loose_smooth = 2.
    fine_hairs = 9000
    band = 1.8
    fine_length = (.01, .045)
    ceiling = -4.5

    def before(self, atlas, d, rng):
        return rng.uniform(.02, .10, len(d))

    def after(self, atlas, d, rng):
        return rng.uniform(.02, .10, len(d))


class Malik(Captain):
    """Small tight coils that stand on the head, close-cut at the sides and the nape."""
    seed = 47
    each, keeps_in, ramp = .4, False, .0045
    replanted, long, even = 1., .001, 0.
    balls = {'size': .0036, 'hairs': 28, 'apart': .76, 'least': .0046, 'relief': 2.2, 'under': .38, 'inside': .0060, 'rough': .2}
    soft_edge = .0035
    rounder = 40
    nape = {'count': 9000, 'from': 98, 'above': .016, 'below': .0105, 'length': .0030, 'back': .0, 'spread': .4, 'angle': (15, 50), 'bow': .5, 'curl': 0., 'turn': None, 'tone': -.1}
    back_waves = None
    falls = (150, 26)
    count = 21000
    hairs = (3, 5)
    wisp = .00022
    fan = 1.5
    top = .8
    uneven = .5
    rise = .006
    relief = .0036
    grain = .8
    pepper = .3
    untidy = .1
    over_edge = .0004
    ragged = .001
    tips = .001
    thick_edge = .3
    coat = .5
    shortest = .0025
    curl = (.0022, .0022, .0095)
    clump = .72
    curl_locks = 3200
    flyaways = 20
    farthest = .0025
    loose_lift = .0011
    fine_hairs = 38000
    fine_length = (.003, .0075)
    line = (.026, .017)
    ceiling = -4.6

    def closing(self, atlas, edge):
        az, el = azimuth(atlas.d)
        front = smooth((66-az)/18)*smooth((el-14)/12)
        return smooth((edge+.0015)/(.021*(1-front)+.006*front))

    def grows(self, atlas):
        return atlas.skin_cover > .5

    def first_hairs(self, atlas, d, rng):
        return .0012*rng.random(len(d))-.0003

    def length(self, atlas, d, rng):
        return np.clip(1.2*atlas.at(atlas.t, atlas.c+d), .0028, .012)*rng.uniform(.7, 1.2, len(d))

    before = after = length


PEOPLE = {'captain': Captain(), 'sophia': Sophia(), 'mara': Mara(), 'malik': Malik()}
