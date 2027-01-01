#!/usr/bin/env python3
"""Her skin's own colour out of the paintings, by ratio pictures (film/crew-check/PLAN.md, section 5 "Pigment").

  cd clip-5;  python3 film/crew-check/heavy.py 4 skin -- uv run -q --with scipy --with numpy --with pillow python sketches/tools/sets/complexion/skin_layers/pigment.py sophia --draw [--from try] [--to paint] [--debug <folder>]

For every painting of the person (SITTINGS) the player draws the bald head from that painting's camera in that painting's light with one even skin tone, scattering on
and shine off (--draw, through the picture server on 4799): that picture is the light alone. Painting over light is pigment. It goes into the chart through the head as it
is now and is merged by size:
  colour (hue)   every size down to PORE_MM from the paintings: wider than FINE_MM blended over all sittings, finer from the one that sees the place best
  brightness     the same, but only narrower than WIDE_MM: the fall-off of a lamp is wider than that and stays out
  pores          finer than PORE_MM the scan's (set --from), which also fills every place that no painting shows, in her tone
No weight where a painting shows hair, a strand, a highlight, or skin seen at a slant, nor for brightness where the light itself changes quickly
(an error of a millimetre in the shape would print a shadow's edge into the skin). Lids are left to the scan; each lip gets the painted lip's colour, not its detail,
until the shape builder delivers the pose of each sitting.
"""
import json, shutil, sys, time, urllib.parse, urllib.request
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'skin_map'))
from geometry import Head, View, rasterize, interpolate, SKIN_POINTS, FACES
from sources import CLIP, painting, undeveloped, SOURCES
from regions import drawn, REGIONS
from bake import smoothstep, blur, shrink, grow, sample, MM
from own import agreed
sys.path.insert(0, str(CLIP/'sketches/tools/sets/likeness')); import form
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'skin_scan')); from scan import MARKS
sys.path.insert(0, str(Path(__file__).resolve().parent)); import flat_views

# --trial bakes at half size and stops itself above 2 GB, so it needs no slot at the memory gate. The full bake takes about 4 GB: always through heavy.py 5.
TRIAL = '--trial' in sys.argv; WORK, FULL = (1024, 2048) if TRIAL else (2048, 4096)
if TRIAL:
    import os, resource, threading
    def guard():
        while resource.getrusage(resource.RUSAGE_SELF).ru_maxrss < 2*2**30: time.sleep(.3)
        print('stopped: a trial may not pass 2 GB; use heavy.py', flush=True); os._exit(3)
    threading.Thread(target=guard, daemon=True).start()
Y = np.array([.2126, .7152, .0722], np.float32)
WIDE_MM, FINE_MM, PORE_MM = 15., 3., .55          # full width at half height of the filters
FWHM = 2.355
DETAIL = 1.25                # what filtering and the light passing under the skin take from freckles on their way to the screen (measured: against.py, 2 to 4 points)
OTHERS = .4                  # of the scan's own mottling between FINE_MM and WIDE_MM: it is another person's
# painting, camera, how finely it resolves the face; True = lends fine detail only (the same picture as another one, larger)
SITTINGS = {'sophia': [('clean/sophia-front-clean.png', 'front', 1., False), ('clean/sophia-three-quarter-clean.png', 'turn', 1., False), ('sophia-turn.png', 'turn', 1.8, True),
                       ('side/sophia-facing-left.png', 'left', .8, False), ('side/sophia-facing-right-clean.png', 'right', .8, False)]}
LIGHTS = CLIP/'film/crew-check/skin-match/light'


def draw(key, set_, port=4799):
    LIGHTS.mkdir(parents=True, exist_ok=True)
    for view in dict.fromkeys(v for _, v, *_ in SITTINGS[key]):
        for name, extra in (('light', '&skin=flat&bald&layers=shallow+deep&shade=layers'), ('now', f'&skin={set_}&shade=layers')):
            page = f'/lab/clip5.html?script=/assets/clip5/rehearsal.json&actor={key}&clean&compare={view}{extra}'
            answer = json.loads(urllib.request.urlopen(f'http://127.0.0.1:{port}/still?' + urllib.parse.urlencode(dict(page=page, at=13.8, w=3456, fine=2, out=str(LIGHTS/f'{key}-{view}-{name}.jpg')))).read())
            if answer.get('failed') or answer.get('said'): raise RuntimeError(str(answer))


