"""Chart the folds of young Sophia's clothes for the film: heights and the
painter's light and dark, one place every pixel and a half of the painting.

Writes the tables of js/voidbound/hill-folds.mjs. Needs numpy, Pillow, node, git
and a C compiler. Run it from the repository root after changing a line of the
survey below or an outline in hill-coat-shape.mjs or hill-legs-shape.mjs:
  python3 scripts/voidbound-girl/fold-cloth.py [coat|leftLeg|rightLeg …]
It takes about ten seconds. On the machine it was written on it gives the same
letters again. Another compiler may round a few of them differently.

The painter lit the cloth from a lamp below on the right. His brightness tells
how each place tilts and his darkest creases how deep they go. On that ground
lies a thin sheet that is too long wherever cloth is pushed together. It comes
to rest once, and what comes out are the wrinkles.
"""
import sys

import numpy as np

from painting import blur, letter, outline, painting, polygon, smooth, write_tables
from sheet import noise, rest

CELL = .75      # of the sheet, in pixels of the painting
EVERY = 1.5     # one place of the tables
MARGIN = 24     # around a garment, so that its edges have something beside them
DEGREE = np.pi/180

# AT and SIZE: the part of the painting. LAMP_ENDS: height, and how far to the
# left the painter's lamp reaches there. LAMP: its direction in the picture, how
# much a place tilts for its brightness, how far folds along the light count,
# how deep dark creases go, and how much of that is trusted. DEEPER: how much
# deeper than read the folds are laid.
GARMENTS = {
    'coat': dict(outline=('hill-coat-shape.mjs', 'coatOutline'), at=(918, 302), size=(188, 262), deeper=1.7,
                 lamp_ends=[(330, 966), (352, 976), (380, 984), (415, 985), (450, 981), (472, 966), (498, 950), (520, 940), (560, 940)],
                 lamp=(.34, .94, .34, .22, 2.6, .02)),
    'leftLeg': dict(outline=('hill-legs-shape.mjs', 'leftLegOutline'), at=(930, 536), size=(96, 326), deeper=2.1,
                    lamp_ends=[(560, 1004), (640, 1004), (700, 1000), (790, 1000), (860, 1004)],
                    lamp=(.9, .42, .30, .25, 2.4, .02)),
    'rightLeg': dict(outline=('hill-legs-shape.mjs', 'rightLegOutline'), at=(1000, 536), size=(82, 328), deeper=2.1,
                     lamp_ends=[(540, 1024), (640, 1026), (700, 1036), (780, 1034), (860, 1034)],
                     lamp=(.9, .42, .30, .25, 2.4, .02)),
}
# Left of that border only the sky lights the cloth.
SKY = (.6, .3, .10, .6, 3.4, .10)
# The painted ponytail hangs before hood and right shoulder. Nothing is read there.
PONYTAIL = [(1044, 296), (1044.5, 322), (1045, 335), (1049, 346), (1055, 353), (1062, 353), (1065, 360), (1069, 364),
            (1075, 366), (1080, 370), (1083, 375), (1092, 376), (1125, 400), (1125, 296)]


def heights(bright, crease, light):
    """The surface whose tilt towards the light is BRIGHT and that sinks where CREASE is dark, for all wave lengths at once."""
    x, y, tilt, along, deep, trust = light
    length = np.hypot(x, y)
    x, y = x/length, y/length
    rows, cols = bright.shape
    wave_y, wave_x = 2*np.pi*np.fft.fftfreq(rows)[:, None], 2*np.pi*np.fft.fftfreq(cols)[None, :]
    towards, beside = 1j*(wave_x*x+wave_y*y), 1j*(-wave_x*y+wave_y*x)
    return np.real(np.fft.ifft2((np.conj(towards)*(-tilt)*np.fft.fft2(bright)+trust*deep*np.fft.fft2(crease))
                                / (np.abs(towards)**2+along*np.abs(beside)**2+trust+.0012)))


