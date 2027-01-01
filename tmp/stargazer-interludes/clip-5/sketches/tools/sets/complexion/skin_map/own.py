#!/usr/bin/env python3
"""Round 5's bake: the skin's own colour. Every painting is divided by a picture of the same bare head, drawn by the player from the
painting's own camera in the comparison light with one even skin tone (faces/skin-flat). What is left is pigment, lines and hair, plus
whatever the comparison light and the head's shape get wrong. It follows paint.py's file format and replaces it for the maps.

  cd tmp/stargazer-interludes/clip-5
  B=sketches/tools/sets/complexion/skin_map; run="uv run -q --with scipy --with numpy --with pillow python"
  $run $B/own.py --draw captain                                        # the bare even heads (again whenever portraitStudio changes)
  rm film/crew-check/skin-match/flat/captain-hue.npz; … own.py captain --size 2048; … own.py captain --again      # its hue, once more in the player's light
  python3 film/crew-check/heavy.py 6 skin -- $run $B/own.py captain [--size 2048|4096]      # → faces/skin-try/ (`&skin=try`)

How much of the quotient belongs to the skin is decided by width:
  wider than BROAD_MM    light and shape errors are as wide as pigment here. Kept is what the front painting, its mirror image, the turned
                         painting and its mirror image agree on (`agreed`): light comes from one side and moves between the paintings, pigment does not.
  FINE_MM to BROAD_MM    folds, hollows, eye bags, blood: the same agreement, more of it.
  finer                  lines, freckles, pores: from the painting that resolves the place best, nearly alone, as painted (glints lowered).
Lips keep the whole quotient. Brows and beard follow the hair builder's order of 30 Dec 04:00 (soft tone, no hairs).
Where no painting sees the skin lies Epic's scan of this person.
The painted lines also become relief: `creases` turns drawn-out dark lines (not spots) into depth, laid over Epic's pores in <key>-skin-relief.png.
"""
import json, os, shutil, subprocess, sys, time
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import Head, View, rasterize, interpolate, camera, SKIN_POINTS, FACES
from sources import PEOPLE, CLIP, painting, placement, undeveloped, calibration, Groom
from regions import drawn
from bake import smoothstep, ellipse, blur, shrink, grow, sample, luma, LUMA, MM, KEEP, OUT
from paint import PAINTED, dilated_mean
from moles import spots

WORK, LOW = 2048, 512
FLAT = CLIP/'film/crew-check/skin-match/flat'
AGAIN = lambda key: FLAT/f'{key}-hue.npz'      # what a first bake still lacked in hue (--again)
BROAD_MM, FINE_MM, PORE_MM = 9., 2.2, .8
BROAD_GREY, BROAD_HUE = .55, 1.          # share of the agreed difference that is kept
EYE_GREY = .25
CALM = {'sophia': .7, 'mara': .25, 'malik': 0., 'captain': 0.}      # share of the blotches between 2 mm and a centimetre that is evened out
LIP_ROLL = {'sophia': (.3, .04), 'mara': (.45, .08), 'malik': (.6, .16), 'captain': (.35, .06)}     # the raised rim round the red: sheen taken away (share), darker (natural logarithm)
FOLD_DARK, FOLD_LIGHT, FOLD_HUE = .85, .5, .9
PIGMENT = .8                              # how far a dark spot takes the hue of melanin
MM_OF_THOUSANDTH = .46                    # a thousandth of the front paintings on the face
GLINT = .16                               # painted highlights are light: bent over at this height (natural logarithm)
LINES = {'sophia': 1., 'mara': 1.3, 'malik': 1.3, 'captain': 1.35}      # what filtering takes on the way to the screen
# Hair asked for .35 everywhere; in the film's group shots the three dark-browed people then lost their brows, so they keep more (still only a blur).
BROW_PAINT = {'sophia': .4, 'mara': .5, 'malik': .5, 'captain': .5}
CHIN_SHADE = {'captain': (.28, .15), 'malik': (.16, .1)}      # darker by (natural logarithm), greyer by (share)
PORES = {'sophia': .3, 'mara': .6, 'malik': .6, 'captain': .9}         # strength of Epic's scanned pores as relief
CREASES = {'sophia': .25, 'mara': .5, 'malik': .45, 'captain': 1.}       # millimetres of depth for a line one natural logarithm dark
EPIC_PORES = {'sophia': .35, 'mara': .8, 'malik': .8, 'captain': .8}      # the scan's pores as colour
BRIGHTER = {'sophia': -.08, 'mara': 0., 'malik': -.15, 'captain': 0.}      # natural logarithm. In the film's nearer lamps these two read paler than painted
# Oily film in the player, how early it is held back, how far red may lead green (times the person's own ratio), how much of the sheen carries the skin's hue.
SHEEN = {'sophia': [2.7, 3., 1.12, .4], 'mara': [2., 4.5, 1.1, .7], 'malik': [2.8, 3., 1.16, .7], 'captain': [2.3, 3.5, 1.06, .7]}
RANGE = .5


