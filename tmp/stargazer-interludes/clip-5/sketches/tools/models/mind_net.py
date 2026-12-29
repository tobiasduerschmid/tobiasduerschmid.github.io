"""The mind of the city: threads of living glass that have grown through its rock, its sand and its towers.

    nice uv run --offline --no-project --python 3.13 --with numpy --with scipy --with numba python tools/models/mind_net.py

The threads are cheapest ways over the finished shapes of the reef, all from one place: where a wing is laid on the asking stone. Ways that are used by many
become cheaper and are used by more, as with a slime mould that looks for food. So trunks and fine ends come by themselves.
Each point keeps how far light has to run to it, how far its branch still goes, how thick it is, and KIND: 1 lies on the way that will be the answer,
between .4 and .7 on a way that also seems to lead there, 0 leads nowhere."""
import json
import math
import struct
import sys
import types
import zlib
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree

# The shapes of the reef need Blender only to be packed, and here nothing is packed by it.
sys.modules.setdefault('bpy', types.ModuleType('bpy'))

import mind_stone as stone
import reef_ground
import reef_road
from reef_kit import fbm_at, joined, way

MODELS = Path(__file__).resolve().parents[2]/'assets/models'
# The answer: over the sand, up at the foot of the arch, over its back and down again, just below the way that the road will take. js/reef-mind-road.mjs bends the road like this.
ANSWER = np.array([(17.5, -22., 61.5), (20., -22., 57.), (25., -22., 51.), (30., -21., 45.), (32.5, -17., 41.5), (32.4, -10., 38.4), (31., -4.6, 36.4), (29., -1.6, 33.2), (25., -.8, 29.5), (20.8, -3.4, 25.), (18.3, -11., 19.5), (17., -21., 16.5), (12.5, -25., 10.5)])
RIVALS = [np.array([(12., 60.), (5., 55.), (0., 47.), (-2., 38.), (0., 29.), (2., 22.)]), np.array([(19., 58.), (19., 48.), (17., 40.), (13., 33.), (11., 25.)]), np.array([(27., 62.), (38., 55.), (44., 45.), (43., 33.), (38., 22.)])]
ROOT = 20                               # as in js/reef-mind-light.mjs
LOW, HIGH, CELL = np.array([-62., -31., -20.]), np.array([62., 20., 88.]), 1.5


def load(name):
    """The shapes that tools/models/reef_store.py has written: points, triangles, and how open each point is."""
    data = zlib.decompress((MODELS/f'{name}.bin').read_bytes()); long = struct.unpack('<I', data[:4])[0]; head = json.loads(data[4:4+long]); at = 4+long; rows, out = {}, {}
    for part in head['parts']:
        kind = np.dtype(part['type']); size = part['count']*kind.itemsize; v = np.frombuffer(data, np.uint8, size, at).reshape(kind.itemsize, -1).T.copy().view(kind).ravel(); at += size
        if part['steps']: v = np.add.accumulate(v.reshape(-1, part['steps']), axis=0, dtype=kind).ravel()
        rows[part['name']] = v
    for mesh in head['about']['meshes']:
        name = mesh['name']; back = rows[name+' index'].astype(np.int64); high = np.cumsum(back == 0)-(back == 0)
        out[name] = (np.array(mesh['low'])+rows[name+' position'].reshape(-1, 3)/65535*mesh['size'], (high-back).reshape(-1, 3), rows[name+' light'].reshape(-1, 4)[:, 0]/255.)
    return head['about'], out

def scattered(p, t, open_, each, dice, least=.0):
    """Points on a surface, one for about EACH square metres, not in its hidden corners."""
    e = p[t]; n = np.cross(e[:, 1]-e[:, 0], e[:, 2]-e[:, 0]); area = np.linalg.norm(n, axis=1)/2; seen = open_[t].mean(1) > least; w = area*seen
    many = int(w.sum()/each); k = dice.choice(len(t), many, p=w/w.sum()); a, b = dice.random((2, many)); flip = a+b > 1; a, b = np.where(flip, 1-a, a), np.where(flip, 1-b, b)
    return e[k, 0]+a[:, None]*(e[k, 1]-e[k, 0])+b[:, None]*(e[k, 2]-e[k, 0]), n[k]/np.maximum(2*area[k], 1e-9)[:, None]