def read_painting(name, garment):
    """Heights of the painted folds, brightness against the surroundings, and what lies inside the garment."""
    (left, top), (width, height) = garment['at'], garment['size']
    left, top, width, height = left-MARGIN, top-MARGIN, width+2*MARGIN, height+2*MARGIN
    window = np.s_[top:top+height, left:left+width]
    inside, picture = outline(*garment['outline'])[window], painting()[window]
    light = picture[..., 0]*.55+picture[..., 1]*.3+picture[..., 2]*.15+1.5
    whole = np.clip(inside-.3, 0, 1)/.7
    known = whole*(1-polygon(PONYTAIL, (left, top), (height, width), 4)) if name == 'coat' else whole
    everywhere = np.ones_like(known)
    near, soft = blur(known, everywhere, 1.5), blur(known, everywhere, 3)

    def against(fine, wide):
        weight = np.maximum(known, 1e-6)
        ratio = np.log2(np.maximum(.01, blur(light, weight, fine))/np.maximum(.01, blur(light, weight, wide)))
        return np.where(near > .02, ratio, 0)

    bright = np.clip(2**np.clip(against(1.1, 15), -1.6, 1.5)-1, -.7, 1.3)
    crease = np.clip(against(.9, 5), -1.4, 1.2)
    ys, xs = np.mgrid[top:top+height, left:left+width]
    ends = np.array(garment['lamp_ends'], float)
    lamplit = 1/(1+np.exp(-(xs-np.interp(ys, ends[:, 0], ends[:, 1]))/3))
    folds = heights(bright*soft, crease*soft, garment['lamp'])*lamplit+heights(bright*soft, crease*soft, SKY)*(1-lamplit)
    return folds*np.clip(soft*1.4, 0, 1), against(1.0, 20)*np.clip(soft*1.5-.2, 0, 1), blur(whole, everywhere, 3)


def between(field, y, x):
    """FIELD between its places, for single numbers and for whole grids."""
    i, j = np.asarray(y).astype(int), np.asarray(x).astype(int)
    u, v = y-i, x-j
    return (field[i, j]*(1-v)+field[i, j+1]*v)*(1-u)+(field[i+1, j]*(1-v)+field[i+1, j+1]*v)*u


def bump(middle, wide, x):
    return np.exp(-((x-middle)/wide)**2)


class Pushes:
    """Where the cloth is pushed together: by which share it is too long, in which direction, and how far apart its folds lie."""

    def __init__(self, xs, ys):
        self.xs, self.ys, self.all = xs, ys, []

    def push(self, surplus, degrees, spacing):
        self.add(surplus, degrees*DEGREE, spacing)

    def add(self, surplus, angle, spacing):
        self.all.append((surplus, np.broadcast_to(angle, self.xs.shape), np.broadcast_to(spacing, self.xs.shape)))

    def fan(self, x, y, most, at, wide, spacing, wider, where=1.):
        """Folds that run out of one point, most of them AT a distance from it."""
        dx, dy = self.xs-x, self.ys-y
        far = np.hypot(dx, dy)
        self.add(most*bump(at, wide, far)*where, np.arctan2(dy, dx)+np.pi/2, spacing+wider*far)

    def together(self):
        # A push has a direction but no sign, so the doubled angles are added.
        total = sum(s for s, _, _ in self.all)+1e-6
        x, y = sum(s*np.cos(2*a) for s, a, _ in self.all), sum(s*np.sin(2*a) for s, a, _ in self.all)
        spacing = sum(s*w for s, _, w in self.all)/total
        return total, np.maximum(np.hypot(x, y), 0), .5*np.arctan2(y, x), np.clip(np.where(total > 1e-4, spacing, 14), 4.2, 24)


