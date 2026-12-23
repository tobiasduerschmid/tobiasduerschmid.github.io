#!/usr/bin/env python3
"""Bake the habitat's survey rover into both its SVG still and its native SVG animation.

The route is sampled from the canyon's graded road in world X, height, Z. The
camera is level, one unit above the plain, looking toward the sunrise.
All poses, wheel contacts and the gravel turnouts use this same camera.
"""
from dataclasses import dataclass
from itertools import accumulate
from math import atan, atan2, degrees, dist, hypot, pi, sqrt
from pathlib import Path

SCENES = Path(__file__).resolve().parents[1] / "assets/stakeholder-interviews/scenes"
# Trace the two ruts in the 1200 × 740 painting. The two passing loops branch
# from the same lane. Stay clear of the guide lamps and the window mullion.
HORIZON = 180
CENTRE = 784
FOCAL = 950
SUN_X = 1082
SUN_RIGHT = (SUN_X - CENTRE) / hypot(FOCAL, SUN_X - CENTRE)
SUN_FORWARD = FOCAL / hypot(FOCAL, SUN_X - CENTRE)
CRUISE = .174
ROAD_PIXELS = [
    (909, 325.5), (898, 322.4), (890.5, 319.5), (884, 316.6),
    (882.6, 313.1), (885.5, 310.4), (893, 307.3), (899.5, 305),
    (901.5, 302.4), (898.2, 300.1), (891, 296.8), (882, 294.2),
    (868.4, 291), (855.7, 288.1), (846, 285.7), (842.6, 283.7),
    (844.5, 282), (849.7, 279.8), (852.3, 278.4), (850.4, 277),
    (839.4, 276.1), (829, 275.1), (826.4, 273.6), (829.2, 272.2), (833.6, 271.2),
]
HABITAT_LOOP = [
    (918.3, 328.1), (928, 330.4), (936.3, 332.1), (941, 333.65),
    (943.4, 335.43), (938.7, 336.96), (928.7, 337.6), (917.4, 337.08),
    (909.3, 335.63), (907.5, 333.82), (908.5, 332.1), (913, 329.1),
]
RIDGE_LOOP = [
    (836.4, 269.6), (841, 268.8), (842.4, 268.13), (839.9, 267.51),
    (833.9, 267.13), (826.9, 267.13), (821.4, 267.51), (819.5, 268.13),
    (822, 269.1), (828.7, 269.8),
]
UNIT = .00425  # vehicle drawing units to canyon units
TRACK = 6.3    # centreline to tire centre
RADIUS = 2.75
AXLES = (-10.4, 0, 10.4)


def fmt(value, places=2):
    return "0" if abs(value) < .5 * 10**-places else f"{value:.{places}f}".rstrip("0").rstrip(".")


def project(x, y, z):
    return (CENTRE + FOCAL * x / z, HORIZON + FOCAL * (1 - y) / z)


@dataclass
class Pose:
    x: float
    y: float
    z: float
    fx: float
    fz: float
    curvature: float
    speed: float = 0.

    def local(self, forward, height, side):
        """Project onto the local tangent plane of the lens, relative to the chassis origin."""
        dx = UNIT * (self.fx * forward + self.fz * side)
        dz = UNIT * (self.fz * forward - self.fx * side)
        dy = UNIT * height
        scale = FOCAL / self.z
        return (scale * (dx - self.x / self.z * dz), scale * (-dy - (1 - self.y) / self.z * dz))

    def facing_camera(self, forward, height, side):
        normal_x = forward * self.fx + side * self.fz
        normal_z = forward * self.fz - side * self.fx
        return -self.x * normal_x + (1 - self.y) * height - self.z * normal_z

    def end_visibility(self, end):
        """Foreshortening of the front (+1) or rear (-1) face."""
        return max(0, self.facing_camera(end, 0, 0) / hypot(self.x, self.z))


def road_pose(a, b, c, d, t):
    """Uniform cubic B-spline and its first two derivatives, on the ground plane."""
    def component(p, q, r, s):
        # Polynomial coefficients for one span between adjacent knots.
        linear = (r - p) / 2
        quadratic = (p - 2*q + r) / 2
        cubic = (s - 3*r + 3*q - p) / 6
        position = (p + 4*q + r) / 6 + t * (linear + t * (quadratic + t * cubic))
        return position, linear + t * (2*quadratic + 3*t*cubic), 2*quadratic + 6*t*cubic

    (x, dx, ddx), (z, dz, ddz) = [component(*axis) for axis in zip(a, b, c, d)]
    length = hypot(dx, dz)
    return Pose(x, 0, z, dx / length, dz / length, (dz*ddx - dx*ddz) / length**3)


