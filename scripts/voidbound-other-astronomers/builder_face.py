"""The bodies of the builders with heads that can carry a face. Made for clip 5 (tools/models/builder_face.py there); clip 4 shares it and adds light heads for schools far away.

    uv run --offline --no-project --with numpy python scripts/voidbound-other-astronomers/builder_face.py

Takes the finished bodies (builder.*, recording-swimmer.*) and only adds to them. The skin of the head gets more corners, most of them where the lids open and close; then come two eyeballs and two ears.
The old corners keep their numbers and places. The form of the face itself is worked out on the graphics card, in builder-face-form.mjs.
An eyeball or ear is packed into a small ball round the place where it grows; a share of the bones that the body never uses (the second) says which of the two a corner belongs to.

    builder-heads          the light bodies and the bones: every computer gets them
    builder-heads-close    the body for close pictures: only where the finest drawing is possible
    builder-heads-finest   for the recorder alone"""
import gzip
import json
from pathlib import Path

import numpy as np

MODELS = Path(__file__).resolve().parents[2]/'assets/voidbound/other-astronomers/models'

# The same numbers as in builder-face-form.mjs.
EYE, EAR, PACKED = np.array([0.0663, 0.0190, -0.9045]), np.array([.0722, .0310, -.7300]), .02
EYEBALL, EAR_FIN = 80, 160                      # of 255, in the second share of the bones
FACE_FROM = -.60                                # the head begins here, z points to the tail
LEVELS = {
    # The schools: a head of a few dozen corners still has two eyes and two ears.
    'far0':dict(edges=(.040, .048, .060), ball=(3, 8), ear=(3, 5)),
    'far1':dict(edges=(.032, .042, .056), ball=(3, 8), ear=(3, 6)),
    'far2':dict(edges=(.018, .026, .036), ball=(4, 10), ear=(4, 8)),
    # longest edge at the lids, round the eye, on the rest of the head; rings and spokes of an eyeball; rows and columns of an ear
    'near0':dict(edges=(.0072, .011, .016), ball=(6, 14), ear=(6, 14)),
    'near1':dict(edges=(.0032, .006, .009), ball=(12, 28), ear=(12, 32)),
    # In this film a head is at most 150 pixels wide: corners closer than these would lie within one pixel. (Clip 5 has .0017, .0034, .0055.)
    'near2':dict(edges=(.0032, .006, .009), ball=(16, 40), ear=(14, 44)),
    'operator':dict(edges=(.0009, .0021, .0036), ball=(40, 96), ear=(40, 144)),
}
KINDS = { 'position':('float32', 3), 'normal':('int8', 4), 'uv':('uint16', 2), 'bones':('uint8', 4), 'held':('uint8', 4) }


def read(name):
    about = json.loads((MODELS/f'{name}.json').read_text()); data = (MODELS/f'{name}.bin').read_bytes()
    part = lambda p: np.frombuffer(data, p['type'], p['count']*p.get('size', 1), p['offset']).reshape(p['count'], -1)
    return { m['name']:({ key:part(p).astype(float) for key, p in m['attributes'].items() }, part(m['index']).reshape(-1, 3).astype(int)) for m in about['meshes'] }


