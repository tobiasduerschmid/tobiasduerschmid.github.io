#!/usr/bin/env python3
"""Round 7's bake: skin from a scan, identity from the paintings (film/crew-check/APPROACH.md, point 4). Only for people whose marks are listed in MARKS.

  cd tmp/stargazer-interludes/clip-5
  python3 film/crew-check/heavy.py 6 skin -- uv run -q --with scipy --with numpy --with pillow python sketches/tools/sets/complexion/skin_scan/scan.py sophia [--low 3.5] [--set try] [--debug <folder>]

Everything finer than --low (millimetres on the face, full width at half height of the filter) is Epic's scan of this person's MetaHuman
(film/metahuman/export/<key>/skin/hires/). A painting reaches the map in four ways only:
  1. broad tone: painting over the evenly toned head (own.py's Quotient: the painting's light divided out), low-passed at --low. It moves the scan's
     own broad tone only as far as the front painting, the turned one and their mirror images agree; where they do not, or none sees the skin, the scan stays.
  2. the lips' colour, low-passed likewise inside the red, and their outline: the scan's lips are stretched by up to 2 mm onto the painted border.
  3. moles and freckles: MARKS, read off the painting by eye, drawn as small soft spots. The scan person's own moles are taken out.
  4. the tone under brows and scalp hair, from the roots of the hair packets as in own.py.
Relief is Epic's normal map at full strength; cavity is Epic's three channels put through Epic's own material values. Nothing comes from painted brightness.
"""
import json, shutil, sys, time
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'skin_map'))
from geometry import Head, rasterize, interpolate, SKIN_POINTS, FACES
from sources import PEOPLE, CLIP, calibration, Groom
from bake import smoothstep, ellipse, blur, shrink, grow, luma, MM
from paint import PAINTED, dilated_mean
from own import Quotient, agreed, split

FULL, WORK, LOW = 4096, 2048, 1024
FWHM = 2.355
# Moles and freckles (the painting's own blur took a quarter of their darkness; given back when they are drawn): place in the front painting (pixels of 1254, from its top left), darkness (natural logarithm), diameter in mm.
MARKS = {'sophia': [(803.7, 618., .95, 1.25), (466.7, 559., .33, 1.1), (491.7, 567., .35, .8), (542.7, 584.7, .3, 1.1), (582.7, 600.3, .26, .9), (824., 560., .23, .8),
                    (652.7, 526.7, .3, .8), (675.7, 546.7, .22, .9), (647.7, 526.7, .15, .7), (668.7, 510.7, .15, .7), (479., 587.7, .18, .9), (527.3, 708., .2, .8),
                    (804., 578.3, .14, .8), (756.7, 588.3, .12, .8), (678.3, 601.7, .15, .8), (458.3, 556.7, .15, .8)]}
GREY, HUE = .55, 1.             # share of the agreed difference that is believed: brightness is mostly light, hue is mostly pigment
BLOTCHES = .5                   # of the scan's own mottling wider than the low-pass
SOCKET = .5                     # of the shade the paintings show round eyes and mouth: the rest is made by the player's light on her sockets
BROW = {'sophia': .28}          # how dark the skin lies under dense brow roots (natural logarithm)
BROADEST_MM = 6.                # relief wider than this is the head's own shape
FOREIGN = .17                   # a spot of the scan darker than this (natural logarithm) is another person's mole
# Epic's material (film/metahuman/export/shared/materials.json, MI_skin_unified_MH_preset_Baked): what full concavity, convexity and micro cavity do to the reflection.
CONCAVE, CONVEX, MICRO = .6, 1.2, .8
ROUGH_CONCAVE, ROUGH_CONVEX, ROUGH_MICRO = 1.1, .85, 1.35      # the same for roughness
# Which of Epic's region masks (shared/skin/Skin_Regions/Regular/T_region_face_<letter>_1.png, channel) carries which row of the material's
# "Roughness Face …" / "Specular Face …" table. Matched by shape; of B's two nose masks it is not certain which is main and which bridge (.55 and .54).
REGIONS = {'Scalp': 'A0', 'Auricular Main': 'A1', 'Auricular Inner': 'A2', 'Auricular Outer': 'A3', 'Frontal Main': 'B0', 'Frontal BetweenBrows': 'B1', 'Nasal Main': 'B3', 'Nasal Bridge': 'B2',
           'Nasal Creases': 'C0', 'Nasal Tip': 'C1', 'Nasal Nostrils': 'C2', 'Nasal Holes': 'C3', 'Oral Main': 'D0', 'Oral Corners': 'D1', 'Oral Mustache': 'D2', 'Oral Lip Lower': 'D3', 'Oral Lip Upper': 'E0',
           'Orbital Main': 'E2', 'Orbital Eyelids Lower': 'E3', 'Orbital Eyelids Upper': 'F0', 'Orbital Eyelids Edge': 'F1', 'Orbital Carenculas': 'F2', 'Orbital Crowsfeet': 'F3', 'Orbital Eyebags': 'G0',
           'Orbital Brows': 'G1', 'Temporal Main': 'G2', 'Temporal Beard': 'G3', 'Temporal Temples': 'H0', 'Temporal Chin': 'H1', 'Temporal Cheeks': 'H2'}


