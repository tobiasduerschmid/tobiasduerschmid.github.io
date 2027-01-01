"""Light and fittings inside the three bands of windows below the sail.

Work in metres in the tangent plane of each room. X runs towards the sail,
Y across the hull, Z out towards the viewer. The last operation wraps the
whole assembly onto the pressure hull, including the anchors of the ropes.
"""

from collections import defaultdict
import numpy as np
from mathutils.bvhtree import BVHTree
from atelier import Surface, geometry, place, unit, X, Y, Z
from surface import material, node

# Linear albedo, roughness and metalness. A fourth field is emitted power.
BRASS = ((.58, .275, .09), .26, .77)
RIM = ((.34, .52, .59), .23, .72)
BLUE = ((.012, .081, .134), .31, .39)
HONEY = ((1., .57, .19), .29, .08, 5.6)
MINT = ((.56, .97, .83), .29, .08, 3.9)
BARK = ((.049, .153, .143), .48, .11)
VENATION = ((.42, .606, .117), .34, .09)
LENS = ((.118, .645, .8), .19, .24, 2.2)
FRUIT = [((.88, .106, .019), .33, .07, .07), ((.34, .058, .062), .28, .14, .04),
         ((.914, .492, .062), .36, .06, .09)]
KELP = [((.098, .329, .16), .39, .09), ((.41, .63, .131), .41, .05),
        ((.024, .286, .09), .35, .04), ((.035, .419, .327), .31, .08)]
ROOM = 'Life aboard'
BACK = -4.39


def room_finish():
    """Native and web use the same two attributes, including the tint of the local lamps."""
    mat, shader = material(ROOM, (.23, .37, .31), Emission_Strength=8.)
    tree = mat.node_tree
    base = node(tree, 'VertexColor', (-555, 420))
    base.layer_name = 'enamel'
    lamps = node(tree, 'VertexColor', (-555, 45))
    lamps.layer_name = 'lamplight'
    square = node(tree, 'VectorMath', (-311, -157))
    square.operation = 'MULTIPLY'
    for a in [0, 1]:
        tree.links.new(lamps.outputs['Color'], square.inputs[a])
    tree.links.new(base.outputs['Color'], shader.inputs['Base Color'])
    tree.links.new(base.outputs['Alpha'], shader.inputs['Roughness'])
    tree.links.new(lamps.outputs['Alpha'], shader.inputs['Metallic'])
    tree.links.new(square.outputs[0], shader.inputs['Emission Color'])
    return mat


class Room:
    def __init__(self):
        self.parts = defaultdict(Surface)
        self.lights = []

    def __getitem__(self, finish):
        return self.parts[finish]

    def illuminate(self, at, finish, power):
        self.lights.append((np.array(at), power*np.asarray(finish[0])))

    def fit(self, group, name, wrap, mat):
        """Bake the fixed light inside each module. The moving sun and sky are still live."""
        positions, indices, enamel, lamps = [], [], [], []
        cursor = 0
        for finish, surface in self.parts.items():
            rgb, rough, metal = finish[:3]
            watt = finish[3] if len(finish) > 3 else 0.
            positions.extend(surface.points)
            indices.append(np.concatenate(surface.faces)+cursor)
            cursor += surface.count
            enamel.append(np.tile((*rgb, rough), (surface.count, 1)))
            lamps.append(np.tile((watt, watt, watt, metal), (surface.count, 1)))
        p, paint, light = map(np.concatenate, (positions, enamel, lamps))
        mesh = geometry(name, p, np.concatenate(indices))
        normals = np.empty(p.shape, dtype='f')
        mesh.vertices.foreach_get('normal', normals.ravel())
        # Fixed emitters share their shadows across the whole voyage. The
        # small ambient term accounts for bounce after the direct ray hits.
        tree = BVHTree.FromPolygons(p, np.concatenate(indices))
        for source, flux in self.lights:
            ray = source-p
            distance = np.linalg.norm(ray, axis=1)
            directions = unit(ray)
            cosine = np.abs(np.sum(normals*directions, axis=1))
            direct = np.fromiter((length <= .095 or tree.ray_cast(o, d, float(length)-.095)[0] is None
                                  for o, d, length in zip(p+.008*directions, directions, distance)),
                                 dtype=bool, count=len(p))
            falloff = (.074+(.142+.75*cosine)*direct)/(.39+distance**2)
            light[:, :3] += falloff[:, None]*flux
        # Rooms sit in the shadow of the gills, well outside the moving
        # shadow map. Admit the full sky on the uncovered outer lip only.
        light[:, :3] = np.sqrt(np.clip(light[:, :3]*paint[:, :3]/8., 0., 1.))
        paint[:, :3] *= np.interp(p[:, 2], [-1., -.31, .15], [.107, .22, 1.])[:, None]
        for channel, values in [('enamel', paint), ('lamplight', light)]:
            layer = mesh.color_attributes.new(name=channel, type='FLOAT_COLOR', domain='POINT')
            layer.data.foreach_set('color', values.astype('f').ravel())
        mesh.vertices.foreach_set('co', wrap(p).astype('f').ravel())
        mesh.materials.append(mat)
        mesh.update()
        return place(group, mesh)


def oval(t, half, power=.69):
    a = np.column_stack([np.cos(t), np.sin(t), 0.*t])
    return np.sign(a)*np.abs(a)**power*half


