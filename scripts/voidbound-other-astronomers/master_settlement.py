"""Light the ocean floor against its permanent, posed neighbours."""
import json

import numpy as np
from mathutils.bvhtree import BVHTree

from master_geometry import unpack
from master_rays import visibility
from master_surface import model


def posed_tree(structures):
    """Lay the same shadow proxies as the film into one world-space BVH."""
    positions, faces, cursor = [], [], 0
    for part, instances in structures:
        for columns in instances:
            transform = np.asarray(columns).reshape(4, 4).T
            positions.append(part.positions @ transform[:3, :3].T + transform[:3, 3])
            faces.append(part.faces+cursor)
            cursor += len(part.positions)
    return BVHTree.FromPolygons(np.vstack(positions).tolist(), np.vstack(faces).tolist(),
                                all_triangles=True)


def foundations(cache, placements):
    """Use the control archive so the build order of the two Blender files is immaterial."""
    city = cache/'control'/'reef-city.json'
    data = json.loads(city.read_text())
    specs = {mesh['name']: mesh for mesh in data['meshes']}
    binary = city.with_suffix('.bin').read_bytes()
    for key, instances in placements.items():
        part = model('reef-city', unpack(specs[key], binary), data['source'])
        yield part, instances


def settle(sand, blockers, samples):
    # The sand already knows the shadows of the cliffs. Trace only the short
    # paths to a wall, a column base or one of the round houses. Preserve the
    # moving caustics, direct sun, sand mask and the independent lamp channels.
    open_sky = visibility(blockers, sand.positions, sand.normals, 2.4, samples)/255.
    light = sand.layers['light'].copy()
    light[:, :2] = np.rint(light[:, :2]*open_sky)
    return sand.with_layers(light=light)


def shade_foundations(sand, cache, placements, samples):
    return settle(sand, posed_tree(foundations(cache, placements)), samples)
