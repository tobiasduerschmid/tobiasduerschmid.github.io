"""One twelfth of one bay of the nave, eight metres long. The rib is a bundle of eight strands grown together, bound at the foot of the arch. From it spring a pointed arch to each neighbour, the struts of the bay above,
a rail to hold on to, gills of mother-of-pearl that clean the water, and cups in which gardens stand.
A bay begins and ends exactly as its neighbours do: whatever changes along it comes back to its first value."""
import numpy as np

from starship_field import Body
from starship_plan import *

TAU = 2*np.pi
TOP = BEGIN+BAY
on = lambda side, deep, y: at(np.degrees(np.asarray(side, float)/(wall(y)-deep)), wall(y)-deep, y)          # metres beside the rib, metres inside the glass, height
SOCKETS = [(1, 10.95, .50, .135), (-1, 12.75, .47, .115), (1, 14.15, .52, .10)]        # side, height, depth, size of the cups


def cradle(body, lift=0.):
    """From the middle of the first gallery two struts lean over to the ribs: an arch that stands on its tip."""
    y0, y1 = RING+lift, RING+2.95+lift; t = np.linspace(0, 1, 22)
    for s in (-1, 1):
        a = 15-13.2*np.sin(t*np.pi/2)**1.25; y = y0+(y1-y0)*(1-np.cos(t*np.pi/2))**.92; p = at(s*a, wall(y)-.17-.05*np.sin(np.pi*t), y); body.way(p, .040+.022*np.abs(2*t-1)**3, up=(-1, 0, 0), soft=.085, flutes=6, deep=.006)
    body.ball(at(15, float(wall(y0))-.19, y0+.04), (.105, .115, .15), soft=.09)

def gallery(body, lift=0.):
    for d, y, w, m in ((.17, RING, .078, 13), (.345, RING-.085, .040, 7), (.15, RING+.20, .034, 0)): body.turned([(float(wall(y))-d, y+lift)], w, soft=.05, furrows=(m, .008, 12))

def pier(body, low, high):
    """The finished rib between two heights."""
    y = np.linspace(low, high, int((high-low)/.12)); still = np.sin(np.pi*np.clip((y-BEGIN-.45)/(BAY-.9), 0, 1))**2
    for i, (side, deep, thick, _) in enumerate(PIER):
        for s in (-1, 1): body.way(on(s*(side+.016*still*np.sin(y*2.1+2.3*i+s)), deep+.020*still*np.sin(y*1.7+1.9*i-s), y), thick*(1+.09*still*np.sin(y*3.1+i*1.3+s)), thick*1.12*(1+.09*still*np.sin(y*3.1+i*1.3+s)), up=(-1, 0, 0), soft=.075, flutes=7, deep=.009, phase=TAU*7*TWIST*(1 if i % 2 else -1)*(y-BEGIN))
    body.way(on(0*y, .33, y), *CORE, up=(-1, 0, 0), soft=.09)


