"""The surfaces of the Stargazer as pictures that repeat every 32 metres, the deck of her hangar, and her name: ship_paint.py [surface ...]

For each surface: ship-<name>-colour.webp (sRGB), -form.webp (normal x and y, and how open a place is) and -finish.webp (roughness, metal, height).
Every picture is made from relief and wear: seams, rivets, hatches and vents are cut or laid on, dirt gathers where the relief is low, water and coolant leave streaks below vents, and edges are rubbed bright."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter, uniform_filter1d, zoom

HERE = Path(__file__).resolve().parents[2]/'assets/textures'; N, TILE = 2048, 32.; PX = N/TILE
STENCIL = '/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf'
rnd = np.random.default_rng(11)


def smooth(a, b, x): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)
def noise(cell, wide=None, n=N):
    """Soft noise from 0 to 1 that repeats. CELL is the size of its patches in metres, WIDE their length across."""
    rows, columns = max(2, round(TILE/cell)), max(2, round(TILE/(wide or cell))); a = rnd.random((rows, columns)); a = np.pad(a, 3, mode='wrap'); b = zoom(a, (n/rows, n/columns), order=3); y, x = round(3*n/rows), round(3*n/columns); return np.clip(b[y:y+n, x:x+n], 0, 1)
def clouds(cell, layers=5, wide=None):
    total = sum(.55**k*noise(cell*.5**k, wide and wide*.5**k) for k in range(layers)); return (total-total.min())/np.ptp(total)
blur = lambda a, metres: gaussian_filter(a, metres*PX, mode='wrap')


class Sheet:
    def __init__(self, colour, rough, metal): self.height = np.zeros((N, N)); self.colour = np.ones((N, N, 3))*colour; self.rough = np.full((N, N), rough); self.metal = np.full((N, N), metal); self.source = np.zeros((N, N)); self.mark = np.zeros((N, N))

    def cut(self, x, y, w, h):
        """The part of the pictures under a rectangle, in metres from the upper left, and the distances of its points to the rectangle's edge."""
        x0, y0, columns, rows = round(x*PX), round(y*PX), max(2, round(w*PX)), max(2, round(h*PX)); i, j = np.arange(rows), np.arange(columns); at = np.ix_((i+y0) % N, (j+x0) % N)
        return at, np.minimum(np.minimum(i, rows-1-i)[:, None], np.minimum(j, columns-1-j)[None])/PX, (j+.5)[None]/PX, (i+.5)[:, None]/PX

    def slab(self, x, y, w, h, rise, bevel=.03, tone=None, rough=None, metal=None):
        at, edge, _, _ = self.cut(x, y, w, h); lift = smooth(0, bevel, edge); self.height[at] += rise*lift
        for picture, value in ((self.rough, rough), (self.metal, metal)):
            if value is not None: picture[at] = picture[at]*(1-lift)+value*lift
        if tone is not None: self.colour[at] *= (1-lift+lift*tone)[..., None]

    def rivets(self, x, y, size=.035, rise=.014):
        r = int(np.ceil(size*PX*1.6)); i = np.arange(-r, r+1)
        for px, py in zip(np.atleast_1d(x)*PX, np.atleast_1d(y)*PX): cx, cy = int(px), int(py); at = np.ix_((i+cy) % N, (i+cx) % N); d = np.hypot(i[:, None]+cy-py, i[None]+cx-px)/PX; self.height[at] += rise*np.sqrt(np.clip(1-(d/size)**2, 0, 1)); self.mark[at] = np.maximum(self.mark[at], np.exp(-(d/size/1.7)**2))

    def around(self, x, y, w, h, step=.42, off=.11):
        a = np.arange(x+off, x+w-off+.01, max(.2, (w-2*off)/max(1, round((w-2*off)/step)))); b = np.arange(y+off, y+h-off+.01, max(.2, (h-2*off)/max(1, round((h-2*off)/step))))
        for q in (y+off, y+h-off): self.rivets(a, np.full_like(a, q))
        for p in (x+off, x+w-off): self.rivets(np.full_like(b, p), b)

    def vent(self, x, y, w, h, upright=True):
        self.slab(x-.1, y-.1, w+.2, h+.2, .02, .03); at, edge, a, b = self.cut(x, y, w, h); inside = smooth(0, .02, edge); t = (a if upright else b)/.19; slot = smooth(.18, .30, np.abs((t % 1)-.5))*0+smooth(.32, .22, np.abs((t % 1)-.5))
        slot = np.broadcast_to(slot, edge.shape)*inside; self.height[at] -= .07*slot; self.colour[at] *= (1-.88*slot)[..., None]; self.rough[at] = self.rough[at]*(1-slot)+.95*slot; self.source[at] = np.maximum(self.source[at], .9*inside)

    def hatch(self, x, y, w, h):
        at, edge, _, _ = self.cut(x-.06, y-.06, w+.12, h+.12); self.height[at] -= .02*smooth(0, .015, edge)*smooth(.075, .055, edge); self.slab(x+.02, y+.02, w-.04, h-.04, .012, .02); self.slab(x+.12, y+.14, w-.24, h-.28, -.012, .03)
        for q in (.18, h-.36): self.slab(x-.12, y+q, .22, .18, .035, .02, tone=.7, metal=.6)
        self.slab(x+w-.22, y+h*.46, .13, .26, .04, .02, tone=.5, metal=.8); self.source[at] = np.maximum(self.source[at], .35*smooth(0, .05, edge))

    def words(self, text, x, y, high, ink, strength=.85, turn=False):
        font = ImageFont.truetype(STENCIL, int(high*PX*1.35)); box = font.getbbox(text); im = Image.new('L', (box[2]+4, box[3]+4)); ImageDraw.Draw(im).text((2, 2), text, 255, font); a = np.asarray(im.rotate(90, expand=True) if turn else im)/255.
        at = np.ix_((np.arange(a.shape[0])+round(y*PX)) % N, (np.arange(a.shape[1])+round(x*PX)) % N); a = a*strength*smooth(.12, .42, self.chips[at]); self.colour[at] = self.colour[at]*(1-a[..., None])+np.array(ink)*a[..., None]

    def stripes(self, x, y, w, h, ink=(.62, .33, .05)):
        at, edge, a, b = self.cut(x, y, w, h); s = smooth(.42, .5, ((a+b)/.32) % 1)*smooth(1., .92, ((a+b)/.32) % 1)*(edge > 0)*smooth(.15, .4, self.chips[at])*.85; self.colour[at] = self.colour[at]*(1-s[..., None])+np.array(ink)*s[..., None]

    def finish(self, name, streaks=1., wear=1., dirt=1., bare=(.34, .33, .32), rust=(.30, .20, .12)):
        """Dirt, streaks and wear follow from the relief."""
        h = self.height; low = np.clip((blur(h, .12)-h)/.02, 0, 1); high = np.clip((h-blur(h, .06))/.010, 0, 1); grit = clouds(.5, 4)
        run = self.source*1.; total = np.zeros_like(h)
        for long, much in ((.5, .5), (1.6, .35), (4., .25)): k = int(long*PX); total += much*uniform_filter1d(uniform_filter1d(run, k, axis=0, mode='wrap', origin=(k-1)//2), k, axis=0, mode='wrap', origin=(k-1)//2)
        run = np.clip(total*2.4*smooth(.30, .74, noise(6., .16))*(.4+.9*noise(1.2, .3)), 0, 1)*streaks
        fine = smooth(.45, .75, clouds(5., 6)); c = self.colour; c = c*(1-.16*dirt*fine[..., None]*np.array([.8, 1., 1.25])); c = c*(1-.55*run[..., None])+.55*run[..., None]*np.array(rust)*c.mean()/.3; c = c*(1-.62*dirt*(low*(.55+.45*grit))[..., None])
        c = c*(1+.05*(clouds(.25, 3)-.5)*2)[..., None]; worn = np.clip(high*smooth(.42, .66, grit)*1.5, 0, 1)*wear; scratch = self.scratches(int(170*wear)); worn = np.maximum(worn, .7*scratch); c = c*(1-worn[..., None])+np.array(bare)*worn[..., None]
        rough = np.clip(self.rough+.10*(clouds(2.2, 5)-.5)+.18*low*dirt+.14*run-.05*fine, .12, 1); rough = rough*(1-worn)+.34*worn; metal = np.maximum(self.metal, worn*.9); relief = h+.0012*(clouds(.12, 2)-.5)+.006*(clouds(2.5, 3)-.5)
        dx, dy = ((np.roll(relief, -1, k)-np.roll(relief, 1, k))*PX*.5 for k in (1, 0)); normal = np.stack([-dx, dy, np.ones_like(dx)], -1); normal /= np.linalg.norm(normal, axis=-1, keepdims=True); open_ = 1-np.clip((blur(h, .22)-h)/.09, 0, .85)
        save(name+'-colour', to_screen(c), 90 if name == 'plates' else 78); save(name+'-form', np.dstack([.5+.5*normal[..., :2], open_]), 84 if name == 'plates' else 74); save(name+'-finish', np.dstack([rough, metal, np.clip(.5+h/.4, 0, 1)]), 84 if name == 'plates' else 74)

    def scratches(self, many):
        im = Image.new('L', (N, N)); draw = ImageDraw.Draw(im)
        for _ in range(many): x, y, a, long = rnd.uniform(0, N), rnd.uniform(0, N), rnd.normal(0, .5)+(rnd.random() < .3)*1.4, rnd.exponential(.7)*PX; draw.line([x, y, x+long*np.cos(a), y+long*np.sin(a)], fill=int(rnd.uniform(60, 220)), width=1)
        return gaussian_filter(np.asarray(im)/255., .5)


def to_screen(c): c = np.clip(c, 0, 1); return np.where(c < .0031308, 12.92*c, 1.055*np.maximum(c, 1e-6)**(1/2.4)-.055)
def save(name, a, quality=88):
    HERE.mkdir(parents=True, exist_ok=True); file = HERE/f'ship-{name}.webp'; Image.fromarray((np.clip(a, 0, 1)*255+.5).astype('u1')).save(file, quality=quality, method=5); print(file.name, a.shape, file.stat().st_size//1024, 'KB', flush=True)


def divided(x, y, w, h, least, most):
    """Cuts a rectangle into plates of different sizes."""
    if (w <= most and h <= most*.62 and rnd.random() < .55) or (w < 2*least and h < 2*least*.6): return [(x, y, w, h)]
    if w > h*rnd.uniform(1.1, 2.2) and w >= 2*least: c = np.round(rnd.uniform(least, w-least), 1); return divided(x, y, c, h, least, most)+divided(x+c, y, w-c, h, least, most)
    if h < 1.3*least: return [(x, y, w, h)]
    c = np.round(rnd.uniform(.55*least, h-.55*least), 1); return divided(x, y, w, c, least, most)+divided(x, y+c, w, h-c, least, most)


def plates():
    """Painted ceramic: large quiet sheets, and between them bands where things are serviced."""
    s = Sheet((.47, .455, .42), .56, .0); s.chips = clouds(.35, 4)
    for x, y, w, h in divided(0, 0, TILE, TILE, 3.4, 11.):
        s.slab(x+.02, y+.02, w-.04, h-.04, rnd.choice([.020, .026, .034]), .022, tone=rnd.normal(1, .055)*(rnd.choice([.80, 1.10]) if rnd.random() < .08 else 1), rough=.55+rnd.normal(0, .05)); s.around(x, y, w, h, rnd.choice([.36, .5, .7])); room = w*h
        kind = rnd.random(); u, v = x+rnd.uniform(.3, max(.31, w-1.6)), y+rnd.uniform(.3, max(.31, h-2.4))
        if room < 8: s.vent(x+.35, y+.35, w-.7, min(h-.7, 1.1), rnd.random() < .6) if kind < .16 else s.slab(x+.3, y+.3, w-.6, h-.6, .03, .03)
        elif kind < .22 and h > 2.8: s.hatch(u, v, .95, 2.05); s.words(rnd.choice(['H 14', 'H 22', 'H 7', 'LOCK 3', 'H 31']), u, v-.34, .2, (.07, .07, .08))
        elif kind < .32: a = min(w-.8, rnd.uniform(1.2, 2.6)); s.vent(x+rnd.uniform(.3, w-a-.3), y+rnd.uniform(.3, max(.31, h-1.3)), a, rnd.uniform(.5, .9), rnd.random() < .7)
        elif kind < .62:
            for k in range(rnd.integers(1, 4)): s.slab(u+k*.9, v, .72, rnd.choice([.5, .72, 1.1]), .03, .03, tone=rnd.uniform(.7, 1.1)); s.around(u+k*.9, v, .72, .5, .3, .07)
        elif kind < .74: s.stripes(x+.3, y+h-.62, min(w-.6, 1.9), .3)
        elif kind < .84: s.words(rnd.choice(['NO STEP', 'C-418', 'R 09', 'COOLANT', 'LIFT HERE', 'F-112', 'A-37', 'VENT']), x+.35, y+.35, rnd.choice([.26, .34, .6]), (.06, .06, .07))
        if rnd.random() < .5 and w > 4: q = y+rnd.uniform(.3, .7)*h; s.slab(x+.02, q, w-.04, .05, -.012, .02)
        s.source[s.cut(x, y+h-.05, w, .06)[0]] = np.maximum(s.source[s.cut(x, y+h-.05, w, .06)[0]], .30)
    s.finish('plates', wear=.55, streaks=1.25)


def works():
    """The machinery under the armour: boxes, ducts, bundles of pipes with clamps, cooling ribs."""
    s = Sheet((.105, .11, .12), .55, .35); s.chips = clouds(.35, 4)
    for x, y, w, h in divided(0, 0, TILE, TILE, 1.6, 4.6):
        s.slab(x+.06, y+.06, w-.12, h-.12, rnd.uniform(.0, .12), .05, tone=rnd.uniform(.6, 1.5), rough=rnd.uniform(.4, .7), metal=rnd.choice([.2, .6, .85])); kind = rnd.random()
        if kind < .3:
            along = w > h; across = h if along else w; q = .2
            while q < across-.3:
                r = rnd.choice([.05, .08, .13]); at, _, a, b = s.cut(x+.1 if along else x+q, y+q if along else y+.1, w-.2 if along else 2*r, 2*r if along else h-.2); d = (b if along else a)-r; s.height[at] += np.broadcast_to(1.2*np.sqrt(np.clip(r*r-d*d, 0, None)), s.height[at].shape)
                if rnd.random() < .3: s.colour[at] = np.array((.24, .15, .07)); s.metal[at] = .9
                q += 2*r+rnd.uniform(.04, .2)
            for c in np.arange(.5, (w if along else h)-.3, rnd.uniform(.9, 1.6)): s.slab(x+c if along else x+.12, y+.12 if along else y+c, .12 if along else w-.24, h-.24 if along else .12, .10, .03, tone=.8)
        elif kind < .48: s.vent(x+.25, y+.25, w-.5, h-.5, rnd.random() < .5)
        elif kind < .8:
            for _ in range(rnd.integers(2, 7)): a, b = rnd.uniform(.3, w*.6+.1), rnd.uniform(.25, h*.6+.05); u, v = x+rnd.uniform(.1, max(.11, w-a-.1)), y+rnd.uniform(.1, max(.11, h-b-.1)); s.slab(u, v, a, b, rnd.uniform(.03, .16), .03, tone=rnd.uniform(.6, 1.7), metal=rnd.choice([.1, .7]))
            s.around(x, y, w, h, .5)
        else: s.slab(x+.3, y+.3, w-.6, h-.6, .05, .04, tone=1.3); s.around(x+.3, y+.3, w-.6, h-.6, .4, .09)
    s.finish('works', wear=.35, dirt=.8, bare=(.40, .39, .37))


def bronze():
    """The bronze of the drive: cast plates with raised tracks that run like the lines of a circuit."""
    s = Sheet((.56, .315, .115), .36, .94); s.chips = clouds(.35, 4)
    for x, y, w, h in divided(0, 0, TILE, TILE, 3.2, 8.): s.slab(x+.03, y+.03, w-.06, h-.06, .03, .035, tone=rnd.normal(1, .07), rough=.34+rnd.normal(0, .05)); s.around(x, y, w, h, .6, .14)
    for _ in range(70):
        x, y, wide = rnd.uniform(0, TILE), rnd.uniform(0, TILE), rnd.choice([.10, .16, .26])
        for _ in range(rnd.integers(2, 6)):
            long = rnd.uniform(.8, 4.6); s.slab(x, y, long, wide, .022, .02, tone=1.12); x += long-wide
            if rnd.random() < .7: tall = rnd.uniform(.5, 2.4); down = rnd.random() < .5; s.slab(x, y if down else y-tall+wide, wide, tall, .022, .02, tone=1.12); y += (tall-wide)*(1 if down else -1)
        s.rivets(np.array([x+wide*.5]), np.array([y+wide*.5]), wide*.9, .03)
    s.finish('bronze', streaks=.5, wear=.7, dirt=1.15, bare=(.80, .52, .24), rust=(.16, .13, .09))


def deck(wide=2048, high=1088):
    """The floor of the hangar, 140 by 74 metres: plates, the landing lane, two places for pods, the edge towards space, tyre marks and spills. Left is aft; the lower edge of the picture is the far wall."""
    global N
    m = wide/140.; y, x = np.mgrid[0:high, 0:wide]/m; c = np.ones((high, wide, 3))*(.155, .155, .16); rough = np.full((high, wide), .46); big = zoom(rnd.random((12, 22)), (high/12, wide/22), order=3)[:high, :wide]; fine = zoom(rnd.random((150, 280)), (high/150, wide/280), order=2)[:high, :wide]
    tone = rnd.normal(1, .07, (20, 40)); c *= tone[(y//4).astype(int) % 20, (x//4).astype(int) % 40][..., None]; seam = np.minimum(np.abs((x % 4)-2), np.abs((y % 4)-2)); joint = smooth(1.93, 1.985, np.maximum(np.abs((x % 4)-2), np.abs((y % 4)-2))); c *= (1-.55*joint)[..., None]; rough += .25*joint
    chips = smooth(.2, .55, fine*.6+big*.5)
    def ink(mask, colour, strength=.9): a = (np.clip(mask, 0, 1)*chips*strength)[..., None]; c[:] = c*(1-a)+np.array(colour)*a
    band = lambda d, w: smooth(.06, .0, np.abs(d)-w*.5); white, amber = (.62, .60, .55), (.66, .36, .05); depth = 74.; out = y                 # the first row of the file is the edge to space
    for s in (53., 87.): ink(band(x-s, .5)*(out > 3)*(out < 62), amber)
    ink(band(x-70, .3)*((out % 5) < 3)*(out > 3)*(out < 58), white); ink(((x+out) % 2.4 < 1.2)*(out > .6)*(out < 2.4)*1., amber, .95)
    for s, d, n in ((70, 24, '1'), (70, 46, '2')):
        r = np.hypot(x-s, out-d); ink(band(r-8.6, .45), white); ink(band(r-7.4, .15), white); font = ImageFont.truetype(STENCIL, int(8*m)); im = Image.new('L', (wide, high)); ImageDraw.Draw(im).text((s*m, d*m), n, 255, font, anchor='mm'); ink(np.asarray(im)/255., white, .75)
        for a in range(4): t = a*np.pi/2+np.pi/4; ink(smooth(.35, .25, np.abs((x-s)*np.sin(t)-(out-d)*np.cos(t)))*(r > 9)*(r < 11.5), amber)
    for x0, x1, y0, y1 in ((10, 40, 50, 70), (100, 134, 48, 70), (12, 36, 8, 30)): e = np.maximum(np.maximum(x0-x, x-x1), np.maximum(y0-out, out-y1)); ink(band(e, .22), white, .8); ink((e < -.2)*(((x-out) % 3) < .12)*1., white, .4)
    im = Image.new('L', (wide, high)); draw = ImageDraw.Draw(im)
    for _ in range(80): a, b = rnd.uniform(.1, .9)*wide, rnd.uniform(.1, .9)*high; r = rnd.uniform(6, 60)*m; t = rnd.uniform(0, 360); draw.arc([a-r, b-r, a+r, b+r], t, t+rnd.uniform(15, 70), fill=int(rnd.uniform(40, 130)), width=int(rnd.uniform(2, 5)))
    tyres = gaussian_filter(np.asarray(im)/255., .8); c *= (1-.5*tyres)[..., None]; spill = smooth(.62, .8, big*.75+fine*.3); c *= (1-.16*spill)[..., None]; rough -= .20*spill; scorch = sum(np.exp(-(((x-70)/9)**2+((out-d)/7)**2)) for d in (24, 46)); c *= (1-.45*np.clip(scorch*(.5+fine), 0, 1))[..., None]
    save('deck-colour', to_screen(c)); save('deck-finish', np.dstack([np.clip(rough+.1*(fine-.5), .15, 1), .1+0*x, .5+0*x]))


def name():
    """STARGAZER in letters of ten metres, painted long ago."""
    w, h = 2048, 192; font = ImageFont.truetype(STENCIL, 200); im = Image.new('L', (w, h)); text = 'STARGAZER'; boxes = [font.getbbox(t) for t in text]; wide = [int((b[2]-b[0])*1.62) for b in boxes]; gap = (w*.92-sum(wide))/(len(text)-1); x = w*.04
    for t, box, one in zip(text, boxes, wide):
        letter = Image.new('L', (box[2]-box[0], box[3]-box[1])); ImageDraw.Draw(letter).text((-box[0], -box[1]), t, 255, font); im.paste(letter.resize((one, 168), Image.LANCZOS), (int(x), 12)); x += one+gap
    a = np.asarray(im)/255.; chips = zoom(rnd.random((48, 512)), 4, order=2)[:h, :w]*.55+zoom(rnd.random((12, 128)), 16, order=3)[:h, :w]*.6; streak = zoom(rnd.random((4, 512)), (48, 4), order=2)[:h, :w]; a = a*smooth(.16, .34, chips)*(1-.35*smooth(.6, .9, streak)); save('name', np.dstack([a]*3), 92)


if __name__ == '__main__':
    for surface in sys.argv[1:] or ['plates', 'works', 'bronze', 'deck', 'name']: globals()[surface]()
