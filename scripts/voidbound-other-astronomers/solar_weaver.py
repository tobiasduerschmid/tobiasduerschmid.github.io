"""Bake the solar weaver in the film's XYZ frame. Its eye looks along +Z.

    blender -b --factory-startup --python-exit-code 1 -P tools/models/solar_weaver.py

The limb pivots are 0.855 from the axis, 30 degrees above +X and every 60
degrees thereafter, at z=-0.035. Limbs and their spherical bearings move
separately. The model below is everything rigid, shared by the whole swarm.
"""
from math import cos, sin, sqrt, pi, tau
from pathlib import Path
import sys

import bpy
from mathutils.bvhtree import BVHTree
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from vessel_fit import Sector, folder

CERAMIC, IRON, BRASS, GLASS, CYAN, AMBER = range(6)
HIPS = [pi/6+k*pi/3 for k in range(6)]
# (Height, radius). The undercut waist carries the coolant lines.
CHASSIS = [(-.35,.03),(-.35,.29),(-.32,.36),(-.24,.46),(-.188,.53),
           (-.16,.55),(-.11,.51),(-.09,.50),(.01,.51),(.065,.54),
           (.13,.49),(.20,.41),(.25,.32),(.29,.24),(.29,.028)]


def polar(angle):
    """Right-handed frame for a radial part, +X out and +Y across."""
    c, s = cos(angle), sin(angle)
    return lambda r, w, z: (r*c-w*s, r*s+w*c, z)


def lathe(kit, material, profile, sides=40, frame=lambda x,y,z: (x,y,z)):
    """Turn a bottom-to-top succession of (radius, height) pairs about local Z."""
    around = [-tau*i/sides for i in range(sides)]
    kit.grid(material, [[frame(r*cos(a), r*sin(a), h) for a in around]
                        for r, h in profile], around=True)


def folded_plate(kit, material, sections):
    """Separate end faces leave a crease where the two faces of a blade meet."""
    kit.grid(material, sections, around=True)
    for rim in (sections[0], sections[-1][::-1]):
        base = len(kit.points)
        kit.points.extend(rim)
        kit.finishes.extend([material]*len(rim))
        kit.faces.append(tuple(range(base, base+len(rim))))


def chassis(kit):
    lathe(kit, IRON, [(r,z) for z,r in CHASSIS], 60)
    for z in [-.215, -.173, -.121, .005, .048]:
        r = kit.wall(z)
        lathe(kit, BRASS, [(r-.016,z-.014), (r+.01,z-.009),
                           (r+.01,z+.009), (r-.016,z+.014)], 48)
    # A stepped aft spindle for paying out mirror foil.
    lathe(kit, BRASS, [(.046,-.385),(.138,-.385),(.145,-.365),(.162,-.348)])
    lathe(kit, GLASS, [(.004,-.381),(.046,-.381),(.053,-.37)])
    lathe(kit, AMBER, [(.058,-.386),(.073,-.386)])
    for a in HIPS:
        p = polar(a)
        kit.tube(BRASS, [p(kit.wall(z), .06*sin(11*z), z)
                         for z in np.linspace(-.322,-.122,10)], .016)


def spool(kit):
    """The foil drum shows through a spiral grille on the underside."""
    lathe(kit, GLASS, [(.13,-.359),(.27,-.359),(.31,-.34)], 48)
    lathe(kit, BRASS, [(.271,-.359),(.278,-.372),(.29,-.373),(.31,-.345)], 48)
    lathe(kit, AMBER, [(.203,-.36),(.215,-.36)], 48)
    for i in range(24):
        p = polar(tau*i/24)
        kit.tube(BRASS if i%4==0 else IRON, [p(.135,0,-.367),p(.209,.018,-.374),
                                            p(.276,.075,-.364)], [.012,.018,.007], 5)
    for a in HIPS:
        p = polar(a)
        for s in (-1,1):
            kit.tube(CERAMIC, [p(.294,s*.065,-.353),p(.347,s*.093,-.326),
                                p(.415,s*.114,-.268),p(.476,s*.129,-.214)],
                     [.014,.04,.043,.019], 8)


