"""Two hands that really hold each other: works out how the fingers of the big one and the little one lie, on the very surfaces that the browser draws.

    tools/models/blend.sh light tools/models/pair_hands.py [folder for clay pictures from eight sides]      three to four minutes

A hand is posed exactly as js/pair-arms.mjs poses it. Every finger closes joint by joint until its skin meets the skin of the other hand (nearest triangle, not nearest corner).
Result: assets/models/pair-hold.json. All frames are right-handed and in metres. The frame of the hold is that of the big hand: origin in its wrist, y the back of the hand, z towards its fingers.
The big one gives its left hand, the little one its right."""
import json
import sys
from pathlib import Path

import bpy                                   # before numpy, it brings its own
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).resolve().parent
SKETCHES = HERE.parents[1]; CLIP4 = SKETCHES.parent/'borrowed/clip-4/assets/models'
THUMB = np.array([1.30, 1.26, .735])         # builder-arms.mjs: how the two thumbs are shaped in their own frame
FIRST = [3 + 3*i for i in range(6)]
SMALL, BIG = .62, 1.25


# ---- turning ---------------------------------------------------------------------------------------------------------
def rot(axis, a):
    c, s = np.cos(a), np.sin(a); return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis], float)
def frame(r, t=(0, 0, 0)): m = np.eye(4); m[:3, :3] = r; m[:3, 3] = t; return m
def quaternion(r):
    """x y z w of a rotation."""
    k = np.array([[r[0, 0] - r[1, 1] - r[2, 2], 0, 0, 0], [r[0, 1] + r[1, 0], r[1, 1] - r[0, 0] - r[2, 2], 0, 0], [r[0, 2] + r[2, 0], r[1, 2] + r[2, 1], r[2, 2] - r[0, 0] - r[1, 1], 0], [r[2, 1] - r[1, 2], r[0, 2] - r[2, 0], r[1, 0] - r[0, 1], r[0, 0] + r[1, 1] + r[2, 2]]])/3
    w, v = np.linalg.eigh(k); q = v[:, np.argmax(w)]; return q*np.sign(q[3] or 1)


# ---- the model -------------------------------------------------------------------------------------------------------
def stored(name, which):
    row = next(m for m in json.loads((CLIP4/f'{name}.json').read_text())['meshes'] if m['name'] == which); data = (CLIP4/f'{name}.bin').read_bytes()
    read = lambda part: np.frombuffer(data, part['type'], part['count']*part.get('size', 1), part['offset']).reshape(-1, part.get('size', 1))
    return {key: read(part) for key, part in row['attributes'].items()}, read(row['index']).reshape(-1, 3)

