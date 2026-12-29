"""Tiles for the surfaces of the lantern: blend.sh light lantern_skins.py

lantern-metal covers 1.6 m of grown bronze. Its relief has the lines of growth, small buds and the scratches of use; its tone tells in red how much
dark skin there is, in green how much green rust, in blue fine scratches. lantern-shell covers 2 m of grown nacre: red how thick it is, green the lines of growth, blue its clouds."""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

OUT = Path(__file__).resolve().parents[2]/'assets/textures'; N = 1024; rng = np.random.default_rng(5)
Y, X = np.mgrid[0:N, 0:N]/N


def cloud(power, low=1, high=None, stretch=(1, 1)):
    """Noise that repeats: a mixture of waves whose strength falls with their number. From 0 to 1, all values equally often."""
    f = np.fft.fftfreq(N)*N; r = np.hypot(f[:, None]*stretch[0], f[None]*stretch[1]); r[0, 0] = 1; s = r**-power*(r >= low)*(1 if high is None else np.exp(-(r/high)**2))
    v = np.fft.ifft2(np.fft.fft2(rng.normal(size=(N, N)))*s).real; order = np.empty(N*N); order[np.argsort(v.ravel())] = np.linspace(0, 1, N*N); return order.reshape(N, N)

def scratches(many, longest):
    s = np.zeros((N, N))
    for _ in range(many):
        a = rng.uniform(0, np.pi); long = rng.uniform(.1, 1)**2*longest; at = rng.random(2); t = np.linspace(0, 1, int(long*N*1.3)+2); bend = rng.normal()*.15
        x = ((at[0]+np.cos(a+bend*t)*t*long)*N).astype(int) % N; y = ((at[1]+np.sin(a+bend*t)*t*long)*N).astype(int) % N; s[y, x] = np.maximum(s[y, x], rng.uniform(.2, 1)*np.sin(np.pi*t)**.3)
    return s

def relief(height, metres):
    """A normal map from heights in metres on a tile that is METRES wide."""
    dx = (np.roll(height, -1, 1)-np.roll(height, 1, 1))*N/2/metres; dy = (np.roll(height, 1, 0)-np.roll(height, -1, 0))*N/2/metres; n = np.stack([-dx, -dy, np.ones_like(dx)], -1); return n/np.linalg.norm(n, axis=-1, keepdims=True)*.5+.5

def save(name, picture, quality=88): Image.fromarray((np.clip(picture, 0, 1)*255+.5).astype(np.uint8)).save(OUT/f'{name}.webp', quality=quality, method=6)

soft = lambda v, a, b: (lambda t: t*t*(3-2*t))(np.clip((v-a)/(b-a), 0, 1))

def metal():
    """Metal that a weak current has laid down in the sea, layer on layer. The layers show as fine lines that flow round every unevenness."""
    bend = .10*(cloud(2.6, 1)-.5)+.03*(cloud(2.2, 4)-.5); rows = (X+bend)*30; phase = rows % 1; step = phase**2*(1-soft(phase, .90, 1.)); fine = .5+.5*np.sin(2*np.pi*(rows*6+cloud(2., 6)*2))
    buds = soft(gaussian_filter((rng.random((N, N)) > .9992).astype(float), 5., mode='wrap'), .001, .006)*cloud(2., 3); grain, wide = cloud(1.0, 40), cloud(2.2, 2); marks = scratches(160, .22)
    save('lantern-metal-relief', relief(step*.0011+fine*.00016+grain*.00020+wide*.0030+buds*.0013-gaussian_filter(marks, .7, mode='wrap')*.00012, 1.6), 90)
    skin = soft(.50*cloud(1.8, 3)+.25*cloud(1.1, 20)+.25*(1-step), .2, .8); rust = soft(cloud(1.5, 4)*.7+cloud(.9, 30)*.3+buds*.2, .62, .9)
    save('lantern-metal-tone', np.stack([skin, rust, np.clip(.35*cloud(.8, 60)+.35*fine*step+.45*gaussian_filter(marks, .6, mode='wrap')*1.6, 0, 1)], -1))

def shell():
    bend = .05*(cloud(2.4, 1)-.5)+.012*(cloud(2., 5)-.5); rows = (Y+bend)*22; phase = rows % 1; lines = np.exp(-phase*7)*.7+.3*np.exp(-((rows*5.3) % 1)*3)
    thick = np.clip(.55+.35*(cloud(2.2, 1)-.5)-.18*lines+.12*(cloud(1.3, 12)-.5), 0, 1); clouds = cloud(1.9, 2)
    save('lantern-shell', np.stack([thick, lines, clouds], -1)); save('lantern-shell-relief', relief(-.0014*gaussian_filter(lines, 1., mode='wrap')+.004*cloud(2.6, 1)+.0002*cloud(1., 50), 2.), 90)

metal(); shell()
for name in ('metal-relief', 'metal-tone', 'shell', 'shell-relief'): print(name, (OUT/f'lantern-{name}.webp').stat().st_size//1000, 'kB')
