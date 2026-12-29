"""Collects the solids of the Stargazer: flat numpy arrays, one heap for each surface. No Blender in here, so that a hundred thousand parts take seconds.

A corner has a place and a normal in metres, a place on its texture, and four marks between 0 and 1:
tone (.5 is the paint as it comes), wear (1 is an edge that people and dust have polished), grime (1 is a corner that nobody cleans) and seed (another number for each part)."""
import numpy as np

TILE = 32.                              # one side of the tileable textures, metres
SURFACES = 'plates', 'works', 'bronze', 'glass', 'lamp', 'deck', 'name'
SMALL = 2.6                             # boxes and tubes below this size are left out on small computers, metres
MARKS = 4


def unit(v): return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class Heap:
    """All corners and quads of one surface."""
    def __init__(self): self.places, self.normals, self.flat, self.marks, self.quads, self.many = [], [], [], [], [], 0

    def add(self, places, normals, flat, marks, quads):
        places = np.asarray(places, float).reshape(-1, 3); n = len(places)
        self.places.append(places); self.normals.append(np.asarray(normals, float).reshape(-1, 3)); self.flat.append(np.asarray(flat, float).reshape(-1, 2))
        self.marks.append(np.broadcast_to(np.asarray(marks, float).reshape(-1, MARKS), (n, MARKS))); self.quads.append(np.asarray(quads).reshape(-1, 4)+self.many)
        self.many += n

    def arrays(self): return [np.concatenate(a) for a in (self.places, self.normals, self.flat, self.marks, self.quads)]


def _box():
    """The unit box that stands on z = 0: which corner, how far drawn in by the bevel, and the normal. The underside is never seen."""
    corners = np.array([(-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)]); at, inset, normal, quads = [], [], [], []
    for x, y in corners: at.append((x, y, 1)); inset.append((-2*x, -2*y, 0)); normal.append((0, 0, 1))
    quads.append((0, 1, 2, 3))
    for i in range(4):
        j = (i+1) % 4; way = corners[i]+corners[j]; first = len(at)
        for corner, high in ((i, 0), (j, 0), (j, 1), (i, 1)): at.append((*corners[corner], high)); inset.append((0, 0, -high)); normal.append((*way, 0))
        quads += [(first, first+1, first+2, first+3), (first+3, first+2, j, i)]
    return np.array(at, float), np.array(inset, float), np.array(normal, float), np.array(quads)

BOX = _box()


