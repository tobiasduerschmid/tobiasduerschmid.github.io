"""The hull of the Stargazer: courses of armour that overlap like slates, trenches with rows of windows between them, machinery where a plate is missing, and the ring frames that hold it all."""
import numpy as np

from ship_hull import LENGTH, at, frame, panel, scale, sheet, v_at

MOUTH = 527., 667.                      # the hangar mouth, along the keel
NAME = 716., 868.                       # the plates with her name
# The courses from the spine to the keel: upper and lower edge, height over the skin, how long the sections are, how light, how many are missing.
COURSES = [
    (.000, .058, 3.0, (40, 80), .44, .06), (.060, .112, 4.2, (34, 70), .52, .08), (.150, .286, 7.2, (36, 78), .58, .02),
    (.352, .394, 8.2, (40, 90), .62, .02), (.432, .452, 4.6, (18, 44), .24, .12), (.478, .505, 4.2, (24, 60), .28, .10), (.545, .640, 6.6, (36, 80), .50, .02),
    (.690, .756, 6.8, (36, 70), .46, .04), (.752, .812, 4.6, (30, 60), .26, .08), (.862, .925, 4.0, (30, 60), .30, .10), (.930, 1.00, 5.4, (40, 80), .36, .04),
]
NAMED = 3                               # the course that carries her name
# The trenches between them, with their decks of windows.
GALLERIES = [(.116, .146, 1), (.291, .347, 3), (.398, .428, 2), (.455, .475, 1), (.508, .541, 2), (.646, .684, 2)]
FRAMES_AT = [92, 206, 318, 432, 508, 688, 792, 902, 1010, 1128, 1236, 1330, 1420]


# How far the hall behind the mouth cuts into the hull, from its ceiling to its floor.
HOLE = min(v_at(s, 41) for s in MOUTH), max(v_at(s, -19) for s in MOUTH)


def seen(side, s):
    """How closely this part of the hull will be looked at: 1 around the hangar, 0 far away and on the other side."""
    return 0. if side < 0 else float(np.clip(1.25-abs(s-610)/520, 0, 1))


def hull(yard):
    rnd = yard.rnd
    for side in (1, -1):
        skin(yard, side)
        for number, course in enumerate(COURSES): plates(yard, side, number, *course)
        for gallery in GALLERIES: windows(yard, side, *gallery)
        for s in FRAMES_AT: ring_frame(yard, side, s)
        conduits(yard, side)
    greebles(yard, rnd)


def skin(yard, side):
    """The dark machinery under the armour, with a hole for the hangar."""
    top, bottom = HOLE
    for s0, s1, v0, v1 in ((30, MOUTH[0], 0, 1), (MOUTH[1], LENGTH, 0, 1), (*MOUTH, 0, top), (*MOUTH, bottom, 1)):
        if side < 0 and (s0, s1) == MOUTH: v0, v1 = (0, .5) if v0 == 0 else (.5, 1)
        sheet(yard, 'works', s0, s1, v0, v1, 0., side, step=9. if side > 0 else 20.)


def nameplate(yard, side, v0, v1, height):
    """Six even plates that carry her name. The letters lie on them as a sheet of their own, broken where the plates are."""
    joints = np.linspace(*NAME, 7); high = scale(joints[3]); inset = .5
    for s0, s1 in zip(joints, joints[1:]):
        panel(yard, 'plates', s0, s1-.6, v0, v1, 0, height, side, .60, .32, step=3.6); a, b = s0+inset, s1-.6-inset; s, v = np.meshgrid(np.linspace(a, b, 8), np.linspace(v1-1.6/high, v0+1.6/high, 5)); p, n = at(s, v, height+.05, side); u = (s-NAME[0])/(NAME[1]-NAME[0])
        yard.grid('name', p, n, np.stack([u if side > 0 else 1-u, np.broadcast_to(np.linspace(0, 1, 5)[:, None], u.shape)], -1), (.5, 0, 0, 0))


def blocked(side, s0, s1, v0, v1):
    """The mouth with its collar takes a place out of the courses."""
    if side < 0 or s1 < MOUTH[0]-24 or s0 > MOUTH[1]+22: return False
    return v1 > HOLE[0]-.02 and v0 < HOLE[1]+.02


