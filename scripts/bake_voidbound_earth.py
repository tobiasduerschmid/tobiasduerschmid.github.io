#!/usr/bin/env python3
"""Draw the sharp sheets of a view of Earth from NASA's full-size maps.

  python3 scripts/bake_voidbound_earth.py departure <folder with the maps> [output folder] [ground] [weather]

With "weather" at the end only the clouds are drawn again, with "ground" all the rest.

The folder holds day-<square>, night-<square>, heights, april and, for the day whose
weather a view shows, the cloud picture named below.

The maps are not part of the repository. assets/voidbound/credits.txt names them, with the
folder in which this script looks for each. A folder holds one picture. That of a day of
weather is called picture.jpg.
js/voidbound/earth-views.mjs holds the view and says which point of the globe lies
where on its sheet, js/voidbound/earth-layers.mjs how the film reads the result.
"""
import glob
import hashlib
import json
import pathlib
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None
root = pathlib.Path(__file__).resolve().parent.parent
name, maps = sys.argv[1], pathlib.Path(sys.argv[2])
output = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else root / 'assets/voidbound/earth'
parts = sys.argv[4:] or ['ground', 'weather']

# Satellite pictures of the real sky, chosen for a few large systems beside clear coasts.
# box:   west, south, east, north of the pictures
# reach: west, south, east, north of the maps a wide view reads. It sees far round the globe, and
#        a sharp map of the whole Earth would not fit into the memory
# days:  the weather of a view. More than one day may meet in it, each where it is best.
#   seams: where two passes of the satellite meet, an hour and a half apart. Latitude and
#          longitude of points along each
#   clear: places where the clouds are thinned out, so that one recognizes the ground:
#          latitude, longitude, radius in degrees, how much thickness goes
#   only:  places to which a day is limited: latitude, longitude, radius in degrees, how
#          much of the thickness stays
#   above: clouds thinner than this do not count, so that a closed deck breaks up into its
#          thick parts
#   shift: how many degrees to the north and to the east the weather is moved
SKIES = {
    'departure': {
        'reach': (-80, -24, 80, 84),
        'box': (-20, 26, 48, 72),
        'days': [
            {'folder': 'clouds-europe-2019-07-23', 'above': .27,
             'seams': [[(60, -19.8), (56.9, -17.6), (50.9, -14.6), (44.2, -11.6), (38.9, -9.6), (31.5, -7.2), (26, -5.2)]],
             'clear': [(55, 26, 15, .46), (34, -8, 6, .45), (45.3, 9.6, 3, .8)]},
            {'folder': 'clouds-europe-2019-06-13',
             'above': .12, 'only': [(38, -16, 9, 1), (41.5, 3.5, 5, 1), (47.5, 3.5, 7, .9), (42.5, -4, 4, 1)], 'clear': [(48.7, 2.3, 2.5, .7), (51.5, 0, 2.5, .6), (45.3, 9.6, 3, .8)]},
            {'folder': 'clouds-europe-2019-10-13', 'above': .3, 'only': [(33.5, 3, 5, .8)]},
        ],
    },
    'lost': {
        'box': (-130, 15, -56, 56),
        'days': [
            {'folder': 'clouds-usa-2020-10-06', 'above': .13,
             'clear': [(33.5, -118, 4.5, .8), (37.8, -122, 3, .9), (30, -89, 5, .75), (26.5, -81, 3, .8), (26, -92, 7, .05),
                       (33.8, -84, 3, .8), (41, -74, 3, .8), (41.8, -87.6, 3, .8), (30.8, -82.5, 4, .7), (20.5, -89, 6, 1), (22.5, -99, 5, .6), (52, -105, 9, .36)]},
            # A front over the Plains and broken fields over the Rocky Mountains.
            {'folder': 'clouds-usa-2020-04-16', 'above': .92, 'only': [(41, -97, 7, .66)], 'clear': [(41.8, -87.6, 3, .8)]},
            {'folder': 'clouds-usa-2019-04-21', 'above': .84, 'only': [(42.5, -110, 6, .85)]},
            # Small clouds of the open Atlantic as fair weather over the Southeast.
            {'folder': 'clouds-usa-2020-10-06', 'shift': (2, -20), 'above': .15, 'only': [(34, -88, 6, .9)], 'clear': [(33.8, -84.4, 2, .6)]},
        ],
    },
}