def linear(picture):
    a = np.asarray(picture.convert('RGB'), np.float32)/255
    return np.where(a <= .04045, a/12.92, ((a + .055)/1.055)**2.4)


def masked(x, weight, sigma):
    """Mean of x where weight lies, continued outward ever more smoothly."""
    return dilated_mean(x, weight, [sigma, 2*sigma, 5*sigma, 12*sigma])[0]


def foreign_spots(scan, skin, mm):
    """The scan's own moles: small places clearly darker than the skin around, with a soft border."""
    level = luma(scan); around = nd.median_filter(level[::4, ::4], int(3.*mm/4) | 1); around = grow(around, level.shape[0])
    dark = around - nd.gaussian_filter(level, .12*mm)
    core, count = nd.label((dark > FOREIGN) & (skin > .9)); take = np.zeros(level.shape, bool); number = 0
    for n, where in enumerate(nd.find_objects(core), 1):
        height, width = (s.stop - s.start for s in where)
        # A fold or an edge is long; a mole is not.
        if max(height, width) > 3.2*mm or max(height, width) > 3.5*max(4, min(height, width)): continue
        take[where] |= core[where] == n; number += 1
    return smoothstep(blur(nd.binary_dilation(take, iterations=int(.35*mm)).astype(np.float32), .12*mm), .15, .6), number


def onto_painted_lips(scan_red, painted_red, mm):
    """Where to read the scan so that its lips end at the painted border: (rows, columns) offsets, nothing at the slit, fading out within 5 mm of the red."""
    size = painted_red.shape[0]; rows, cols = np.mgrid[0:size, 0:size].astype(np.float32); ends = []
    for red in (scan_red, painted_red):
        inside = red > .5; across = np.nonzero(inside.any(0))[0]; left, right = across[0], across[-1]
        top = np.array([np.nonzero(inside[:, c])[0][0] if inside[:, c].any() else np.nan for c in range(left, right + 1)], np.float32)
        low = np.array([np.nonzero(inside[:, c])[0][-1] if inside[:, c].any() else np.nan for c in range(left, right + 1)], np.float32)
        t = np.linspace(0, 1, len(top)); ok = np.isfinite(top)
        even = np.linspace(0, 1, 400); ends.append((left, right, *(nd.gaussian_filter1d(np.interp(even, t[ok], v[ok]), 6) for v in (top, low))))
    (sl, sr, stop, slow), (pl, pr, ptop, plow) = ends
    t = np.clip((cols - pl)/(pr - pl), 0, 1); even = np.linspace(0, 1, 400); at = lambda v: np.interp(t, even, v)
    up_p, low_p, up_s, low_s = at(ptop), at(plow), at(stop), at(slow); middle = .5*(up_p + low_p)
    near = np.where(rows < middle, np.clip((middle - rows)/np.maximum(middle - up_p, 2), 0, 1), np.clip((rows - middle)/np.maximum(low_p - middle, 2), 0, 1))
    beyond = np.maximum(np.maximum(up_p - rows, rows - low_p), 0)/mm; aside = np.maximum(np.maximum(pl - cols, cols - pr), 0)/mm
    fade = 1 - smoothstep(np.hypot(beyond, aside), 0, 5.)
    dr = np.where(rows < middle, up_s - up_p, low_s - low_p)*near*fade
    dc = ((sl - pl)*(1 - t) + (sr - pr)*t)*fade
    limit = 2.2*mm
    return blur(np.clip(dr, -limit, limit).astype(np.float32), .5*mm), blur(np.clip(dc, -limit, limit).astype(np.float32), .5*mm)


