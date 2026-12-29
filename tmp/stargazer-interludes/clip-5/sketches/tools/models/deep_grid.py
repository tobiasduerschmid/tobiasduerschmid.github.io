"""Writes large bent surfaces that began as a grid: only what the bending changed is stored, in ten bytes for each corner. js/detector-ground.mjs reads them."""
import json

import numpy as np

from pack import MODELS


def pack_grid(name, rows, columns, shifts, normal, surface, about=None):
    """ROWS and COLUMNS are (axis, places). SHIFTS maps an axis to an array of metres that is added to it. SURFACE holds four values from 0 to 1."""
    blocks, fields = [], []
    for axis, metres in shifts.items():
        low, high = float(metres.min()), float(metres.max()); blocks.append(np.round((metres-low)/(high-low)*65535).astype(np.uint16).tobytes()); fields.append({ 'axis':axis, 'low':low, 'high':high })
    blocks.append(np.round(normal.reshape(-1, 3)*127).astype(np.int8).tobytes()); blocks.append(np.round(np.clip(surface.reshape(-1, 4), 0, 1)*255).astype(np.uint8).tobytes()); data = b''.join(blocks)
    (MODELS/f'{name}.bin').write_bytes(data); (MODELS/f'{name}.json').write_text(json.dumps({ **(about or {}), 'rows':{ 'axis':rows[0], 'places':[round(float(v), 4) for v in rows[1]] }, 'columns':{ 'axis':columns[0], 'places':[round(float(v), 4) for v in columns[1]] }, 'fields':fields }) + '\n')
    print(f'{name}: {len(data)/1e6:.2f} MB, {2*(len(rows[1])-1)*(len(columns[1])-1)} triangles', flush=True)

def leaning(points, upwards):
    """The normals of a grid of POINTS (rows, columns, 3), turned to the side of UPWARDS."""
    n = np.cross(np.gradient(points, axis=0), np.gradient(points, axis=1)); n /= np.linalg.norm(n, axis=2, keepdims=True); return n*np.sign((n.reshape(-1, 3)@np.asarray(upwards, float)).mean())
