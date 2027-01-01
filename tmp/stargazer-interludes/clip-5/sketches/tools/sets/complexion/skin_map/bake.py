#!/usr/bin/env python3
"""Bakes one finished skin map per person from the two paintings, offline.

  cd tmp/stargazer-interludes/clip-5
  nice -n 15 uv run --with scipy --with numpy --with pillow python sketches/tools/sets/complexion/skin_map/bake.py sophia [--size 4096] [--debug folder]

Writes into sketches/assets/clip5/faces/:
  <key>-skin.jpg     the skin's own colour (the player's reflectance units, sRGB steps), light and hair taken out, complete all round
  <key>-skin-fine.png  R = fine height (0.5 = level), G = scalp under hair, B = how much of the fine detail was painted (not grown)
  <key>-skin-soot.png  only where a person has a mark that scenes switch on (Mara): what it multiplies the colour by
  <key>-skin.json    what was written and from which paintings; the player reads it first
  <key>-skin.bin     float32, four numbers per head point: chart position in set a (u, v) and in set b (u, v); see geometry.Head.point_uv_sets

How it works, in the order of the code:
  1. Each painting is carried into the chart through its calibrated camera, with a depth test and a weight that falls with the viewing angle.
  2. The painting's light is divided out with the light field fitted earlier (reflectance.py); what remains is split into a broad tone (5 mm and wider)
     and everything finer. Nothing is blurred: the fine part is the painting divided by its own smooth tone.
  3. Hair, gear and their shadows are found where the groom and the worn gear project into the painting, and by colour; those places count as unseen.
  4. Broad tone: front painting first, the turned one where the front is blind, made the same on both halves of the face (light is one-sided, pigment is
     not; one-sided marks are listed in sources.PEOPLE), limited in how dark it may go outside lips, brows, lids, nostrils and beard, grown into
     everything nobody painted.
  5. Fine detail: the turned painting where it sees the skin (it resolves 2.3 times more), else the front one, else the mirrored other half without
     its moles, else skin grown with the spectrum of this person's own cheek. Fine pores from that spectrum are added where only the coarser painting saw.
  6. Under the groom's roots the skin takes a scalp tone; the hairline follows the real roots.
"""
import sys, time
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import Head, View, rasterize, interpolate, camera, SKIN_POINTS, FACES
from sources import PEOPLE, PAINTINGS, CLIP, painting, placement, undeveloped, calibration, stops, Groom

LUMA = np.array([.2126, .7152, .0722], np.float32)
MM = .0048           # one millimetre on the face as a part of the map's width (the chart shows 160 mm of face on 0.77 of its width)
# How much of the painted brow stays on the skin under the brow fibres. Hair shape asked for a faint shadow at most (0.3), but tonight's
# brow fibres alone are too thin to carry a brow (Malik's all but vanished at 0.35). Half is the middle: a soft shadow, single hairs at a quarter.
BROW_PAINT = .5
BROW_HAIRS = .3      # and of the painted single brow hairs
# The same under beard and moustache (their fibres are sparser than a painted beard is dense, so more stays).
BEARD_PAINT = .8
# How much of the painted single beard hairs stays under the beard's fibres (an underlay that keeps a thin fibre beard dense).
BEARD_HAIRS = .6
# The tone narrower than this is taken as painted; only wider than this the two halves of the face are made alike (one-sided light).
BROAD_MM = 16.
# In a hard-lit painting, detail wider than HARD_MM keeps HARD_KEPT of its brightness and none of its colour.
HARD_MM = 1.2
HARD_KEPT = .8
# Over how many millimetres folds and blotches change from one painting to the next where two meet.
SEAM_MM = 3.
# How much less red against blue (natural logarithm) than the person's own tone a place of bare skin may be before it counts as lit by a cold rim.
COLD_FROM = .22
# Round the eyes: how far behind the nearest skin on its line of sight a point may lie and still count as seen by a painting
# (metres). Elsewhere 4 mm, which the nose's underside and the lips need.
DEPTH = .004
# How much of a hard-lit painting's finest detail stays: raking light draws pores deeper than even light does.
HARD_FINE = .8
# How much of the shade that both halves of the face share stays in the map (sockets, under the nose and lip).
SHADE_KEPT = .6
WORK = 2048          # the size at which masks, tone and bands are worked out (a 4096 pass of everything needs over 10 GB)
# Where match.py keeps what it measured between the old projection and the map at the paintings' cameras (see there).
MATCH = CLIP/'film/crew-check/skin-match'; MATCH.mkdir(exist_ok=True)
# Bakes go to faces/skin-try/ (seen with `&skin=try` in the address); install.py copies a finished set over the installed one.
OUT = FACES/'skin-try'; OUT.mkdir(exist_ok=True)
TONE_MM = 5.0        # the broad tone is everything wider than this
# Places whose darkness is pigment and has to stay: (u, row, radius u, radius row), mirrored automatically.
KEEP = {'eyes': (.376, .381, .07, .035), 'brows': (.362, .327, .088, .036), 'lips': (.5, .588, .105, .055), 'nostrils': (.5, .522, .075, .04)}
BEARD = (.5, .67, .28, .16)


def smoothstep(x, a, b):
    t = np.clip((x - a)/(b - a), 0, 1)
    return t*t*(3 - 2*t)


def ellipse(size, centre_u, centre_row, radius_u, radius_row, soft=.25):
    row, col = np.mgrid[0:size, 0:size].astype(np.float32)/size
    both = np.minimum(np.hypot((col - centre_u)/radius_u, (row - centre_row)/radius_row),
                      np.hypot((col - 1 + centre_u)/radius_u, (row - centre_row)/radius_row))
    return 1 - smoothstep(both, 1, 1 + soft)


def blur(x, sigma):
    return nd.gaussian_filter(x, (sigma, sigma) + (0,)*(x.ndim - 2), mode='nearest')


def weighted_blur(x, weight, sigma):
    """Mean of x under a Gaussian window that only counts places with weight."""
    total = blur(weight, sigma)
    return blur(x*weight[..., None], sigma)/np.maximum(total, 1e-6)[..., None], total


def shrink(x, by, weight=None):
    """Mean over by x by blocks (weighted if asked)."""
    r = x.shape[0]//by
    block = lambda a: a.reshape(r, by, r, by, *a.shape[2:]).mean((1, 3))
    if weight is None: return block(x)
    w = block(weight)
    return block(x*(weight[..., None] if x.ndim == 3 else weight))/np.maximum(w, 1e-6)[(...,) + (None,)*(x.ndim - 2)], w


def grow(x, size):
    """A smooth field back at full size."""
    factor = size/x.shape[0]
    return nd.zoom(x, (factor, factor) + (1,)*(x.ndim - 2), order=1, mode='nearest', grid_mode=True)


def sample(picture, uv):
    """Bilinear read of a painting at chart-sized fields of painting positions (u, v upwards)."""
    rows, cols = picture.shape[:2]
    where = np.stack([(1 - uv[..., 1])*rows - .5, uv[..., 0]*cols - .5])
    if picture.ndim == 2: return nd.map_coordinates(picture, where, order=1, mode='nearest')
    return np.stack([nd.map_coordinates(picture[..., c], where, order=1, mode='nearest') for c in range(picture.shape[2])], -1)


