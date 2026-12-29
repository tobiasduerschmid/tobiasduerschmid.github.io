"""The great drawing in the first plate, as the builders' laser wrote it: tens of thousands of points in 18 mm of glass.   blend.sh light glass_drawing.py [preview.png]

A ring with a round map, one builder before it with its wings raised, and in front of them row upon row of others who look at it, all seen from behind. Clip 3 has shown the uppermost piece of it
(drawSentPicture in reading-manual.mjs): the top of an arc and the ends of two lines. Those pieces keep their places here, turned upright, because that photograph hung a little askew.
Millimetres; x to the right, y up, z towards the reader. Whoever stands nearer hides what is behind."""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

rnd = np.random.default_rng(12)
FOLDER = Path(__file__).resolve().parents[2]/'assets/models'
FINE = 8                                # pixels to a millimetre in the masks that say what is hidden
spots = []                              # x, y, z, strength


# ---------------------------------------------------------------- lines and masks
def smooth(points, many=24):
    p = np.asarray(points, float); p = np.vstack([2*p[0]-p[1], p, 2*p[-1]-p[-2]]); out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        t = np.linspace(0, 1, many, endpoint=False)[:, None]; out.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t**2+(3*b-a-3*c+d)*t**3))
    return np.vstack(out+[p[-2:-1]])

def along(line, every):
    """Places on a line, one EVERY so many millimetres."""
    line = np.asarray(line, float); run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    if run[-1] < every: return line[:1]
    at = np.arange(every*.5, run[-1], every); return np.stack([np.interp(at, run, line[:, i]) for i in range(line.shape[1])], 1)

def mask(*outlines):
    image = Image.new('L', (300*FINE, 300*FINE)); pen = ImageDraw.Draw(image)
    for line in outlines: pen.polygon([((x+150)*FINE, (150-y)*FINE) for x, y in np.asarray(line)[:, :2]], fill=255)
    return np.asarray(image) > 0

def inside(where, p):
    x, y = ((p[:, 0]+150)*FINE).astype(int), ((150-p[:, 1])*FINE).astype(int); ok = (x >= 0) & (y >= 0) & (x < 300*FINE) & (y < 300*FINE)
    out = np.zeros(len(p), bool); out[ok] = where[y[ok], x[ok]]; return out

hidden = np.zeros((300*FINE, 300*FINE), bool)
def keep(p, z, strong, shake=.02):
    """Writes places into the glass, except where somebody stands in front of them."""
    p = np.asarray(p, float)[:, :2]; p = p+rnd.normal(0, shake, p.shape); free = ~inside(hidden, p) & (p[:, 1] > -142)
    n = free.sum(); spots.append(np.c_[p[free], np.broadcast_to(z, len(p))[free]+rnd.normal(0, .03, n), np.broadcast_to(strong, len(p))[free]*rnd.uniform(.7, 1.3, n)])

def keep_line(line, z, strong=1., every=.34, **more): keep(along(line, every), z, strong, **more)


