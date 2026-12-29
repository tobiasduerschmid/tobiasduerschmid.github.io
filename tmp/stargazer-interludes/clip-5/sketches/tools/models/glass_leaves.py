"""Leaves from the archive that are drawings, not writing: a chart of their star system, a rose window with its measures, the flame in its sphere of air, a score of light, a proof, and a machine of rings.
blend.sh light glass_leaves.py [preview.png]

Each is a cloud of points in a square from -1 to 1. They are written like the great drawing (glass_drawing.py) and lie between the pages into which the camera dives."""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

rnd = np.random.default_rng(21); FOLDER = Path(__file__).resolve().parents[2]/'assets/models'; tau = 2*np.pi
leaf = []

def line(points, strong=1., every=.0065):
    p = np.asarray(points, float); run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; at = np.arange(every/2, run[-1], every)
    leaf.append(np.c_[np.interp(at, run, p[:, 0]), np.interp(at, run, p[:, 1]), np.zeros(len(at)), strong*rnd.uniform(.7, 1.3, len(at))])
def oval(x, y, a, b=None, turn=0., strong=1., first=0., last=tau, every=.0065):
    t = np.linspace(first, last, 400); b = a if b is None else b; u, v = a*np.cos(t), b*np.sin(t); line(np.c_[x+u*np.cos(turn)-v*np.sin(turn), y+u*np.sin(turn)+v*np.cos(turn)], strong, every)
def ray(x, y, a, r0, r1, strong=1.): line([(x+r0*np.cos(a), y+r0*np.sin(a)), (x+r1*np.cos(a), y+r1*np.sin(a))], strong)
def full(x, y, r, many, strong=1.):
    q = r*np.sqrt(rnd.random(many)); t = rnd.random(many)*tau; leaf.append(np.c_[x+q*np.cos(t), y+q*np.sin(t), np.zeros(many), np.full(many, strong)])

def system():
    """Their star, its worlds, and the ringed planet with the moon on which the library lies."""
    full(-.62, -.1, .075, 500, 1.5); [ray(-.62, -.1, k*tau/12, .10, .14) for k in range(12)]
    for r, at, size in ((.26, 1.1, .012), (.40, 5.6, .018), (.58, .55, .030), (.86, 5.95, .026), (1.22, .28, .085)):
        oval(-.62, -.1, r, r*.62, .12, .5, -1.6, 1.6, .010); u, v = r*np.cos(at), r*.62*np.sin(at); x, y = -.62+u*np.cos(.12)-v*np.sin(.12), -.1+u*np.sin(.12)+v*np.cos(.12); full(x, y, size, int(60+9000*size**1.4)); oval(x, y, size*1.25, strong=.8)
        if size > .08: [oval(x, y, q, q*.28, .35, .9) for q in (.15, .165, .185, .20)]; oval(x, y, .30, .12, .35, .4, every=.011); full(x+.27, y+.13, .011, 60, 1.4)
    [line([(-.95, -.88+.05*k), (-.95+rnd.uniform(.2, .6), -.88+.05*k)], .4, .012) for k in range(4)]

def rose():
    """A hub of twelve petals as it grows on its net of wires, with the measures beside it."""
    for r, s in ((.78, 1.), (.75, .6), (.52, .9), (.20, 1.), (.17, .6), (.06, 1.)): oval(0, 0, r, strong=s)
    for k in range(12):
        a = k*tau/12; ray(0, 0, a, .20, .75, .9); b = a+tau/24; oval(.635*np.cos(b), .635*np.sin(b), .105, strong=.8); oval(.36*np.cos(b), .36*np.sin(b), .14, .055, b, .8)
        for d in (-.02, .02): ray(0, 0, a+d, .22, .74, .35)
    line([(-.9, -.93), (.9, -.93)], .6); [line([(-.9+.15*k, -.96), (-.9+.15*k, -.90 if k % 3 else -.86)], .7) for k in range(13)]; line([(.92, -.78), (.92, .78)], .5); [line([(.89, -.78+.13*k), (.95, -.78+.13*k)], .6) for k in range(13)]