def plates(yard, side, number, v0, v1, height, lengths, tone, missing):
    """One course: sections of 20 to 90 metres with slanted ends, and between them open seams in which one sees the machinery."""
    rnd = yard.rnd; s = 34+rnd.uniform(0, 22); end = LENGTH-60-140*(number % 3 == 1); tall = (v1-v0)*200; slants = [0, 0, .7, -.7, 1.1] if tall > 9 else [0, 0, 1.2, -1.2]
    if number == NAMED: nameplate(yard, side, v0, v1, height)
    slant = 0.
    while s < end:
        if number == NAMED and NAME[0]-9 < s < NAME[1]: s = NAME[1]+2; slant = 0.
        if blocked(side, s+1, s+2, v0, v1): s = MOUTH[1]+22; slant = 0.; continue
        s1 = min(s+rnd.uniform(*lengths)*np.interp(s, (900, 1500), (1, .5)), end); after = rnd.choice(slants)*tall
        for wall in ((MOUTH[0]-24) if blocked(side, MOUTH[0], MOUTH[0]+1, v0, v1) else None, NAME[0]-2 if number == NAMED else None):
            if wall and s < wall < s1+14: s1, after = wall, 0.
        seam = rnd.choice([.5, .9, 1.6, 2.6, 3.4])
        if rnd.random() > missing and s1-s > 5: section(yard, side, s, s1-seam, v0, v1, height+rnd.choice([0, 0, .7, -.8]), tone, (slant, after), seen(side, s))
        s, slant = s1, after


