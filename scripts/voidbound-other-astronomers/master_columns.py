"""The original column profiles, before the player drops distant joints.

The stream in reef-ground.bin is a set of Voronoi cells, each described by
a sequence of horizontal rings from crown to foot. Recover the full profile
here so weathering follows the artist's existing breaks, even in the distance.
"""
from dataclasses import dataclass
from functools import lru_cache
import json
import struct
import zlib

import numpy as np

from master_files import MODELS


@dataclass
class Column:
    rings: np.ndarray
    light: np.ndarray
    hanging: bool
    wear: float
    distance: int
    seed: int

    @property
    def control_rows(self):
        # Original side pairs in reef-ground.mjs, in their original order.
        n = len(self.rings)
        if self.distance < 18:
            return np.arange(n)
        return np.array([1, n-1] if self.hanging else [1, n-2, n-1])


def streams():
    """Read the deinterleaved byte planes saved by the reef modelling tools."""
    data = zlib.decompress((MODELS/'reef-ground.bin').read_bytes())
    size, = struct.unpack_from('<I', data)
    cursor = 4+size
    description = json.loads(data[4:cursor])
    rows = {}
    for part in description['parts']:
        width = np.dtype(part['type']).itemsize
        n = part['count']
        planes = np.frombuffer(data, np.uint8, width*n, cursor).reshape(width, n)
        values = planes.T.copy().view('<'+np.dtype(part['type']).str[1:]).ravel()
        if stride := part['steps']:
            values = values.reshape(-1, stride).cumsum(axis=0, dtype=part['type']).ravel()
        rows[part['name']] = values
        cursor += n*width
        if part['name'] == 'light':
            break
    return description['about'], rows


@lru_cache(maxsize=1)
def fields():
    """Match each 26 m culling field to the columns of the compact model."""
    about, rows = streams()
    points = np.column_stack([rows[key] for key in 'xyz'])
    light = rows['light'].reshape(-1, 2)
    scale = about['size']/65535
    groups = {}
    start = 0
    for seed, header in enumerate(rows['heads'].reshape(-1, 5)):
        corners, levels, hanging, wear, distance = map(int, header)
        stop = start+levels*corners
        delta = points[start:stop].reshape(levels, corners, 3)
        delta[0] = delta[0].cumsum(axis=0)
        rings = about['low'] + scale*delta.cumsum(axis=0, dtype=np.uint16)
        shade = light[start+seed+1:stop+seed+1].reshape(levels, corners, 2)
        column = Column(rings, shade, bool(hanging), wear/1000, distance, seed)
        groups.setdefault(tuple(np.floor(rings[0, 0, [0, 2]]/26)), []).append(column)
        start = stop
    return list(groups.values())
