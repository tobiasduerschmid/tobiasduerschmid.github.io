"""What lives in the reef: several shapes of every kind, each in two degrees of detail, and the places where they have found light, food or shade.

    tools/models/blend.sh light tools/models/reef_life.py

Two attributes: "light" (open sky, light from above, how thin the flesh is, how near to a growing tip) and "life" (how far from the foot, for what sways;
a number for each blade; where across the blade; chance)."""
import math


import numpy as np
from scipy.spatial import cKDTree

from reef_kit import Shape, ball, fbm_at, joined, lathe, light, normals, sheet, smooth, tube, way
from reef_plan import ROAD, ROUTE, between, gardens, towers

TAU = 2*math.pi


def alive(shape, thin=0., tip=0., foot=0., blade=0., across=.5):
    n = len(shape.p); shape.painted('soft', np.c_[np.broadcast_to(thin, n), np.broadcast_to(tip, n), np.zeros(n), np.zeros(n)]); shape.painted('life', np.c_[np.broadcast_to(foot, n), np.broadcast_to(blade, n), np.broadcast_to(across, n), np.zeros(n)]); return shape

def leaf(dice, root, ahead, up, long, wide, n, foot, tall):
    """One blade: narrow at the root, waved along its edges, torn here and there. FOOT is the height of its root in the plant, which is TALL metres high."""
    q = np.linspace(0, 1, n); ahead = ahead/np.linalg.norm(ahead); side = np.cross(ahead, up); side /= np.linalg.norm(side)+1e-9; out = np.cross(side, ahead); hang = dice.uniform(.1, .5); line = root+np.outer(q*long, ahead)-np.outer(hang*long*q**2, (0, 1., 0)); turn = dice.uniform(-1.2, 1.2)*q
    half = wide*np.sin(np.pi*np.clip(q*.94+.05, 0, 1)**.62)**.8; tear = [np.where(dice.random(n) < .16, dice.uniform(.35, .8, n), 1.) for _ in (0, 1)]; wave = dice.uniform(0, TAU, 2); net = []
    for s in (-1., -.45, .0, .45, 1.):
        w = half*s*(tear[0] if s < -.5 else tear[1] if s > .5 else 1.); ruffle = .55*wide*abs(s)**2*np.sin(q*long*9./max(wide*6, .4)+wave[int(s > 0)]); a = np.cos(turn)[:, None]*side+np.sin(turn)[:, None]*out; b = np.cos(turn)[:, None]*out-np.sin(turn)[:, None]*side; net.append(line+a*w[:, None]+b*ruffle[:, None])
    net = np.array(net).transpose(1, 0, 2); m = 5; return alive(sheet(net), .9-.35*(np.tile(np.abs(np.linspace(-1, 1, m)) < .1, n)), np.repeat(q, m), np.repeat((foot+q*long*.8)/tall, m), dice.random(), np.tile(np.linspace(0, 1, m), n))

def kelp(dice, fine, kind):
    parts = []
    if kind < 2:                                                # ropes with a blade and a float at every knot
        tall = 9.
        for k in range(2+kind):
            lean = dice.normal(size=2)*.35; high = tall*dice.uniform(.6, 1.); stem = way([(0, -.2, 0), (lean[0]*.4+.1*k, high*.35, lean[1]*.4), (lean[0]*1.1, high*.7, lean[1]*.9), (lean[0]*1.6, high, lean[1]*1.6)], .5 if fine else 1.4); t = stem[:, 1].clip(0)/tall
            parts.append(alive(tube(stem, np.linspace(.022, .009, len(stem)), 5 if fine else 3), .2, t.mean(), 0, k/5)); body = parts[-1]; body.paint['life'][:, 0] = body.p[:, 1].clip(0)/tall
            y = .5
            while y < high:
                at = np.array([np.interp(y, stem[:, 1], stem[:, i]) for i in range(3)]); a = dice.random()*TAU; d = np.array([math.cos(a), dice.uniform(.2, .7), math.sin(a)]); size = .55+.6*math.sin(math.pi*min(1, y/high*.9+.08))
                if fine: parts.append(alive(ball(.028, 8).scaled(1, 1.7, 1).moved(*(at+d*.05)), .5, .3, y/tall, dice.random()))
                parts.append(leaf(dice, at+d*.07, d, np.array([0, 1., 0]), .85*size, .075*size, 8 if fine else 4, y, tall)); y += dice.uniform(.14, .27) if fine else .42
    else:                                                       # a short stalk with long straps
        tall = 3.6; stem = way([(0, -.15, 0), (.05, .35, .02), (.02, .75, .06)], .2); parts.append(alive(tube(stem, np.linspace(.045, .03, len(stem)), 6), .1)); parts[-1].paint['life'][:, 0] = parts[-1].p[:, 1].clip(0)/tall
        for k in range(9 if kind == 2 else 6): a = k*2.4+dice.normal()*.3; d = np.array([.35*math.cos(a), 1., .35*math.sin(a)]); parts.append(leaf(dice, stem[-1], d, np.array([math.sin(a), 0, -math.cos(a)]), dice.uniform(1.7, 3.2), .12 if kind == 2 else .21, 18 if fine else 8, .75, tall))
    return joined(parts)

