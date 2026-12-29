"""Transfer an artist's edits without changing the film's topology or animation data."""
import numpy as np

from master_geometry import area_vectors, dot, unit


def edited_part(part, points, faces):
    """Use local rest positions. Preserve the index and every other authored channel."""
    if points.shape != part.positions.shape or not np.array_equal(faces, part.faces):
        raise ValueError(f'{part.name} changed topology. Keep vertex IDs, triangles and winding intact.')
    if not np.isfinite(points).all():
        raise ValueError(f'{part.name} contains invalid coordinates.')
    changed = (points != part.positions).any(axis=1)
    if not changed.any():
        return part
    touched = part.faces[changed[part.faces].any(axis=1)]
    if not np.any(area_vectors(points, touched) != 0, axis=1).all():
        raise ValueError(f'{part.name} contains collapsed triangles. Separate coincident vertices.')
    # Smooth normals include the whole fan around a vertex, even if only one
    # adjacent triangle moved. Keep all other custom normals byte-for-byte.
    ids = np.unique(touched)
    mask = np.zeros(len(points), dtype=bool)
    mask[ids] = True
    fan = part.faces[mask[part.faces].any(axis=1)]
    before = geometric_normals(part.positions, fan, ids)
    after = geometric_normals(points, fan, ids)
    normals = part.normals.copy()
    normals[ids] = transport(normals[ids], before, after)
    return part.with_layers(position=points, normal=normals)


def geometric_normals(points, faces, ids):
    area = area_vectors(points.astype(np.float64), faces)
    totals = np.zeros(points.shape, dtype=np.float64)
    for corners in faces.T:
        np.add.at(totals, corners, area)
    return unit(totals[ids])


def transport(shading, before, after):
    """Rotate the original shading normals by the shortest arc of the surface normals.

    This retains brush marks, fine ridges and split shading on a bent surface.
    At a half turn the shortest arc is ambiguous. Use a stable tangent as axis.
    """
    axis = np.cross(before, after)
    cosine = dot(before, after)
    first = np.cross(axis, shading)
    result = shading + first + np.cross(axis, first)/np.maximum(1+cosine[:, None], 1e-12)
    opposite = cosine < -.9999999
    if opposite.any():
        start = before[opposite]
        basis = np.eye(3)[np.argmin(abs(start), axis=1)]
        tangent = unit(np.cross(start, basis))
        normal = shading[opposite]
        result[opposite] = 2*tangent*dot(tangent, normal)[:, None]-normal
    return unit(result)