def eye(kit):
    """Three concentric planes let the iris sit below a rolled, slotted rim."""
    lathe(kit, IRON, [(.266,.24),(.28,.263),(.266,.29),(.225,.321),
                      (.213,.337),(.194,.338),(.185,.32),(.182,.267)], 60)
    lathe(kit, BRASS, [(.252,.299),(.253,.31),(.245,.319),(.225,.32)], 60)
    lathe(kit, BRASS, [(.224,.317),(.212,.346),(.205,.351),(.197,.344),(.193,.33)], 60)
    lathe(kit, CYAN, [(.194,.332),(.18,.328),(.176,.321)], 48)
    lathe(kit, GLASS, [(.183,.305),(.161,.321),(.138,.333),(.116,.336),(.082,.343)], 48)
    lathe(kit, BRASS, [(.113,.335),(.105,.35),(.096,.355),(.090,.347)], 48)
    lathe(kit, CYAN, [(.093,.346),(.080,.361),(.058,.375),(.024,.384),(.002,.385)], 48)
    for a in np.arange(24)*tau/24:
        p = polar(a)
        kit.tube(IRON, [p(.254,-.003,.303),p(.234,.008,.325)], .008, sides=5)
        kit.tube(BRASS, [p(.171,-.006,.322),p(.145,.008,.335),p(.13,.015,.338)], .004, sides=4)


def socket(kit, angle):
    """A radial bearing between two side stays and an access hatch."""
    p = polar(angle)
    def axial(x, y, along):
        return p(along, x, y-.035)
    lathe(kit, IRON, [(.115,.36),(.152,.48),(.151,.58),(.115,.67),(.129,.72),
                      (.136,.79),(.13,.814),(.097,.818),(.084,.80),(.088,.74)], 18, axial)
    for r, height in [(.15,.56),(.13,.748),(.14,.794)]:
        lathe(kit, BRASS, [(r-.018,height-.02),(r+.007,height-.012),
                           (r+.007,height+.012),(r-.018,height+.02)], 18, axial)
    lathe(kit, CYAN, [(.137,.76),(.141,.774)], 18, axial)
    for side in [-1, 1]:
        kit.tube(BRASS, [p(.395,.19*side,-.154),p(.575,.159*side,-.145),
                         p(.68,.136*side,-.09),p(.754,.096*side,-.028)],
                 [.024,.020,.016,.019])
    def hatch(x,y,z):
        return p(.717+x, y, z)
    lathe(kit, IRON, [(.079,.026),(.081,.088),(.067,.114),(.033,.116)], 12, hatch)
    lathe(kit, BRASS, [(.06,.114),(.054,.124),(.042,.124),(.038,.116)], 12, hatch)
    lathe(kit, AMBER, [(.039,.113),(.025,.123),(.002,.126)], 10, hatch)


def shield(kit, angle):
    """Two nested scallops shelter each joint. The channels between them vent heat."""
    p = polar(angle)
    def leaf(t, u, lift=0):
        width = .075*(1-t)+.008+.157*sin(pi*t)**.78
        sweep = .074*sin(t*pi*1.34)
        height = .255-.157*t+.10*sin(pi*t)+.065*(1-u*u)*sin(pi*t)**.52
        return p(.265+.55*t, sweep+width*u, height+lift)

    # Broad folded lip with a dark underlayer visible from below.
    fold = [(-1,-.024),(-1,.0),(-.89,.008),(-.51,.006),(0,.01),
            (.51,.006),(.89,.008),(1,0),(1,-.024),(.45,-.036),(-.45,-.036)]
    times = np.linspace(0,1,16)
    folded_plate(kit, CERAMIC, [[leaf(t,u,z) for u,z in fold] for t in times])
    for sign in [-1, 1]:
        kit.tube(BRASS, [leaf(t,sign*.92,.008) for t in times], .008, sides=5)
        kit.tube(IRON, [leaf(t,sign*.67,.008) for t in times[1:-2]], .006, sides=4)
    # A raised backbone, narrow at its ends, holds the flush gill blades.
    def spine(t, u, z=0):
        return leaf(t, u*(.075+.28*sin(pi*t)), .013+z)
    kit.grid(GLASS, [[spine(t,u,.009*(1-u*u)) for u in (-1,-.6,0,.6,1)]
                     for t in times[1:-1]])
    for t in [.25,.32,.39,.46,.53,.60,.67]:
        kit.tube(BRASS, [spine(t+.023*u*u,u,.013-.008*u*u)
                         for u in (-1,-.6,0,.6,1)], .006, sides=5)
    kit.tube(AMBER, [spine(t,0,.012) for t in (.725,.77,.825)], [.005,.012,.005])
    # Each arm terminates in a split tooth beyond the bearing.
    for sign in (-1,1):
        kit.tube(IRON, [leaf(.68,sign*.83,-.027),leaf(.84,sign*.94,-.027),
                        p(.809,.061*sign,.087),p(.895,.043*sign,.061)],
                 [.036,.036,.025,.006])


