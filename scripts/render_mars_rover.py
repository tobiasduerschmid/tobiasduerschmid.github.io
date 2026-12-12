#!/usr/bin/env python3
"""Bake the habitat's survey rover into both its SVG still and its native SVG animation.

The route is sampled from the canyon's graded road in world X, height, Z. The
camera is level, one unit above the plain, looking toward the sunrise.
All poses, wheel contacts and the gravel turnouts use this same camera.
"""
from dataclasses import dataclass
from bisect import bisect_right
from itertools import accumulate
from math import atan, cos, degrees, dist, hypot, pi, sin
from pathlib import Path

SCENES = Path(__file__).resolve().parents[1] / "assets/stakeholder-interviews/scenes"
# Centre of the twin tracks in the 1200 × 740 habitat painting, near to far.
# Stop short of the guide lamps at the greenhouse airlock.
HORIZON = 180
CENTRE = 784
FOCAL = 950
# Back-project onto the plain before calculating distance, steering or wheel rotation.
ROAD_PIXELS = [
    (933, 333.5), (931, 332.7), (926, 331), (916, 328), (899, 323),
    (889, 319), (884, 316), (883, 313), (886, 310.5), (892, 307.5),
    (898, 305), (900, 303), (899, 301), (895, 298.5), (887, 296),
    (870, 291.5), (857, 288.5), (846, 285.5), (844, 284), (845, 282.5),
    (850, 279.5), (851, 278), (849, 277), (839, 276), (831, 274.5),
    (829, 273), (831.5, 271.5), (833, 270),
]
ROAD = [((x - CENTRE) / (y - HORIZON), 0., FOCAL / (y - HORIZON)) for x, y in ROAD_PIXELS]
UNIT = .00455  # vehicle drawing units to canyon units
TRACK = 6.3
RADIUS = 2.75
PERIOD = 66
START = 55


def fmt(value, places=2):
    return "0" if abs(value) < .5 * 10**-places else f"{value:.{places}f}".rstrip("0").rstrip(".")


def turnaround(stop, approach):
    """A forward rolling teardrop on a graded pad, tangent to the main road at both ends."""
    x, y, z = stop
    dx, dz = x - approach[0], z - approach[2]
    length = hypot(dx, dz)
    fx, fz = dx / length, dz / length
    points = []
    for i in range(1, 33):
        t = pi * i / 32
        along = .154 * sin(t)
        across = .094 * sin(2 * t) * sin(t)
        points.append((x + fx * along + fz * across, y, z + fz * along - fx * across))
    return points


def project(x, y, z):
    return (CENTRE + FOCAL * x / z, HORIZON + FOCAL * (1 - y) / z)


@dataclass
class Pose:
    x: float
    y: float
    z: float
    fx: float
    fz: float
    grade: float

    def local(self, forward, height, side):
        """Project onto the local tangent plane of the lens, relative to the chassis origin."""
        dx = UNIT * (self.fx * forward + self.fz * side)
        dz = UNIT * (self.fz * forward - self.fx * side)
        dy = UNIT * (height + self.grade * forward)
        scale = FOCAL / self.z
        return (scale * (dx - self.x / self.z * dz), scale * (-dy - (1 - self.y) / self.z * dz))

    def facing_camera(self, forward, height, side):
        normal_x = forward * self.fx + side * self.fz
        normal_z = forward * self.fz - side * self.fx
        return -self.x * normal_x + (1 - self.y) * height - self.z * normal_z


def itinerary():
    far = turnaround(ROAD[-1], ROAD[-2])
    near = turnaround(ROAD[0], ROAD[1])
    points = ROAD + far + ROAD[-2::-1] + near
    # Slow before steering onto each pad and accelerate back onto the straight.
    seconds = []
    for i, (a, b) in enumerate(zip(points, points[1:])):
        on_pad = len(ROAD) - 1 <= i < len(ROAD) + len(far) - 1 or i >= len(points) - len(near) - 1
        near_stop = min(dist(a, ROAD[0]), dist(a, ROAD[-1]))
        speed = .050 if on_pad else .050 + .128 * min(near_stop / .45, 1)
        seconds.append(dist(a, b) / speed)
    times = list(accumulate(seconds, initial=0))
    poses = []
    for i, (x, y, z) in enumerate(points):
        a, b = points[(i - 1) % (len(points) - 1)], points[(i + 1) % (len(points) - 1)]
        dx, dz = b[0] - a[0], b[2] - a[2]
        length = hypot(dx, dz)
        poses.append(Pose(x, y, z, dx / length, dz / length, (b[1] - a[1]) / length))
    return [t / times[-1] for t in times], poses, (far, near)