def luma(x): return x@LUMA


def painted_over(view, points, shape=1024, reach=.0035):
    """Where in the painting something worn or grown lies in front of the skin: a soft picture (v upwards, row 0 = top)."""
    image, _ = view.project(points)
    front = view.behind(points) < .012
    image = image[front & (image >= 0).all(1) & (image < 1).all(1)]
    hits = np.zeros((shape, shape), np.float32)
    np.add.at(hits, (((1 - image[:, 1])*shape).astype(int), (image[:, 0]*shape).astype(int)), 1)
    return np.clip(blur(np.minimum(hits, 1), reach*shape)*60, 0, 1)


def strand_points(groom):
    """Points along all head hair, close enough together to leave no gaps when drawn into a painting."""
    out = []
    for name, strands, on_skin in groom.strands():
        if on_skin: continue
        strands = strands[::2].astype(np.float32)       # every second strand draws the same soft picture at half the memory
        for part in (0, .34, .67):
            out.append((strands[:, :-1]*(1 - part) + strands[:, 1:]*part).reshape(-1, 3))
    return np.concatenate(out)


class Source:
    """One painting carried into the chart: reflectance, how well each texel was seen, and which texels are skin."""

    def __init__(self, head, cal, groom, spec, grid, size, keep, protect, marks, near_eye, reference=None, front_sees=None, around_ear=None):
        owner, weight = grid
        points = slice(0, SKIN_POINTS)
        self.name, self.even, self.sharp, worn = spec['file'], spec['even'], spec['sharp'], spec.get('worn', False)
        self.side = spec.get('side', False)
        uv, trust, position = placement(head, spec['view'])
        point_normal = head.normals_of(position)
        P, error = camera(position[points], uv[points], trust[points])
        view = View(P, position[points], head.triangles)
        cosine = view.cosine(position[points], point_normal[points])
        # Strictly the front surface: the lid's skin that lies folded under the brow is a millimetre or two behind the fold, and would
        # otherwise take the lashes and the eye painted in front of it.
        behind = view.behind(position[points])
        facing = smoothstep(cosine, .28, .62)
        fields = interpolate(owner, weight, head.triangles, np.c_[uv[points], (behind < DEPTH)*facing, cosine, (behind < .004)*facing])
        where = fields[..., :2]
        self.seen = fields[..., 2]*near_eye + fields[..., 4]*(1 - near_eye)
        # How well this painting resolves each place: a surface seen at a slant is drawn with fewer pixels, and near the edge of what
        # the camera sees at all (the far eye behind the bridge of the nose) a small error of the camera lands on the wrong skin.
        # (Texels outside the chart, such as the slit between the lips or the lids, are no such edge.)
        solid = blur(nd.minimum_filter(((self.seen > .5) | (owner < 0)).astype(np.float32), 2*int(round(3*MM*size)) + 1), 2*MM*size)
        self.resolves = spec['sharp']*np.clip(fields[..., 3], 0, 1)*smoothstep(solid, .1, .9)
        colour, opacity = painting(spec['file'])
        paint = sample(colour, where)
        self.seen *= sample(opacity, where) > .98
        self.seen *= ((where > .003) & (where < .997)).all(-1)
        normal = interpolate(owner, weight, head.triangles, point_normal[points])
        normal /= np.maximum(np.linalg.norm(normal, axis=-1, keepdims=True), 1e-6)
        self.reflectance = undeveloped(np.clip(paint, .004, .902)).astype(np.float32)
        if self.side:
            self.gain = self._fitted_light(normal, reference)
            # Where the front painting sees the skin well it decides; and without `ears` the ear and a centimetre around it stay out.
            self.seen *= 1 - smoothstep(front_sees, .25, .6)
            if not spec.get('ears', True): self.seen *= 1 - around_ear
        else:
            light = np.clip(stops(normal, cal[spec['view']].astype(np.float32)), -.97, .84)
            # The earlier calibration's per-point correction of the fitted light (reflectance.py, `albedoStops`) belongs to that light.
            local = interpolate(owner, weight, head.triangles, head.light_correction[points])
            self.gain = (np.exp2(-.78*light + local)*cal['white']).astype(np.float32)
            del light, local
        self.reflectance *= self.gain
        self.places = uv[points]
        del paint, normal
        self.log = np.log(self.reflectance + 2e-3)
        hair = sample(painted_over(view, np.concatenate([strand_points(groom), groom.undercoat()])), where)
        gear_points = groom.gear()
        gear = sample(painted_over(view, gear_points, reach=.006), where) if worn and len(gear_points) else np.zeros_like(hair)
        self.hair_risk = hair
        self.skin = self._skin(size, keep, hair*(1 - protect), gear)
        if worn: self.skin *= 1 - marks
        del self.reflectance, self.level      # the logarithm is kept; memory matters at 4096

    def _fitted_light(self, normal, reference):
        """A side painting's light as a smooth field over the rest normal, in stops per colour, fitted so that the painting divided by it
        gives the tone the front painting gave (`reference`: that tone's logarithm at full size, and how sure it is), where both see skin.
        Nine terms a colour, as the earlier fits of front and turn; shadows the head casts on itself are not in it and fall to the limits
        on the broad bands. Returns the factor that takes the light out."""
        tone, sure = reference
        seen = (self.seen > .5) & (sure > .35)
        x, y, z = (normal[..., k][seen][::7].astype(np.float64) for k in range(3))
        basis = np.stack([np.ones_like(x), x, y, z, x*y, y*z, x*z, x*x - y*y, 3*z*z - 1], 1)
        excess = (np.log(self.reflectance[seen][::7] + 2e-3) - tone[seen][::7])/np.log(2)
        keep = np.abs(excess - np.median(excess, 0)).max(1) < 1.5          # leave out hair, background and blown rims
        field = np.linalg.lstsq(basis[keep], excess[keep], rcond=None)[0] if keep.sum() > 500 else np.zeros((9, 3))
        self.light_fit = (int(keep.sum()), float(np.abs(basis[keep]@field - excess[keep]).mean()) if keep.sum() > 500 else -1.)
        return np.exp2(-np.clip(stops(normal, field.astype(np.float32)), -2.5, 2.5)).astype(np.float32)

    def _skin(self, size, keep, risk, gear):
        lips = ellipse(size, *KEEP['lips'])
        """1 where the painting shows this person's bare skin, 0 on hair, gear, rims of coloured light and their shadows."""
        small = 4
        Y = luma(self.reflectance); logY = np.log(Y + 2e-3)
        redness = np.log((self.reflectance[..., 0] + .004)/(self.reflectance[..., 2] + .004))
        valid = self.seen > .3
        middle = np.zeros_like(valid); s = size
        middle[int(.42*s):int(.56*s), int(.36*s):int(.64*s)] = True
        usual = np.median(redness[middle & valid])
        off_colour = redness < usual - .55
        candidate = (valid & ~off_colour).astype(np.float32)
        low_Y, low_candidate = shrink(logY, small, candidate)
        level = low_Y
        sigma = 8*MM*size/small
        for _ in range(3):
            level, have = weighted_blur(low_Y[..., None], low_candidate, sigma); level = level[..., 0]
            low_candidate = low_candidate*(low_Y > level - .2)
        wide, have_wide = weighted_blur(low_Y[..., None], low_candidate, 4*sigma)
        # With the painting's light divided out, bare skin is close to one tone all over the face. Where hair covers most of a region
        # (a fringe), the local level would be the hair's: never let it fall far below the face's own.
        face = np.median(logY[middle & valid])
        level = np.where(have > .03, level, np.where(have_wide > .003, wide[..., 0], face))
        level = np.maximum(level, face - .12)
        self.level = grow(level.astype(np.float32), size)
        # A strand over skin is darker and greyer than the skin beside it; a fold or a pore is darker and at least as red.
        low_red, _ = weighted_blur(shrink(redness, small, candidate)[0][..., None], low_candidate, sigma)
        around = grow(low_red[..., 0].astype(np.float32), size)
        # Loose strands stray up to a centimetre or two from where the groom lies; farther out, a dark line is a fold of the skin.
        near_hair = blur(risk, 8*MM*size) > .04
        strand = (logY < self.level - .08) & (redness < np.minimum(around, usual + .1) - .07) & near_hair
        dark = logY < self.level - .75
        # Only a blown-out rim of light counts as unseen. A soft shine stays: the limits on the broad bands take its brightness, its grain is skin.
        lit = logY > np.minimum(self.level, face + .15) + .55
        not_skin = (dark | off_colour | strand | lit) & (keep < .5)
        # Small round dark marks away from any hair are moles and stay.
        labels, count = nd.label(not_skin & (risk < .25))
        if count:
            area = nd.sum(np.ones_like(labels, np.float32), labels, np.arange(1, count + 1))
            mole = np.concatenate([[False], area < (1.8*MM*size)**2])[labels]
            not_skin &= ~mole
        spread = (blur(not_skin.astype(np.float32), .8*MM*size) > .1) | (blur((off_colour & valid & (keep < .5)).astype(np.float32), 1.5*MM*size) > .1)
        self.not_skin = spread
        # How much of the neighbourhood (6 mm) this painting shows as hair or strands: where that is a lot, the skin between is not to be trusted.
        self.clutter = blur((np.maximum(spread, smoothstep(blur(risk, 2*MM*size), .12, .6))*(self.seen > .3)).astype(np.float32), 6*MM*size)
        # Where the groom itself lies in front of the skin in this painting, the painting shows hair, lit hair or its shadow, never plain skin.
        return (self.seen*(1 - spread)*(1 - smoothstep(gear, .15, .5))*(1 - smoothstep(blur(risk, 2*MM*size), .12, .6))).astype(np.float32)


