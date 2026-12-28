"""Subdivision of the clip's indexed meshes, including their animation attributes.

The three lantern grades are cumulative prefixes of one triangle stream.
Texture and material boundaries deliberately duplicate vertices. One geometric
edge must trace the same arc in every chart, even when its indices differ.
"""
from dataclasses import dataclass, field, replace

import numpy as np


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-15)


def dot(a, b):
    return np.einsum('ij,ij->i', a, b)


@dataclass
class Part:
    name: str
    faces: np.ndarray
    layers: dict
    normalized: dict = field(default_factory=dict)
    grades: tuple = ()

    @property
    def positions(self):
        return self.layers['position']

    @property
    def normals(self):
        return self.layers['normal']

    def with_layers(self, **changed):
        return replace(self, layers={**self.layers, **changed})

    def with_access(self, values):
        return replace(self.with_layers(skyAccess=values), normalized={**self.normalized, 'skyAccess': True})


def read_part(spec, data):
    """Read the archive exactly, retaining the declared data types and indexing."""
    def read(attr):
        size = attr.get('size', 1)
        return np.frombuffer(data, attr['type'], attr['count']*size, attr['offset']).reshape(-1, size)

    layers = {k: read(attr) for k, attr in spec['attributes'].items()}
    normalized = {k: attr.get('normalized', attr['type'] != 'float32') for k, attr in spec['attributes'].items()}
    faces = read(spec['index']).reshape(-1, 3).astype(np.int32)
    return Part(spec['name'], faces, layers, normalized, tuple(spec.get('grades', ())))


def unpack(spec, data):
    """Repair collapsed control triangles before giving them to Blender."""
    part = read_part(spec, data)
    faces, layers = part.faces, part.layers
    a, b, c = layers['position'][faces].transpose(1, 0, 2)
    area = np.cross(b-a, c-a)
    keep = np.any(area != 0, axis=1)
    # A few light cards were authored twice on exactly the same three points.
    # Blender discards such faces. Do it before subdivision so both exports agree.
    count = len(layers['position'])
    i, j, k = np.sort(faces.astype(np.int64), axis=1).T
    _, first = np.unique((i*count+j)*count+k, return_index=True)
    unique = np.zeros(len(faces), dtype=bool)
    unique[first] = True
    keep &= unique
    layers['normal'] = repair_normals(layers['normal'], faces, area)
    part.normalized['normal'] = False
    return select_faces(part, keep)


