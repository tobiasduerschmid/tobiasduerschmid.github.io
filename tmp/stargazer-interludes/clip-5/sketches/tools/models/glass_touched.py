"""What time and hands have left on a plate, one picture for its face: red dust, green the grease of fingers, blue scratches.   blend.sh light glass_touched.py"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter

TEXTURES = Path(__file__).resolve().parents[2]/'assets/textures'; N = 2048; rnd = np.random.default_rng(3); y, x = np.mgrid[0:N, 0:N]*300./N  # millimetres

def cloud(*wide): return sum(w*(lambda f: f/f.std())(gaussian_filter(rnd.normal(size=(N, N)), s, mode='wrap')) for s, w in wide)
def dust():
    """Fine grains nearly everywhere, more in some clouds, a few fibres."""
    thin = np.clip(.5+.35*cloud((60, .8), (14, .5)), 0, 1.4); grains = np.zeros((N, N))
    for many, size, strong in ((42000, 0, .55), (3600, .8, 5.), (500, 1.5, 22.)):
        at = rnd.integers(0, N, (many, 2)); keep = rnd.random(many) < thin[at[:, 0], at[:, 1]]*.75; one = np.zeros((N, N)); one[at[keep, 0], at[keep, 1]] = strong*rnd.random(keep.sum())**2; grains += gaussian_filter(one, size) if size else one
    fibres = Image.new('L', (N*2, N*2)); pen = ImageDraw.Draw(fibres)
    for _ in range(26):
        p = rnd.random(2)*2*N; a = rnd.random()*7; way = [tuple(p)]
        for _ in range(rnd.integers(8, 34)): a += rnd.normal(0, .35); p = p+6*np.array([np.cos(a), np.sin(a)]); way.append(tuple(p))
        pen.line(way, fill=int(70+90*rnd.random()), width=1)
    return np.clip(grains+np.asarray(fibres.resize((N, N), Image.BOX))/255.*1.2, 0, 1)
def finger(cx, cy, turn, wide=8.5, high=12.):
    """The print of one finger: ridges that run around a core, pressed harder in the middle, broken where the skin was dry."""
    c, s = np.cos(turn), np.sin(turn); u, v = ((x-cx)*c+(y-cy)*s)/wide, (-(x-cx)*s+(y-cy)*c)/high; r = np.hypot(u, v); near = r < 1.3; out = np.zeros((N, N)); u, v, r = u[near], v[near], r[near]
    ridges = .5+.5*np.sin(np.hypot(u*1.05, (v+.12)*(1-.22*u*u))*wide*2*np.pi/.62*1.05+1.3*np.sin(u*2.1+v)); press = np.clip(1.15-r**2.4, 0, 1)*np.clip(.75+.5*soft[near], .1, 1.1); out[near] = np.clip(ridges*1.5-.35, 0, 1)*press; return out
soft = cloud((9, .8), (30, .6)); threads = gaussian_filter(rnd.normal(size=6000), 2.2); threads /= threads.std()
cloth = np.clip(.55+.28*np.interp(np.hypot(x+140, y+260)*8+soft*3, np.arange(6000), threads), .1, 1.2); wiped = .7*np.clip(.10*cloud((160, 1.), (40, .5))+.05, 0, 1)*cloth
grease = np.clip(wiped+.95*finger(231, 212, .35)+.62*finger(249, 221, .5, 8, 11)+.4*finger(38, 74, -2.4)+.25*finger(24, 95, -2.2), 0, 1)
hair = Image.new('L', (N*2, N*2)); pen = ImageDraw.Draw(hair)
for _ in range(120):
    p = rnd.random(2)*2*N; a = rnd.normal(.5, .5); long = rnd.exponential(160)+10; bend = rnd.normal(0, .0012); way = [tuple(p+t*np.array([np.cos(a+bend*t), np.sin(a+bend*t)])) for t in np.linspace(0, long, 12)]; pen.line(way, fill=int(40+170*rnd.random()**2), width=1)
Image.fromarray((np.stack([dust(), grease, np.asarray(hair.resize((N, N), Image.BOX))/255.], -1)*255).astype('u1')).save(TEXTURES/'glass-touched.webp', quality=88, method=6)

# Bare and painted metal, one tile of 25 centimetres: red blotches of oil and age, green fine scratches, blue the direction-less grain that shows in every highlight.
M = 1024
def tiled(s): f = gaussian_filter(rnd.normal(size=(M, M)), s, mode='wrap'); return f/f.std()
blot = np.clip(.5+.16*tiled(60)+.12*tiled(16)+.07*tiled(4), 0, 1); lines = np.zeros((M, M))
for _ in range(420):
    p = rnd.random(2)*M; a = rnd.normal(.3, 1.1); long = rnd.exponential(70)+6; t = np.arange(0, long, .5); bend = rnd.normal(0, .003); q = p[:, None]+np.array([np.cumsum(np.cos(a+bend*t)), np.cumsum(np.sin(a+bend*t))])*.5; lines[q[1].astype(int) % M, q[0].astype(int) % M] = np.maximum(lines[q[1].astype(int) % M, q[0].astype(int) % M], .25+.75*rnd.random()**3)
grain = np.clip(.5+.17*tiled(1.1)+.10*tiled(2.6), 0, 1)
Image.fromarray((np.stack([blot, np.clip(gaussian_filter(lines, .45, mode='wrap')*1.7, 0, 1), grain], -1)*255).astype('u1')).save(TEXTURES/'glass-metal.webp', quality=88, method=6)