# ---------------------------------------------------------------- a builder from behind
def builder(wings, lean=0., arms=(), many=7):
    """Outlines and lines of a builder, seen from behind with the head up, one unit from the middle of its body to a wing tip. WINGS are two, left and right: the front edge from the shoulder to the tip,
    and the rear edge from the tip to the hip. The rear edge is hollow, and rays of cartilage fan out to it from the side of the body."""
    parts = dict(outlines=[], lines=[], rays=[], skin=[], fingers=[])
    for side, (lead, trail) in zip((-1, 1), wings):
        lead, trail = smooth(lead, 14), smooth(trail, 14)
        parts['outlines'].append(np.vstack([lead, trail])); parts['lines'] += [lead, trail]
        for k in range(many):
            s = (k+.55)/many; a = np.array([side*.075, .26-.46*s]); b = trail[int((len(trail)-1)*(.10+.80*s**.85))]; c = lead[int((len(lead)-1)*(.62*(1-s)))]
            middle = a+(b-a)*.5+(c-a)*.16*(1-s); parts['rays'].append(smooth([a, middle, b], 12))
        parts['skin'].append((lead, trail[::-1]))
    for shoulder, elbow, wrist in arms:
        wrist, elbow = np.array(wrist, float), np.array(elbow, float); parts['lines'] += limb([shoulder, elbow, wrist], .024, .014)
        parts['outlines'].append(tube([shoulder, elbow, wrist], .024, .014)); ahead = np.arctan2(*(wrist-elbow)[::-1])
        def reach(angle, length):
            return wrist + length*np.array([np.cos(angle), np.sin(angle)])
        for k in range(6):
            if k in (0, 5):
                # Lower basal joint, curved inward, free of the central fan.
                side = -1 if k == 0 else 1
                joints = [reach(ahead+side*1.24, .013), reach(ahead+side*.99, .059),
                          reach(ahead+side*.66, .098)]
            else:
                turn = ahead+(k-2.5)*.25
                long = .135*(1.-.05*(k-2.4)**2)
                joints = [reach(turn, .018), reach(turn, .5*long+.018), reach(turn-(k-2.5)*.06, long+.018)]
            parts['fingers'].append(smooth(joints, 8))
    right = smooth([(0, .52), (.045, .43), (.078, .28), (.084, .10), (.070, -.12), (.045, -.34), (.020, -.55)], 12); parts['body'] = np.vstack([right, right[::-1]*[-1, 1]])
    parts['lines'] += [right, right*[-1, 1]]; parts['rays'].append(smooth([(0, .44), (0, 0), (0, -.55)], 20))
    sway = np.linspace(0, 1, 60); parts['tail'] = np.c_[.10*lean*np.sin(sway*2.8)+.05*np.sin(sway*5.+lean*3), -.55-1.05*sway]
    c, s = np.cos(.12*lean), np.sin(.12*lean); turn = np.array([[c, s], [-s, c]])
    return {key:value @ turn if key in ('body', 'tail') else [(a @ turn, b @ turn) for a, b in value] if key == 'skin' else [v @ turn for v in value] for key, value in parts.items()}

def beating(up, droop):
    """A pair of wings on their way through a beat: UP is how high the elbows of the wings are, DROOP how far the tips hang below that."""
    wing = lambda side: ([(side*.07, .30), (side*.36, .34+.50*up), (side*.72, .27+.60*up), (side*1.14, .02+.45*up-droop)],
        [(side*1.14, .02+.45*up-droop), (side*.76, .10+.48*up-.3*droop), (side*.44, .0+.30*up), (side*.20, -.13), (side*.06, -.30)])
    return wing(-1), wing(1)

def tube(points, r0, r1):
    line = smooth(points, 10); d = np.gradient(line, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); n = np.c_[-d[:, 1], d[:, 0]]*np.linspace(r0, r1, len(line))[:, None]
    return np.vstack([line+n, (line-n)[::-1]])
def limb(points, r0, r1): ring = tube(points, r0, r1); half = len(ring)//2; return [ring[:half], ring[half:]]


# ---------------------------------------------------------------- the picture, from the front to the back
def place(shape, at, size):
    put = lambda line: np.asarray(line)*size+at
    return {key:([(put(a), put(b)) for a, b in value] if key == 'skin' else put(value) if key in ('body', 'tail') else [put(v) for v in value]) for key, value in shape.items()}

def write(shape, z, strong, every, skin=0, tail=True):
    """One builder: its outline, its rays paler, and a few points on the skin of the wings, more of them towards the tips where the light comes through."""
    global hidden
    keep_line(shape['body'], z, strong, every); [keep_line(line, z, strong, every) for line in shape['lines']]
    [keep_line(line, z, strong*.42, every*1.5) for line in shape['rays']]; [keep_line(line, z, strong*.9, every*.8) for line in shape['fingers']]
    if tail: keep_line(shape['tail'], z, strong*np.linspace(1, .5, len(along(shape['tail'], every))), every)
    for lead, trail in shape['skin'] if skin else ():
        s = np.sqrt(rnd.random(skin)); t = rnd.random(skin)**1.6; a, b = (np.stack([np.interp(s, np.linspace(0, 1, len(l)), l[:, i]) for i in range(2)], 1) for l in (lead, trail))
        keep(a+(b-a)*t[:, None], z, strong*.34*(1-t*.6))
    hidden |= mask(*shape['outlines'], shape['body'])

