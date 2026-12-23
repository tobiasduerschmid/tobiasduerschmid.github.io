#!/usr/bin/env python3
"""Draw the sharp sheets of a view of Earth from NASA's full-size maps.

  python3 scripts/bake_voidbound_earth.py departure <folder with the maps> [output folder]

The folder holds day-<square>, night-<square>, heights, april and, for the day whose
weather a view shows, the cloud picture named below.

The maps are not part of the repository. assets/voidbound/credits.txt names them.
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

# Satellite pictures of the real sky, chosen for clear coasts: folder, west, south, east, north.
SKIES = {
    'departure': ('clouds-europe-2019-03-23', -20, 26, 48, 72),
    'lost': ('clouds-usa-2019-04-21', -130, 15, -56, 56),
}

# Latitude and longitude of every texel, from the film's own geometry.
GRID = '''
import { writeFileSync } from 'node:fs';
import { earthViews, globePoint, groundAt, mapRegion, sheetBends, sheetSpot, viewRotation } from '%s/js/voidbound/earth-views.mjs';
import { sheetSize } from '%s/js/voidbound/earth-layers.mjs';
const view = earthViews['%s'], bends = sheetBends(view.window), rotation = viewRotation(view);
const [width, height] = sheetSize(view, 4096), grid = new Float32Array(2 * width * height);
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
    red, blue = night[..., 0].astype(np.float32) / 255, night[..., 2].astype(np.float32) / 255
    return (np.maximum(0, red - .088) * smoothstep(-.05, 0, red - blue) * 255).round().astype(np.uint8)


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


def clouds(view, day, april):
    """Cover of the sky from 0 to 255. A cloud is greyer and brighter than the clear ground below it."""
    folder, west, south, east, north = SKIES[view]
    file = maps / folder / 'picture.jpg'
    if not file.exists():
        return None
    region = dict(west=west, south=south, east=east, north=north)
    degrees = 50
    size = (east - west) * degrees, (north - south) * degrees
    sky = np.asarray(Image.open(file).convert('RGB').resize(size, Image.BOX)).min(-1).astype(np.float32) / 255
    lon, lat = np.meshgrid(west + (np.arange(size[0]) + .5) / degrees, north - (np.arange(size[1]) + .5) / degrees)
    spacing = np.full(lat.shape, 1 / degrees)
    ground = day.at(lat, lon, spacing)
    water = ground[..., 3] / 255
    clear = np.maximum(ground[..., :3].min(-1), april.at(lat, lon, spacing)[..., :3].min(-1)) / 255
    # The Sun's glint paints wide pale bands on the sea. Clouds stand out from them.
    grey = Image.fromarray((blurred(sky, 2) * 255).astype(np.uint8))
    shrunk = grey.resize((size[0] // 8, size[1] // 8), Image.BOX).filter(ImageFilter.MinFilter(9))
    haze = blurred(np.asarray(shrunk.resize(size, Image.BILINEAR)) / 255, 40)
    excess = sky - np.where(water > .5, np.maximum(clear, haze), clear) - .07
    cover = smoothstep(.03, .5, excess)
    # Fade out before the picture ends.
    inside = np.minimum(np.minimum(lon - west, east - lon), np.minimum(lat - south, north - lat))
    cover *= smoothstep(.3, 4, inside)
    return Map((cover * 255).round().astype(np.uint8), region, degrees)


def sampled(sheet, raw, kept):
    """The maps as the sheet shows them."""
    width, height, region = sheet['width'], sheet['height'], sheet['region']
    grid = np.fromfile(raw, np.float32).reshape(height, width, 2)
    print(name, width, 'x', height, region, flush=True)

    # Half of what the maps hold, and still more than one texel of the sheet.
    degrees = 120
    ground = mosaic('day', region, degrees)
    day = Map(np.concatenate([ground, by_rows(water_and_bank, ground)], -1), region, degrees)
    del ground
    night = Map(by_rows(lamps, mosaic('night', region, degrees)), region, degrees)
    heights = whole_map('heights', region, 'L')
    april = Map(whole_map('april', region, 'RGB'), region, 60)
    weather = clouds(name, day, april)
    relief = Map(np.concatenate([heights[..., None], slopes(heights, region, 60)], -1), region, 60)
    print('maps ready', flush=True)

    # Each texel is the mean of several rays. Towards the horizon it is long and thin.
    down, across = np.gradient(grid, axis=0), np.gradient(grid, axis=1)
    narrow = np.cos(np.radians(grid[..., 0]))
    length = lambda step: np.hypot(step[..., 0], step[..., 1] * narrow)
    rows, columns = 4, 3
    spacing = np.maximum(length(down) / rows, length(across) / columns)
    colours, plane, land, spring, sky = (np.zeros((height, width, n), np.float32) for n in (5, 1, 3, 3, 1))
    for part in (slice(i, i + 128) for i in range(0, height, 128)):
        print(f'{part.start} of {height} rows', flush=True)
        for row in range(rows):
            for column in range(columns):
                spot = grid[part] + down[part] * ((row + .5) / rows - .5) + across[part] * ((column + .5) / columns - .5)
                lat, lon = spot[..., 0], spot[..., 1]
                colours[part] += day.at(lat, lon, spacing[part])
                plane[part] += night.at(lat, lon, spacing[part])
                land[part] += relief.at(lat, lon, spacing[part])
                spring[part] += april.at(lat, lon, spacing[part])
                if weather:
                    box = weather.region
                    held = (lon > box['west']) & (lon < box['east']) & (lat > box['south']) & (lat < box['north'])
                    sky[part] += weather.at(lat, lon, spacing[part]) * held[..., None]
    colours, plane, land, spring, sky = (values / (rows * columns) for values in (colours, plane, land, spring, sky))

    # The ground is that of July. High mountains keep the snow of April.
    metres = land[..., 0] * 6400 / 255
    snow = smoothstep(110, 190, spring.min(-1)) * smoothstep(700, 1500, metres)
    colours[..., :3] += snow[..., None] * (spring - colours[..., :3])
    np.savez(kept, colours=colours, plane=plane, metres=metres, slope=land[..., 1:], sky=sky)
    return np.load(kept)


def main():
    output.mkdir(parents=True, exist_ok=True)
    raw = pathlib.Path(tempfile.gettempdir()) / f'earth-grid-{name}.tmp'
    reply = subprocess.run(['node', '--input-type=module', '-e', GRID % (root, root, name, raw)], capture_output=True, text=True, check=True)
    sheet = json.loads(reply.stdout)
    width, height = sheet['width'], sheet['height']
    # Reading the maps is the slow part. Do it again only for another view.
    kept = pathlib.Path(tempfile.gettempdir()) / f"earth-{name}-{hashlib.sha1(raw.read_bytes()).hexdigest()[:12]}.npz"
    samples = np.load(kept) if kept.exists() else sampled(sheet, raw, kept)
    colours, plane, metres, slope, sky = (samples[part] for part in ('colours', 'plane', 'metres', 'slope', 'sky'))
    water, bank = colours[..., 3] / 255, colours[..., 4] / 255
    level = water * .49 * bank + (1 - water) * np.minimum(1, .55 + .45 * metres / 4500)
    half = lambda values: np.asarray(Image.fromarray(values.round().clip(0, 255).astype(np.uint8)).resize((width // 2, height // 2), Image.BOX))
    grey = np.zeros((3 * height, width), np.uint8)
    grey[:height] = plane[..., 0].round()
    grey[height:2 * height] = (water * 255).round()
    middle = 2 * height
    grey[middle:middle + height // 2, :width // 2] = half(level * 255)
    grey[middle:middle + height // 2, width // 2:] = half(slope[..., 0])
    grey[middle + height // 2:, :width // 2] = half(slope[..., 1])
    pictures = {'ground': (Image.fromarray(colours[..., :3].round().astype(np.uint8)), 92), 'planes': (Image.fromarray(grey), 92)}
    if sky.any():
        pictures['weather'] = Image.fromarray(half(sky[..., 0])), 88
    for kind, (picture, quality) in pictures.items():
        for suffix, scale in (('', 1), ('-half', 2)):
            file = output / f"{sheet['file']}-{kind}{suffix}.webp"
            picture.resize((picture.width // scale, picture.height // scale), Image.LANCZOS if kind == 'ground' else Image.BOX).save(file, quality=quality, method=6)
            print(file, file.stat().st_size, 'bytes', flush=True)


main()
