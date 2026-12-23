"""Chart the painted night so that the film can draw it at any size.

Reads the painting (ridge.webp) and the noise the film graded it with
(clouds.webp), and writes three small files:
  assets/voidbound/night.webp    the colours, without a star, tree or lamp
  assets/voidbound/mist.webp     light and dark that they miss: mist, fields, streaks of cloud
  js/voidbound/night-chart.mjs   the crests, the town lights, the brightest stars

Needs numpy and Pillow. Run it from the repository root after changing a
line of the survey below:
  python3 scripts/chart-voidbound-night.py
"""
import json

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ART = 'assets/voidbound/'
W, H = 1672, 941
Y, X = np.mgrid[0:H, 0:W] + .5

# The ranges from the farthest to the nearest: name, height of a tree,
# crest and, where a range ends in the water, its foot. The crests were
# traced by eye. The script moves them onto the painted edge.
RANGES = [
    ('peak', 1.0, [(1300,520), (1340,503), (1380,485), (1400,474), (1420,465), (1440,458), (1456,451), (1470,444), (1484,437), (1510,427), (1530,421), (1555,424),
         (1580,430), (1610,432), (1640,428), (1672,430), (1790,440)]),
    ('far', 1.0, [(-120,532), (60,530), (100,529), (150,533), (200,533), (280,530), (320,529), (350,524),
         (365,522), (385,526), (400,525), (420,527), (440,523), (460,526), (480,527), (500,531), (560,533)]),
    ('west', 1.2, [(-120,538), (60,535), (110,533), (130,528), (150,526), (170,527), (190,531), (215,525),
         (245,523), (270,524), (290,530), (330,533), (360,541), (390,550), (420,560), (460,575)]),
    ('range', 1.2, [(420,562), (450,550), (480,540), (505,531), (520,529), (540,524), (570,523), (620,520),
         (675,513), (700,517), (730,520), (770,520), (810,516), (835,520), (865,518), (900,514), (945,504),
         (975,509), (1010,504), (1050,503), (1080,497), (1130,495), (1155,496), (1190,505), (1240,520)]),
    ('brow', 1.4, [(1130,503), (1155,496), (1180,490), (1205,480), (1235,470), (1262,466), (1285,473),
         (1310,485), (1340,500)]),
    ('dome', 1.5, [(1160,515), (1190,506), (1240,498), (1290,478), (1320,465), (1347,457), (1380,462),
         (1405,467), (1440,481), (1480,495), (1520,506), (1600,520)]),
    ('swell', 1.5, [(170,560), (200,552), (230,546), (262,541), (300,538), (335,541), (370,551), (400,560),
         (430,572)]),
    ('spine', 1.6, [(430,566), (470,552), (510,543), (560,540), (610,533), (650,530), (700,532), (750,536),
         (800,541), (850,545), (900,537), (960,527), (1000,524), (1050,524), (1090,522), (1120,530),
         (1160,545), (1190,560)]),
    ('knoll', 1.8, [(400,612), (430,602), (455,597), (480,592), (505,586), (530,581), (550,581), (575,584),
         (610,593), (640,601), (660,612)]),
    ('bench', 1.8, [(590,594), (650,586), (700,580), (745,570), (790,560), (820,558), (850,561), (880,570),
         (910,581), (940,592)]),
    ('isle', 2.4, [(-120,650), (60,640), (130,630), (170,624), (200,619), (235,613), (265,607), (290,602),
         (310,600), (340,604), (365,608), (395,613), (420,611), (440,615), (470,621), (500,626), (530,634),
         (560,642), (600,652)]),
    ('lake', 0., [(225,712), (262,697), (300,692), (336,687), (345,677), (390,675), (435,674), (450,684),
         (480,700), (520,714), (560,722), (580,728), (600,742)]),
    ('spit', 2.6, [(215,699), (228,686), (240,678), (270,674), (300,672), (320,675), (338,682), (350,690)], [(215,700),
         (240,696), (280,691), (320,688), (350,690)]),
    ('flank', 3.0, [(386,701), (400,698), (420,690), (440,680), (460,667), (480,660), (500,654), (530,650),
         (560,643), (590,638), (610,632), (640,622), (670,614), (700,606), (730,601), (760,603), (785,606),
         (810,600), (840,596), (865,595), (885,600), (905,606), (940,625), (1000,650)],
     [(386,700.5), (400,700.8), (430,703), (470,708), (510,714), (545,720), (575,727), (600,742), (640,800),
          (1000,800)]),
    ('crag', 4.0, [(700,680), (740,655), (780,641), (810,633), (840,622), (870,614), (890,607), (915,598),
         (940,588), (965,581), (990,576), (1010,579), (1040,583), (1070,592), (1110,606)]),
    ('great', 4.0, [(1030,596), (1050,588), (1070,583), (1090,580), (1110,573), (1150,562), (1175,554),
         (1200,546), (1230,541), (1255,537), (1275,538), (1300,545), (1325,549), (1350,546), (1385,537),
         (1400,531), (1430,519), (1460,507), (1480,499), (1500,494), (1530,485), (1550,481), (1600,474),
         (1672,466), (1790,455)]),
    ('lap', 4.2, [(940,670), (970,658), (1000,642), (1030,630), (1060,621), (1085,611), (1110,604),
         (1140,597), (1180,586), (1220,580)]),
    ('quay', 2.0, [(440,762), (460,752), (480,749), (530,742), (575,732), (600,727), (640,721), (680,722),
         (720,735)]),
    ('bluff', 4.4, [(600,790), (640,745), (660,730), (690,722), (720,714), (760,700), (800,690), (830,681),
         (860,674), (885,671), (910,680), (960,700)]),
    ('shore', 4.6, [(-120,668), (60,672), (110,676), (150,680), (180,679), (210,684), (240,698), (262,702),
         (280,709), (310,714), (330,713), (350,722), (370,735), (390,739), (420,738), (440,742), (460,748),
         (475,756), (500,768), (560,775), (640,775), (720,770)]),
    ('forest',9.0, [(680,800), (720,776), (750,757), (790,745), (820,735), (850,724), (880,713), (910,702),
         (930,692), (950,683), (970,686), (1000,684), (1040,683), (1070,678), (1100,675), (1130,671),
         (1160,662), (1190,651), (1220,640), (1250,628), (1290,621), (1320,620), (1350,622), (1400,610),
         (1500,590), (1672,560), (1790,545)]),
]
NAMES = [r[0] for r in RANGES]

