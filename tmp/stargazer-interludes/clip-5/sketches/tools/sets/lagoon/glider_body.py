"""Morphology of the channel glider. Metres at life size, rostrum toward -Z."""
from math import pi
import numpy as np
from scipy.interpolate import PchipInterpolator
from studio import cells, TAU

# Cross sections measured from the jaw to the caudal peduncle.
length = [-.502, -.497, -.477, -.441, -.391, -.302, -.21, -.128, -.012, .094, .188, .264, .31, .343]
width = [.001, .014, .024, .040, .054, .072, .077, .074, .063, .046, .027, .014, .011, .0003]
back = [.014, .021, .032, .049, .068, .096, .111, .115, .1, .076, .048, .022, .018, .004]
belly = [.012, .005, -.009, -.033, -.058, -.088, -.105, -.11, -.099, -.067, -.035, -.016, -.014, .001]
radius, crown, keel = [PchipInterpolator(length, line) for line in [width, back, belly]]


def flank(z, phi, side=1, layer=0):
    y = (crown(z)+keel(z))/2
    rise = (crown(z)-keel(z))/2
    c, s = np.cos(phi), np.sin(phi)
    x = side*(radius(z)+layer)*c*(1+.045*s-.058*s*s)
    return np.stack(np.broadcast_arrays(x, y+(rise+layer)*s, z), -1)


def hull(stage, coarse=False):
    rows, n = (31, 16) if coarse else (126, 72)
    z = np.linspace(length[0], length[-1], rows)[:, None]
    phi = np.linspace(0, TAU, n, endpoint=False)
    stage.mesh('Mantle', 'Nacre', flank(z, phi), cells(rows, n))


def scales(stage):
    # Shingles stop short of the operculum. Their axes follow the lateral line.
    rng = np.random.default_rng(53)
    count = 10
    angle = np.linspace(0, TAU, count, endpoint=False)
    across, along = np.sin(angle), np.cos(angle)
    rise = np.array([.004, .64, .93, 1.])[:, None]
    cell = cells(len(rise), count)
    for side in [-1, 1]:
        group = []
        for row in range(-10, 11):
            phi = row*.139
            near = -.243-.042*phi*phi+.019*phi
            for z in np.arange(near+.0075*(row % 2), .285-.04*phi*phi, .0156):
                lamella = .0119*rng.uniform(.97, 1.05)
                w = z+lamella*rise*along
                a = phi + (.093*across+.014*along*np.sin(phi))*rise
                layer = .00024+.00134*(1-rise**3)+.00062*rise*along
                group.append(flank(w, a, side, layer))
        tiles = np.asarray(group)
        faces = np.stack([cell+i*len(rise)*count for i in range(len(tiles))]).reshape(-1, 4)
        stage.mesh('Scales '+str(side), 'Nacre', tiles, faces[:, ::-1] if side > 0 else faces)


def head(stage):
    for side in [-1, 1]:
        a = np.linspace(-1.16, 1.03, 55)
        curve = -.268-.055*a*a+.024*a
        edge = flank(curve, a, side, .00038)
        stage.tube('Gill slit', 'Hematite', edge, .00019+.00093*np.sin(np.linspace(0, pi, len(edge))), count=8)
        outer = np.linspace(0, 1, 13)[:, None]
        border = np.cos(outer*pi*.48)*.0055*np.maximum(0, np.cos(a*1.37))+.0005
        plate = flank(curve-.0015-outer*.071, a, side, border)
        quads = cells(len(outer), len(a), False)
        stage.mesh('Operculum', 'Nacre', plate, quads[:, ::-1] if side>0 else quads)
        arc = flank(curve-.0031, a, side, border[0])
        stage.tube('Gilded edge', 'Aurum', arc, .00033+.00083*np.cos(a*1.4), count=7)
        for k in [.17, .35, .63]:
            t = np.linspace(0, 1, 28)
            z = -.374+.081*t
            line = flank(z, -k*(.28+1.13*t), side, .00089)
            stage.tube('Cheek', 'Aurum', line, .00077*np.sin(t*3.075+.02), count=6)
        run = np.linspace(0, 1, 32)
        jaw = flank(-.501+.077*run, -.041-.161*run-.038*np.sin(run*pi), side, .00038)
        stage.tube('Mouth', 'Hematite', jaw, .00034+.00118*(1-run**.61), count=8)
        stage.tube('Lip', 'Bronze', jaw+[0, -.0021, 0], .0021*(1-run**1.6)+.00018, count=9)
        stage.globe('Nares', 'Hematite', flank(-.451, .456, side), (.0018,.0015,.00265), count=14)
        x, y, z = flank(-.386, .311, side, .00078)
        axis = np.array([side*.966, .13, -.223])/1.00007
        centre = np.array([x, y, z])
        stage.turn('Orbital rim', 'Bronze', centre, [(.029, -.007),(.026,.001),(.024,.0035),(.021,.0025)], axis=axis, count=55)
        stage.turn('Eye', 'Hematite', centre, [(.024, -.004),(.021,.004),(.016,.0078),(.001,.008)], axis=axis, count=50)
        stage.turn('Iris', 'Aurum', centre, [(.019, .0057),(.0175, .0077),(.0115,.0094),(.010,.0095)], axis=axis, count=52)
        stage.turn('Pupil', 'Obsidian', centre, [(.0117, .00921),(.0098, .00991),(.0048, .0106),(.00001, .0107)], axis=axis)
        stage.turn('Cornea', 'Crystal', centre, [(.021,.00425),(.018,.0077),(.014,.0101),(.01,.0112),(.004,.0119),(.0001,.0121)], axis=axis)
        # A tiny reflective patch under the upper lid catches the light.
        stage.globe('Limbus', 'Pearl', centre + axis*.0113 + [0,.006,-.004], (.00145,.0021,.002), count=14)


def finishes(stage):
    stage.material('Nacre', 0x96abb4, metal=.52, rough=.26, grain=130)
    stage.material('Aurum', 0xe6b977, metal=.55, rough=.22)
    stage.material('Hematite', 0x152031, metal=.41, rough=.4)
    stage.material('Obsidian', 0x040817, rough=.1)
    stage.material('Crystal', 0x87aacc, rough=.08, alpha=.074)
    stage.material('Pearl', 0xfffbd9, light=2)
    stage.material('Bronze', 0xa46338, metal=.36, rough=.32)
    stage.material('Opal', 0x91cfce, metal=.15, rough=.32, alpha=.72)
    stage.material('Silk', 0xf09859, metal=.29, rough=.31, alpha=.98)
    stage.material('Ray', 0xffb964, metal=.43, rough=.27)
