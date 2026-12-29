"""Carry the polish of the Blender sculpt onto the cheaper live meshes.

Use clip 4's compact normal codec. Blend toward the smooth normal projected
at each vertex rather than relying on the few remaining large triangles.
"""
import json
from pathlib import Path
import sys

import numpy as np
from scipy.spatial import cKDTree

HERE = Path(__file__).resolve().parent
sys.path.append(str(HERE.parents[5]/'scripts/voidbound-other-astronomers'))
from web_surface import quantize, append_channel, encode


def polish(name, levels):
    folder = HERE.parents[1]/'assets/models'
    description = json.loads((folder/f'{name}.json').read_text())
    data = (folder/f'{name}.bin').read_bytes()
    parts = {m['name']:m['attributes'] for m in description['meshes']}
    payload, layers = bytearray(), []

    def read(part, key):
        attr = parts[part][key]
        count, width = attr['count'], attr['size']
        a = np.frombuffer(data, attr['type'], count*width, attr['offset']).reshape(count, width)
        return a[:, :3].astype(float)

    def unit(a):
        return a / np.maximum(1e-6, np.linalg.norm(a, axis=1, keepdims=True))

    for coarse, fine in levels:
        target = unit(read(fine, 'normal'))
        index = cKDTree(read(fine, 'position'))
        d, i = index.query(read(coarse, 'position'), k=5)
        base = unit(read(coarse, 'normal'))
        w = np.maximum(0, (target[i]*base[:, None]).sum(axis=2))**4 / (1e-8+d**2)
        smooth = unit((target[i]*w[:, :, None]).sum(axis=1))
        field = unit(.42*base + .58*smooth) - base
        delta = append_channel(payload, *quantize(field, .0075))
        if delta:
            layers.append(dict(name=coarse, count=len(base), normal=delta))

    (folder/'surface').mkdir(exist_ok=True)
    (folder/'surface'/f'{name}.bin').write_bytes(encode(layers, payload))


if __name__ == '__main__':
    polish('film-clasp', [('distant','close'), ('stage','close')])
