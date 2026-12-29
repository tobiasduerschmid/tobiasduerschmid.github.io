"""A cube of turbulent air that fits to itself on all sides: the weather of the launch, and the billows of its steam. Every value is as frequent as any other.

Writes assets/models/launch-gas.bin, 96 cubed points of one byte."""
from pathlib import Path

import numpy as np
from scipy import fft
from scipy.ndimage import map_coordinates

N = 96
random = np.random.default_rng(3)
k = np.fft.fftfreq(N)*N; KX, KY, KZ = np.meshgrid(k, k, np.fft.rfftfreq(N)*N, indexing='ij'); K = np.sqrt(KX**2+KY**2+KZ**2); K[0, 0, 0] = 1


def noise(slope, longest, shortest=60):
    field = fft.irfftn(fft.rfftn(random.standard_normal((N,)*3))*K**-slope*(K >= longest)*np.exp(-(K/min(shortest, N*.42))**4), workers=4); return field/field.std()


def stirring():
    """A flow that neither gathers nor thins the air anywhere: the curl of a noise."""
    a, b, c = (fft.rfftn(noise(3.1, 1.5, 22)) for _ in range(3)); back = lambda v: fft.irfftn(1j*v, workers=4)
    v = np.stack([back(KY*c-KZ*b), back(KZ*a-KX*c), back(KX*b-KY*a)]); return v/np.sqrt((v**2).sum(0).mean())


here = np.stack(np.meshgrid(*[np.arange(N, dtype=np.float32)]*3, indexing='ij')); gas = noise(2.1, 1.5)
for _ in range(3):
    flow = stirring()
    for _ in range(9): gas = map_coordinates(gas, here-flow*.55*N/128, order=3, mode='grid-wrap')
    gas = gas/gas.std()+.10*noise(1.6, 6)
rank = np.empty(gas.size); rank[np.argsort(gas.ravel())] = np.arange(gas.size)
out = Path(__file__).resolve().parents[2]/'assets/models/launch-gas.bin'; out.write_bytes(np.round(rank/gas.size*255).astype(np.uint8).tobytes()); print(out.stat().st_size/1e6, 'MB')