def fan(dice, fine, kind):
    """A flat net of branches that stands across the current. It grows towards whatever place is still free."""
    high = (1.5, 1.1, 1.8, 1.3)[kind]; many = 900 if fine else 260; goals = dice.random((many*3, 2))*(2*high, 1.15*high)-(high, 0); r = np.hypot(goals[:, 0]/(.62+.13*kind), goals[:, 1]-.52*high)/(.55*high); goals = goals[(r < .92+.18*np.sin(np.arctan2(goals[:, 1]-.5*high, goals[:, 0])*(5+kind))) & (goals[:, 1] > .12)][:many]
    step = .035 if fine else .075; nodes, parent = [np.array([0., -.05])], [-1]; nodes += [np.array([0., k*step]) for k in range(1, 4)]; parent += [0, 1, 2]; goals = list(goals)
    for _ in range(150):
        if not len(goals): break
        g = np.array(goals); d, i = cKDTree(np.array(nodes)).query(g); pull = {}
        for k in np.flatnonzero(d < 6*step): pull.setdefault(i[k], []).append((g[k]-nodes[i[k]])/max(d[k], 1e-6))
        if not pull: break
        for i_, v in pull.items(): v = np.mean(v, 0)+dice.normal(size=2)*.12; nodes.append(nodes[i_]+v/np.linalg.norm(v)*step); parent.append(i_)
        d, _ = cKDTree(np.array(nodes)).query(g); goals = [q for q, far in zip(g, d) if far > 1.15*step]
    n = len(nodes); load = np.ones(n)
    for i in range(n-1, 0, -1): load[parent[i]] += load[i]
    p = np.array(nodes); bow = .16*high; at = np.c_[p[:, 0], p[:, 1], -bow*(p[:, 0]/high)**2+.03*fbm_at(np.c_[p*3, 0*p[:, 0]], 1., 2, kind)]; thick = .0042*load**.42+(.0010 if fine else .003); parts = []
    for i in range(1, n):
        a, b = at[parent[i]], at[i]; d = b-a; s = np.cross(d, (0, 0, 1.)); s /= np.linalg.norm(s)+1e-9; o = np.array([0, 0, 1.]); ring = [(math.cos(k*TAU/3), math.sin(k*TAU/3)) for k in range(3)]
        parts.append(Shape(np.array([a+(s*x+o*y)*min(thick[parent[i]], thick[i]*1.5) for x, y in ring]+[b+(s*x+o*y)*thick[i] for x, y in ring]), [(k, (k+1) % 3, 3+(k+1) % 3) for k in range(3)]+[(k, 3+(k+1) % 3, 3+k) for k in range(3)]))
    whole = joined(parts); tip = np.repeat(np.clip(1-np.log(load[1:])/5, 0, 1), 6); return alive(whole, .35, tip, whole.p[:, 1].clip(0)/2.2, 0.)

def branching(dice, fine, kind):
    """Stony branches that fork again and again, thick or thin, with pale growing ends."""
    parts = []; spread, thin, levels, long = ((.55, .72, 5, .17), (.42, .80, 5, .13), (.75, .70, 4, .20), (.35, .78, 5, .19))[kind]
    def grow(at, d, r, length, level):
        d = d/np.linalg.norm(d); end = at+d*length; bow = at+d*length*.5+dice.normal(size=3)*length*.06; line = np.array([at, bow, end]) if level else np.array([at, bow, at+d*length*.86, end]); radii = [r, r*.92, r*.86] if level else [r, r*.95, r*.85, r*.3]
        parts.append(alive(tube(line, radii, 6 if fine else 3), .15, 0.)); part = parts[-1]; part.paint['soft'][:, 1] = 0 if level else np.clip(((part.p-at)@d)/length, 0, 1)
        if level:
            turn = dice.random()*TAU
            for k in range(3 if dice.random() < .4 else 2):
                a = turn+k*TAU/(2 if k < 2 else 3)+dice.normal()*.3; side = np.cross(d, (0, 1., .1)); side /= np.linalg.norm(side)+1e-9; other = np.cross(d, side); grow(end, d+(side*math.cos(a)+other*math.sin(a))*spread*dice.uniform(.7, 1.2)+(0, .22, 0), r*thin, length*dice.uniform(.78, .98), level-1)
    for k in range(4 if kind != 2 else 3): a = k*TAU/4+dice.random(); grow(np.array([.05*math.cos(a), -.04, .05*math.sin(a)]), np.array([.7*math.cos(a), 1., .7*math.sin(a)]), .030*(1.3 if kind in (2, 3) else 1), long, levels-(0 if fine else 2))
    return joined(parts)

