"""The cradle in which the vessel hangs, the two combs that split the water, and the ground they stand on. Middle of the hanging vessel at the origin, nose up, ground at -76."""
import numpy as np

from deep_shapes import *
from launch_grown import WallSlice, smooth_wall
from pack import pack
from reef_kit import fbm_at

GROUND, TOP = -76., 11.
wall = smooth_wall([-60, -52, -45, -36, -20, -5, 4, 9, 12], [12.6, 10.6, 9.4, 9.2, 9.7, 10.0, 10.3, 11.2, 12.4])
hoops, ribs = [-54.5, -41., -27.5, -14., -.5, 8.6], 6
COMB = { 'radius':19., 'plates':22, 'half':1.02, 'foot':-67., 'top':-58., 'deep':2.6 }  # two arcs round the foot; HALF is half the angle of one


def frame(triangles):
    """Six slender ribs and wide hoops. Each hoop is a pair, held apart by small leaning struts, with a round hub on every rib and knees that run into it like the neck of a bone."""
    g = WallSlice(wall, -.45, 1.75, -59.5, TOP+.4, .085, many=ribs); y = np.linspace(-59.4, TOP, 110); size = np.interp(y, [-60, -40, 0, 8, 11.4], [.36, .23, .18, .13, .05])
    g.tube(g.at(0., y, .15), size, .05)
    for k, h in enumerate(hoops):
        g.band(h, 0, .21, .30, .30); g.band(h, 1.25, .15, .19, .12)
        for s in np.arange(-6, 7)/6: g.limb([g.at(s, h+.08, .1), g.at(s+1/12, h, 1.2)], .098, .12); g.limb([g.at(s+1/6, h+.08, .1), g.at(s+1/12, h, 1.2)], .098, .12)
        g.rose(0., h, .85, .95, .13, .09, 12)
        for s in (-1, 1):
            for up in (-1, 1): g.way([0, s*.05, s*.17], [h+up*3.6, h+up*1.5, h+up*.1], .12, [.07, .10, .13], .30, .4)
    return Part().add(g.skin(triangles), BRONZE)


def legs(part):
    """Every second rib runs down to the ground on a long bow, with a toe that has sunk in."""
    way = curve([(12.5, -59, 0), (13.6, -63.5, 0), (17.5, -70, 0), (24.5, -75.2, 0), (27, -76.6, 0)], 40); part.add(sweep(way, pipe(.42, 14), (0, 0, 1), scale=np.linspace(1., 1.5, len(way))), BRONZE)
    inner = curve([(12.0, -57, 0), (11.2, -65, 0), (13.4, -72, 0), (17, -76.6, 0)], 30); part.add(sweep(inner, pipe(.24, 10), (0, 0, 1)), BRONZE)
    for t in (.32, .52, .70): a, b = way[int(t*(len(way)-1))], inner[int((t+.12)*(len(inner)-1))]; part.add(sweep([a, (a+b)/2+(0, .3, 0), b], pipe(.12, 8), (0, 0, 1)), BRONZE)


def comb():
    """Thin plates that stand on edge in a bow, side by side like the leaves of a gill, between two grown rails."""
    part, plates = Part(), Part(); r, half, n = COMB['radius'], COMB['half'], COMB['plates']; low, high, deep = COMB['foot'], COMB['top'], COMB['deep']
    for q, y, thick in ((r-deep, low, .26), (r+deep, low, .30), (r-deep-.25, high-1.6, .15), (r+deep+.25, high-1.6, .17)):
        a = np.linspace(-half-.05, half+.05, 90); part.add(sweep(np.stack([q*np.cos(a), np.full(90, y), q*np.sin(a)], 1), pipe(thick, 10)), BRONZE)
    for k in range(n):
        a = half*(2*(k+.5)/n-1); d, side = np.array([np.cos(a), 0, np.sin(a)]), np.array([-np.sin(a), 0, np.cos(a)]); u, v = np.meshgrid(np.linspace(-1, 1, 9), np.linspace(0, 1, 13), indexing='ij')
        # The upper edge is round, as a shell grows.
        tall = (high-low)*(1-.16*u*u); p = d*(r+u*deep*.93)[..., None]+np.array([0, 1., 0])*(low+.1+v*tall)[..., None]
        for s in (-1, 1): f = grid((p+side*s*.045), around=False); plates.add(((p+side*s*.045).reshape(-1, 3), f if s < 0 else f[:, ::-1]), BRIGHT)
        edge = np.concatenate([p[0], p[1:, -1], p[-1, ::-1][1:]]); part.add(sweep(edge, pipe(.075, 6), side), BRONZE)
        if k % 3 == 1: foot = d*r; part.add(sweep(curve([foot+(0, low, 0), foot*1.02+(0, low-4, 0), foot*1.12+(0, GROUND-1, 0)], 12), pipe(.24, 8), side), BRONZE)
    # Two thick conductors bring the current.
    for s in (-1, 1): a = s*half; w = curve([(r*np.cos(a), low, r*np.sin(a)), (r*1.25*np.cos(a*1.1), low-4, r*1.25*np.sin(a*1.1)), (r*2.3*np.cos(a*1.15), GROUND+.3, r*2.3*np.sin(a*1.15)), (r*6*np.cos(a), GROUND-.4, r*6*np.sin(a))], 40); part.add(sweep(w, pipe(.34, 10), (0, 1, 0)), DARK)
    return part, plates


def ground():
    n = 150; q = np.linspace(-1, 1, n); q = np.sign(q)*np.abs(q)**1.7*230; x, z = np.meshgrid(q, q, indexing='ij'); p = np.stack([x, 0*x, z], -1).reshape(-1, 3)
    away = np.hypot(p[:, 0], p[:, 2]); hill = np.clip((away-38)/150, 0, 1)**1.4; p[:, 1] = GROUND+1.6*fbm_at(p, 26., 3, 3)+hill*12*(1+fbm_at(p, 70., 3, 7))+.35*fbm_at(p, 6., 2, 11); return Part().add((p, grid(p.reshape(n, n, 3), around=False)[:, ::-1]), DARK)


stand = Part(); legs(stand); rails, plates = comb()
pack('launch-cradle', { 'frame':frame(36000).build('frame', 24, 1.6, around=6), 'light':frame(8000).build('light', 12, 1.6, around=6), 'legs':stand.build('legs', 12, 2.), 'comb':rails.build('comb', 16, 1.5), 'plates':plates.build('plates', 0), 'ground':ground().build('ground', 0) },
    about={ 'ground':GROUND, 'top':TOP, 'comb':COMB, 'ribs':ribs })
