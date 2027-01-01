#!/usr/bin/env python3
"""Round 4's bake: each face is its paintings' own pixels, laid over Epic's scanned skin for this person. Follows bake.py's file format.

  cd tmp/stargazer-interludes/clip-5
  python3 film/crew-check/heavy.py 8 skin -- uv run -q --with scipy --with numpy --with pillow python sketches/tools/sets/complexion/skin_map/paint.py captain [--size 4096] [--plain] [--debug folder]

It writes into faces/skin-try/ (seen with `&skin=try`; install.py installs). How it works:
  1. Which pixels are bare skin is drawn by eye, once per painting (regions.py). Nothing is guessed from colour or from the groom.
  2. A painting is carried into the chart, its fitted light divided out, and split into three bands that add up to it exactly:
       tone   wider than TONE_MM, worked out without hair and lips, continued smoothly into everything unseen
       form   between PORE_MM and the tone: folds, sockets, blood, spots, lips, brows, beard
       pores  finer than that
     Only the smooth tone is ever altered (light taken out, halves of the face made alike), so no halo can form round a feature.
  3. The front painting gives tone and form wherever it sees the skin; the turned one where the front is blind. Pores come from
     whichever resolves the place best, nearly alone.
  4. Where no painting shows skin lies Epic's scanned base colour for this person (4096): its pores everywhere, its form at the ears.
  5. Brows and beard keep a share of the painted hair under the fibres; the scalp's tone ends where a painting shows bare skin.
  6. likeness_match.py measures what the head still lacks against its painting in the player's own picture; that field is multiplied in.
"""
import json, sys, time
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import Head, View, rasterize, interpolate, camera, SKIN_POINTS
from sources import PEOPLE, CLIP, painting, placement, undeveloped, calibration, stops, Groom
from regions import drawn
from bake import smoothstep, ellipse, blur, shrink, grow, sample, luma, LUMA, MM, KEEP, MATCH, OUT

WORK = 2048
TONE_MM, PORE_MM = 9., 1.
# file, camera, how finely it resolves the face, and whether its key is hard (then its brightness level and its hue are not the person's)
PAINTED = {
    'sophia': [('clean/sophia-front-clean.png', 'front', 1., False), ('clean/sophia-three-quarter-clean.png', 'turn', 1., True), ('sophia-turn.png', 'turn', 2.3, True)],
    'mara': [('clean/mara-front-clean.png', 'front', 1., False), ('clean/mara-three-quarter-clean.png', 'turn', 1., True), ('mara-turn.png', 'turn', 2.3, True)],
    'malik': [('pilot-master.png', 'front', 1., False), ('malik-turn.png', 'turn', 2.3, True)],
    'captain': [('captain-master.png', 'front', 1., False), ('captain-turn.png', 'turn', 2.3, True)],
}
SHADE_KEPT = .75        # of the broad shade both halves of the face share
GLOW_MOST = .10         # how much lighter (natural logarithm) than the person's tone the broad tone may be
# Of the painted brow under the brow fibres: the painted brow is the person's; the sparser the fibres, the more of it stays.
BROW_PAINT = {'sophia': .85, 'mara': .6, 'malik': .5, 'captain': .45}
BEARD_PAINT = .7        # the same under beard and moustache
SHINE = .16             # painted highlights narrower than the tone are light: they are bent over at this height (natural logarithm)
EPIC_PORES = .8
FOREHEAD_CALM, CHEEK_CALM = 1., .5       # how much of the shade between 3 mm and the tone is taken out of bare skin
# Filtering, the lens's softness and the light passing under the skin take contrast from pores and lines on their way to the screen; the
# map gives them this much more than painted (measured: cuts.py, 'new/painting'). Epic's normal map on top: as strong as this.
LINES = {'sophia': .9, 'mara': 1.35, 'malik': 1.4, 'captain': 1.4}
RELIEF = {'sophia': .4, 'mara': .7, 'malik': .9, 'captain': 1.}
COLD_FROM = .16