def rosette(room, rng, root, aim, size):
    """The edible leaves and red, plum and honey clusters of the feast."""
    axis = unit(aim)
    cross = unit(np.cross(axis, Z))
    lean = rng.uniform(-.35, .35)
    t = np.linspace(0., 1., 10)[:, None]
    for i in range(rng.integers(10, 17)):
        a = 2.4*i+lean
        spread = np.cos(a)*cross+np.sin(a)*Z
        flank = np.cross(spread, axis)
        width = rng.uniform(.071, .145)*size*np.sin(.015+3.11*t)**.69
        reach = rng.uniform(.66, 1.06)*size
        center = root+reach*(axis*(t-.23*t**3)+spread*(.11*t+rng.uniform(.33, .91)*t**1.52))
        edge = spread*width*(.49+.39*np.cos(12*t+lean))
        blade = np.stack([center-width*flank+edge, center, center+width*flank+edge], axis=1)
        room[KELP[rng.integers(4)]].grid(blade)
        if i % 3 == 0:
            room[VENATION].cord(center, size*.014*(1.05-t[:, 0]), sides=4, side=flank)
    if rng.random() < .28:
        return
    bud = root+size*(axis*rng.uniform(.49, .78)+Z*rng.uniform(.174, .41))
    room[BARK].cord([root, bud], size*.038, sides=6)
    room[VENATION].cord([root+.036*Z, bud+.036*Z], size*.013, sides=5)
    tint = rng.integers(3)
    for i in range(rng.integers(4, 9)):
        a = i*2.4+lean
        offset = (.127*np.cos(a)*cross+.136*np.sin(a)*axis+.03*i*Z)*size
        room[BARK].cord([bud, bud+offset], .013, sides=4, side=cross)
        room[FRUIT[(tint+(i//5))%3]].bead(bud+offset, size*rng.uniform(.058, .106), sides=9)


def planting(room, seed, plant, spacing, sizes):
    """Two paired growth lines. Light from both sides lets every plant
    reach in towards the empty water. The harvest is tended from behind."""
    rng = np.random.default_rng(seed)
    for direction in (-1, 1):
        def line(t, height):
            return np.array([3.58*t, direction*(height*(1.-t*t)+.712*t*t+.15*np.sin(5*t)*(1.-t*t)),
                             -1.785+.42*np.sin(3.8*t+.23)*direction])
        steps = np.linspace(-1., 1., 45)
        room[BARK].cord([line(t, 1.49) for t in steps], .117, side=Z)
        room[BRASS].cord([line(t, 1.49)+.106*Z for t in steps], .029, side=Z, sides=6)
        # A light guide runs along the return line, secured at the same two
        # elbows. Each lens turns in towards its matching cluster of leaves.
        lights = np.array([line(t, 1.74)-.82*Z for t in steps])
        room[BRASS].cord(lights, .077, side=Z, sides=7)
        for t in np.linspace(-.83, .83, 9):
            guide = line(t, 1.74)-.82*Z
            room[MINT].bead(guide, .104, axis=X, long=1.55, sides=10)
            room.illuminate(guide-direction*.174*Y+.19*Z, MINT, .52)
        for t in (-.77, .0, .77):
            stem = line(t, 1.49)
            room[BRASS].cord([stem, line(t, 1.74)-.82*Z], .046)
            room.illuminate(line(t, .14)+.38*Z, MINT, .58)
        # Alternate roots between a pair of lines at different depths.
        for i,t in enumerate(np.linspace(-.856, .856, spacing)):
            t += rng.uniform(-.029, .029)
            point = line(t, 1.49)
            if i%3 == 1:
                point = line(t, 1.74)-.82*Z
            room[BRASS].hoop(point, X, .127, .038, segments=14, sides=6)
            tilt = -.61*t+rng.uniform(-.41, .41)
            growth = sizes[direction]*(1.-.416*t*t)*rng.uniform(.7, 1.15)
            # Fruiting plants branch in depth. Cap their reach by the
            # available distance to the hull before growing the rosette.
            if plant is rosette:
                growth = min(growth, -.85*point[2])
            plant(room, rng, point, [tilt, -direction, .108], growth)


def greens(room):
    planting(room, 272631, rosette, 16, {-1:1.49, 1:1.7})


def blades(room, rng, root, aim, size):
    """Long ruffled ribbons with a pale conductive midrib and bladders."""
    t = np.linspace(.0, 1., 19)[:, None]
    for i in range(7):
        base = unit(aim+rng.uniform(-.42, .42)*X)
        reach = size*rng.uniform(.67, 1.24)
        phase = rng.uniform(0., 2*np.pi)
        turn = phase+1.97*t
        cross = np.cross(base, Z)*np.cos(turn)+Z*np.sin(turn)
        length = .167*np.sin(8*t+phase)+.135*np.cos(19*t+phase)
        wave = t*np.hstack((length, -.069*length, .238*np.sin(turn)))
        spine = root+reach*(base*t+wave)
        width = reach*rng.uniform(.046, .094)*np.sin(.02+3.1*t)**.59
        curl = .23*width*np.sin(34*t+phase)*np.cross(cross, base)
        leaf = np.stack([spine+width*cross+curl, spine, spine-width*cross+curl], axis=1)
        room[KELP[rng.integers(4)]].grid(leaf)
        room[VENATION].cord(spine, .015*reach*(1.04-t[:, 0]), sides=4, side=Z)
        if i%3 == 0:
            room[FRUIT[2]].bead(spine[5], reach*.043, axis=base, long=1.64, sides=9)


def kelp(room):
    planting(room, 22435, blades, 17, {-1:2.04, 1:1.43})
