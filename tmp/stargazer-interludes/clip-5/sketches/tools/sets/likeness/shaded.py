"""A plain shaded picture of a mesh without a graphics card: enough to judge a head's form from any side."""
import numpy as np
from PIL import Image, ImageDraw
import form


def shaded(points, triangles, view, size=900, colour=None, over=2):
    seen = form.in_camera(points, view); uv = form.project(points, view)*size*over
    normal = np.cross(seen[triangles[:, 1]] - seen[triangles[:, 0]], seen[triangles[:, 2]] - seen[triangles[:, 0]])
    normal /= np.linalg.norm(normal, axis=1)[:, None] + 1e-12
    # Smooth shading per corner would need a real rasteriser; flat triangles at twice the size are close enough.
    light = np.clip(normal@np.array([.45, .45, .77]), 0, 1)*.85 + .15*np.clip(normal@np.array([-.8, .1, .6]), 0, 1) + .08
    page = Image.new('RGB', (size*over, size*over), (10, 20, 28)); pen = ImageDraw.Draw(page)
    for t in np.argsort(seen[triangles].mean(1)[:, 2]):
        if normal[t, 2] <= 0: continue
        tone = np.full(3, 235.) if colour is None else colour[t]
        pen.polygon([tuple(uv[i]) for i in triangles[t]], fill=tuple(int(v) for v in np.clip(tone*light[t], 0, 255)))
    return page.resize((size, size), Image.LANCZOS)
