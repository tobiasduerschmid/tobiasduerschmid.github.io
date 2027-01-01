#!/usr/bin/env python3
"""Measures, in the player's own picture, what a face still lacks against its painting, and hands it to the bake.

  cd tmp/stargazer-interludes/clip-5
  uv run -q --with scipy --with numpy --with pillow python sketches/tools/sets/complexion/skin_map/likeness_match.py <folder> <key...> [--more] [--draw] [--port 4796]
  then bake again: bake.py multiplies the stored field (film/crew-check/skin-match/<key>.npz) into the map.

--draw first draws the bald, clean head with the trial map (`&skin=try&bald`) at both painting cameras into <folder>/bald-<key>-<view>.jpg.
--more adds to the stored field (a second round on a map baked with the first); without it the field starts new (map baked with --plain).

Why: the fitted light that the bake divides out has nine terms a colour. It knows no cast shadow, no hollow of a cheek, no socket, and the
player's many corrections flatten the face once more. So the head drawn at the painting's own camera in the painting's own light still
differs from the painting. That difference (painting over head, in stops of scene light) is the missing colour and modelling, whatever
caused it. It is carried into the chart and split by width:
  wider than WIDE_MM   mostly light. Only what both halves of the face share is kept, WIDE_KEPT of its brightness; the hue in full.
  FINE_MM to WIDE_MM   hollows, folds, blood, sun spots: kept; where the halves differ and it is wider than 5 mm, half of the difference.
  finer                not measured here (the head and the painting coincide only to about a millimetre): the bake takes it from the paintings.
Bright differences are capped low: the painting's shine is light, not pigment.
Hair, brows, beard, the lid margins, Mara's soot and everything a camera sees at a slant are left out and filled softly from around.
"""
import json, sys, urllib.parse, urllib.request
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import Head, View, camera, rasterize, interpolate, SKIN_POINTS, CLIP
from sources import undeveloped, SOURCES

MATCH = CLIP/'film/crew-check/skin-match'
PAINTINGS = {'sophia': ('clean/sophia-front-clean.png', 'clean/sophia-three-quarter-clean.png'),
             'mara': ('clean/mara-front-clean.png', 'clean/mara-three-quarter-clean.png'),
             'malik': ('pilot-master.png', 'malik-turn.png'), 'captain': ('captain-master.png', 'captain-turn.png')}
SIZE = 1024
MM = .0048
WIDE_MM, FINE_MM = 14., 1.
WIDE_KEPT = .6
BRIGHTER, WIDE_BRIGHTER, DARKER = .22, .2, .6       # stops
TURN_SAYS = .35          # the turned painting counts this much where the front one sees the place too
LUMA = np.array([.2126, .7152, .0722], np.float32)


def smoothstep(x, a, b):
    t = np.clip((x - a)/(b - a), 0, 1)
    return t*t*(3 - 2*t)


def draw(folder, key, view, port):
    page = f'/lab/clip5.html?script=/assets/clip5/rehearsal.json&actor={key}&compare={view}&clean&bald&skin=try'
    url = f'http://127.0.0.1:{port}/still?' + urllib.parse.urlencode(dict(page=page, at=13.8, fine=2, w=3456, out=str(folder/f'bald-{key}-{view}.jpg')))
    got = json.load(urllib.request.urlopen(url, timeout=900))
    if 'failed' in got or any('Shader Error' in x or 'not valid' in x for x in got.get('said', [])): raise RuntimeError(str(got)[:1500])


