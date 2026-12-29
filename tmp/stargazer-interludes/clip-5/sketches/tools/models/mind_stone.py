"""The asking stone: an old standing stone at the road of moving water. For hundreds of generations wings have been laid on it, and its relief is made to be felt.
Here only its shape; mind_net.py grows the threads through it and packs both."""
import math

import numpy as np

from reef_kit import Shape, fbm_at, sheet, smooth

FOOT, TALL = np.array([19.6, -28., 66.2]), 21.2        # it leans a little, away from the road
TOUCH = (math.radians(-52), 18.1)                       # where the wing is laid: angle about y (0 looks along +z) and metres above the foot


def middle(y): return FOOT+np.stack([.9*(y/TALL)**2, y, -.25*np.sin(y/TALL*3.)], -1)

def girth(angle, y):
    """The stone without its relief: broad below, a waist where one swims round it, a head like a worn tooth."""
    k = y/TALL; r = 3.4-1.9*smooth(0, .62, k)+.35*np.exp(-((k-.86)/.10)**2); r = r*np.sqrt(np.clip(1-((k-.70)/.30).clip(0)**5, 0, 1))
    turned = angle-.35*np.sin(y*.21); return r*(1+.10*np.cos(2*turned+.6)+.055*np.cos(3*turned+y*.17))

def relief(angle, y):
    """Bands for the skin, not for eyes: long waves, rows of hollows in twelves, and fine lines that follow them. Deep in metres, worn away where most wings lie."""
    a = angle*12/(2*math.pi); band = lambda low, high: smooth(low, low+.07, y)*(1-smooth(high-.07, high, y)); out = np.zeros(np.broadcast(angle, y).shape)
    for low in np.arange(9.2, 20.4, 1.86):                                       # each band: two rails, between them a wave and its echoes
        v = (y-low)/1.5; wave = .5+.26*np.sin(2*math.pi*a*.5+low); inside = band(low, low+1.5)
        for k, deep in enumerate((.060, .044, .032, .022)): out += inside*deep*np.exp(-((v-wave-.085*k)/.022)**2)-inside*.55*deep*np.exp(-((v-wave-.085*k-.04)/.022)**2)
        hole = np.hypot(((a+.25) % 1-.5)*2*math.pi*1.6/12, (v-.16)*1.5); out -= inside*.075*np.exp(-(hole/.085)**4)-inside*.030*np.exp(-((hole-.115)/.022)**2)
        ring = np.abs(y-low-1.64); out += .070*np.exp(-(ring/.075)**4)
    return out

def surface(angle, y, fine=True):
    angle, y = np.broadcast_arrays(np.asarray(angle, float), np.asarray(y, float)); r = girth(angle, y)
    out = np.stack([np.sin(angle), np.zeros_like(angle), np.cos(angle)], -1); p = middle(y)+out*r[..., None]
    if not fine: return p
    q = p.reshape(-1, 3); rough = (.15*fbm_at(q, 1.9, 3, 61)+.014*fbm_at(q, .30, 3, 62)).reshape(angle.shape); chips = np.clip(fbm_at(q, .55, 3, 63)-.30, 0, 1).reshape(angle.shape)
    worn = np.exp(-(((np.abs(angle-TOUCH[0])*1.5)/1.3)**2+((y-TOUCH[1])/1.1)**2)); whole = smooth(-.45, .05, fbm_at(q, 1.9, 3, 64)).reshape(angle.shape)
    return p+out*(rough*(1-.6*worn)+relief(angle, y)*(1-.45*worn)*(.25+.75*whole)-.30*chips)[..., None]

def stone(around=380, up=560):
    """Dense where the camera is near: on the side of the touch and in the upper half."""
    u = np.linspace(-math.pi, math.pi, around+1)[:-1]; a = TOUCH[0]+.35+u-.62*np.sin(u); k = np.linspace(0, 1, up); y = TALL*.9999*(1-(1-k)**1.45); y = np.where(k < .12, y, y)
    net = surface(a[None], y[:, None]); shape = sheet(net[:, ::-1], round_v=True); angles = np.broadcast_to(a[None], net.shape[:2])[:, ::-1]; heights = np.broadcast_to(y[:, None], net.shape[:2])
    shape.where = np.stack([angles, heights], -1).reshape(-1, 2); return shape