def sculpted(name, meshes):
    """Lays the sparse sculpt on its bodies, as surface-layer.mjs does while the film loads: here it has to be there before the edges are halved."""
    data = gzip.decompress((MODELS/'surface'/f'{name}.bin').read_bytes()); long_ = int.from_bytes(data[:4], 'little')
    for layer in json.loads(data[4:4 + long_])['meshes']:
        if layer['name'] not in meshes: continue
        parts = meshes[layer['name']][0]
        for key in ('position', 'normal'):
            if key not in layer: continue
            offset, scale, count = layer[key]['offset'], layer[key]['scale'], layer['count']; assert count == len(parts['position'])
            where = np.flatnonzero(np.unpackbits(np.frombuffer(data, np.uint8, (count + 7)//8, offset), bitorder='little')[:count])
            words = np.frombuffer(data, '<u2', len(where), offset + (count + 7)//8).astype(int)
            move = np.stack([(words >> shift) & 31 for shift in (0, 5, 10)], 1); move = np.where(move > 15, move - 32, move)*scale
            values = parts[key].copy(); old = values[where, :3]
            if key == 'normal': new = old/np.linalg.norm(old, axis=1, keepdims=True) + move; new *= 127/np.linalg.norm(new, axis=1, keepdims=True)
            else: new = old + move
            values[where, :3] = new; parts[key] = values
    return meshes


def by_mouth(p):
    """Whether a place of the resting skin comes to lie at the fold of the mouth: the way over the snout is that of roundHead() in builder-face-form.mjs."""
    e = np.stack([p[..., 0]/.079, (p[..., 1] + .012)/np.where(p[..., 1] < -.012, .0456, .057)], -1); r = np.linalg.norm(e, axis=-1)
    at = np.where(p[..., 2] < -.90, np.arctan2(r, (-.90 - p[..., 2])/.158)/(np.pi/2), 1.)*.4*2.45
    x, y = (np.sin(at)[..., None]*e/np.maximum(r, 1e-4)[..., None]).transpose(-1, *range(p.ndim - 1))
    return (p[..., 2] < -.86) & (abs(x) < .74) & (y < .30) & (y > -.52) & (y < -.12 + 1.4*np.maximum(abs(x) - .3, 0))


def refined(parts, faces, edges, rounds=14):
    """Halves every edge of the head that is too long for its place. A triangle is cut according to which of its edges were halved, so no gap opens."""
    lids, near, rest = edges
    body = (parts['held'][:, 0] == 255) & (parts['bones'][:, 0] == 0)
    for _ in range(rounds):
        p = parts['position']
        sides = faces[:, [[0, 1], [1, 2], [2, 0]]]; low, high = sides.min(2), sides.max(2); a, b = p[low], p[high]
        middle, long_ = (a + b)/2, np.linalg.norm(a - b, axis=2)
        away = np.linalg.norm(np.concatenate([abs(middle[..., :1]), middle[..., 1:]], 2) - EYE, axis=2)
        allowed = np.where(away < .026, lids, np.where(away < .054, near, rest))
        allowed = np.where(by_mouth(middle), np.minimum(allowed, lids*(.55 + 2.2*np.minimum(abs(middle[..., 0])/.05, .3))), allowed)
        cut = (long_ > allowed) & (middle[..., 2] < FACE_FROM) & (abs(middle[..., 0]) < .16) & body[low] & body[high]
        if not cut.any(): break
        key = low.astype(np.int64)*len(p) + high
        keys, first = np.unique(key[cut], return_index=True); one, two = low[cut][first], high[cut][first]
        added = np.searchsorted(keys, key).clip(0, len(keys) - 1); at = np.where(keys[added] == key, added + len(p), -1)
        for name, values in parts.items():
            half = (values[one] + values[two])/2
            if name == 'normal': half[:, :3] *= 127/np.maximum(np.linalg.norm(half[:, :3], axis=1, keepdims=True), 1e-6)
            if name in ('bones', 'held'): half = values[one]
            parts[name] = np.concatenate([values, half])
        body = np.concatenate([body, np.ones(len(one), bool)])
        new = []
        for (i, j, k), (ij, jk, ki), long3 in zip(faces.tolist(), at.tolist(), long_.tolist()):
            many = (ij >= 0) + (jk >= 0) + (ki >= 0)
            if many == 0: new.append((i, j, k)); continue
            if many == 3: new += [(i, ij, ki), (ij, j, jk), (ki, jk, k), (ij, jk, ki)]; continue
            # Turn it so that the first edge is cut (and, of two, the third is whole).
            while not (ij >= 0 and (many == 1 or jk >= 0)): i, j, k, ij, jk, ki = j, k, i, jk, ki, ij
            if many == 1: new += [(i, ij, k), (ij, j, k)]
            else: new += [(ij, j, jk), (i, ij, jk), (i, jk, k)]
        faces = np.array(new)
    return parts, faces


def grid(rows, columns, closed):
    """Triangles between the corners of ROWS + 1 lines of COLUMNS (+ 1) corners."""
    wide = columns if closed else columns + 1; out = []
    for r in range(rows):
        for c in range(columns):
            a, b = r*wide + c, r*wide + (c + 1) % wide; d, e = a + wide, b + wide; out += [(a, d, b), (b, d, e)]
    return np.array(out)


def eyeball(rings, spokes):
    """Directions from the middle of the ball: along the lids, towards the crown, outwards. The back of the ball is never seen."""
    far = np.linspace(.004, 1.95, rings + 1)[:, None]; turn = np.linspace(0, 2*np.pi, spokes, endpoint=False)[None]
    d = np.stack([np.sin(far)*np.cos(turn), np.sin(far)*np.sin(turn), np.cos(far)*np.ones_like(turn)], 2).reshape(-1, 3)
    return d, grid(rings, spokes, True)

def ear(rows, columns):
    """Two skins, upper and lower, that meet along the rim: way out from the root, across, and which skin."""
    u = np.linspace(0, 1, rows + 1)**.9; v = np.linspace(-1, 1, columns + 1); flat = np.stack(np.broadcast_arrays(u[:, None], v[None]), 2).reshape(-1, 2)
    faces = grid(rows, columns, False); one = np.ones((len(flat), 1))
    return np.concatenate([np.hstack([flat, one]), np.hstack([flat, -one])]), np.concatenate([faces, faces[:, ::-1] + len(flat)])


def with_part(parts, faces, coordinates, triangles, root, code):
    for side in (1, -1):
        n = len(coordinates); before = len(parts['position'])
        own = { 'position':(root + PACKED*coordinates)*[side, 1, 1], 'normal':np.tile([0, 127, 0, 0], (n, 1)), 'uv':np.tile([64900, 64900], (n, 1)),
                'bones':np.tile([0, code, 0, 0], (n, 1)), 'held':np.tile([255, 0, 0, 0], (n, 1)) }
        parts = { key:np.concatenate([values, own[key]]) for key, values in parts.items() }
        faces = np.concatenate([faces, (triangles if side > 0 else triangles[:, ::-1]) + before])
    return parts, faces


def write(name, meshes, about):
    blocks, rows, size = [], [], 0
    def keep(array):
        nonlocal size
        data = array.tobytes(); data += b'\0'*(-len(data) % 4); offset = size; blocks.append(data); size += len(data); return offset
    for title, (parts, faces) in meshes.items():
        attributes = {}
        for key, values in parts.items():
            kind, many = KINDS[key]; values = values if kind == 'float32' else np.round(values)
            attributes[key] = { 'type':kind, 'offset':keep(values.astype(kind)), 'count':len(values), 'size':many }
        index = faces.astype(np.uint16 if len(parts['position']) < 65536 else np.uint32).ravel()
        rows.append({ 'name':title, 'triangles':len(faces), 'vertices':len(parts['position']), 'attributes':attributes, 'index':{ 'type':index.dtype.name, 'offset':keep(index), 'count':len(index) } })
    (MODELS/f'{name}.bin').write_bytes(b''.join(blocks)); (MODELS/f'{name}.json').write_text(json.dumps({ **about, 'meshes':rows }, indent=1) + '\n')
    print(f'{name}: {size/1e6:.2f} MB,', ', '.join(f"{m['name']} {m['triangles']} triangles" for m in rows))


def faced(parts, faces, level):
    parts, faces = refined(parts, faces, level['edges'])
    parts, faces = with_part(parts, faces, *eyeball(*level['ball']), EYE, EYEBALL)
    return with_part(parts, faces, *ear(*level['ear']), EAR, EAR_FIN)


if __name__ == '__main__':
    bodies, recorded = (sculpted(name, read(name)) for name in ('builder', 'recording-swimmer'))
    heads = { name:faced(*bodies[name], LEVELS[name]) for name in ('near0', 'near1', 'near2', 'far0', 'far1', 'far2') }
    close = heads.pop('near2')
    write('builder-heads', heads, { 'bones':json.loads((MODELS/'builder.json').read_text())['bones'] })
    write('builder-heads-close', { 'near2':close }, {})
    write('builder-heads-finest', { 'operator':faced(*recorded['operator'], LEVELS['operator']) }, {})
