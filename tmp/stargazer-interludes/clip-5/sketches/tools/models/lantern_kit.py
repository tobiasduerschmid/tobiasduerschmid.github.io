"""Solids for the lantern, made with numpy only: bars along curves, turned parts, panes. Everything is in the metres and axes of the film (y up, the city on +z).

A Heap collects parts. Every part brings four things: points, normals, `uv` in metres for the grain of the material, and a rectangle of its own (a chart) for the light
that is baked. What stands in many places is stored once, as a Group, with a list of its places. `lay_out` puts all charts side by side into one picture, so that no two
places share their light, and `write` puts everything into one small file, which js/lantern-model.mjs reads."""
import gzip
import json
import math
import zlib

import bpy
import numpy as np

TAU = 2*math.pi


def unit(v): return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

def vec(*xyz): return np.array(xyz, float)


# ---------------------------------------------------------------- sections of bars: points and normals
def flat_bar(wide, high, bevel=.004, plain=False):
    """A flat bar as it grows: no edge is sharp. BEVEL is the least by which the edges are drawn in, nearly half of the thickness is usual. PLAIN: with fewer corners, for thin bars and far ones."""
    x, y = wide/2, high/2; b = max(min(bevel, wide*.3, high*.3), min(wide, high)*.40); c = b*(1-math.sqrt(.5)); h = math.sqrt(.5)
    p = [(x-b, y), (-x+b, y), (-x+c, y-c), (-x, y-b), (-x, -y+b), (-x+c, -y+c), (-x+b, -y), (x-b, -y), (x-c, -y+c), (x, -y+b), (x, y-b), (x-c, y-c)]
    n = [(0, 1), (0, 1), (-h, h), (-1, 0), (-1, 0), (-h, -h), (0, -1), (0, -1), (h, -h), (1, 0), (1, 0), (h, h)]
    keep = [0, 1, 3, 4, 6, 7, 9, 10] if plain else range(12); return np.array(p, float)[keep], np.array(n, float)[keep]

def round_bar(radius, sides=10):
    t = np.arange(sides)*TAU/sides; n = np.c_[np.cos(t), np.sin(t)]; return n*radius, n

def profile_bar(corners, bevel=.004):
    """Any closed outline, against the clock, with broken edges."""
    c = np.asarray(corners, float); points, normals = [], []
    for i in range(len(c)):
        a, b = c[i], c[(i+1) % len(c)]; d = b-a; far = np.linalg.norm(d); d = d/far; e = min(bevel, far*.3); out = (d[1], -d[0])
        points += [a+d*e, b-d*e]; normals += [out, out]
    return np.array(points), np.array(normals)


# ---------------------------------------------------------------- curves
def smooth_way(points, step=.1, closed=False):
    """A soft curve through POINTS."""
    p = np.asarray(points, float); p = np.vstack([p[-1], p, p[:2]]) if closed else np.vstack([2*p[0]-p[1], p, 2*p[-1]-p[-2]]); out = []
    for i in range(1, len(p)-2):
        a, b, c, d = p[i-1:i+3]; many = max(2, int(np.linalg.norm(c-b)/step)); t = (np.arange(many)/many)[:, None]
        out.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return np.vstack(out + ([] if closed else [p[-2:-1]]))

def ring_way(radius, many=96, y=0., axis='y', middle=(0, 0, 0)):
    t = np.arange(many)*TAU/many; c, s = radius*np.cos(t), radius*np.sin(t); o = np.zeros(many)
    return np.stack({'y':(c, o+y, s), 'z':(c, s, o+y)}[axis], 1)+np.array(middle, float)


# ---------------------------------------------------------------- transforms
def frame(at=(0, 0, 0), z=(0, 0, 1), up=(0, 1, 0)):
    """A place whose own z axis points along Z."""
    z = unit(np.array(z, float)); up = np.array(up, float)
    if abs(unit(up)@z) > .995: up = vec(1, 0, 0) if abs(z[0]) < .9 else vec(0, 1, 0)
    x = unit(np.cross(up, z)); m = np.eye(4); m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, np.cross(z, x), z, at; return m

def turned_y(angle):
    c, s = math.cos(angle), math.sin(angle); m = np.eye(4); m[0, 0] = m[2, 2] = c; m[0, 2] = s; m[2, 0] = -s; return m

def turned_z(angle):
    c, s = math.cos(angle), math.sin(angle); m = np.eye(4); m[0, 0] = m[1, 1] = c; m[0, 1] = -s; m[1, 0] = s; return m