def itinerary():
    # Start on the inbound bend. Wrap the controls so the seam has the same
    # position, heading and curvature on both sides, including in the still.
    inbound = ROAD_PIXELS[::-1]
    controls = inbound[-3:] + HABITAT_LOOP + ROAD_PIXELS + RIDGE_LOOP + inbound[:-3]
    road = [((u - CENTRE) / (v - HORIZON), FOCAL / (v - HORIZON)) for u, v in controls]
    wrapped = road[-1:] + road + road[:2]
    steps = 8
    poses = [road_pose(*wrapped[i:i+4], j / steps) for i in range(len(road)) for j in range(steps)]
    lengths = [dist((a.x, a.z), (b.x, b.z)) for a, b in zip(poses, poses[1:] + poses[:1])]

    # Limit yaw to about 30 degrees/s. Propagate the available acceleration
    # from the tightest bend in both directions so braking precedes steering.
    yaw_limit, acceleration = .52, .043
    for p in poses:
        p.speed = CRUISE / hypot(1, CRUISE * p.curvature / yaw_limit)
    slowest = min(range(len(poses)), key=lambda i: poses[i].speed)
    for direction in (1, -1):
        for step in range(len(poses)):
            i = (slowest + direction * step) % len(poses)
            j = (i + direction) % len(poses)
            distance = lengths[i if direction == 1 else j]
            poses[j].speed = min(poses[j].speed, sqrt(poses[i].speed**2 + 2*acceleration*distance))
    poses.append(poses[0])
    seconds = [2*d / (a.speed + b.speed) for d, a, b in zip(lengths, poses, poses[1:])]
    times = list(accumulate(seconds, initial=0))
    return [t / times[-1] for t in times], poses, round(times[-1], 2)


TIMES, POSES, PERIOD = itinerary()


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
        self.poses = POSES if moving else POSES[:1]

    def attribute(self, name, values, tolerance=.08, transform=None, lag=0):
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
        start = lag - PERIOD if lag else 0
        return attr, f'<{tag} attributeName="{name}"{kind} {attrs} dur="{PERIOD}s" begin="{fmt(start)}s" repeatCount="indefinite"/>'

    def transform(self, kind, values, drawing, tolerance=.05, lag=0, group_id=None):
        attr, anim = self.attribute("transform", values, tolerance, kind, lag)
        label = f'id="{group_id}" ' if group_id else ""
        return f'<g {label}{attr}>{anim}{drawing}</g>'

    def detail(self, position, drawing):
        """Place a small round detail that stays legible from any heading."""
        scales = [(UNIT * FOCAL / p.z,) for p in self.poses]
        scaled = self.transform("scale", scales, drawing, .006)
        return self.transform("translate", [p.local(*position) for p in self.poses], scaled)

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
        return f'<g visibility="{values.split(";")[0]}"><animate attributeName="visibility" calcMode="discrete" values="{values}" keyTimes="{times}" dur="{PERIOD}s" begin="0s" repeatCount="indefinite"/>{drawing}</g>'

    def exposure(self, normal, drawing):
        """Shade a vertical face with the world-space sun as it turns through the light."""
        forward, side = normal
        values = []
        for p in self.poses:
            nx = p.fx * forward + p.fz * side
            nz = p.fz * forward - p.fx * side
            light = max(0, nx * SUN_RIGHT + nz * SUN_FORWARD)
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
  <path d="M-14-5.8V-12.5L-11.5-15.4H7.8L13.8-10.3V-6.1L9.8-5H-11Z" fill="url(#rover-shell)"/>
  <path d="M-14-9.1l27.8-.2v3.2L9.8-5H-11l-3-.8Z" fill="#785349"/>
  <path d="M-12.8-12.3l2.1-2.1H-8v5.1h-4.8Z" fill="url(#rover-glass)"/>
  <path d="M-6.5-14.3h6.3v7.4h-6.3Z" fill="#c9ae92" stroke="#766d69" stroke-width=".42"/>
  <path d="M-5.9-13.6h4.9v3.2h-4.9Z" fill="url(#rover-glass)"/>
  <path d="M2.2-14.4h5.5l4.8 4-2.6.4H2.2Z" fill="url(#rover-glass)"/>
  <path d="M2.9-13.8h4.6l1.8 1.4-6.4.7Z" fill="#a2b1ac" opacity=".65"/>
  <path d="M-13-8.9h25.8v.8H-13Z" fill="#b56c41"/>
  <path d="M-12.2-6.2h23.6l-1.7.9h-21Z" fill="#464448"/>
  <path d="M-13.6-12.4l2.4-2.7H7.7l5.7 4.9" fill="none" stroke="#ffdf98" stroke-width=".46"/>
  <path d="M-11.8-8v1.4m1-1.4v1.4m1-1.4v1.4m1-1.4v1.4m9.6-8v7.9" stroke="#422b2b" stroke-width=".41"/>
  <path d="M3-7.4h9.5" stroke="#d89359" stroke-width=".44"/>
  <path d="M-4.8-9h2" fill="none" stroke="#534b48" stroke-width=".6"/>