def sparse(p, n, apart):
    _, first = np.unique(np.floor(p/apart).astype(int), axis=0, return_index=True); return p[first], n[first]

def quarter(axis_to, turn):
    """As js/city.mjs turns a storey: first about y, then so that y points along AXIS_TO."""
    c, s = math.cos(turn), math.sin(turn); spin = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]); a = np.asarray(axis_to, float); a = a/np.linalg.norm(a); v = np.cross((0, 1., 0), a); k = 1/(1+a[1])
    cross = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return (np.eye(3)+cross+cross@cross*k)@spin

def houses(about, parts, dice):
    """All towers as js/city.mjs puts them together, as points, and the places in them where threads end."""
    points, facing, ends, whole = [], [], [], []
    def add(name, at, scale, turn, lean, each, least=0.):
        p, t, o = parts[name+'-1']; scale = np.broadcast_to(scale, 3); m = quarter((lean[0], 1, lean[1]), turn); q = (p*scale)@m.T+at; got = scattered(q, t, o, each, dice, least); whole.append(scattered(q, t, o, .035, dice)[0])
        points.append(got[0]); facing.append(got[1]); return got[0]
    for i, tower in enumerate(about['towers']):
        foot, lean, turn, storeys = np.array(tower['foot']), tower['lean'], tower['turn'], tower['storeys']; kind, size, first = storeys[0]; low = first[1]-about['deep'][kind]*size*.9; girth = min(1.25, size)
        add('foot', foot, girth, turn, lean, .10); add('stem', foot, (girth, low-foot[1], girth), turn, lean, .05, 0.)
        for k, (kind, size, at) in enumerate(storeys):
            got = add(kind, np.array(at), size, turn+k*5*math.pi/12, lean, .12); ends.append(got[dice.choice(len(got), 20)])
        got = add('spire', np.array(tower['top']), storeys[-1][1], turn, lean, .06, 0.); ends.append(got[[got[:, 1].argmax()]])
    for x, y, z, size, turn, _ in about['old']:
        got = add('old', np.array((x, y, z)), size, turn, (0, 0), .2); ends.append(got[dice.choice(len(got), 2)])
    return np.concatenate(points), np.concatenate(facing), np.concatenate(ends), np.concatenate(whole)

def joined_up(p, noise, reach, neighbours, dice):
    """Which points lie beside each other, and what it costs to grow from one to the other."""
    far, near = cKDTree(p).query(p, neighbours+1, distance_upper_bound=reach); a = np.repeat(np.arange(len(p)), neighbours); b = near[:, 1:].ravel(); d = far[:, 1:].ravel(); ok = np.isfinite(d); a, b, d = a[ok], b[ok], d[ok]
    lo, hi = np.minimum(a, b), np.maximum(a, b); _, one = np.unique(lo*len(p)+hi, return_index=True); a, b, d = lo[one], hi[one], d[one]
    # Many small steps are cheaper than one long one, so that threads lie close to what they grow through.
    return a, b, d, (d+.55*d*d)*(.45+1.3*noise[a])*(1+.7*dice.random(len(a)))

def grown(count, a, b, cost, starts, ends, gain, rounds=4):
    """The ways from any of STARTS to all ENDS, after ROUNDS in which used ways became cheaper. Returns for each point the one before it, and how many ways run through it."""
    price = cost.copy(); order = None
    for turn in range(rounds):
        net = coo_matrix((np.r_[price, price], (np.r_[a, b], np.r_[b, a])), shape=(count, count)).tocsr(); far, before, _ = dijkstra(net, indices=starts, return_predecessors=True, min_only=True)
        used = np.zeros(count); reached = ends[np.isfinite(far[ends])]; np.add.at(used, reached, 1); order = np.argsort(-np.where(np.isfinite(far), far, -1))
        for i in order:
            if used[i] and before[i] >= 0: used[before[i]] += used[i]
        flow = np.where(before[b] == a, used[b], np.where(before[a] == b, used[a], 0)); price = np.where(flow > 0, cost/(1+gain*flow**.33), cost)
    return before, used, order