def ball(radius): return [(radius*math.sin(t), -radius*math.cos(t)) for t in np.linspace(0, math.pi, 15)]

def moved(x, y, z): m = np.eye(4); m[:3, 3] = x, y, z; return m


class Part:
    """One piece with one chart. GRADE: 0 is always drawn, 1 on middling and good computers, 2 only on good ones."""
    def __init__(self, points, normals, uv, faces, mask, density, grade):
        self.points, self.normals, self.uv, self.faces, self.mask, self.density, self.grade = points, normals, uv, faces, mask, density, grade
        self.low = uv.min(0); self.size = np.ceil((uv.max(0)-self.low)*density).astype(int)+1
    def moved(self, m):
        flip = np.linalg.det(m[:3, :3]) < 0
        return Part(self.points@m[:3, :3].T+m[:3, 3], self.normals@m[:3, :3].T, self.uv, self.faces[:, ::-1] if flip else self.faces, self.mask, self.density, self.grade)
    def in_chart(self, at, turned, scale):
        """Where its points lie in the light picture, in points of that picture, when its chart begins AT."""
        local = (self.uv-self.low)*self.density*scale; return (local[:, ::-1] if turned else local)+at+.5


class Group:
    """Parts that stand together in many places. Their charts form one block."""
    def __init__(self, parts): self.parts = parts


