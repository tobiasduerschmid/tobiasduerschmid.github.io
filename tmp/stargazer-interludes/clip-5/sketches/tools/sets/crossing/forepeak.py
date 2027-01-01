"""Open the lower three rows of the forepeak between the existing spines."""

import numpy as np
from mathutils import Matrix
from atelier import X, Z, place, ring, section
from starship_plan import NAVE, NOSE, wall
from cabins import BACK, BLUE, BRASS, HONEY, LENS, MINT, RIM, Room, greens, kelp, oval, room_finish
from hatches import doorway
from pastimes import harp, infirmary, light_garden, nursery, feast

STEP = 2*np.pi/12
# Opposite banks keep the loaded ship balanced about the tow point.
# Three longitudinal spines separate each bank from the next.
BANKS = ((10, 4), (11, 5), (0, 6))
GALLERIES = {k for pair in BANKS for k in pair}


def twist(z):
    t = z/NOSE
    return .195*t**3+.018*np.sin(z*.117)*t


def skin(vertices, station):
    # Coordinates along a window are arc lengths at the radius of the nave.
    # Keeping the angle constant with depth lets walls taper towards the core.
    x, across, depth = vertices.T
    z = x+station
    return ring(wall(z)+depth, z, twist(z)-across/NAVE)


def rim(room, half, height, profile_power):
    """An oval with an everted lip and the two pointed arches of the old window."""
    t = np.linspace(0., 2*np.pi, 97)
    boundary = oval(t, (half, height, 0.), profile_power)
    profile = [(.96, .96, -.043), (.968, .965, .21), (1., 1., .35),
               (1.012, 1.023, .416), (1.037, 1.056, .39)]
    outer = oval(t, (half+.375, 2.52, 0.), .65)+.222*Z
    lip = [boundary*[sx, sy, 1]+z*Z for sx, sy, z in profile]
    room[BLUE].grid(np.stack([*lip, outer]))
    room[BRASS].cord(lip[2], .065, side=Z)
    room[RIM].cord(lip[-1], .029, side=Z, sides=6)
    # Tether every lamp to a metal rib, outside the pressure glass.
    for i in range(0, len(t)-1, 4):
        room[BRASS].cord([outer[i], lip[-1][i]], .024, side=Z, sides=6)
        room[BRASS].bead(lip[2][i], .091, sides=10)
        if i % 12 == 0:
            room[LENS].bead(lip[2][i]+.064*Z, .056, sides=10)
    for side in (-1, 1):
        a = np.linspace(-1., 1., 37)
        foot = lip[2][7]
        branch = np.stack([side*(half-.483+(foot[0]-half+.483)*a*a), a*foot[1], .273+.078*a*a], axis=1)
        room[BRASS].cord(branch, .044, side=Z)
        room[BRASS].cord([branch[18], lip[2][0 if side > 0 else 48]], .039, side=Z)
    return boundary