def have_now(total):
    return smoothstep(np.sqrt(np.maximum(total, 0)), .08, .45)


def grown_skin(donor, size, rng, level):
    """Skin texture with the spectrum of a patch of this person's own skin; `level` 0 to 4 says per texel how large its features are (0.5 to 2 times)."""
    n = donor.shape[0]
    window = np.hanning(n)[:, None]*np.hanning(n)[None, :]
    power = np.abs(np.fft.fft2((donor - donor.mean())*window))**2/(window**2).sum()
    fy, fx = np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n), indexing='ij')
    radius = np.hypot(fx, fy)
    bins = np.linspace(0, .5, n//2 + 1)
    which = np.clip(np.digitize(radius.ravel(), bins) - 1, 0, len(bins) - 2)
    radial = np.bincount(which, power.ravel(), len(bins) - 1)/np.maximum(np.bincount(which, minlength=len(bins) - 1), 1)
    radial[0] = 0
    centres = .5*(bins[1:] + bins[:-1])
    fy, fx = np.meshgrid(np.fft.fftfreq(size), np.fft.rfftfreq(size), indexing='ij')
    radius = np.hypot(fx, fy)
    # One scale at a time, each blended in where the chart's local scale asks for it: five whole maps at once do not fit in memory at 4096.
    scales = (.5, .7071, 1, 1.4142, 2)
    out = np.zeros((size, size), np.float32)
    skew = float(((donor - donor.mean())**3).mean()/max(donor.std()**3, 1e-9))
    target = .6*(donor - blur(donor, 2*MM*size)).std()
    for n, scale in enumerate(scales):
        share = np.clip(1 - np.abs(level - n), 0, 1)
        if not share.any(): continue
        amplitude = np.sqrt(np.interp(radius*scale, centres, radial, right=0)).astype(np.float32)
        noise = np.fft.irfft2(np.fft.rfft2(rng.standard_normal((size, size), dtype=np.float32))*amplitude, s=(size, size)).astype(np.float32)
        del amplitude
        # Only the grain of skin is grown (pores, fine mottling up to 2 mm). Larger spots are this person's freckles and marks, which
        # belong where they were painted and nowhere else.
        noise -= blur(noise, 2*MM*size*scale)
        noise *= target/max(float(noise.std()), 1e-9)
        # Pores are dark points on lighter skin: lean the distribution the same way as the donor's.
        deviation = float(noise.std())
        noise += np.clip(skew, -1, 1)/6*(noise**2 - deviation**2)/deviation
        out += noise*share
        del noise
    return out


def texel_millimetres(head, grid):
    """How many millimetres of skin one texel spans, for every texel (per triangle), relative to the cheek."""
    owner, _ = grid
    p, t, uv = head.position, head.triangles, head.chart
    area = np.linalg.norm(np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]), axis=1)
    e1, e2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    chart = np.abs(e1[:, 0]*e2[:, 1] - e1[:, 1]*e2[:, 0])
    scale = np.sqrt(area/np.maximum(chart, 1e-12))
    centre = uv.mean(1)
    cheek = (np.abs(centre[:, 0] - .5) < .14) & (np.abs(centre[:, 1] - .5) < .08)
    relative = (scale/np.median(scale[cheek])).astype(np.float32)
    return np.where(owner >= 0, relative[owner.clip(0)], 1), float(np.median(scale[cheek]))


def metahuman_base(key):
    """MetaHuman's base colour for this person in the head's chart (film/metahuman/export), as light, or None if it is not there."""
    path = CLIP/f'film/metahuman/export/{key}/skin/hires/face_basecolor.png'      # 4096, from Epic's cloud (30 Dec)
    if not path.exists(): path = CLIP/f'film/metahuman/export/{key}/skin/face_basecolor.png'
    if not path.exists(): return None
    steps = np.asarray(Image.open(path).convert('RGB'), np.float32)/255
    light = np.where(steps <= .04045, steps/12.92, ((steps + .055)/1.055)**2.4)
    return Image.fromarray((np.clip(light, 0, 1)*255 + .5).astype(np.uint8))


