"""Ambient contact for the sculpted ear and the radio pressed against it.

The direct light still follows the moving fixtures in the scene. Integrate
only the small part of the hemisphere that the earpiece blocks in bind space.
"""
import numpy as np
from mathutils.bvhtree import BVHTree

from groom.hardware import Workshop, headset, receiver
from sculpt import deform


def fitted_radio(key):
    """Return the same ceramic shell and soft pads used in the groom, in metres."""
    shop = Workshop()
    if key == 'sophia':
        receiver(shop)
    elif key == 'mara':
        headset(shop)
    for part in shop.parts():
        if part.name != 'Microphone' and part.finish in {'Padding', 'Silicone', 'Ceramic'}:
            yield deform(key, part.vertices), part.faces


def receiver_field(key, skin):
    """The moving boom, nose stud and grille have no contact with the concha."""
    parts = list(fitted_radio(key))
    if not parts:
        return None, np.zeros(len(skin), bool)
    vertices = np.vstack([points for points, _ in parts])
    starts = np.cumsum([0] + [len(points) for points, _ in parts[:-1]])
    indices = np.vstack([faces + offset for (_, faces), offset in zip(parts, starts)])
    nearby = ((skin > vertices.min(0) - .019) & (skin < vertices.max(0) + .019)).all(1)
    return BVHTree.FromPolygons(vertices.tolist(), indices.tolist(), all_triangles=True), nearby


def covered_distance(gear, origin, direction, skin_hit):
    # Only account for an occluder if it is nearer than the adjacent fold.
    # Fold 19 mm of local visibility onto the existing 84 mm skin falloff.
    delta = gear.ray_cast(origin, direction, .019)[3]
    if delta is None:
        return skin_hit
    contact = delta * (.084 / .019)
    return min(contact, skin_hit) if skin_hit is not None else contact
