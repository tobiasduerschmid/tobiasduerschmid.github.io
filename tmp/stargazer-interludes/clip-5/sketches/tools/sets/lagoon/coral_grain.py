"""Tileable mineral pores and corallites in the volume of a reef.
Reef organisms grow in all directions, so their detail has no UV poles."""
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

directory = Path(__file__).resolve().parents[3]/'assets/clip5/sets'
n = 96
rng = np.random.default_rng(149)
samples = np.indices((n,n,n), dtype=np.float32).reshape(3,-1).T/n


def pulp(radius):
    field = gaussian_filter(rng.normal(size=(n,n,n)).astype('f4'),radius,mode='wrap')
    return np.clip(.5+.21*(field-field.mean())/field.std(),0,1).ravel()


def calices(count):
    seeds = np.indices((count,count,count)).reshape(3,-1).T
    positions = (seeds+rng.uniform(.22,.78,size=seeds.shape))/count
    dist, idx = cKDTree(positions, boxsize=1).query(samples,k=2)
    radius = dist[:,0]*count
    angles=(samples-positions[idx[:,0]]+.5)%1-.5
    ribs = np.cos(np.arctan2(angles[:,0],angles[:,1])*13+8*np.arcsin(angles[:,2]*count*.64))
    lip = np.exp(-np.square((radius-.316)*12))
    return (.074+.73*lip+.074*ribs*lip+.21*np.tanh(2.2*radius)).clip(0,1)


fine = pulp(.47)
medium = pulp(1.88)
soft = pulp(5.7)
reef = calices(7)
channels=np.column_stack([reef,soft,medium,fine])
directory.mkdir(parents=True,exist_ok=True)
(directory/'reef-grain.bin').write_bytes((channels*255+.5).astype(np.uint8).tobytes())