def sharpen(albedo, sharp_sources, head, full, allowed):
    """The map at its full size: the working map enlarged, times what each sharp painting shows beyond the working size.

    A painting read at the full size, divided by the same painting as the working pass read it, is exactly the detail that pass was too
    coarse for; light and tone cancel in the division. It is applied with the share that painting had in the finest band there.
    Done in strips of rows, so that it never holds more than a few full-size fields.
    """
    owner, weight = rasterize(head.chart, full, last=~head.pockets())
    out = grow(albedo, full)
    for source in sharp_sources:
        colour, _ = painting(source.name)
        share = grow(source.share*allowed, full)
        seen_before, gain = grow(source.log, full), grow(source.gain, full)
        for top in range(0, full, 512):
            rows = slice(top, top + 512)
            where = interpolate(owner[rows], weight[rows], head.triangles, source.places)
            now = np.log(undeveloped(np.clip(sample(colour, where), .004, .902)).astype(np.float32)*gain[rows] + 2e-3)
            out[rows] *= np.exp(np.clip(now - seen_before[rows], -.5, .5)*(share[rows]*(owner[rows] >= 0))[..., None])
        del share, seen_before, gain, colour
    covered = owner >= 0
    nearest = nd.distance_transform_edt(~covered, return_distances=False, return_indices=True)
    return np.clip(out[nearest[0], nearest[1]], 0, 1)