# Gas burns at these wells, brighter than a city. The map shows each as a solid spot.
FLARES = [(19.4, -92.2, 1.2), (31.7, 6, 1.4), (28.8, 9.6, 1.4), (29.5, 5.5, 1)]

# Latitude and longitude of every texel, from the film's own geometry.
GRID = '''
import { writeFileSync } from 'node:fs';
import { earthViews, globePoint, groundAt, mapRegion, sheetBends, sheetSpot, viewRotation } from '%s/js/voidbound/earth-views.mjs';
import { sheetSize } from '%s/js/voidbound/earth-layers.mjs';
const view = earthViews['%s'], bends = sheetBends(view.window), rotation = viewRotation(view);
const [width, height] = sheetSize(view, 4096).map(size => size * %d), grid = new Float32Array(2 * width * height);
for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
  grid.set(groundAt(view, globePoint(view, sheetSpot(bends, (x + .5) / width, 1 - (y + .5) / height)), rotation), 2 * (y * width + x));
}
writeFileSync('%s', grid);
console.log(JSON.stringify({ width, height, region: mapRegion(view), file: view.sheets }));
'''


def smoothstep(low, high, x):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def mosaic(kind, region, degrees):
    """The region of a map that comes in squares of 90 degrees, A1 at the north-west."""
    west, east, south, north = (region[side] for side in ('west', 'east', 'south', 'north'))
    # The squares take minutes to open. Keep what a second run would need again.
    kept = pathlib.Path(tempfile.gettempdir()) / f'earth-{kind}-{west}-{east}-{south}-{north}-{degrees}.npy'
    if kept.exists():
        return np.load(kept)
    size = lambda span: round(span * degrees)
    picture = np.zeros((size(north - south), size(east - west), 3), np.uint8)
    for column, letter in enumerate('ABCD'):
        for row, number in enumerate('12'):
            left, top = -180 + 90 * column, 90 - 90 * row
            box = max(west, left), min(east, left + 90), max(south, top - 90), min(north, top)
            if box[0] >= box[1] or box[2] >= box[3]:
                continue
            files = glob.glob(str(maps / f'{kind}-{letter}{number}' / '*.jpg'))
            if files:
                part, corner = Image.open(files[0]), (left, top)
            else:
                # At the far edge of a view the coarse map of the film is enough.
                print('No sharp map', kind, letter + number, flush=True)
                part, corner = Image.open(root / f'assets/voidbound/earth-{kind}.webp'), (-180, 90)
            scale = part.width / (90 if files else 360)
            corners = [(box[0] - corner[0]) * scale, (corner[1] - box[3]) * scale, (box[1] - corner[0]) * scale, (corner[1] - box[2]) * scale]
            part = part.convert('RGB').resize((size(box[1] - box[0]), size(box[3] - box[2])), Image.BOX if files else Image.BICUBIC, corners)
            picture[size(north - box[3]):size(north - box[2]), size(box[0] - west):size(box[1] - west)] = np.asarray(part)
    np.save(kept, picture)
    return picture