class Heap:
    """Parts of one material, and groups with their places. DENSITY says how many points of the light picture one metre gets."""
    def __init__(self, density=48.):
        self.parts, self.copies, self.density, self._group = [], [], density, None

    def add(self, points, normals, uv, faces, polish=0., growth=0., lamp=0., enamel=0., density=None, grade=0):
        """FACES are triangles. They are turned so that they look where their normals point.
        Four marks tell the film what a place is: POLISH bright from hands, GROWTH old and overgrown, LAMP a tiny light, ENAMEL the colour of a little planet."""
        points, normals, uv, faces = np.asarray(points, float), unit(np.asarray(normals, float)), np.asarray(uv, float), np.asarray(faces, int)
        a, b, c = (points[faces[:, i]] for i in range(3)); away = np.cross(b-a, c-a); keep = np.linalg.norm(away, axis=1) > 1e-12
        faces, away = faces[keep], away[keep]; wrong = (away*normals[faces].sum(1)).sum(1) < 0; faces[wrong] = faces[wrong][:, ::-1]
        mask = np.tile([polish, growth, lamp, enamel], (len(points), 1)).astype(float)
        self.parts.append(Part(points, normals, uv, faces, mask, density or self.density, grade)); return self

    # ------------------------------------------------ solids
    def bar(self, way, section, up=(0, 1, 0), closed=False, size=None, caps=True, **marks):
        """SECTION moved along WAY. Its own y axis stays as near to UP as it can. UP may change along the way, SIZE may too."""
        way = np.asarray(way, float); n = len(way); p, q = section; k = len(p)
        ahead = unit(np.roll(way, -1, 0)-np.roll(way, 1, 0)) if closed else unit(np.gradient(way, axis=0)); up = np.broadcast_to(np.asarray(up, float), way.shape)
        side = unit(np.cross(up, ahead)); lift = np.cross(ahead, side); size = np.ones(n) if size is None else np.broadcast_to(size, n)
        run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([way, way[:1]]), axis=0), axis=1))]; girth = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([p, p[:1]]), axis=0), axis=1))]
        rows, cols = np.arange(n+1) % n if closed else np.arange(n), np.arange(k+1) % k
        x, y, nx, ny = p[cols, 0], p[cols, 1], q[cols, 0], q[cols, 1]
        points = way[rows, None]+(side[rows, None]*x[None, :, None]+lift[rows, None]*y[None, :, None])*size[rows, None, None]
        normals = side[rows, None]*nx[None, :, None]+lift[rows, None]*ny[None, :, None]
        uv = np.stack(np.broadcast_arrays(run[:len(rows), None], girth[None]), -1); self._grid(points, normals, uv, **marks)
        if caps and not closed:
            for at, sign in ((0, -1.), (n-1, 1.)):
                ends = way[at]+(side[at]*p[:, :1]+lift[at]*p[:, 1:])*size[at]
                self.add(np.vstack([ends, ends.mean(0)]), np.tile(ahead[at]*sign, (k+1, 1)), np.vstack([p, p.mean(0)]), [(i, (i+1) % k, k) for i in range(k)], **marks)
        return self

    def _grid(self, points, normals, uv, **marks):
        rows, cols = points.shape[:2]; i, j = np.meshgrid(np.arange(rows-1), np.arange(cols-1), indexing='ij'); a = (i*cols+j).ravel()
        faces = np.r_[np.c_[a, a+1, a+cols+1], np.c_[a, a+cols+1, a+cols]]; self.add(points.reshape(-1, 3), normals.reshape(-1, 3), uv.reshape(-1, 2), faces, **marks); return self

    def surface(self, function, rows, cols, sides=1, **marks):
        """A curved sheet: FUNCTION(u, v) gives places for grids of numbers from 0 to 1. SIDES: which way it looks, 1 or -1."""
        u, v = np.meshgrid(np.linspace(0, 1, rows+1), np.linspace(0, 1, cols+1), indexing='ij'); points = function(u, v); normals = unit(np.cross(np.gradient(points, axis=0), np.gradient(points, axis=1)))*sides
        long, wide = (np.linalg.norm(np.diff(points, axis=k), axis=-1).sum(k).max() for k in (0, 1)); return self._grid(points, normals, np.stack([u*long, v*wide], -1), **marks)

    def turned(self, profile, at=None, steps=48, sharp=38., start=0., sweep=TAU, **marks):
        """A part from the lathe round the z axis of AT. PROFILE: (radius, height), with the material on its left."""
        at = np.eye(4) if at is None else at; p = np.asarray(profile, float); d = np.diff(p, axis=0); long = np.linalg.norm(d, axis=1); own = np.c_[d[:, 1], -d[:, 0]]/np.maximum(long, 1e-9)[:, None]
        limit = math.cos(math.radians(sharp)); t = start+np.linspace(0, sweep, steps+1); rows, first = [], 0
        # Neighbouring pieces that meet softly share their normals. A sharp edge begins a new strip.
        for k in range(len(d)):
            if k == len(d)-1 or own[k]@own[k+1] < limit: rows.append((first, k)); first = k+1
        run = np.r_[0, np.cumsum(long)]; wide = max(p[:, 0].max()*sweep, 1e-3)
        for a, b in rows:
            q = p[a:b+2]; n = np.vstack([own[a], *(own[k]+own[k+1] for k in range(a, b)), own[b]]); n = unit(n)
            points = np.stack([q[:, 0, None]*np.cos(t), q[:, 0, None]*np.sin(t), np.broadcast_to(q[:, 1, None], (len(q), len(t)))], -1)
            normals = np.stack([n[:, 0, None]*np.cos(t), n[:, 0, None]*np.sin(t), np.broadcast_to(n[:, 1, None], (len(q), len(t)))], -1)
            uv = np.stack(np.broadcast_arrays(run[a:b+2, None], t[None]/TAU*wide), -1); self._grid(points@at[:3, :3].T+at[:3, 3], normals@at[:3, :3].T, uv, **marks)
        return self

    def strut(self, a, b, radius, out, flat=.62, grade=1, **marks):
        """A thin bar that has grown between two others: it is widest where it flows into them, as bone is. OUT is the direction in which it is flat."""
        t = np.array([0, .10, .28, .72, .90, 1])[:, None]; p, n = round_bar(radius, 6)
        return self.bar(np.asarray(a)*(1-t)+np.asarray(b)*t, (p*[1, flat], unit(n*[flat, 1])), up=out, size=[2.1, 1.35, 1.02, 1.02, 1.35, 2.1], caps=False, grade=grade, **marks)

    def lamps(self, places, outs, radius=.009):
        """Tiny lamps that sit in the metal, one at each of PLACES, looking along OUTS."""
        for place, out in zip(np.atleast_2d(places), np.atleast_2d(outs)): self.turned([(radius*math.cos(t), radius*math.sin(t)) for t in np.linspace(0, math.pi/2, 4)], frame(place, out), steps=8, sharp=60, lamp=1., grade=1)
        return self

    # ------------------------------------------------ copies
    def put(self, other, *places):
        """Everything in OTHER, once or at each of PLACES."""
        if len(places) > 1:
            other._group = other._group or Group(other.flat()); self.copies += [(other._group, m) for m in places]; return self
        m = places[0] if places else np.eye(4); self.parts += [part.moved(m) for part in other.parts]; self.copies += [(group, m@own) for group, own in other.copies]; return self

    def flat(self): return self.parts+[part.moved(m) for group, m in self.copies for part in group.parts]
    def graded(self, grade):
        """The same heap, with nothing in it drawn on computers below GRADE."""
        for part in self.parts: part.grade = max(part.grade, grade)
        return self
    def triangles(self): return sum(len(part.faces) for part in self.flat())

    # ------------------------------------------------ out
    def mesh(self, name, places=None):
        """One Blender object with everything in full. PLACES: what `lay_out` returned."""
        parts = self.flat(); first = np.cumsum([0]+[len(part.points) for part in parts]); points, normals, uv = (np.concatenate([getattr(part, key) for part in parts]) for key in ('points', 'normals', 'uv'))
        faces = np.concatenate([part.faces+start for part, start in zip(parts, first)]); blend = lambda v: np.c_[v[:, 0], -v[:, 2], v[:, 1]]; me = bpy.data.meshes.new(name); m = len(faces); flat = faces.ravel()
        me.vertices.add(len(points)); me.vertices.foreach_set('co', blend(points).astype('f4').ravel()); me.loops.add(3*m); me.loops.foreach_set('vertex_index', flat.astype('i4'))
        me.polygons.add(m); me.polygons.foreach_set('loop_start', np.arange(m, dtype='i4')*3); me.polygons.foreach_set('use_smooth', np.ones(m, bool))
        if places: me.uv_layers.new(name='light').data.foreach_set('uv', (places.of(self)[flat]/places.size).astype('f4').ravel())
        me.update(calc_edges=True); me.normals_split_custom_set(blend(normals)[flat].astype('f4')); ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return ob


