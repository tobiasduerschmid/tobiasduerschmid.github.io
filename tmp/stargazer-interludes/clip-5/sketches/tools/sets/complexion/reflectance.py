"""Fit incident studio light to each calibrated skin projection.

Run python3 sketches/tools/sets/complexion/reflectance.py after refitting a face.
Reads only the current neutral head packets and the approved portrait pigments.
The resulting numbers describe light against the normal, never image content.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image


SKETCHES = Path(__file__).resolve().parents[3]
CAST = SKETCHES / 'assets/clip5/faces'
TARGET = SKETCHES / 'js/film-crew-calibration.mjs'
ACTORS = ('sophia', 'mara', 'malik', 'captain')


def layer(diagonal, cross):
    return np.eye(3) * (diagonal-cross) + cross


def linear_srgb(pixels):
    c = pixels / 255.
    return np.where(c < .04045, c/12.92, ((c+.055)/1.055)**2.4)


def undeveloped(pixels):
    """Inverse of the project's filmCurve in scene-linear units."""
    rgb = linear_srgb(pixels)
    y = np.clip(rgb @ np.linalg.inv(layer(1.10404, -.05202)), 0., .985)
    a = 2.51 - 2.43*y
    b = .07 - .59*y
    energy = (-b + np.sqrt(b*b + .56*a*y))/(2*a*.74)
    return np.maximum(.004, energy @ np.linalg.inv(layer(.90, .05)))


def sample_pixels(path, uv):
    with Image.open(path) as source:
        pixels = np.asarray(source)
        pos = np.clip(uv * [1., -1.] + [0., 1.], 0., 1.)
        x, y = np.floor(pos * (np.array(source.size)-1)).astype(int).T
        ink = pixels[y, x]
    alpha = ink[:, 3]/255. if ink.shape[1]==4 else np.ones(len(uv))
    return ink[:, :3], alpha


def projected(path, uv):
    pixels, alpha = sample_pixels(path, uv)
    return undeveloped(pixels), alpha


def field(normals):
    """Real spherical harmonics to order two, matching film-crew-light.mjs."""
    x, y, z = normals.T
    return np.column_stack([np.ones(len(x)), x, y, z, x*y, y*z, x*z,
                            x*x-y*y, 3*z*z-1])


def estimate(basis, readings, area):
    """Robustly fit log irradiance, rejecting highlights and pigmented outliers."""
    weights = area / area.sum()
    # Damp high angular frequencies and unobserved surface directions.
    prior = np.diag([.0005, .009, .009, .009, .035, .035, .035, .024, .03])
    confidence = weights
    for _ in range(7):
        weighted = basis.T * confidence
        fit = np.linalg.solve(weighted @ basis + prior, weighted @ readings)
        residual = np.linalg.norm(readings - basis @ fit, axis=1)
        confidence = weights * np.minimum(1., .55/np.maximum(.01, residual))
    return fit


def surface(positions, faces):
    a, b, c = positions[faces].transpose(1, 0, 2)
    edges = np.cross(b-a, c-a)
    raw = np.zeros_like(positions)
    for vertex in faces.T:
        np.add.at(raw, vertex, edges)
    area = np.linalg.norm(raw, axis=1)
    return raw/np.maximum(area[:, None], 1.e-12), area


def guides(points, eyes, tint):
    span = .5 * (eyes[1, 0] - eyes[0, 0])
    x, y, z = ((points - eyes.mean(0))/span).T
    # Exclude the eyes, hairline, brow, beard, nares, vermilion and ear kit.
    clear = (tint[:, 2] < .04) & (tint[:, 3] < .15)
    clear &= (y > -1.97) & (y < 1.37) & (z > -.82) & (abs(x) < 2.05)
    clear &= ((y < -.17) | (y > .68) | (abs(x) < .31))
    clear &= ((y > -1.05) | (abs(x) > .62))
    mid = clear & (abs(x) < 1.21) & (abs(x) > .53) & (y < -.2) & (y > -1.44)
    return clear, mid


def measure(key):
    meta = json.loads((CAST/(key+'.json')).read_text())
    blob = (CAST/(key+'.bin')).read_bytes()

    def group(pointer, width, dtype='<f4'):
        offset, size = pointer
        return np.frombuffer(blob, dtype, size, offset).reshape(-1, width)

    points = group(meta['position'], 3).astype(float)
    return fit_views(key, points, group(meta['components']['0'], 3, '<u2'),
                     np.asarray(meta['eyes']), group(meta['tint'], 4),
                     group(meta['uv'], 2), group(meta['turning'], 3),
                     CAST/(key+'.png'), CAST/(key+'-turn.png'))


def fit_views(key, points, faces, eyes, tint, uv, side, front_path, turn_path):
    """Use the renderer's +Y up, +Z forward points and bottom-origin UVs."""
    normals, area = surface(points.astype(float), faces)
    clear, mid = guides(points, eyes, tint)
    readings = []
    for name, path, sites, coverage in [('front', front_path, uv, tint[:, 0]),
                                        ('turn', turn_path, side[:, :2], side[:, 2])]:
        rgb, alpha = projected(path, sites)
        visible = (alpha > .93) & (coverage > .43) & (area > 1.e-10)
        readings.append((name, rgb, visible, coverage * area))
    # Share an absolute exposure and pigment between both views of one actor.
    patches = [rgb[visible & mid] for _, rgb, visible, _ in readings]
    reference = np.median(np.concatenate(patches), axis=0)
    if not np.all(np.isfinite(reference)):
        raise ValueError(f'No intact skin samples for {key}')
    result = {'mid': reference.round(6).tolist()}
    for name, rgb, visible, weight in readings:
        valid = clear & visible
        model = field(normals[valid])
        ratios = np.log2(rgb[valid]/reference)
        fit = estimate(model, ratios, weight[valid])
        result[name] = fit.round(6).tolist()
        deviation = np.median(abs(ratios - model @ fit))
        print(key, name, len(model), 'samples, median residual', round(float(deviation), 3), 'stops')
    return result


def main():
    data = {actor: measure(actor) for actor in ACTORS}
    text = '// Fitted from the neutral crew by tools/sets/complexion/reflectance.py.\n'
    text += 'export const exposures = {\n'
    for key, values in data.items():
        text += f'  {key}: {{\n'
        for name, value in values.items():
            text += f'    {name}: {json.dumps(value, separators=(",", ":"))},\n'
        text += '  },\n'
    TARGET.write_text(text + '};\n')


if __name__ == '__main__':
    main()