def dilated_mean(field, weight, reaches):
    """Mean of `field` where `weight` lies, continued outward ever more smoothly. Returns it and where it is measured directly."""
    out, have = np.zeros_like(field), np.zeros(weight.shape, np.float32)
    first = None
    for reach in reaches:
        near = blur(weight, reach)
        value = blur(field*weight[..., None], reach)/np.maximum(near, 1e-6)[..., None]
        if first is None: first = near
        share = (1 - have)*smoothstep(near, .02, .3)
        out += value*share[..., None]; have += share
    rest = np.average(field.reshape(-1, field.shape[-1]), axis=0, weights=weight.ravel() + 1e-9)
    return out + (1 - have)[..., None]*rest, first


class Painted:
    """One painting carried into the chart: logarithm of the skin's own colour, and where it shows bare skin and how well."""

    def __init__(self, head, cal, spec, grid, size):
        self.name, view_name, self.sharp, self.hard = spec
        points = slice(0, SKIN_POINTS)
        uv, trust, position = placement(head, view_name)
        normals = head.normals_of(position)
        P, _ = camera(position[points], uv[points], trust[points])
        view = View(P, position[points], head.triangles)
        cosine = view.cosine(position[points], normals[points])
        behind = view.behind(position[points])
        fields = interpolate(*grid, head.triangles, np.c_[uv[points], behind < .003, cosine])
        where = fields[..., :2]; self.places = uv[points]
        # The edge of what the camera sees at all is where a small error of the camera lands on the wrong skin.
        outside = grid[0] < 0
        visible = np.maximum((fields[..., 2] > .5).astype(np.float32), outside)
        edge = 4. if self.hard else 1.
        solid = smoothstep(blur(nd.minimum_filter(visible, 2*int(round(edge*MM*size)) + 1), 1.*MM*size), .3, 1.)
        colour, _ = painting(self.name)
        screen = sample(colour, where); del colour
        normal = interpolate(*grid, head.triangles, normals[points])
        normal /= np.maximum(np.linalg.norm(normal, axis=-1, keepdims=True), 1e-6)
        light = np.clip(stops(normal, cal[view_name].astype(np.float32)), -.97, .84)
        local = interpolate(*grid, head.triangles, head.light_correction[points])
        self.gain = (np.exp2(-.78*light + local)*cal['white']).astype(np.float32)
        self.log = np.log(undeveloped(np.clip(screen, .004, .902)).astype(np.float32)*self.gain + 2e-3)
        self.cosine = np.clip(fields[..., 3], 0, 1)
        # Toward the sides of the face the front painting shows its two rim lamps on the skin (gold and teal). Nose and mouth, in the
        # middle of the chart, are not reached by them, and their undersides are seen at a slant.
        chart_u = np.broadcast_to(np.arange(size, dtype=np.float32)/size, outside.shape)
        lateral = smoothstep(np.abs(chart_u - .5), .09, .13)
        slant = smoothstep(self.cosine, .55, .82) if self.hard else smoothstep(self.cosine, .25, .5)*(1 - lateral) + smoothstep(self.cosine, .42, .66)*lateral
        reach = solid*slant*~outside
        face, neck = sample(drawn(self.name, 'face'), where), sample(drawn(self.name, 'neck'), where)
        self.face, self.neck, self.comb = face*reach, neck*reach, sample(drawn(self.name, 'comb'), where)