def moved(picture, dr, dc):
    """The scan read at shifted places (cubic, only where something moves)."""
    out = picture.copy(); there = np.nonzero((np.abs(dr) > .05) | (np.abs(dc) > .05))
    if not len(there[0]): return out
    box = tuple(slice(max(int(a.min()) - 8, 0), min(int(a.max()) + 9, picture.shape[0])) for a in there)
    rows, cols = np.mgrid[box]; where = np.stack([rows + dr[box], cols + dc[box]])
    out[box] = np.stack([nd.map_coordinates(picture[..., c], where, order=3, mode='nearest') for c in range(picture.shape[-1])], -1); return out


def surface(cavity, dr, dc):
    """Epic's own roughness and specular level of every place at 2048: the material's value for the region times what the scanned cavity does to it."""
    shared = CLIP/'film/metahuman/export/shared'; table = json.loads((shared/'materials.json').read_text())['MI_skin_unified_MH_preset']['scalar']
    total = np.full((WORK, WORK), 1e-3, np.float32); rough = total*table['Roughness Base']; gloss = total*table['Specular Base']; letter, picture = None, None
    for name, where in REGIONS.items():
        if where[0] != letter: letter = where[0]; picture = np.stack([np.asarray(c.resize((WORK, WORK), Image.BOX), np.float32)/255 for c in Image.open(shared/f'skin/Skin_Regions/Regular/T_region_face_{letter}_1.png').split()], -1)      # each channel alone: alpha is a mask of its own, not opacity
        mask = picture[..., int(where[1])]; total += mask; rough += mask*table['Roughness Face ' + name]; gloss += mask*table['Specular Face ' + name]
    # Outside every mask (the neck) the body's rows.
    rest = np.clip(1 - total, 0, 1); total += rest; rough += rest*table['Roughness Body Neck Main']; gloss += rest*table['Specular Body Neck Main']
    both = np.stack([rough/total, gloss/total], -1); both = moved(both.astype(np.float32), shrink(dr, 2)/2, shrink(dc, 2)/2)
    c = shrink(cavity, 2); factor = lambda a, b, m: (1 + (a - 1)*c[..., 0])*(1 + (b - 1)*c[..., 1])*(1 + (m - 1)*c[..., 2])
    return np.stack([both[..., 0]*factor(ROUGH_CONCAVE, ROUGH_CONVEX, ROUGH_MICRO), both[..., 1]*factor(CONCAVE, CONVEX, MICRO), np.zeros((WORK, WORK), np.float32)], -1).clip(0, 1)