TIMES, POSES, TURNS = itinerary()


def sample_keys(values, tolerance):
    """Keep the keys needed to preserve the projected outline at normal size and zoom."""
    def between(first, last):
        if last - first <= 1:
            return [first]
        error, index = 0, first
        for i in range(first + 1, last):
            t = (TIMES[i] - TIMES[first]) / (TIMES[last] - TIMES[first])
            delta = max(abs(v - (a + (b - a) * t)) for v, a, b in zip(values[i], values[first], values[last]))
            if delta > error:
                error, index = delta, i
        if error <= tolerance:
            return [first]
        return between(first, index) + between(index, last)
    return between(0, len(values) - 1) + [len(values) - 1]


class VectorPose:
    def __init__(self, moving):
        self.moving = moving
        self.start_segment = bisect_right(TIMES, START / PERIOD) - 1
        i = self.start_segment
        self.start_fraction = (START / PERIOD - TIMES[i]) / (TIMES[i + 1] - TIMES[i])
        if moving:
            self.poses = POSES
        else:
            a, b = POSES[i:i + 2]
            pose = Pose(**{key: self.at_start(value, getattr(b, key)) for key, value in vars(a).items()})
            length = hypot(pose.fx, pose.fz)
            pose.fx, pose.fz = pose.fx / length, pose.fz / length
            self.poses = [pose]

    def at_start(self, a, b):
        return a + self.start_fraction * (b - a)

    def attribute(self, name, values, tolerance=.08, transform=None):
        def string(row):
            return " ".join(fmt(x, 4 if transform == "scale" else 2) for x in row)
        value = string(values[0])
        attr = f'transform="{transform}({value})"' if transform else f'{name}="{value}"'
        if not self.moving or all(v == values[0] for v in values):
            return attr, ""
        keys = sample_keys(values, tolerance)
        attrs = f'values="{";".join(string(values[k]) for k in keys)}" keyTimes="{";".join(fmt(TIMES[k], 6) for k in keys)}"'
        tag = "animateTransform" if transform else "animate"
        kind = f' type="{transform}"' if transform else ""
        return attr, f'<{tag} attributeName="{name}"{kind} {attrs} dur="{PERIOD}s" begin="-{START}s" repeatCount="indefinite"/>'

    def transform(self, kind, values, drawing, tolerance=.05):
        attr, anim = self.attribute("transform", values, tolerance, kind)
        return f'<g {attr}>{anim}{drawing}</g>'

    def facing(self, normal, drawing):
        # A convex face is edge-on when it changes visibility.
        dots = [p.facing_camera(*normal) for p in self.poses]
        if min(dots) >= 0:
            return drawing
        if max(dots) <= 0:
            return ""
        transitions = [(0, dots[0] > 0)]
        for i, (a, b) in enumerate(zip(dots, dots[1:])):
            if (a > 0) != (b > 0):
                crossing = TIMES[i] + (TIMES[i + 1] - TIMES[i]) * a / (a - b)
                transitions.append((crossing, b > 0))
        transitions.append((1, dots[-1] > 0))
        values = ";".join("visible" if visible else "hidden" for _, visible in transitions)
        times = ";".join(fmt(t, 6) for t, _ in transitions)
        return f'<g visibility="{values.split(";")[0]}"><animate attributeName="visibility" calcMode="discrete" values="{values}" keyTimes="{times}" dur="{PERIOD}s" begin="-{START}s" repeatCount="indefinite"/>{drawing}</g>'

    def exposure(self, normal, drawing):
        """Shade a vertical face with the world-space sun as it turns through the light."""
        forward, side = normal
        values = []
        for p in self.poses:
            nx = p.fx * forward + p.fz * side
            nz = p.fz * forward - p.fx * side
            light = max(0, nx * .78 + nz * .62)
            values.append((.38 * (1 - light),))
        attr, anim = self.attribute("opacity", values, .025)
        return f'<g {attr}>{anim}{drawing}</g>'

    def polygon(self, points, paint):
        attr, anim = self.attribute("points", [tuple(v for pt in pts for v in pt) for pts in points])
        return f'<polygon {attr} {paint}>{anim}</polygon>'

    def panel(self, points, fill, normal=None):
        art = self.polygon([[p.local(*v) for v in points] for p in self.poses], f'fill="{fill}"')
        return self.facing(normal, art) if normal else art

    def plane(self, side, drawing):
        # An upright side plane projects to scale(a,k) × skewY(b/k).
        # This stays continuous even when the chassis is seen straight from the front.
        along = [p.local(1, 0, 0) for p in self.poses]
        heights = [FOCAL * UNIT / p.z for p in self.poses]
        shears = [(degrees(atan(b / k)),) for (_, b), k in zip(along, heights)]
        art = self.transform("skewY", shears, drawing, .2)
        art = self.transform("scale", [(a, k) for (a, _), k in zip(along, heights)], art, .004)
        return self.transform("translate", [p.local(0, 0, side) for p in self.poses], art, .045)