def plates(dice, fine, kind):
    """Shelves that grow over each other, each reaching for the light past the one above."""
    parts = []; n, m = (12, 44) if fine else (5, 18)
    for k in range(5+kind*2):
        r = dice.uniform(.22, .52)*(1-.05*k); a = np.linspace(0, TAU, m, endpoint=False); q = np.linspace(.0, 1, n)[:, None]; ph = dice.random(4)*TAU; edge = r*(1+.20*np.sin(3*a+ph[0])+.12*np.sin(7*a+ph[1])+.05*np.sin(13*a+ph[2])); dish = .10+.16*dice.random()
        top = np.stack([edge*q*np.cos(a), dish*r*2*q**2+.018*np.sin(q*30+2*np.sin(2*a+ph[3]))*q+.02*np.sin(9*a+ph[1])*q**3, edge*q*np.sin(a)], -1); under = top.copy(); under[..., 1] -= .012+.05*(1-q)**2; under[0, :, 1] -= .10
        whole = sheet(np.concatenate([under[:-1], (under[-1:]+top[-1:])/2*(1.012, 1, 1.012), top[::-1]]), round_v=True); alive(whole, .25, np.r_[np.repeat(q[:-1, 0], m), np.ones(m), np.repeat(q[::-1, 0], m)]**4); place = whole.turned('z', dice.uniform(-24, 24)).turned('x', dice.uniform(-24, 24)); d = dice.random()*TAU; parts.append(place.moved(.26*math.cos(d)*(k > 0), .05+.085*k, .26*math.sin(d)*(k > 0)))
    return joined(parts)

def sponge(dice, fine, kind):
    """Pipes, barrels and vases: walls full of small openings round a hollow in which the water rises."""
    parts = []; steps = 26 if fine else 10
    for k in range((7, 1, 4, 11)[kind]):
        high, wide, open_ = ((.62, .062, .62), (.75, .30, .66), (.5, .16, .85), (.28, .035, .55))[kind]; high *= dice.uniform(.5, 1.1); wide *= dice.uniform(.8, 1.2); a, far = k*2.4, (0 if k == 0 else (.10+.035*k)*(.62 if kind == 3 else 1)*(1.6 if kind == 2 else 1)); ribs = (0, 16, 9, 0)[kind]; ph = dice.random()*TAU
        flare = (1.05, .92, 1.7, 1.1)[kind]; prof = [(.62*wide, -.06), (.85*wide, high*.12), (wide, high*.45), (wide*flare, high*.86), (wide*flare*.98, high*.97), (wide*flare*.86, high), (wide*flare*open_, high*.95), (wide*open_*.8, high*.6), (.02*wide, high*.35)]
        shape = lathe(way(np.c_[prof, np.zeros(len(prof))], .02 if fine else .12)[:, :2].clip((.002, -1)), steps, wobble=lambda a, i: 1+(.09*np.abs(np.sin(ribs*a/2+ph)) if ribs else 0)+.05*np.sin(3*a+.35*i+ph)); shape.p += fbm_at(shape.p+k, .11, 2, 5)[:, None]*.05*wide
        alive(shape, .30, smooth(.8, 1., shape.p[:, 1]/high)); parts.append(shape.turned('z', -dice.uniform(3, 16)*math.cos(a)*(k > 0)).turned('x', dice.uniform(3, 16)*math.sin(a)*(k > 0)).moved(far*math.cos(a), 0, far*math.sin(a)))
    return joined(parts)

def tuft(dice, fine, kind):
    """Turf: short soft threads and small blades that share one foot."""
    parts = []; many, high, wide = ((46, .20, .006), (26, .30, .013), (60, .13, .005), (18, .42, .010))[kind]; many = many if fine else many//3; wide = wide if fine else wide*2.4
    for k in range(many):
        a, r = dice.random()*TAU, .10*math.sqrt(dice.random())*(1+kind*.2); h = high*dice.uniform(.5, 1.1); o = np.array([math.cos(a), 0, math.sin(a)]); q = np.linspace(0, 1, 5 if fine else 3)[:, None]; line = o*r+q*(0, h, 0)+o*(q**2)*h*dice.uniform(.2, .8); s = np.array([-math.sin(a), 0, math.cos(a)])*wide; w = (1-q**2.5)+.1
        parts.append(alive(sheet(np.stack([line-s*w, line+s*w], 1)), .8, np.repeat(q[:, 0], 2), np.repeat(q[:, 0]*h/.42, 2), dice.random(), np.tile((0, 1.), len(q))))
    return joined(parts)