def branches(before, used, order):
    """Cuts the tree into lines: each goes from where it leaves a thicker one to its own end."""
    children = {}
    for i in order[::-1]:
        if used[i] and before[i] >= 0: children.setdefault(before[i], []).append(i)
    heads = [i for i in np.flatnonzero(used) if before[i] < 0]; lines, waiting = [], [(None, h) for h in heads]
    while waiting:
        root, i = waiting.pop(); line = ([root] if root is not None else [])+[i]
        while i in children:
            after = sorted(children[i], key=lambda k: -used[k]); waiting += [(i, k) for k in after[1:]]; i = after[0]; line.append(i)
        if len(line) > 1: lines.append(np.array(line))
    return lines

def nearest_on_top(p, plan, tree, usable):
    """For places seen from above the point that lies there, under the open sky if possible."""
    out = []
    for x, z in plan:
        near = np.array(tree.query_ball_point((x, z), 1.6)); near = near[usable[near]]
        if len(near): out.append(near[np.argmax(p[near, 1]-.8*np.hypot(p[near, 0]-x, p[near, 2]-z))])
    return np.array(out)


def network():
    dice = np.random.default_rng(12); about, parts = load('reef-city'); bed = reef_ground.build(12)[:2]; ground = [(shape.p, shape.t, shape.paint['light'][:, 0]) for shape in bed]; stalk = reef_road.lines(); stalk = joined(stalk.parts)
    rock = scattered(*ground[0], .14, dice, .08); sand = scattered(*ground[1], .3, dice, .15); links = scattered(*parts['links'], .10, dice); walls = scattered(*parts['walls'], .3, dice); stalks = scattered(stalk.p, stalk.t, np.ones(len(stalk.p)), .03, dice)
    keep = [(p[ok], n[ok]) for p, n in (rock, sand) for ok in [np.all((p > LOW) & (p < HIGH), axis=1) & ~((p[:, 2] < -14))]]
    town, facing, ends, solid_town = houses(about, parts, dice)
    # Under the asking stone and up in it.
    angle, tall = dice.uniform(-math.pi, math.pi, 42000), np.where(dice.random(42000) < .55, dice.uniform(15., 20.8, 42000), dice.uniform(1.2, 20.8, 42000)); d = .04; at = stone.surface(angle, tall, False); n = np.cross(stone.surface(angle, tall+d, False)-at, stone.surface(angle+d, tall, False)-at); n /= np.linalg.norm(n, axis=1, keepdims=True); n *= np.sign((n*np.stack([np.sin(angle), 0*angle, np.cos(angle)], -1)).sum(1, keepdims=True))
    whole = np.concatenate([at]+[scattered(*shape, .045, dice)[0] for shape in ground]+[s[0] for s in (links, walls, stalks)]+[solid_town])
    sets = [sparse(*s, apart) for s, apart in ((keep[0], .46), (keep[1], .55), ((town, facing), .30), (links, .28), (walls, .5), (stalks, .25))]; on_stone = sparse(at, n, .095)
    p = np.concatenate([on_stone[0]]+[s[0] for s in sets]); n = np.concatenate([on_stone[1]]+[s[1] for s in sets]); own = len(on_stone[0]); ground_from, ground_to = own, own+len(sets[0][0])+len(sets[1][0])
    # Nothing of the ground lies inside the stone.
    inside = np.zeros(len(p), bool); y = p[own:, 1]-stone.FOOT[1]; flat = p[own:]-stone.middle(np.clip(y, 0, stone.TALL)); inside[own:] = (np.hypot(flat[:, 0], flat[:, 2]) < stone.girth(np.arctan2(flat[:, 0], flat[:, 2]), np.clip(y, 0, stone.TALL*.99))-.1) & (y < stone.TALL)
    print(len(p), 'points,', own, 'on the stone', flush=True)
    noise = np.clip(.5+.9*fbm_at(p, 5., 3, 71), 0, 1)*.6+.4*np.clip(.5+.9*fbm_at(p, .9, 2, 72), 0, 1)
    noise[:own] = np.clip(.5+1.5*fbm_at(p[:own], .75, 3, 73), 0, 1.4)
    a, b, d, cost = joined_up(p, noise, 1.35, 14, dice)
    # No thread hovers: wherever it runs, stone, sand, root or rope has to be near.
    solid = cKDTree(whole); far = np.max([solid.query(p[a]*(1-t)+p[b]*t, workers=4)[0] for t in (.25, .5, .75)], 0); ok = (far < np.where(a < own, .12, .24)) & ~inside[a] & ~inside[b]; a, b, d, cost = a[ok], b[ok], d[ok], cost[ok]
    # Few threads leave the stone, at its foot.
    leaves = ((a < own) != (b < own)); cost[leaves] *= 2.5
    plan = cKDTree(p[:, [0, 2]]); usable = np.zeros(len(p), bool); usable[ground_from:ground_to] = True; usable &= ~inside
    def cheaper(line, factor):
        """A way that has to be found: its cheapest course from place to place."""
        if line.shape[1] == 3: chosen = np.flatnonzero(usable); course = chosen[cKDTree(p[chosen]).query(way(line, 4.))[1]]
        else: course = nearest_on_top(p, np.stack([way(np.c_[line, 0*line[:, :1]], 5.)[:, k] for k in (0, 1)], 1), plan, usable)
        course = course[np.r_[True, np.diff(course) != 0]]; net = coo_matrix((np.r_[cost, cost], (np.r_[a, b], np.r_[b, a])), shape=(len(p),)*2).tocsr(); got = []
        far, before = dijkstra(net, indices=course[:-1], return_predecessors=True, limit=150.)
        for i, (u, v) in enumerate(zip(course[:-1], course[1:])):
            if not np.isfinite(far[i, v]): print('  no way from', p[u].round(1), 'to', p[v].round(1)); continue
            while v != u: got.append((before[i, v], v)); v = before[i, v]
        pairs = { (min(x, y), max(x, y)) for x, y in got }; chosen = np.array([(x, y) in pairs for x, y in zip(a, b)]); return course, chosen, factor
    ways = [cheaper(ANSWER, .002)]+[cheaper(r, .02) for r in RIVALS]
    for _, chosen, factor in ways: cost[chosen] *= factor
    grounds = ground_from+dice.choice(ground_to-ground_from, 2500, replace=False); high = np.flatnonzero((p[:, 0] > 33) & (p[:, 1] > -16) & usable); stonework = dice.choice(own, 620, replace=False)
    tree = cKDTree(p); ends = np.unique(np.r_[grounds, dice.choice(high, 480), stonework, tree.query(ends)[1], *[w[0] for w in ways]]); ends = ends[~inside[ends]]
    # It begins under the wing: at a dozen places of the stone.
    angle0, tall0 = stone.TOUCH; laid = np.array([(angle0+x/1.6, tall0+y) for x, y in ((-.62, .10), (-.48, -.12), (-.34, .16), (-.22, -.10), (-.08, .12), (.05, -.16), (.18, .10), (.30, -.12), (.44, .08), (.56, -.10), (.68, .10), (.0, .30))])
    starts = np.unique(cKDTree(p[:own]).query(stone.surface(laid[:, 0], laid[:, 1], False))[1])
    before, used, order = grown(len(p), a, b, cost, starts, ends, np.where(a < own, .95, 1.1))
    kind = np.zeros(len(p))
    for value, (course, _, _) in zip((1, .62, .55, .45), ways):
        i = course[-1]
        while i >= 0 and used[i]: kind[i] = max(kind[i], value); i = before[i]
    return p, n, before, used, order, kind, own, whole