class Yard:
    """Where everything is built. What is small goes to heaps of its own, "plates small" and so on."""
    def __init__(self, seed=7): self.heaps = {name+size: Heap() for size in ('', ' small') for name in SURFACES}; self.rnd = np.random.default_rng(seed)

    def sorted(self, surface, small, many, corners, places, normals, flat, marks, quads):
        """Adds MANY equal parts with so many CORNERS each to the heap that fits their size."""
        for size, some in (('', ~small), (' small', small)):
            if not some.any(): continue
            pick = lambda a, wide: a.reshape(many, corners, wide)[some].reshape(-1, wide); n = int(some.sum())
            self.heaps[surface+size].add(pick(places, 3), pick(normals, 3), pick(flat, 2), pick(marks, MARKS), (quads[some]-np.nonzero(some)[0][:, None, None]*corners+np.arange(n)[:, None, None]*corners).reshape(-1, 4))

    def boxes(self, surface, foot, along, up, out, size, bevel=.06, tone=.5, grime=0., taper=1.):
        """Many boxes at once. FOOT is the middle of the underside; ALONG, UP and OUT are the directions of the three SIZES. TAPER makes the outer end smaller."""
        foot, along, up, out, size = (np.atleast_2d(np.asarray(a, float)) for a in (foot, along, up, out, size)); n = max(map(len, (foot, along, up, out, size)))
        foot, along, up, out, size = (np.broadcast_to(a, (n, 3)) for a in (foot, along, up, out, size)); at, inset, normal, quads = BOX; k = len(at)
        bevel = np.minimum(np.broadcast_to(bevel, n)[:, None], .32*size.min(1, keepdims=True))[:, None]
        narrow = np.where(at[None, :, 2:] > .5, np.broadcast_to(taper, n)[:, None, None], 1.)
        local = at[None]*size[:, None]; local[..., :2] *= narrow; local = local+inset[None]*bevel
        axes = np.stack([along, up, out], 1); places = foot[:, None]+np.einsum('nki,nij->nkj', local, axes); normals = np.einsum('ki,nij->nkj', normal, axes)
        side = np.abs(normal[None, :, 0]) > .5; flat = np.where(np.abs(normal[None, :, 2:]) > .5, local[..., :2], np.where(side[..., None], local[..., [1, 2]], local[..., [0, 2]]))
        flat = flat/TILE+self.rnd.random((n, 1, 2)); marks = np.empty((n, k, MARKS)); marks[..., 0] = np.broadcast_to(tone, n)[:, None]
        marks[..., 1] = np.where(at[:, 2] > .5, np.where(np.abs(normal[:, 2]) > .5, .25, 1.), 0.)[None]; marks[..., 2] = np.where(at[:, 2] > .5, grime, .75)
        marks[..., 3] = self.rnd.random((n, 1)); self.sorted(surface, (size.max(1) < SMALL) & (surface != 'lamp'), n, k, places, normals, flat, marks,
            np.where((np.einsum('ni,ni->n', np.cross(along, up), out) > 0)[:, None, None], quads, quads[:, ::-1])+np.arange(n)[:, None, None]*k)

    def tubes(self, surface, start, end, radius, sides=6, narrow=1., tone=.5):
        """Many straight tubes at once. NARROW is the radius at the end, measured in radii at the start."""
        start, end = np.atleast_2d(np.asarray(start, float)), np.atleast_2d(np.asarray(end, float)); n = max(len(start), len(end)); start, end = np.broadcast_to(start, (n, 3)), np.broadcast_to(end, (n, 3))
        radius = np.broadcast_to(radius, n)[:, None, None]; way = unit(end-start); long = np.linalg.norm(end-start, axis=1)
        across = unit(np.cross(way, np.where(np.abs(way[:, 1:2]) > .8, [[1., 0, 0]], [[0, 1., 0]]))); other = np.cross(way, across)
        a = np.linspace(0, 2*np.pi, sides+1); ring = np.cos(a)[None, :, None]*across[:, None]+np.sin(a)[None, :, None]*other[:, None]
        places = np.stack([start[:, None]+ring*radius, end[:, None]+ring*radius*narrow], 1); normals = np.stack([ring, ring], 1)
        flat = np.stack(np.broadcast_arrays(np.array([0, 1.])[None, :, None]*long[:, None, None]/TILE, a[None, None]*radius/TILE), -1)+self.rnd.random((n, 1, 1, 2))
        marks = np.stack(np.broadcast_arrays(np.broadcast_to(tone, n)[:, None], .3, 0., self.rnd.random((n, 1))), -1); marks = np.repeat(marks, 2*(sides+1), 1)
        k = np.arange(sides); quads = np.stack([k, k+1, k+sides+2, k+sides+1], 1)
        self.sorted(surface, np.broadcast_to(radius.ravel() < .13, n), n, 2*(sides+1), places, normals, flat, marks, quads[None]+np.arange(n)[:, None, None]*2*(sides+1))

    def pipe(self, surface, points, radius, sides=8, tone=.5):
        """One bent pipe through POINTS."""
        p = np.asarray(points, float); way = unit(np.gradient(p, axis=0)); across = np.cross(way[0], (0, 1, 0) if abs(way[0, 1]) < .8 else (1, 0, 0)); rows = []
        for w in way: across = unit(across-w*(across@w)); rows.append((across, np.cross(w, across)))
        rows = np.array(rows); a = np.linspace(0, 2*np.pi, sides+1); ring = np.cos(a)[None, :, None]*rows[:, :1]+np.sin(a)[None, :, None]*rows[:, 1:]
        radius = np.broadcast_to(radius, len(p))[:, None, None]; long = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        flat = np.stack(np.broadcast_arrays(long[:, None]/TILE, a[None]*radius[..., 0]/TILE), -1)+self.rnd.random(2)
        self.grid(surface, p[:, None]+ring*radius, ring, flat, (tone, .3, .1, self.rnd.random()))

    def grid(self, surface, places, normals, flat, marks):
        """Rows and columns of corners, joined to a sheet. Its quads are turned so that they face the way of their normals."""
        rows, columns = places.shape[:2]; i = np.arange(rows*columns).reshape(rows, columns)[:-1, :-1].ravel(); quads = np.stack([i, i+1, i+columns+1, i+columns], 1)
        p, n = places.reshape(-1, 3), np.asarray(normals).reshape(-1, 3); a, b, c, d = (p[quads[:, k]] for k in range(4))
        if (np.cross(c-a, d-b)*n[quads].sum(1)).sum() < 0: quads = quads[:, ::-1]
        marks = np.asarray(marks, float); self.heaps[surface].add(places, normals, flat, marks if marks.ndim == 1 else marks.reshape(-1, MARKS), quads)

    def turned(self, surface, middle, axis, profile, sides=48, tone=.5, start=0., end=2*np.pi, grime=0., crease=.5, wide=1.):
        """A turned part: PROFILE lists (way along the axis, radius) from the foot to the tip. Edges are sharp where the profile bends by more than CREASE. WIDE stretches it across."""
        middle, axis = np.asarray(middle, float), unit(np.asarray(axis, float)); across = unit(np.cross(axis, (1, 0, 0) if abs(axis[1]) > .8 else (0, 1, 0))); other = np.cross(axis, across)
        p = np.asarray(profile, float); step = np.diff(p, axis=0); normal = unit(np.stack([-step[:, 1], step[:, 0]], 1)); a = np.linspace(start, end, sides+1); seed = self.rnd.random(3)
        ring = np.cos(a)[:, None]*across+np.sin(a)[:, None]*other*wide; far = 0.
        for i in range(len(step)):
            ends = [normal[i], normal[i]]
            if i and np.arccos(np.clip(normal[i-1]@normal[i], -1, 1)) < crease: ends[0] = unit(normal[i-1]+normal[i])
            if i < len(step)-1 and np.arccos(np.clip(normal[i+1]@normal[i], -1, 1)) < crease: ends[1] = unit(normal[i+1]+normal[i])
            long = np.linalg.norm(step[i]); rows, normals, flat = [], [], []
            for k in range(2):
                way, r = p[i+k]; rows.append(middle+axis*way+ring*r); normals.append(unit(axis*ends[k][0]+ring*ends[k][1]))
                flat.append(np.stack([a*max(p[i][1], p[i+1][1])/TILE, np.full_like(a, (far+k*long)/TILE)], 1)+seed[:2])
            self.grid(surface, np.array(rows), np.array(normals), np.array(flat), (tone, .7 if long < 1 else .15, grime, seed[2])); far += long

    def triangles(self): return {name: 2*sum(len(q) for q in heap.quads) for name, heap in self.heaps.items()}
