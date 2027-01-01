"""The heads' corrected rest shape for the offline tools, and the cameras of every painting.

    from form import head, corrected, views, project, follow
    points = corrected('captain')                 # 33,845 rest points in the player's metres, y up, z out of the face
    camera = views('captain')['left']             # 'front', 'turn', 'left' (facing-left painting), 'right'
    uv = project(points, camera)                  # places on the square painting, 0..1, origin at the top left
    roots = follow('captain', roots)              # anything placed on the old head (hair roots, a stud), carried to the corrected one

`head(key)` gives the uncorrected file as the player loads it. The correction is the layer
`sketches/assets/clip5/faces/<key>-form.bin` + `.json`, written by `fit_form.py`; without it `corrected` returns the old points.
A camera is the `samples` form of `faces/<key>.json`: the head is turned by `rotation` (a quaternion) about `center`,
moved by `shift` (metres, the camera looks down -z from the origin) and seen through `lens` (focal length in picture heights).
"""
import json
from functools import lru_cache
from pathlib import Path
import numpy as np

CLIP = Path(__file__).resolve().parents[4]
FACES = CLIP/'sketches/assets/clip5/faces'
SIDE = CLIP/'film/assets/faces/sources/side'
CAST = ('captain', 'malik', 'mara', 'sophia')
SKIN = 24049            # the first points are the head's skin, in FBX order


@lru_cache(maxsize=None)
def head(key):
    """The head as the player loads it: meta, rest points, triangles by component."""
    meta = json.loads((FACES/f'{key}.json').read_text()); raw = (FACES/f'{key}.bin').read_bytes()
    points = np.frombuffer(raw, '<f4', meta['position'][1], meta['position'][0]).reshape(-1, 3).astype(float)
    parts = {int(slot): np.frombuffer(raw, '<u2', count, start).reshape(-1, 3).astype(int) for slot, (start, count) in meta['components'].items()}
    block = lambda name, width: np.frombuffer(raw, '<f4', meta[name][1], meta[name][0]).reshape(-1, width).astype(float)
    return dict(meta=meta, points=points, parts=parts, pinna=block('pinna', 1)[:, 0], weights=block('skin', 4))


@lru_cache(maxsize=None)
def layer(key):
    """The correction layer, or None while a person has none."""
    place = FACES/f'{key}-form.json'
    if not place.exists(): return None
    meta = json.loads(place.read_text())
    offsets = np.frombuffer((FACES/f'{key}-form.bin').read_bytes(), '<f4').reshape(-1, 3).astype(float)
    return dict(meta, offsets=offsets)


def corrected(key):
    """Rest points with the correction of depth added."""
    form = layer(key); points = head(key)['points']
    return points + form['offsets'] if form else points.copy()


def views(key):
    """Cameras of the paintings: front and turn (re-fitted where the layer says so), left and right for the side views."""
    found = dict(head(key)['meta']['samples']); form = layer(key)
    if form: found.update(form['samples'])
    return found


def carried(skin, moved, points, reach=.056, near=.012):
    """How points that are not skin move with the skin around them (metres): a weighted mean of the nearest skin points'
    moves, fading to nothing beyond `reach`. For teeth, tongue, lashes, hair roots, studs, a microphone, a collar's edge."""
    from scipy.spatial import cKDTree
    tree = cKDTree(skin); out = np.zeros((len(points), 3))
    for a in range(0, len(points), 16384):
        d, ids = tree.query(points[a:a + 16384], k=14)
        w = 1/(d*d + .00025**2); w /= w.sum(1, keepdims=True)
        fade = np.clip((reach - d[:, 0])/(reach - near), 0, 1); fade = fade*fade*(3 - 2*fade)
        out[a:a + 16384] = np.einsum('ij,ijk->ik', w, moved[ids])*fade[:, None]
    return out


def follow(key, points):
    """Places in the old head's space (metres), moved to where the corrected head carries them."""
    shape = layer(key); points = np.asarray(points, float)
    if not shape: return points.copy()
    return points + carried(head(key)['points'][:SKIN], shape['offsets'][:SKIN], points)


def red_of_lips(key):
    """How much each point belongs to the red of the lips after round 2, or None (then the head's own `tint` holds)."""
    form = layer(key)
    return np.frombuffer((FACES/form['lips']).read_bytes(), '<f4').astype(float) if form and 'lips' in form else None


def gone_along(key, roots):
    """How far each hair root on the face has to move with round 2's correction (metres): what `crew/film-groom-binding.mjs` does in the
    player. Zero when the roots already lie on the corrected skin, that is when the hair was grown after it."""
    from scipy.spatial import cKDTree
    form = layer(key); roots = np.asarray(roots, float)
    if not form or 'new' not in form: return np.zeros_like(roots)
    now = corrected(key)[:SKIN]; best, move = cKDTree(now).query(roots)[0].sum(), np.zeros_like(roots)
    for part in ('new', 'hair'):            # before round 2, before round 3
        if part not in form: continue
        since = np.frombuffer((FACES/form[part]).read_bytes(), '<f4').reshape(-1, 3).astype(float)[:SKIN]
        off, near = cKDTree(now - since).query(roots)
        if off.sum() <= best: best, move = off.sum(), since[near]
    return move


def turned(q, v):
    x, y, z, w = q; u = np.array([x, y, z])
    return v + 2*np.cross(u, np.cross(u, v) + w*v)


def in_camera(points, view):
    return turned(np.asarray(view['rotation'], float), points - np.asarray(view['center'], float)) + np.asarray(view['shift'], float)


def project(points, view):
    seen = in_camera(points, view)
    return .5 + view['lens']*seen[:, :2]*[1., -1.]/-seen[:, 2:3]


def side_view(center, facing, nod, distance, across, up, lens=85/24, yaw=0., lean=0.):
    """A camera beside the head. facing: -1 nose to the left of the picture, 1 to the right. nod: degrees, positive = chin down.
    yaw: degrees the face is turned towards the camera; lean: degrees the crown tips towards the camera."""
    rad = np.pi/180
    def about(axis, degrees):
        h = degrees*rad/2; return np.r_[np.sin(h)*np.asarray(axis, float), np.cos(h)]
    def times(a, b):
        return np.r_[a[3]*b[:3] + b[3]*a[:3] + np.cross(a[:3], b[:3]), a[3]*b[3] - a[:3]@b[:3]]
    # In the head's own axes: nod about x, then the small lean, then the turn that shows the side.
    q = times(about([0, 1, 0], facing*(90 - yaw)), times(about([0, 0, 1], -facing*lean), about([1, 0, 0], nod)))
    return dict(rotation=q.tolist(), shift=[across, up, -distance], lens=lens, center=list(map(float, center)),
                angles=[facing*(90 - yaw), nod, lean])