def push_coat(p):
    xs, ys = p.xs, p.ys
    patches = lambda step, seed, strength, least, most: least+strength*np.clip(noise(xs.shape, step, seed)*.5+.5, 0, most)
    arm_left = np.interp(ys, [330, 352, 380, 410, 436, 450, 472, 498, 520], [966, 975, 981, 984, 979, 979.6, 965, 949, 941])
    arm_right = np.interp(ys, [360, 390, 420, 445, 457, 480, 500], [1071, 1070.6, 1067.4, 1064, 1061, 1067, 1071])
    left = 1-smooth(-3, 1, xs-arm_left)
    left *= 1-smooth(500, 512, ys)
    right = smooth(-1, 3, xs-arm_right)*(1-smooth(486, 494, ys))
    back = (1-left)*(1-right)
    hood_ends = np.interp(xs, [960, 968, 975, 983, 991, 1000, 1008, 1016, 1025, 1035, 1044, 1051, 1057, 1061, 1064],
                          [332, 340, 348, 356, 364, 373, 380, 384.7, 386.6, 386.3, 384, 379.5, 372, 365, 356])
    hood_begins = np.interp(xs, [960, 975, 985, 1000, 1020, 1050], [331, 325, 322, 319.6, 318.6, 321])
    hood = 1-smooth(-2, 1, ys-hood_ends)
    hood *= smooth(0, 3, ys-hood_begins)
    left *= 1-hood
    right *= 1-hood
    back *= 1-hood
    # Left sleeve: long folds from the crook of the elbow and the armpit, small
    # ones in the bend, and the cloth that her hand in the pocket pushes up.
    p.fan(990, 436, .060, 30, 30, 13, .16, left)
    p.fan(976, 346, .045, 36, 34, 12, .14, left*(1-smooth(400, 425, ys)))
    p.fan(985, 440, .045, 13, 8, 6.5, .12, left)
    p.push(.010*left*(1-smooth(405, 430, ys)), 8, 20)
    p.push(.035*left*smooth(462, 480, ys), 105, 9)
    p.fan(1060, 451, .085, 24, 20, 10, .16, right)
    p.push(.016*right*(1-smooth(405, 428, ys)), -4, 11)
    p.push(.05*right*smooth(462, 476, ys), 100, 7.5)
    # The back hangs from the hood and is drawn towards the right pocket.
    p.push(.016*back*(1-smooth(440, 470, ys)), 22, 21)
    p.push(.022*back*smooth(455, 480, ys)*(1-smooth(520, 534, ys)), 122, 18)
    p.fan(1066, 458, .085, 19, 13, 7, .14, back*smooth(-60, -6, -(xs-1066)*0-20))
    # The elastic in the hem, tighter on her right.
    tight, uneven = .12+.88*smooth(985, 1040, xs), patches(22, 9, 1.1, .35, 1.4)
    p.push(.030*back*bump(520, 11, ys), 80, 14)
    p.push(.075*back*tight*uneven*bump(533, 7, ys), 4, 5.6+1.6*uneven)
    p.push(.045*back*tight*uneven*smooth(538.6, 540.6, ys), -3, 4.8+1.4*uneven)
    # The hood, and the tunnel of its cord.
    p.push(.018*hood, 112, 17)
    p.fan(1066, 350, .075, 22, 14, 7.5, .12, hood)
    p.push(.045*hood*bump(9.5, 3.4, ys-hood_begins)*(.5+np.clip(noise(xs.shape, 16, 12)*.6+.5, 0, 1.3)), 3, 5.6)
    # Below the elbow the full sleeve is a tube with creases, not a row of cushions.
    return 1-.5*left*smooth(405, 430, ys)


def push_leg(p, cuff, seat, knee, instep, drag):
    """SEAT, KNEE and INSTEP are fans, DRAG the slant of the long folds of thigh and calf."""
    xs, ys = p.xs, p.ys
    end = np.interp(xs, *cuff)
    cloth, boot = 1-smooth(-15, -11, ys-end), smooth(0, 3, ys-end)
    p.fan(*seat, .14, cloth)
    p.fan(*knee, .14, cloth)
    (thigh, calf, calf_at), over_boot = drag, instep
    p.push(.018*cloth*bump(618, 40, ys), thigh, 17)
    p.push(.016*cloth*bump(calf_at, 26, ys), calf, 14)
    p.fan(*over_boot, .12, cloth*smooth(752, 766, ys))
    return cloth, boot


def push_left_leg(p):
    cloth, boot = push_leg(p, ([974, 985, 995, 1006, 1020], [811, 811, 810, 807, 804]), (1012, 574, .085, 22, 18, 8.5),
                           (1010, 664, .10, 22, 18, 8), (1018, 781, .12, 18, 20, 7), (-22, 4, 725))
    p.push(.12*cloth*bump(781, 13, p.ys), 92, 10)
    # The thread of the side seam is shorter than the cloth.
    seam = np.interp(p.ys, [540, 582, 626, 668, 704, 740, 775], [948.6, 951, 955.2, 960.8, 965.6, 968, 972])
    p.push(.035*cloth*bump(seam, 4.5, p.xs)*(.3+np.clip(noise(p.xs.shape, 15, 3)*.7+.5, 0, 1.4)), 80, 6.5)
    p.push(.006*boot, 80, 6)
    return 1


def push_right_leg(p):
    cloth, boot = push_leg(p, ([1015, 1043, 1060], [807.4, 806.4, 807]), (1070, 566, .11, 20, 17, 7.5),
                           (1066, 672, .12, 22, 18, 7.5), (1062, 784, .12, 18, 20, 7), (20, -6, 728))
    p.push(.12*cloth*bump(781, 13, p.ys), 88, 10)
    p.push(.006*boot, 80, 6)
    return 1


SURVEY = {'coat': push_coat, 'leftLeg': push_left_leg, 'rightLeg': push_right_leg}


