# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "mediapipe", "pillow"]
# ///
"""Register local Creator exports to square cameras for the browser.

The sculpt remains neutral. A different shot of the same person only
adds lens and alignment data. The site needs neither Editor nor Python.
"""
import argparse
import base64
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
CAST = {'engineer': 'MaraChawla', 'captain': 'MinhoKo', 'pilot': 'MalikWright', 'hana': 'SophiaKo'}
# Person, image, source square (x, y, side), aperture, horizontal shift, depth origin.
CAMERAS = {
    'engineer': ('engineer', 'crew', (0, 0, 724), 724, 0, 135),
    'captain': ('captain', 'crew', (724, 0, 724), 724, 0, 135),
    'pilot': ('pilot', 'crew', (1448, 0, 724), 724, 0, 135),
    'hana': ('hana', 'hana', None, 724, 0, 135),
    'signal': ('captain', 'signal', (852, 0, 550), 550, 100, 207),
    'blackout': ('engineer', 'blackout', (852, 0, 550), 550, 100, 147),
}

# Corresponding sites in the Creator landmark set and the portrait detector.
# Keep upper and lower lip margins independent of the chin.
SITES = {
    22: 33, 33: 133, 44: 159, 53: 145, 18: 263, 19: 362, 20: 386, 37: 374,
    26: 334, 10: 105, 77: 107, 24: 336, 6: 6, 64: 1, 65: 2, 45: 327, 67: 98,
    48: 61, 32: 291, 50: 13, 4: 17, 5: 0, 62: 152, 1: 172, 28: 397,
}


def measure(task, cameras):
    import mediapipe as mp
    from PIL import Image
    options = mp.tasks.vision.FaceLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(task)),
        min_face_detection_confidence=.3, min_face_presence_confidence=.3)
    with mp.tasks.vision.FaceLandmarker.create_from_options(options) as detector:
        for name, (_, source, crop, aperture, shift, _) in cameras.items():
            pixels = np.asarray(Image.open(ROOT / f'assets/voidbound/{source}.webp').convert('RGB'))
            if crop:
                x, y, side = crop
                pixels = pixels[y:y+side, x:x+side]
            image = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(pixels))
            result = detector.detect(image)
            if len(result.face_landmarks) != 1:
                raise ValueError(f'Expected one face in {name}')
            points = np.array([[p.x, p.y, -p.z] for p in result.face_landmarks[0][:468]]) * aperture
            points[:, 0] += shift
            yield name, points


def unit(v):
    return v / np.linalg.norm(v)


def camera_axes(p):
    center = (p[234]+p[454])*.5
    x = unit(p[454]-p[234])
    z = unit(np.cross(x, p[152]-p[10]))
    rotation = np.array([x, np.cross(z, x), z])
    scale = np.linalg.norm(p[454]-p[234])/140
    local = (p-center) @ rotation.T / scale
    # Compensate for foreshortening of the far ear in a three-quarter view.
    middle = local[[168, 6, 1, 0, 13]]
    rotation[2] += np.median(middle[:, 0]/middle[:, 2])*rotation[0]
    return rotation * scale, center


def camera(person, landmarks, p, depth):
    axes, origin = camera_axes(p)
    guides = landmarks[list(SITES)]
    targets = p[list(SITES.values()), :2]
    residual = targets-(guides @ axes + origin)[:, :2]
    origin[:2] += np.median(residual, axis=0)
    origin[2] += depth
    residual = targets-(guides @ axes + origin)[:, :2]
    # Inverse multiquadric interpolation, evaluated at bind time. The jaw
    # angles are often partially hidden behind the radio or hair.
    distance = (guides[:, None]-guides[None, :])/22
    kernel = 1/np.sqrt(1+np.sum(distance**2, axis=2))
    penalties = [.35 if site in (1,28) else .025 for site in SITES]
    weights = np.linalg.solve(kernel + np.diag(penalties), residual)
    return dict(person=person, origin=origin.round(4).tolist(), axes=axes.ravel().round(6).tolist(),
                guides=np.column_stack((guides, weights)).round(5).tolist(), radius=22)


def anatomical(points):
    # Centimetres with Z up to millimetres with Y down and +Z forward.
    return (np.asarray(points)[:, [0, 2, 1]] - [0, 159, 4])*[10, -10, 10]


def pack(values, dtype):
    if not np.isfinite(values).all() or np.max(np.abs(values)) > np.iinfo(dtype).max:
        raise ValueError('Head data outside the packed range')
    return base64.b64encode(values.astype(dtype).tobytes()).decode('ascii')


def build(exports, views, cast, cameras):
    data = dict(models={}, cameras={})
    controls = {}
    for person, name in cast.items():
        sculpt = json.loads((exports/f'{name}.json').read_text())
        points = anatomical(sculpt['vertices'])
        indices = np.asarray(sculpt['triangles']).reshape(-1, 3)
        if len(points) != 33845 or len(sculpt['landmarks']) != 79:
            raise ValueError(f'{name} requires a Creator 5.9 LOD0 head')
        if not data['models']:
            # The camera sees skin, teeth and eyes. Discard auxiliary
            # occlusion surfaces and the torso under the costume.
            topology = indices
            visible = np.zeros(len(points), dtype=bool)
            visible[:28295] = True
            visible[28955:30495] = True
            ids, table = np.unique(indices[(visible & (points[:, 1] < 135))[indices].all(1)],
                                   return_inverse=True)
            data['triangles'] = pack(table.reshape(-1, 3)[:, ::-1], '<u2')
        if not np.array_equal(indices, topology):
            raise ValueError(f'Incompatible topology for {name}')
        data['models'][person] = pack(np.rint(points[ids]*100), '<i2')
        controls[person] = anatomical(sculpt['landmarks'])
    for view, p in views:
        person, *_, depth = cameras[view]
        data['cameras'][view] = camera(person, controls[person], p, depth)
    return data


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('face_landmarker', type=Path)
    parser.add_argument('exports', type=Path)
    parser.add_argument('--targets', type=Path, help='Prepare likeness targets for the second Creator pass')
    parser.add_argument('--output', type=Path, default=ROOT/'js/voidbound/head-data.mjs')
    args = parser.parse_args()
    views = dict(measure(args.face_landmarker, CAMERAS))
    if args.targets:
        from voidbound_likeness import write_targets
        write_targets(args.targets, args.exports, views, CAST, camera_axes)
        raise SystemExit(0)
    data = build(args.exports, views.items(), CAST, CAMERAS)
    args.output.write_text('// Generated by scripts/fit-voidbound-heads.py\n' +
                           'export default ' + json.dumps(data, separators=(',', ':')) + ';\n')