def square(path):
    p = Image.open(path).convert('RGB'); w, h = p.size; s = np.asarray(p.crop((w//2 - h//2, 0, w//2 + h//2, h)), np.float32)/255
    return np.where(s <= .04045, s/12.92, ((s + .055)/1.055)**2.4)


def logs(screen): return np.log(undeveloped(np.clip(screen, .0015, .95)).astype(np.float32) + .003)


def seen_by(head, points, view):
    """Place in the picture (u right, v up, 0 to 1), cosine of the view and distance behind the nearest skin, for every point: the lab page's own camera (faces/<key>.json `samples`)."""
    f = form.views(head.key)[view]        # the shape builder's cameras, which the page uses too
    x, y, z, w = f['rotation']
    R = np.array([[1 - 2*(y*y + z*z), 2*(x*y - z*w), 2*(x*z + y*w)], [2*(x*y + z*w), 1 - 2*(x*x + z*z), 2*(y*z - x*w)], [2*(x*z - y*w), 2*(y*z + x*w), 1 - 2*(x*x + y*y)]])
    t = np.array(f['shift']) - R@np.array(f['center']); L = f['lens']      # camera at anchor - shift, looking along -z
    P = np.array([[L, 0, -.5], [0, L, -.5], [0, 0, -1.]])@np.c_[R, t]
    see = View(P, points, head.triangles); image, _ = see.project(points)
    return image, see.cosine(points, head.normals_of(points)), see.behind(points)


def drift(now, picture, sure, most=7):
    """How far the features of the painting lie from those of the drawn head, smooth over 2 cm: (dx, dy) in shares of the picture. By matching local contrast at 627 points."""
    n = 627; small = lambda a: np.asarray(Image.fromarray((a@Y).astype('f4')).resize((n, n), Image.BOX))
    a, b = (np.log(small(x) + .004) for x in (now, picture)); a, b = (nd.gaussian_filter(x, 1.) - nd.gaussian_filter(x, 9) for x in (a, b)); a, b = np.clip(a, -.4, .4), np.clip(b, -.4, .4)
    m = np.asarray(Image.fromarray(sure.astype('f4')).resize((n, n), Image.BILINEAR)); g = lambda x: nd.gaussian_filter(x, 15); am = a*m; aa = g(am*am) + 1e-5; best = np.full((n, n), -1.); at = np.zeros((2, n, n), np.float32)
    for dy in range(-most, most + 1):
        for dx in range(-most, most + 1):
            q = nd.shift(b, (-dy, -dx), order=0, mode='nearest')*m; c = g(am*q)/np.sqrt(aa*(g(q*q) + 1e-5)) - .002*np.hypot(dx, dy); up = c > best; best[up] = c[up]; at[0][up] = dx; at[1][up] = dy
    w = np.clip(best - .5, 0, 1)**2*m*m*np.sqrt(aa); s = lambda x: nd.gaussian_filter(x, 34)
    field = np.stack([s(x*w)/(s(w) + 2e-4) for x in at])/n; return field, float(np.average(best, weights=m + 1e-6))


class Sitting:
    def __init__(self, head, points, key, spec, grid, debug=None):
        self.name, self.view, self.sharp, self.only_fine = spec; mm = MM*WORK
        image, cosine, behind = seen_by(head, points, self.view); where = interpolate(*grid, head.triangles, np.c_[image, cosine, behind < .003][:SKIN_POINTS])
        uv, self.cosine, seen = where[..., :2], where[..., 2], where[..., 3]
        picture, opaque = painting(self.name); light = square(LIGHTS/f'{key}-{self.view}-light.jpg'); now = square(LIGHTS/f'{key}-{self.view}-now.jpg')
        inside = np.zeros((1254, 1254), np.float32); q = np.clip((image[:SKIN_POINTS][(cosine[:SKIN_POINTS] > .2) & (behind[:SKIN_POINTS] < .003)]*[1254, -1254] + [0, 1254]).astype(int), 0, 1253); inside[q[:, 1], q[:, 0]] = 1; inside = np.clip(nd.gaussian_filter(nd.binary_closing(inside > 0, iterations=12).astype('f4'), 4), 0, 1)
        if self.name in REGIONS: inside = inside*np.asarray(Image.fromarray(drawn(self.name, 'face')).resize((1254, 1254), Image.BILINEAR))
        else: inside = np.clip(nd.gaussian_filter(nd.binary_erosion(inside > .5, iterations=14).astype('f4'), 6), 0, 1)
        move, match = drift(now, picture, inside); there = uv + np.stack([sample(move[0], uv), -sample(move[1], uv)], -1)
        print(f'{self.name}: features moved by up to {np.abs(move).max()*1254:.1f} of 1254 points, match {match:.2f}', flush=True)
        ink = logs(picture); lamp = logs(light)
        # On the painting: dark things (hair), long dark threads (strands), highlights.
        n = picture.shape[0]; px = n*.0021*2.2                       # points of the picture per millimetre at the face, about
        grey = ink@Y; ground = nd.gaussian_filter(nd.maximum_filter(nd.gaussian_filter(grey, .5*px)[::4, ::4], int(1.5*px) | 1), 1.5*px); ground = np.asarray(Image.fromarray(ground.astype('f4')).resize((n, n), Image.BILINEAR))
        dark = nd.gaussian_filter(((nd.gaussian_filter(grey, .6*px) - np.asarray(Image.fromarray(nd.gaussian_filter(lamp@Y, 3)).resize((n, n), Image.BILINEAR))) < -.95).astype('f4'), .5*px) > .4
        dark = nd.binary_opening(dark, iterations=max(1, int(.8*px))); hair = np.clip(nd.gaussian_filter(nd.binary_dilation(dark, iterations=int(3.*px)).astype('f4'), 1.5*px), 0, 1)
        thin = nd.grey_closing(nd.gaussian_filter(grey, .12*px), size=(int(1.8*px) | 1,)*2) - nd.gaussian_filter(grey, .12*px) > .10; lab, count = nd.label(thin, np.ones((3, 3))); boxes = nd.find_objects(lab)
        long = np.array([False] + [max(b[0].stop - b[0].start, b[1].stop - b[1].start) > 4.5*px for b in boxes]); strand = np.clip(nd.gaussian_filter(nd.binary_dilation(long[lab], iterations=int(.7*px)).astype('f4'), .4*px)*1.5, 0, 1)
        self.log = sample(ink, there); lit = sample(lamp, uv); hue = lambda a: a - (a@Y)[..., None]
        tight = nd.gaussian_filter(grey, .5*px) - nd.gaussian_filter(grey, 5*px); pale = nd.gaussian_filter(ink[..., 0] - ink[..., 2], .5*px) - nd.gaussian_filter(ink[..., 0] - ink[..., 2], 5*px)
        shine = smoothstep(tight, .05, .16)*smoothstep(-pale, .0, .10)
        got = lambda a: sample(a.astype('f4'), there)
        face = np.ones((8, 8), 'f4');
        if self.name in REGIONS: face = np.maximum(drawn(self.name, 'face'), drawn(self.name, 'neck'))
        outside = grid[0] < 0; seen = np.maximum((seen > .5).astype('f4'), outside); solid = smoothstep(blur(nd.minimum_filter(seen, int(3*mm) | 1), mm), .3, 1.)*~outside
        self.places, self.solid = uv, solid
        self.clear = np.clip(got(face)*solid*(1 - got(hair))*(1 - got(strand))*got(opaque), 0, 1).astype('f4')
        self.lip = np.clip(got(face)*solid*got(opaque), 0, 1)*(1 - np.clip(got(shine), 0, 1)); self.ratio = self.log - lit; self.shine = np.clip(got(shine), 0, 1)
        slope = np.hypot(*np.gradient(nd.gaussian_filter(lit@Y, .6*mm)))*mm; self.still = 1 - smoothstep(slope, .05, .16)
        self.weight = self.clear*smoothstep(self.cosine, .3, .7)*(1 - .95*self.shine)
        if debug: Image.fromarray(np.uint8(np.clip(np.stack([hair, strand, shine], -1), 0, 1)*255)).resize((900, 900)).save(Path(debug)/f'mask-{Path(self.name).stem}.png')


class Flat:
    """One of the flat-lit pictures (sources/scan/): pigment almost directly. What shading they hold (a little from above, less in hollows) is fitted
    as a smooth function of where the skin faces and how open it is, and taken out of the brightness."""
    def __init__(self, head, points, view, sharp, grid, on, debug=None):
        self.name, self.view, self.sharp, self.only_fine = 'scan/' + flat_views.FILES[view], view, sharp, False; mm = MM*WORK
        M, move = flat_views.laid(view, points); see = View(M, points, head.triangles); image, _ = see.project(points); normals = head.normals_of(points); cosine, behind = see.cosine(points, normals), see.behind(points)
        ear = np.zeros(len(points)); ear[np.concatenate([flat_views.PLACES['ears'][k] for k in ('ear_l', 'ear_r')])] = 1
        f = interpolate(*grid, head.triangles, np.c_[image, cosine, behind < .003, ear, normals, head.features[:, 1]][:SKIN_POINTS]); uv, self.cosine, seen, ear, normal, open_ = f[..., :2], f[..., 2], f[..., 3], f[..., 4], f[..., 5:8], f[..., 8]
        picture, _ = painting(f'scan/sophia-scan-{flat_views.FILES[view]}.png'); there = move(uv).astype('f4'); within = smoothstep(np.minimum(there, 1 - there).min(-1), .004, .03); ink = logs(picture); grey = ink@Y; n = picture.shape[0]; px = {'detail': 6.6}.get(view, 4.6)      # points a millimetre
        got = lambda a: sample(a.astype('f4'), there); usual = np.median(grey[(ink[..., 0] - ink[..., 2] > .8) & (grey > np.percentile(grey, 60))])
        dark = nd.binary_opening(nd.gaussian_filter(grey, .5*px) < usual - .9, iterations=max(1, int(.6*px))); hair = np.clip(nd.gaussian_filter(nd.binary_dilation(dark, iterations=int(2.6*px)).astype('f4'), 1.2*px), 0, 1)
        thin = nd.grey_closing(nd.gaussian_filter(grey, .1*px), size=(int(1.6*px) | 1,)*2) - nd.gaussian_filter(grey, .1*px) > .12; lab, count = nd.label(thin, np.ones((3, 3))); long = np.array([False] + [max(b[0].stop - b[0].start, b[1].stop - b[1].start) > 5*px for b in nd.find_objects(lab)])
        strand = np.clip(nd.gaussian_filter(nd.binary_dilation(long[lab], iterations=int(.6*px)).astype('f4'), .4*px)*1.5, 0, 1); ground = nd.gaussian_filter((np.abs(ink[..., 0] - ink[..., 2]) < .35).astype('f4'), 1.*px); ground = np.clip(nd.gaussian_filter(nd.binary_dilation(ground > .5, iterations=int(1.5*px)).astype('f4'), px), 0, 1)
        # Black dots are moles: the one under the jaw is drawn by the player, the one on the cheek by scan.py where the painting has it.
        blob = nd.gaussian_filter(grey, .2*px) - nd.gaussian_filter(grey, 1.6*px) < -.42; mole = np.clip(nd.gaussian_filter(nd.binary_dilation(blob & ~nd.binary_dilation(dark, iterations=int(2*px)), iterations=int(.8*px)).astype('f4'), .35*px)*1.6, 0, 1)
        outside = grid[0] < 0; seen = np.maximum((seen > .5).astype('f4'), outside); solid = smoothstep(blur(nd.minimum_filter(seen, int(2.5*mm) | 1), mm), .3, 1.)*~outside*within
        ears = 1. if view in ('left', 'right') else 1 - smoothstep(blur(ear, 1.5*mm), .02, .3)
        self.log = sample(ink, there); self.places, self.solid = uv, solid; self.lip = solid*(1 - got(ground))*smoothstep(self.cosine, .3, .6)
        self.clear = np.clip(solid*(1 - got(hair))*(1 - got(strand))*(1 - got(ground))*(1 - got(mole))*ears, 0, 1).astype('f4')
        tight = nd.gaussian_filter(grey, .4*px) - nd.gaussian_filter(grey, 5*px); pale = nd.gaussian_filter(ink[..., 0] - ink[..., 2], .4*px) - nd.gaussian_filter(ink[..., 0] - ink[..., 2], 5*px); self.shine = np.clip(got(smoothstep(tight, .05, .16)*smoothstep(-pale, .0, .10)), 0, 1)
        w = self.clear*smoothstep(self.cosine, .25, .6)*on; F = np.concatenate([np.ones_like(open_)[..., None], normal, normal[..., 1:2]**2, normal[..., :1]**2, open_[..., None], np.sqrt(np.clip(open_, 0, 1))[..., None]], -1); k = w[::8, ::8] > .7
        A = F[::8, ::8][k]; b = (self.log@Y)[::8, ::8][k]; c = np.linalg.solve(A.T@A + 1e-2*len(b)*np.diag([0] + [.02]*7), A.T@b); light = (F@c).astype('f4'); light -= np.median(light[w > .7]); print(f'   {self.name}: shading taken out, 5 to 95 %:', np.percentile(light[w > .7], [5, 95]).round(2), flush=True)
        self.ratio = self.log - light[..., None]; slope = np.hypot(*np.gradient(nd.gaussian_filter(light, .6*mm)))*mm; self.still = 1 - smoothstep(slope, .05, .16); self.weight = self.clear*smoothstep(self.cosine, .3, .7)*(1 - .95*self.shine)
        del F, A, normal, f, tight, pale
        if debug: Image.fromarray(np.uint8(np.clip(np.stack([hair + ground, strand + mole, nd.zoom(np.zeros((8, 8)), n/8, order=0)], -1), 0, 1)*255)).resize((900, 900)).save(Path(debug)/f'mask-{view}.png')


FLATS = {'sophia': [('detail', 1.9), ('three_left', 1.), ('three_right', 1.), ('front', .95), ('left', .9), ('right', .9)]}


def lighter(s, first=False):
    """Keeps only what the merge reads, in half the size."""
    for name in ('log', 'shine', 'clear'):
        if name != 'clear' or not isinstance(s, Sitting): s.__dict__.pop(name, None)
    if not first: s.__dict__.pop('places', None); s.__dict__.pop('solid', None)
    for name, v in list(s.__dict__.items()):
        if isinstance(v, np.ndarray): s.__dict__[name] = v.astype('f4' if name in ('ratio', 'places') else 'f2')
    return s


def merged(values, weights):
    total = np.maximum(sum(weights), 1e-5); return sum(v*w[..., None] for v, w in zip(values, weights))/total[..., None], total


def band(x, w, wide, mm):
    """x without everything wider than WIDE (normalised over where w lies)."""
    return x - low(x, w, wide, mm)


def low(x, w, wide, mm):
    by = 1 if wide < 4 else 4; s = wide/FWHM*mm/by
    a, k = (x, w) if by == 1 else shrink(x, by, w + 1e-6); k = k + 1e-6 if by > 1 else w + 1e-6
    out = nd.gaussian_filter(a*k[..., None], (s, s, 0))/np.maximum(nd.gaussian_filter(k, s), 1e-7)[..., None]; return out if by == 1 else grow(out.astype('f4'), x.shape[0])


def bake(key, source='try', name='paint', debug=None):
    began = time.time(); said = lambda *w: print(f'[{key} {time.time() - began:4.0f}s]', *w, flush=True); mm = MM*WORK
    head = Head(key); points = form.corrected(key).astype(np.float64); pockets = head.pockets(); grid = rasterize(head.chart, WORK, last=~pockets); covered = grid[0] >= 0; on = (covered & ~pockets[grid[0].clip(0)]).astype('f4')
    per = lambda v: interpolate(*grid, head.triangles, v[:SKIN_POINTS])
    red = form.red_of_lips(key); red = head.features[:, 2] if red is None else red; lips = per(np.asarray(red)[:, None])[..., 0]; row = np.mgrid[0:WORK, 0:WORK][0]/WORK
    ring = np.zeros(len(points)); ring[np.unique(np.concatenate([np.asarray(r).ravel() for r in head.meta['rings'][:2]]))] = 1; lids = smoothstep(blur(per(ring[:, None])[..., 0], 2.2*mm), .02, .10)
    flat = np.asarray(Image.open(FACES/f'skin-flat/{key}-skin.jpg').convert('RGB'), np.float32)[8, 8]/255; flat = np.log(((flat + .055)/1.055)**2.4 + .003)
    src = FACES/f'skin-{source}'; full = np.asarray(Image.open(src/f'{key}-skin.jpg').convert('RGB').resize((FULL, FULL), Image.BOX), np.float32)/255; full = np.log(np.where(full <= .04045, full/12.92, ((full + .055)/1.055)**2.4) + .003); scan = shrink(full, 2)
    paintings = [lighter(Sitting(head, points, key, s, grid, debug), i == 0) for i, s in enumerate(SITTINGS[key][:2])]; flats = [lighter(Flat(head, points, v, q, grid, on, debug)) for v, q in FLATS.get(key, [])]; sit = paintings + flats
    skin = on*(1 - smoothstep(blur(np.clip(lips, 0, 1), .8*mm), .03, .2))*(1 - lids); split = lambda a: ((a@Y)[..., None], a - (a@Y)[..., None])
    first = sit[0]; inner = (first.weight*skin > .6) & (first.still > .8); tone = np.median(first.ratio[inner], 0) + flat; said('her tone', np.exp(tone).round(3), 'scan', np.exp(np.median(scan[inner], 0)).round(3))
    for s in sit:
        s.w = (s.weight*skin).astype('f4'); s.still = s.still.astype('f4'); s.cosine = s.cosine.astype('f4'); s.ratio += flat
        both = (s.w > .5) & (first.w > .5) if s is not first else inner
        shift = np.median((s.ratio - first.ratio)[both], 0) if both.sum() > 3000 else np.median(s.ratio[s.w > .5], 0) - tone
        s.ratio -= shift; said(s.name, 'level against the front', shift.round(2), 'places', int(both.sum()))
    # ---- blended: from FINE_MM up
    broad = flats or [s for s in sit if not s.only_fine]; best_of = flats or sit      # with flat-lit pictures the paintings give her tone, her lips' colour and her moles
    grey_v, grey_w, hue_v, hue_w = [], [], [], []
    for s in broad:
        g, h = split(low(s.ratio, s.w, FINE_MM, mm)); far = low(g, s.w*s.still, WIDE_MM, mm); near = np.clip(blur(s.w, FINE_MM/FWHM*mm)*1.1, 0, 1)**2
        grey_v.append(g - far); grey_w.append(near*np.clip(blur(s.w*s.still, FINE_MM/FWHM*mm), 0, 1)); hue_v.append(h); hue_w.append(near)
    # A shadow or a fold lies elsewhere in every sitting, pigment does not: brightness counts as far as the sittings agree. Lamps tint one side of the face,
    # so what is wide in the colour is the mean of both halves.
    form_, form_w = agreed(grey_v, grey_w, 2.); hue, hue_total = merged(hue_v, hue_w)
    wide_hue = low(hue, hue_total*skin + 1e-5, WIDE_MM, mm); there = low(np.clip(hue_total, 0, 1)[..., None], np.ones_like(hue_total), WIDE_MM, mm); even = (wide_hue*there + (wide_hue*there)[:, ::-1])/np.maximum(there + there[:, ::-1], .05)
    hue = hue + (even - wide_hue)*smoothstep(there, .05, .4)
    # ---- fine: one sitting a place, nearly alone
    score = [blur(s.w, 1.2*mm)*s.sharp*np.clip(s.cosine, 0, 1) for s in best_of]; best = np.maximum.reduce(score) + 1e-6; pick = [np.clip(c/best, 0, 1)**14*s.w for c, s in zip(score, best_of)]
    fine_v = [low(band(s.ratio, s.w, FINE_MM, mm), s.w, PORE_MM, mm) for s in best_of]; fine, fine_w = merged(fine_v, pick); fine_g, fine_h = split(fine); fine_g = np.where(fine_g > .06, .06 + .2*np.tanh((fine_g - .06)/.5), fine_g*DETAIL)
    trust = lambda t: smoothstep(t, .12, .5)[..., None]
    say = lambda n, t: said(n, 'covers', round(float(((t > .3) & (skin > .5)).sum()/(skin > .5).sum()), 2)); say('colour', hue_total); say('form', form_w); say('detail', fine_w)
    # ---- the scan under it, in her tone
    s_far = low(scan, skin, WIDE_MM, mm); s_mid = low(scan, skin, FINE_MM, mm); s_fine = low(scan, np.maximum(on, 1e-4), PORE_MM, mm)
    sg_far, sh_far = split(s_far); sg_mid, sh_mid = split(s_mid); usual = np.median(s_far[inner], 0); ug, uh = split(usual[None]); tg, th = split(tone[None])
    # Moles stand where scan.py drew them after the painting: there its detail stays (the search for strands takes a mole's dark spot for hair).
    spots = np.zeros((WORK, WORK), 'f4'); place = first.places
    for x, y, dark, across in MARKS.get(key, []):
        away = np.where((first.solid > .3) & (on > 0), np.hypot(place[..., 0] - x/1254, place[..., 1] - 1 + y/1254), 9.); q = np.unravel_index(away.argmin(), away.shape)
        if away[q] >= .004: continue
        if dark > .6:      # a mole stands where the set underneath has it, up to 8 mm from where today's camera of the painting puts it
            reach = int(8*mm); box = (slice(q[0] - reach, q[0] + reach), slice(q[1] - reach, q[1] + reach)); g0 = scan[box]@Y; d0 = nd.gaussian_filter(g0, .25*mm) - nd.gaussian_filter(g0, 2*mm); w0 = np.unravel_index(d0.argmin(), d0.shape); q = (q[0] - reach + w0[0], q[1] - reach + w0[1]); said('mole found, darker than its surroundings by', round(float(-d0.min()), 2))
        spots[q] = 1 if dark < .6 else 2.5
    spots = np.clip(nd.gaussian_filter(spots, 1.1*mm)*2*np.pi*(1.1*mm)**2*1.6, 0, 1)[..., None]
    # The line under the eye bags is a fold: her head has it. The jaw's shade on the throat is light: only hue and freckles are read there.
    bags = smoothstep(blur(per(ring[:, None])[..., 0], 4.5*mm), .008, .03)[..., None]; height = per(points[:, 1:2])[..., 0]; throat = smoothstep(points[16958, 1] - height, -.008, .012)[..., None]
    inside = lambda w, reach: smoothstep(blur(np.clip(w*1.3, 0, 1)*skin, reach/FWHM*mm), .72, .97)[..., None]
    a, b, c = trust(hue_total)*inside(hue_total, 7.)*(1 - throat), trust(form_w)*inside(form_w, 9.)*(1 - throat)*(1 - spots), trust(fine_w)*inside(fine_w, 2.)*(1 - spots)*(1 - bags)*(1 - .7*throat)
    near_hue = low(hue, hue_total*skin*inside(hue_total, 7.)[..., 0] + 1e-5, 14., mm)                 # beside what was painted the scan takes the painted hue of its surroundings
    unseen_h = sh_mid - sh_far + np.where(np.isfinite(near_hue), near_hue, th[0])
    g = tg[0] + (sg_far - ug[0]) + form_*b + OTHERS*(sg_mid - sg_far)*(1 - b) + fine_g*c + split(s_fine - s_mid)[0]*(1 - c)
    h = hue*a + unseen_h*(1 - a) + fine_h*c + split(s_fine - s_mid)[1]*(1 - c)
    # The set underneath may have been baked for an earlier border of the lips: round the red it gives only pores, no colour.
    rim = smoothstep(blur(np.clip(lips, 0, 1), 5*mm), .02, .12)[..., None]*on[..., None]; plain = tg[0] + np.where(np.isfinite(near_hue), near_hue, th[0]) + .5*(s_fine - low(scan, np.maximum(on, 1e-4), 1.2, mm)); rest_ = 1 - np.maximum(b, .0)
    result = g + h; result = result*(1 - rim*rest_) + plain*rim*rest_; keep = skin[..., None]*smoothstep(blur(on, 1.*mm), .5, .95)[..., None]
    # The scalp under the hair, the pockets and the neck's lower end stay as the source set has them; the change fades out there.
    known = np.clip(blur(np.maximum.reduce([hue_total, form_w, fine_w]).clip(0, 1), 7*mm)*2.2, 0, 1)[..., None]; change = (result - s_fine)*keep*known
    # Lids: only the surroundings' shift. Lips: each lip's own colour as painted.
    around = low(change, keep[..., 0]*known[..., 0] + 1e-4, 6., mm); around = split(around)[0] + .8*np.where(np.isfinite(near_hue), near_hue, th[0]) - .8*split(low(scan, np.maximum(on, 1e-4), 6., mm))[1]      # the scanned woman's sockets are olive: brightness of the surroundings, her own hue
    change += around*(lids*on)[..., None]*known
    # Her tone as white light shows it: tone.py lays the bench's re-shoot of the flat-lit pictures over them. The paintings alone cannot say it, their lamps are coloured.
    loop = CLIP/f'film/crew-check/skin-match/tone-{key}.json'; loop = {k: np.array(v, 'f4') for k, v in json.loads(loop.read_text()).items()} if loop.exists() else dict(skin=np.zeros(3, 'f4'), upper=0., lower=0.)
    change = change + loop['skin']*on[..., None]
    slit = smoothstep(-per(head.features[:, 3:4])[..., 0], .1, .5)*(row > .5); red_part = smoothstep(blur(np.clip(lips, 0, 1), .25*mm), .25, .75)[..., None]
    for part, half in (('upper', row < .588), ('lower', row >= .588)):
        m = (lips > .8) & half & (slit < .2); vals, ws = [], []
        for s in paintings:
            k = m & (s.lip > .5) & (s.cosine > .4);
            if k.sum() < 400: continue
            v = s.ratio[k]; dim = v@Y; v = v[(dim < np.percentile(dim, 75)) & (dim > np.percentile(dim, 15))]; vals.append(np.median(v, 0)); ws.append(1. if s is first else .6); said(part, 'lip in', s.view, np.exp(vals[-1]).round(3))
        if not vals and flats: vals, ws = [np.median(flats[0].ratio[m & (flats[0].lip > .5)], 0)], [1.]
        if vals: goal = np.average(vals, 0, ws) + loop[part]; have = np.median(scan[m], 0); said(part, 'lip: was', np.exp(have).round(3), 'painted', np.exp(goal).round(3));
        if not vals: continue
        # Creases and blood inside the lip from the finest flat picture, its wet lights bent over; the level is the painted one.
        f = flats[0] if flats else None; inner_lip = np.zeros_like(change) if f is None else low(np.clip(f.ratio.astype('f4') - np.median(f.ratio[m & (f.lip > .5)], 0), -.5, .25), (f.lip*(lips > .3)*half + 1e-5).astype('f4'), .4, mm)*np.clip(f.lip, 0, 1)[..., None] - .7*(s_fine - have)
        change = change*(1 - red_part*half[..., None]) + (goal - have + inner_lip)*red_part*half[..., None]
    # The border of the red is a soft millimetre: the scan's ragged one, stretched onto the painted outline, read as chapped.
    edge = blur(np.clip(lips, 0, 1), .3*mm); edge = np.clip(4*edge*(1 - edge), 0, 1)*(1 - slit); edge = blur(edge, .25*mm)[..., None]*np.clip(on, 0, 1)[..., None]
    both = scan + change; change = change + .85*edge*(low(both, np.maximum(on, 1e-4), 1.5, mm) - both)
    out = FACES/f'skin-{name}'; out.mkdir(exist_ok=True); albedo = np.exp(full + grow(change.astype('f4'), FULL)) - .003
    if not np.isfinite(albedo).all(): raise ValueError('holes in the map')
    e = np.clip(albedo, 0, 1); e = np.where(e <= .0031308, e*12.92, 1.055*np.maximum(e, 1e-7)**(1/2.4) - .055); Image.fromarray((e*255 + .5).astype(np.uint8)).save(out/f'{key}-skin.jpg', quality=96, subsampling=0)
    listed = json.loads((src/f'{key}-skin.json').read_text())
    for f in ('fine', 'chart', 'relief', 'lines', 'surface'):
        if listed.get(f): shutil.copy2(src/listed[f], out/listed[f])
    listed.update(tone=[round(float(x), 4) for x in np.exp(tone + loop['skin']) - .003], pigment='skin_layers/pigment.py from ' + source, paintings=[s.name for s in sit]); (out/f'{key}-skin.json').write_text(json.dumps(listed, indent=1)); said('written', out)
    if debug:
        d = Path(debug); box = (slice(int(.18*WORK), int(.78*WORK)), slice(int(.2*WORK), int(.8*WORK))); show = lambda n, a: Image.fromarray(np.uint8(np.clip(a[box], 0, 1)*255)).save(d/f'{n}.jpg', quality=93)
        for s in sit: show('ratio-' + s.view + ('-fine' if s.only_fine else '-flat' if isinstance(s, Flat) else ''), (np.exp(s.ratio)*s.w[..., None])**(1/2.2))
        show('form', .5 + 2*np.repeat(form_*b, 3, -1)); show('hue', np.exp(hue)*a*.5); show('weights', np.stack([hue_total/2, form_w/2, fine_w], -1)); show('map', e[::2, ::2])


if __name__ == '__main__':
    import atexit, resource; atexit.register(lambda: print('most memory', round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/2**30, 2), 'GB'))
    opt = lambda n, d=None: sys.argv[sys.argv.index(n) + 1] if n in sys.argv else d
    for who in [a for a in sys.argv[1:] if a in SITTINGS]:
        if '--draw' in sys.argv: draw(who, opt('--from', 'try'))
        bake(who, opt('--from', 'try'), opt('--to', 'paint'), opt('--debug'))
