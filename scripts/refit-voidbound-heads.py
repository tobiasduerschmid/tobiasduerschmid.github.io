# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy"]
# ///
"""Match the packed heads to their paintings, place by place.

fit-voidbound-heads.py registers a head with a face detector. That leaves the
pose of a head some degrees off and its nose as long as the sculpt has it. As
long as a head holds still nobody sees that. In a turn, skin that lies in depth
under another part of the painting drags that part along.

This reads the places that somebody measured in the paintings, turns every head
until they fit and changes the sculpt where no pose is enough. The change is
smooth and the same on both sides of the face. What is left, a unit or two,
becomes the guides of a camera. Run it on what fit-voidbound-heads.py wrote. It
puts the matched heads into js/voidbound/head-data.mjs. Every run changes the
sculpts, so it refuses heads that are matched already.

    uv run scripts/refit-voidbound-heads.py
"""
import argparse
import base64
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
HEADS = ROOT / 'js/voidbound/head-data.mjs'
PLACES = Path(__file__).parent / 'voidbound-metahuman/painted-places.json'

# The camera of a picture: its middle and its distance, as in shaders.mjs and
# receiver-rig.mjs.
PORTRAIT, WIDE = (362., 362., 1440.), (410., 273., 1930.)
# The large pictures show somebody who has a portrait.
SHOWS = {'signal': 'captain', 'blackout': 'engineer'}
# How exactly each kind of place can be measured, in units of the picture. The
# brows of a sculpt are only a direction, and nobody sees a crease exactly.
EXACT = {'eye': .7, 'mouth': 1., 'seam': 1., 'brow': 2.6, 'ear': 1.6, 'nose': .9, 'soft': 2., 'edge': .9, 'cheek': 1.1}
# The changes of a sculpt: how far they may go and how wide they are, in millimetres.
BELLS = ((3.6, 28.), (3.2, 9.5), (1.6, 5.))
# How wide a guide works, in millimetres of the skull.
GUIDE = 12.
MIRROR = np.array([-1., 1., 1.])


def unpack(text):
    return np.frombuffer(base64.b64decode(text), '<i2').reshape(-1, 3) / 100.


def pack(points):
    steps = np.rint(points * 100)
    if np.abs(steps).max() > 32767:
        raise ValueError('A head is larger than its number format')
    return base64.b64encode(steps.astype('<i2').tobytes()).decode()


def camera(view):
    return WIDE if view in SHOWS else PORTRAIT


def seen(points, view):
    x, y, distance = camera(view)
    near = 1 / (1 - points[..., 2:3] / distance)
    return np.concatenate([[x, y] + (points[..., :2] - [x, y]) * near, points[..., 2:3]], -1)


def rotation(vector):
    angle = np.linalg.norm(vector)
    if angle < 1e-12:
        return np.eye(3)
    x, y, z = vector / angle
    k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + np.sin(angle) * k + (1 - np.cos(angle)) * k @ k


def bells(a, b):
    square = ((a[:, None] - b[None]) ** 2).sum(2)
    return sum(reach ** 2 * np.exp(-square / (2 * width ** 2)) for reach, width in BELLS)


def outermost(picture, edge, far, region):
    """The outermost vertex of a region at each height of a painted edge."""
    found = []
    for x, y in edge:
        level = region[np.abs(picture[region, 1] - y) < 1.6]
        if len(level):
            found.append((int(level[np.argmax(far * picture[level, 0])]), x, y))
    return found


def regions(skull):
    x, y, z = np.abs(skull[:, 0]), skull[:, 1], skull[:, 2]
    nose = np.where((x < 21) & (y > -14) & (y < 31) & (z > 62))[0]
    cheek = np.where((x > 18) & (y > -34) & (y < 92) & (z > -2) & (z < 92))[0]
    return nose, cheek