def metal(fine=False):
    body, chance = Body(12, 1), np.random.default_rng(15); pier(body, BEGIN-.4, TOP+.4); foot, tip = ARCH; body.stage += 1
    for lift in (0, BAY): cradle(body, lift); gallery(body, lift)
    # The arch: a strong moulding and a finer one on each side of it. It leaves the rib upwards and meets its other half in a point.
    high = tip-foot; half = rad(15)*(NAVE-.2)-.20; R = (half*half+high*high)/(2*half); h = high*np.linspace(-.12, 1, 34)
    for off, deep, w, n in ((0, .195, .068, 8), (.125, .275, .034, 0), (-.105, .125, .032, 0)):
        for s in (-1, 1):
            x = .20+np.where(h > 0, R-np.sqrt(np.maximum(R*R-h*h, 0)), 0); lean = np.arctan2(np.gradient(x), np.gradient(h)); p = on(s*np.minimum(x+off*np.cos(lean), rad(15)*(NAVE-deep)), deep, foot+h-off*np.sin(lean)); body.way(p, w*(1+.30*np.exp(-((h-high)/.35)**2)), up=(-1, 0, 0), soft=.055, flutes=n, deep=.007)
    body.ball(at(15, NAVE-.21, tip+.02), (.115, .20, .13), soft=.08); y = np.linspace(tip, RING+BAY, 9); body.way(at(15, NAVE-.19, y), .062-.018*np.sin(np.pi*np.linspace(0, 1, 9)), soft=.07)
    # Bands bind the strands under the foot of the arch, as tendrils do.
    q = np.linspace(-.35, np.pi+.35, 26)
    for y0, w, lean in ((foot-.36, .021, .05), (foot-.27, .027, -.03), (foot-.17, .022, .04)): body.way(on(.292*np.cos(q), .235+.415*np.sin(q), y0+lean*np.cos(q)), w, w*1.2, up=(0, 1, 0), soft=.022)
    for s in (-1, 1): body.ball(on(s*.235, .215, foot+.02), (.10, .10, .21), soft=.08)
    # An eye stands in the corner over each side of the arch. Stays grow out of its rim until they find the arch, the rib, the gallery or the next eye.
    eyes = [(s*a, y, r) for a, y, r in EYES for s in (-1, 1)]; here = body.slice(0); body.stage += 1; flat = lambda a, y: (rad(a)*NAVE, y)
    for a, y, r in eyes:
        c = at(a, NAVE-.15, y); axis = -at(a, 1, 0); body.turned([(r+.034, .0), (r+.030, .085)], .026, middle=c, axis=axis, soft=.03); body.turned([(r+.010, .112)], .018, .015, middle=c, axis=axis, soft=.012); body.turned([(r+.062, .045)], .012, .024, middle=c, axis=axis, soft=.012, flutes=int(TAU*(r+.06)/.042), deep=.009)
    for number, (a, y, r) in enumerate(eyes[::2]):
        x, t = rad(a)*NAVE, np.arange(r+.05, 1.5, .008); turn = chance.uniform(0, TAU); many = 6 if r > .2 else 3
        for k in range(many):
            q = turn+TAU*(k+chance.uniform(-.13, .13))/many; u, v = x+t*np.cos(q), y+t*np.sin(q); d = here.far(np.stack([(NAVE-.17)*np.cos(u/NAVE), v, (NAVE-.17)*np.sin(u/NAVE)], 1), .05)
            for i, (b, z, o) in enumerate(eyes):
                if i != 2*number: d = np.minimum(d, np.abs(np.hypot(u-rad(b)*NAVE, v-z)-o-.03)-.02)
            hit = np.flatnonzero(d < .004)
            if not len(hit) or hit[0] == 0: continue
            end = t[hit[0]]+.022; bow = chance.normal(0, .035)*(end-r); m = (r+end)/2; w = (.030 if r > .2 else .020)
            for s in (-1, 1):
                p = soft([(x+np.cos(q)*(r+.01), y+np.sin(q)*(r+.01), .15), (x+np.cos(q)*m-np.sin(q)*bow, y+np.sin(q)*m+np.cos(q)*bow, .20), (x+np.cos(q)*end, y+np.sin(q)*end, .17)], 8); body.way(at(np.degrees(s*p[:, 0]/NAVE), NAVE-p[:, 2], p[:, 1]), w*(.62+.62*np.abs(np.linspace(-1, 1, len(p)))**2.4), up=(-1, 0, 0), soft=.045)
    body.cut()
    for a, y, r in eyes: c = at(a, NAVE-.15, y); n = -at(a, 1, 0); body.way([c-n*.2, c-n*.02, c+n*.03, c+n*.13, c+n*.3], [r+.01, r-.002, r+.002, r-.013, r-.013], soft=.012)
    body.add()
    # The rail of the gallery hangs between a fork on the rib and a stalk that comes down from the tip of the arch.
    y = RAILS[1]; body.turned([(NAVE-RAILS[0], y)], .029, .031, matter='worn', soft=.03, furrows=(3, .006, 12))
    p = soft([(0, .60, y-.34, .058), (0, .74, y-.16, .036), (0, .85, y-.05, .027)], 7); body.way(on(p[:, 0], p[:, 1], p[:, 2]), p[:, 3], up=(0, 1, 0), soft=.06, flutes=5, deep=.004)
    for s in (-1, 1): p = soft([(0, .83, y-.07, .027), (s*.055, .91, y-.03, .020), (s*.13, .965, y-.008, .019), (s*.23, .995, y, .020), (s*.32, 1.0, y, .012)], 6); body.way(on(p[:, 0], p[:, 1], p[:, 2]), p[:, 3], up=(0, 1, 0), soft=.035)
    p = soft([(.24, tip-.05, .06), (.42, tip-.32, .036), (.66, tip-.72, .026), (.86, y+.36, .024), (.97, y+.10, .025), (1.0, y, .030)], 7); body.way(at(15, NAVE-p[:, 0], p[:, 1]), p[:, 2], up=(0, 0, 1), soft=.05, flutes=5, deep=.004)
    # Cups for the gardens, each on a bent stalk.
    for s, y, d, r in SOCKETS:
        c = on(s*(.335+r), d, y); axis = np.array([-.50, .84, s*.20]); axis /= np.linalg.norm(axis); p = soft([on(s*.20, d-.10, y-.36), on(s*.33, d-.06, y-.30), c-axis*r*1.25, c-axis*r*.80], 7); body.way(p, np.linspace(.062, .040, len(p)), up=(0, 1, 0), soft=.07, flutes=5, deep=.004)
        body.turned([(0, -.78*r), (.45*r, -.66*r), (.80*r, -.30*r), (.98*r, .12*r), (.95*r, .36*r)], [.026, .020, .016, .014, .017], middle=c, axis=axis, soft=.02, flutes=14, deep=.006)
    return body

