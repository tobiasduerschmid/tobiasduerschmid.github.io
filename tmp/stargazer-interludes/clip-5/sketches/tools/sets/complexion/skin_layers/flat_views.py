"""The flat-lit pictures of Sophia (film/assets/faces/sources/scan/, 30 December 2026) laid onto her head: marks read off the pictures by eye, a camera fitted to
them, and a soft bend of the picture that takes the marks exactly onto the head (these pictures show a slightly longer face; the paintings decide her shape).
  python … flat_views.py <folder>    writes check-<view>.jpg: the head's lips, lids, wings and ears drawn into every picture"""
import json, sys
from pathlib import Path
import numpy as np
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation
from PIL import Image, ImageDraw
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'skin_map'))
from geometry import Head, View, SKIN_POINTS
from sources import CLIP, SOURCES
sys.path.insert(0, str(CLIP/'sketches/tools/sets/likeness')); import form
PLACES = json.loads((CLIP/'film/crew-check/bench/places.json').read_text())
N = 1254.
# x, y in points of the picture, from its top left corner. *_up, *_low: places on the border of the red, between the corners of the mouth.
MARKS = dict(
    detail=dict(eye_outer_r=(304, 369), eye_inner_r=(527, 397), eye_inner_l=(766, 398), eye_outer_l=(994, 369), wing_r=(536, 650), wing_l=(779, 650), mouth_r=(494, 841), mouth_l=(816, 839), slit=(662, 839), lobe_r=(159, 700), lobe_l=(1100, 704),
                lip_up=[(550, 822), (587, 797), (631, 781), (662, 794), (700, 781), (750, 803), (781, 820)], lip_low=[(550, 875), (600, 906), (662, 916), (700, 909), (750, 887)]),
    front=dict(eye_outer_r=(462, 490), eye_inner_r=(582, 504), eye_inner_l=(701.5, 503), eye_outer_l=(816, 488), wing_r=(586, 626), wing_l=(708, 626), mouth_r=(565, 727), mouth_l=(727, 725), slit=(649, 728), lobe_r=(401, 655), lobe_l=(870, 656),
               lip_up=[(652, 705)], lip_low=[(649, 766.5)]),
    three_left=dict(eye_inner_r=(395, 503), eye_inner_l=(484, 504), eye_outer_l=(618, 492), wing_l=(488, 626), mouth_l=(516, 723), slit=(432, 721.5), lobe_l=(799, 661.5), top_l=(865, 455), lip_up=[(421.5, 701)], lip_low=[(438, 760)]),
    three_right=dict(eye_outer_r=(640, 488), eye_inner_r=(775, 503), eye_inner_l=(867, 501), wing_r=(784, 622), mouth_r=(750, 720), slit=(841.5, 717), lobe_r=(461, 657), top_r=(397, 452), lip_up=[(852, 692)], lip_low=[(836, 756)]),
    left=dict(eye_outer_l=(397, 484), wing_l=(337.5, 619), mouth_l=(355.5, 714.5), tip=(256, 600), lobe_l=(649, 659)),
    right=dict(eye_outer_r=(863, 480), wing_r=(939, 615), mouth_r=(923, 707), tip=(1021, 594), lobe_r=(610, 651), top_r=(575, 451)))
FILES = dict(detail='front-detail', front='front', three_left='three-quarter-left', three_right='three-quarter-right', left='left', right='right')
YAW = dict(detail=0, front=0, three_left=-35, three_right=35, left=-88, right=88)


def places_of(p):
    """The same places on the head (points of the mesh)."""
    c, e, ears = PLACES['curves'], PLACES['ends'], PLACES['ears']; out = {k: p[i] for k, i in e.items()}; mid = p[17088][0]
    for s, sign in (('l', 1), ('r', -1)):
        w = p[c['wing_' + s]]; out['wing_' + s] = w[(sign*w[:, 0]).argmax()]; q = p[ears['ear_' + s]]; out['lobe_' + s] = q[q[:, 1].argmin()]; out['top_' + s] = q[q[:, 1].argmax()]
    line = p[:SKIN_POINTS]; line = line[(abs(line[:, 0] - mid) < .0012) & (line[:, 2] > p[2883][2] - .02)]
    between = line[(line[:, 1] < p[17088][1] - .003) & (line[:, 1] > p[c['lip_up']][:, 1].max() + .003)]; out['base'] = between[between[:, 2].argmin()]
    nose = line[abs(line[:, 1] - p[17088][1]) < .012]; out['tip'] = nose[nose[:, 2].argmax()]; out['slit'] = p[2883]
    for b in ('lip_up', 'lip_low'): out[b] = p[c[b]]
    return out