def crowd():
    """Row upon row, the nearest largest and lowest. Each hangs in the water in its own way; every one of them looks at the ring."""
    rows = 7
    for row in range(rows):
        far = row/(rows-1); size = 25.*(1-far)**1.35+5.0; y = -97+61*(1-(1-far)**1.6); z = 6.6-9.5*far; step = size*2.2; x = -150-step*rnd.random()
        while x < 150+size:
            curve = 7.*(x/150)**2*(1-.3*far); up = rnd.uniform(-.10, .62); at = np.array([x+rnd.normal(0, .10*size), y+curve+rnd.normal(0, .12*size)]); lean = rnd.normal(0, .8)
            arms = () if far > .6 or rnd.random() < .5 else [[(side*.07, .30), (side*rnd.uniform(.16, .30), .56), (side*rnd.uniform(.12, .30), .84)] for side in (-1, 1)]
            shape = place(builder(beating(up, rnd.uniform(-.06, .22)), lean, arms, 7 if far < .5 else 4), at, size)
            if at[1] > -103 and abs(at[0]) < 141: write(shape, z, .95*(1-far)**1.1+.20, .25+.08*(1-far), int(260*(1-far)**2), tail=far < .7)
            x += step*rnd.uniform(.88, 1.14)

def astronomer():
    """The one before the ring. Its wing tips are the ends of the two lines that Sophia sent. One hand lies on the ring, the other is open towards those who listen."""
    middle, size = np.array([89., 8.]), 78.; own = lambda *points: [tuple((np.array(p)-middle)/size) for p in points]
    left = own((84, 33), (80, 45.5), (69, 73), (57.5, 99.7)), own((57.5, 99.7), (57, 80), (47, 58), (45, 34), (57, 14), (72, 2), (83, -16))
    right = own((94.5, 33), (98.5, 46.5), (103, 80), (106.7, 114.7)), own((106.7, 114.7), (111, 92), (124, 66), (130, 40), (121, 17), (106, 3), (95, -16))
    shape = builder((left, right), 0., [own((83, 30), (62, 22), (46, 31)), own((95, 27), (113, 6), (122, -17))], 9)
    shape['tail'] = smooth([(0, -.55), (-.03, -.80), (.03, -1.02), (.0, -1.2)], 20)
    shape = place(shape, middle, size); write(shape, -1.2, 1.35, .20, 2600)
    # Three spots on the left wing.
    lead, trail = shape['skin'][0]
    for s, r in ((.22, 2.5), (.36, 2.0), (.50, 1.6)):
        at = lead[int(s*(len(lead)-1))]*.48+trail[int(s*(len(trail)-1))]*.52; t = np.sqrt(rnd.random(90)); a = rnd.random(90)*2*np.pi
        spots.append(np.c_[at[0]+r*t*np.cos(a), at[1]+r*t*np.sin(a), np.full(90, -1.1), np.full(90, 1.5)])

MIDDLE, RADIUS, FLAT, TILT = np.array([-31., 13.]), 94.5, .804, -.12
def on_ring(r, a, deep=0.):
    """A place on the ring, which stands turned to the side: R from its middle, 1 at its bright edge. DEEP is how far it lies behind the ring's plane, seen a little from the right."""
    p = np.c_[r*RADIUS*FLAT*np.sin(a)-deep*.55, r*RADIUS*np.cos(a)]; c, s = np.cos(TILT), np.sin(TILT); return p @ np.array([[c, s], [-s, c]])+MIDDLE