def bake(key, full=4096, debug=None):
    size = min(full, WORK); small = 4; low = size//small
    began = time.time()
    said = lambda *words: print(f'[{key} {time.time() - began:4.0f}s]', *words, flush=True)
    mm = MM*size                       # texels per millimetre of cheek
    person, cal, groom, head = PEOPLE[key], calibration(key), Groom(key), Head(key)
    pockets = head.pockets(); points = slice(0, SKIN_POINTS)
    grid = rasterize(head.chart, size, last=~pockets)
    covered = grid[0] >= 0; pocket = covered & pockets[grid[0].clip(0)]
    row, col = np.mgrid[0:size, 0:size].astype(np.float32)/size
    per_point = lambda values: interpolate(*grid, head.triangles, values)
    place = shrink(per_point(head.position[points]), small, covered.astype(np.float32))[0]
    low_covered = shrink((covered & ~pocket).astype(np.float32), small) > .5
    tree = cKDTree(place[low_covered]); low_rows, low_cols = np.nonzero(low_covered)

    def grows_at(roots, reach_mm, within=.008):
        distance, nearest = tree.query(roots); on = distance < within
        field = np.zeros((low, low), np.float32)
        np.add.at(field, (low_rows[nearest[on]], low_cols[nearest[on]]), 1)
        return blur(field, reach_mm*MM*low), (low_rows[nearest[on]], low_cols[nearest[on]])

    def zone(names, reach_mm, leave=()):
        roots = [s[:, 0] for name, s, on_skin in groom.strands() if on_skin and (name in names if names else name not in leave)]
        if not roots: return np.zeros((size, size), np.float32)
        field = grows_at(np.concatenate(roots), reach_mm)[0]
        return grow(smoothstep(field/max(np.percentile(field[field > 0], 60), 1e-9), .1, .5), size)

    lips = smoothstep(per_point(head.features[points, 2:3])[..., 0], .15, .6)
    brows = zone(('Brows',), 1.6)*(1 - lips); brows_wide = zone(('Brows',), 3.)*(1 - lips)
    beard = zone(None, 2.5, ('Brows', 'Vellus'))*(1 - lips)*(1 - brows_wide)
    ring = np.zeros(len(head.position)); ring[np.unique(np.concatenate([np.asarray(r).ravel() for r in head.meta['rings'][:2]]))] = 1
    ring = per_point(ring[points, None])[..., 0]
    margin = smoothstep(blur(ring, .8*mm), .12, .4)          # the lid margin itself: lashes, liner, the eye's white
    near_lid = smoothstep(blur(ring, 2.*mm), .03, .15)
    sources = [Painted(head, cal, spec, grid, size) for spec in PAINTED[key]]
    said('paintings carried over')

    # Lashes painted over the lids and strands of a fringe stand upright, creases lie level: closing the dark gaps along the level
    # direction only takes the first away and leaves the second (real lashes and strands grow there in the film).
    lashes = smoothstep(blur(ring, 3.*mm), .015, .06)*(1 - brows_wide)
    for s in sources:
        level = luma(s.log)
        for zone_of, width in ((lashes, 2.4), (s.comb, 4.)):
            closed = nd.grey_closing(level, (1, int(round(width*mm))))
            closed = nd.gaussian_filter(closed, (.35*mm, 0))
            s.log += (np.clip(closed - level - .03, 0, None)*zone_of)[..., None]
            level = luma(s.log)
    # Bands. `valid` leaves the lid margins out: what the paintings show there is lashes and eye.
    front = sources[0]
    hairless = (1 - np.maximum.reduce([lips, brows_wide, beard]))
    reaches = [r*MM*low for r in (TONE_MM, 14, 24, 45, 90)]
    for s in sources:
        s.valid = s.face*(1 - margin)*~pocket
        s.any = np.maximum(s.valid, s.neck*~pocket)
        # The tone is measured where the skin is bare; the neck's own level (it lies in the jaw's shade) is a tone of its own.
        tone, w = shrink(s.log, small, s.valid*hairless*(1 - near_lid) + 1e-7)
        s.tone, _ = dilated_mean(tone, w, reaches)
        own, w = shrink(s.log, small, s.neck + 1e-7)
        s.neck_tone, _ = dilated_mean(own, w, reaches[:3])
        in_neck = (s.neck/np.maximum(s.any, 1e-4))[..., None]
        level = grow(s.tone.astype(np.float32), size)*(1 - in_neck) + grow(s.neck_tone.astype(np.float32), size)*in_neck
        w = s.any; near = blur(w, PORE_MM*mm)
        coarse = blur(s.log*w[..., None], PORE_MM*mm)/np.maximum(near, 1e-5)[..., None]
        s.pores = s.log - coarse
        s.form = np.where((near > .02)[..., None], coarse - level, 0)
        del coarse, level
    said('bands')

    # The person's broad tone, from the front painting alone: without its one-sided light, with a share of the common shade.
    bare = shrink(front.valid*hairless*(1 - near_lid), small)
    middle = (slice(int(.40*low), int(.56*low)), slice(int(.3*low), int(.7*low)))
    base = np.median(front.tone[middle][bare[middle] > .5], 0)
    excess = front.tone - base
    excess = .5*(excess + excess[:, ::-1])
    grey = (excess@LUMA)[..., None]; hue = excess - grey
    grey = np.where(grey < 0, SHADE_KEPT*grey, GLOW_MOST*np.tanh(grey/GLOW_MOST))
    known = blur(bare, 6*MM*low); known = np.maximum(known, known[:, ::-1])
    known = smoothstep(known, .02, .3)[..., None]
    tone = base + (grey + hue)*(.25 + .75*known)
    # Toward the collar the head's skin meets the body's, which the player draws in the per-point base tone.
    base_tone = shrink(per_point(np.c_[head.base[points], head.position[points, 1:2]]), small, covered.astype(np.float32))[0]
    to_body = smoothstep(head.position[16958, 1] - base_tone[..., 3], .06, .125)[..., None]
    tone = tone*(1 - to_body) + np.log(base_tone[..., :3] + 2e-3)*to_body
    said('tone', np.exp(base).round(3))

    # Form.
    weights = []; on_skin = (covered & ~pocket).astype(np.float32)
    left = np.ones((size, size), np.float32)
    for s in sources:
        # Texels outside the skin (the slit between the lips, the nostrils) are no border of what a painting saw.
        w = s.any*left*smoothstep(blur(s.any, 2.5*mm)/np.maximum(blur(on_skin, 2.5*mm), .05), .45, .95)
        around = blur(w, 3.*mm)/np.maximum(blur(on_skin, 3.*mm), .05); w = around*np.minimum(1, w/np.maximum(around, 1e-6))       # borders between sources fade over 3 mm
        weights.append(w); left = left*(1 - w)
    form = np.zeros((size, size, 3), np.float32)
    skin_only = (1 - np.maximum.reduce([lips, brows_wide, beard]))[..., None]
    for s, w in zip(sources, weights):
        part = s.form
        if s.hard:                      # its colours are the lamps', its raking light deepens folds
            level = luma(part)[..., None]
            part = np.where(level < 0, .8*level, .6*level) + .35*np.clip(part - level, -.15, .15)
        neck = (s.neck/np.maximum(s.any, 1e-4))[..., None]
        part = part*(1 - neck) + .5*np.clip(part, -.2, .15)*neck
        form += part*w[..., None]
    painted = 1 - left
    # One-sided light still sits between 4 mm and the tone (one flank of the nose dark, the other bright): there the halves share.
    wide = blur(form, 4*mm); mirror = wide[:, ::-1]
    both = (np.minimum(painted, painted[:, ::-1])*(1 - np.maximum(beard, brows)))[..., None]
    lop = luma(wide - mirror)[..., None]
    # Of their brightness by four tenths, of their hue wholly: a warm flank and a cold one are the painting's two lamps.
    tinge = (wide - mirror) - lop
    form -= .4*lop*both + .5*tinge*both
    # Where only one half was painted (the other lies in hair or rim light) its hue may stray little from the person's.
    single = (painted*(1 - painted[:, ::-1])*(1 - np.maximum.reduce([beard, brows, lips])))[..., None]
    grey_form = luma(form)[..., None]
    form -= (form - grey_form - np.clip(form - grey_form, -.06, .06))*single
    del wide, mirror, both, lop, tinge, single, grey_form
    # Broad shade that is left in the form is light: on the forehead almost all of it (the hair's shadow), on the cheeks a part (the
    # hollow under the cheekbone belongs to the face). Lines, folds and spots are narrower than this and stay.
    plain = (1 - np.maximum.reduce([lips, brows_wide, beard, near_lid]))[..., None]
    shade_of = luma(blur(form, 3.*mm))[..., None]
    form -= shade_of*plain*(FOREHEAD_CALM*(1 - smoothstep(row, .27, .32)) + CHEEK_CALM*smoothstep(row, .27, .32))[..., None]
    # Under the edge of the jaw a painted beard lies in its own shade: a dark strap where the beard ends. Its hairs stay, the shade goes.
    strap = beard*smoothstep(row, .645, .675)
    dark = luma(blur(form, 1.5*mm)); form -= (np.minimum(dark, 0)*strap*.8)[..., None]
    level = luma(form)[..., None]
    hairs = np.maximum(beard, lips)[..., None]
    form += (np.where(level > 0, SHINE*np.tanh(level/SHINE), level) - level)*(1 - hairs)

    # What only the other half of the face showed is taken from there, without its strongest marks.
    lent = painted[:, ::-1]*(1 - painted)
    other = form[:, ::-1]; other = other*(1 - .7*smoothstep(np.abs(luma(other)), .25, .5))[..., None]
    form += other*lent[..., None]
    del other
    # Pores: whoever resolves the place best, nearly alone.
    pores = np.zeros((size, size, 3), np.float32); total = np.zeros((size, size), np.float32)
    for s in sources:
        w = (s.any*s.sharp*s.cosine)**3
        if s.hard: w = w*(1 - .97*np.maximum.reduce([lips, brows, beard]))
        level = luma(s.pores)[..., None]
        part = np.clip(.85*level + .35*np.clip(s.pores - level, -.1, .1), -.9, .3) if s.hard else np.clip(s.pores, -1., .4)
        pores += part*w[..., None]; total += w; s.share = w
    pores /= np.maximum(total, 1e-6)[..., None]
    pores *= 1 + (LINES[key] - 1)*skin_only
    narrow = form - blur(form, 2.2*mm)
    form += (LINES[key] - 1)*narrow*skin_only*(1 - near_lid[..., None])
    del narrow
    for s in sources: s.share = s.share/np.maximum(total, 1e-6)*painted
    from_sharp = sum(s.share for s in sources if s.sharp > 1.5)
    other = pores[:, ::-1]*(1 - .8*smoothstep(np.abs(luma(pores[:, ::-1])), .12, .3))[..., None]
    pores = pores*painted[..., None] + other*lent[..., None]
    shown = painted + lent
    del other
    said('form and pores')

    # Epic's scanned skin underneath.
    epic = Image.open(CLIP/f'film/metahuman/export/{key}/skin/hires/face_basecolor.png').convert('RGB').resize((size, size), Image.LANCZOS)
    epic = np.asarray(epic, np.float32)/255
    epic = np.log(np.where(epic <= .04045, epic/12.92, ((epic + .055)/1.055)**2.4) + .01)
    finer = epic - blur(epic, PORE_MM*mm)
    ear = smoothstep(blur(per_point(head.pinna[:SKIN_POINTS, None])[..., 0], 2*mm), .05, .3)[..., None]
    wider = blur(epic, PORE_MM*mm) - blur(epic, 14*mm)
    under_form = np.clip(wider, -.5, .3)*(.25 + .65*ear); under_pores = EPIC_PORES*np.clip(finer, -.4, .25)
    del epic, finer, wider

    # The painted hairs under the fibres stay as a soft share.
    keep_brow = np.maximum(brows, brows_wide*smoothstep(-luma(form), .15, .5))[..., None]
    soft = blur(form, .8*mm)
    form = form*(1 - keep_brow) + BROW_PAINT[key]*soft*keep_brow
    pores = pores*(1 - .6*keep_brow)
    form = form*(1 - (1 - BEARD_PAINT)*beard[..., None]); pores = pores*(1 - (1 - BEARD_PAINT)*beard[..., None])
    del soft
    seen = shown[..., None]
    # Where only a coarse painting saw the skin, Epic's pores carry on below what it resolves.
    fine = pores + under_pores*(1 - seen) + .6*under_pores*(seen*(1 - from_sharp[..., None]))*skin_only
    fine_level = fine
    albedo = np.exp(grow(tone.astype(np.float32), size) + form*1. + under_form*(1 - seen) + fine)
    said('laid together')

    # Scalp: where strands leave the skin densely, and never where a painting shows bare skin.
    roots = np.concatenate([s[:, 0] for name, s, on_skin in groom.strands(thin=False) if not on_skin])
    density, (root_rows, root_cols) = grows_at(roots, 4.)
    reference = np.percentile(density[density > 0], 70)
    reach = int(round(7*MM*low)); disc = np.hypot(*np.mgrid[-reach:reach + 1, -reach:reach + 1]) <= reach
    solid = nd.binary_fill_holes(nd.binary_closing(np.pad(density/reference > .3, reach), disc))[reach:-reach, reach:-reach] & low_covered
    free = np.maximum.reduce([shrink(s.face, small) for s in sources]); free = np.maximum(free, shrink(near_lid, small))
    free = np.maximum(free, free[:, ::-1])
    scalp = grow(blur(np.maximum(solid, smoothstep(density/reference, .2, .7)).astype(np.float32)*(1 - smoothstep(free, .1, .6)), 1.6*MM*low), size)*covered
    to_edge = nd.distance_transform_edt(covered & ~pocket)/mm
    at_cut = 1 - smoothstep(to_edge, 2, 14)
    scalp = scalp*(1 - at_cut) + .5*(scalp + scalp[:, ::-1])*at_cut
    shade = np.array(person['scalp'], np.float32)
    greyed = .1 + .5*(1 - shade.mean())
    # The tone begins two millimetres inside the rooted area, under the hair that covers it: a dark edge beside the hair (nape, temple,
    # behind the ear) would read as hair painted on the skin. The chart's own cut at the back is no such edge.
    tint = smoothstep(blur(scalp, 3*mm)/np.maximum(blur(on_skin, 3*mm), .05), .6, 1.)[..., None]*scalp[..., None]
    albedo = albedo*(1 - tint) + ((1 - greyed)*albedo + greyed*luma(albedo)[..., None])*shade*tint

    # Pockets and the inside of the lips.
    albedo[pocket] = cal['dermal']*np.array([.62, .3, .3])
    albedo[pocket & (row > .075)] = np.exp(base)*np.array([1., .86, .88])
    lip = per_point(head.features[points, 2:4])
    vermilion = np.median(albedo[(lip[..., 0] > .8) & (painted > np.quantile(painted[lip[..., 0] > .8], .6))], 0)
    # Also the strip of the lips no painting shows between their painted edge and the inside: it opens when they speak.
    inner = (np.maximum(smoothstep(-lip[..., 1], .1, .5), lips)*(1 - painted))[..., None]
    albedo = albedo*(1 - inner) + inner*vermilion*np.array([.82, .7, .72])
    if (MATCH/f'{key}.npz').exists() and '--plain' not in sys.argv:
        field = np.load(MATCH/f'{key}.npz')['stops'].astype(np.float32)
        albedo *= np.exp2(grow(field, size)); said('matched to the painting, mean', float(np.abs(field).mean().round(3)))
    # Skin is never bluer than its owner's: the teal rim lights' remains keep their brightness and take the person's hue.
    own = np.exp(base); own = own/(own@LUMA); level = luma(albedo)[..., None]
    redness = np.log((albedo[..., 0:1] + .004)/(albedo[..., 2:3] + .004))
    cold = smoothstep(np.log(own[0]/own[2]) - redness, COLD_FROM, COLD_FROM + .25)*(1 - np.maximum.reduce([lips, beard*(shade.mean() > .6), brows, scalp])[..., None])     # only a grey beard may be cold
    albedo = albedo*(1 - cold) + level*own*cold
    # Round the eyes the paintings mix the hues of three lamps; there the skin keeps its shade and half of the person's own hue.
    socket = ellipse(size, *KEEP['eyes'], .6)[..., None]*(1 - brows_wide[..., None])*.5
    albedo = albedo*(1 - socket) + luma(albedo)[..., None]*own*socket
    # Grey hair is neutral, not teal.
    albedo[..., 1:] = np.minimum(albedo[..., 1:], albedo[..., :1]*np.array([1 - .06, 1 - .14]))
    if not np.isfinite(albedo).all(): raise ValueError(f'{key}: the map has holes (not a number); nothing written')
    albedo = np.clip(albedo, 0, 1)
    nearest = nd.distance_transform_edt(~covered, return_distances=False, return_indices=True)
    albedo = albedo[nearest[0], nearest[1]]
    if full > size:
        albedo = enlarged(albedo, key, sources, head, full, (1 - scalp)*(1 - .8*keep_brow[..., 0])*(1 - (1 - BEARD_PAINT)*beard), scalp, shown)
        said(f'at {full}')
    height = luma(fine_level); height = height - blur(height, 1.5*mm)
    relief = np.stack([np.clip(.5 + 1.6*height, 0, 1), scalp, painted], -1)[nearest[0], nearest[1]]
    encoded = np.where(albedo <= .0031308, albedo*12.92, 1.055*np.maximum(albedo, 1e-7)**(1/2.4) - .055)
    Image.fromarray((encoded*255 + .5).astype(np.uint8)).save(OUT/f'{key}-skin.jpg', quality=94, subsampling=0)
    Image.fromarray((relief*255 + .5).astype(np.uint8)).save(OUT/f'{key}-skin-fine.png')
    layers = {}
    if 'soot' in person:
        import shutil
        if not (OUT/f'{key}-skin-soot.png').exists(): shutil.copy2(OUT.parent/f'{key}-skin-soot.png', OUT/f'{key}-skin-soot.png')
        layers['soot'] = f'{key}-skin-soot.png'            # the layer itself still comes from bake.py
    (OUT/f'{key}-skin.json').write_text(json.dumps({'size': full, 'flesh': 1, 'tilt': RELIEF[key], 'colour': f'{key}-skin.jpg', 'fine': f'{key}-skin-fine.png', 'chart': f'{key}-skin.bin',
        'layers': layers, 'paintings': [s.name for s in sources], **({'relief': f'{key}-skin-relief.png'} if (OUT/f'{key}-skin-relief.png').exists() else {})}, indent=1))
    a, b, wrong = head.point_uv_sets()
    packed = np.zeros((len(head.position), 4), np.float32); packed[:SKIN_POINTS] = np.c_[a, b]
    (OUT/f'{key}-skin.bin').write_bytes(packed.tobytes())
    # For likeness_match.py: where a painting's bare skin is compared with the head (hair and lid margins are not).
    use = lambda s: shrink(s.valid*(1 - np.maximum.reduce([brows_wide, beard, scalp])), 2)
    np.savez_compressed(MATCH/f'{key}-seen.npz', front=use(sources[0]), turn=use(sources[1]))
    said('written')
    if debug:
        folder = Path(debug); folder.mkdir(parents=True, exist_ok=True)
        view = lambda x, n: Image.fromarray((np.clip(x, 0, 1)*255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(folder/f'{key}-{n}.jpg', quality=90)
        view(encoded, 'albedo'); view(np.stack([painted, scalp, beard], -1), 'zones')


def enlarged(albedo, key, sources, head, full, allowed, scalp, painted):
    """The map at full size: enlarged, times what each sharp painting and Epic's scan show beyond the working size."""
    size = albedo.shape[0]
    owner, weight = rasterize(head.chart, full, last=~head.pockets())
    out = grow(albedo.astype(np.float32), full)
    epic = np.asarray(Image.open(CLIP/f'film/metahuman/export/{key}/skin/hires/face_basecolor.png').convert('L').resize((full, full)), np.float32)/255 + .02
    coarse = np.asarray(Image.fromarray(epic).resize((size, size), Image.BOX))
    rest = grow((1 - painted)*(1 - scalp), full)
    out *= (1 + EPIC_PORES*rest*np.clip(2.2*(epic/grow(coarse, full) - 1), -.4, .3))[..., None]
    del epic, coarse, rest
    for s in sources:
        if s.sharp < 1.5: continue
        colour, _ = painting(s.name); share, before, gain = grow(s.share*allowed, full), grow(s.log, full), grow(s.gain, full)
        for top in range(0, full, 512):
            rows = slice(top, top + 512)
            where = interpolate(owner[rows], weight[rows], head.triangles, s.places)
            now = np.log(undeveloped(np.clip(sample(colour, where), .004, .902)).astype(np.float32)*gain[rows] + 2e-3)
            more = luma(np.clip(now - before[rows], -.5, .4))[..., None]
            out[rows] *= np.exp(more*(share[rows]*(owner[rows] >= 0))[..., None])
        del share, before, gain, colour
    return np.clip(out, 0, 1)


if __name__ == '__main__':
    option = lambda name, default=None: sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default
    for who in [a for a in sys.argv[1:] if a in PEOPLE] or PEOPLE: bake(who, int(option('--size', 4096)), option('--debug'))