def bake(key, low_mm=3.5, name='try', debug=None):
    began = time.time(); said = lambda *words: print(f'[{key} {time.time() - began:4.0f}s]', *words, flush=True)
    folder = CLIP/f'film/metahuman/export/{key}/skin/hires'; out = FACES/f'skin-{name}'; out.mkdir(exist_ok=True)
    head, groom, cal = Head(key), Groom(key), calibration(key)
    size = WORK; mm, lmm, fmm = MM*size, MM*LOW, MM*FULL; by = size//LOW; points = slice(0, SKIN_POINTS)
    sigma = low_mm/FWHM                                                      # of the low-pass, in mm
    pockets = head.pockets(); grid = rasterize(head.chart, size, last=~pockets)
    covered = grid[0] >= 0; pocket = covered & pockets[grid[0].clip(0)]; on_skin = (covered & ~pocket).astype(np.float32)
    per_point = lambda values: interpolate(*grid, head.triangles, values)
    row, col = np.mgrid[0:size, 0:size].astype(np.float32)/size

    # What the roots of the hair say about the skin under it, as in own.py.
    place = shrink(per_point(head.position[points]), by, covered.astype(np.float32))[0]
    low_covered = shrink(on_skin, by) > .5; tree = cKDTree(place[low_covered]); low_rows, low_cols = np.nonzero(low_covered)
    def grows_at(roots, reach_mm, within=.008):
        distance, nearest = tree.query(roots); on = distance < within; field = np.zeros((LOW, LOW), np.float32)
        np.add.at(field, (low_rows[nearest[on]], low_cols[nearest[on]]), 1); return blur(field, reach_mm*lmm)
    brow_roots = np.concatenate([s[:, 0] for n, s, on in groom.strands() if on and n == 'Brows'])
    brows = grows_at(brow_roots, 1.1); brows = grow(np.clip(brows/np.percentile(brows[brows > .02*brows.max()], 85), 0, 1.), size)
    sys.path.insert(0, str(CLIP/'sketches/tools/sets/likeness')); import form
    red = form.red_of_lips(key); red = head.features[:, 2] if red is None else red; red = per_point(red[points, None])[..., 0]
    lips = smoothstep(red, .15, .6)
    ring = np.zeros(len(head.position)); ring[np.unique(np.concatenate([np.asarray(r).ravel() for r in head.meta['rings'][:2]]))] = 1; ring = per_point(ring[points, None])[..., 0]
    near_lid = smoothstep(blur(ring, 2.*mm), .03, .15)

    # ---- the scan
    scan = np.log(linear(Image.open(folder/'face_basecolor.png')) + .004)                     # 4096, natural logarithm of reflected light
    few = shrink(scan, 2)
    holes = smoothstep(blur((luma(few) < -3.2).astype(np.float32), .6*mm), .02, .3)            # nostrils, baked black
    slit = smoothstep(-per_point(head.features[points, 3:4])[..., 0], .1, .5)*(row > .5)     # inside of the lips
    # How red a place of the scan is between its skin and its lips, before anything is moved.
    # Blood against melanin: brown shade (the dip above the lips) is red too, but short of blue.
    ratio = few[..., 0] - 2*few[..., 1] + few[..., 2]; round_mouth = (np.abs(col - .5) < .115) & (np.abs(row - .588) < .06)
    wide = (np.abs(col - .5) < .16) & (np.abs(row - .588) < .10) & ~round_mouth
    core = (np.abs(col - .5) < .05) & (np.abs(row - .567) < .008) | (np.abs(col - .5) < .05) & (np.abs(row - .612) < .006)
    side, middle = np.median(ratio[wide & (on_skin > 0)]), np.median(ratio[core])
    scan_red = np.clip((blur(ratio, .2*mm) - side)/(middle - side), 0, 1.)*round_mouth; labels, _ = nd.label(scan_red > .5)
    sizes = np.bincount(labels.ravel()); sizes[0] = 0; scan_red = nd.binary_fill_holes(nd.binary_closing(np.isin(labels, np.nonzero(sizes > .15*sizes.max())[0]), iterations=int(1.5*mm)))
    said('scan red over green: skin', round(float(side), 2), 'lips', round(float(middle), 2))
    painted_red = nd.binary_fill_holes(np.pad(((red > .35) | (slit > .3)) & round_mouth, 1))[1:-1, 1:-1]
    dr, dc = onto_painted_lips(scan_red.astype(np.float32), painted_red.astype(np.float32), mm)
    if debug: Image.fromarray((np.stack([scan_red*200., painted_red*200., scan_red*0.], -1)).astype(np.uint8)[int(.5*size):int(.68*size), int(.38*size):int(.62*size)]).save(Path(debug)/'lips-scan-red-painted-green.png')
    said('lips moved by at most', round(float(np.abs(dr).max()/mm), 2), 'mm up or down,', round(float(np.abs(dc).max()/mm), 2), 'mm aside')
    big = lambda v: grow(v, FULL)*2.
    dr, dc = big(dr), big(dc); scan = moved(scan, dr, dc); few = shrink(scan, 2)

    bare = on_skin*(1 - np.maximum.reduce([smoothstep(blur(lips, .8*mm), .02, .2), holes, np.minimum(near_lid*smoothstep(blur(ring, .8*mm), .1, .3), 1), slit]))
    # The dents beside the wings of the nose and the dip above the lips are shade, not moles.
    spotty = bare*(1 - ellipse(size, .5, .505, .085, .05, .15))*(1 - smoothstep(blur(lips, 2.*mm), .01, .05)); spots, number = foreign_spots(scan, grow(spotty, FULL), fmm); said(number, 'moles of the scan taken out')
    # A cleared spot takes the broad tone round it and the pores of the skin six millimetres beside it.
    if number:
        clear = 1 - spots; broad = blur(scan*clear[..., None], .8*fmm)/np.maximum(blur(clear, .8*fmm), 1e-3)[..., None]
        beside = np.roll(scan, int(6*fmm), 1) - blur(np.roll(scan, int(6*fmm), 1), .8*fmm)
        scan = scan*clear[..., None] + (broad + np.clip(beside, -.1, .1))*spots[..., None]; del broad, beside, clear
        few = shrink(scan, 2)
    of = lambda x, w, s=sigma: grow(masked(*(lambda v, k: (v, k))(*shrink(x, by, w + 1e-7)), s*lmm).astype(np.float32), size)
    s_skin = of(few, bare)
    red_part = lips*(1 - slit); s_lip = of(few, np.maximum(red_part - .5, 0)*2)
    # The soft uneven border of the red, from the scan itself.
    step = np.array([1., -2., 1.], np.float32); at_lip, at_skin = s_lip@step, s_skin@step; border = smoothstep((few@step - at_skin)/np.maximum(at_lip - at_skin, .2), .12, .8)
    allowed = smoothstep(blur(np.maximum(lips, painted_red), 1.*mm), .02, .35)
    whole = smoothstep(blur(painted_red.astype(np.float32), .9*mm), .75, .98)
    border = blur(border, .1*mm)*allowed; border = border*(1 - whole) + whole
    if debug: Image.fromarray((border*255).astype(np.uint8)[int(.5*size):int(.68*size), int(.38*size):int(.62*size)]).save(Path(debug)/'lip-border.png')

    # ---- the paintings
    sources = [Quotient(head, key, spec, grid, size) for spec in PAINTED[key][:2]]
    skin = bare*(1 - np.maximum(smoothstep(brows, .08, .3), near_lid))
    on_face = (row > .2) & (row < .72); inner_face = np.zeros((size, size), bool); inner_face[int(.36*size):int(.56*size), int(.3*size):int(.7*size)] = True
    even = np.asarray(Image.open(FACES/f'skin-flat/{key}-skin.jpg').convert('RGB'), np.float32)[8, 8]/255; even = np.log(((even + .055)/1.055)**2.4)
    levels = []
    for s in sources:
        inner, all_of_it = (np.median(s.ratio[where & (s.broad*skin > .5)], 0) for where in (inner_face, on_face)); levels.append(all_of_it + (inner - all_of_it)@np.array([.2126, .7152, .0722]))
        s.ratio = s.ratio - levels[-1]
    base = even + levels[0]
    seen = (sources[0].broad*skin > .5) & on_face; usual = np.median(few[seen], 0); prior = shrink(s_skin - usual, by)
    # Clear skin is part of who she is: of the scan's blotches between --low and about 15 mm half stays, except on the nose, where blood is everybody's.
    calm = blur(shrink(on_skin, by), 5*lmm); wide_prior = blur(prior*shrink(on_skin, by)[..., None], 5*lmm)/np.maximum(calm, .05)[..., None]
    nose = ellipse(LOW, .5, .48, .06, .07, .5)[..., None]; prior = wide_prior + (prior - wide_prior)*(BLOTCHES + (1 - BLOTCHES)*nose)
    said('tone of the paintings', np.exp(base).round(3), 'of the scan', np.exp(usual).round(3))
    values, weights, facing, bright = [], [], [], []
    for s, trust in zip(sources, (1., .8)):
        # The outer cheek carries the painting's rim lamps: brightness counts only where the skin faces the painter.
        part, weight = shrink(s.ratio, by, s.broad*skin + 1e-7); facing.append(shrink(s.broad*skin*smoothstep(s.cosine, .6, .88), by)); value = masked(part, weight, sigma*lmm)
        known = np.clip(blur(weight, max(sigma, 1.5)*lmm)*1.2, 0, 1)
        for flip, share in ((slice(None), 1.), (slice(None, None, -1), .8)): values.append((value - prior[:, ::1] if share == 1. else value[:, flip] - prior)); weights.append(known[:, flip]*trust*share); bright.append((known*np.clip(blur(facing[-1], 3*lmm)*1.2, 0, 1))[:, flip]*trust*share)
    grey, _ = agreed([split(v)[0] for v in values], bright, 1.2)
    # Hue: the turned painting stands in an orange lamp, so it only helps where the front one is blind.
    hue, total = agreed([split(v)[1] for v in values], [w if n < 2 else w*(1 - .85*np.clip(weights[0] + weights[1], 0, 1)) for n, w in enumerate(weights)], .25)
    # On the lids themselves lashes, liner and three lamps mix in the paintings: the scan keeps most of its own colour. The bags and sockets around
    # them, and the olive ring round the mouth, are the scanned person's own: `theirs`, treated below.
    lids = blur(ring, 2.5*mm); lids = shrink(smoothstep(lids/lids.max(), .2, .7), by)[..., None]
    change = (GREY*np.clip(grey, -.6, .3) + HUE*np.clip(hue, -.3, .3))*(1 - .75*lids)
    # Shade and blood round eyes and mouth differ most between people, and in the scan they carry baked shade of its shut lids and lashes. There the
    # paintings' mean counts unshrunk, and little of the scan's broad tone stays where no painting sees the skin.
    theirs = np.maximum(ellipse(LOW, .371, .383, .08, .042, .8), .6*ellipse(LOW, .5, .59, .095, .062, .5)).astype(np.float32)[..., None]
    know = sum(weights); painted = sum(v*w[..., None] for v, w in zip(values, weights))/np.maximum(know, 1e-4)[..., None]
    share = smoothstep(know, .05, .5)[..., None]; shade, blood = split(painted + prior)      # what the paintings show there, without the scan's own
    hers = (SOCKET*np.clip(shade, -.6, .3) + np.clip(blood, -.3, .3) - prior)*share - .6*prior*(1 - share)
    change = change*(1 - theirs) + hers*theirs
    # The neck lies in the jaw's shade in every painting: it gives its hue, one for the whole neck.
    neck, neck_w = shrink(sources[0].ratio, by, sources[0].neck*on_skin + 1e-7); below = smoothstep(head.position[16958, 1] - place[..., 1], -.004, .02)*low_covered
    neck_hue = split(np.average((neck - prior).reshape(-1, 3), axis=0, weights=neck_w.ravel()))[1]
    change = change + np.clip(neck_hue, -.25, .25)*(blur(below.astype(np.float32), 5*lmm)*(1 - smoothstep(total, .1, .6)))[..., None]
    change = blur(change, sigma*lmm)
    said('on the lids: change', change[lids[..., 0] > .9].mean(0).round(3), 'elsewhere', change[(lids[..., 0] < .1) & (total > .5)].mean(0).round(3), 'scan', prior[lids[..., 0] > .9].mean(0).round(3))
    said('believed change: brightness', np.percentile((change@np.array([.2126, .7152, .0722]))[total > .3], [2, 50, 98]).round(2), 'neck hue', neck_hue.round(2))
    tone = base + grow((prior + change).astype(np.float32), size)
    ground, there = shrink(per_point(np.c_[head.base[points], head.position[points, 1:2]]), by, covered.astype(np.float32))
    ground = ground[tuple(nd.distance_transform_edt(there <= .01, return_distances=False, return_indices=True))]
    to_body = grow(smoothstep(head.position[16958, 1] - ground[..., 3], .06, .125).astype(np.float32), size)[..., None]
    tone = tone*(1 - to_body) + grow(np.log(ground[..., :3] + 2e-3).astype(np.float32), size)*to_body

    # Lips: colour from both paintings and their mirror images, inside the red, never finer than the low-pass.
    grey_v, grey_w, hue_v, hue_w = [], [], [], []
    for s, trust in zip(sources, (1., .5)):
        g, h = split(s.ratio); seen_w = np.clip(s.fine + .3*(s.broad > .1), 0, 1)*np.maximum(lips - .6, 0)/.4*(1 - slit); unlit = seen_w
        for half in (row < .588, row >= .588):      # wet lights are light: bent over in brightness, and their pale hue is left out
            median = np.median(g[..., 0][half & (seen_w > .5)]); unlit = np.where(half, unlit*(1 - smoothstep(g[..., 0], median, median + .25)), unlit)
        g = np.where(g > -.2, -.2 + .1*np.tanh((g + .2)/.1), g)
        for v, w, into, weight_of in ((g, seen_w, grey_v, grey_w), (h, unlit, hue_v, hue_w)):
            part, weight = shrink(v, by, w + 1e-7)
            for flip in (slice(None), slice(None, None, -1)): into.append(part[:, flip]); weight_of.append(weight[:, flip]*trust)
    mix = lambda v, w: masked(sum(a*b[..., None] for a, b in zip(v, w))/np.maximum(sum(w), 1e-6)[..., None], sum(w), sigma*lmm)
    lip = grow((mix(grey_v, grey_w) + mix(hue_v, hue_w)).astype(np.float32), size)
    # Each lip has one colour; of the painted differences inside it (mostly the light on a round lip) a third is believed.
    upper, lower = (np.median(lip[(red_part > .8) & part], 0) for part in (row < .588, row >= .588)); usual_lip = upper + (lower - upper)*smoothstep(row, .578, .598)[..., None]
    lip = usual_lip + .33*(lip - usual_lip); said('upper', upper.round(2), 'lower', lower.round(2)); said('lips over the face', np.median(lip[red_part > .8], 0).round(2))
    lip_tone = base + lip
    target = tone*(1 - border[..., None]) + lip_tone*border[..., None]
    # In the same places the scan gives only what is finer than 1.2 mm: its lines and pores, not its shade. The lids' wet edge keeps the scan's pink.
    skin_only = np.maximum(on_skin*(1 - np.maximum(smoothstep(blur(lips, .3*mm), .1, .5), holes)), 1e-4)
    near = blur(few*skin_only[..., None], 1.2/FWHM*mm)/np.maximum(blur(skin_only, 1.2/FWHM*mm), 1e-4)[..., None]
    fine_share = grow(theirs[..., 0], size)*(1 - .6*smoothstep(blur(ring, .6*mm), .1, .35))*smoothstep(blur(skin_only, 1.2/FWHM*mm), .3, .8)*(1 - slit)
    s_skin = s_skin*(1 - fine_share[..., None]) + near*fine_share[..., None]
    source = s_skin*(1 - border[..., None]) + s_lip*border[..., None]

    # ---- together, at the scan's own size
    change = grow((target - source).astype(np.float32), FULL)
    # Where the painted red reaches past the scan's, the scan's skin there must not show through as a pale fleck.
    forced = grow((blur(whole, .3*mm)*lips*smoothstep((at_lip - few@step)/np.maximum(at_lip - at_skin, .2), .3, .7)).astype(np.float32), FULL)[..., None]
    rest = scan - grow(source.astype(np.float32), FULL); albedo = grow(target.astype(np.float32), FULL) + rest*(1 - forced) + (rest - blur(rest, .35*fmm))*forced; del change, rest, forced
    # Marks of the person.
    there = per_point(head.position[points]); front = sources[0]; stamp = np.zeros((FULL, FULL), np.float32); rng = np.random.default_rng(7)
    for x, y, dark, across in MARKS[key]:
        away = np.where((front.fine > .3) & (on_skin > 0), np.hypot(front.where[..., 0] - x/1254, front.where[..., 1] - 1 + y/1254), 9.); r, c = np.unravel_index(away.argmin(), away.shape)
        if away[r, c] > .003: said('mark not on the skin', x, y); continue
        reach = int(4*mm); box = (slice(r - reach, r + reach), slice(c - reach, c + reach)); far = grow((np.linalg.norm(there[box] - there[r, c], axis=-1)*1000).astype(np.float32), 4*reach)
        # No spot of skin is a circle: its border wanders by a sixth.
        noise = nd.gaussian_filter(rng.normal(size=far.shape), .22*across*fmm); far = far*(1 + .16*noise/noise.std())*(1 if dark > .6 else 1.2)
        spot = (1.35 if dark > .6 else 1.1)*dark*(1 - smoothstep(far, .22*across, .72*across)); where = (slice(2*(r - reach), 2*(r + reach)), slice(2*(c - reach), 2*(c + reach))); stamp[where] = np.maximum(stamp[where], spot)
    albedo -= stamp[..., None]*np.where(stamp[..., None] > .5, np.array([.7, 1.15, 1.35], np.float32), np.array([.55, 1.15, 1.2], np.float32))      # melanin takes blue most, red least; a freckle is redder
    # Under brows and scalp hair the skin lies in the shade of roots.
    albedo -= grow((BROW[key]*blur(brows, .3*mm)*(1 - lips)).astype(np.float32), FULL)[..., None]*np.array([.85, 1., 1.05], np.float32)
    roots = np.concatenate([s[:, 0] for n, s, on in groom.strands(thin=False) if not on]); density = grows_at(roots, 4.); reference = np.percentile(density[density > 0], 70)
    reach = int(round(7*lmm)); disc = np.hypot(*np.mgrid[-reach:reach + 1, -reach:reach + 1]) <= reach
    solid = nd.binary_fill_holes(nd.binary_closing(np.pad(density/reference > .3, reach), disc))[reach:-reach, reach:-reach] & low_covered
    free = np.maximum.reduce([shrink(s.fine, by) for s in sources] + [shrink(near_lid, by)]); free = np.maximum(free, free[:, ::-1])
    scalp = grow(blur(np.maximum(solid, smoothstep(density/reference, .2, .7)).astype(np.float32)*(1 - smoothstep(free, .1, .6)), 1.6*lmm), size)*covered
    at_cut = 1 - smoothstep(nd.distance_transform_edt(covered & ~pocket)/mm, 2, 14); scalp = (scalp*(1 - at_cut) + .5*(scalp + scalp[:, ::-1])*at_cut).astype(np.float32)
    shade = np.array(PEOPLE[key]['scalp'], np.float32); greyed = .1 + .5*(1 - shade.mean())
    tint = smoothstep(blur(scalp, 3*mm)/np.maximum(blur(on_skin, 3*mm), .05), .6, 1.)*scalp
    albedo = np.exp(albedo); hair = grow(tint.astype(np.float32), FULL)[..., None]
    albedo = albedo*(1 - hair) + ((1 - greyed)*albedo + greyed*luma(albedo)[..., None])*shade*hair; del hair
    pocket_full = np.kron(pocket, np.ones((2, 2), bool)); row_full = np.kron(row > .075, np.ones((2, 2), bool))
    albedo[pocket_full] = cal['dermal']*np.array([.62, .3, .3]); albedo[pocket_full & row_full] = np.exp(base)*np.array([1., .86, .88])
    nearest = nd.distance_transform_edt(~covered, return_distances=False, return_indices=True); outside = np.nonzero(np.kron(~covered, np.ones((2, 2), bool)))
    albedo[outside] = albedo[nearest[0][outside[0]//2, outside[1]//2]*2, nearest[1][outside[0]//2, outside[1]//2]*2]
    if not np.isfinite(albedo).all(): raise ValueError('the map has holes; nothing written')
    said('clipped', float((albedo > 1).mean()))
    encoded = np.clip(albedo, 0, 1); encoded = np.where(encoded <= .0031308, encoded*12.92, 1.055*np.maximum(encoded, 1e-7)**(1/2.4) - .055)
    Image.fromarray((encoded*255 + .5).astype(np.uint8)).save(out/f'{key}-skin.jpg', quality=96, subsampling=0); del encoded, albedo, scan

    # ---- relief and reflection
    normal = np.asarray(Image.open(folder/'face_normal.png').convert('RGB'), np.float32)/127.5 - 1
    tilt = np.stack([normal[..., 0], -normal[..., 1]], -1); del normal                # Epic's green points down the picture
    few = shrink(tilt, 4); tilt -= grow(blur(few, BROADEST_MM*MM*1024/FWHM*2), FULL); tilt = moved(tilt, dr, dc)
    cavity = moved(np.asarray(Image.open(folder/'face_cavity.png').convert('RGB'), np.float32)/255, dr, dc).clip(0, 1)
    gleam = (1 + (CONCAVE - 1)*cavity[..., 0])*(1 + (CONVEX - 1)*cavity[..., 1])*(1 + (MICRO - 1)*cavity[..., 2])      # Epic's factor on the specular level
    Image.fromarray((surface(cavity, dr, dc)*255 + .5).astype(np.uint8)).save(out/f'{key}-skin-surface.png')      # for the shading that is still to come; nothing reads it yet
    packed = np.concatenate([np.clip(.5 + tilt, 0, 1), np.clip(.75*np.sqrt(gleam), 0, 1)[..., None]], -1)       # the shader squares blue/.75
    said('tilt spread', float(tilt.std().round(3)), 'clipped', float((np.abs(tilt) > .5).mean()), 'reflection', np.percentile(gleam, [2, 50, 98]).round(2))
    Image.fromarray((packed*255 + .5).astype(np.uint8)).save(out/f'{key}-skin-relief.png'); del packed, tilt, gleam, cavity
    fine = np.stack([np.full((size, size), .5, np.float32), scalp, on_skin], -1)[nearest[0], nearest[1]]
    Image.fromarray((fine*255 + .5).astype(np.uint8)).save(out/f'{key}-skin-fine.png')          # red is level: no height from painted brightness
    files = json.loads((FACES/f'{key}-skin.json').read_text())
    for kept in ('chart', 'lines'): shutil.copy2(FACES/files[kept], out/files[kept])
    files.update(size=FULL, tilt=1, tone=[round(float(x), 4) for x in np.exp(base)], paintings=[s.name for s in sources], scan='film/metahuman/export/%s/skin/hires' % key, lowpass_mm=low_mm)
    (out/f'{key}-skin.json').write_text(json.dumps(files, indent=1)); said('written', out)


if __name__ == '__main__':
    option = lambda n, d=None: sys.argv[sys.argv.index(n) + 1] if n in sys.argv else d
    for who in [a for a in sys.argv[1:] if a in MARKS]: bake(who, float(option('--low', 3.5)), option('--set', 'try'), option('--debug'))