def rotor(kit, angle):
    """A turbine in each interstice, with skewed blades around the hot spindle."""
    p = polar(angle)
    def mouth(x,y,z):
        return p(.612+x, y, z)
    lathe(kit, IRON, [(.10,-.24),(.147,-.18),(.152,-.13),(.154,.089),
                      (.14,.142),(.127,.158),(.113,.156),(.109,.096),(.003,.094)], 22, mouth)
    lathe(kit, BRASS, [(.149,.12),(.145,.145),(.132,.161),(.121,.161),(.116,.154)], 22, mouth)
    lathe(kit, AMBER, [(.114,.12),(.105,.113)], 22, mouth)
    lathe(kit, BRASS, [(.048,.09),(.047,.122),(.032,.139),(.02,.14)], 14, mouth)
    lathe(kit, CYAN, [(.023,.137),(.015,.143),(.002,.145)], 12, mouth)
    for a in np.arange(12)*tau/12:
        kit.grid(BRASS, [[mouth(r*cos(a+t+d),r*sin(a+t+d),z) for d,z in
                         [(0,.102),(.08,.121),(.16,.122),(.22,.106)]]
                         for r,t in [(.044,0),(.07,.23),(.11,.32)]])
    lathe(kit, BRASS, [(.071,-.261),(.117,-.252),(.14,-.191)], 18, mouth)
    lathe(kit, AMBER, [(.004,-.247),(.09,-.246)], 16, mouth)


def radiator(kit, side):
    """The fan sweeps aft like a swimmer's wing. Each spar has its own heat pipe."""
    for vane in range(4):
        def foil(t, u, lift=0):
            x = .565 + (.86-.115*vane)*t
            y = .16-.095*vane + .12*sin(pi*t)-(.36+.088*vane)*t*t
            z = -.125-.018*vane+.15*t*t-.045*sin(t*pi)
            half = .006+.061*(1-t)**.6+.047*sin(pi*t)
            return side*x, y+side*u*half, z+lift+.024*(1-u*u)
        times = np.linspace(0,1,15)
        wrap = [(-1,0),(-.85,.005),(0,.01),(.85,.005),(1,0),(0,-.03)]
        folded_plate(kit, CERAMIC if vane==0 else IRON,
                     [[foil(t,u,z) for u,z in wrap] for t in times])
        kit.tube(BRASS, [foil(t,side,.004) for t in times], np.linspace(.018,.003,len(times)), 5)
        kit.tube(CYAN, [foil(t,0,.011) for t in times[3:-1]], .005, sides=4)
        for t in [.36,.46,.56,.66,.76,.86]:
            kit.tube(GLASS, [foil(t+.021*u,u,.009) for u in (-.84,0,.84)], .006, sides=4)


def weaver():
    kit = Sector(CHASSIS)
    chassis(kit)
    spool(kit)
    eye(kit)
    for a in HIPS:
        socket(kit, a)
        shield(kit, a)
        rotor(kit, a-pi/6)
    for side in (-1,1):
        radiator(kit, side)
    return kit


def openness(mesh):
    """Cosine-weighted visibility of the sky over a short distance in body units."""
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices],
                               [t.vertices for t in mesh.loop_triangles], all_triangles=True)
    rays = [(cos(i*2.4)*sqrt(1-z*z), sin(i*2.4)*sqrt(1-z*z), z)
            for i in range(48) for z in [(i+.5)/24-1]]
    for v in mesh.vertices:
        n = v.normal
        origin = v.co+.0004*n
        blocked = sum(n.dot(d) for d in rays if n.dot(d)>0 and
                      tree.ray_cast(origin, d, .225)[0] is not None)
        yield round(255*max(.18,1-blocked/12))


def bake(kit):
    """SOA layout for Three.js. Two counts precede positions, normals, slots, AO and indices."""
    mesh = bpy.data.meshes.new('Solar weaver')
    mesh.from_pydata(kit.points, [], kit.faces)
    assert not mesh.validate()
    mesh.update()
    mesh.calc_loop_triangles()
    points = np.asarray(kit.points, '<f4')
    normals = np.array([tuple(v.normal) for v in mesh.vertices], '<f4')
    indices = np.array([tuple(t.vertices) for t in mesh.loop_triangles], '<u2')
    print('Solar weaver', len(points), 'vertices',len(indices),'triangles')
    assert len(points) == len(kit.finishes) < 65536 and len(indices) <= 50000
    assert np.isfinite(points).all() and np.min(np.linalg.norm(normals,axis=1)) > .99
    header = np.array([len(points), indices.size], '<u4')
    blocks = [header, points, normals, np.asarray(kit.finishes,'u1'),
              np.fromiter(openness(mesh), 'u1'), indices]
    (folder/'solar-weaver.bin').write_bytes(b''.join(b.tobytes() for b in blocks))


if __name__ == '__main__':
    bake(weaver())
