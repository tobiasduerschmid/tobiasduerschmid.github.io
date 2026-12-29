"""Writes shapes as small as they get, for js/reef-store.mjs: assets/models/<name>.bin.

Everything is rounded to whole numbers, written as the difference from what came before, each byte with its like, and then deflated.
The file begins with the length of a list that says what follows."""
import json
import struct
import zlib

import numpy as np

import pack as packing
from reef_kit import to_blender


def _planes(values):
    """The bytes of whole numbers, all first bytes together, then all second ones."""
    return np.ascontiguousarray(values).view(np.uint8).reshape(-1, values.dtype.itemsize).T.tobytes()

def _steps(values):
    """Differences between neighbours along the first direction, as unsigned numbers of the same size."""
    out = values.copy(); out[1:] = values[1:]-values[:-1]; return out

def folded(n):
    """A direction as two numbers: the octahedron unfolded into a square."""
    n = n/np.maximum(np.abs(n).sum(1, keepdims=True), 1e-9); p = n[:, :2].copy(); low = n[:, 2] < 0; s = np.where(p >= 0, 1., -1.)
    p[low] = ((1-np.abs(n[:, [1, 0]]))*s)[low]; return np.round(p*127).astype(np.int8)

class Store:
    def __init__(self): self.blocks, self.parts = [], []
    def add(self, name, values, steps=False):
        values = np.ascontiguousarray(values); self.parts.append({ 'name':name, 'type':values.dtype.name, 'count':int(values.size), 'steps':int(np.prod(values.shape[1:])) if steps else 0 })
        self.blocks.append(_planes(_steps(values) if steps else values))
    def write(self, name, about):
        head = json.dumps({ 'about':about, 'parts':self.parts }, separators=(',', ':')).encode(); head += b' '*(-len(head) % 4)
        data = zlib.compress(struct.pack('<I', len(head))+head+b''.join(self.blocks), 9); (packing.MODELS/f'{name}.bin').write_bytes(data); print(f'{name}: {len(data)/1e6:.2f} MB', flush=True)

def store(name, shapes, about, layers=('light', 'skin'), sharp=35.):
    """Meshes with their masks. About a five-hundredth of a millimetre to a metre of size is lost."""
    file, meshes = Store(), []
    for title, shape in shapes.items():
        parts = packing._corners(to_blender(shape, title, sharp(title) if callable(sharp) else sharp, layers, uv=False)); p = parts['position']; low, size = p.min(0), max(float(np.ptp(p, axis=0).max()), 1e-6)
        place = np.round((p-low)/size*65535).astype(np.uint16); normal = folded(parts['normal']); masks = [np.round(parts[k].clip(0, 1)*255).astype(np.uint8) for k in layers]
        rows = np.concatenate([place.view(np.uint8).reshape(len(place), -1), normal.view(np.uint8)]+masks, 1); _, first, index = np.unique(rows.view(np.dtype((np.void, rows.shape[1]))).ravel(), return_index=True, return_inverse=True)
        order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); first, index = first[order], rank[index.ravel()]
        # New points come in the order in which they are used, so an index is best written as how far back it reaches.
        high = np.maximum.accumulate(np.r_[-1, index])[:-1]; back = (high+1-index).astype(np.uint32)
        file.add(title+' position', place[first], True); file.add(title+' normal', normal[first].astype(np.int8), True)
        for k, m in zip(layers, masks): file.add(title+' '+k, m[first], True)
        file.add(title+' index', back); meshes.append({ 'name':title, 'low':[round(float(v), 5) for v in low], 'size':round(size, 6), 'triangles':len(index)//3 })
    file.write(name, { **about, 'meshes':meshes, 'layers':list(layers) }); print(', '.join(f"{m['name']} {m['triangles']}" for m in meshes), flush=True)