def _shelves(boxes, wide, high, gap):
    """Places for BOXES (width, height) on shelves within WIDE x HIGH, and how high they reach. None if they do not fit."""
    order = sorted(range(len(boxes)), key=lambda i: (-boxes[i][1], -boxes[i][0])); x = y = gap; row = 0; places = [None]*len(boxes)
    for i in order:
        w, h = boxes[i]
        if w+2*gap > wide: return None
        if x+w+gap > wide: x = gap; y += row+gap; row = 0
        if y+h+gap > high: return None
        places[i] = (x, y); x += w+gap; row = max(row, h)
    return places, y+row+gap


class Layout:
    """The places of all charts of HEAPS in one square light picture of SIZE points, as large as their density asks for, or smaller if they do not all fit."""
    def __init__(self, heaps, size, gap=2):
        self.size, self.scale = size, 1.
        while not self._fits(heaps, gap): self.scale *= .97
        # As long as this number stays, the light picture that was baked last still fits.
        self.name = zlib.crc32(repr(sorted(self.loose.values())+sorted(self.blocks.values())+[v[0] for v in self.inside.values()]).encode())
        print(f'layout {self.name}, light picture {size}: {len(self.loose)} charts and {len(self.blocks)} blocks at {self.scale:.2f} of the density asked for', flush=True)
    def _chart(self, part): w, h = np.ceil(part.size*self.scale).astype(int)+1; return (h, w, True) if h > w else (w, h, False)
    def _fits(self, heaps, gap):
        self.inside, boxes, keys = {}, [], []
        for heap in heaps:
            for i, part in enumerate(heap.parts): boxes.append(self._chart(part)[:2]); keys.append(('part', id(heap), i))
            for i, (group, _) in enumerate(heap.copies):
                if id(group) not in self.inside:
                    charts = [self._chart(part)[:2] for part in group.parts]; area = sum((w+gap)*(h+gap) for w, h in charts); wide = int(max(math.sqrt(area)*1.06, max(w for w, _ in charts)+2*gap))
                    places, high = _shelves(charts, wide, 1 << 20, gap); self.inside[id(group)] = (places, wide, high)
                boxes.append(self.inside[id(group)][1:]); keys.append(('copy', id(heap), i))
        found = _shelves(boxes, self.size, self.size, gap)
        if not found: return False
        at = dict(zip(keys, found[0])); self.loose = { k[1:]:v for k, v in at.items() if k[0] == 'part' }; self.blocks = { k[1:]:v for k, v in at.items() if k[0] == 'copy' }; return True
    def of_group(self, group): return np.concatenate([part.in_chart(place, self._chart(part)[2], self.scale) for part, place in zip(group.parts, self.inside[id(group)][0])])
    def of_parts(self, heap): return np.concatenate([part.in_chart(self.loose[id(heap), i], self._chart(part)[2], self.scale) for i, part in enumerate(heap.parts)]) if heap.parts else np.zeros((0, 2))
    def of(self, heap): return np.concatenate([self.of_parts(heap)]+[self.of_group(group)+self.blocks[id(heap), i] for i, (group, _) in enumerate(heap.copies)])