def light(picture):
    """Scene light before the film curve, of a square picture."""
    w, h = picture.size
    picture = picture.crop((w//2 - h//2, 0, w//2 + h//2, h)).resize((1944, 1944), Image.LANCZOS)
    s = np.asarray(picture, np.float32)/255
    s = np.where(s <= .04045, s/12.92, ((s + .055)/1.055)**2.4)
    return undeveloped(np.clip(s, .002, .95)).astype(np.float32)


def painted(name):
    p = Image.open(SOURCES/name).convert('RGBA'); ground = Image.new('RGBA', p.size, (8, 22, 30, 255)); ground.alpha_composite(p)
    return light(ground.convert('RGB'))


def blur(x, mm):
    s = mm*MM*SIZE
    return nd.gaussian_filter(x, (s, s) + (0,)*(x.ndim - 2), mode='nearest')


def filled(field, weight, mm):
    """Weighted blur whose reach grows where little was measured."""
    out = np.zeros_like(field); have = np.zeros(weight.shape, np.float32)
    for reach in (mm, 2*mm, 4*mm, 8*mm):
        w = blur(weight, reach); value = blur(field*weight[..., None], reach)/np.maximum(w, 1e-5)[..., None]
        share = (1 - have)*smoothstep(w, .05, .4)
        out += value*share[..., None]; have += share
    return out, have


def match(key, folder, more):
    head = Head(key); grid = rasterize(head.chart, SIZE, last=~head.pockets()); points = slice(0, SKIN_POINTS)
    seen = np.load(MATCH/f'{key}-seen.npz')          # from paint.py: bare skin in each painting, without hair and lid margins
    lip = smoothstep(interpolate(*grid, head.triangles, head.features[points, 2:3])[..., 0], .15, .6)
    fields = []
    for name, view, (uv, trust) in zip(PAINTINGS[key], ('front', 'turn'), ((head.front_uv, head.features[:, 0]), (head.turning[:, :2], head.turning[:, 2]))):
        P, _ = camera(head.position[points], uv[points], trust[points])
        sight = View(P, head.position[points], head.triangles)
        facing = (sight.behind(head.position[points]) < .0015)*smoothstep(sight.cosine(head.position[points], head.normal[points]), .35, .7)
        where = interpolate(*grid, head.triangles, np.c_[uv[points], facing])
        at = [(1 - where[..., 1])*1944 - .5, where[..., 0]*1944 - .5]
        read = lambda pic: np.stack([nd.map_coordinates(nd.gaussian_filter(pic[..., c], 2), at, order=1, mode='nearest') for c in range(3)], -1)
        stops = np.log2((read(painted(name)) + .004)/(read(light(Image.open(folder/f'bald-{key}-{view}.jpg').convert('RGB'))) + .004))
        # Two millimetres and more inside the outline: at its border the painting shows rim light, the head something else.
        weight = where[..., 2]*seen[view]*np.maximum(smoothstep(blur(seen[view], 3.), .7, .95), lip)
        weight = weight*(np.abs(stops@LUMA) < 2.)
        fields.append((stops, weight))
        print(key, view, 'painting over head, stops: median', np.median(stops[weight > .5], 0).round(2), 'spread', float((stops@LUMA)[weight > .5].std().round(3)), flush=True)
    if np.abs(np.median(fields[0][0][fields[0][1] > .5], 0)).max() > .8: raise RuntimeError(key + ': the drawn head is nothing like the painting (a black picture or a broken map); nothing stored')
    (front, wf), (turn, wt) = fields
    # The turned painting has a hard orange key: its brightness level and its hue are not the person's.
    grey = turn@LUMA
    turn = (grey - np.average(grey, weights=wt + 1e-6))[..., None] + np.average(front, axis=(0, 1), weights=wf + 1e-6)
    wt = wt*(TURN_SAYS + (1 - TURN_SAYS)*(1 - smoothstep(wf, .1, .6)))*.8
    total = wf + wt
    stops = (front*wf[..., None] + turn*wt[..., None])/np.maximum(total, 1e-6)[..., None]
    weight = np.minimum(total, 1)
    measured, have = filled(stops, weight, FINE_MM)
    five, _ = filled(stops, weight, 5.); wide, wide_have = filled(stops, weight, WIDE_MM)
    split = lambda x: ((x@LUMA)[..., None], x - (x@LUMA)[..., None])
    both = lambda x: .5*(x + x[:, ::-1])
    wide_grey, wide_hue = split(both(wide))
    # What the whole face is redder or greyer than its painting is not a matter of place: it goes to all skin, unpainted skin too.
    whole = np.median((front - (front@LUMA)[..., None])[wf > .5], 0); wide_hue -= whole
    wide_grey = np.clip(WIDE_KEPT*wide_grey, -DARKER, WIDE_BRIGHTER)
    middle = five - wide; narrow = measured - five
    middle = both(middle) + .25*(middle - middle[:, ::-1])
    part_grey, part_hue = split(middle + narrow)
    part_grey = np.where(part_grey > 0, BRIGHTER*np.tanh(part_grey/BRIGHTER), DARKER*np.tanh(part_grey/DARKER))
    middle_grey = (blur(part_grey, 3.))*(1 - .7*lip[..., None])
    row = np.arange(SIZE)[:, None, None]/SIZE
    part_grey = part_grey - middle_grey*np.where(row < .3, 1., .6)
    part_hue = np.where(lip[..., None] > .5, part_hue, 0)
    field = np.clip(whole, -.35, .35) + (wide_grey + np.clip(wide_hue, -.1, .1))*np.minimum(wide_have, wide_have[:, ::-1])[..., None] + (part_grey + np.clip(part_hue, -.2, .2))*smoothstep(have, .5, 1)[..., None]*blur(smoothstep(weight, .1, .5), 1.5)[..., None]
    path = MATCH/f'{key}.npz'
    if more and path.exists():
        old = np.load(path)['stops'].astype(np.float32)
        if old.shape[0] != SIZE: old = nd.zoom(old, (SIZE/old.shape[0],)*2 + (1,), order=1)
        field = old + field
    field = np.clip(field, -.9, .5).astype(np.float32)
    np.savez_compressed(path, stops=field)
    print(key, 'field: mean size', float(np.abs(field@LUMA).mean().round(3)), 'least', float((field@LUMA).min().round(2)), 'most', float((field@LUMA).max().round(2)), flush=True)
    Image.fromarray((np.clip(.5 + field/2, 0, 1)*255).astype(np.uint8)).save(MATCH/f'{key}-field.png')


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    port = sys.argv[sys.argv.index('--port') + 1] if '--port' in sys.argv else '4796'
    if '--port' in sys.argv: args.remove(port)
    folder = Path(args[0]).resolve(); folder.mkdir(parents=True, exist_ok=True)
    for who in args[1:]:
        if '--draw' in sys.argv:
            for view in ('front', 'turn'): draw(folder, who, view, port)
        match(who, folder, '--more' in sys.argv)