"""


MATERIALS = """
<defs>
  <linearGradient id="rover-shell" x2="0" y2="1">
    <stop stop-color="#ffebc4"/><stop offset=".16" stop-color="#e0c5a3"/>
    <stop offset=".62" stop-color="#b48d6e"/><stop offset="1" stop-color="#7a4d3f"/>
  </linearGradient>
  <linearGradient id="rover-glass" x2=".1" y2="1">
    <stop stop-color="#233246"/><stop offset=".47" stop-color="#506376"/>
    <stop offset=".72" stop-color="#a6785e"/><stop offset="1" stop-color="#452f31"/>
  </linearGradient>
  <linearGradient id="rubber" x2="0" y2="1">
    <stop stop-color="#80543c"/><stop offset=".24" stop-color="#463530"/>
    <stop offset=".76" stop-color="#2a2124"/><stop offset="1" stop-color="#683f2b"/>
  </linearGradient>
  <radialGradient id="rim">
    <stop offset=".42" stop-color="#54403a"/><stop offset=".71" stop-color="#b68c67"/>
    <stop offset="1" stop-color="#614338"/>
  </radialGradient>
  <radialGradient id="cast-shadow">
    <stop stop-color="#341725" stop-opacity=".49"/><stop offset=".67" stop-color="#47202a" stop-opacity=".29"/>
    <stop offset="1" stop-color="#391824" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="rover-ground-edge" gradientUnits="userSpaceOnUse" x1="0" y1="339" x2="0" y2="341.5">
    <stop stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/>
  </linearGradient>
  <mask id="rover-ground" maskUnits="userSpaceOnUse" x="790" y="245" width="175" height="97">
    <rect x="790" y="245" width="175" height="97" fill="url(#rover-ground-edge)"/>
  </mask>
  <radialGradient id="rover-lamp">
    <stop stop-color="#fffbcb"/><stop offset=".36" stop-color="#ffcc79" stop-opacity=".52"/>
    <stop offset="1" stop-color="#ff9e42" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="road-dust">
    <stop stop-color="#ffbc77" stop-opacity=".77"/><stop offset=".45" stop-color="#ee935b" stop-opacity=".57"/>
    <stop offset="1" stop-color="#db7545" stop-opacity="0"/>
  </radialGradient>
  <g id="rover-tire">
    <ellipse cy=".97" rx="1.2" ry=".21" fill="#331822" opacity=".59"/>
    <rect x="-1" y="-1" width="2" height="2" rx=".75" ry=".69" fill="url(#rubber)"/>
    <path d="M-.91-.4H.91M-1-.1H1M-1 .23H1M-.9 .59H.9" fill="none" stroke="#9f6544" stroke-width=".09" opacity=".45"/>
  </g>
  <g id="rover-hub">
    <circle r="2.64" fill="#392a29" stroke="#86573d" stroke-width=".21"/>
    <circle r="1.88" fill="url(#rim)"/><circle r="1.15" fill="#4b3e3b"/>
    <path d="M0-1.53V1.53" stroke="#d2a77a" stroke-width=".44"/>
    <circle r=".52" fill="#e4cfad"/>
  </g>