def lined_wall(room, boundary, crop, tint, lamp, title):
    # The dark returns stop short of the side arches. Those two gaps lead
    # from the gallery to the shared water channel down the spine.
    back = BACK
    rim_scale = 1.103  # Leave a gap between the adjacent rolled edges.
    for start in (0, 48):
        shoulder = 11 if crop else 14
        arch = boundary[start+shoulder:start+49-shoulder]
        room[BLUE].grid(np.stack([arch*(.95+.158*u)+back*u*Z for u in np.linspace(.0, 1., 17)]))
        for end in (0, -1):
            room[BRASS].cord([arch[end]*.95, arch[end]*1.108+back*Z], .092)
        for r in (.4, .85):
            room[RIM].cord(arch*(.95+.158*r)+back*r*Z, .034, side=Z)
    if crop:
        # The vines attach to these yokes. Behind each one is a clear way
        # in from the central channel to tend and harvest the rosettes.
        for sign in (-1, 1):
            for i in (-1, 1):
                anchor = boundary[6]*[sign, i, 1]
                path = [anchor*.96, [sign*3.58, i*.712, -.76], [sign*3.58, i*.712, -3.14],
                        [sign*3.18, i*1.46, back+.041]]
                room[BRASS].cord(path, .077, side=X)
    # A softly glowing inner shell with the repeating arches of the reef.
    silk = (tint, .49, .09, .069)
    edge = boundary*rim_scale+back*Z
    doorway(room, edge, silk, title)
    room.illuminate([0., .0, back-1.77], lamp, 4.)
    room[BRASS].cord(edge, .139, side=Z)
    for i in (-1, 1):
        start = i*boundary[0, 0]*.74
        for side in (-1, 1):
            a = np.linspace(0., 1., 22)
            left = start+side*.67
            bottom, top = np.interp(np.abs([left, start]), boundary[24::-1, 0]*rim_scale, boundary[24::-1, 1]*rim_scale)
            rib = np.column_stack([start+side*.67*(1.-a**4), (bottom+top)*a-bottom, 0*a+back+.024])
            room[BRASS].cord(rib, .04, side=Z, sides=6)
        room[BLUE].bead([start, 1.22, back+.046], .162, axis=Z, long=.624)
        room[BRASS].hoop([start, 1.22, back+.043], Z, .161, .028)
        room[lamp].bead([start, 1.22, back+.15], .054, sides=8)
    for y in (-1., 1.):
        room.illuminate([0., y*.86, -2.67], lamp, .76)
        room.illuminate([2.7*y, .0, -2.15], lamp, .73)


def cabin_frame(station):
    # A swimmer works in metres about the centre of the water, with +Z
    # looking out. Export this same rigid frame for every size of hull.
    angle = twist(station)
    normal = ring(1., 0., angle)
    basis = Matrix([Z, np.cross(normal, Z), normal]).transposed().to_4x4()
    return Matrix.Translation(ring(wall(station)-2.07, station, angle)) @ basis


def bays():
    yield 78., [
        ('Glass strings', harp, (.36, .135, .243), HONEY, .81),
        ('Ball court', None, (.915, .414, .124), HONEY, .916),
        ('Little shoal', nursery, (.114, .227, .414), MINT, .95)]
    yield 86.5, [
        ('Light weaving', light_garden, (.071, .059, .23), LENS, 1.075),
        ('Healing current', infirmary, (.16, .535, .592), MINT, .762),
        ('Shared harvest', feast, (.62, .257, .103), HONEY, 1.08)]
    yield 95.5, [
        ('Orchard', greens, (.031, .276, .36), MINT, .916),
        ('Kelp garden', kelp, (.054, .182, .195), MINT, .864),
        ('Gallery', None, None, None, .916)]


def habitation():
    """Fitted windows and a clear passage to the long swimming chamber."""
    group = section('04b   /   Life below the sail')
    mat = room_finish()
    for station, decks in bays():
        basis = cabin_frame(station)
        for locations, (title, dress, tint, lamp, power) in zip(BANKS, decks, strict=True):
            room = Room()
            boundary = rim(room, 3.38 if station == 78. else 3.93, 2.129, power)
            if tint:
                lined_wall(room, boundary, dress in (greens, kelp), tint, lamp, title)
            strings = dress(room) if dress else None
            first = room.fit(group, title, lambda p: skin(p, station), mat)
            first.data.transform(basis.inverted())
            if strings is not None:
                # Pluck the actual wrapped endpoints in the same frame as
                # the player, independent of decimation on either mesh.
                local = np.asarray(basis.inverted())
                endpoints = skin(strings, station) @ local[:3, :3].T + local[:3, 3]
                first.data['filaments'] = endpoints.ravel().tolist()
            for index, k in enumerate(locations):
                ob = first if not index else place(group, first.data, title)
                ob.matrix_world = Matrix.Rotation((k+.5)*STEP, 4, 'Z') @ basis
                yield ob