# Painted trees and tools that cover the valley, the sky, or both.
VALLEY_COVER = [[(0,941),(0,470),(25,455),(60,455),(90,520),(125,610),(150,660),(190,735),(225,650),(290,780),
    (325,722),(345,745),(362,715),(395,810),(460,800),(560,790),(840,742),(1110,705),(1150,690),(1220,690),
    (1280,660),(1345,615),(1365,575),(1400,590),(1425,560),(1465,575),(1500,470),(1530,470),(1550,395),
    (1600,395),(1640,340),(1672,330),(1672,941)]]
SKY_COVER = [
    [(1470,580),(1478,475),(1520,470),(1545,470),(1550,398),(1605,392),(1625,352),(1640,336),(1672,330),(1672,580)],
    [(0,580),(0,490),(15,488),(28,452),(60,452),(88,505),(100,580)]]

# The layout of night.webp, which night-sky.mjs and night-land.mjs read.
CELL, SKY_COLUMNS, SKY_ROWS = 12, 141, 47
DEPTHS = np.array([0, 5, 12, 22, 36, 56, 84, 130.])
COLUMN, COLUMNS = 32., 61
STATIONS = -116 + 4*np.arange(477)
# The layout of mist.webp: units per texel and the area it covers. It holds
# brightness only, so that no colour of the painted grain gets into the mist.
FINE, FINE_AREA = 2, (0, 430, W, 780)
# Below that it holds the brightness of the far country as a whole.
BODY_AREA = (0, 480, W, 620)
BRIGHTNESS = np.array([.2126, .7152, .0722])