def ring():
    turn = np.linspace(0, 2*np.pi, 1441)
    # The bright band whose top one knows: four lines close together, joined by struts.
    for r, strong in ((1.018, .95), (1.006, 1.2), (.994, 1.2), (.982, .95)): keep_line(on_ring(r, turn), -4.2, strong, .26)
    for a in np.arange(144)*np.pi/72: keep_line(on_ring(np.array([.982, 1.018]), np.array([a, a+.022])), -4.2, .6, .4)
    # Its second edge, further back, shows that it is a drum. The two are held by posts.
    for r in (.985, .965): keep_line(on_ring(r, turn, 11.), -7.4, .42, .42)
    for a in np.arange(48)*np.pi/24:
        p, q = on_ring(np.array([.982]), np.array([a])), on_ring(np.array([.985]), np.array([a]), 11.); keep_line(np.vstack([p, q]), np.linspace(-4.2, -7.4, len(along(np.vstack([p, q]), .5))), .34, .5)
    # Twelve hubs like rose windows, inside the band, so that nothing stands over its top.
    for k in range(12):
        a = (k+.5)*np.pi/6; at = on_ring(np.array([.925]), np.array([a]))[0]
        for r, strong in ((3.9, 1.), (2.9, .5), (1.2, .9)): keep_line(np.c_[at[0]+r*FLAT*np.sin(turn[::12]), at[1]+r*np.cos(turn[::12])], -4.0, strong, .26)
        for b in np.arange(6)*np.pi/3: keep_line(np.array([[at[0]+q*FLAT*np.sin(b), at[1]+q*np.cos(b)] for q in (1.3, 2.8)]), -4.0, .7, .3)
    for r, strong in ((.865, .8), (.852, .5)): keep_line(on_ring(r, turn), -4.4, strong, .32)
    # Digits' ticks, twelve times twelve.
    for k in range(144): a = k*np.pi/72; keep_line(on_ring(np.array([.868, .885 if k % 12 else .90]), np.array([a, a])), -4.3, .8, .3)

def sky():
    """The round map: what came from everywhere, brighter and darker in soft clouds and threads, as the first light of a universe is spread."""
    n = 420; k = np.fft.fftfreq(n)[:, None]**2+np.fft.fftfreq(n)[None]**2; field = np.zeros((n, n))
    for wide, weight in ((9., 1.), (22., .9), (4., .55)): f = np.fft.ifft2(np.fft.fft2(rnd.normal(size=(n, n)))*np.exp(-k*(wide*3.2)**2)).real; field += weight*f/f.std()
    field = (field-field.min())/(field.max()-field.min()); threads = np.exp(-((field-.52)/.030)**2)+.8*np.exp(-((field-.66)/.025)**2)
    many = 110000; r = np.sqrt(rnd.random(many))*.835; a = rnd.random(many)*2*np.pi; x, y = r*np.sin(a), r*np.cos(a); cell = lambda f: f[((y+1)/2*(n-1)).astype(int), ((x+1)/2*(n-1)).astype(int)]
    chance = (.05+.75*cell(threads)+.55*np.clip(cell(field)-.62, 0, 1)*3)*(1-.35*r); taken = rnd.random(many) < chance*.62
    keep(on_ring(r[taken], a[taken], 3.), -5.2-1.8*cell(field)[taken], (.32+.75*cell(field)[taken]**2), 0.)
    for q in (.28, .56): keep_line(on_ring(q, np.linspace(0, 2*np.pi, 721), 3.), -5.0, .30, .55)
    for k in range(12): keep_line(on_ring(np.array([.05, .835]), np.array([1., 1.])*k*np.pi/6, 3.), -5.0, .20, .75)

crowd(); astronomer(); ring(); sky(); all_ = np.vstack(spots); all_[:, 3] *= np.clip((all_[:, 1]+109)/9, 0, 1)*(np.abs(all_[:, 0]) < 146); all_ = all_[all_[:, 3] > .001]; rnd.shuffle(all_);  # in any order, so that the first half already shows everything
print(len(all_), 'points')

# Two hundredths of a millimetre are one step in sixteen bits; the strength is written in the same.
stored = np.c_[all_[:, :3]*200, all_[:, 3]*8000].round().clip(-32767, 32767).astype('<i2')
(FOLDER/'glass-drawing.bin').write_bytes(stored.tobytes()); (FOLDER/'glass-drawing.json').write_text(json.dumps(dict(drawing=[0, len(all_)]))+'\n')
if len(sys.argv) > 1:
    size = 1500; light = np.zeros((size, size)); np.add.at(light, (((150-all_[:, 1])/300*size).astype(int).clip(0, size-1), ((all_[:, 0]+150)/300*size).astype(int).clip(0, size-1)), all_[:, 3])
    Image.fromarray((255*(1-np.exp(-light*1.1))).astype('u1')).save(sys.argv[1])