def write(path, sets, layout, about):
    """One file for all SETS of heaps: { set:{ name:heap } }. First the length of a table in JSON, then the table, then the arrays, all of it zipped.
    Places take 16 bits within the box of a group, normals two bytes, `uv` 16 bits, the four marks one number in a list."""
    blocks, size, groups, known, marks = [], 0, [], {}, {}
    def keep(array):
        nonlocal size
        data = array.tobytes(); data += b'\0'*(-len(data) % 4); offset = size; blocks.append(data); size += len(data); return offset
    def squeezed(v, bits=65535): low = v.min(0); span = np.maximum(v.max(0)-low, 1e-6); return np.round((v-low)/span*bits).astype(np.uint16), low, span
    def stored(parts, light):
        first = np.cumsum([0]+[len(part.points) for part in parts]); points, normals, uv = (np.concatenate([getattr(part, key) for part in parts]) for key in ('points', 'normals', 'uv')); count = len(points)
        place, low, span = squeezed(points); grain, grain_low, grain_span = squeezed(uv); n = normals/np.maximum(np.abs(normals).sum(1, keepdims=True), 1e-6); folded = (1-np.abs(n[:, [1, 0]]))*np.where(n[:, :2] < 0, -1, 1); octa = np.round(np.where(n[:, 2:] < 0, folded, n[:, :2])*127).astype(np.int8)
        rows = np.concatenate([np.tile(np.round(part.mask[:1].clip(0, 1)*15).astype(int)*17, (len(part.points), 1)) for part in parts]); number = np.array([marks.setdefault(tuple(r), len(marks)) for r in rows.tolist()], np.uint8)
        order = np.concatenate([np.concatenate([part.faces+start for part, start in zip(parts, first) if part.grade == g] or [np.zeros((0, 3), int)]) for g in range(3)]).ravel(); grades = np.cumsum([3*sum(len(part.faces) for part in parts if part.grade == g) for g in range(3)])
        steps = np.diff(order, prepend=0).astype(np.int32); entry = { 'count':count, 'low':low, 'span':span, 'uvLow':grain_low, 'uvSpan':grain_span, 'grades':grades, 'place':keep(place.T), 'normal':keep(octa.T), 'uv':keep(grain.T), 'mark':keep(number), 'index':keep(steps) }
        if light is not None: entry['light'] = keep(np.round(light*8).astype(np.uint16).T)
        groups.append(entry); return len(groups)-1
    table = {}
    for title, heaps in sets.items():
        for name, heap in heaps.items():
            lit = (id(heap), 0) in layout.loose or (id(heap), 0) in layout.blocks; own = []
            if heap.parts: own.append([stored(heap.parts, layout.of_parts(heap) if lit else None), None, [0, 0]])
            for i, (group, m) in enumerate(heap.copies):
                key = id(group), lit
                if key not in known: known[key] = stored(group.parts, layout.of_group(group) if lit else None)
                own.append([known[key], m[:3].ravel(), layout.blocks[id(heap), i] if lit else [0, 0]])
            table.setdefault(title, {})[name] = own
    plain = lambda v: [plain(x) for x in v] if isinstance(v, (list, tuple, np.ndarray)) else { k:plain(x) for k, x in v.items() } if isinstance(v, dict) else v if v is None or isinstance(v, (str, bool)) else round(float(v), 5) if isinstance(v, (float, np.floating)) else int(v)
    head = json.dumps(plain({ 'light':layout.size, 'marks':[list(m) for m in marks], 'groups':groups, 'sets':table, 'about':about }), separators=(',', ':')).encode(); head += b' '*(-len(head) % 4)
    path.write_bytes(gzip.compress(np.uint32(len(head)).tobytes()+head+b''.join(blocks), 9, mtime=0)); full = sum(heap.triangles() for heaps in sets.values() for heap in heaps.values())
    print(f'{path.name}: {path.stat().st_size/1e6:.2f} MB, {full} triangles from {sum(len(b) for b in blocks)/1e6:.1f} MB', flush=True)
    for title, heaps in sets.items(): print(title, ', '.join(f"{name} {'/'.join(str(sum(len(p.faces) for p in heap.flat() if p.grade <= g)//1000) for g in range(3))}k" for name, heap in heaps.items()), flush=True)