def select_faces(part, keep):
    """Filtering a triangle must shorten every grade that contains it."""
    if keep.all():
        return part
    grades = tuple(3*int(keep[:n//3].sum()) for n in part.grades)
    return replace(part, faces=part.faces[keep], grades=grades)


def repair_normals(raw, faces, area):
    normals = raw[:, :3].astype(np.float32)
    missing = ~normals.any(axis=1)
    if missing.any():
        # A few packed light cards include corners with no shading normal.
        totals = np.zeros_like(normals)
        for ids in faces.T:
            np.add.at(totals, ids, area)
        normals[missing] = totals[missing]
        normals[~normals.any(axis=1)] = (0, 1, 0)
    return unit(normals)


def subdivide(part):
    """Split every triangle four ways while keeping UV islands and index ranges intact."""
    edges = part.faces[:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2)
    edges.sort(axis=1)
    count = len(part.positions)
    ids, shared, incidence = np.unique(edges[:, 0].astype(np.int64)*count + edges[:, 1],
                                       return_inverse=True, return_counts=True)
    endpoints = np.column_stack(np.divmod(ids, count)).astype(np.int32)
    middles = shared.reshape(-1, 3).astype(np.int32) + count
    faces = children(part.faces, middles)
    extra = interpolate(part, endpoints, incidence)
    layers = {k: np.concatenate([values, extra[k]]) for k, values in part.layers.items()}
    flat = np.concatenate([part.positions, part.positions[endpoints].mean(axis=1)])
    layers['position'] = preserve_winding(flat, layers['position'], faces)
    refined = replace(part, faces=faces, layers=layers, grades=tuple(4*n for n in part.grades))
    # On very small joins a float32 midpoint can round onto the end of
    # its edge. Keep the surviving children and the original vertex IDs.
    keep = np.any(area_vectors(refined.positions, faces) != 0, axis=1).reshape(-1, 4)
    if not keep.all():
        # At a one-ULP corner even the central child can collapse. Retain
        # the original facet rather than opening a pinhole in the surface.
        whole = ~keep.any(axis=1)
        faces.reshape(-1, 4, 3)[whole, 0] = part.faces[whole]
        keep[whole, 0] = True
    return select_faces(refined, keep.ravel())


def area_vectors(positions, faces):
    a, b, c = positions[faces].transpose(1, 0, 2)
    return np.cross(b-a, c-a)


def shading(points, faces):
    """Weight broad planes more than narrow bevels without flattening a notch."""
    area = area_vectors(points, faces)
    size = np.linalg.norm(area, axis=1)
    if np.any(size == 0):
        raise ValueError('Collapsed facet')
    weighted = area/np.sqrt(size[:, None])
    normals = np.zeros_like(points)
    for ids in faces.T:
        np.add.at(normals, ids, weighted)
    return unit(normals)


def preserve_winding(before, after, faces):
    """Reject offsets that would fold a long thin triangle across a neighbour."""
    original = area_vectors(before, faces)
    minimum = .12*dot(original, original)
    candidate = after.copy()
    scan = slice(None)
    while True:
        folded = dot(area_vectors(candidate, faces[scan]), original[scan]) < minimum[scan]
        if not folded.any():
            return candidate
        vertices = np.unique(faces[scan][folded])
        candidate[vertices] = before[vertices]
        # Only changed triangles and their neighbours can still fail.
        touched = np.zeros(len(candidate), dtype=bool)
        touched[vertices] = True
        scan = np.flatnonzero(touched[faces].any(axis=1))


def children(faces, middles):
    a, b, c = faces.T
    ab, bc, ca = middles.T
    return np.column_stack((a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca)).reshape(-1, 3)


def interpolate(part, edges, incidence):
    a, b = edges.T
    result = arc_midpoints(part, edges, incidence)
    if 'held' in part.layers:
        result.update(skin_weights(part, edges))
    for key, values in part.layers.items():
        if key in result:
            continue
        if values.dtype.kind == 'f':
            result[key] = (values[a] + values[b]) * .5
        elif part.normalized[key]:
            result[key] = np.rint((values[a].astype(np.float32) + values[b]) * .5).astype(values.dtype)
        else:
            # The solar weaver uses discrete material IDs.
            result[key] = values[a]
    return result


def arc_midpoints(part, edges, incidence):
    """Cubic Hermite arc with endpoint tangents projected onto the two tangent planes.

    Keep cuts and sharp joints straight. Limit the sag against the chord length
    to avoid spikes where the original normals are almost opposite.
    """
    a, b = edges.T
    p, n = part.positions, part.normals
    left, right = n[a], n[b]
    chord = p[b] - p[a]
    sag = (dot(chord, right)[:, None]*right - dot(chord, left)[:, None]*left) * .125
    facing = dot(left, right)
    length = np.linalg.norm(chord, axis=1)
    limit = .14*length / np.maximum(1e-15, np.linalg.norm(sag, axis=1))
    weight = np.minimum(limit, 1 + .31*(1-facing))
    weight *= np.clip(2*(facing+.15), 0, 1)
    weight[incidence != 2] = 0
    turn = left + right
    opposite = facing < -.999
    turn[opposite] = left[opposite]
    return {'position': (p[a] + p[b])*.5 + sag*weight[:, None], 'normal': unit(turn)}


def skin_weights(part, edges):
    """Combine equal bone IDs before choosing the four strongest joint influences."""
    bones = part.layers['bones'][edges].reshape(-1, 8)
    held = part.layers['held'][edges].reshape(-1, 8).astype(np.int16)
    for i in range(1, 8):
        same = bones[:, :i] == bones[:, i:i+1]
        row, col = np.nonzero(same & (held[:, :i] > 0))
        held[row, col] += held[row, i]
        held[row, i] = 0
    best = np.argsort(-held, axis=1, kind='stable')[:, :4]
    picked = np.take_along_axis(held, best, axis=1)
    ids = np.take_along_axis(bones, best, axis=1)
    values = np.rint(picked*255. / picked.sum(axis=1, keepdims=True)).astype(np.int16)
    values[:, 0] += (255 - values.sum(axis=1)).astype(np.int16)
    return {'bones': ids, 'held': values.astype(np.uint8)}
