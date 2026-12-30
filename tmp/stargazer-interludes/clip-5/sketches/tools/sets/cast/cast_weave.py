"""Repeatable microgeometry and wear masks for the ship's fabric and hardware.

The 17.6 cm repeat carries three linear channels. Red is the relief of the
over-two, under-one weave. Green holds slower dye changes. Blue is the
distribution of scuffed or soiled threads. Blender and WebGL read the same
tile as data, without a transfer curve.
"""
from pathlib import Path
from struct import pack
import zlib
import numpy as np

TILE = Path(__file__).resolve().parents[3]/'assets/clip5/costumes/twill.png'
WIDTH = .176
SIZE = 1024


def field(seed):
    rng = np.random.default_rng(seed)
    v,u = np.indices((SIZE,SIZE),dtype='f')/SIZE
    def noise(nx,ny=None,x=u,y=v):
        ny = ny or nx
        grid = rng.standard_normal((ny,nx)).astype('f')
        x,y = x*nx,y*ny
        i,j = np.floor(x).astype(int),np.floor(y).astype(int)
        dx,dy = x-i,y-j
        k,h = dx*dx*(3.-2.*dx),dy*dy*(3.-2.*dy)
        def band(row):
            return (1.-k)*grid[row%ny,i%nx]+k*grid[row%ny,(i+1)%nx]
        return band(j)*(1.-h)+band(j+1)*h
    def normal(q):
        return (q-q.mean())/max(1.e-9,q.std())
    def unit(q):
        return np.clip(q,0.,1.)
    # Bent picks and ends. Their phase is periodic through all tile borders.
    warp = 210*u+.113*noise(47)+.040*noise(156,11)
    weft = 192*v+.095*noise(29)+.046*noise(16,166)
    wires = np.cos(2.*np.pi*warp),np.cos(2.*np.pi*weft)
    twill = np.cos((warp-weft)*np.pi*2./3.)
    weight = unit(1.5*twill+.83)
    pick = weight*wires[0]+(1.-weight)*wires[1]
    grain = rng.standard_normal(u.shape).astype('f')
    yarn = .72*pick+.27*twill+.29*grain+.22*noise(425,29)+.14*noise(24,434)
    # Irregular dye runs, ingrained dust and scuffs along two directions.
    bloom = .45*noise(4)+.42*noise(11)+.37*noise(29)+.31*noise(92)+.26*noise(203)
    bleach = noise(84,8,u+v,v)*.26+noise(24,156,u,v-u)*.2
    pigment = normal(bloom+bleach)
    chip = .55*noise(63)+.43*noise(155)+.28*noise(325)+.21*grain
    rub = noise(253,12,u+2*v,v)*.56 + noise(14,176,u-v,v-2*u)*.47
    pitting = np.maximum(unit((normal(chip)-1.61)*2.),unit((normal(rub)-2.)*1.63))
    scuff = normal(1.3*pitting+.26*chip+.18*bloom+.15*yarn+.08*grain)
    return np.stack([unit(.5+.196*normal(yarn)),unit(.5+.20*pigment),
                     unit(.202+.226*scuff)],axis=-1)


def save(target=TILE):
    write_tile(target,field(41375))


def write_tile(target,channels):
    # True-colour PNG with no profile and no photographic content.
    raw = np.rint(255*channels).astype('u1')
    def block(tag,data):
        return pack('>I',len(data))+tag+data+pack('>I',zlib.crc32(tag+data))
    header = pack('>2I5B',SIZE,SIZE,8,2,0,0,0)
    rows = b''.join(b'\x00'+row.tobytes() for row in raw[::-1])
    png = b'\x89PNG\r\n\x1a\n'+block(b'IHDR',header)+block(b'IDAT',zlib.compress(rows))+block(b'IEND',b'')
    target.write_bytes(png)
    print('Wrote',len(png),'bytes to',target)


if __name__=='__main__':
    save()
