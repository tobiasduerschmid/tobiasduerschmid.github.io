"""What both charts of young Sophia's clothes share: the painting they were
read from, the outlines of the garments, and the way numbers become letters."""
import io
import re
import subprocess

import numpy as np
from PIL import Image, ImageDraw

# The film no longer shows the painting of her from behind. This commit on
# master still holds it.
SOURCE = '3dd41745:assets/voidbound/stargazing.webp'
WIDTH, HEIGHT = 1672, 941
MODULES = 'js/voidbound/'
LETTERS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'


def painting():
    data = subprocess.run(['git', 'show', SOURCE], capture_output=True, check=True).stdout
    return np.asarray(Image.open(io.BytesIO(data)).convert('RGB')).astype(float)


def outline(module, name):
    """How much of each pixel lies inside an outline that a module exports as an SVG path."""
    read = f"import('./{MODULES}{module}').then(m => process.stdout.write(m.{name}))"
    path = subprocess.run(['node', '-e', read], capture_output=True, text=True, check=True).stdout
    marks, points, here, command, i = re.findall(r'[MLQZ]|-?\d+\.?\d*', path), [], (0, 0), None, 0
    while i < len(marks):
        if marks[i] in 'MLQZ':
            command, i = marks[i], i+1
        if command == 'Z':
            continue
        if command in 'ML':
            here, i = (float(marks[i]), float(marks[i+1])), i+2
            points.append(here)
        else:
            (u, v, x, y), i = map(float, marks[i:i+4]), i+4
            for t in (.25, .5, .75, 1):
                points.append(((1-t)**2*here[0]+2*t*(1-t)*u+t*t*x, (1-t)**2*here[1]+2*t*(1-t)*v+t*t*y))
            here = (x, y)
    shape = Image.new('L', (2*WIDTH, 2*HEIGHT), 0)
    ImageDraw.Draw(shape).polygon([(2*x, 2*y) for x, y in points], fill=255)
    return np.asarray(shape.resize((WIDTH, HEIGHT), Image.BOX)).astype(float)/255


def polygon(points, corner, size, finer, scale=1):
    """The same for a few corners, over a window that starts at CORNER, SCALE places to a pixel."""
    height, width = size
    shape = Image.new('L', (width*finer, height*finer), 0)
    ImageDraw.Draw(shape).polygon([((x-corner[0])*scale*finer, (y-corner[1])*scale*finer) for x, y in points], fill=255)
    return np.asarray(shape.resize((width, height), Image.BOX)).astype(float)/255


def blur(values, weight, sigma):
    """A soft mean that only WEIGHT has a say in."""
    reach = int(3*sigma)+1
    bell = np.exp(-np.arange(-reach, reach+1)**2/(2*sigma*sigma))
    along = lambda axis, field: np.apply_along_axis(lambda line: np.convolve(line, bell, 'same'), axis, field)
    spread = lambda field: along(0, along(1, field))
    return spread(values*weight)/np.maximum(1e-6, spread(weight))


def smooth(start, end, x):
    t = np.clip((x-start)/(end-start), 0, 1)
    return t*t*(3-2*t)


def letter(step):
    return LETTERS[int(np.clip(step, 0, 63))]


def write_tables(module, name, tables):
    """Puts {garment: (corner, every, rows)} in the place of the object NAME of a module."""
    text = ''
    for garment, (corner, every, rows) in tables.items():
        lines = ''.join(f"    '{row}',\n" for row in rows)
        text += f'  {garment}:{{ at:[{corner[0]},{corner[1]}], every:{every:g}, rows:[\n{lines}  ] }},\n'
    with open(MODULES+module) as file:
        code = file.read()
    start = code.index(f'export const {name} = {{')
    end = code.index('};\n', start)+3
    with open(MODULES+module, 'w') as file:
        file.write(code[:start]+f'export const {name} = {{\n{text}}};\n'+code[end:])