SIDE = """
  <path d="M-14-5.8V-12.5L-11.5-15.4H7.8L13.8-10.3V-6.1L9.8-5H-11Z" fill="#bcb4a6"/>
  <path d="M-14-9.1l27.8-.2v3.2L9.8-5H-11l-3-.8Z" fill="#74645e"/>
  <path d="M-12.8-12.3l2.1-2.1H-8v5.1h-4.8Z" fill="#3b4d53"/>
  <path d="M-6.5-14.3h6.3v7.4h-6.3Z" fill="#d5c4ab" stroke="#766d69" stroke-width=".42"/>
  <path d="M-5.9-13.6h4.9v3.2h-4.9Z" fill="#314b57"/>
  <path d="M2.2-14.4h5.5l4.8 4-2.6.4H2.2Z" fill="#283f4d"/>
  <path d="M2.9-13.8h4.6l1.8 1.4-6.4.7Z" fill="#7899a4"/>
  <path d="M-13-8.9h25.8v.8H-13Z" fill="#b56c41"/>
  <path d="M-12.2-6.2h23.6l-1.7.9h-21Z" fill="#464448"/>
  <path d="M-4.8-9h2" fill="none" stroke="#534b48" stroke-width=".6"/>
"""


def wheels(rig):
    # The tangent projection gives all six tires the same changing silhouette.
    # Only their axle centres differ. Keep tread width in a head-on view.
    silhouettes = []
    for p in rig.poses:
        along = p.local(RADIUS, 0, 0)
        up = p.local(0, RADIUS, 0)
        width = p.local(0, 0, .95)
        ring = []
        for j in range(12):
            nx, ny = cos(j * pi / 6), sin(j * pi / 6)
            a, b = nx * along[0] + ny * along[1], ny * up[1]
            h = max(hypot(a, b), 1e-7)
            edge = 1 if nx * width[0] + ny * width[1] >= 0 else -1
            ring.append(tuple((a * along[k] + b * up[k]) / h + edge * width[k] for k in (0, 1)))
        silhouettes.append(ring)
    tire = rig.polygon(silhouettes, 'id="rover-tire" fill="#353032"')
    tire_art = [f'<defs>{tire}</defs>']
    sides = []
    for side in (-1, 1):
        face = []
        for axle in (-10.4, 0, 10.4):
            centres = [p.local(axle, RADIUS, side * TRACK) for p in rig.poses]
            tire_art.append(rig.transform("translate", centres, '<use href="#rover-tire"/>', .035))
            face.append(f'<use href="#rover-hub" transform="translate({axle} -{RADIUS})"/>')
        sides.append(rig.facing((0, 0, side), rig.plane(side * (TRACK + .96), "".join(face))))
    return "".join(tire_art), "".join(sides)