def mound(dice, fine, kind):
    """Slow old growth: a dome with folds that wind over it, or with knobs."""
    shape = ball(1., 52 if fine else 18); d = shape.p.copy(); wind = np.sin(17*(d[:, 0]+.35*fbm_at(d, .45, 2, 3+kind))+13*fbm_at(d, .6, 2, 9+kind)) if kind < 2 else np.maximum(0, 1.2-cKDTree(dice.normal(size=(90, 3))/1.).query(d*1.2)[0]*3)
    shape.p = d*(1+.16*fbm_at(d, .8, 3, kind)+(.035 if kind < 2 else .10)*wind)[:, None]*(.34, .20, .30); return alive(shape, .1, smooth(-.3, .9, wind)*.6)

def boulder(dice, fine, kind):
    """A piece that has broken from a column: flat faces, worn corners."""
    shape = ball(1., 44 if fine else 14); d = shape.p.copy(); faces = dice.normal(size=(13, 3)); faces /= np.linalg.norm(faces, axis=1, keepdims=True); reach = dice.uniform(.62, 1., 13); t = np.min(reach/np.maximum(d@faces.T, .08), 1); shape.p = d*np.minimum(t, 1.35)[:, None]*(1., .62+.1*kind, .8); shape.p += fbm_at(shape.p, .5, 3, kind)[:, None]*d*.05; return alive(shape)

KINDS = { 'kelp':(kelp, 4), 'fan':(fan, 4), 'branch':(branching, 4), 'plate':(plates, 3), 'sponge':(sponge, 4), 'tuft':(tuft, 4), 'mound':(mound, 3), 'boulder':(boulder, 4) }


def finished(shape, rays):
    leafy = shape.paint['soft'][:, 0] > .45; got = light(shape, rays=rays, reach=1.6, lift=.004)
    if leafy.any():                                             # thin blades have no inside: count what is free on both sides
        back = light(shape, rays=rays, reach=1.6, lift=.004, at=(shape.p, -normals(shape))); got = np.where(leafy[:, None], np.maximum(got, back)*.6+.4*np.minimum(got, back), got)
    shape.painted('light', np.c_[got[:, 0], got[:, 1].clip(0, 1), shape.paint['soft'][:, 0], shape.paint['soft'][:, 1]]); return shape