def load(name):
    return np.asarray(Image.open(f'{ART}{name}.webp').convert('RGB')).astype(np.float64)/255


def blur(a, sx, sy=None):
    """A Gaussian, through the Fourier transform because some are very wide."""
    sy = sx if sy is None else sy
    a = a if a.ndim == 3 else a[..., None]
    py, px = min(int(3*sy)+2, a.shape[0]-1), min(int(3*sx)+2, a.shape[1]-1)
    p = np.pad(a, ((py, py), (px, px), (0, 0)), 'edge')
    fy, fx = np.fft.fftfreq(p.shape[0])[:, None], np.fft.rfftfreq(p.shape[1])[None]
    g = np.exp(-2*np.pi**2*((fx*sx)**2+(fy*sy)**2))
    out = np.fft.irfft2(np.fft.rfft2(p, axes=(0, 1))*g[..., None], s=p.shape[:2], axes=(0, 1))
    return out[py:py+a.shape[0], px:px+a.shape[1]]


def median(a, size):
    im = Image.fromarray((np.clip(a, 0, 1)*255).astype('uint8'))
    return np.asarray(im.filter(ImageFilter.MedianFilter(size))).astype(float)/255


def smoothstep(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def outside(polygons):
    mask = Image.new('L', (W, H), 255)
    for polygon in polygons:
        ImageDraw.Draw(mask).polygon(polygon, fill=0)
    return np.asarray(mask) > 0


def sample(im, x, y):
    x, y = np.clip(x, 0, im.shape[1]-1.001), np.clip(y, 0, im.shape[0]-1.001)
    i, j = x.astype(int), y.astype(int)
    fx, fy = x-i, y-j
    if im.ndim == 3:
        fx, fy = fx[..., None], fy[..., None]
    return (im[j, i]*(1-fx)+im[j, i+1]*fx)*(1-fy)+(im[j+1, i]*(1-fx)+im[j+1, i+1]*fx)*fy


PAINTING = load('ridge')
CLOUDS = load('clouds')[..., 0]
LIGHT = PAINTING@np.array([.25, .62, .13])


def clouds(u, v):
    size = CLOUDS.shape[0]
    mirrored = lambda t: np.clip(np.abs(np.mod(t+1, 2)-1)*size-.5, 0, size-1.001)
    return sample(CLOUDS, mirrored(u), size-1-mirrored(v))


# The film used to grade the painting while it played: a warmer galaxy, a
# little contrast and mist in the valley. The chart holds the graded look.
def graded_sky(p):
    haze = blur(p, 4.5)
    band = smoothstep(.095, .36, haze[..., 0])*smoothstep(.155, .33, haze[..., 2])
    high = 1-smoothstep(245, 435, Y)
    veil = clouds(X*.0013+.21, Y*.0017+.56)
    wisps = clouds(X*.002+.4, Y*-.004+.6)
    dust = (band*high)[..., None]
    depth = (.65*veil+.35*wisps)[..., None]
    core = .82*(.44*p+.56*haze)+.18*p+np.array([.18, .088, .043])*depth
    s = p+(core*(.78+depth*.83)-p)*dust
    return s+np.array([.047, .023, .09])*(high*veil)[..., None]*(.38+dust)


def graded_land(p, story=4.):
    mean = blur(p, 1.6)
    rgb = p+np.clip(.62*(p-mean), -.023, .072)
    fog = smoothstep(504, 604, Y)*(1-smoothstep(668, 768, Y))
    haze = clouds(X*.00058-.0018*story, Y*.0031+.14)
    below = clouds(X*.0011-.0036*story, Y*.0049+.72)
    bank = fog*blur(.55*haze+.45*below, 26, 8)[..., 0]*smoothstep(.033, .19, blur(rgb, 2)[..., 2])
    west = (1-smoothstep(52, 476, X))[..., None]
    mist = np.array([.097, .17, .26])*(1-west)+np.array([.3, .19, .12])*west
    warm = smoothstep(.02, .21, mean[..., 0]-mean[..., 2]*.73)
    return rgb+bank[..., None]*mist+.064*warm[..., None]*np.array([1, .47, .12])


def snap(top, span, free, darker):
    """Move a traced crest onto the painted edge, without a jump along it."""
    out = top.copy()
    stations = [i for i, x in enumerate(STATIONS) if top[i] < 1000 and 2 <= x < W-2]
    shifts = np.arange(-span, span+.1, .5)
    cost = np.zeros((len(stations), len(shifts)))
    for k, i in enumerate(stations):
        x, y = int(STATIONS[i]), top[i]+shifts
        edge = np.interp(y, np.arange(H)+.5, darker[:, x])
        seen = free[np.clip(y.astype(int), 0, H-1), x]
        cost[k] = -np.where(seen, edge, 0)*14+.012*shifts**2
    bend = (shifts[:, None]-shifts[None])**2*.05
    total, back = cost[0], []
    for k in range(1, len(stations)):
        ways = total[None]+bend
        back.append(ways.argmin(1))
        total = ways.min(1)+cost[k]
    j = total.argmin()
    path = [j]
    for step in back[::-1]:
        j = step[j]
        path.append(j)
    for i, j in zip(stations, path[::-1]):
        out[i] += shifts[j]
    return out


def survey(free):
    fine = blur(LIGHT, 2.2, .8)[..., 0]
    darker = np.zeros_like(fine)
    darker[2:-2] = fine[:-4]-fine[4:]
    line = lambda points, beyond: np.interp(STATIONS, *zip(*points), left=beyond, right=beyond)
    tops = np.array([snap(line(r[2], 2000), 3 if r[0] in ('lake', 'quay', 'spit') else 5, free, darker)
        for r in RANGES])
    feet = np.array([np.interp(STATIONS, *zip(*r[3])) if len(r) > 3 else np.full(len(STATIONS), 3000.)
        for r in RANGES])
    owner, depth = np.full((H, W), -1), np.zeros((H, W))
    for i in range(len(RANGES)):
        top, foot = (np.interp(X[0], STATIONS, line[i])[None] for line in (tops, feet))
        inside = (Y >= top) & (Y < foot)
        owner[inside] = i
        depth[inside] = (Y-top)[inside]
    return tops, feet, owner, depth


def slope_colours(land, owner, depth, free):
    """Fit a small table of colours to each range: along it and down its slope."""
    lit = (LIGHT-blur(LIGHT, 7)[..., 0] > .035) | (PAINTING[..., 0]-.75*PAINTING[..., 2] > .1) | (PAINTING[..., 0] > .36)
    lit &= Y > 555
    for _ in range(2):
        grown = lit.copy()
        grown[1:] |= lit[:-1]
        grown[:-1] |= lit[1:]
        grown[:, 1:] |= lit[:, :-1]
        grown[:, :-1] |= lit[:, 1:]
        lit = grown
    rows, size = len(DEPTHS), len(DEPTHS)*COLUMNS
    # Neighbours in the table hold each other where the painting is covered.
    ties = [(r*COLUMNS+c, r*COLUMNS+c+1, 1.5) for r in range(rows) for c in range(COLUMNS-1)]
    ties += [(r*COLUMNS+c, (r+1)*COLUMNS+c, 2.1) for r in range(rows-1) for c in range(COLUMNS)]
    tables = np.zeros((len(RANGES), rows, COLUMNS, 3))
    for i, (_, trees, *_) in enumerate(RANGES):
        # Keep the soft brink of the painted crest out of the colours.
        use = (owner == i) & free & ~lit & (depth > 2.2 if trees else depth >= 0)
        x, d, colour = X[use], depth[use], land[use]
        c = np.clip((x+128)/COLUMN, 0, COLUMNS-1.001)
        column = c.astype(int)
        k = np.clip(np.searchsorted(DEPTHS, d, side='right')-1, 0, rows-2)
        u, v = c-column, np.clip((d-DEPTHS[k])/(DEPTHS[k+1]-DEPTHS[k]), 0, 1)
        at = [k*COLUMNS+column, k*COLUMNS+column+1, (k+1)*COLUMNS+column, (k+1)*COLUMNS+column+1]
        weight = [(1-u)*(1-v), u*(1-v), (1-u)*v, u*v]
        A, B = np.zeros((size, size)), np.zeros((size, 3))
        for a in range(4):
            for b in range(3):
                np.add.at(B[:, b], at[a], weight[a]*colour[:, b])
            for b in range(4):
                np.add.at(A, (at[a], at[b]), weight[a]*weight[b])
        for p, q, s in ties:
            A[p, p] += s
            A[q, q] += s
            A[p, q] -= s
            A[q, p] -= s
        A[np.diag_indices(size)] += 2.
        B += 2.*np.median(colour, axis=0)
        tables[i] = np.linalg.solve(A, B).reshape(rows, COLUMNS, 3)
    tables = np.clip(tables, .002, .8)
    # The fit runs on behind the painted trees. No slope there is green, and in
    # the east, away from the towns, none is warm. Only bright mist is pale.
    tables[..., 1] = np.minimum(tables[..., 1], .42*tables[..., 0]+.55*tables[..., 2]+.01)
    east = slice(33, COLUMNS)
    blue = tables[:, :, east, 2]
    pale = smoothstep(.25, .5, blue)
    tables[:, :, east, 0] = np.minimum(tables[:, :, east, 0], (.25+.15*pale)*blue+.004)
    tables[:, :, east, 1] = np.minimum(tables[:, :, east, 1], (.6+.14*pale)*blue+.004)
    return tables


def valley_detail(land, tables, owner, depth, free):
    """What the painting shows beyond the smooth colours of its slopes."""
    c = np.clip((X+128)/COLUMN, 0, COLUMNS-1.001)
    column = c.astype(int)
    k = np.clip(np.searchsorted(DEPTHS, depth, side='right')-1, 0, len(DEPTHS)-2)
    u = c-column
    u = (u*u*(3-2*u))[..., None]
    v = np.clip((depth-DEPTHS[k])/(DEPTHS[k+1]-DEPTHS[k]), 0, 1)[..., None]
    smooth = np.zeros((H, W, 3))
    for i, table in enumerate(tables):
        mine = owner == i
        colour = ((table[k, column]*(1-u)+table[k, column+1]*u)*(1-v)
            + (table[k+1, column]*(1-u)+table[k+1, column+1]*u)*v)
        smooth[mine] = colour[mine]
    # The film draws the lamps, so look at the ground between them. East of
    # the towns every small light belongs to the mist.
    ground = np.where((X < 720)[..., None], np.minimum(land, median(land, 9)+.02), land)
    seen = (free & (owner >= 0)).astype(float)[..., None]
    # Leave out the brink of each crest, which the film draws itself.
    seen *= smoothstep(0, 3, depth)[..., None]
    rest = (ground-smooth)*blur(seen, 2)*seen
    # Warm ground is lit by lamps, and the film lights it again.
    warm = np.maximum(rest[..., 0]-.55*rest[..., 2], 0)[..., None]
    rest *= 1-.8*smoothstep(.004, .03, blur(warm, 2))
    return rest@BRIGHTNESS


def mist_body(land, owner, free):
    """Brightness of the far country as one surface, whatever range it lies on.

    The nearer woods cut the mist off. Fill in behind them from what is seen.
    """
    far = free & (owner >= 0) & (owner <= NAMES.index('spine'))
    weight = far.astype(float)[..., None]
    light = (land@BRIGHTNESS)[..., None]
    filled = blur(light*weight, 3, 1.5)/np.maximum(blur(weight, 3, 1.5), 1e-9)
    done = blur(weight, 3, 1.5) > .05
    for reach in ((8, 5), (24, 14), (80, 40)):
        there = blur(weight, *reach)
        filled = np.where(done, filled, blur(light*weight, *reach)/np.maximum(there, 1e-12))
        done |= there > .02
    left, top, right, bottom = BODY_AREA
    body = blur(filled, 2, 1)[top:bottom, left:right, 0]
    body = body.reshape((bottom-top)//FINE, FINE, (right-left)//FINE, FINE).mean((1, 3))
    return np.sqrt(np.clip(body/.6, 0, 1))


def glow_detail(clear, sky):
    """Streaks of cloud in front of the last light, down to the land."""
    x, y = X/CELL+4/CELL, Y/CELL
    smooth = sample(sky, x, y)
    painted = median(PAINTING, 3)
    seen = (clear & (X < 1000)).astype(float)[..., None]
    rest = (painted-smooth)*smoothstep(432, 452, Y)[..., None]*(1-smoothstep(820, 960, X))[..., None]
    # Continue each streak behind the trees and down to the crest.
    near = blur(seen, 7, .6)
    return np.where(near > .02, blur(rest*seen, 7, .6)/np.maximum(near, 1e-9), 0)@BRIGHTNESS


def fine_detail(valley, glow, skyline):
    rest = np.where(Y < skyline, glow, valley)[..., None]
    left, top, right, bottom = FINE_AREA
    # Mist is soft, and the streaks in the sky are thin. Both lie along the wind.
    rest = np.where((Y < skyline)[..., None], blur(rest, 2, .35), blur(rest, 1.5, .75))[top:bottom, left:right]
    rest = rest.reshape((bottom-top)//FINE, FINE, (right-left)//FINE, FINE).mean((1, 3))
    # Zero is grey. A square root leaves enough steps for faint strokes.
    return .5+.5*np.sign(rest)*np.sqrt(np.minimum(np.abs(rest)/.25, 1))


def sky_colours(clear):
    bare = graded_sky(blur(median(PAINTING, 9), 1.5))
    weight = clear[..., None].astype(float)
    near = blur(weight, 4)
    filled = np.where(near > .02, blur(bare*weight, 4)/np.maximum(near, 1e-9), 0)
    done = near > .02
    for reach in ((16, 5), (40, 10), (90, 20), (200, 40)):
        there = blur(weight, *reach)
        filled = np.where(done, filled, blur(bare*weight, *reach)/np.maximum(there, 1e-12))
        done |= there > .01
    sky = np.where(clear[..., None], blur(np.where(clear[..., None], bare, filled), 3.5), blur(filled, 5))
    x, y = np.meshgrid(np.arange(SKY_COLUMNS)*CELL-4., np.arange(SKY_ROWS)*CELL*1.)
    return np.clip(sample(sky, x-.5, y-.5), 0, 1)


def points_of_light(mask, least, apart):
    """Centre, light and colour of each small bright spot, brightest first."""
    extra = LIGHT-blur(median(LIGHT, 11), 1)[..., 0]
    masked = np.where(mask, extra, 0)
    order = np.argwhere(masked > least)
    order = order[np.argsort(-masked[order[:, 0], order[:, 1]])]
    taken, points = np.zeros((H, W), bool), []
    for y, x in order:
        if taken[y, x]:
            continue
        taken[max(0, y-apart):y+apart+1, max(0, x-apart):x+apart+1] = True
        top, left = max(0, y-2), max(0, x-2)
        spot = extra[top:y+3, left:x+3].clip(0)
        yy, xx = np.mgrid[top:top+spot.shape[0], left:left+spot.shape[1]]
        colour = PAINTING[max(0, y-1):y+2, max(0, x-1):x+2].mean((0, 1))
        points.append(((spot*xx).sum()/spot.sum()+.5, (spot*yy).sum()/spot.sum()+.5, spot.sum(), colour))
    return sorted(points, key=lambda p: -p[2])


def town_lights(owner, free):
    seen = free | (X > 150) & (Y < 775) & (X < 700)
    inhabited = (owner >= 6) & (owner != NAMES.index('lake')) & (Y > 560) & (Y < 772) & (X > 125) & (X < 700)
    wild = ('shore', 'bluff', 'crag', 'great', 'lap', 'forest', 'lake')
    lights = []
    for x, y, light, (r, _, b) in points_of_light(seen & inhabited, .045, 2):
        behind_pine = 190 < x < 262 and y > 655+abs(x-228)*2.2
        if NAMES[owner[int(y), int(x)]] in wild or x < 160 or behind_pine or r < b*1.05 and r < .4:
            continue
        lights.append([round(x, 1), round(y, 1), round(min(light, 9), 1), round(float(np.clip((r-b)/max(r, .01), 0, 1)), 1)])
    return sorted(lights, key=lambda l: -l[2])


def landmark_stars(clear):
    stars = []
    for x, y, light, (r, _, b) in points_of_light(clear & (Y < 500) & ~((Y > 440) & (X < 560)), .10, 3)[:260]:
        # The film draws the star that Sophia finds.
        if np.hypot(x-350, y-187) < 48:
            continue
        warmth = float(np.clip(.5+1.5*(r-b)/max(r, b), 0, 1))
        stars.append([round(x, 1), round(y, 1), round(light/9.3, 2), round(warmth, 1)])
    return stars


def compact(value):
    return json.dumps(value, separators=(',', ':'))


def write_module(tops, feet, towns, stars):
    def stations(line):
        known = np.where(line < 1000)[0]
        first = known[0]+known[0] % 2
        return int(STATIONS[first]), compact([round(float(v), 1) for v in line[first:known[-1]+1:2]])

    out = ['// Written by scripts/chart-voidbound-night.py from the painting ridge.webp.',
        '// Places are in its units, 1672 wide and 941 high, from the upper left.', '',
        '// The ranges from the farthest to the nearest. Each crest has a station',
        '// every 8 units, starting at FROM. TREES is the height of a tree there.', 'export const ranges = [']
    for i, r in enumerate(RANGES):
        start, line = stations(tops[i])
        row = f"  {{ name:'{r[0]}', trees:{r[1]:g}, from:{start}, crest:{line}"
        if len(r) > 3:
            inside = (STATIONS >= r[3][0][0]) & (STATIONS <= r[3][-1][0])
            start, line = stations(np.where(inside, feet[i], 3000))
            row += f",\n    foot:{{ from:{start}, line:{line} }}"
        out.append(row+' },')
    out += ['];', '']
    for name, rows, note in (
            ('townLights', towns, ['// Windows and street lamps: x, y, light, warmth.']),
            ('landmarks', stars, ['// The brightest stars, which give the sky its familiar places:', '// x, y, light, warmth.'])):
        out += [*note, f'export const {name} = [']
        out += ['  '+' '.join(compact(r)+',' for r in rows[i:i+6]) for i in range(0, len(rows), 6)]
        out += ['];', '']
    with open('js/voidbound/night-chart.mjs', 'w', encoding='utf-8') as file:
        file.write('\n'.join(out).rstrip()+'\n')


def main():
    free = outside(VALLEY_COVER)
    tops, feet, owner, depth = survey(free)
    land = graded_land(PAINTING)
    tables = slope_colours(land, owner, depth, free)
    skyline = np.interp(X[0], STATIONS, np.minimum.reduce(tops))[None]
    clear = outside(SKY_COVER) & (Y < skyline-3)
    chart = np.zeros((SKY_ROWS+8*((len(RANGES)+1)//2), SKY_COLUMNS, 3))
    chart[:SKY_ROWS] = sky_colours(clear)
    for i, table in enumerate(tables):
        row, column = SKY_ROWS+8*(i//2), COLUMNS*(i % 2)
        chart[row:row+8, column:column+COLUMNS] = table
    # A square root leaves enough steps for the darkest blue.
    pixels = np.round(255*np.sqrt(np.clip(chart, 0, 1))).astype('uint8')
    Image.fromarray(pixels).save(ART+'night.webp', lossless=True, method=6, exact=True)
    glow = glow_detail(outside(SKY_COVER) & (Y < skyline-1), chart[:SKY_ROWS])
    detail = fine_detail(valley_detail(land, tables, owner, depth, free), glow, skyline)
    detail = np.concatenate([detail, mist_body(land, owner, free)])
    Image.fromarray(np.round(255*detail).astype('uint8')).convert('RGB').save(ART+'mist.webp', quality=92, method=6)
    write_module(tops, feet, town_lights(owner, free), landmark_stars(clear))


if __name__ == '__main__':
    main()