def smaller(picture):
    rows, columns = picture.shape[0] // 2 * 2, picture.shape[1] // 2 * 2
    part = picture[:rows, :columns].astype(np.uint16)
    return ((part[::2, ::2] + part[1::2, ::2] + part[::2, 1::2] + part[1::2, 1::2] + 2) // 4).astype(np.uint8)


class Map:
    """A picture of the region with its smaller copies, read at latitudes and longitudes."""

    def __init__(self, picture, region, degrees):
        self.levels = [picture if picture.ndim == 3 else picture[..., None]]
        self.region, self.degrees = region, degrees
        for _ in range(4):
            self.levels.append(smaller(self.levels[-1]))

    def at(self, lat, lon, spacing):
        level = np.clip(np.round(np.log2(np.maximum(spacing * self.degrees, 1))), 0, len(self.levels) - 1).astype(int)
        result = np.empty(lat.shape + (self.levels[0].shape[2],), np.float32)
        for i, picture in enumerate(self.levels):
            chosen = level == i
            if not chosen.any():
                continue
            scale = self.degrees / 2 ** i
            x = np.clip((lon[chosen] - self.region['west']) * scale - .5, 0, picture.shape[1] - 1.001)
            y = np.clip((self.region['north'] - lat[chosen]) * scale - .5, 0, picture.shape[0] - 1.001)
            left, top = x.astype(int), y.astype(int)
            a, b = (x - left)[:, None], (y - top)[:, None]
            result[chosen] = ((picture[top, left] * (1 - a) + picture[top, left + 1] * a) * (1 - b)
                              + (picture[top + 1, left] * (1 - a) + picture[top + 1, left + 1] * a) * b)
        return result


def by_rows(function, *pictures, step=1024):
    return np.concatenate([function(*(picture[i:i + step] for picture in pictures)) for i in range(0, len(pictures[0]), step)])


# The same rules as openWater, shallowWater and cityLight in earth-views.mjs.
def water_and_bank(ground):
    red, green, blue = (ground[..., i].astype(np.float32) / 255 for i in range(3))
    water = np.maximum(smoothstep(.007, .052, blue - red), 1 - smoothstep(.05, .1, np.maximum(red, green)))
    bank = smoothstep(.10, .34, np.maximum(green, blue)) * (1 - smoothstep(.16, .34, red)) * water
    return np.stack([water * 255, bank * 255], -1).round().astype(np.uint8)


def lamps(night):
    """How bright the lamps are, from 0 to 255. A busy city is white on the map and a village amber:
    its red is full long before its blue is, so only the three together tell a centre from its suburbs."""
    red, green, blue = (night[..., i].astype(np.float32) / 255 for i in range(3))
    level = np.maximum(0, .3 * red + .35 * green + .35 * blue - .10) / .9
    # The map draws a wide glow around the lamps, and deserts and ice in blue moonlight.
    return (level * smoothstep(.02, .20, level) * smoothstep(-.05, 0, red - blue) * 255).round().astype(np.uint8)


def lamp_map(region):
    """The lamps of a region with all the detail of the map, 240 texels per degree."""
    degrees = 240
    kept = pathlib.Path(tempfile.gettempdir()) / 'earth-lamps-{west}-{east}-{south}-{north}.npy'.format(**region)
    if kept.exists():
        return Map(np.load(kept), region, degrees)
    west, east, south, north = (region[side] for side in ('west', 'east', 'south', 'north'))
    grey = np.zeros((round((north - south) * degrees), round((east - west) * degrees)), np.uint8)
    for column, letter in enumerate('ABCD'):
        left = -180 + 90 * column
        box = max(west, left), min(east, left + 90), max(south, 0), north
        files = glob.glob(str(maps / f'night-{letter}1' / '*.jpg'))
        if box[0] >= box[1] or not files:
            continue
        square = Image.open(files[0])
        for top in range(0, round((box[3] - box[2]) * degrees), 1024):
            bottom = min(top + 1024, round((box[3] - box[2]) * degrees))
            first = round((90 - box[3]) * degrees)
            strip = square.crop((round((box[0] - left) * degrees), first + top, round((box[1] - left) * degrees), first + bottom))
            at = round((north - box[3]) * degrees) + top
            grey[at:at + strip.height, round((box[0] - west) * degrees):][:, :strip.width] = lamps(np.asarray(strip))
    np.save(kept, grey)
    return Map(grey, region, degrees)


def slopes(heights, region, degrees):
    """Rise to the east and to the north. A rise of one in five fills the scale."""
    metres = heights.astype(np.float32) * 6400 / 255
    # The map has steps of 25 metres. Round them off.
    for _ in range(3):
        for axis in (0, 1):
            metres = (np.roll(metres, 1, axis) + 2 * metres + np.roll(metres, -1, axis)) / 4
    texel = 111195 / degrees
    lat = region['north'] - (np.arange(len(metres)) + .5) / degrees
    north, east = np.gradient(metres)
    rise = np.stack([east / (texel * np.cos(np.radians(lat)))[:, None], -north / texel], -1)
    return (127.5 + 127.5 * np.clip(rise * 5, -1, 1)).round().astype(np.uint8)


def whole_map(folder, region, mode):
    """A region of a map of the whole Earth with 60 texels per degree."""
    picture = np.asarray(Image.open(next((maps / folder).glob('*.jpg'))).convert(mode))
    box = [round(v * 60) for v in (90 - region['north'], 90 - region['south'], region['west'] + 180, region['east'] + 180)]
    return picture[box[0]:box[1], box[2]:box[3]].copy()


def blurred(picture, radius):
    grey = Image.fromarray((picture * 255).round().clip(0, 255).astype(np.uint8))
    return np.asarray(grey.filter(ImageFilter.GaussianBlur(radius))).astype(np.float32) / 255


def fray(shape, texels):
    """Slow random waves around 0, always the same ones, so that no border follows a drawn line."""
    coarse = np.random.default_rng(1).random((shape[0] // texels + 2, shape[1] // texels + 2), np.float32)
    waves = np.asarray(Image.fromarray(coarse).resize((shape[1], shape[0]), Image.BICUBIC))
    return waves - .5


def near(place, lon, lat, waves):
    """1 at a place, 0 beyond its radius. The border wanders by some hundred kilometres."""
    south, east, radius, amount = place
    away = np.hypot((lon - east) * np.cos(np.radians(south)), lat - south)
    return amount * (1 - smoothstep(.35, 1.3, (away + waves) / radius))


def thinned(thickness, lon, lat, box, day, degrees):
    """Clouds shrink from their borders inwards towards the end of the picture, a seam or a place to keep clear."""
    west, south, east, north = box
    waves = 4 * fray(lon.shape, 3 * degrees) + 2 * fray(lon.shape, degrees) + 1.5 * fray(lon.shape, degrees // 3)
    edge = np.minimum(np.minimum(lon - west, east - lon), np.minimum(lat - south, north - lat))
    loss = 1 - smoothstep(1, 6, edge + waves) * smoothstep(.2, 1.5, edge)
    for seam in day.get('seams', []):
        lats, lons = zip(*sorted(seam))
        away = np.abs(lon - np.interp(lat, lats, lons)) * np.cos(np.radians(lat))
        # Beyond its ends the seam fades, too.
        beyond = np.maximum(0, np.maximum(lats[0] - lat, lat - lats[-1]))
        away = np.hypot(away, beyond)
        loss = np.maximum(loss, 1 - smoothstep(0, 4, away + waves) * smoothstep(0, 1, away))
    for place in day.get('clear', []):
        loss = np.maximum(loss, near(place, lon, lat, waves))
    if 'only' in day:
        loss = np.maximum(loss, 1 - np.max([near(place, lon, lat, waves) for place in day['only']], axis=0))
    return np.clip(thickness - loss, 0, 1)


# Texels per degree of the clouds, all that the satellite's picture holds.
cloud_detail = 100


def clouds(weather, box, day, april):
    """Thickness of the clouds of one day from 0 to 1. A cloud is greyer and brighter than the clear ground below it."""
    west, south, east, north = box
    file = maps / weather['folder'] / 'picture.jpg'
    region = dict(west=west, south=south, east=east, north=north)
    degrees, fine = cloud_detail, cloud_detail // 50
    size = (east - west) * degrees, (north - south) * degrees
    sky = np.asarray(Image.open(file).convert('RGB').resize(size, Image.BOX)).min(-1).astype(np.float32) / 255
    lon, lat = np.meshgrid(west + (np.arange(size[0]) + .5) / degrees, north - (np.arange(size[1]) + .5) / degrees)
    lon, lat = lon.astype(np.float32), lat.astype(np.float32)
    spacing = np.full(lat.shape, 1 / degrees)
    ground = day.at(lat, lon, spacing)
    water = ground[..., 3] / 255
    clear = np.maximum(ground[..., :3].min(-1), april.at(lat, lon, spacing)[..., :3].min(-1)) / 255
    # The Sun's glint paints wide pale bands on the sea. Clouds stand out from them.
    grey = Image.fromarray((blurred(sky, 2 * fine) * 255).astype(np.uint8))
    shrunk = grey.resize((size[0] // (8 * fine), size[1] // (8 * fine)), Image.BOX).filter(ImageFilter.MinFilter(9))
    # Whatever is brighter than the glint is a closed deck of clouds.
    haze = np.minimum(blurred(np.asarray(shrunk.resize(size, Image.BILINEAR)) / 255, 40 * fine), .3)
    below = np.where(water > .5, np.maximum(clear, haze), clear) + .06
    # In proportion to the brightness, so that thin borders stay thin and thick clouds keep
    # their relief. White is as thick over a dark sea as over sand.
    thickness = np.clip((sky - below) / np.maximum(.1, .95 - below), 0, 1)
    above = weather.get('above', 0)
    thickness = np.clip((thickness - above) / (1 - above), 0, 1)
    up, right = (step * degrees for step in weather.get('shift', (0, 0)))
    thickness = np.roll(thickness, (-up, right), (0, 1))
    thickness = thinned(thickness, lon, lat, box, weather, degrees)
    # Haze surrounds every bank.
    around = np.maximum(blurred(thickness, 5 * fine), .8 * blurred(thickness, 14 * fine))
    return np.maximum(thickness, .55 * around)


def whole_sky(view, day, april):
    """The weather of a view. Where two days meet, both have thinned out."""
    west, south, east, north = box = SKIES[view]['box']
    thickness = np.max([clouds(weather, box, day, april) for weather in SKIES[view]['days']], axis=0)
    return Map((thickness * 255).round().astype(np.uint8), dict(west=west, south=south, east=east, north=north), cloud_detail)


def as_flames(light, grid):
    """Burning gas as a small bright core in a wide glow."""
    for south, east, radius in FLARES:
        away = np.hypot(grid[..., 0] - south, (grid[..., 1] - east) * np.cos(np.radians(south)))
        inside = 1 - smoothstep(.6 * radius, radius, away)
        if not inside.any():
            continue
        glow = blurred(light / 255, 10) * 255
        light = light + inside * (np.maximum(.30 * glow, light * smoothstep(.72, 1.02, glow / max(1, (glow * inside).max()))) - light)
    return light


def several_rays(grid, rows, columns):
    """The places that a few rays through every texel meet, and how far apart they lie."""
    down, across = np.gradient(grid, axis=0), np.gradient(grid, axis=1)
    narrow = np.cos(np.radians(grid[..., 0]))
    length = lambda step: np.hypot(step[..., 0], step[..., 1] * narrow)
    spacing = np.maximum(length(down) / rows, length(across) / columns)
    for row in range(rows):
        for column in range(columns):
            spot = grid + down * ((row + .5) / rows - .5) + across * ((column + .5) / columns - .5)
            yield spot[..., 0], spot[..., 1], spacing


def on_sheet(grid, read, planes, rows=4, columns=3, step=128):
    """What a function of latitude, longitude and spacing holds under every texel, as the mean of
    several rays. Towards the horizon a texel is long and thin."""
    height, width = grid.shape[:2]
    result = np.zeros((height, width, planes), np.float32)
    for top in range(0, height, step):
        # One more row on both sides, so that the slopes fit together.
        first = max(0, top - 1)
        inner = slice(top - first, top - first + min(step, height - top))
        for lat, lon, spacing in several_rays(grid[first:top + step + 1], rows, columns):
            result[top:top + step] += read(lat[inner], lon[inner], spacing[inner]) / (rows * columns)
    return result


def weather_sheet(sheet, raw):
    """The clouds as the sheet shows them."""
    width, height, region = sheet['width'], sheet['height'], sheet['region']
    grid = np.fromfile(raw, np.float32).reshape(height, width, 2)
    ground = mosaic('day', region, 60)
    day = Map(np.concatenate([ground, by_rows(water_and_bank, ground)], -1), region, 60)
    weather = whole_sky(name, day, Map(whole_map('april', region, 'RGB'), region, 60))
    box = weather.region

    def read(lat, lon, spacing):
        held = (lon > box['west']) & (lon < box['east']) & (lat > box['south']) & (lat < box['north'])
        return weather.at(lat, lon, spacing) * held[..., None]
    return Image.fromarray(on_sheet(grid, read, 1)[..., 0].round().clip(0, 255).astype(np.uint8))


# The lamps are the finest thing one sees at night. Their sheet is twice as fine as the others.
lamps_finer = 2


def lamp_sheet():
    sheet, raw = geometry(lamps_finer)
    grid = np.fromfile(raw, np.float32).reshape(sheet['height'], sheet['width'], 2)
    kept = pathlib.Path(tempfile.gettempdir()) / f"earth-lamps-{name}-{hashlib.sha1(raw.read_bytes()).hexdigest()[:12]}.npy"
    if not kept.exists():
        np.save(kept, on_sheet(grid, lamp_map(sheet['region']).at, 1)[..., 0])
    return as_flames(np.load(kept), grid)


# Texels per degree of the sharp maps: half of what they hold, and still more than one texel of the sheet.
sharpness = 120


def sampled(sheet, raw, kept):
    """The maps as the sheet shows them."""
    width, height, region = sheet['width'], sheet['height'], sheet['region']
    grid = np.fromfile(raw, np.float32).reshape(height, width, 2)
    print(name, width, 'x', height, region, flush=True)

    ground = mosaic('day', region, sharpness)
    day = Map(np.concatenate([ground, by_rows(water_and_bank, ground)], -1), region, sharpness)
    del ground
    heights = whole_map('heights', region, 'L')
    april = Map(whole_map('april', region, 'RGB'), region, 60)
    relief = Map(np.concatenate([heights[..., None], slopes(heights, region, 60)], -1), region, 60)
    print('maps ready', flush=True)

    everything = on_sheet(grid, lambda *spot: np.concatenate([part.at(*spot) for part in (day, relief, april)], -1), 11)
    colours, land, spring = everything[..., :5], everything[..., 5:8], everything[..., 8:]

    # The ground is that of July. High mountains keep the snow of April.
    metres = land[..., 0] * 6400 / 255
    snow = smoothstep(110, 190, spring.min(-1)) * smoothstep(700, 1500, metres)
    colours[..., :3] += snow[..., None] * (spring - colours[..., :3])
    np.savez(kept, colours=colours, metres=metres, slope=land[..., 1:])
    return np.load(kept)


def ground_sheets(sheet, raw, light):
    """The colour of the ground, and the grey planes with light, water, level and slopes."""
    width, height = sheet['width'], sheet['height']
    # Reading the maps is the slow part. Do it again only for another view.
    kept = pathlib.Path(tempfile.gettempdir()) / f"earth-{name}-{hashlib.sha1(raw.read_bytes()).hexdigest()[:12]}.npz"
    samples = np.load(kept) if kept.exists() else sampled(sheet, raw, kept)
    colours, metres, slope = (samples[part] for part in ('colours', 'metres', 'slope'))
    water, bank = colours[..., 3] / 255, colours[..., 4] / 255
    level = water * .49 * bank + (1 - water) * np.minimum(1, .55 + .45 * metres / 4500)
    half = lambda values: np.asarray(Image.fromarray(values.round().clip(0, 255).astype(np.uint8)).resize((width // 2, height // 2), Image.BOX))
    grey = np.zeros((4 * height + height // 2, width), np.uint8)
    grey[:height] = light.reshape(height, lamps_finer, width, lamps_finer).mean((1, 3)).round()
    grey[height:2 * height] = (water * 255).round()
    grey[2 * height:3 * height] = slope[..., 0].round()
    grey[3 * height:4 * height] = slope[..., 1].round()
    grey[4 * height:, :width // 2] = half(level * 255)
    return {'ground': (Image.fromarray(colours[..., :3].round().astype(np.uint8)), 92), 'planes': (Image.fromarray(grey), 87)}


def geometry(finer=1):
    """Size, region and name of a view's sheet, and a file with the place under every texel."""
    raw = pathlib.Path(tempfile.gettempdir()) / f'earth-grid-{name}-{finer}.tmp'
    reply = subprocess.run(['node', '--input-type=module', '-e', GRID % (root, root, name, finer, raw)], capture_output=True, text=True, check=True)
    sheet = json.loads(reply.stdout)
    # What lies beyond the reach of a wide view is drawn out into the haze of the horizon.
    pick = dict(west=max, south=max, east=min, north=min)
    for side, limit in zip(('west', 'south', 'east', 'north'), SKIES[name].get('reach', ())):
        sheet['region'][side] = pick[side](limit, sheet['region'][side])
    return sheet, raw


def main():
    output.mkdir(parents=True, exist_ok=True)
    sheet, raw = geometry()
    pictures = {}
    if 'weather' in parts:
        pictures['weather'] = weather_sheet(sheet, raw), 80
    if 'ground' in parts:
        light = lamp_sheet()
        pictures.update(ground_sheets(sheet, raw, light))
        pictures['lamps'] = Image.fromarray(light.round().clip(0, 255).astype(np.uint8)), 82
    for kind, (picture, quality) in pictures.items():
        # Small devices do without the fine lamps. The planes hold them, too.
        for suffix, scale in {'lamps': [('', 1)], 'weather': [('', 1), ('-half', 4)]}.get(kind, [('', 1), ('-half', 2)]):
            file = output / f"{sheet['file']}-{kind}{suffix}.webp"
            picture.resize((picture.width // scale, picture.height // scale), Image.LANCZOS if kind == 'ground' else Image.BOX).save(file, quality=quality, method=6)
            print(file, file.stat().st_size, 'bytes', flush=True)


main()