def rover(rig):
    # Distance travelled determines wheel angle. A three-spoke hub looks identical every 120 degrees.
    travel = list(accumulate((dist((a.x, a.z), (b.x, b.z)) for a, b in zip(POSES, POSES[1:])), initial=0))
    angle = round(degrees(travel[-1] / (UNIT * RADIUS)) / 120) * 120
    rotations = [angle * d / travel[-1] for d in travel]
    i = rig.start_segment
    rotation = [(a,) for a in rotations] if rig.moving else [(rig.at_start(rotations[i], rotations[i + 1]),)]
    spokes = rig.transform("rotate", rotation, '<path d="M0-.5v-1M.43.25l.86.5m-1.72 0 .86-.5" stroke="#ccc1af" stroke-width=".4"/>', 4)
    hub = f'<defs><g id="rover-hub"><circle r="2.73" fill="#403b3d"/><circle r="1.7" fill="#807c7b"/><circle r="1.22" fill="#565558"/>{spokes}<circle r=".48" fill="#e8d5b1"/></g></defs>'
    shadow, contact = [], []
    for p in rig.poses:
        # The contact patch stays between the axles, even when the low sun
        # throws the long shadow almost parallel to the vehicle.
        contact.append([p.local(f, 0, w) for f, w in [(-11, -6), (11, -6), (11, 6), (-11, 6)]])
        # Low sun beyond the right-hand rim. Cast onto the local ground, separately from the turning body.
        corners = []
        for f, h, w in [(-14, 10, -6), (9, 14, -6), (13, 10, 6), (13, 0, 6), (-14, 0, 6), (-14, 0, -6)]:
            x, y = p.local(f, 0, w)
            drop = UNIT * h * 3.85
            corners.append((x + FOCAL / p.z * drop * (-.78 + .62 * p.x / p.z), y + FOCAL / p.z * drop * .62 * (1 - p.y) / p.z))
        shadow.append(corners)
    tires, hubs = wheels(rig)
    body = [rig.polygon(shadow, 'fill="#452128" opacity=".44"'),
            rig.polygon(contact, 'fill="#28181a" opacity=".76"'), tires]
    for side in (-1, 1):
        undercarriage = """
          <path d="m-12.8-6.5 25.6.1-1.3 3.1-2.8.6H-8.8l-3.5-.8Z" fill="#4b4644"/>
          <path d="m-10.4-2.75 5.1-2.6L0-2.75l5.5-2.15 4.9 2.15" stroke="#968674" stroke-width=".98" fill="none"/>
          <path d="M-5.1-5.2V-6.5m10.6 1.7v-1.6" stroke="#524d47" stroke-width="1.2"/>
        """
        body.append(rig.facing((0, 0, side), rig.plane(side * 5.48, undercarriage)))
    body.append(rig.panel([(-12, 6.2, -5.5), (-12, 6.2, 5.5), (-11, 3.2, 4.5), (-11, 3.2, -4.5)],
                          "#514b49", (-1, 0, 0)))
    body.append(rig.panel([(12.7, 6.2, -5.5), (12.7, 6.2, 5.5), (11, 3.7, 4.6), (11, 3.7, -4.6)],
                          "#585450", (1, 0, 0)))
    for side in (-1, 1):
        shade = rig.exposure((0, side), '<path d="M-14-5.8V-12.5L-11.5-15.4H7.8L13.8-10.3V-6.1L9.8-5H-11Z" fill="#394250"/>')
        body.append(rig.facing((0, 0, side), rig.plane(side * 5.95, SIDE + shade)))
    def cross(f, h, half=5.95):
        return [(f, h, -half), (f, h, half)]
    def cap(f0, h0, f1, h1, fill, normal, half=5.95):
        return rig.panel(cross(f0, h0, half) + cross(f1, h1, half)[::-1], fill, normal)
    body += [
        cap(-14, 5.8, -14, 12.5, "#a79c8d", (-1, 0, 0)),
        cap(-14, 12.5, -11.5, 15.4, "#d7c9ad", (-2.9, 2.5, 0)),
        cap(-11.5, 15.4, 7.8, 15.4, "#ebd9b5", (0, 1, 0)),
        cap(7.8, 15.4, 13.8, 10.3, "#a59883", (5.1, 6, 0)),
        cap(8.4, 14.93, 13.1, 10.93, "#344c57", (5.1, 6, 0), 5.15),
        cap(8.55, 14.82, 9.5, 14.01, "#80a4ac", (5.1, 6, 0), 4.99),
        cap(13.8, 10.3, 13.8, 6.1, "#b8a793", (1, 0, 0)),
        cap(13.82, 7.7, 13.82, 6.5, "#504b4b", (1, 0, 0), 4.8),
        cap(-14.04, 11.7, -14.04, 7.2, "#746e66", (-1, 0, 0), 3.25),
        cap(-14.08, 10.8, -14.08, 8.0, "#39494b", (-1, 0, 0), 2.38),
        cap(-14.12, 7.6, -14.12, 6.7, "#d28e59", (-1, 0, 0), 4.1),
        cap(-14.09, 12.1, -14.09, 11.65, "#e6cfac", (-1, 0, 0), 3.9),
        cap(-9.7, 15.49, -2.6, 15.49, "#6c7475", (0, 1, 0), 4.2),
        cap(-9.3, 15.52, -3, 15.52, "#536169", (0, 1, 0), 3.7),
        hubs,
        rig.plane(2.2, '<path d="M-7.4-15.6v-3.5" fill="none" stroke="#666163" stroke-width=".65"/><path d="M-9.2-19.6q1.5 1.5 3.6 0l-.5 1-1.9.4Z" fill="#e7d6b6"/>'),
    ]
    for side in (-1, 1):
        # Light clusters and twin quarter-panel rub rails give the pressure capsule a readable nose and tail.
        for f, level, color, facing in [(13.83, 9.6, "#fff0bf", 1), (-14.1, 8.3, "#c97951", -1)]:
            lo, hi = side * 3.65, side * 5.4
            points = [(f, level, lo), (f, level, hi), (f, level - .8, hi), (f, level - .8, lo)]
            body.append(rig.panel(points, color, (facing, 0, 0)))
    return hub + rig.transform("translate", [project(p.x, p.y, p.z) for p in rig.poses], "\n".join(body), .12)