def pairs(marks, at):
    """3D place and picture place; border points of the lips by their share of the way across the mouth."""
    X, u, names = [], [], []
    for k, v in marks.items():
        if k in ('lip_up', 'lip_low'):
            line = at[k]; line = line[np.argsort(line[:, 0])]
            left, right = (marks.get('mouth_r', (None,))[0], marks.get('mouth_l', (None,))[0])
            for q in v:
                t = (q[0] - left)/(right - left) if left is not None and right is not None else None
                if t is None: x = at['slit'][0]                      # turned views give the middle only
                else: x = line[0, 0] + t*(line[-1, 0] - line[0, 0])
                X.append([np.interp(x, line[:, 0], line[:, i]) for i in range(3)]); u.append(q); names.append(k)
        else: X.append(at[k]); u.append(v); names.append(k)
    return np.array(X), np.array(u, float), names


def camera(view, points):
    X, u, names = pairs(MARKS[view], places_of(points)); mid = X.mean(0); q = np.c_[u[:, 0]/N, 1 - u[:, 1]/N]
    def P(v): R = Rotation.from_euler('yxz', v[:3]).as_matrix(); K = np.array([[v[6], 0, -.5], [0, v[6], -.5], [0, 0, -1.]]); return K@np.c_[R, np.array([v[3], v[4], -v[5]]) - R@mid]
    def miss(v): h = np.c_[X, np.ones(len(X))]@P(v).T; return np.r_[((h[:, :2]/h[:, 2:] - q)*N).ravel(), 40*np.log(v[5]/1.8), 60*(v[0] - np.radians(YAW[view])), 40*v[1], 60*v[2]]
    size = .33 if view != 'detail' else .55; f = 1.8*np.ptp(q[:, 1])/max(np.ptp(X[:, 1]), .03)
    got = least_squares(miss, [np.radians(YAW[view]), 0, 0, 0, 0, 1.8, f], loss='soft_l1', f_scale=6., x_scale=[.1, .1, .1, .02, .02, .5, f/4]); M = P(got.x)
    h = np.c_[X, np.ones(len(X))]@M.T; at = h[:, :2]/h[:, 2:]; return M, at, q, names, got.x


def bend(at, q, reach=.09, hold=.02):
    """Gaussian bumps at the marks that carry head places (at) onto picture places (q); fades to nothing away from them."""
    d = np.linalg.norm(at[:, None] - at[None], axis=2); A = np.exp(-(d/reach)**2/2) + hold*np.eye(len(at)); w = np.linalg.solve(A, q - at)
    def apply(uv):
        s = np.asarray(uv, float).reshape(-1, 2); out = np.empty_like(s)
        for i in range(0, len(s), 200000): d = np.linalg.norm(s[i:i + 200000, None] - at[None], axis=2); out[i:i + 200000] = np.exp(-(d/reach)**2/2)@w
        return (s + out).reshape(np.shape(uv))
    return apply


def laid(view, points):
    M, at, q, names, v = camera(view, points); reach = .09*(1.9 if view == 'detail' else 1.); move = bend(at, q, reach); gap = np.linalg.norm(at - q, axis=1)*N
    print(f'{view}: turned {np.degrees(v[0]):.0f}, nod {np.degrees(v[1]):.0f}, from {v[5]:.1f} m; marks miss by {gap.mean():.1f} points on average, {gap.max():.1f} at {names[gap.argmax()]}; bent, {np.linalg.norm(move(at) - q, axis=1).mean()*N:.1f}', flush=True); return M, move


if __name__ == '__main__':
    points = form.corrected('sophia').astype(float); out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); head = Head('sophia')
    for view, file in FILES.items():
        M, move = laid(view, points); im = Image.open(SOURCES/f'scan/sophia-scan-{file}.png').convert('RGB'); d = ImageDraw.Draw(im); see = View(M, points, head.triangles); uv, _ = see.project(points); hidden = see.behind(points) > .003; b = move(uv)
        for name, ids in {**PLACES['curves'], **PLACES['ears']}.items():
            if name.startswith(('cornea', 'brow')): continue
            for i in ids:
                if not hidden[i]: x, y = b[i][0]*N, (1 - b[i][1])*N; d.ellipse((x - 1.5, y - 1.5, x + 1.5, y + 1.5), fill=(0, 255, 0))
        im.save(out/f'check-{view}.jpg', quality=92)
