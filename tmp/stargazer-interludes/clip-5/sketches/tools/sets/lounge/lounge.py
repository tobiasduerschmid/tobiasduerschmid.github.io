"""The deep observation window and round galley table of the Stargazer."""
from math import sin, cos, pi
import numpy as np
from studio import cells, FORWARD, TAU
from lamp import TABLE

WINDOW = np.array([.62, 1.74, -1.78])


def finishes(stage):
    stage.material('Rubber', 0x17202b, rough=.74, metal=.08, grain=620)
    stage.material('Blue alloy', 0x425771, rough=.43, metal=.64, grain=450)
    stage.material('Satin brass', 0xc9975a, rough=.33, metal=.84, grain=630)
    stage.material('Clear steel', 0x9ba9be, rough=.29, metal=.86, grain=780)
    stage.material('Glass', 0x7bb1de, rough=.09, metal=.32, alpha=.12)
    stage.material('Laminated pane', 0x142333, rough=.07, metal=.6, alpha=.073)
    stage.material('Window glow', 0x69b3fe, rough=.29, light=.40)
    stage.material('Cabin amber', 0xffb364, rough=.3, light=1.25)
    stage.material('Cabin linen', 0x9f9b90, rough=.89, grain=580)
    stage.material('Table • enamel', 0x455060, rough=.31, metal=.22, grain=720)


def table(stage):
    stage.group("04 • Table")
    disk = np.array([.689, TABLE, .298])
    stage.turn('Round table', 'Table • enamel', disk, [
        (0, -.049), (.611, -.049), (.627, -.046), (.631, -.041),
        (.634, -.032), (.634, -.008), (.628, -.001), (.621, 0), (0, 0)], count=144)
    stage.turn('Bolted stanchion', 'Blue alloy', disk, [
        (.21, -TABLE), (.21, -.962), (.191, -.939), (.13, -.913), (.082, -.86),
        (.078, -.102), (.12, -.068), (.16, -.05), (.17, -.045)])
    stage.hoop('Trim', 'Clear steel', disk+[0, -.009, 0], .6325, .0033, count=144)
    stage.hoop('Insert', 'Satin brass', disk+[0, -.001, 0], .582, .0019, count=144)
    for i in range(24):
        t = i*TAU/24
        at = disk+[.611*cos(t), 0, .611*sin(t)]
        stage.turn('Inset fastener', 'Clear steel', at, [
            (.005, -.001), (.0049, .0004), (.0036, .0006), (.0028, .0003), (.001, .0002)], count=16)


def rounded(step, plane):
    # The x/y cross-section of every seal follows the same pressure window.
    radius = .205+step
    rows = []
    for i in range(4):
        a = i*pi/2
        x, y = .947*np.sign(cos(a+.5)), .411*np.sign(sin(a+.5))
        for t in np.linspace(a, a+pi/2, 25):
            rows.append(WINDOW+[x+radius*cos(t), y+radius*sin(t), plane])
    return np.array(rows)


def rim(stage, name, material, profile):
    strips = np.stack([rounded(step, z) for step, z in profile])
    return stage.mesh(name, material, strips, cells(len(strips), strips.shape[1])[:, ::-1])


def window(stage):
    stage.group("05 • Window")
    rim(stage, "Pressure frame", "Blue alloy", [
        (.116, -.095), (.1, -.19), (.08, -.198), (.045, -.175),
        (.006, -.03), (0, .008), (.006, .024), (.033, .064),
        (.059, .081), (.08, .086), (.174, .086), (.181, .075), (.19, -.068)])
    rim(stage, "Inner seal", "Rubber", [(.009, -.077), (-.007, -.064), (-.008, -.042), (.005, -.023)])
    rim(stage, "Polished reveal", "Clear steel", [(-.001, .002), (-.002, .007), (.001, .016), (.006, .022)])
    rim(stage, "Recess", "Rubber", [(.052, .078), (.053, .084), (.065, .088), (.091, .088), (.092, .085)])
    rim(stage, "Guide • blue", "Window glow", [(.083, .087), (.085, .090), (.088, .090), (.091, .087)])
    stage.bar("Laminated window", "Laminated pane", WINDOW+[0, 0, -.08], (2.34, 1.24, .014))
    stage.bar("Lamp shelf", "Blue alloy", WINDOW+[0, -.664, .176], (2.62, .072, .455), radius=.019)
    stage.bar("Lamp shelf • lip", "Clear steel", WINDOW+[0, -.655, .398], (2.6, .024, .022))
    stage.light("Blue window return", [-.41, 1.88, -.62], 0x6099eb, 8.8, .94, .48, aim=[0, 1.32, 0])


