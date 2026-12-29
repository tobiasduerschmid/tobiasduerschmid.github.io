"""A cube of turbulent gas that fits to itself on all sides, for the first second of the universe and for the weather of the green planet.

Writes assets/models/cosmos-fog.bin, 80 cubed points of two bytes: how dense it is, and how hot.

    tools/models/blend.sh light tools/models/cosmos_fog.py"""
from pathlib import Path

import numpy as np
from scipy import fft
from scipy.ndimage import map_coordinates

N = 80
random = np.random.default_rng(3)
k = np.fft.fftfreq(N)*N; KX, KY, KZ = np.meshgrid(k, k, np.fft.rfftfreq(N)*N, indexing='ij'); K = np.sqrt(KX**2+KY**2+KZ**2); K[0, 0, 0] = 1


def noise(slope, longest, shortest=60):
    field = fft.irfftn(fft.rfftn(random.standard_normal((N,)*3))*K**-slope*(K >= longest)*np.exp(-(K/min(shortest, N*.42))**4), workers=4); return field/field.std()


def stirring():
    """A flow that neither gathers nor thins the gas anywhere: the curl of a noise."""
    a, b, c = (fft.rfftn(noise(3.1, 1.5, 22)) for _ in range(3)); back = lambda v: fft.irfftn(1j*v, workers=4)
    v = np.stack([back(KY*c-KZ*b), back(KZ*a-KX*c), back(KX*b-KY*a)]); return v/np.sqrt((v**2).sum(0).mean())


here = np.stack(np.meshgrid(*[np.arange(N, dtype=np.float32)]*3, indexing='ij'))
gas, heat = noise(2.1, 1.5), noise(2.3, 1.5)
for _ in range(3):
    flow = stirring()
    for _ in range(9):
        back = here-flow*.55; gas = map_coordinates(gas, back, order=3, mode='grid-wrap'); heat = map_coordinates(heat, back, order=3, mode='grid-wrap')
    gas = gas/gas.std()+.10*noise(1.6, 6); heat = heat/heat.std()+.06*noise(1.6, 6)


def spread(field):
    """Every value as often as any other, so that a shader knows what share of the gas lies over a threshold."""
    rank = np.empty(field.size); rank[np.argsort(field.ravel())] = np.arange(field.size); return np.round(rank/field.size*255).astype(np.uint8).reshape(field.shape)


out = Path(__file__).resolve().parents[2]/'assets/models/cosmos-fog.bin'
out.write_bytes(np.stack([spread(gas), spread(heat)], -1).tobytes()); print(out.stat().st_size/1e6, 'MB')
