"""Galaxies seen from above, taken apart into what shines and what dims, so that the film can put it together in depth.

KIND is grand (two great arms), loose (young, ragged and blue) or old (round and golden, with one ring of dust). For the grand one it
writes assets/textures/cosmos-galaxy-light.webp (red: old stars, green: young blue stars, blue: glowing hydrogen),
cosmos-galaxy-dust.webp (red: how much dust, green: how high above the plane it lies) and assets/models/cosmos-galaxy.bin
with the brightest young clusters as points: x, y, height, tone, brightness, as int16. The others have their kind in the name. The rim lies at a radius of 1.

    tools/models/blend.sh light tools/models/cosmos_galaxy.py kind [folder for a test picture]"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

ASSETS = Path(__file__).resolve().parents[2]/'assets'
KIND = sys.argv[1]
N, EDGE, PITCH = 2048 if KIND == 'grand' else 1024, 1.06, np.radians({ 'grand':17.5, 'loose':27, 'old':13 }[KIND])
NAME = 'cosmos-galaxy' + ('' if KIND == 'grand' else '-' + KIND)
AROUND, OUTWARD, INMOST = 4096, 1536, np.log(.012)
random = np.random.default_rng({ 'grand':5, 'loose':23, 'old':31 }[KIND])


def rough(slope, along, across, longest=1.5):
    """Noise around the ring and outward, as waves of all lengths. It is stretched ALONG the arms and squeezed ACROSS them."""
    a = np.fft.fftfreq(OUTWARD)[:, None]*OUTWARD/(np.log(EDGE*1.5)-INMOST); b = np.fft.rfftfreq(AROUND)[None]*AROUND/(2*np.pi)
    k = np.hypot(a/across, b*along); much = np.where(k > longest, 1/np.maximum(k, .01)**slope, 0)
    field = np.fft.irfft2(np.fft.rfft2(random.standard_normal((OUTWARD, AROUND)))*much, (OUTWARD, AROUND)); return (field/field.std()).astype(np.float32)


one = (np.arange(N)+.5)/N*2*EDGE-EDGE; x, y = np.meshgrid(one, -one); r = np.hypot(x, y); depth = np.log(np.maximum(r, .013)); angle = np.arctan2(y, x)


def laid(field, winding):
    """Lays noise on the disc, wound up as the disc has turned: faster inside than outside."""
    turned = (angle-depth*winding) % (2*np.pi)
    return map_coordinates(field, [(depth-INMOST)/(np.log(EDGE*1.5)-INMOST)*OUTWARD, turned/(2*np.pi)*AROUND], order=1, mode='wrap')


wound = 1/np.tan(PITCH)
def plain(slope, longest, warp=.006):
    """The same noise laid flat on the disc, without any winding, and stirred a little."""
    k = np.hypot(np.fft.fftfreq(N)[:, None]*N, np.fft.rfftfreq(N)[None]*N); much = np.where(k > longest, 1/np.maximum(k, .01)**slope, 0)
    field = np.fft.irfft2(np.fft.rfft2(random.standard_normal((N, N)))*much, (N, N)); field /= field.std(); far = gaussian_filter(field, 26); far /= far.std()
    v, u = np.mgrid[:N, :N]; return map_coordinates(field, [v+warp*N*np.roll(far, 300, 0), u+warp*N*np.roll(far, 700, 1)], order=1, mode='wrap').astype(np.float32)


ridge = lambda noise: 1-abs(noise)
bends = laid(rough(1.9, 1, 1, .6), wound); clouds = laid(rough(1.7, 1.2, .9), wound*.55); small = .55*laid(rough(1.35, 1, 1, 9), 1.1)+.85*plain(1.25, 24, 0)
threads = ridge(laid(rough(1.8, 1.8, 1.0, 3), wound*.62)+.35*plain(1.6, 20)); spurs = ridge(laid(rough(1.75, 2.0, .8, 4), .95)+.30*plain(1.6, 20)); veins = ridge(.75*plain(1.7, 26, .009)+.5*laid(rough(1.6, 1.3, .9, 10), 1.2))
phase = 2*(angle-depth*wound)+.78*bends+.20*clouds
near = lambda shift, sharp: np.exp(sharp*(np.cos(phase+shift)-1))
branch = np.exp(3.5*(np.cos(4*(angle-depth*wound*.86)+1.1*bends+1.1)-1))*np.clip((r-.30)/.25, 0, 1)
soft = lambda a, b, v: np.clip((v-a)/(b-a), 0, 1)**2*(3-2*np.clip((v-a)/(b-a), 0, 1))
rim = 1-soft(.62, 1.0, r+.06*bends+.03*clouds); heart = 1-np.exp(-(r/.10)**2); ragged = np.exp(.45*clouds+.25*small)

old = np.exp(-r/.155)*(.80+.55*near(-.1, 1.4))*rim*np.exp(.08*clouds)+.10*np.exp(-r/.42)*rim*(.4+near(-.1, 1.4))
arms = near(-.25, 3.4)+.50*branch
young = np.exp(-r/.40)*heart*rim*(.030+arms*(.35+.65*soft(-.6, 1.6, clouds+.6*small)))*np.exp(.95*small+.55*clouds)
lane = near(.42, 9)*soft(.05, .85, threads+.12*clouds)*2.1+near(.25, 3)*soft(.45, 1, spurs)*1.25
web = soft(.45, 1.02, threads)*.50+soft(.50, 1.05, veins)*.60*(.35+arms)+soft(.55, 1.05, spurs)*.45
dust = (lane+web*(.45+.9*near(.2, 2)))*np.exp(-r/.8)*rim*(.30+.70*heart)*ragged*1.3
# Near the middle two thin lanes wind into the old light.
dust += .9*np.exp(-((r-.07)/.05)**2)*near(.9, 9)*soft(.2, .9, threads)

# New stars are born where the gas has just been pressed: along the outer side of the lanes.
glow = np.zeros_like(r); chance = (near(.02, 9)+.18*branch)*np.exp(-r/.45)*heart*rim*np.exp(1.5*small+.8*clouds); chance[r > .97] = 0
spots = random.choice(N*N, 1500, p=(chance/chance.sum()).ravel())
for i, spot in enumerate(spots):
    size = .8+5.*random.random()**7; j, k = divmod(spot, N); h = int(size*4)+1; a, b = max(0, j-h), max(0, k-h)
    v, u = np.mgrid[a:min(N, j+h+1), b:min(N, k+h+1)]; glow[v, u] += np.exp(-((v-j)**2+(u-k)**2)/(2*size*size))*(.25+.75*random.random())
glow = glow*np.exp(.9*small)+.05*chance/np.percentile(chance, 99.5)

if KIND == 'loose':
    # Its few old stars hardly hold it together, and its arms break up into many pieces.
    pieces = np.exp(3*(np.cos(3*(angle-depth*wound*.7)+1.9*bends+.6)-1)); old = .42*np.exp(-(r/.06)**.9)+.07*np.exp(-r/.40)*rim
    young = np.exp(-r/.44)*(1-.6*np.exp(-(r/.05)**2))*rim*(.05+.75*arms+.8*pieces)*np.exp(1.15*small+.75*clouds); dust *= .32
if KIND == 'old':
    # It has used up its gas. A last ring of dust is left, and a few young stars in it.
    ring = np.exp(-((r-.47-.03*bends)/.055)**2); old = np.exp(-(r/.055)**.62)*3.1*rim+.16*np.exp(-r/.38)*rim
    young = ring*.10*np.exp(1.2*small+.6*clouds); glow *= .10*ring; dust = 1.5*ring*soft(.25, 1.0, threads)*ragged+.30*web*np.exp(-r/.4)*rim
height = gaussian_filter(clouds*.5+small*.35, 1.5)

picture = lambda *bands: Image.fromarray(np.stack([np.round(255*np.sqrt(np.clip(b, 0, 1))).astype(np.uint8) for b in bands], -1))
light = picture(old/1.5, young/2.6, glow/1.6); light.save(ASSETS/f'textures/{NAME}-light.webp', quality=86, method=6)
shade = picture(dust/3.2, np.clip(height*.2+.5, 0, 1)**2, 0*dust); shade.save(ASSETS/f'textures/{NAME}-dust.webp', quality=84, method=6)

# The clusters. Their light has to come from where the young stars are.
many = 40000 if KIND == 'grand' else 14000; chance = (young**1.5*np.exp(-.7*dust)); spots = random.choice(N*N, many, p=(chance/chance.sum()).ravel()); shake = random.uniform(-1, 1, (2, many))/N
places = np.stack([x.ravel()[spots]+shake[0], y.ravel()[spots]+shake[1], random.normal(0, .0045, many), np.clip(random.normal(-.25, .45, many), -1, 1), np.clip(.02*(1-random.random(many))**-.62, 0, 1)], 1)
(ASSETS/f'models/{NAME}.bin').write_bytes(np.round(places*32000/np.array([1.1, 1.1, 1.1, 1, 1])).clip(-32767, 32767).astype(np.int16).tobytes())
if len(sys.argv) > 2:
    through = np.exp(-dust[..., None]*np.array([.62, 1.0, 1.4])); seen = (old[..., None]*np.array([1., .70, .40])*1.1+young[..., None]*np.array([.42, .66, 1.25])*.8)*through+glow[..., None]*np.array([1., .25, .32])*.6
    Image.fromarray((255*np.clip(1-np.exp(-2.6*seen), 0, 1)**(1/2.0)).astype(np.uint8)).save(Path(sys.argv[2])/f'galaxy-{KIND}.png')