def seat(stage):
    stage.group("06 • Seat")
    stage.material('Seat • indigo fabric', 0x344761, rough=.89, grain=520)
    textile = 'Seat • indigo fabric'
    stage.bar("Backrest", textile, [-.047, .919, -.226], (.474, .72, .135), radius=.063)
    stage.bar("Neck support", textile, [-.071, 1.117, -.224], (.388, .226, .211), radius=.079)
    for i in range(8):
        stage.bar("Rib", textile, [-.05, .79+.057*i, -.154], (.485, .053, .036), radius=.016)
    for side in [-1, 1]:
        x = -.047+side*.214
        stage.bar("Upright", 'Blue alloy', [x, .799, -.226], (.051, .889, .151), radius=.025)


def wall(stage):
    stage.group("07 • Pressure hull")
    stage.bar("Cabin bulkhead", "Blue alloy", [-1.36, 1.7, -1.87], (1.464, 2.95, .25))
    stage.bar("Forward hull", "Blue alloy", [2.49, 1.7, -1.87], (1.24, 2.95, .25))
    stage.bar("Sill plating", "Blue alloy", [.57, .515, -1.87], (2.91, 1.08, .25))
    stage.bar("Lintel", "Blue alloy", [.57, 2.706, -1.87], (2.91, .54, .25))
    for i in range(5):
        center = np.array([-.827-.328*i, 1.645, -1.691])
        stage.bar("Access plate", "Rubber", center, (.32, 1.35, .076), radius=.031)
        stage.bar("Cover", "Blue alloy", center+[0, .002, .04], (.29, 1.32, .026), radius=.012)
        for row in range(5):
            stage.bar('Vent', 'Rubber', center+[0, .34+.04*row, .051], (.217, .024, .013))
        for side in [-1, 1]:
            stage.turn('Catch', 'Clear steel', center+[.12*side, -.598, .053],
                       [(.016, 0), (.015, .006), (.010, .008), (.005, .005)], axis=FORWARD, count=20)
    stage.light('Archive light', [.49, 1.73, .19], 0x94d6ff, 3.2, .35, .23, aim=[-.3, 1.26, -.8])


def handrail(stage):
    stage.group("08 • Rail")
    path = [[-.691, 1.20, -1.68], [-.691, 1.22, -1.62], [-.69, 1.24, -1.568],
            [-.687, 1.261, -1.544], [-.686, 1.317, -1.541], [-.685, 1.98, -1.541],
            [-.687, 2.00, -1.544], [-.69, 2.023, -1.568], [-.691, 2.034, -1.62], [-.691, 2.034, -1.685]]
    stage.tube('Seat • grab bar', 'Clear steel', path, .019, count=32)
    stage.tube('Rail • grip', 'Rubber', [path[4], path[5]], .022, count=32)
    for i in range(7):
        stage.hoop('Grip', 'Blue alloy', [-.6855, 1.375+i*.035, -1.541], .022, .0017, count=24)
    for y in [1.21, 2.038]:
        stage.turn('Anchor', 'Blue alloy', [-.691, y, -1.69], [
            (.046, 0), (.044, .024), (.03, .048), (.02, .078)], axis=FORWARD)
    stage.bar('Panel • switches', 'Rubber', [-.815, 1.676, -1.625], (.137, .48, .044))
    for j in range(7):
        for i in range(2):
            mat = 'Cabin amber' if i == 1 and j in [2, 3, 4, 6] else 'Blue alloy'
            stage.bar('Panel • status', mat, [-.852+.069*i, 1.51+.051*j, -1.59], (.021+.006*(j%3), .018, .035))
    stage.light('Status', [-.81, 1.712, -1.52], 0xffa25a, .13, .042, .022)


def background(stage):
    stage.group("09 • Outside")
    stage.material('Distant star', 0xffc476, rough=1, light=11)
    stage.material('Night • clear', 0xc7dbff, rough=1, light=.90)
    stage.material('Night • blue', 0x688cf1, rough=1, light=.46)
    stage.material('Night • warm', 0xf8cca3, rough=1, light=.75)
    stage.globe('Their star', 'Distant star', [2.14, 2.58, -9.25], .024, count=42)
    rand = np.random.default_rng(3516)
    for name, number in [('clear', 289), ('blue', 711), ('warm', 104)]:
        p = rand.uniform([-.47, -.27], [.59, .42], (number, 2))
        depth = rand.uniform(16, 40, (number, 1))
        radius = .00183*depth[:, None]*(.21+.79*rand.random((number, 1, 1))**3)
        sky = np.column_stack([p*depth, -depth])+[0, 1.39, .82]
        offsets = np.array([[1,0,0], [-1,0,0], [0,1,0], [0,-1,0], [0,0,1], [0,0,-1]])
        knots = np.array([[0,2,4], [2,1,4], [1,3,4], [3,0,4], [2,0,5], [1,2,5], [3,1,5], [0,3,5]])
        stars = stage.mesh("Sky • "+name, 'Night • '+name, sky[:, None]+offsets*radius,
                           (knots+np.arange(number)[:, None, None]*6).reshape(-1, 3))
        stars.visible_diffuse = False
        stars.visible_glossy = False