def draw(key, port='4796', skin='flat', tail=''):
    """The bare head from both painting cameras, in a browser of its own. With SKIN_TRIAL=<folder> the modules lying there replace the installed ones."""
    FLAT.mkdir(exist_ok=True); workshop = CLIP/'film/crew-check/skin6'
    jobs = [dict(page=f'/lab/clip5.html?script=/assets/clip5/rehearsal.json&actor={key}&compare={view}&clean&bald&skin={skin}', times=[13.8], w=3456, out=[str(FLAT/f'{key}-{view}{tail}.jpg')]) for view in ('front', 'turn')]
    list_of = FLAT/f'jobs-{key}.json'; list_of.write_text(json.dumps(jobs)); trial = os.environ.get('SKIN_TRIAL')
    subprocess.run(['node', str(workshop/'draw.mjs'), str(list_of)] + (['--trial', trial] if trial else []), check=True); list_of.unlink()


def light(screen): return np.log(undeveloped(np.clip(screen, .002, .93)).astype(np.float32) + .004)


def even_head(key, view):
    picture = Image.open(FLAT/f'{key}-{view}.jpg').convert('RGB'); w, h = picture.size
    s = np.asarray(picture.crop((w//2 - h//2, 0, w//2 + h//2, h)), np.float32)/255
    level = light(np.where(s <= .04045, s/12.92, ((s + .055)/1.055)**2.4))
    if level.max() < -3: raise RuntimeError(f'{key} {view}: the even head is a black picture; draw it again')
    return level


class Quotient:
    """One painting over the even head, in the chart, and how well each place was seen."""

    def __init__(self, head, key, spec, grid, size):
        self.name, self.view, self.sharp, self.hard = spec
        uv, trust, position = placement(head, self.view); points = slice(0, SKIN_POINTS)
        P, _ = camera(position[points], uv[points], trust[points])
        view = View(P, position[points], head.triangles)
        cosine = view.cosine(position[points], head.normals_of(position)[points])
        fields = interpolate(*grid, head.triangles, np.c_[uv[points], view.behind(position[points]) < .003, cosine])
        self.places = uv[points]; self.where = where = fields[..., :2]; self.cosine = np.clip(fields[..., 3], 0, 1)
        outside = grid[0] < 0; mm = MM*size
        seen = np.maximum((fields[..., 2] > .5).astype(np.float32), outside)
        solid = smoothstep(blur(nd.minimum_filter(seen, 2*int(round(1.5*mm)) + 1), mm), .3, 1.)*~outside
        self.log = light(sample(painting(self.name)[0], where))
        even = even_head(key, self.view)
        self.even = sample(np.stack([nd.gaussian_filter(even[..., c], 3) for c in range(3)], -1), where)
        self.ratio = self.log - self.even
        face, neck = sample(drawn(self.name, 'face'), where), sample(drawn(self.name, 'neck'), where)
        self.comb = sample(drawn(self.name, 'comb'), where)
        # Broad colour only from skin seen squarely; lines still read at a slant.
        self.broad = face*solid*smoothstep(self.cosine, .4, .65)
        self.fine = np.maximum(face, neck)*solid*smoothstep(self.cosine, .3, .5)
        self.neck = neck*solid*smoothstep(self.cosine, .3, .5)


def agreed(values, weights, doubt):
    """What several estimates of the same place have in common: their mean, shrunk where they scatter; a lone estimate counts little."""
    w = np.stack(weights); v = np.stack(values); total = w.sum(0)
    mean = (v*w[..., None]).sum(0)/np.maximum(total, 1e-4)[..., None]
    scatter = (((v - mean)**2)*w[..., None]).sum(0)/np.maximum(total, 1e-4)[..., None]
    alone = smoothstep(total/np.maximum(w.max(0), 1e-4), 1., 1.8)[..., None]*.6 + .4
    return mean*mean**2/(mean**2 + doubt*scatter + 1e-5)*alone*smoothstep(total, .05, .4)[..., None], total


def split(x):
    grey = (x@LUMA)[..., None]
    return grey, x - grey


def creases(dark, mm):
    """Depth of drawn-out lines in `dark` (natural logarithm, dark positive). For twelve directions: how strongly the shade is bent across
    the direction, averaged ahead and behind along it; the weaker of the two halves counts, so a spot or the end of a line gives little."""
    from scipy.signal import fftconvolve
    depth = np.zeros_like(dark)
    for width, length in ((.2, 3.), (.4, 4.), (.8, 6.)):
        s = width*mm
        yy, xx, xy = (nd.gaussian_filter(dark, s, order=o)*s*s for o in ((2, 0), (0, 2), (1, 1)))
        reach = int(length*mm); y, x = np.mgrid[-reach:reach + 1, -reach:reach + 1].astype(np.float32)
        for angle in np.arange(12)*np.pi/12:
            c, d = np.cos(angle), np.sin(angle)
            across = np.clip(-(d*d*xx - 2*c*d*xy + c*c*yy), 0, .6)
            along, off = x*c + y*d, y*c - x*d
            ahead = np.exp(-off**2/(2*(.5*s + .5)**2))*(along > 0)*np.clip(1 - along/reach, 0, 1); ahead /= ahead.sum()
            both = np.minimum(fftconvolve(across, ahead, 'same'), fftconvolve(across, ahead[::-1, ::-1], 'same'))
            depth = np.maximum(depth, np.minimum(across, 2.5*both)*smoothstep(both, .012, .05))
    return nd.gaussian_filter(depth, .06*mm)


def bake(key, full=4096, again=False):
    size, began = WORK, time.time(); by = size//LOW
    said = lambda *words: print(f'[{key} {time.time() - began:4.0f}s]', *words, flush=True)
    mm, low_mm = MM*size, MM*LOW
    person, cal, groom, head = PEOPLE[key], calibration(key), Groom(key), Head(key)
    pockets = head.pockets(); points = slice(0, SKIN_POINTS)
    grid = rasterize(head.chart, size, last=~pockets)
    covered = grid[0] >= 0; pocket = covered & pockets[grid[0].clip(0)]
    row = np.broadcast_to((np.arange(size, dtype=np.float32)/size)[:, None], (size, size))
    per_point = lambda values: interpolate(*grid, head.triangles, values)
    place = shrink(per_point(head.position[points]), by, covered.astype(np.float32))[0]
    low_covered = shrink((covered & ~pocket).astype(np.float32), by) > .5
    tree = cKDTree(place[low_covered]); low_rows, low_cols = np.nonzero(low_covered)

    def grows_at(roots, reach_mm, within=.008):
        distance, nearest = tree.query(roots); on = distance < within
        field = np.zeros((LOW, LOW), np.float32)
        np.add.at(field, (low_rows[nearest[on]], low_cols[nearest[on]]), 1)
        return blur(field, reach_mm*low_mm)

    def zone(names, reach_mm, low=.1, high=.5):
        roots = [s[:, 0] for name, s, on_skin in groom.strands() if on_skin and name in names]
        if not roots: return np.zeros((size, size), np.float32)
        field = grows_at(np.concatenate(roots), reach_mm)
        return grow(smoothstep(field/max(np.percentile(field[field > 0], 60), 1e-9), low, high), size)

    sys.path.insert(0, str(CLIP/'sketches/tools/sets/likeness')); import form
    red = form.red_of_lips(key); red = head.features[:, 2] if red is None else red
    lips = smoothstep(per_point(red[points, None])[..., 0], .15, .6)
    brows = zone(('Brows',), 1., .1, .5)*(1 - lips); brows_near = zone(('Brows',), 2.5)*(1 - lips)
    lip_hair = zone(('Moustache', 'Under lip'), 1.2, .1, .5)*(1 - lips)*(1 - brows)
    # Where painted hairs lie: nothing fine or broad is measured there. `chin_soft` is where the tone under them goes.
    beard = zone(('Beard',) if key == 'captain' else ('Stubble',), 1.5, .15, .6)*(1 - lips)
    chin_soft = zone(('Beard',) if key == 'captain' else ('Stubble',), 3., .3, 1.3)*(1 - lips)
    side_hair = zone(('Sideburns',), 1.2)*(1 - lips)
    hairy = np.maximum.reduce([brows, lip_hair, beard*(1. if key == 'captain' else .8), side_hair])
    ring = np.zeros(len(head.position)); ring[np.unique(np.concatenate([np.asarray(r).ravel() for r in head.meta['rings'][:2]]))] = 1
    ring = per_point(ring[points, None])[..., 0]
    margin = smoothstep(blur(ring, .8*mm), .12, .4)
    near_lid = smoothstep(blur(ring, 2.*mm), .03, .15)
    sources = [Quotient(head, key, spec, grid, size) for spec in PAINTED[key]]
    said('paintings over the even head')
    lashes = smoothstep(blur(ring, 3.*mm), .015, .06)*(1 - brows)
    # The upper lid up to its crease and a little beyond: painted lashes cross it. Lashes are fibres and the crease is drawn by the player, so
    # no fine line of a painting stays there; shut, the lid would show them as a second row of lashes.
    above = np.zeros((size, size), np.float32); rim_rows = np.nonzero(ring > .5)[0]; above[:int(np.median(rim_rows)) + int(1.*mm)] = 1
    height = nd.distance_transform_edt(ring < .5)/mm; top = {'mara': 10., 'malik': 8., 'sophia': 6.5, 'captain': 4.}[key]
    lid = np.maximum((1 - smoothstep(height, top - 1.5, top + 1.))*blur(above, 1.*mm), lashes)*(1 - brows)
    for s in sources:
        level = luma(s.ratio)
        for zone_of, width in ((lid, 4.5), (s.comb, 4.)):
            closed = nd.gaussian_filter(nd.grey_closing(level, (1, int(round(width*mm)))), (.35*mm, 0))
            s.ratio += (np.clip(closed - level - .03, 0, None)*zone_of)[..., None]; level = luma(s.ratio)

    # Painted brow hairs that stand beside the fibres' roots (what is clearly darker than the skin around).
    dark = -luma(blur(sources[0].ratio, .4*mm)) + float(np.median(luma(sources[0].ratio)[(sources[0].broad > .9)]))
    brows = brows if key == 'sophia' else np.maximum(brows, brows_near*smoothstep(blur(dark, .5*mm), .45, .9)); hairy = np.maximum(hairy, brows)

    # The person's tone: the median of the front quotient over bare skin in the middle of the face, times the even head's own colour.
    front = sources[0]
    skin = (1 - np.maximum.reduce([lips, hairy, near_lid, margin]))*~pocket
    middle = np.zeros((size, size), bool); middle[int(.36*size):int(.56*size), int(.3*size):int(.7*size)] = True
    on_face = (row > .2) & (row < .72)
    even = np.asarray(Image.open(FACES/f'skin-flat/{key}-skin.jpg').convert('RGB'), np.float32)[8, 8]/255
    even = np.log(((even + .055)/1.055)**2.4)
    # Brightness from the middle of the face, hue from all of its bare skin (nose and inner cheeks are the reddest part).
    levels = []
    for s in sources:
        inner, whole = (np.median(s.ratio[where & (s.broad*skin > .5)], 0) for where in (middle, on_face))
        levels.append(whole + (inner - whole)@LUMA)
    base = even + levels[0] + BRIGHTER[key]
    said('tone', np.exp(base).round(3), 'painting over even head, stops', (levels[0]/np.log(2)).round(2), 'turned', (levels[1]/np.log(2)).round(2))
    for s, level in zip(sources, levels): s.ratio = s.ratio - level

    if again:
        # The head drawn with the last trial map instead of the even one: what both paintings still find lacking in broad hue goes into the next bake.
        field, weight_of = [], []
        for s, trust in zip(sources[:2], (1., .5)):
            drawn_head = even_head(key, s.view + '-try')
            rest = s.log - sample(np.stack([nd.gaussian_filter(drawn_head[..., c], 3) for c in range(3)], -1), interpolate(*grid, head.triangles, s.places))
            w = s.broad*skin; few, weight = shrink(rest, by, w + 1e-7)
            hue = split(dilated_mean(few, weight, [r*low_mm for r in (BROAD_MM, 14, 24)])[0])[1]
            if s is not front: hue = hue - np.average(hue - field[0], axis=(0, 1), weights=weight)
            field.append(hue); weight_of.append(np.clip(blur(weight, 4*low_mm)*1.2, 0, 1)*trust)
            said(s.view, 'still lacks in hue', np.average(hue, axis=(0, 1), weights=weight).round(2), 'grey', float(np.average(few@LUMA, weights=weight).round(2)))
        total = np.maximum(sum(weight_of), 1e-3)[..., None]
        mean = sum(f*w[..., None] for f, w in zip(field, weight_of))/total; mean = .5*(mean + mean[:, ::-1])
        old = np.load(AGAIN(key))['stops'] if AGAIN(key).exists() else 0
        np.savez_compressed(AGAIN(key), stops=(old + .9*np.clip(mean, -.3, .3)).astype(np.float32))
        return
    # Broad and middle widths by agreement; the sharp worn paintings only give lines.
    broad_v, broad_w, fold_v, fold_w = [], [], [], []
    reaches = [r*low_mm for r in (BROAD_MM, 14, 24)]
    for s in sources[:2]:
        w = s.broad*skin
        few, weight = shrink(s.ratio, by, w + 1e-7)
        s.wide, _ = dilated_mean(few, weight, reaches)
        near = blur(w, .7*mm); s.rest = blur(s.ratio*w[..., None], .7*mm)/np.maximum(near, 1e-4)[..., None]          # without pores
        few_rest, rest_w = shrink(s.rest, by, near)
        fold = few_rest - s.wide
        inner = np.clip(blur(rest_w, 2*low_mm)*1.3, 0, 1)
        trust = 1. if s is front else .8
        for flip, share in ((slice(None), 1.), (slice(None, None, -1), .8)):
            broad_v.append(s.wide[:, flip]); broad_w.append((np.clip(blur(weight, 4*low_mm)*1.2, 0, 1)*trust*share)[:, flip])
            fold_v.append(blur(fold, FINE_MM*low_mm*.6)[:, flip]); fold_w.append((inner*trust*share)[:, flip])
    broad_grey, known = agreed([split(v)[0] for v in broad_v], broad_w, 1.2)
    # Hue: the front painting and its mirror image alone where they see the place; the turned one stands in an orange key.
    broad_hue, _ = agreed([split(v)[1] for v in broad_v], [w if n < 2 else w*(1 - .85*np.clip(broad_w[0] + broad_w[1], 0, 1)) for n, w in enumerate(broad_w)], .25)
    fold_grey, _ = agreed([split(v)[0] for v in fold_v], fold_w, 1.)
    fold_hue, _ = agreed([split(v)[1] for v in fold_v], fold_w, .5)
    fold_grey = np.where(fold_grey < 0, FOLD_DARK, FOLD_LIGHT)*fold_grey
    around_eye = np.maximum(ellipse(LOW, *KEEP['eyes'], .6), 0)[..., None]      # eye bags and sockets: shade the comparison light does not make
    tone = (BROAD_GREY + EYE_GREY*around_eye)*np.clip(broad_grey, -.6, .25) + BROAD_HUE*.13*np.tanh(broad_hue/.13) + fold_grey + FOLD_HUE*np.clip(fold_hue, -.2, .2)
    if AGAIN(key).exists(): tone = tone + np.load(AGAIN(key))['stops']
    tone = blur(tone, .5*low_mm).astype(np.float32)
    if CALM[key]:
        # Clear young skin: a lamp close to the face shows every patch of a centimetre as a blemish. Outside eyes and nose only the broad colour stays.
        w = blur(low_covered.astype(np.float32), 7*low_mm); even_tone = blur(tone*low_covered[..., None], 7*low_mm)/np.maximum(w, .05)[..., None]
        plain = CALM[key]*(1 - np.maximum(np.maximum(around_eye[..., 0], ellipse(LOW, .5, .495, .06, .06, .6)), shrink(lips, by)))[..., None]
        tone = (tone*(1 - plain) + even_tone*plain).astype(np.float32)
    said('agreed colour: darkest', float((tone@LUMA).min().round(2)), 'lightest', float((tone@LUMA).max().round(2)))

    # The neck's hue (its shade is the jaw's).
    neck, neck_w = shrink(front.ratio, by, front.neck*~pocket + 1e-7)
    hue = split(np.average(neck.reshape(-1, 3), axis=0, weights=neck_w.ravel()))[1]
    below = smoothstep(head.position[16958, 1] - place[..., 1], -.004, .02)*low_covered
    neck_share = (blur(below.astype(np.float32), 5*low_mm)*(1 - smoothstep(known, .1, .6)))[..., None]
    tone = tone + .7*np.clip(hue, -.25, .25)*neck_share
    # Toward the collar the head meets the body, which the player draws in the per-point base tone.
    ground = shrink(per_point(np.c_[head.base[points], head.position[points, 1:2]]), by, covered.astype(np.float32))[0]
    to_body = smoothstep(head.position[16958, 1] - ground[..., 3], .06, .125)[..., None]
    colour = grow(((base + tone)*(1 - to_body) + np.log(ground[..., :3] + 2e-3)*to_body).astype(np.float32), size)
    del broad_v, fold_v, broad_grey, broad_hue, fold_grey, fold_hue

    # Lines, freckles, pores: from whoever resolves the place best, borders within a millimetre or two.
    lines = np.zeros((size, size, 3), np.float32); total = np.zeros((size, size), np.float32)
    on_skin = (covered & ~pocket).astype(np.float32)
    hairless = (1 - np.maximum.reduce([hairy, margin]))
    corner = ellipse(size, .5 - .072, .592, .022, .02, .6)       # of the mouth: painted nearly black
    tip = ellipse(size, .5, .495, .05, .035, .6)
    for s in sources:
        w = s.fine*hairless*(1 - lips); near = blur(w, FINE_MM*mm)
        s.lines = np.where((near > .02)[..., None], s.ratio - blur(s.ratio*w[..., None], FINE_MM*mm)/np.maximum(near, 1e-4)[..., None], 0)
        grey, tint = split(s.lines)
        if s.hard: tint = np.clip(tint, -.12, .12)*.6
        grey = np.where(grey > 0, GLINT*np.tanh(grey/GLINT), np.maximum(grey, -1.3))
        grey = np.maximum(grey, -1.3 + (1.3 - .3)*s.neck[..., None]); grey = np.maximum(grey, -1.3 + .8*corner[..., None])
        s.lines = grey + tint
        broad_in_neck = blur(s.lines, .6*mm); s.lines -= broad_in_neck*s.neck[..., None]; del broad_in_neck      # edges of the collar's and the jaw's shade
        if key == 'sophia': s.lines = np.where((row < .37)[..., None], np.maximum(s.lines, -.07), s.lines)          # remains of the fringe
        inside = smoothstep(blur(s.fine, 1.5*mm)/np.maximum(blur(on_skin, 1.5*mm), .05), .5, .95)
        s.share = blur((s.fine*inside*s.sharp*(s.cosine**(3 if s.hard else 2))*(1 - .5*near_lid*s.hard)*(1 - .7*tip*s.hard))**4, .5*mm)*on_skin
        s.share *= s.fine > .05
        lines += s.lines*s.share[..., None]; total += s.share
    lines /= np.maximum(total, 1e-6)[..., None]
    painted = smoothstep(total, 2e-3, 3e-2); lent = painted[:, ::-1]*(1 - painted)
    for s in sources: s.share = s.share/np.maximum(total, 1e-6)*painted
    other = lines[:, ::-1]; other = other*(1 - .8*smoothstep(np.abs(luma(other)), .2, .45))[..., None]
    lines = lines*painted[..., None] + other*lent[..., None]; shown = painted + lent
    del other
    # Moles and large freckles: once each, where the front painting has them, as dark and as sharp.
    clear, stamp = np.zeros((size, size), np.float32), np.zeros((size, size), np.float32)
    there = per_point(head.position[points])      # a spot is round on the skin, not in the chart
    views = [('front', front.where, (front.fine > .3) & covered & ~pocket, 1.25)]
    for view in ('left', 'right') if key in ('malik', 'captain') else ():
        # The painted side views show the spots of temple and outer cheek, which the front painting sees at a slant.
        uv, trust, position = placement(head, view); P, _ = camera(position[points], uv[points], trust[points]); sight = View(P, position[points], head.triangles)
        f = interpolate(*grid, head.triangles, np.c_[uv[points], sight.behind(position[points]) < .003, sight.cosine(position[points], head.normals_of(position)[points])])
        views.append((view, f[..., :2], (f[..., 2] > .5) & (f[..., 3] > .35) & (front.cosine < .72) & covered & ~pocket, .95 if key == 'malik' else .65))
    for view, where, visible, strength in views:
        for u, v, radius, dark in spots(key, view):
            away = np.where(visible, np.hypot(where[..., 0] - u, where[..., 1] - v), 9.); r, c = np.unravel_index(away.argmin(), away.shape)
            if away[r, c] > .003: continue
            reach = int(6*mm); rows, cols = slice(max(r - reach, 0), r + reach), slice(max(c - reach, 0), c + reach)
            far = np.linalg.norm(there[rows, cols] - there[r, c], axis=-1)*1000; wide = radius/1254*1000*MM_OF_THOUSANDTH
            if view == 'front': clear[rows, cols] = np.maximum(clear[rows, cols], 1 - smoothstep(far, 3.2, 4.6))
            stamp[rows, cols] = np.maximum(stamp[rows, cols], strength*min(dark, 1.4)*(1 - smoothstep(far, .45*wide, 1.3*wide)))
    lines = np.where(luma(lines)[..., None] < 0, lines*(1 - .8*clear[..., None]*smoothstep(-luma(lines), .05, .16)[..., None]), lines)
    # Pigment and blood darken blue most and red least: a pore or freckle drawn as plain darkness reads as dirt.
    below_skin = np.minimum(luma(lines), 0)[..., None]
    lines = lines + PIGMENT*below_skin*np.array([-.45, .12, .55], np.float32)
    said('lines and pores,', int((stamp > .1).any() and nd.label(stamp > .1)[1]), 'moles')

    epic = Image.open(CLIP/f'film/metahuman/export/{key}/skin/hires/face_basecolor.png').convert('RGB').resize((size, size), Image.LANCZOS)
    epic = np.asarray(epic, np.float32)/255
    epic = np.log(np.where(epic <= .04045, epic/12.92, ((epic + .055)/1.055)**2.4) + .01)
    finer = epic - blur(epic, PORE_MM*mm)
    ear = smoothstep(blur(per_point(head.pinna[:SKIN_POINTS, None])[..., 0], 2*mm), .05, .3)[..., None]
    wider = blur(epic, PORE_MM*mm) - blur(epic, 14*mm)
    seen = (shown*hairless)[..., None]
    pores = EPIC_PORES[key]*np.clip(finer, -.4, .25)*(1 - lips[..., None])
    under = np.clip(wider, -.5, .3)*(.25 + .65*ear)*(1 - seen) + pores*(1 - .55*seen)
    del epic, finer, wider

    # Hair on the face stands in the film as fibres: only a soft tone lies under it.
    soft = np.zeros((size, size, 3), np.float32)
    w = front.fine; blurred = blur(front.ratio*w[..., None], 2.*mm)/np.maximum(blur(w, 2.*mm), .05)[..., None]
    level = grow((tone).astype(np.float32), size)
    extra = np.clip(luma(blurred - level), -1.6, 0)[..., None]
    # The lighter half counts: strands of a fringe before one brow are not the brow.
    both = np.maximum(extra, extra[:, ::-1])
    if key == 'sophia': both = -.7*blur(zone(('Brows',), .7, .5, 1.2), .5*mm)[..., None]      # her fringe hides the painted brow: the fibres say where it is
    soft += BROW_PAINT[key]*both*brows[..., None]
    soft += .5*both*lip_hair[..., None]*(1 - lips[..., None])
    shade, greyer = CHIN_SHADE.get(key, (0, 0))
    jaw_edge = 1 - smoothstep(head.position[16958, 1] - per_point(head.position[points, 1:2])[..., 0], -.004, .004)
    chin = (chin_soft*jaw_edge*(1 - lip_hair))[..., None]; chin = blur(chin, 1.5*mm)
    soft -= shade*chin
    # Where the paintings end toward temple and ear their marks thin out over a centimetre instead of stopping at a border.
    end = smoothstep(blur(painted*(1 - lips) + lips, 5.*mm)/np.maximum(blur(on_skin, 5.*mm), .05), .45, .95)[..., None]
    lines *= np.maximum(end, tip[..., None])
    calm = smoothstep(blur(ring, 3.*mm), .012, .05)[..., None]      # lashes and liner beside the lids' margins
    lines = lines*(1 - calm) + .7*np.maximum(lines, -.35)*calm
    lines = lines*(1 - .85*lid[..., None])
    if key == 'sophia': lines = np.maximum(lines, -.14)      # fine pores; what is darker is a mole and comes with the stamp
    # Fine creases of the forehead run together into a smudge from a distance; strands' shade hangs there too.
    high = (1 - smoothstep(row, .28, .32))[..., None]*{'malik': .55, 'mara': .3, 'captain': .2, 'sophia': .3}[key]
    wide = blur(lines, .9*mm); lines = (.9 - .8*CALM[key])*wide*(1 - high) + LINES[key]*(lines - wide); del wide
    # What becomes relief below casts its own shade: a deep line keeps two thirds of its painted darkness.
    dark_line = -luma(lines)*hairless*(1 - margin)*painted
    depth = .35*np.tanh(creases(dark_line, mm)*CREASES[key]/.35)      # millimetres
    lines *= (1 - .4*smoothstep(depth, .05, .22))[..., None]
    albedo = np.exp(colour - stamp[..., None]*np.array([.72, 1.1, 1.3], np.float32) + lines*hairless[..., None]*(1 - lips[..., None]) + under + soft)
    grey_part = greyer*chin + .08*lip_hair[..., None]*(key == 'captain') + {'sophia': .1, 'mara': .25, 'malik': .12, 'captain': .4}[key]*brows[..., None]*smoothstep(-both, .3, .9)
    albedo = albedo*(1 - grey_part) + luma(albedo)[..., None]*np.array([1.16, .97, .8], np.float32)*grey_part

    inner_row = row
    # Lips: the whole quotient, both paintings where both see them, light evened between the halves, furrows as painted.
    lip_w = [np.clip(s.fine + .3*(s.broad > .1), 0, 1)*lips*(1. if s is front else .5) for s in sources[:2]]
    lip_sum = np.maximum(sum(lip_w), 1e-4)[..., None]
    lip = sum((s.ratio + (level_of - levels[0])*0)*w[..., None] for s, w, level_of in zip(sources, lip_w, levels))/lip_sum
    have = smoothstep(lip_sum[..., 0], .1, .5)
    smooth = blur(lip*have[..., None], 1.*mm)/np.maximum(blur(have, 1.*mm), .02)[..., None]
    mirrored = .5*(smooth + smooth[:, ::-1])
    furrow = np.clip(luma(lip - smooth), -.4, .15)*have
    furrow = (furrow - nd.gaussian_filter1d(furrow, 1.5*mm, axis=1))[..., None]      # furrows run up and down; what runs along the lip is its painted edge
    grey, tint = split(mirrored)
    lip = np.where(grey > 0, .12*np.tanh(grey/.12), grey) + blur(tint, 1.2*mm)/np.maximum(blur(lips, 1.2*mm), .2)[..., None]*lips[..., None] + furrow
    # One lip has one hue: spots of the painting's cool lamps keep a third of theirs.
    for part in (inner_row < .588, inner_row >= .588):
        there = part & (lips > .6) & (have > .8); usual = np.median(split(lip)[1][there], 0)
        lip = np.where(part[..., None], lip - .67*(split(lip)[1] - usual), lip)
    known_lip = (smoothstep(blur(have, 1.*mm), .1, .5)*lips)[..., None]
    middle_lip = np.median(mirrored[(lips > .8) & (have > .8)], 0)
    said('lips over the face, natural logarithm', middle_lip.round(2))
    vermilion = np.exp(base - min(BRIGHTER[key], 0) + lip*known_lip + (middle_lip*np.array([1.1, 1.1, 1.1]) - .12)*(1 - known_lip))
    albedo = albedo*(1 - lips[..., None]) + vermilion*lips[..., None]
    # The rim round the red stands out in the light as a pale cord; painted, it is as dark as the skin beside it.
    roll = smoothstep(blur(lips, 1.1*mm), .03, .3)*(1 - lips)
    albedo = albedo*np.exp(-LIP_ROLL[key][1]*roll)[..., None]
    inner = per_point(head.features[points, 3:4])[..., 0]
    inside = (smoothstep(-inner, .1, .5)*(row > .5)*(1 - known_lip[..., 0]))[..., None]
    albedo = albedo*(1 - inside) + np.exp(base + middle_lip - .25)*np.array([1., .9, .92])*inside

    albedo = albedo*(1 - (0. if key == 'sophia' else .22)*corner[..., None]*(1 - lips[..., None]))      # the corners of the mouth lie in shade in every painting
    # Skin is never clearly bluer than its owner's (remains of the teal lamps, sky light on eye bags): it keeps its shade.
    own = np.exp(base); own = own/(own@LUMA)
    redness = np.log((albedo[..., 0:1] + .004)/(albedo[..., 2:3] + .004))
    cold = smoothstep(np.log(own[0]/own[2]) - redness, .1, .35)*(1 - np.maximum.reduce([lips, lip_hair, brows, .5*chin[..., 0]]))[..., None]
    albedo = albedo*(1 - cold) + luma(albedo)[..., None]*own*cold

    # Round the eyes three lamps, lashes and make-up mix in the paintings: the skin keeps its shade there and mostly its owner's hue.
    around = np.maximum(ellipse(size, *KEEP['eyes'], .6)*.5, .8*smoothstep(blur(ring, 4.*mm), .01, .04))[..., None]*(1 - brows[..., None])
    # The darker the lids, the less saturated: the same hue made darker reads as red.
    lid_hue = own**.72; lid_hue = lid_hue/(lid_hue@LUMA)
    albedo = albedo*(1 - around) + luma(albedo)[..., None]*lid_hue*around

    # Scalp, as in paint.py: under dense hair only, never where a painting shows bare skin.
    roots = np.concatenate([s[:, 0] for name, s, on in groom.strands(thin=False) if not on])
    density = grows_at(roots, 4.); reference = np.percentile(density[density > 0], 70)
    reach = int(round(7*low_mm)); disc = np.hypot(*np.mgrid[-reach:reach + 1, -reach:reach + 1]) <= reach
    solid = nd.binary_fill_holes(nd.binary_closing(np.pad(density/reference > .3, reach), disc))[reach:-reach, reach:-reach] & low_covered
    free = np.maximum.reduce([shrink(s.fine, by) for s in sources] + [shrink(near_lid, by)]); free = np.maximum(free, free[:, ::-1])
    scalp = grow(blur(np.maximum(solid, smoothstep(density/reference, .2, .7)).astype(np.float32)*(1 - smoothstep(free, .1, .6)), 1.6*low_mm), size)*covered
    at_cut = 1 - smoothstep(nd.distance_transform_edt(covered & ~pocket)/mm, 2, 14)
    scalp = scalp*(1 - at_cut) + .5*(scalp + scalp[:, ::-1])*at_cut
    dark = np.array(person['scalp'], np.float32); greyed = .1 + .5*(1 - dark.mean())
    tint = smoothstep(blur(scalp, 3*mm)/np.maximum(blur(on_skin, 3*mm), .05), *((.45, .85) if key == 'malik' else (.6, 1.)))[..., None]*scalp[..., None]
    albedo = albedo*(1 - tint) + ((1 - greyed)*albedo + greyed*luma(albedo)[..., None])*dark*tint

    albedo[pocket] = cal['dermal']*np.array([.62, .3, .3])
    albedo[pocket & (row > .075)] = np.exp(base)*np.array([1., .86, .88])
    if not np.isfinite(albedo).all(): raise ValueError(f'{key}: the map has holes (not a number); nothing written')
    albedo = np.clip(albedo, 0, 1)
    nearest = nd.distance_transform_edt(~covered, return_distances=False, return_indices=True)
    albedo = albedo[nearest[0], nearest[1]]

    # Relief: Epic's pores, and the painted lines as depth.
    depth = np.maximum(depth, .12*np.tanh(creases(.6*np.clip(-furrow[..., 0], 0, None)*lips, mm)*CREASES[key]/.12))
    tilt = np.stack([np.gradient(-depth, axis=1), -np.gradient(-depth, axis=0)], -1)*mm       # rise per millimetre along u and along v upwards
    crease = -tilt/np.sqrt(1 + (tilt**2).sum(-1))[..., None]          # x and y of the unit normal lean away from the rise
    old = np.asarray(Image.open(FACES/f'skin-r4/{key}-skin-relief.png').convert('RGB'), np.float32)/255
    pore = (old[..., :2] - .5)*2*RANGE*PORES[key]
    both = np.clip(pore + crease, -RANGE, RANGE)
    cavity = np.clip(.75 + (old[..., 2] - .75)*PORES[key] - .5*depth, 0, 1)
    cavity *= 1 - np.maximum(LIP_ROLL[key][0]*roll, .5*corner)
    packed = np.concatenate([.5 + .5*both/RANGE, cavity[..., None]], -1)[nearest[0], nearest[1]]
    Image.fromarray((packed*255 + .5).astype(np.uint8)).save(OUT/f'{key}-skin-relief.png')
    said('creases: deepest', float(depth.max().round(2)), 'mm, share of skin with one', float((depth[painted > .5] > .03).mean().round(3)))

    height = luma(lines + pores*(1 - .55*seen)); height = height - blur(height, 1.5*mm)
    fine = np.stack([np.clip(.5 + 1.6*height, 0, 1), scalp, painted], -1)[nearest[0], nearest[1]]
    if full > size: albedo = enlarged(albedo, key, sources, head, full, hairless*(1 - scalp)*(1 - lid)*(1 - clear), 1 - shown); said(f'at {full}')
    encoded = np.where(albedo <= .0031308, albedo*12.92, 1.055*np.maximum(albedo, 1e-7)**(1/2.4) - .055)
    Image.fromarray((encoded*255 + .5).astype(np.uint8)).save(OUT/f'{key}-skin.jpg', quality=94, subsampling=0)
    Image.fromarray((fine*255 + .5).astype(np.uint8)).save(OUT/f'{key}-skin-fine.png')
    layers = {}
    if 'soot' in person:
        if not (OUT/f'{key}-skin-soot.png').exists(): shutil.copy2(FACES/f'{key}-skin-soot.png', OUT/f'{key}-skin-soot.png')
        layers['soot'] = f'{key}-skin-soot.png'            # the layer itself still comes from bake.py
    (OUT/f'{key}-skin.json').write_text(json.dumps({'size': full, 'flesh': 1, 'tilt': 1, 'colour': f'{key}-skin.jpg', 'fine': f'{key}-skin-fine.png', 'chart': f'{key}-skin.bin',
        'layers': layers, 'tone': [round(float(x), 4) for x in np.exp(base)], 'sheen': SHEEN[key], 'paintings': [s.name for s in sources], 'relief': f'{key}-skin-relief.png',
        **({'lines': f'{key}-skin-lines.png'} if (OUT/f'{key}-skin-lines.png').exists() else {})}, indent=1))      # lines: expression.py
    a, b, _ = head.point_uv_sets()
    packed = np.zeros((len(head.position), 4), np.float32); packed[:SKIN_POINTS] = np.c_[a, b]
    (OUT/f'{key}-skin.bin').write_bytes(packed.tobytes())
    said('written')


def enlarged(albedo, key, sources, head, full, allowed, unseen):
    """The map at full size: enlarged, times what each sharp painting and Epic's scan show beyond the working size."""
    size = albedo.shape[0]
    owner, weight = rasterize(head.chart, full, last=~head.pockets())
    out = grow(albedo.astype(np.float32), full)
    epic = np.asarray(Image.open(CLIP/f'film/metahuman/export/{key}/skin/hires/face_basecolor.png').convert('L').resize((full, full)), np.float32)/255 + .02
    coarse = np.asarray(Image.fromarray(epic).resize((size, size), Image.BOX))
    out *= (1 + EPIC_PORES[key]*grow(.4 + .6*unseen, full)*np.clip(2.2*(epic/grow(coarse, full) - 1), -.4, .3))[..., None]
    del epic, coarse
    for s in sources:
        if s.sharp < 1.5: continue
        colour = painting(s.name)[0]; share, before = grow(s.share*allowed, full), grow(luma(s.log), full)
        for top in range(0, full, 512):
            rows = slice(top, top + 512)
            now = luma(light(sample(colour, interpolate(owner[rows], weight[rows], head.triangles, s.places))))
            out[rows] *= np.exp(LINES[key]*np.clip(now - before[rows], -.5, .25)*share[rows]*(owner[rows] >= 0))[..., None]
        del share, before, colour
    return np.clip(out, 0, 1)


if __name__ == '__main__':
    option = lambda name, default=None: sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default
    for who in [a for a in sys.argv[1:] if a in PEOPLE]:
        if '--draw' in sys.argv: draw(who, option('--port', '4796'))
        elif '--again' in sys.argv: draw(who, option('--port', '4796'), 'try', '-try'); bake(who, again=True)
        else: bake(who, int(option('--size', 4096)))