class Limb:
    """The right arm from the elbow on, in the pose that the fingers get. FINGER, PALM and FORE stretch the bones across, in depth and along: a child has a short and round hand."""
    bones = json.loads((CLIP4/'builder.json').read_text())['bones']
    def __init__(self, size, mirrored, finger=(1, 1, 1), palm=(1, 1, 1), fore=(1, 1, 1)):
        self.size, self.mirrored = size, mirrored; self.finger, self.palm, self.fore = (np.array(v, float) for v in (finger, palm, fore))
        part, faces = stored('recording-swimmer', 'operator'); points, at = np.unique(part['position'], axis=0, return_index=True)[:2]; same = np.unique(part['position'], axis=0, return_inverse=True)[1].ravel()
        slot, held = part['bones'][at].astype(int), part['held'][at]/255.; share = np.where(slot >= 3, held, 0).sum(1); keep = (points[:, 0] > 0) & (share > .999); new = np.full(len(points), -1); new[keep] = np.arange(keep.sum())
        f = new[same[faces]]; self.faces = f[(f >= 0).all(1)]; self.points, self.slot, self.held = np.c_[points[keep].astype(float), np.ones(keep.sum())], slot[keep], held[keep]; self.of = np.argmax(self.held*(self.slot >= 0), 1); self.main = self.slot[np.arange(len(self.slot)), self.of]
        if mirrored: self.faces = self.faces[:, ::-1]
        rest = [frame(np.array(b['axes']).T, b['at']) for b in self.bones]; self.away = [np.linalg.inv(m) for m in rest]; self.local = [rest[i] if b['parent'] < 0 else self.away[b['parent']]@rest[i] for i, b in enumerate(self.bones)]
        for i in range(2, 21):
            # A joint moves with the bone that carries it.
            self.local[i] = self.local[i].copy(); self.local[i][:3, 3] *= self.fore if i == 2 else self.palm if (i - 3) % 3 == 0 else (THUMB[2] if (i - 3)//3 in (0, 5) else 1.)*self.finger[2]
        self.fan = [np.arctan2(self.local[k][0, 2], self.local[k][2, 2]) for k in FIRST]
    def shape(self, i):
        return (THUMB if (i - 3)//3 in (0, 5) else np.ones(3))*self.finger
    def turns(self, fingers):
        """The turn of every finger bone in its own frame. A finger: spread, and the bend of three joints. A thumb: swing, tilt, roll, and the bend of two."""
        out = {}
        for d, p in enumerate(fingers):
            k = FIRST[d]
            if d in (0, 5): side = -1 if d == 0 else 1; out[k] = self.local[k][:3, :3].T@rot('y', side*p[0])@rot('x', p[1])@rot('z', -side*p[2])
            else: out[k] = rot('y', p[0])@rot('x', p[1])
            out[k + 1], out[k + 2] = rot('x', p[-2]), rot('x', p[-1])
        return out
    def skin(self, fingers, wrist=np.eye(3)):
        """The points of forearm and hand in the frame of the hand, in metres. WRIST: turn of the hand against the forearm."""
        by = self.turns(fingers); m = np.zeros((25, 4, 4)); hand = np.eye(4); fore = hand@np.linalg.inv(self.local[2]@frame(wrist)); scaled = lambda v: np.diag([*v, 1.]); m[3] = m[4] = fore@scaled(self.fore)@self.away[1]
        half = (np.eye(3) + wrist)/2; u, _, v = np.linalg.svd(half); m[5] = fore@self.local[2]@frame(u@v)@scaled(self.palm)@self.away[2]; m[6] = hand@scaled(self.palm)@self.away[2]; world = {2: hand}
        for i in range(3, 21):
            world[i] = world[self.bones[i]['parent']]@self.local[i]@frame(by[i]); s = np.eye(4); s[[0, 1, 2], [0, 1, 2]] = self.shape(i); m[i + 4] = world[i]@s@self.away[i]
        p = np.einsum('kb,kbij,kj->ki', self.held, m[self.slot], self.points)[:, :3]*self.size
        if self.mirrored: p = p*[-1, 1, 1]
        return p


# ---- touching --------------------------------------------------------------------------------------------------------
class Skin:
    def __init__(self, points, faces): self.points, self.tree = points, BVHTree.FromPolygons([Vector(p) for p in points], faces.tolist())
    def depth(self, points, far=.05):
        """How far each point lies outside (positive) or inside."""
        out = np.full(len(points), far)
        for i, p in enumerate(points):
            q, n, _, d = self.tree.find_nearest(Vector(p), far)
            if q is not None: out[i] = d if (Vector(p) - q).dot(n) >= 0 else -d
        return out

def moved(points, place): return points@place[:3, :3].T + place[:3, 3]

def closes(gap, start, end, press=.0004, steps=14):
    """Goes from START towards END until the gap is gone, then finds the very angle. None where nothing is met."""
    a = start
    if gap(a) < -press: return a
    for t in np.linspace(0, 1, steps)[1:]:
        b = start + (end - start)*t
        if gap(b) < -press:
            for _ in range(9):
                c = (a + b)/2
                if gap(c) < -press: b = c
                else: a = c
            return a
        a = b
    return None


def lay(limb, fingers, digit, other, place, wrist, easy, starts, target=None, press=.0005, free=(), rounds=300, links=(0, 1, 2), hold=1.):
    """Lays a finger or a thumb so that its pad rests on the skin of the other hand (on TARGET, if one is given), nothing of it goes through OTHER or FREE, and its joints stay near the EASY pose.
    Tries several STARTS and keeps the best. LINKS: which links are asked for collisions."""
    from scipy.optimize import minimize
    k = FIRST[digit] + 4; thumb = digit in (0, 5); watch = np.flatnonzero(np.isin(limb.main, [k + j for j in links])); every, watch = watch, watch[::3]; tip = limb.main[watch] == k + 2; n = 5 if thumb else 4      # one corner in three is enough to search, all of them to judge
    low, high = (np.array([-1.3, -.3, -.3, -.3, -.3]), np.array([1.2, 1.5, 2.2, 1.35, 1.1])) if thumb else (np.array([-.45, -.75, -.25, -.25]), np.array([.45, 1.3, 1.4, 1.1]))
    # The pad: skin of the last link that looks to the palm side.
    last = limb.bones[FIRST[digit] + 2]; own = (limb.points[watch][:, :3] - last['at'])@np.array(last['axes']).T; pad = tip & (own[:, 1] < -.003) & (own[:, 2] > .45*last['long']) & (own[:, 2] < .95*last['long']); easy = np.array(easy, float)
    if target is not None: q, normal = (np.array(v) for v in other.tree.find_nearest(Vector(target))[:2])
    def points(a): f = [list(x) for x in fingers]; f[digit] = list(a); return moved(limb.skin(f, wrist), place)[watch]
    size = limb.size/1.25
    def cost(a):
        b = np.clip(a, low, high); p = points(b); d = other.depth(p, .04); e = hold*6e4*max(d[pad].min() + .3*press, 0)**1.0/size + 6e7*20*np.mean(np.minimum(d + press, 0)**2)/size**2 + .8*np.sum((b - easy)**2) + 40*np.sum((a - b)**2)
        if target is not None: e += 3e5*np.sum((p[pad].mean(0) - q - normal*.006)**2)
        for skin in free: e += 6e7*20*np.mean(np.minimum(skin.depth(p, .02) - .0004, 0)**2)/size**2
        return e
    found = []
    for start in starts:
        best = minimize(cost, np.array(start, float), method='Nelder-Mead', options=dict(maxfev=rounds, initial_simplex=np.array([start] + [np.array(start) + .20*np.eye(n)[i] for i in range(n)]), xatol=5e-4, fatol=1e-3)); found.append((best.fun, np.clip(best.x, low, high)))
    fun, a = min(found, key=lambda f: f[0]); d = other.depth(points(a), .04); f = [list(x) for x in fingers]; f[digit] = list(a); deep = other.depth(moved(limb.skin(f, wrist), place)[every], .04); return a.tolist(), dict(cost=round(float(fun), 2), deepest=round(-1e3*float(deep.min()), 2), pad=round(1e3*float(d[pad].min()), 2))


def close_finger(limb, fingers, digit, other, place, wrist, ends, order=(1, 2, 3), press=.0004):
    """Bends one finger joint by joint until its skin meets OTHER. PLACE brings the hand into the frame of OTHER."""
    k = FIRST[digit] + 4; out = [list(f) for f in fingers]; thumb = digit in (0, 5); reached = []
    for joint in order:
        at = joint + 1 if thumb else joint; watch = np.isin(limb.main, [k + j for j in range(joint - 1, 3)])
        def gap(angle, only=None):
            f = [list(x) for x in out]; f[digit][at] = angle; p = moved(limb.skin(f, wrist), place)[watch if only is None else only]; return other.depth(p).min()
        found = closes(gap, out[digit][at], ends[joint - 1], press)
        out[digit][at] = ends[joint - 1] if found is None else found; reached.append(found is not None)
    return out, reached


# ---- the hold --------------------------------------------------------------------------------------------------------
CHILD = dict(finger=[1.12, 1.12, .78], palm=[1.05, 1.20, .92], fore=[1.18, 1.18, 1.])         # childForm in js/pair-arms.mjs
YAW, UP, TIP, BENT = .08, .184, .10, .10         # how the small hand is turned against the big one, how far beyond the big wrist its palm lies, how it is tipped and its wrist bent
EASY = [-.25, .95, 1.2, .75, .40]                # a big thumb that comes round from the side

def hold():
    big, small, still = Limb(BIG, True), Limb(SMALL, False, **CHILD), np.eye(4); bent = rot('x', BENT)
    B = [[.9, .1, .6, .1, .05]] + [[-.62*f, .20, .26, .22] for f in big.fan[1:5]] + [[.9, .1, .6, .1, .05]]; S = [[.70, -.1, .6, .10, .05]] + [[-.78*f, -.6, .1, .1] for f in small.fan[1:5]] + [[.70, -.1, .6, .10, .05]]
    turn = rot('y', YAW)@np.diag([1., -1., -1.])@rot('x', TIP); palm = np.array([0, 0, .078*SMALL*CHILD['palm'][2]]); place = lambda y: frame(turn, np.array([0, y, UP]) - turn@palm)
    def part(limb, digits, points, links=(0, 1, 2)): w = np.isin(limb.main, [FIRST[d] + 4 + j for d in digits for j in links]); return Skin(points, limb.faces[w[limb.faces].all(1)])
    # Palm on palm. The big thumbs are out of the way for now.
    P = big.skin(B); thumbs = np.isin(big.main, [7, 8, 9, 22, 23, 24]); open_ = big.faces[~thumbs[big.faces].any(1)]; under = Skin(P, open_); core = small.skin(S, bent)[small.main == 6]
    y = closes(lambda y: under.depth(moved(core, place(y))).min(), -.12, -.01, press=.0012, steps=24); at = place(y)
    # The small fingers settle on the big palm and wrist, one beside the other.
    for d in (2, 3, 1, 4):
        easy = [-.78*small.fan[d], .12, .24, .20]; beside = [part(small, [o], moved(small.skin(S, bent), at), (1, 2)) for o in (d - 1, d + 1) if 1 <= o <= 4 and S[o][1] > -.59]
        S[d], how = lay(small, S, d, under, at, bent, easy, [[easy[0], -.45, .1, .1], [easy[0], -.25, .35, .2], [easy[0], .0, .0, -.1]], free=beside); print('small finger', d, how, flush=True)
    over = Skin(moved(small.skin(S, bent), at), small.faces)
    # The big fingers follow the small arm from below, easy where they do not meet it.
    for d in (1, 2, 3, 4): easy = [-.62*big.fan[d], .30, .38, .32]; B[d], how = lay(big, B, d, over, still, np.eye(3), easy, [[easy[0], -.05, .1, .1], easy], hold=.0); print('big finger', d, how, flush=True)
    # Its two thumbs close over the back of the small hand, one a little before the other.
    done, out = [], at[:3, :3]@np.array([0, 1., 0])
    for d, (x, z) in ((5, (.018, .158)), (0, (-.016, .188))):
        top = np.array([x, y, z]) + out*.07; q = over.tree.ray_cast(Vector(top), Vector(-out))[0]
        B[d], how = lay(big, B, d, over, still, np.eye(3), EASY, [EASY, [-.5, 1.25, 1.0, .9, .5], [.2, 1.0, 1.5, 1.0, .4]], target=np.array(q) if q is not None else top, free=done, rounds=340); done.append(part(big, [d], big.skin(B))); print('big thumb', d, how, flush=True)
    every = Skin(big.skin(B), big.faces)
    for d in (0, 5): S[d], how = lay(small, S, d, every, at, bent, [.55, .35, .8, .45, .35], [[.7, -.2, .6, .1, .05], [.9, .2, .8, .3, .2], [.4, -.2, .8, .3, .1]]); print('small thumb', d, how, flush=True)
    P, Q = big.skin(B), moved(small.skin(S, bent), at); deep = every.depth(Q).min(), Skin(Q, small.faces).depth(P).min(); print('deepest: small in big %.2f mm, big in small %.2f mm' % tuple(-1e3*np.array(deep))); return B, S, at, (P, big.faces), (Q, small.faces)

def on_glass():
    """The left hand of the little one flat on a pane at y = 0: palm and all six pads touch it."""
    small = Limb(SMALL, True, **CHILD); bent = rot('x', -.95); pane = Skin(np.array([[-1, 0, -1], [-1, 0, 1], [1, 0, 1], [1, 0, -1]], float), np.array([[0, 1, 2], [0, 2, 3]])); F = [[.95, -.35, .25, .05, .02]] + [[.06*f, -.30, .1, .1] for f in small.fan[1:5]] + [[.95, -.35, .25, .05, .02]]
    lean = rot('x', .10); at = frame(lean, (0, -(small.skin(F, bent)@lean.T)[small.main == 6][:, 1].min() - .0008, 0))
    for d in range(6):
        easy = [.80, .02, .25, .10, .06] if d in (0, 5) else [.04*small.fan[d], .10, .16, .10]
        F[d], how = lay(small, F, d, pane, at, bent, easy, [[.9, -.3, .25, .05, .02], [.7, -.1, .3, .2, .1]] if d in (0, 5) else [[easy[0], -.35, .1, .1], [easy[0], -.1, .25, .15]], rounds=420); print('on the glass', d, how, flush=True)
    return F, at


# ---- clay pictures, to look at a hold from all sides without the browser ---------------------------------------------
def sheet(path, skins, looks, wide=560, high=560, samples=24, scale=.34):
    import math
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=samples; s.cycles.use_denoising=True; s.render.film_transparent=False
    for p,f,c in skins:
        m=bpy.data.meshes.new('s'); m.from_pydata(p.tolist(),[],f.tolist()); m.polygons.foreach_set('use_smooth',[True]*len(m.polygons)); m.update(); a=bpy.data.materials.new('c'); a.use_nodes=True; b=next(n for n in a.node_tree.nodes if n.type=='BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=.55; m.materials.append(a); s.collection.objects.link(bpy.data.objects.new('s',m))
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; bg=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND'); bg.inputs[0].default_value=(.55,.6,.7,1); bg.inputs[1].default_value=.55
    cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=scale; eye=bpy.data.objects.new('c',cam); s.collection.objects.link(eye); s.camera=eye; sun=bpy.data.lights.new('l','SUN'); sun.energy=3.2; sun.angle=.25; lo=bpy.data.objects.new('l',sun); s.collection.objects.link(lo)
    r=s.render; r.resolution_x,r.resolution_y=wide,high; r.image_settings.file_format='PNG'; pics=[]
    for i,(way,up,to) in enumerate(looks):
        way=Vector(way).normalized(); up=Vector(up); right=up.cross(way).normalized(); up=way.cross(right); q=Matrix((right,up,way)).transposed().to_quaternion(); eye.rotation_mode='QUATERNION'; eye.rotation_quaternion=q; eye.location=Vector(to)+way*3
        lo.rotation_mode='QUATERNION'; lo.rotation_quaternion=(way*.8+up*.9-right*.5).normalized().to_track_quat('Z','Y'); r.filepath=f'{path}.{i}.png'; bpy.ops.render.render(write_still=True); im=bpy.data.images.load(r.filepath); a=np.empty(wide*high*4,np.float32); im.pixels.foreach_get(a); pics.append(a.reshape(high,wide,4)); bpy.data.images.remove(im)
    cols=min(4,len(pics)); rows=math.ceil(len(pics)/cols); out=np.ones((rows*high,cols*wide,4),np.float32)
    for i,a in enumerate(pics): r_,c_=divmod(i,cols); out[(rows-1-r_)*high:(rows-r_)*high,c_*wide:(c_+1)*wide]=a
    o=bpy.data.images.new('o',cols*wide,rows*high); o.pixels.foreach_set(out.ravel()); o.filepath_raw=path; o.file_format='PNG'; o.save()
    import os
    for i in range(len(pics)): os.remove(f'{path}.{i}.png')


if __name__ == '__main__':
    B, S, at, big, small = hold(); F, pane = on_glass(); short = lambda rows, n=4: [[round(float(x), n) for x in row] for row in rows]
    about = 'Two hands that hold each other, and a small hand flat on a pane: made by tools/models/pair_hands.py. A finger: spread, and the bend of three joints; a thumb: swing, tilt, roll, and the bend of two. PLACE brings the frame of the small hand (metres, origin in its wrist, y the back of the hand, z towards the fingers) into that of the big one. GLASS: the frame of the small hand over a pane at y = 0.'
    (SKETCHES/'assets/models/pair-hold.json').write_text(json.dumps(dict(about=about, big=short(B), small=short(S), place=short(at, 5), glass=dict(fingers=short(F), frame=short(pane, 5))), indent=1) + '\n')
    if len(sys.argv) > 1:
        c = (.0, -.04, .14); sheet(str(Path(sys.argv[1])/'pair-hold.png'), [(*big, (.8, .35, .12)), (*small, (.15, .5, .7))], [(way, (0, 1, 0) if abs(way[2]) == 1 else (0, 0, 1), c) for way in ((0, -1, 0), (.7, -1, -.2), (-.8, -.6, .5), (1, 0, 0), (-1, -.1, 0), (0, 1, 0), (0, -.5, 1), (0, -1, -.8))], scale=.52)