def bake(key, full=4096, debug=None, seed=7):
    # Everything is worked out at 2048 at most; a second pass (`sharpen`) then adds what the sharp paintings resolve beyond that.
    size = min(full, WORK)
    began = time.time()
    import resource
    said = lambda *words: print(f'[{key} {time.time() - began:5.0f}s {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1e9:4.1f} GB]', *words, flush=True)
    person, cal, groom, head = PEOPLE[key], calibration(key), Groom(key), Head(key)
    pockets = head.pockets()
    grid = rasterize(head.chart, size, last=~pockets)
    owner = grid[0]; covered = owner >= 0
    row, col = np.mgrid[0:size, 0:size].astype(np.float32)/size
    pocket = covered & pockets[owner.clip(0)]
    small = 4; low = size//small
    points = slice(0, SKIN_POINTS)
    place = shrink(interpolate(*grid, head.triangles, head.position[points]), small, covered.astype(np.float32))[0]
    low_covered = shrink((covered & ~pocket).astype(np.float32), small) > .5
    tree = cKDTree(place[low_covered])
    low_rows, low_cols = np.nonzero(low_covered)

    def grows_at(roots, reach_mm, within=.008):
        """How densely strands leave the skin, as a soft low-resolution field, and the texels they leave from."""
        distance, nearest = tree.query(roots)
        on = distance < within
        field = np.zeros((low, low), np.float32)
        np.add.at(field, (low_rows[nearest[on]], low_cols[nearest[on]]), 1)
        return blur(field, reach_mm*MM*low), (low_rows[nearest[on]], low_cols[nearest[on]])

    # Brows and beard are pigment that stays; where they are is where the groom grows them.
    brow_roots = [strands[:, 0] for name, strands, on_skin in groom.strands() if on_skin and name == 'Brows']
    beard_roots = [strands[:, 0] for name, strands, on_skin in groom.strands() if on_skin and name not in ('Brows', 'Vellus')]
    def zone(roots, reach_mm):
        if not roots: return np.zeros((size, size), np.float32)
        field = grows_at(np.concatenate(roots), reach_mm)[0]
        return grow(smoothstep(field/max(np.percentile(field[field > 0], 60), 1e-9), .1, .5), size)
    brows, beard = zone(brow_roots, 1.6), zone(beard_roots, 3.)
    keep = np.maximum.reduce([ellipse(size, *KEEP[name]) for name in ('eyes', 'lips', 'nostrils')] + [brows, beard])
    marks = np.zeros((size, size), np.float32)
    if 'soot' in person:
        u, r, ru, rr = person['soot']['zone']
        marks = 1 - smoothstep(np.hypot((col - u)/ru, (row - r)/rr), 1, 1.3)
    # Where darkness and colour are pigment, not light: lips (the player's own lip mask), brows and beard. Everywhere else, the socket of
    # the eye included, tone that is darker than the person's own is the painting's shade and is limited.
    lip_mask = smoothstep(interpolate(*grid, head.triangles, head.features[points, 2:3])[..., 0], .15, .6)
    brows, beard = brows*(1 - lip_mask), beard*(1 - lip_mask)       # a moustache grows to the lip's edge; the lip itself is never hair
    # A painted brow is bushier than the fibres that now grow it: its darkness counts as pigment a few millimetres around them too.
    brows_wide = zone(brow_roots, 4.)*(1 - lip_mask)
    pigment = np.maximum.reduce([lip_mask, brows, brows_wide, beard])
    one_sided = np.zeros((size, size), np.float32)    # nothing in the base skin is one-sided by decree; moles survive as fine detail
    said('chart drawn')

    # Round the eye's opening the paintings show lashes, liner, the white of the eye and the iris. None of it is the tone of skin:
    # the tone there comes from the lids around it (a dark eye blurred into the tone would lie as a grey patch on the lid).
    at_ring = np.zeros(len(head.position)); at_ring[np.unique(np.concatenate([np.asarray(r).ravel() for r in head.meta['rings'][:2]]))] = 1
    calm = 1 - smoothstep(blur(interpolate(*grid, head.triangles, at_ring[points, None])[..., 0], 2.5*MM*size), .02, .12)
    near_eye = ellipse(size, *KEEP['eyes'])
    sources = [Source(head, cal, groom, spec, grid, size, keep, np.maximum(brows, beard), marks, near_eye) for spec in PAINTINGS[key] if not spec.get('side')]
    # The side paintings come second: their light is fitted against the tone the evenly lit front painting gave.
    firsts = [x for x in sources if x.even]
    front_sees = np.maximum.reduce([blur(x.skin, 1.2*MM*size) for x in firsts])
    first_tone = sum(grow(weighted_blur(*shrink(x.log, 4, x.skin), TONE_MM*MM*size/4)[0], size)*blur(x.skin, 1.2*MM*size)[..., None] for x in firsts)
    first_tone /= np.maximum(sum(blur(x.skin, 1.2*MM*size) for x in firsts), 1e-6)[..., None]
    around_ear = smoothstep(blur(interpolate(*grid, head.triangles, head.pinna[:SKIN_POINTS, None])[..., 0], 5*MM*size), .02, .12)
    for spec in PAINTINGS[key]:
        if not spec.get('side'): continue
        sources.append(Source(head, cal, groom, spec, grid, size, keep, np.maximum(brows, beard), marks, near_eye, (first_tone, front_sees), front_sees, around_ear))
        said(f"{spec['file']}: light fitted on {sources[-1].light_fit[0]} texels, mean error {sources[-1].light_fit[1]:.2f} stops")
    del first_tone
    even, hard = [x for x in sources if x.even], [x for x in sources if not x.even]
    said('paintings carried over')

    # Scalp: where the groom's strands leave the skin. The border is as soft as a real hairline.
    roots = np.concatenate([strands[:, 0] for name, strands, on_skin in groom.strands(thin=False) if not on_skin])
    density, (root_rows, root_cols) = grows_at(roots, 5.)
    # The undercoat's cap stands off the skin and overhangs the forehead where hair is swept back: only where it lies on the skin
    # does hair grow under it.
    under = grows_at(groom.undercoat(), 5., within=.015)[0]
    if (under > 0).any(): density = np.maximum(density, under*np.percentile(density[density > 0], 70)/max(np.percentile(under[under > 0], 50), 1e-9))
    reference = np.percentile(density[density > 0], 70)
    # A scalp has hair all over: close the gaps that a parting or pulled-back hair leaves between the groom's roots.
    reach = int(round(10*MM*low))
    disc = np.hypot(*np.mgrid[-reach:reach + 1, -reach:reach + 1]) <= reach
    solid = nd.binary_fill_holes(nd.binary_closing(np.pad(density/reference > .25, reach), disc))[reach:-reach, reach:-reach] & low_covered
    scalp = grow(blur(np.maximum(solid, smoothstep(density/reference, .1, .5)).astype(np.float32), 2*MM*low), size)*covered
    # The chart is cut down the back of the head, and its two edges are mirror images. Whatever differs between the halves there would
    # show as a line: toward the cut everything becomes the mean of both halves, and grown detail fades out (the player's own grain goes on).
    to_edge = nd.distance_transform_edt(covered & ~pocket)/(MM*size)      # millimetres to the chart's edge
    at_cut = 1 - smoothstep(to_edge, 2, 14)
    scalp = scalp*(1 - at_cut) + .5*(scalp + scalp[:, ::-1])*at_cut
    rng = np.random.default_rng(seed)
    follicles = np.zeros((size, size), np.float32)
    np.add.at(follicles, (root_rows*small + rng.integers(0, small, len(root_rows)), root_cols*small + rng.integers(0, small, len(root_rows))), 1)
    follicles = np.clip(blur(follicles, .1*MM*size + .6)*(2*np.pi*(.1*MM*size + .6)**2), 0, 1.5)*(1 - at_cut)
    rooted = np.ones(len(root_rows), bool)
    said(f'{rooted.sum()} roots on the skin')

    for source in hard:
        # A painting with hard light: count only what its key lights, and nothing its coloured rims overexpose.
        level = luma(np.exp(source.log))
        usual = np.median(level[source.skin > .7])
        source.skin *= smoothstep(level, .22*usual, .5*usual)*(1 - smoothstep(level, 2.4*usual, 3.4*usual))
        # Hair that an evenly lit painting shows on a place lies on it here too, however the hard light hides it.
        for other in even: source.skin *= ~(other.not_skin & (other.seen > .3))
    for source in sources: source.skin *= (1 - scalp)*(~pocket)
    hair_near = np.maximum.reduce([x.hair_risk for x in sources])
    for source in sources: del source.hair_risk

    # Broad tone, at a quarter of the size.
    sigma = TONE_MM*MM*low
    # Beside the hair a painting's broad tone is half hair (grey hair is not even darker than skin): the tone there grows in from the open face.
    # (Not used any more: leaving such places out of the tone made the tone differ from what the detail had been divided by,
    # which put a bright band over every brow under a fringe.)
    clear = 1
    for source in even:
        tone, weight = shrink(source.log, small, source.skin*clear*calm)
        source.tone, source.sure = weighted_blur(tone, weight, sigma)
    # The broad tone comes from the evenly lit paintings alone: the others have a hard orange key and teal rims.
    for x in even:
        # A side painting's fitted light is too rough for tone (lamps of its background glow in its skin): it gives detail only, and
        # the tone of what only it sees grows in from the face.
        if x.side: x.sure = 0*x.sure
    sure = sum(x.sure for x in even)
    tone = sum(x.tone*x.sure[..., None] for x in even)/np.maximum(sure, 1e-6)[..., None]
    sure = np.minimum(sure, 1)
    low_one_sided = shrink(one_sided, small)[..., None]
    # Pigment is about the same on both halves of a face, light is not. But only the widest part of the tone (BROAD_MM and wider) is
    # treated that way: the difference between the halves at that width is taken for the painting's one-sided light and removed.
    # Everything narrower stays exactly where it was painted (a face is not symmetric in its marks, lids and lip corners).
    wide, _ = weighted_blur(tone, sure, BROAD_MM*MM*low)
    both = np.minimum(smoothstep(blur(sure, BROAD_MM*MM*low), .2, .6), smoothstep(blur(sure, BROAD_MM*MM*low), .2, .6)[:, ::-1])[..., None]
    tone = tone - .5*(wide - wide[:, ::-1])*both
    # A place only its mirror image saw takes the mirror's tone.
    mirrored, mirrored_sure = tone[:, ::-1], sure[:, ::-1]*(1 - low_one_sided[..., 0])*(1 - smoothstep(sure, .05, .35))
    tone = (tone*sure[..., None] + mirrored*mirrored_sure[..., None])/np.maximum(sure + mirrored_sure, 1e-6)[..., None]
    sure = np.maximum(sure, mirrored_sure)
    middle = (slice(int(.42*low), int(.56*low)), slice(int(.36*low), int(.64*low)))
    base = np.median(tone[middle][sure[middle] > .5], 0)
    filled = np.broadcast_to(base, tone.shape).astype(np.float32).copy()
    for wide in (32, 16, 8, 4, 2):
        level, have = weighted_blur(tone, sure, wide*sigma/2)
        amount = np.clip(have*5, 0, 1)[..., None]
        filled = filled*(1 - amount) + level*amount
    amount = smoothstep(sure, .05, .35)[..., None]
    tone = filled*(1 - amount) + tone*amount
    # What is left of the painting's light in the tone: shade that both halves share (socket, under nose, lip and jaw) and the key's
    # brightness. Only the widest part (BROAD_MM) is touched, and only its brightness: of the shade SHADE_KEPT stays, the key's excess
    # is capped. Everything narrower is the painting as it is. (Limiting a narrower band puts a pale or grey halo round every lip,
    # brow and lid, because the tone then no longer adds up with the detail that was divided by it.)
    low_keep = shrink(pigment, small)[..., None]
    wide = blur(tone, BROAD_MM*MM*low)
    grey = ((wide - base)@LUMA)[..., None]
    limited = np.where(grey < 0, SHADE_KEPT*grey, .12*np.tanh(grey/.12))
    tone = tone + (limited - grey)*(1 - blur(low_keep, .5*BROAD_MM*MM*low))
    del wide
    # Where no painting saw the skin, its tone so far is only what spread in from the painted face. Real skin differs from place to
    # place (ears and nose redder, neck and inner ear paler, the lids thin): take that difference from MetaHuman's scan-based base
    # colour for this person's tone, which lies in the same chart, measured against its own cheek and laid on this person's tone.
    scan = metahuman_base(key)
    if scan is not None:
        scan_low = blur(np.log(np.asarray(scan.resize((low, low), Image.LANCZOS), np.float32)/255 + .02), sigma)
        scan_cheek = np.median(scan_low[middle].reshape(-1, 3), 0)
        unseen = (1 - smoothstep(sure, .05, .35))[..., None]*(1 - shrink(scalp, small))[..., None]
        tone = tone + .45*np.clip(scan_low - scan_cheek, -.3, .15)*unseen
    # Brows, beard and stubble are real fibres in the film. The skin under them keeps only a soft, even shadow of what was painted
    # (hair shape's request of 29 Dec): BROW_PAINT of it under brows, six tenths under a beard. Single painted beard hairs go, below.
    low_brows, low_beard = shrink(brows, small)[..., None], shrink(beard, small)[..., None]
    tone = base + (tone - base)*(1 - (1 - BROW_PAINT)*low_brows)*(1 - (1 - BEARD_PAINT)*low_beard*(1 - low_brows))
    # Toward the collar the head's skin has to meet the body's, which the player draws in the per-point base tone.
    base_tone = shrink(interpolate(*grid, head.triangles, np.c_[head.base[points], head.position[points, 1:2]]), small, covered.astype(np.float32))[0]
    to_body = smoothstep(head.position[16958, 1] - base_tone[..., 3], .035, .1)[..., None]
    tone = tone*(1 - to_body) + np.log(base_tone[..., :3] + 2e-3)*to_body
    said('broad tone')

    # Detail: everything narrower than the tone (TONE_MM), at full size, and it is the painting itself: each painting divided by its own
    # smooth tone, nothing blurred, halved or limited. Where several paintings see a place the one that resolves it best takes it
    # nearly alone (weights to the third power), because two paintings laid over each other a millimetre apart cancel each other's pores
    # and double each other's lines. The hard-lit turned paintings count too: they are the sharpest, and a fold is a fold in any light.
    under = interpolate(*grid, head.triangles, np.c_[head.normal[points, 1], head.position[points, 1]])
    chin = head.position[16958, 1]
    below = smoothstep(chin - under[..., 1], .0, .02)
    del under
    open_skin = (1 - np.maximum.reduce([lip_mask, brows, beard]))[..., None]      # the brow's own fibres, not the wider painted brow
    fibres = np.maximum(brows, beard)       # where the groom grows hair on the face: no painted hairs there
    reach = max(1, int(round(2*MM*size)))   # how far two paintings may disagree about where a line lies
    detail_sum = np.zeros((size, size, 3), np.float32); detail_total = np.zeros((size, size), np.float32)
    plain_total = np.zeros_like(detail_total); sharp_total = np.zeros_like(detail_total)
    wider_sum = np.zeros((size, size), np.float32); wider_total = np.zeros_like(detail_total)
    hue_sum = np.zeros((size, size, 3), np.float32); hue_total = np.zeros_like(detail_total)
    darkest = np.full((size, size), -9., np.float32); lightest = np.full((size, size), 9., np.float32); witnesses = np.zeros_like(detail_total)
    for source in sources:
        smooth, _ = weighted_blur(source.log, source.skin*calm, TONE_MM*MM*size)
        sees = blur(source.skin, TONE_MM*MM*size)
        detail = np.clip(source.log - smooth, -1.4, .9)
        del smooth
        # A texel that is not skin gives nothing, however much skin lies around it; the blurred factor only feathers the borders.
        weight = source.resolves**2*source.skin*smoothstep(sees, .3, .8)
        # Hairs of brow and beard, and the lips' lines, look different under a hard key (lit hairs are light): there the even paintings decide.
        if not source.even: weight = weight*(1 - .97*pigment)
        if source.side: weight = weight*.3      # a side painting only where nothing else sees
        strong = weight**3
        # Three parts. Pores and fine lines (below 1.2 mm) switch from one painting to the next within a millimetre. What is wider
        # (folds, blotches) changes over SEAM_MM, so that no border between two paintings shows as a step; a painting whose weight
        # was taken away at a place (lips and brows under a hard key) has no say there through that softening either.
        # The colour of the wider part comes from the evenly lit paintings alone: under a hard key with coloured rims every fold and
        # edge carries the light's colours (orange on one flank, teal on the other), and raking light draws pores deeper.
        wider = blur(detail, 1.2*MM*size)
        grey = luma(wider)[..., None]
        spread = blur(strong, SEAM_MM*MM*size)
        gentle = spread*np.minimum(1, strong/np.maximum(spread, 1e-12))**(2/3)
        if source.even:
            fine_part, grey_part = detail - wider, grey
            calmly = blur(weight, SEAM_MM*MM*size)*np.minimum(1, weight/np.maximum(blur(weight, SEAM_MM*MM*size), 1e-12))
            hue_sum += (wider - grey)*calmly[..., None]; hue_total += calmly
            del calmly
        else:
            fine_part = HARD_FINE*(detail - wider)
            grey_part = HARD_KEPT*np.where(grey < 0, -.3*np.tanh(-grey/.3), .2*np.tanh(grey/.2))
        detail_sum += fine_part*strong[..., None]; detail_total += strong
        wider_sum += grey_part[..., 0]*gentle; wider_total += gentle
        plain_total += weight; sharp_total += strong*(source.sharp > 1.5)
        source.share = strong
        detail = fine_part + grey_part
        del wider, gentle, spread, grey, fine_part, grey_part
        # For telling strands from lines of the skin: the darkest and the lightest this painting shows within reach of each texel.
        level = luma(detail)
        saw = source.seen > .5
        darkest = np.where(saw, np.maximum(darkest, nd.minimum_filter(level, 2*reach + 1)), darkest)
        lightest = np.where(saw, np.minimum(lightest, nd.maximum_filter(level, 2*reach + 1)), lightest)
        witnesses += saw
        del detail, level
    painted = detail_sum/np.maximum(detail_total, 1e-9)[..., None] + (wider_sum/np.maximum(wider_total, 1e-9))[..., None] + hue_sum/np.maximum(hue_total, 1e-9)[..., None]
    del wider_sum, wider_total, hue_sum, hue_total
    # Single hairs of brow and beard are fibres in the film: of the paint under them stays a soft shadow (BROW_PAINT, BEARD_PAINT),
    # and nothing finer than a hair's breadth.
    hairs = painted - blur(painted, 1.2*MM*size)
    painted = (painted - hairs*np.maximum((1 - BROW_HAIRS)*brows, (1 - BEARD_HAIRS)*beard)[..., None])*(1 - (1 - BROW_PAINT)*brows[..., None])*(1 - (1 - BEARD_PAINT)*(beard*(1 - brows))[..., None])
    del hairs
    # Lashes are real fibres. Along the lid margins (the player's lid rings) the paintings carry lashes, liner and their shadow as dark
    # lines: there too a line may only be as deep as a pore (eyes builder, 29 Dec 23:30).
    at_ring = np.zeros(len(head.position)); at_ring[np.unique(np.concatenate([np.asarray(r).ravel() for r in head.meta['rings'][:2]]))] = 1
    # Only the margin itself, a good millimetre to each side: the crease of the lid and the folds under the eye are the person's.
    lids = smoothstep(blur(interpolate(*grid, head.triangles, at_ring[points, None])[..., 0], 1.*MM*size), .2, .5)[..., None]
    painted = painted*(1 - lids) + .03*np.tanh(painted/.03)*lids
    # Beside the hair a painting is full of single strands and their shadows. A strand hangs in front of the skin, so every painting
    # shows it somewhere else; a line of the skin (a wrinkle, a crow's foot) is where it is in all of them. So beside the hair, and down
    # the neck where tendrils hang, a line may be as dark and as light as EVERY painting that sees the place shows within two
    # millimetres of it. Where only one painting sees, nothing can confirm a line: it may only be as deep as a coarse pore.
    beside_hair = np.maximum(smoothstep(blur(hair_near, 9*MM*size), .01, .08), smoothstep(blur(hair_near, 22*MM*size), .004, .03)*below)[..., None]*open_skin
    # Loose tendrils hang down the neck in every painting, each time elsewhere and many: below the chin, within reach of the hair,
    # a line is taken for a strand (the neck's own folds are the player's relief).
    hanging = (smoothstep(blur(hair_near, 22*MM*size), .004, .03)*below)[..., None]*open_skin
    level = luma(painted)
    confirmed = witnesses >= 2
    floor = np.where(confirmed, np.minimum(darkest, 0) - .02, -.05)
    ceiling = np.where(confirmed, np.maximum(lightest, 0) + .02, .05)
    allowed = np.clip(level, floor, ceiling)
    scale = np.where(np.abs(level) > 1e-4, allowed/np.where(np.abs(level) > 1e-4, level, 1), 1)[..., None]
    # Under a fringe or among tendrils every painting shows strands on every millimetre, and what they agree on is hair. There the
    # skin keeps pores only (it lies under real strands in the film).
    clutter = np.maximum(smoothstep(np.maximum.reduce([x.clutter for x in sources]), .15, .4)[..., None], hanging)
    np.savez_compressed(MATCH/f'{key}-masks.npz', brows=shrink(brows_wide, 4), clutter=shrink(clutter[..., 0], 4), pigment=shrink(pigment, 4), marks=shrink(marks, 4), scalp=shrink(scalp, 4), have=shrink(have_now(plain_total), 4))
    painted = painted*(1 - beside_hair) + (painted*scale*(1 - clutter) + .025*np.tanh(painted/.025)*clutter)*beside_hair
    del clutter
    del darkest, lightest, level, allowed, scale, floor, ceiling
    finest_total = plain_total
    for source in sources: source.share = source.share/np.maximum(detail_total, 1e-9)*smoothstep(np.sqrt(np.maximum(finest_total, 0)), .08, .45)
    from_turn = sharp_total/np.maximum(detail_total, 1e-9)
    have = smoothstep(np.sqrt(np.maximum(finest_total, 0)), .08, .45)
    parts = {'detail': .5*np.exp(2*painted)} if debug else {}
    del detail_sum
    other = painted[:, ::-1]
    strength = np.abs(luma(other))
    other = other*(1 - .75*smoothstep(strength, .16, .3))[..., None]
    have_other = have[:, ::-1]*(1 - one_sided)*(1 - have)
    said('painted detail')

    relative, texel_metres = texel_millimetres(head, grid)
    rng = np.random.default_rng(seed)
    # The donor: the squares of cheek that the turned painting saw best.
    n = size//16
    best, donor = -1, None
    for r in range(int(.40*size), int(.60*size), n//2):
        for c in range(int(.2*size), int(.8*size) - n, n//2):
            score = (have[r:r + n, c:c + n]*from_turn[r:r + n, c:c + n]*(1 - keep[r:r + n, c:c + n])).mean()
            if score > best: best, donor, donor_at = score, luma(painted[r:r + n, c:c + n]).copy(), (r, c)
    said(f'donor square at row {donor_at[0]/size:.3f}, column {donor_at[1]/size:.3f}, seen {best:.2f}')
    channel = np.array([painted[donor_at[0]:donor_at[0] + n, donor_at[1]:donor_at[1] + n, k].std() for k in range(3)])/max(donor.std(), 1e-9)
    level = np.clip(-np.log2(np.maximum(relative, 1e-3))/.5 + 2, 0, 4).astype(np.float32)
    grown = grown_skin(donor, size, rng, level)
    del level
    # Pores finer than the front painting resolves (1.2 mm and below), for where only it saw.
    finest = grown - blur(grown, .5*MM*size)
    coarse_only = have*(1 - from_turn) + have_other*(1 - from_turn[:, ::-1])
    lips = ellipse(size, *KEEP['lips']) + ellipse(size, *KEEP['eyes'])
    # Under the grown grain, in places nobody painted, MetaHuman's scanned structure between 1 and 5 mm (the folds of an ear, the
    # creases of a neck, lids), which grain alone cannot give.
    structure = 0
    if scan is not None:
        scan_full = np.log(np.asarray(scan.resize((size, size), Image.BICUBIC), np.float32)/255 + .02)
        structure = np.clip(scan_full - blur(scan_full, TONE_MM*MM*size), -.25, .2)*(1 - have - have_other)[..., None]*(1 - scalp)[..., None]
        del scan_full
    fine = structure + (painted*have[..., None] + other*have_other[..., None]
            + (grown*(1 - have - have_other) + .8*finest*coarse_only*(1 - np.clip(lips, 0, 1)))[..., None]*channel)
    said('grown detail')

    albedo = np.exp(grow(tone, size) + fine*smoothstep(to_edge, .3, 3)[..., None]) - 2e-3
    if debug:
        probe = (lip_mask > .8) & (have > .8)
        said('lips: ' + '; '.join(f"{Path(x.name).stem} {np.exp(np.median(x.log[probe & (x.skin > .5)], 0)).round(3) if (probe & (x.skin > .5)).any() else '-'}" for x in sources))
        said('lips: tone', np.exp(np.median(grow(tone, size)[probe], 0)).round(3), 'detail', np.median(painted[probe], 0).round(3), 'map', np.median(albedo[probe], 0).round(3), 'edge', float(np.median(smoothstep(to_edge, .3, 3)[probe])))
    shade = np.array(person['scalp'], np.float32)
    # Skin seen through cropped hair is shaded and greyed by it.
    greyed = .1 + .5*(1 - shade.mean())        # dark hair greys the skin under it more than light hair does
    stubble = ((1 - greyed)*albedo + greyed*luma(albedo)[..., None])*shade*(1 - .35*np.clip(follicles, 0, 1))[..., None]
    # The tone changes over a centimetre at the hairline (single hairs stand before the line, skin shows between the first rows).
    tinted = (scalp*smoothstep(blur(scalp, 5*MM*size), .35, .95))[..., None]
    albedo = albedo*(1 - tinted) + stubble*tinted
    del tinted
    # Pockets: the mouth's is deep red; the lids' inner side and the corner of the eye are pale pink, never saturated.
    albedo[pocket] = cal['dermal']*np.array([.62, .3, .3])
    albedo[pocket & (row > .075)] = np.exp(base)*np.array([1., .86, .88])
    # The inside of the lips, which no painting shows: the lips' own colour, a little deeper.
    lip = interpolate(*grid, head.triangles, head.features[points, 2:4])
    vermilion = np.median(albedo[(lip[..., 0] > .8) & (have > .8)], 0)
    inner = smoothstep(-lip[..., 1], .1, .5)*(1 - have)
    albedo = albedo*(1 - inner[..., None]) + inner[..., None]*vermilion*np.array([.82, .7, .72])*(1 + .5*grown[..., None]*channel)
    # The broad colour of the old projection at the paintings' cameras, which is the accepted look of each person: match.py measured
    # how the map drawn in the player differs from it (smooth, in stops per colour) and the map takes that difference back.
    matched = MATCH/f'{key}.npz'
    if matched.exists() and '--plain' not in sys.argv:
        field = np.load(matched)['stops']
        albedo = albedo*np.exp2(grow(field.astype(np.float32), size))
        said(f'matched to the old projection: mean {np.abs(field).mean():.3f} stops, most {np.abs(field).max():.2f}')
    # Two rules for single places, applied to the finished colour (no bands, so no halos), outside lips, brows and beard:
    # the cold rim light. Skin lit by it is greyer and bluer than this person's skin ever is; such a place keeps its brightness and
    # takes back the person's own hue. And nothing on a head is bluer or greener than grey.
    lips_wide = np.clip(blur(np.maximum(lip_mask, ellipse(size, *KEEP['lips'])), 1.5*MM*size)*1.5, 0, 1)
    free = (1 - np.maximum.reduce([pigment, scalp, lips_wide]))[..., None]
    # Round the eye's opening the paintings show lashes, liner, the white of the eye and the iris, and the lid's edge never lies
    # exactly where it was painted. Within reach of the lid margins bare skin is neither much darker nor lighter than the tone around it.
    around = np.exp(grow(tone, size))
    ring = smoothstep(blur(interpolate(*grid, head.triangles, at_ring[points, None])[..., 0], 2.5*MM*size), .02, .12)[..., None]
    ratio = (luma(albedo)/np.maximum(luma(around), 1e-4))[..., None]
    albedo = albedo*(1 - ring) + albedo*(np.clip(ratio, .4, 1.4)/np.maximum(ratio, 1e-4))*ring
    del around, ring, ratio
    own = np.exp(base); own = own/(own@LUMA)
    level = luma(albedo)[..., None]
    redness = np.log((albedo[..., 0:1] + .004)/(albedo[..., 2:3] + .004))
    usual = np.log(own[0]/own[2])
    cold = smoothstep(usual - redness, COLD_FROM, COLD_FROM + .25)*free
    albedo = albedo*(1 - cold) + level*own*cold
    albedo[..., 1:] = np.minimum(albedo[..., 1:], albedo[..., :1])
    del level, redness, cold, free
    albedo = np.clip(albedo, 0, 1)
    # Fill the chart's gutters with the nearest skin, so that filtering never reads emptiness.
    nearest_index = nd.distance_transform_edt(~covered, return_distances=False, return_indices=True)
    albedo = albedo[nearest_index[0], nearest_index[1]]
    if full > size:
        albedo = sharpen(albedo, [x for x in sources if x.sharp > 1.5], head, full, 1 - np.maximum(scalp, at_cut))
        said(f'sharpened to {full}')
    height = luma(fine); height = height - blur(height, 1.5*MM*size)
    relief = np.stack([np.clip(.5 + 1.6*height, 0, 1), scalp, have + have_other], -1)
    relief = relief[nearest_index[0], nearest_index[1]]
    encoded = np.where(albedo <= .0031308, albedo*12.92, 1.055*albedo**(1/2.4) - .055)
    Image.fromarray((encoded*255 + .5).astype(np.uint8)).save(OUT/f'{key}-skin.jpg', quality=94, subsampling=0)
    # The relief map stays at the working size: its finest waves are 0.3 mm, and it costs a quarter of the memory.
    fine_picture = Image.fromarray((relief*255 + .5).astype(np.uint8))
    fine_picture.save(OUT/f'{key}-skin-fine.png')
    layers = {}
    if 'soot' in person:
        # The mark as a layer: what the painting with it has less of than the same painting without it, inside the mark's zone.
        soot = person['soot']
        pair = [Source(head, cal, groom, dict(file=soot[which], view=soot['view'], even=True, sharp=1.), grid, size, keep, np.maximum(brows, beard), marks*0, near_eye)
                for which in ('worn', 'clean')]
        ratio = blur((np.exp(pair[0].log) + .002)/(np.exp(pair[1].log) + .002), .3*MM*size)
        inside = marks*np.minimum(pair[0].seen, pair[1].seen)
        layer = (1 + inside[..., None]*(np.clip(ratio, .08, 1) - 1))[nearest_index[0], nearest_index[1]]
        Image.fromarray((layer*255 + .5).astype(np.uint8)).save(OUT/f'{key}-skin-soot.png')
        layers['soot'] = f'{key}-skin-soot.png'
        del pair, ratio, layer
    import json
    (OUT/f'{key}-skin.json').write_text(json.dumps({'size': full, 'colour': f'{key}-skin.jpg', 'fine': f'{key}-skin-fine.png', 'chart': f'{key}-skin.bin',
                                                      'layers': layers, 'paintings': [x.name for x in sources],
                                                      **({'relief': f'{key}-skin-relief.png'} if (OUT/f'{key}-skin-relief.png').exists() else {})}, indent=1))
    a, b, wrong = head.point_uv_sets()
    packed = np.zeros((len(head.position), 4), np.float32); packed[:SKIN_POINTS] = np.c_[a, b]
    (OUT/f'{key}-skin.bin').write_bytes(packed.tobytes())
    said(f'written; {wrong} triangles lie across two cuts')

    if debug:
        folder = Path(debug); folder.mkdir(parents=True, exist_ok=True)
        view = lambda x: Image.fromarray((np.clip(x, 0, 1)*255).astype(np.uint8)).resize((1024, 1024), Image.BILINEAR)
        srgb = lambda x: np.where(x <= .0031308, x*12.92, 1.055*np.clip(x, 1e-6, 1)**(1/2.4) - .055)
        for name, source in ((Path(x.name).stem, x) for x in sources):
            view(srgb(np.exp(source.log))).save(folder/f'{key}-{name}-reflectance.jpg', quality=88)
            view(np.stack([source.skin, source.skin*0, source.skin*0], -1)).save(folder/f'{key}-{name}-skin.jpg', quality=88)
        view(srgb(np.exp(grow(tone, 1024)))).save(folder/f'{key}-tone.jpg', quality=88)
        view(np.stack([have, have_other, from_turn*have], -1)).save(folder/f'{key}-where.jpg', quality=88)
        view(np.stack([scalp, keep, one_sided], -1)).save(folder/f'{key}-zones.jpg', quality=88)
        view(srgb(albedo)).save(folder/f'{key}-albedo.jpg', quality=90)
        for name, part in parts.items(): view(part).save(folder/f'{key}-{name}.jpg', quality=90)


if __name__ == '__main__':
    arguments = [a for a in sys.argv[1:] if a in PEOPLE]
    option = lambda name, default=None: sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default
    for who in arguments or PEOPLE:
        bake(who, int(option('--size', 4096)), option('--debug'))
