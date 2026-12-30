"""Physical weave repeats for close portraits. One channel per interlacing.

Run this once alongside cast_weave.py before a fresh cast build. The materials
pack this linear tile in each rig. The player reads a shared mipmapped copy.
"""
import numpy as np
from cast_weave import SIZE, TILE, write_tile

YARN_TILE = TILE.with_name('yarn.png')
DENIM,CANVAS,WEB = 0,1,2


def fabric(channel,spacing,contrast,height,sheen,dye=(1.,1.,1.)):
    """Repeat and peak height in metres, linear dye response and pile strength."""
    return dict(channel=channel,repeat=.096*spacing,contrast=contrast,
                height=height,sheen=sheen,dye=list(dye))


# Shared calibration. The web packet carries only the profiles the actor wears.
WEAVES = {
    'Shipboard twill':fabric(DENIM,1.08,1.65,.00028,.035,(.76,.75,.77)),
    'Denim fold':     fabric(DENIM,1.08,1.76,.00030,.044,(1.05,1.02,.93)),
    'Shirt':          fabric(CANVAS,.91,1.15,.00018,.033,(1.39,1.19,1.01)),
    'Jersey rib':     fabric(CANVAS,.96,1.21,.00017,.032,(2.,1.77,1.51)),
    'Fired canvas':   fabric(CANVAS,1.13,.91,.00021,.019,(1.13,1.04,.99)),
    'Canvas tape':    fabric(CANVAS,1.06,.86,.00017,.014),
    'Webbing':        fabric(WEB,1.24,1.75,.00031,.024,(.74,.77,.99)),
    'Harness':        fabric(WEB,.96,1.03,.00017,.022),
    'Midnight wool':  fabric(DENIM,1.18,1.68,.00023,.046,(.95,.89,.92)),
    'Linen':          fabric(CANVAS,1.11,1.04,.00018,.022,(.88,.86,.89)),
    'Flight twill':   fabric(CANVAS,1.11,.74,.00014,.011),
}


def add_weaves(packet):
    """Give the player only the weave profiles used by this costume."""
    for part in packet['wardrobe']:
        if part['name'] in WEAVES:
            part['yarn'] = WEAVES[part['name']]
            packet['yarns'] = YARN_TILE.name


def _noise(rng,nx,ny,u,v):
    """A periodic lattice keeps thread deflection continuous across a cut."""
    grid = rng.standard_normal((ny,nx),dtype='f')
    def axis(q,n):
        p = q*n
        i = np.floor(p).astype('i4')
        f = (p-i).astype('f')
        return i%n,(i+1)%n,f*f*(3.-2.*f)
    x,xx,k = axis(u,nx)
    y,yy,h = axis(v,ny)
    return ((1.-k)*grid[y,x]+k*grid[y,xx])*(1.-h)+((1.-k)*grid[yy,x]+k*grid[yy,xx])*h


def _crossings(i,j,pattern):
    """True where the warp passes above a pick in the weave draft."""
    if pattern==DENIM:
        return (i-j)%4!=0
    if pattern==WEB:
        return (i//2+j//2)%2==0
    return (i+j)%2==0


def _yarn(across,along,over):
    # A thread rises gradually to cross its neighbour, then turns under.
    # Helical plies catch light on the crest and disappear into the valleys.
    start = np.floor(along-.5).astype('i4')
    weight = np.clip((along-.5-start).astype('f')*1.27-.135,0.,1.)
    weight = weight*weight*(3.-2.*weight)
    crown = (1.-weight)*over(start)+weight*over(start+1)
    transverse = (across%1.)*2.-1.
    crest = np.sqrt(np.maximum(0.,1.-transverse*transverse))
    ply = np.cos(np.pi*(transverse*2.3+along))
    return crest*(.25+.74*crown+.084*ply)


def _cloth(pattern,nx,ny,rng):
    v,u = np.indices((SIZE,SIZE),dtype='f')/SIZE
    def noise(i,j):
        return _noise(rng,i,j,u,v)
    warp = nx*u+.128*noise(27,23)+.069*noise(nx,15)+.097*noise(81,63)
    pick = ny*v+.133*noise(29,18)+.068*noise(18,ny)+.111*noise(54,88)
    i,j = np.floor(warp).astype('i4'),np.floor(pick).astype('i4')
    warp_top = _yarn(warp,pick,lambda k:_crossings(i,k,pattern))
    pick_top = _yarn(pick,warp,lambda k:~_crossings(k,j,pattern))
    warp_top *= 1.+.158*noise(2*nx,26)+.082*noise(3*nx,51)
    pick_top *= 1.+.136*noise(24,2*ny)+.095*noise(59,3*ny)
    # Pale cross threads show through a worn indigo face. The paired
    # webbing ends have a longer float than the plain orange canvas.
    if pattern==DENIM:
        warp_top *= .83
    grain = np.maximum(warp_top,pick_top)+.107*rng.standard_normal(u.shape,dtype='f')
    return np.clip(.5+.231*(grain-grain.mean())/grain.std(),0.,1.)


def save(target=YARN_TILE):
    rng = np.random.default_rng(93714)
    write_tile(target,np.stack([_cloth(DENIM,132,108,rng),_cloth(CANVAS,108,98,rng),
                                _cloth(WEB,120,88,rng)],axis=-1))


if __name__=='__main__':
    save()
