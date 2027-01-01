"""Reads the strands of an Unreal groom asset (.uasset) without Unreal.
The groom's source strands (FHairDescription) sit in the file as one Oodle-compressed buffer; payloads.py unpacks it,
this file parses it (format: HairStrandsCore/Private/HairDescription.cpp and MeshDescription/Public/MeshAttributeArray.h).

    from hairdesc import read
    groom = read('/…/Hair_S_Updo.uasset')      # {'vertices': n, 'strands': m, 'vertex': {...}, 'strand': {...}, 'groom': {...}}
    groom['vertex']['position']                # (n, 3) float32, Unreal centimetres: x = the head's left, y = forward (the face looks to +y), z = up
    groom['strand']['strandvertexcount']       # (m,) int32, points per strand, in order

Command line: python3 hairdesc.py file.uasset [out.npz]"""
import struct, sys
import numpy as np
from payloads import payloads
KINDS = {0: ('<f4', 4), 1: ('<f4', 3), 2: ('<f4', 2), 3: ('<f4', 1), 4: ('<i4', 1), 5: ('?', 1)}
class Reader:
    def __init__(self, data): self.d, self.p = data, 0
    def take(self, fmt):
        v = struct.unpack_from('<' + fmt, self.d, self.p); self.p += struct.calcsize('<' + fmt); return v[0] if len(v) == 1 else v
    def string(self):
        n = self.take('i')
        if n == 0: return ''
        if n < 0: s = self.d[self.p: self.p - 2 * n].decode('utf-16-le'); self.p -= 2 * n
        else: s = self.d[self.p: self.p + n].decode('latin-1'); self.p += n
        return s.rstrip('\0')
    def array(self, dtype, count):
        a = np.frombuffer(self.d, dtype, count, self.p); self.p += a.nbytes; return a
def names(r):
    r.take('I')                                   # extent
    count = r.take('I')
    if count == 0: return []
    start = r.p
    try:                                          # older archives: one string per element
        out = []
        for _ in range(count):
            n = struct.unpack_from('<i', r.d, r.p)[0]
            if not 0 < n < 256 or r.d[r.p + 4 + n - 1] != 0 or any(b < 32 or b > 126 for b in r.d[r.p + 4: r.p + 4 + n - 1]): raise ValueError
            out.append(r.string())
        return out
    except (ValueError, struct.error): r.p = start
    unique = [r.string() for _ in range(r.take('I'))]
    if len(unique) == 1: return unique * count
    if len(unique) == count: return unique
    size = r.take('B'); index = r.array(('<u1', '<u2', '<u4')[size], count)
    return [unique[i] for i in index]
def attributes(r):
    r.take('i')                                   # number of elements
    out = {}
    for _ in range(r.take('i')):
        name = r.string(); kind = r.take('I'); extent = r.take('I')
        elements = r.take('i'); channels = []
        for _ in range(r.take('i')):
            if kind == 6: channels.append(names(r)); continue
            if kind == 7: raise ValueError('transform attribute: not handled')
            dtype, width = KINDS[kind]
            if extent == 0:                        # a list of any length per element, stored in chunks
                items = []
                for _ in range(r.take('i')):
                    values = r.array(dtype, r.take('i') * width).reshape(-1, width) if width > 1 else r.array(dtype, r.take('i'))
                    n = r.take('i'); start = r.array('<i4', n); count = r.array('<i4', n); r.array('<i4', n)
                    items += [values[a: a + b] for a, b in zip(start, count)]
                r.take('i'); r.p += np.dtype(dtype).itemsize * width
                channels.append(items); continue
            ext = r.take('I'); size = r.take('i'); count = r.take('i')
            a = r.array(dtype, count * size // np.dtype(dtype).itemsize)
            channels.append(a.reshape(count, -1) if a.size != count else a)
        if kind == 6: r.string()                   # default value
        else: r.p += np.dtype(KINDS[kind][0]).itemsize * KINDS[kind][1] * max(extent, 1)
        r.take('I')                               # flags
        out[name] = channels[0] if len(channels) == 1 else channels
    return out
def parse(raw):
    r = Reader(raw)
    vertices, strands = r.take('i'), r.take('i')
    g = dict(vertices=vertices, strands=strands, vertex=attributes(r), strand=attributes(r), groom=attributes(r))
    g['rest'] = len(raw) - r.p
    return g
def read(path):
    data = open(path, 'rb').read()
    best = None
    for at, raw in payloads(data):
        try: g = parse(raw)
        except Exception as e: continue
        if 'position' in g['vertex'] and (best is None or g['vertices'] > best['vertices']): best = g
    if best is None: raise ValueError(f'no hair description found in {path}')
    return best
if __name__ == '__main__':
    g = read(sys.argv[1])
    print(g['vertices'], 'points,', g['strands'], 'strands, unread bytes', g['rest'])
    for level in ('vertex', 'strand', 'groom'):
        for k, v in g[level].items():
            print(' ', level, k, getattr(v, 'dtype', type(v).__name__), getattr(v, 'shape', len(v)), (v[:3].tolist() if hasattr(v, 'tolist') else v[:3]))
    if len(sys.argv) > 2:
        flat = {f'{level}/{k}': np.asarray(v) for level in ('vertex', 'strand', 'groom') for k, v in g[level].items()}
        np.savez_compressed(sys.argv[2], **flat)
