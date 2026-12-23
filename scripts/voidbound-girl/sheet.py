"""Lets a sheet of cloth come to rest on a body. The sums are done in sheet.c,
which is compiled into a temporary folder when it is first needed."""
import ctypes
import os
import subprocess
import tempfile

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
_library = None


def library():
    global _library
    if _library is None:
        built = os.path.join(tempfile.mkdtemp(prefix='voidbound-sheet-'), 'sheet.so')
        subprocess.run(['cc', '-O3', '-march=native', '-ffast-math', '-shared', '-fPIC', '-o', built,
                        os.path.join(HERE, 'sheet.c'), '-lm'], check=True)
        _library = ctypes.CDLL(built)
    return _library


def noise(shape, step, seed):
    """Smooth chance, one free value every STEP cells."""
    height, width = shape
    grid = np.random.default_rng(seed).standard_normal((int(height/step)+4, int(width/step)+4))
    ys, xs = np.arange(height)/step, np.arange(width)/step
    i, j = ys.astype(int), xs.astype(int)
    soft = lambda t: t*t*(3-2*t)
    u, v = soft(ys-i)[:, None], soft(xs-j)[None, :]
    return (grid[i][:, j]*(1-v)+grid[i][:, j+1]*v)*(1-u)+(grid[i+1][:, j]*(1-v)+grid[i+1][:, j+1]*v)*u


def rest(ground, surplus, push, spacing, cell, rounds=3200, lift=.30, seed=4, force=5., tension=.45):
    """GROUND and SPACING are in pixels of the painting, one cell is CELL of them."""
    plain = lambda values: np.ascontiguousarray(np.broadcast_to(values, ground.shape), dtype=np.float32)
    at = lambda values: values.ctypes.data_as(ctypes.POINTER(ctypes.c_float))
    body = plain(ground/cell)
    # Without a little unrest a flat sheet would never know where to fold.
    sheet = plain(body+.05*noise(ground.shape, 2.4, seed)+.05*noise(ground.shape, 6.0, seed+1)).copy()
    fields = [plain(surplus), plain(push), plain(spacing/cell)]
    library().rest(*ground.shape, at(sheet), at(body), *map(at, fields), rounds,
                   ctypes.c_float(force), ctypes.c_float(tension), ctypes.c_float(lift))
    return sheet.astype(float)*cell