def smoothed(line, sigma):
    return gaussian_filter1d(line, sigma, axis=0, mode='nearest') if len(line) > 3 else line

def packed(name, blocks, about):
    """A file that js/assets.mjs would understand, too, but with single lists instead of meshes."""
    data, lists = b'', {}
    for key, values in blocks.items(): lists[key] = { 'type':str(values.dtype), 'offset':len(data), 'count':len(values), 'size':int(np.prod(values.shape[1:])) }; data += values.tobytes(); data += b'\0'*(-len(data) % 4)
    (MODELS/f'{name}.bin').write_bytes(data); (MODELS/f'{name}.json').write_text(json.dumps({ **about, 'lists':lists }, indent=1)+'\n'); print(f'{name}: {len(data)/1e6:.2f} MB', flush=True)

def deep_root(s): return np.sqrt(s+.04)


def main():
    p, n, before, used, order, kind, own, whole = network(); run = np.zeros(len(p))
    for i in order[::-1]:
        if used[i] and before[i] >= 0: run[i] = run[before[i]]+np.linalg.norm(p[i]-p[before[i]])
    end = run.copy()
    for i in order:
        if used[i] and before[i] >= 0: end[before[i]] = max(end[before[i]], end[i])
    lines = branches(before, used, order); assert run[kind == 1].max() > 80, 'the answer has taken a short cut'
    print(len(lines), 'branches,', int(used.astype(bool).sum()), 'points, farthest', round(run[used > 0].max(), 1), 'm; the answer ends at', round(run[(kind == 1)].max(), 1), flush=True)
    solid = cKDTree(whole); points, numbers, starts = [], [], [0]; dice = np.random.default_rng(3)
    for line in lines:
        small = line[-1] < own and len(line) > 1; q = np.where((kind[line] > .3)[:, None], smoothed(p[line], 3.2), np.where(((used[line] > 40) & (line >= own))[:, None], smoothed(p[line], 2.), smoothed(p[line], 1.05))); far, near = solid.query(q); off = far > .10; q[off] += (whole[near[off]]-q[off])*(1-.10/far[off])[:, None]; q[0] = p[line[0]] if before[line[0]] < 0 else q[0]; lift = smoothed(n[line], 1.5); q = q+lift/np.maximum(np.linalg.norm(lift, axis=1, keepdims=True), .3)*(.012 if small else .05)
        thick = used[line].astype(float); thick[0] = thick[min(1, len(line)-1)]; thick = gaussian_filter1d(thick, 2, mode='nearest') if len(line) > 3 else thick
        k = kind[line].copy(); k[0] = k[min(1, len(line)-1)]; e = end[line].copy(); e[0] = e[min(1, len(line)-1)]
        points.append(q); numbers.append(np.c_[deep_root(run[line])/ROOT, deep_root(e)/ROOT, k, np.clip(thick**.36/16, 0, 1)]); starts.append(starts[-1]+len(line))
    # A branch begins in the middle of the thicker one that it leaves.
    joint = {}
    for line, q in zip(lines, points): joint.update({ i:x for i, x in zip(line[1:], q[1:]) })
    for line, q in zip(lines, points):
        if line[0] in joint:
            shift = joint[line[0]]-q[0]; fade = np.clip(1-np.arange(len(q))/4., 0, 1)[:, None]; q += shift*fade
    points, numbers = np.concatenate(points), np.concatenate(numbers); print('thickest', used.max())
    # The same as light in space, for whatever is near a thread: how strong, how far to it, how far its branch goes, and its kind.
    size = np.ceil((HIGH-LOW)/CELL).astype(int); big = np.array(np.meshgrid(*[np.arange(s) for s in size], indexing='ij')).reshape(3, -1).T; middle = LOW+(big+.5)*CELL
    far, near = cKDTree(points).query(middle, 24, distance_upper_bound=4.6, workers=4); ok = np.isfinite(far); near = np.where(ok, near, 0); far = np.where(ok, far, 9.)
    weight = np.exp(-(far/np.where(numbers[near, 2] > .99, 2.1, 1.25))**2)*(numbers[near, 3]**1.2*1.1+.05+.16*numbers[near, 2]**2+.35*(numbers[near, 2] > .99)*(numbers[near, 0] > 4.5/ROOT))*ok; pick = np.exp(-(far/.9)**2)*(.05+numbers[near, 3]+2*(numbers[near, 2] == 1))*ok; whole = np.maximum(pick.sum(1), 1e-30)[:, None]
    field = np.c_[np.clip(weight.sum(1)*1.1, 0, 1), (pick[..., None]*numbers[near][..., :3]).sum(1)/whole]; field[~ok.any(1), 0] = 0
    # The answer also shines up on the road that comes to lie above it. There KIND is .9: only the finished answer shines so far.
    above = way(np.array([(12.7, -4.7, 69.6), (15, -2.6, 61.5), (20, -.4, 56.5), (25.5, 1.3, 51), (29.5, 2.3, 44), (31, 2.4, 37), (29.5, 1.9, 30), (25, .6, 23), (18.5, -1.4, 15.5), (11., -3.5, 8.9)]), .5); told = numbers[:, 2] > .99
    far, _ = cKDTree(above).query(middle, distance_upper_bound=7., workers=4); _, near = cKDTree(points[told]).query(middle, workers=4); lit = np.clip((6.6-far)/2.2, 0, 1)*.60; ok = np.isfinite(far) & (lit > field[:, 0]*.8); field[ok] = np.c_[lit[ok], numbers[told][near[ok]][:, :2], np.full(ok.sum(), .9)]
    field = np.round(field*255).astype(np.uint8).reshape(*size, 4).transpose(2, 1, 0, 3)
    # The stone: how far its surface stands out, how open it is, and the threads just below it.
    up, around = 400, 300; u = np.linspace(-math.pi, math.pi, around+1)[:-1]; angle = stone.TOUCH[0]+.35+u-.62*np.sin(u); fine = np.linspace(1., stone.TALL*.9995, 4000); crowd = np.cumsum(.22+np.exp(-((fine-17.9)/2.)**2)); tall = np.interp(np.linspace(crowd[0], crowd[-1], up), crowd, fine)
    net = stone.surface(angle[None], tall[:, None]); out = np.linalg.norm((net-stone.middle(np.broadcast_to(tall[:, None], net.shape[:2])))[..., [0, 2]], axis=-1); soft = lambda s: gaussian_filter1d(gaussian_filter1d(out, s, axis=0, mode='nearest'), s, axis=1, mode='wrap')
    openness = np.clip(.72+(out-soft(3))*7+(out-soft(14))*2.2, 0, 1); dense_p, dense_n = [], []
    for s, e, l in zip(starts[:-1], starts[1:], lines):
        if l[0] >= own: continue
        for i in range(s, e-1): t = np.linspace(0, 1, 6)[:-1, None]; dense_p.append(points[i]*(1-t)+points[i+1]*t); dense_n.append(numbers[i]*(1-t)+numbers[i+1]*t)
    dense_p, dense_n = np.concatenate(dense_p), np.concatenate(dense_n); base = stone.surface(angle[None], tall[:, None], False).reshape(-1, 3); far, near = cKDTree(dense_p).query(base, 10, workers=4)
    thick = .010+.05*dense_n[near, 3]; line_ = np.exp(-(far/thick)**2).max(1); wide = (np.exp(-(far/.10)**2)*(.35+1.2*dense_n[near, 3])).max(1); w = np.exp(-(far/.12)**2)+1e-9; mean = lambda k: (w*dense_n[near, k]).sum(1)/w.sum(1)
    shell = np.round(np.clip(np.c_[line_, wide, mean(0)*ROOT/4, openness.ravel()], 0, 1)*255).astype(np.uint8); high = np.round(out/4*65535).clip(0, 65535).astype(np.uint16).ravel()
    packed('mind', { 'points':points.astype(np.float32), 'numbers':np.round(numbers*65535).astype(np.uint16), 'starts':np.array(starts, np.uint32), 'field':field.reshape(-1, 4), 'stone':high, 'shell':shell }, {
        'low':LOW.tolist(), 'cell':CELL, 'cells':size.tolist(), 'root':ROOT, 'stone':{ 'around':around, 'up':up, 'foot':stone.FOOT.tolist(), 'tall':stone.TALL, 'touch':list(stone.TOUCH), 'at':stone.surface(*stone.TOUCH, False).tolist() }, 'angles':angle.round(5).tolist(), 'heights':tall.round(4).tolist() })


if __name__ == '__main__': main()
