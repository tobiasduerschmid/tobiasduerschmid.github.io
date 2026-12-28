"""The recording eye. Run from the repository root with Blender 5.3.

    blender -b --factory-startup --python-exit-code 1 -P scripts/voidbound-other-astronomers/recording_camera.py
"""
import sys
from math import cos, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pack import pack


class Surface:
    """Loft a row of sections. Design in camera metres, then give Blender its Z-up coordinates."""

    def __init__(self):
        self.positions, self.faces = [], []

    def loft(self, rings, closed=True):
        previous = None
        for ring in rings:
            base = len(self.positions)
            self.positions.extend((x, -z, y) for x, y, z in ring)
            if previous is not None:
                for i in range(len(ring) if closed else len(ring)-1):
                    j = (i+1) % len(ring)
                    self.faces.append((previous+i, previous+j, base+j, base+i))
            previous = base

    def turn(self, profile, sides=80, centre=(0, 0, 0), vertical=False):
        x, y, z = centre
        def section(radius, height, wave=0):
            for i in range(sides):
                angle = tau*i/sides
                radius_here = radius + wave*cos(12*angle - 8*height)
                a, b = radius_here*cos(angle), radius_here*sin(angle)
                yield (x+a, y+height, z-b) if vertical else (x+a, y+b, z+height)
        self.loft([list(section(*p)) for p in profile])

    def rim(self, radius, wire, height, **options):
        self.turn([(radius+wire*sin(t), height-wire*cos(t)) for t in (tau*i/8 for i in range(9))], **options)

    def rail(self, points, wire):
        # Cubic segments with the same tangent where the hand rail meets its grip.
        points = list(map(Vector, points))
        sections = []
        for i in range(17):
            t = i/16
            a, b, c, d = points
            p = a*(1-t)**3 + b*(3*t*(1-t)**2) + c*(3*(1-t)*t*t) + d*t**3
            axis = ((b-a)*(1-t)**2 + (c-b)*(2*(1-t)*t) + (d-c)*t*t).normalized()
            right = axis.cross(Vector((0, 0, 1))).normalized()
            up = axis.cross(right)
            sections.append([p + wire*(right*cos(tau*k/10)+up*sin(tau*k/10)) for k in range(10)])
        self.loft(sections)

    def object(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.positions, [], self.faces)
        mesh.update()
        for polygon in mesh.polygons:
            polygon.use_smooth = True
        mesh.set_sharp_from_angle(angle=.94)
        ob = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(ob)
        return ob


def objective():
    # The focus sleeve steps out of the shell. Its teeth and datum ring face the operator.
    black.turn([(.157,-.083),(.20,-.094),(.219,-.094),(.233,-.082),(.241,-.052),
                (.242,.042),(.273,.076),(.274,.145),(.10,.205)])
    brass.turn([(.176,-.085),(.182,-.099),(.189,-.101),(.198,-.10),(.204,-.092),(.205,-.086)])
    for r, wire, z in [(.224,.006,-.09),(.237,.005,-.070),(.243,.007,-.039),(.245,.004,.010),(.251,.006,.050)]:
        brass.rim(r, wire, z)
    lumens.rim(.213,.0038,-.095)
    for i in range(60):
        angle = tau*i/60
        radius = .241
        brass.turn([(.001,-.030),(.004,-.026),(.004,-.002),(.001,.003)],
                   6, (radius*cos(angle), radius*sin(angle), 0))
    # Front-coated dome, baffled throat and diaphragm. The entrance pupil is an actual opening.
    glass.turn([(.0001,-.143),(.038,-.141),(.075,-.135),(.112,-.124),(.15,-.106),(.181,-.083)], 96)
    black.turn([(.029,.078),(.044,.053),(.080,.028),(.085,-.04),(.17,-.058),(.18,-.098)])
    for k in range(9):
        angle = tau*k/9
        def fan(r, offset, z):
            return [(r*cos(angle+offset+tau*i/90), r*sin(angle+offset+tau*i/90), z) for i in range(11)]
        vanes.loft([fan(.074,0,-.054),fan(.107,.24,-.063),fan(.165,.43,-.070)], closed=False)
        brass.loft([[(r*cos(angle+s),r*sin(angle+s),z) for s in (offset,offset+.025)]
                    for r, offset, z in ((.074,0,-.055),(.107,.24,-.064),(.165,.43,-.071))], closed=False)
    brass.rim(.165,.004,-.070)
    lumens.rim(.151,.002,-.072)


def housing():
    shell.turn([(.234,-.008),(.259,-.005,.005),(.28,.019,.013),(.293,.082,.014),
                (.288,.151,.010),(.302,.211,.016),(.287,.284,.012),(.240,.322),(.001,.334)], 120)
    for r, z in [(.306,.081),(.299,.144),(.300,.259)]:
        brass.rim(r,.009,z)
    # Twelve swept gilt ribs echo the spiral relief on the living crew's instruments.
    for i in range(12):
        angle = tau*i/12
        sections = []
        for r, z in [(.261,-.006),(.289,.014),(.307,.075),(.300,.142),(.319,.213),(.301,.283),(.230,.325)]:
            sections.append([((r+h)*cos(angle+z*2/3+w),(r+h)*sin(angle+z*2/3+w),z)
                             for w,h in [(-.026,-.006),(-.014,.004),(.014,.004),(.026,-.006)]])
        brass.loft(sections, closed=False)
    centre = (-.186,.194,0)
    brass.turn([(.013,-.055),(.024,-.052),(.032,-.041),(.033,.045)],32,centre)
    tally.turn([(.001,-.067),(.012,-.065),(.019,-.059),(.021,-.051)],32,centre)


def handles(x_center, depth, radius):
    for side in (-1, 1):
        grip = dict(centre=(side*x_center,0,depth), sides=24, vertical=True)
        shell.turn([(.036,-.120),(.054,-.093),(.049,-.055),(radius,0),(.049,.055),(.054,.093),(.036,.120)], **grip)
        for level in (-.060,-.032,0,.032,.060):
            black.rim(.051,.0035,level,**grip)
        for sign in (-1,1):
            y = sign*.101
            brass.turn([(.018,y-.027),(.050,y-.019),(.060,y-.009),(.060,y+.009),(.050,y+.019),(.018,y+.027)], **grip)
            lumens.rim(.059,.003,y,**grip)
            def arc(start, tip):
                return [(side*x,sign*h,z) for x,h,z in [(.214,start,.090),(.375,tip,.104),(x_center,tip,depth),(x_center,.099,depth)]]
            brass.rail(arc(.140,.244),.021)
            shell.rail(arc(.089,.207),.019)
            brass.rail(arc(.068,.161),.006)


bpy.ops.wm.read_factory_settings(use_empty=True)
parts = {name: Surface() for name in ('shell', 'brass', 'black', 'vanes', 'glass', 'lumens', 'tally')}
shell, brass, black, vanes, glass, lumens, tally = parts.values()
objective()
housing()
# The runtime solves both hands from the same axes used to turn the handles.
handle = dict(x_center=.596, depth=.23, radius=.052)
handles(**handle)
pack('recording-camera', {name: surface.object(name) for name, surface in parts.items()}, about={'handle': handle})