def through(values):
    """The coefficients of a cubic surface that runs exactly through VALUES, for one direction."""
    pole = np.sqrt(3)-2
    count, ahead, back = len(values), np.zeros_like(values), np.zeros_like(values)
    first, power = values[0].copy(), pole
    for k in range(1, min(count, 24)):
        first, power = first+power*values[k], power*pole
    ahead[0] = first
    for k in range(1, count):
        ahead[k] = values[k]+pole*ahead[k-1]
    back[-1] = (pole/(pole*pole-1))*(ahead[-1]+pole*ahead[-2])
    for k in range(count-2, -1, -1):
        back[k] = pole*(back[k+1]-ahead[k])
    return 6*back


def chart(name):
    garment = GARMENTS[name]
    folds, bright, inside = read_painting(name, garment)
    (left, top), (width, height) = garment['at'], garment['size']
    rows, cols = int(folds.shape[0]/CELL), int(folds.shape[1]/CELL)
    down, over = np.mgrid[0:rows, 0:cols]*CELL
    ys, xs = down+(top-MARGIN), over+(left-MARGIN)
    on_sheet = lambda field: between(field, np.clip(ys-(top-MARGIN), 0, field.shape[0]-1.001), np.clip(xs-(left-MARGIN), 0, field.shape[1]-1.001))

    pushes = Pushes(xs, ys)
    flatter = SURVEY[name](pushes)
    total, surplus, angle, spacing = pushes.together()
    within = np.clip(on_sheet(inside)*1.6, 0, 1)
    cloth = rest(on_sheet(folds)*garment['deeper']*flatter, surplus*within+.003, angle, spacing, CELL)
    # Small sharp creases, in patches, where the cloth is bent. A layer of its
    # own, or they would press the large folds flat.
    patch = np.clip(.25+noise(xs.shape, 30, 21)*.55+noise(xs.shape, 12, 22)*.25, 0, 1)
    creased = (.0005+.045*np.clip((total-.022)/.03, 0, 1)*(.35+.65*patch))*within
    astray = .55*noise(xs.shape, 18, 23)*(1-.6*np.clip(total/.06, 0, 1))
    cloth = cloth+.8*rest(0*cloth, creased, angle+astray, 4.6+1.6*np.clip(noise(xs.shape, 24, 24)*.5+.5, 0, 1), CELL,
                          rounds=1300, lift=.6, seed=31)
    # A stretched fold is steep on one side and runs out on the other. Every
    # crest leans over, away from the painter's lamp.
    towards_x, towards_y = np.cos(angle), np.sin(angle)
    away = np.where(towards_x*.34+towards_y*.94 > 0, 1., -1.)
    lean = 1.1*np.clip(total/.03, 0, 1)*np.clip(cloth-blur(cloth, np.ones_like(cloth), 9), -2, 2)
    cloth = between(cloth, np.clip(np.arange(rows)[:, None]-lean*away*towards_y/CELL, 0, rows-1.001),
                    np.clip(np.arange(cols)[None, :]-lean*away*towards_x/CELL, 0, cols-1.001))

    cloth = blur(cloth, np.ones_like(cloth), .55*EVERY/CELL*.6)
    j, i = np.mgrid[0:int(height/EVERY)+2, 0:int(width/EVERY)+2]
    height_at = between(cloth, (top+j*EVERY-(top-MARGIN))/CELL, (left+i*EVERY-(left-MARGIN))/CELL)
    bright_at = between(bright, top+j*EVERY-(top-MARGIN), left+i*EVERY-(left-MARGIN))
    height_at = through(through(height_at).T).T
    print(f'{name}: {i.shape[1]} x {i.shape[0]} places, heights from {cloth.min():.1f} to {cloth.max():.1f} pixels', file=sys.stderr)

    lines = []
    for heights_, brights in zip(height_at, bright_at):
        line = ''
        for h, b in zip(heights_, brights):
            step = int(np.clip(round((h+12)/24*4095), 0, 4095))
            line += letter(step >> 6)+letter(step & 63)+letter(round(31.5+31.5*b/1.2))
        lines.append(line)
    return garment['at'], EVERY, lines


if __name__ == '__main__':
    wanted = sys.argv[1:] or list(GARMENTS)
    if wanted != list(GARMENTS):
        for name in wanted:
            print(name, 'only looked at, nothing written', file=sys.stderr)
            chart(name)
    else:
        write_tables('hill-folds.mjs', 'folds', {name: chart(name) for name in wanted})