# ---------------------------------------------------------------- places
def places(dice):
    """For every kind and shape: x, y, z, the direction it grows in, its turn, its size, a number."""
    import reef_ground
    rock, sand, *_ = reef_ground.build(rays=32); found = {}; houses = towers(); feet = np.array([(t['x'], t['z']) for t in houses])
    def scattered(shape, many):
        e = shape.p[shape.t]; n = np.cross(e[:, 1]-e[:, 0], e[:, 2]-e[:, 0]); area = np.linalg.norm(n, axis=1); near = reef_ground.from_route(e.mean(1)); chance = area*(np.exp(-near/16)+.02); i = dice.choice(len(area), many, p=chance/chance.sum()); u, v = dice.random((2, many)); flip = u+v > 1; u, v = np.where(flip, 1-u, u), np.where(flip, 1-v, v)
        p = e[i, 0]+(e[i, 1]-e[i, 0])*u[:, None]+(e[i, 2]-e[i, 0])*v[:, None]; return p, n[i]/area[i, None], shape.paint['light'][shape.t[i, 0]], near[i]
    def keep(kind, p, grows, size, room, most, apart):
        """Drops what stands too close to its like, to a house, or in the way of the camera and the road."""
        chosen, taken = [], np.zeros((0, 3)); shapes = KINDS[kind][1]
        for k in range(len(p)):
            if len(chosen) >= most: break
            reach = size[k]*room
            if min(np.linalg.norm(between(p[k]+grows[k]*h*reach, ROUTE)) for h in (0, .5, 1)) < 1.5+(.8 if kind == 'kelp' else .25*reach): continue
            if kind == 'kelp' and (min(np.linalg.norm(between(p[k]+(0, h*reach, 0), ROAD)) for h in (0, .5, 1)) < 5.5 or np.hypot(*(feet-p[k][[0, 2]]).T).min() < 6.5): continue
            if np.hypot(*(feet-p[k][[0, 2]]).T).min() < .7: continue
            if len(taken) and np.linalg.norm(taken-p[k], axis=1).min() < apart*size[k]: continue
            chosen.append(k); taken = np.vstack([taken, p[k]])
        for s in range(shapes): found[f'{kind}-{s}'] = [[*(round(float(v), 3) for v in (*p[k], *grows[k], dice.random()*TAU, size[k])), round(float(dice.random()), 3)] for k in chosen[s::shapes]]
        print(kind, len(chosen), flush=True)
    up = np.array([0, 1., 0]); lean = lambda n, share: (lambda v: v/np.linalg.norm(v, axis=1, keepdims=True))(n*share+up*(1-share)); lot = lambda n, low, high: low+(high-low)*dice.random(n)**1.7; patch = lambda p, scale, seed: fbm_at(p, scale, 3, seed)
    p, n, l, near = scattered(rock, 26000)
    ok = (n[:, 1] > .75) & (l[:, 1] > .45) & (patch(p, 9., 1) > .10) & (p[:, 1] > -27); q = p[ok]; keep('kelp', q, np.tile(up, (len(q), 1)), lot(len(q), .55, 1.25), 9., 230, .9)
    ok = (np.abs(n[:, 1]) < .55) & (l[:, 0] > .35) & (patch(p, 6., 2) > .0); q = p[ok]; keep('fan', q, lean(n[ok], .55), lot(len(q), .5, 1.35), 1.4, 420, .55)
    ok = (n[:, 1] > .35) & (l[:, 1] > .5) & (patch(p, 5., 3) > .02); q = p[ok]; keep('branch', q, lean(n[ok], .5), lot(len(q), .7, 2.), .8, 620, .42)
    ok = (n[:, 1] > .1) & (l[:, 1] > .4) & (patch(p, 6., 4) > .06); q = p[ok]; keep('plate', q, lean(n[ok], .45), lot(len(q), .7, 2.2), .6, 420, .5)
    ok = (l[:, 1] < .62) & (l[:, 0] > .2) & (patch(p, 4., 5) > .05); q = p[ok]; keep('sponge', q, lean(n[ok], .6), lot(len(q), .7, 1.9), .8, 460, .3)
    ok = l[:, 0] > .3; q = p[ok][::-1]; keep('mound', q, lean(n[ok][::-1], .9), lot(len(q), .5, 2.2), .3, 620, .5)
    p, n, l, near = scattered(rock, 60000); ok = (n[:, 1] > .2) & (l[:, 1] > .2) & (near < 24) & (patch(p, 2.5, 6) > -.12); q = p[ok]; keep('tuft', q, lean(n[ok], .5), lot(len(q), .7, 2.1), .3, 3600, .10)
    p, n, l, near = scattered(sand, 5000); close = l[:, 0] < .93; ok = close | (dice.random(len(p)) < .06); q = p[ok]; keep('boulder', q, lean(n[ok], .5)+dice.normal(size=(ok.sum(), 3))*.25, lot(len(q), .08, .9), .6, 620, .5)
    # The gardens: along every terrace groups of twelve plants, then a gap to swim through. Each terrace has its own crop.
    for x, z, first, wide, many in gardens():
        for k in range(many):
            r = first+(k-.5)*wide if k else first*.72; crop, size = (('kelp-2', .42), ('branch-0', 1.5), ('kelp-3', .40), ('fan-1', .8), ('kelp-2', .5), ('sponge-0', 1.4))[k % 6]; groups = max(2, round(r*TAU/7.5))
            for g in range(groups):
                for q in range(12):
                    a = (g+.08+.84*q/12)/groups*TAU+.35*k; at = np.array([[x+r*math.cos(a), z+r*math.sin(a)]]); own = reef_ground.heights(at)[0]
                    if own[0] > own[1]-.1 or own[1] < -900: continue
                    found[crop].append([round(float(v), 3) for v in (at[0, 0], own[1]-.03, at[0, 1], dice.normal()*.04, 1, dice.normal()*.04, dice.random()*TAU if crop != 'fan-1' else -a, size*dice.uniform(.85, 1.12), dice.random())])
    return found


if __name__ == '__main__':
    from reef_store import store
    dice = np.random.default_rng(21); made = {}
    for name, (make, shapes) in KINDS.items():
        for s in range(shapes):
            for fine in (1, 0): made[f'{name}-{s}-{1-fine}'] = finished(make(np.random.default_rng(100+s), fine, s), 40 if fine else 20)
    store('reef-life', made, { 'places':places(dice) }, ('light', 'life'), 60)