</defs>
"""


def wheel_motion(pose, axle, side):
    """Wheel velocity per unit of chassis travel, in the rover's local frame.

    A corner wheel steers along its own arc. The centre pair stays straight,
    the inside wheels turn more slowly and the rear axle countersteers.
    """
    return 1 - side * UNIT * pose.curvature, axle * UNIT * pose.curvature


def wheels(rig):
    tires, hubs = [], []
    for side in (-TRACK, TRACK):
        sign = 1 if side > 0 else -1
        for axle in AXLES:
            centres, profiles, faces, scales = [], [], [], []
            travel, previous_ratio = [0], 0
            last = None
            for p in rig.poses:
                forward, across = wheel_motion(p, axle, side)
                speed_ratio = hypot(forward, across)
                fx = (p.fx * forward + p.fz * across) / speed_ratio
                fz = (p.fz * forward - p.fx * across) / speed_ratio
                if last:
                    step = dist((last.x, last.z), (p.x, p.z))
                    travel.append(travel[-1] + step * (previous_ratio + speed_ratio) / 2)
                last, previous_ratio = p, speed_ratio

                # Thickness is still visible head-on, where the hub goes edge-on.
                x, y = p.local(axle, RADIUS, side)
                k = UNIT * FOCAL / p.z
                rolling = k * (fx - p.x / p.z * fz)
                width = k * (fz + p.x / p.z * fx)
                centres.append((x, y))
                profiles.append((RADIUS * abs(rolling) + abs(width), RADIUS * k))
                faces.append((x + sign * width, y + sign * k * fx / p.z))
                scales.append((max(0, sign * rolling), k))

            tread = rig.transform("scale", profiles, '<use href="#rover-tire"/>', .065)
            tires.append(rig.transform("translate", centres, tread, .04))
            # Match the two opposite spokes at the loop seam without a reset.
            degrees_per_unit = 180 * round(travel[-1] / (pi * UNIT * RADIUS)) / travel[-1] if rig.moving else 0
            rotation = [(sign * degrees_per_unit * d,) for d in travel]
            hub = rig.transform("rotate", rotation, '<use href="#rover-hub"/>', 5)
            hub = rig.transform("scale", scales, hub, .023)
            hubs.append(rig.transform("translate", faces, hub, .04))
    return "".join(tires), "".join(hubs)


def ground_shadow(rig):
    """The low morning sun is at the right-hand rim. Its shadow fans away
    from that point, with a darker contact patch directly beneath the floor."""
    cast, angles, contact = [], [], []
    for p in rig.poses:
        u, v = project(p.x, p.y, p.z)
        angles.append((degrees(atan2(v - HORIZON, u - SUN_X)),))
        length = hypot(u - SUN_X, v - HORIZON) * .47 / p.z
        width = 7 + 5 * abs(p.fx * SUN_FORWARD - p.fz * SUN_RIGHT)
        cast.append((length, width * UNIT * FOCAL / p.z))
        contact.append([p.local(f, 0, w) for f, w in [(-11, -6), (11, -6), (11, 6), (-11, 6)]])
    shadow = rig.transform("scale", cast, '<ellipse cx=".4" rx=".7" ry="1" fill="url(#cast-shadow)"/>', .15)
    return rig.transform("rotate", angles, shadow, .3) + rig.polygon(contact, 'fill="#28181a" opacity=".76"')


def dust_wake(rig):
    """Leave the lofted dust at the back axle's earlier positions. It spreads
    downwind and settles quickly, especially as the rover slows on a bend."""
    if not rig.moving:
        return ""
    wake = []
    for age in (.12, .4, .74, 1.12):
        centres, sizes, opacities = [], [], []
        for p in rig.poses:
            u, v = project(p.x, p.y, p.z)
            k = UNIT * FOCAL / p.z
            dx, dy = p.local(AXLES[0], 0, 0)
            centres.append((u + dx + k * age * 4, v + dy - k * (1 + age * 3)))
            sizes.append((k * (7 + 8*age), k * (2.3 + 3*age)))
            opacities.append((.5 * (p.speed / CRUISE)**1.35 * (1 - age / 1.4),))
        attr, anim = rig.attribute("opacity", opacities, .024, lag=age)
        cloud = f"""<g {attr} fill="url(#road-dust)">{anim}
          <circle r="1"/><ellipse cx=".35" cy="-.47" rx=".69" ry=".8" opacity=".56"/>
        </g>"""
        cloud = rig.transform("scale", sizes, cloud, .12, lag=age)
        wake.append(rig.transform("translate", centres, cloud, .16, lag=age))
    return "".join(wake)


def rear_dust(rig):
    """On the outbound run the nearest spray veils the back tires."""
    if not rig.moving:
        return ""
    density = [(.58 * p.end_visibility(-1) * (p.speed / CRUISE)**1.35,) for p in rig.poses]
    attr, anim = rig.attribute("opacity", density, .025)
    spray = rig.detail((AXLES[0] - RADIUS, 1.25, 0), """
      <g fill="url(#road-dust)">
        <ellipse cx="-5" rx="5.8" ry="2.5"/>
        <ellipse cx="5.5" cy="-.45" rx="6.4" ry="2.9"/>
      </g>""")
    return f'<g {attr}>{anim}{spray}</g>'


def lights(rig):
    """Warm running lights pick out the nose. The rear has smaller red lenses."""
    lenses, lamps = [], []
    for side in (-1, 1):
        for f, level, color, facing in [(13.83, 9.6, "#fff2bf", 1), (-14.1, 8.3, "#ea7146", -1)]:
            lo, hi = side * 3.65, side * 5.4
            points = [(f, level, lo), (f, level, hi), (f, level - .8, hi), (f, level - .8, lo)]
            lenses.append(rig.panel(points, color, (facing, 0, 0)))
        lamps.append(rig.detail((13.83, 9.2, side * 4.52), '<circle r="3.3" fill="url(#rover-lamp)"/>'))
    attr, glow = rig.attribute("opacity", [(p.end_visibility(1),) for p in rig.poses], .035)
    return "".join(lenses) + f'<g {attr}>{glow}{"".join(lamps)}</g>'


def rover(rig):
    tires, hubs = wheels(rig)
    body = [ground_shadow(rig), tires]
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
    # A steered wheel's far rim can peek out from behind the chassis.
    # Let the bodywork occlude it when looking down the length of the rover.
    body.append(hubs)
    for side in (-1, 1):
        shade = rig.exposure((0, side), '<path d="M-14-5.8V-12.5L-11.5-15.4H7.8L13.8-10.3V-6.1L9.8-5H-11Z" fill="#3b2931"/>')
        body.append(rig.facing((0, 0, side), rig.plane(side * 5.95, SIDE + shade)))
    def cross(f, h, half=5.95):
        return [(f, h, -half), (f, h, half)]
    def cap(f0, h0, f1, h1, fill, normal, half=5.95):
        return rig.panel(cross(f0, h0, half) + cross(f1, h1, half)[::-1], fill, normal)
    body += [
        cap(-14, 5.8, -14, 12.5, "url(#rover-shell)", (-1, 0, 0)),
        cap(-14, 12.5, -11.5, 15.4, "#efc58e", (-2.9, 2.5, 0)),
        cap(-11.5, 15.4, 7.8, 15.4, "#ffdb9c", (0, 1, 0)),
        cap(7.8, 15.4, 13.8, 10.3, "#be9871", (5.1, 6, 0)),
        cap(8.4, 14.93, 13.1, 10.93, "url(#rover-glass)", (5.1, 6, 0), 5.15),
        cap(8.55, 14.82, 9.5, 14.01, "#8094a3", (5.1, 6, 0), 4.99),
        cap(8.4, 14.93, 13.1, 10.93, "#594c42", (5.1, 6, 0), .18),
        cap(13.8, 10.3, 13.8, 6.1, "url(#rover-shell)", (1, 0, 0)),
        cap(13.82, 7.7, 13.82, 6.5, "#504b4b", (1, 0, 0), 4.8),
        cap(13.9, 6.45, 13.9, 5.95, "#cd8046", (1, 0, 0), 5.25),
        cap(-14.04, 11.7, -14.04, 7.2, "#746e66", (-1, 0, 0), 3.25),
        cap(-14.08, 10.8, -14.08, 8.0, "#39494b", (-1, 0, 0), 2.38),
        cap(-14.12, 7.6, -14.12, 6.7, "#d28e59", (-1, 0, 0), 4.1),
        cap(-14.09, 12.1, -14.09, 11.65, "#e6cfac", (-1, 0, 0), 3.9),
        cap(-9.7, 15.49, -2.6, 15.49, "#6c7475", (0, 1, 0), 4.2),
        cap(-9.3, 15.52, -3, 15.52, "#536169", (0, 1, 0), 3.7),
        cap(3.6, 15.45, 4.8, 15.45, "#ffecca", (0, 1, 0)),
    ]
    body.append(rig.detail((-7.4, 15.5, 2.2), """
      <path d="M0 0v-3.5" stroke="#675047" stroke-width=".64"/>
      <path d="M-2-4.2q1.8 1.1 4-.2Q.6-1.6-2-4.2" fill="#f2cda4"/>
      <ellipse cy="-4.2" rx="2" ry=".4" fill="#aa795d"/>
    """))
    body.extend([lights(rig), rear_dust(rig)])
    # The distant rover takes on the colour of the dust between it and the window.
    attr, haze = rig.attribute("opacity", [(1 - .04 * (p.z - 6),) for p in rig.poses], .015)
    vehicle = rig.transform("translate", [project(p.x, p.y, p.z) for p in rig.poses],
                            "\n".join(body), group_id="survey-rover")
    # The greenhouse guide lamps stand between the window and the road.
    return MATERIALS + dust_wake(rig) + f'<g mask="url(#rover-ground)" {attr}>{haze}{vehicle}</g>'


def graded_road():
    """Sweep the shoulders and ruts in world space so they narrow toward the rim.
    The outbound and return lanes share the same soil. Paint each material once
    with nonzero winding so the two passes don't double the contrast."""
    def strip(offset, half_width):
        def edge(side):
            return [project(p.x + p.fz * side, 0, p.z - p.fx * side) for p in POSES]
        left, right = edge(offset - half_width), edge(offset + half_width)
        keys = sample_keys([a + b for a, b in zip(left, right)], .11)
        def path(line, indices):
            return "M" + " ".join(f"{fmt(line[i][0], 1)} {fmt(line[i][1], 1)}" for i in indices) + "Z"
        return path(left, keys) + path(right, reversed(keys))

    bed = strip(0, 11 * UNIT)
    ruts = "".join(strip(side * TRACK * UNIT, 1.24 * UNIT) for side in (-1, 1))
    # Disturbed regolith catches the low sun at the lip of each rut. Soften
    # only the fixed soil layer to match the surrounding painted gravel.
    return f"""<defs>
  <filter id="wind-worn" color-interpolation-filters="sRGB">
    <feGaussianBlur stdDeviation=".55 .38"/>
  </filter>
  <linearGradient id="sunlit-sand" x2="0" y2="1">
    <stop stop-color="#fbad68" stop-opacity=".2"/>
    <stop offset="1" stop-color="#ffb265" stop-opacity=".42"/>
  </linearGradient>
  <path id="rover-ruts" d="{ruts}"/>
  <g id="road-rock">
    <path d="M-4 .41L-.8-.3 1.5.32.1.52Z" fill="#491e1b" opacity=".74"/>
    <path d="M-1.3.14L-.63-.88.46-1.17 1.5.17Z" fill="#6d3626"/>
    <path d="M-.63-.88L.46-1.17 1.5.17.56.04Z" fill="#ee8c4d"/>
  </g>
</defs>
<g id="survey-road" filter="url(#wind-worn)">
  <path d="{bed}" fill="#b16a48" fill-opacity=".24" stroke="#6a3227" stroke-width=".45" stroke-opacity=".17"/>
  <use href="#rover-ruts" fill="#632e23" opacity=".31"/>
  <use href="#rover-ruts" transform="translate(.14 -.34)" fill="url(#sunlit-sand)"/>
  <g opacity=".74">
    <use href="#road-rock" transform="translate(815 269) scale(.7)"/>
    <use href="#road-rock" transform="translate(817.5 269.4) scale(.39)"/>
    <use href="#road-rock" transform="translate(834 266.2) scale(.5)"/>
    <use href="#road-rock" transform="translate(846 270.2) scale(.8)"/>
    <use href="#road-rock" transform="translate(849.5 270.6) scale(.46)"/>
    <use href="#road-rock" transform="translate(899.7 331.1) scale(1.13)"/>
    <use href="#road-rock" transform="translate(902.6 331.6) scale(.61)"/>
    <use href="#road-rock" transform="translate(903.2 335.4) scale(.45)"/>
    <use href="#road-rock" transform="translate(922.8 334.2) scale(.81)"/>
    <use href="#road-rock" transform="translate(947.4 332.6) scale(.61)"/>
    <use href="#road-rock" transform="translate(950 332.2) scale(1.25)"/>
  </g>
</g>"""


def write_section(file, content):
    start = "<!-- BEGIN generated rover -->"
    end = "<!-- END generated rover -->"
    before, section = file.read_text().split(start)
    _, after = section.split(end)
    file.write_text(before + start + "\n" + content + "\n" + end + after)


if __name__ == "__main__":
    write_section(SCENES / "motion/mars-friends.svg", rover(VectorPose(True)))
    write_section(SCENES / "mars-friends.svg", graded_road() + '\n<g id="parked-rover">\n' + rover(VectorPose(False)) + '\n</g>')