def graded_turnouts():
    art = []
    for turn in TURNS:
        # Use the same swept centreline and track width as the vehicle, including the returning tangent.
        tracks = []
        for offset in (-.043, .043, -UNIT * TRACK, UNIT * TRACK):
            line = []
            points = [turn[-1]] + turn
            for i, (x, y, z) in enumerate(points):
                a, b = points[max(0, i - 1)], points[min(len(points) - 1, i + 1)]
                dx, dz = b[0] - a[0], b[2] - a[2]
                length = hypot(dx, dz)
                line.append(project(x + dz * offset / length, y, z - dx * offset / length))
            tracks.append(line)
        def path(points):
            return "M" + " ".join(f"{fmt(x)} {fmt(y)}" for x, y in points)
        art.append(f'<path d="{path(tracks[0]+tracks[1][::-1])}Z" fill="#b36a48" opacity=".25"/>')
        art.append(f'<path d="{path(tracks[2])}{path(tracks[3])}" fill="none" stroke="#ffc089" stroke-width=".46" opacity=".24"/>')
    return "\n".join(art)


def write_section(file, content):
    start = "<!-- BEGIN generated rover -->"
    end = "<!-- END generated rover -->"
    before, section = file.read_text().split(start)
    _, after = section.split(end)
    file.write_text(before + start + "\n" + content + "\n" + end + after)


if __name__ == "__main__":
    write_section(SCENES / "motion/mars-friends.svg", rover(VectorPose(True)))
    write_section(SCENES / "mars-friends.svg", graded_turnouts() + '\n<g id="parked-rover">\n' + rover(VectorPose(False)) + '\n</g>')