def match(view, skull, lens, painted):
    """Pose and shape of a head that agree with the measured places."""
    axes = np.array(lens['axes']).reshape(3, 3)
    scale = np.linalg.norm(axes, axis=1).mean()
    u, _, v = np.linalg.svd(axes / np.linalg.norm(axes, axis=1, keepdims=True))
    turn, origin, far = u @ v, np.array(lens['origin'], float), np.sign(axes[2, 0])
    nose, cheek = regions(skull)
    middle, distance = np.array(camera(view)[:2]), camera(view)[2]
    moved = np.zeros_like(skull)
    for step in range(12):
        picture = seen((skull + moved) @ (scale * turn) + origin, view)
        rows = [(p['vertices'], p['at'], p['kind'], 2) for p in painted['places']]
        rows += [([i], (x, y), 'edge', 1) for i, x, y in outermost(picture, painted['nose'], far, nose)]
        rows += [([i], (x, y), 'cheek', 1) for i, x, y in outermost(picture, painted['cheek'], far, cheek)]
        points, ways, off, exact, poses = [], [], [], [], []
        for vertices, at, kind, count in rows:
            place, change = skull[vertices].mean(0), moved[vertices].mean(0)
            now, lay = place + change, scale * turn
            c = now @ lay + origin
            near = 1 / (1 - c[2] / distance)
            here = middle + (c[:2] - middle) * near
            # Picture against camera space, then against the skull.
            slope = np.c_[near * np.eye(2), (c[:2] - middle) * near ** 2 / distance]
            for a in range(count):
                points.append(place)
                ways.append((slope @ lay.T)[a])
                off.append(at[a] - here[a] + ways[-1] @ change)
                loose = (2.2 if kind in ('mouth', 'brow') else 2 if kind == 'ear' else 1) if view == 'signal' else 1
                exact.append(EXACT[kind] * loose)
                turned = [slope[a] @ ((now @ (scale * rotation(e) @ turn) - now @ lay) / 1e-5) for e in 1e-5 * np.eye(3)]
                poses.append([*turned, slope[a] @ (now @ lay), *slope[a][:2]])
        points, ways, off, exact, poses = map(np.array, (points, ways, off, exact, poses))
        same, mirrored = bells(points, points), bells(points, points * MIRROR)
        agree = (same - mirrored) * np.outer(ways[:, 0], ways[:, 0])
        agree += (same + mirrored) * (np.outer(ways[:, 1], ways[:, 1]) + np.outer(ways[:, 2], ways[:, 2]))
        inverse = np.linalg.inv(agree + np.diag(exact ** 2))
        pose = np.linalg.solve(poses.T @ inverse @ poses + 1e-9 * np.eye(6), poses.T @ inverse @ off) * (1 if step > 1 else .7)
        turn = rotation(pose[:3]) @ turn
        scale *= 1 + pose[3]
        origin[:2] += pose[4:]
        pull = ways * (inverse @ (off - poses @ pose))[:, None]
        same, mirrored = bells(skull, points), bells(skull, points * MIRROR)
        moved = np.c_[(same - mirrored) @ pull[:, 0], (same + mirrored) @ pull[:, 1], (same + mirrored) @ pull[:, 2]]
    places, which = np.unique(points.round(5), axis=0, return_inverse=True)
    controls = np.zeros((len(places), 3))
    np.add.at(controls, which.ravel(), pull)
    return skull + moved, turn, scale, origin, np.c_[places, controls]


def guides(view, skull, turn, scale, origin, painted):
    """What is left between a matched head and its painting."""
    picture, far = seen(skull @ (scale * turn) + origin, view), np.sign(turn[2, 0])
    rows = []
    for p in painted['places']:
        rows.append([*skull[p['vertices']].mean(0), *(np.array(p['at']) - picture[p['vertices'], :2].mean(0))])
    for edge, region in zip((painted['nose'], painted['cheek']), regions(skull)):
        for i, x, _ in outermost(picture, edge, far, region):
            if abs(x - picture[i, 0]) < 5:
                rows.append([*skull[i], x - picture[i, 0], 0.])
    rows = np.array(rows)
    square = ((rows[:, None, :3] - rows[None, :, :3]) ** 2).sum(2)
    weights = np.linalg.solve(1 / np.sqrt(1 + square / GUIDE ** 2) + .02 * np.eye(len(rows)), rows[:, 3:])
    return np.c_[rows[:, :3], weights], np.abs(rows[:, 3:]).max()


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--input', type=Path, default=HEADS)
    parser.add_argument('--output', type=Path, default=HEADS)
    args = parser.parse_args()
    data = json.loads(args.input.read_text().split('export default ', 1)[1].rstrip().rstrip(';'))
    places = json.loads(PLACES.read_text())
    if any('eye' in lens for lens in data['cameras'].values()):
        parser.error(f'{args.input} holds matched heads. Start from the output of fit-voidbound-heads.py')
    # Young Sophia keeps the sculpt from before this.
    data['models'].setdefault('girl', data['models']['hana'])
    shapes = {}
    for view, painted in places.items():
        person = SHOWS.get(view, view)
        skull = unpack(data['models'][person])
        matched, turn, scale, origin, controls = match(view, skull, data['cameras'][view], painted)
        left, most = guides(view, matched, turn, scale, origin, painted)
        x, y, distance = camera(view)
        data['cameras'][view] = {'person': person, 'origin': origin.round(4).tolist(), 'axes': (scale * turn).ravel().round(6).tolist(),
                                 'eye': [x, y, distance], 'guides': left.round(5).tolist(), 'radius': GUIDE}
        face = (skull[:, 2] > 30) & (np.abs(skull[:, 0]) < 60) & (np.abs(skull[:, 1] - 20) < 80)
        change = np.linalg.norm(matched - skull, axis=1)[face]
        print(f'{view}: the shape changes by {change.mean():.2f} mm, at most {change.max():.1f} mm; {most:.1f} units are left for the guides')
        if view in SHOWS:
            shapes[view] = {'bells': [list(bell) for bell in BELLS], 'controls': controls.round(4).tolist()}
        else:
            data['models'][person] = pack(matched)
    data['shapes'] = shapes
    data = {key: data[key] for key in ('models', 'triangles', 'shapes', 'cameras')}
    args.output.write_text('// Heads by scripts/fit-voidbound-heads.py, matched to the paintings by scripts/refit-voidbound-heads.py\n'
                           'export default ' + json.dumps(data, separators=(',', ':')) + ';\n')


if __name__ == '__main__':
    main()