def section(yard, side, s0, s1, v0, v1, height, tone, lean, near):
    """One large quiet plate of armour, and on it, where things are serviced, smaller plates of three to eight metres."""
    rnd = yard.rnd; high = scale(.5*(s0+s1)); tall = (v1-v0)*high; shade = float(np.clip(tone+rnd.normal(0, .035)+(rnd.random() < .16)*rnd.choice([-.26, -.18, .10]), .12, .8)); corner = lambda: float(rnd.choice([0, 0, 0, 2.5, 5]))*(tall > 9)
    panel(yard, 'plates', s0, s1, v0, v1, 0, height, side, shade, .34 if near > .2 else .5, fore=corner(), aft=corner(), step=5. if near > .2 else 12., lean=lean)
    if side < 0 or near < .05: return
    inner0, inner1 = s0+max(lean[0], 0)+1.2, s1+min(lean[1], 0)-1.2
    if shade < .36 and s1-s0 > 12 or rnd.random() < .22 and tall > 7:
        for v in rnd.choice([.26, .5, .74], rnd.choice([1, 2]) if tall > 7 else 1, replace=False): portholes(yard, side, inner0+rnd.uniform(0, .2)*(inner1-inner0), inner1-rnd.uniform(0, .3)*(inner1-inner0), v0+v*(v1-v0), height)
        return
    # Where the small plates lie: a patch or two of a grid, never everywhere.
    rows = max(1, int(round(tall/rnd.uniform(4., 6.5)))); columns = max(2, int((inner1-inner0)/rnd.uniform(4.5, 7.5))); busy = np.zeros((rows, columns), bool)
    for _ in range(rnd.integers(1, 3)): r, c, h, w = rnd.integers(0, rows), rnd.integers(0, columns), rnd.integers(1, rows+1), rnd.integers(2, max(3, columns//2+1)); busy[r:r+h, c:c+w] = True
    lines = np.linspace(v0+1.0/high, v1-1.0/high, rows+1); marks = np.linspace(inner0, inner1, columns+1)
    for r in range(rows):
        c = 0
        while c < columns:
            long = int(rnd.choice([1, 1, 2, 3])); c1 = min(c+long, columns)
            if busy[r, c] and rnd.random() < .86: cell(yard, side, marks[c]+.12, marks[c1]-.12, lines[r]+.12/high, lines[r+1]-.12/high, height, shade, near)
            c = c1
    if tall > 5: mount(yard, side, inner0, inner1, v0+1.5/high, v1-1.5/high, height, shade, near*.55)


def cell(yard, side, s0, s1, v0, v1, height, shade, near):
    """One of the small plates: a cover, sometimes of another tone, with a hatch, ribs or a vent on it."""
    rnd = yard.rnd; high = scale(s0); rise = float(rnd.choice([.28, .45, .7])); kind = rnd.random(); tone = float(np.clip(shade+rnd.normal(0, .05)+(kind < .14)*rnd.choice([-.2, .12]), .1, .82))
    panel(yard, 'bronze' if kind > .97 else 'plates', s0, s1, v0, v1, height-.4, rise+.4, side, tone, .12, fore=rnd.choice([0, 0, 1.4]), aft=rnd.choice([0, 0, 1.4]), step=6.); wide, tall = s1-s0, (v1-v0)*high; middle, v = .5*(s0+s1), .5*(v0+v1); top = height+rise-.05
    if kind < .30 and near > .15:
        n = max(2, int(wide/.9)); yard.boxes('works', *frame(np.linspace(s0+.7, s1-.7, n), v, top, side), (.34, tall*.72, .32), .06, .4)
    elif kind < .55: yard.boxes('plates', *frame(middle+rnd.uniform(-.2, .2)*wide, v, top, side), (min(wide*.4, 1.1), min(tall*.6, 2.1), .16), .05, tone-.06)
    elif kind < .7: yard.boxes('works', *frame(np.array([middle-wide*.2, middle+wide*.2]), v, top, side), (wide*.28, tall*.5, .55), .1, .45)


def mount(yard, side, s0, s1, v0, v1, height, shade, near):
    """Hatches of two metres, boxes, vents, lashing points and now and then a second plate."""
    rnd = yard.rnd; high = scale(s0); wide, tall = s1-s0, (v1-v0)*high
    if wide < 4 or tall < 2: return
    if rnd.random() < .5 and tall > 6 and wide > 14:
        a, b = np.sort(rnd.uniform(0, 1, 2)); a, b = s0+a*wide, s0+b*wide; c = v0+rnd.uniform(0, .45)*(v1-v0); d = c+rnd.uniform(.3, .55)*(v1-v0)
        if b-a > 5: panel(yard, 'plates', a, b, c, d, height-.3, .75, side, shade+rnd.normal(0, .05), .15, fore=rnd.choice([0, 1.2, 2.4]), aft=rnd.choice([0, 1.5]), step=5.)
    many = rnd.poisson(near*wide*tall/55)
    if many:
        s, v = rnd.uniform(s0, s1, many), rnd.uniform(v0, v1, many); kind = rnd.random(many); size = np.where(kind[:, None] < .4, rnd.uniform((.8, .7, .14), (1.4, 2., .3), (many, 3)), np.where(kind[:, None] < .75, rnd.uniform((.4, .4, .3), (3.4, 1.1, 1.), (many, 3)), rnd.uniform((2., .3, .25), (7., .6, .5), (many, 3))))
        yard.boxes(rnd.choice(['plates', 'works']), *frame(s, v, height-.15, side), size, .07, np.clip(shade+rnd.normal(-.06, .08, many), .1, .9), .3)
    if near > .5 and rnd.random() < .5:
        # Lashing points in a row along the lower edge.
        s = np.arange(s0, s1, 3.2); yard.boxes('works', *frame(s, v1+.8/high, height-.05, side), (.35, .35, .3), .05, .4)


def strip(yard, side, s0, s1, v0, v1, h):
    """A row of windows. One pane is 1.6 m of the ship; the shader puts rooms behind them."""
    stops = np.linspace(s0, s1, max(2, int((s1-s0)/9)+1)); s, v = np.meshgrid(stops, np.array([v0, v1])); p, n = at(s, v, h, side); seed = np.floor(yard.rnd.random()*60)*8
    flat = np.stack([s-s0+seed*1.6, np.array([[1.], [0.]])*np.ones_like(s)], -1); yard.grid('glass', p, n, flat, (.5, 0, 0, yard.rnd.random()))


def portholes(yard, side, s0, s1, v, h):
    """A row of windows in a plate, under a sill that keeps the light of the star out."""
    if s1-s0 < 6: return
    high = scale(s0); long = np.floor((s1-s0)/1.6)*1.6; s1 = s0+long; strip(yard, side, s0, s1, v-.6/high, v+.6/high, h+.04); s = np.arange(s0+2, s1, 4.)
    yard.boxes('plates', *frame(s, v-.85/high, h-.1, side), (4.05, .4, .75), .06, .45); yard.boxes('plates', *frame(s, v+.8/high, h-.1, side), (4.05, .3, .4), .06, .4)


def windows(yard, side, v0, v1, decks):
    """A trench with DECKS of windows one above the other. Each deck is broken by stairs, ducts and rooms without windows."""
    rnd = yard.rnd; each = (v1-v0)/decks
    for deck in range(decks):
        s = 60+rnd.uniform(0, 30)
        while s < 1500-60*deck:
            high = scale(s); near = seen(side, s); long = rnd.choice([16, 24, 32, 48, 64]); s1 = s+long; centre = v0+(deck+.5)*each; pane = min(.74*each*high, 2.4)/high; h = 1.6
            if not blocked(side, s, s1, v0, v1) and rnd.random() < .90:
                strip(yard, side, s, s1, centre-.5*pane, centre+.5*pane, h)
                middle, wide = .5*(s+s1), s1-s
                for edge in (-1, 1): yard.boxes('plates', *frame(np.arange(s+4, s1, 8.), centre+edge*(.5*pane+.35/high), h-.5, side), (8.1, .55, .95 if edge < 0 else .7), .08, .42)
                if near > 0:
                    x = np.arange(s, s1+.1, 1.6*4); yard.boxes('plates', *frame(x, centre, h-.4, side), (.28, pane*high, .62), .05, .4)
            s = s1+rnd.choice([1.6, 1.6, 4.8, 9.6])
    # The ribs across the trench, and lamps under its upper edge.
    s = np.concatenate([np.arange(70, 1480, 38.)]); s = s+rnd.uniform(-3, 3, len(s)); s = s[[not blocked(side, x, x, v0, v1) for x in s]]; n = len(s)
    yard.boxes('plates', *frame(s, .5*(v0+v1), 0, side), np.stack([rnd.uniform(1., 2.6, n), (v1-v0)*scale(s)*1.03, rnd.uniform(2.6, 3.6, n)], 1), .2, rnd.uniform(.3, .5, n))
    # Plates that reach over the trench from one course to the next, slanted.
    for s in np.arange(110, 1400, 150.)+rnd.uniform(-40, 40, 9):
        if not blocked(side, s-6, s+20, v0, v1): panel(yard, 'plates', s, s+rnd.uniform(9, 20), v0-.004, v1+.004, 0, rnd.uniform(6., 7.6), side, rnd.uniform(.4, .6), .3, step=4., lean=rnd.choice([-10, 10, 6]), fore=rnd.choice([0, 3]))


def ring_frame(yard, side, s):
    """A bulkhead that stands out of the armour here and there. Between these places the plates run over it."""
    rnd = yard.rnd; stops = np.array([0, .115, .15, .29, .345, .43, .56, .645, .69, .815, .93, 1.]); high = scale(s)
    for v0, v1 in zip(stops, stops[1:]):
        if blocked(side, s-9, s+9, v0+.02, v1-.02) or NAME[0]-8 < s < NAME[1]+8 and v0 == .345 or rnd.random() < .45: continue
        wide, height, off = rnd.choice([3.2, 4.4, 8., 13.]), rnd.choice([8.9, 9.6, 10.4]), rnd.uniform(-4, 4)
        panel(yard, 'plates', s+off-.5*wide, s+off+.5*wide, v0+.4/high, v1-.4/high, 0, height, side, rnd.uniform(.32, .56), .3, fore=rnd.choice([0, 3]), aft=rnd.choice([0, 3]), step=4., grime=.3)
        if side > 0 and (v1-v0)*high > 8: yard.boxes('works', *frame(s+off, np.linspace(v0+.02, v1-.02, 5), height-.1, side), (wide*.5, 1.2, .5), .08, .4)


def conduits(yard, side):
    """Pipes along the ship where the armour leaves room for them."""
    rnd = yard.rnd
    for v, h, r, spans in ((.828, 2.2, .9, [(120, 505), (560, 1190)]), (.842, 1.8, .55, [(90, 1240)]), (.852, 2.4, .7, [(200, 640), (700, 1100)]), (.4295, 5.4, .45, [(80, 480), (700, 1180)]), (.5425, 4.2, .5, [(80, 470), (720, 1100)]),
            (.146, 3.6, .45, [(80, 1300)]), (.287, 5.6, .4, [(90, 480), (700, 1300)])):
        for s0, s1 in spans:
            s = np.arange(s0, s1, 12.); p, _ = at(s, v, h, side); yard.pipe('bronze' if rnd.random() < .4 else 'works', p, r, 7, .55)
            yard.boxes('works', *frame(np.arange(s0+5, s1, 17.), v, 0, side), (1., 2.6*r+.4, h+r+.2), .1, .42)


def greebles(yard, rnd):
    """Boxes, ducts and tanks on the bare machinery, denser where one looks closely. Whatever lies under a plate is left out."""
    n = 13000; s, v = rnd.uniform(60, 1400, n), rnd.random(n); near = np.clip(1.25-np.abs(s-610)/520, .12, 1); keep = rnd.random(n) < near; s, v = s[keep], v[keep]
    open_ = np.ones(len(s), bool)
    for v0, v1, height, *_ in COURSES: open_ &= ~((v > v0) & (v < v1) & (rnd.random(len(s)) < (.0 if height < 4 else .86)))
    for v0, v1, _ in GALLERIES: open_ &= ~((v > v0+.004) & (v < v1-.004))
    open_ &= ~((s > MOUTH[0]-26) & (s < MOUTH[1]+24) & (v > HOLE[0]-.02) & (v < HOLE[1]+.02)); s, v = s[open_], v[open_]; n = len(s); long = rnd.random(n) < .35
    size = np.where(long[:, None], rnd.uniform((2.5, .4, .5), (9., 1., 2.2), (n, 3)), rnd.uniform((.6, .6, .5), (3.6, 2.8, 2.6), (n, 3)))
    yard.boxes('works', *frame(s, v, -.1, 1), size, .1, rnd.uniform(.25, .7, n), .3, rnd.choice([1, 1, .8], n))