EYES = [(6.25, 13.50, .335), (3.35, 12.56, .125), (3.05, 14.14, .105), (10.35, 14.17, .135)]
RAILS = (1.0, 12.10)


def gills(steps=(18, 4), rolled=5):
    """Two rows of leaves beside the rib, stacked like the gills of a fish: pleated fans of shell, each grown from one foot, hanging a little, the free edge curled round a thread of bronze.
    Points, normals, triangles, and which of them are bronze."""
    chance = np.random.default_rng(3); P, N, F, M, first = [], [], [], [], 0; nq, nr = steps; q, r = np.meshgrid(np.linspace(-1.35, 1.35, nq+1), np.linspace(0, 1, nr+1), indexing='ij'); rows = np.arange(7.52, 9.42, .128)
    for s in (-1, 1):
        for k, y in enumerate(rows):
            much = np.sin(np.pi*(k+1.4)/(len(rows)+1.8))**.65; wide = (.345+.012*chance.normal())*much; own = chance.uniform(0, TAU); lean = chance.normal(0, .05); q_ = q+lean
            pleat = np.cos(q*11.5+own*.2); edge = wide*(1+.030*np.cos(q*11.5+own*.2)+.05*np.sin(q*2.3+own))*(.80+.20*np.cos(q*1.1)); R = .035+(edge-.035)*r
            side = s*(.205+R*np.cos(q_)); deep = .355+.02*np.sin(own)+R*np.sin(q_)*.86; up = y+chance.normal(0, .006)-.115*r**2*much+.0075*pleat*r**.8*much+.030*r**5*much+.02*np.sin(q+own)*r; p = on(side, deep, up)
            n = np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1)); n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9); n *= np.sign(n[..., 1].mean()); i = np.arange((nq+1)*(nr+1)).reshape(nq+1, nr+1); quad = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); thick = (.0055-.0035*r)[..., None]
            for d in (1, -1):
                t = np.concatenate([quad[:, [0, 1, 2]], quad[:, [0, 2, 3]]]); a, b, c = (p.reshape(-1, 3)[t[:, j]] for j in range(3)); flip = (np.cross(b-a, c-a)*n.reshape(-1, 3)[t[:, 0]]*d).sum(1).mean() < 0; P.append((p+n*thick*d).reshape(-1, 3)); N.append((n*d).reshape(-1, 3)); F.append((t[:, ::-1] if flip else t)+first); M.append(np.zeros(len(P[-1]), int)); first += len(P[-1])
            way = p[:, -1]; ahead = np.gradient(way, axis=0); ahead /= np.linalg.norm(ahead, axis=1, keepdims=True); one = np.cross(ahead, (0, 1., 0)); one /= np.linalg.norm(one, axis=1, keepdims=True); two = np.cross(one, ahead); w = np.arange(rolled)*TAU/rolled; m = np.cos(w)[None, :, None]*one[:, None]+np.sin(w)[None, :, None]*two[:, None]
            P.append((way[:, None]+m*(.0068+.002*np.sin(np.linspace(0, 9, len(way))+own)[:, None, None])).reshape(-1, 3)); N.append(m.reshape(-1, 3)); i = np.arange(nq)[:, None]*rolled+np.arange(rolled)[None]; j = np.arange(nq)[:, None]*rolled+(np.arange(rolled)[None]+1) % rolled
            F.append(np.concatenate([np.stack([i, j, j+rolled], -1).reshape(-1, 3), np.stack([i, j+rolled, i+rolled], -1).reshape(-1, 3)])+first); M.append(np.ones(len(P[-1]), int)); first += len(P[-1])
    return np.concatenate(P), np.concatenate(N), np.concatenate(F), np.concatenate(M)


def threads(low=BEGIN, high=TOP):
    """Glass in two furrows on the face of the rib: the nerves that come up from the window. Rows of (points, half thickness)."""
    y = np.linspace(low, high, int((high-low)/.16)+1); return [(on(s*(.020+.010*np.sin(TAU*(y-BEGIN)/BAY*3+s)), .665+.004*np.sin(TAU*(y-BEGIN)/BAY*5), y), .0085) for s in (-1, 1)]