def furnace():
    """The sphere of air under water, the flame in it, and the two electrodes from which the gases rise."""
    oval(0, .16, .52); oval(0, .16, .50, strong=.5); t = np.linspace(0, 1, 120)
    for size in (1., .62, .3): w = .13*size*np.sin(np.pi*t**.62)*(1-t)**.35; [line(np.c_[s*w, -.08+.52*size*t], 1.2) for s in (-1, 1)]
    for s in (-1, 1): line([(s*.16, -.92), (s*.16, -.62)], 1.); line([(s*.19, -.92), (s*.19, -.62), (s*.16, -.62)], 1.); [full(s*.175+rnd.normal(0, .018), y, .006+.004*rnd.random(), 12, .9) for y in np.linspace(-.58, -.36, 14)]; line([(s*.175, -.92), (s*.7, -.92)], .7); oval(s*.175, -.14, .10, .03, strong=.5)
    for k in range(12): a = k*tau/12; ray(0, .16, a, .56, .60)
    [line([(.62, .60-.06*k), (.62+rnd.uniform(.1, .33), .60-.06*k)], .45, .012) for k in range(6)]

def score():
    """Light in the skin as they write it down: how strong each of twelve voices shines while time goes by."""
    x = np.linspace(-.95, .95, 700)
    for k in range(12):
        y = .85-k*.155; shape = sum(a*np.exp(-((x-c)/w)**2) for a, c, w in zip(rnd.uniform(.3, 1, 7), rnd.uniform(-.95, .95, 7), rnd.uniform(.02, .13, 7))).clip(0, 1.1); line(np.c_[x, y+.055*shape], 1.); line(np.c_[x, y-.055*shape], 1.); line([(-.95, y), (.95, y)], .22, .014)
        for c in x[::14]:
            h = .055*np.interp(c, x, shape)
            if h > .012: line([(c, y-h), (c, y+h)], .5, .009)
    [line([(q, -.93), (q, .93)], .3, .016) for q in np.linspace(-.95, .95, 5)]

def proof():
    """The squares over the sides of a right triangle, cut into small ones that one can count."""
    a, b, c = np.array([-.18, -.12]), np.array([.36, -.12]), np.array([-.18, .285]); middle = (a+b+c)/3
    for p, q in ((b, a), (a, c), (c, b)):
        n = np.array([-(q-p)[1], (q-p)[0]]); n = -n if n @ (middle-p) > 0 else n; line([p, q, q+n, p+n, p], 1.); m = round(np.linalg.norm(q-p)/.135)
        for k in range(1, m): line([p+(q-p)*k/m, p+(q-p)*k/m+n], .3, .011); line([p+n*k/m, q+n*k/m], .3, .011)
    for k in range(9): line([(.45, -.35-.06*k), (.45+rnd.uniform(.2, .5), -.35-.06*k)], .45, .012)

def rings():
    """Nested rings that turn in each other: the instrument in the lantern."""
    for k, r in enumerate((.86, .74, .60, .46, .30)): oval(0, 0, r, r*(.30+.17*k), .4*k, 1.); oval(0, 0, r*.965, r*.965*(.30+.17*k), .4*k, .5); [ray(0, 0, .4*k+q*np.pi, r*.98, r*1.06, 1.) for q in (0, 1)]
    full(0, 0, .05, 260, 1.4); oval(0, 0, .93, strong=.7); [ray(0, 0, k*tau/72, .93, .98 if k % 6 else 1., .8) for k in range(72)]

ranges, clouds = [], []
for draw in (system, rose, furnace, score, proof, rings): leaf.clear(); draw(); one = np.vstack(leaf); rnd.shuffle(one); ranges.append([sum(map(len, clouds)), len(one)]); clouds.append(one)
every = np.vstack(clouds); print(ranges)
(FOLDER/'glass-leaves.bin').write_bytes(np.c_[every[:, :3]*25000, every[:, 3]*8000].round().clip(-32767, 32767).astype('<i2').tobytes()); (FOLDER/'glass-leaves.json').write_text(json.dumps(dict(leaves=ranges))+'\n')
if len(sys.argv) > 1:
    size = 600; sheet = np.zeros((2*size, 3*size))
    for i, cloud in enumerate(clouds): np.add.at(sheet, (((1-cloud[:, 1])/2*(size-1)).astype(int).clip(0, size-1)+i//3*size, ((cloud[:, 0]+1)/2*(size-1)).astype(int).clip(0, size-1)+i % 3*size), cloud[:, 3])
    Image.fromarray((255*(1-np.exp(-sheet))).astype('u1')).save(sys.argv[1])
