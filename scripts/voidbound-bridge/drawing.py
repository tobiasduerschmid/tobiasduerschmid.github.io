"""Draw exact shapes into a picture that is twice as fine as its painting.

All places are given in pixels of the painting, x to the right and y down, so that they can be
read off the painting itself. Every shape is drawn several times finer and averaged.
"""
import numpy as np
from PIL import Image, ImageDraw

SCALE = 2
FINER = 4


class Canvas:
    def __init__(self, pixels):
        self.pixels = pixels

    def window(self, points, margin):
        x, y = np.asarray(points, np.float32).reshape(-1, 2).T * SCALE
        height, width = self.pixels.shape[:2]
        left, right = max(0, int(x.min() - margin)), min(width, int(x.max() + margin) + 1)
        top, bottom = max(0, int(y.min() - margin)), min(height, int(y.max() + margin) + 1)
        return left, top, right - left, bottom - top

    def coverage(self, points, draw, margin=6):
        """What DRAW(pen, place) covers around POINTS, and the part of the picture this belongs to."""
        left, top, width, height = self.window(points, margin)
        sheet = Image.new('L', (width * FINER, height * FINER))
        unit = SCALE * FINER
        draw(ImageDraw.Draw(sheet), lambda p: [(x * unit - left * FINER, y * unit - top * FINER) for x, y in p])
        cover = np.asarray(sheet, np.float32).reshape(height, FINER, width, FINER).mean((1, 3)) / 255
        return cover[..., None], (slice(top, top + height), slice(left, left + width))

    def line(self, points, thick, colour, strength=1, light=False):
        """A stroke of THICK painting pixels. LIGHT adds to what is there instead of covering it."""
        cover, part = self.coverage(points, lambda pen, place: pen.line(
            place(points), fill=255, width=max(1, round(thick * SCALE * FINER)), joint='curve'))
        self.lay(part, cover * strength, colour, light)

    def shape(self, points, colour, strength=1, light=False):
        cover, part = self.coverage(points, lambda pen, place: pen.polygon(place(points), fill=255))
        self.lay(part, cover * strength, colour, light)

    def disc(self, middle, radius, colour, strength=1, light=False):
        x, y = middle
        turns = np.linspace(0, 2 * np.pi, 33)[:-1]
        self.shape(np.stack([x + radius * np.cos(turns), y + radius * np.sin(turns)], 1), colour, strength, light)

    def lay(self, part, cover, colour, light=False):
        under = self.pixels[part]
        colour = np.asarray(colour, np.float32)
        # Light fills up what is missing to white, so it never clips to a flat patch.
        self.pixels[part] = under + cover * colour * (1 - under) if light else under + cover * (colour - under)

    def decal(self, corners, sheet, light=False):
        """Lay the RGBA picture SHEET into CORNERS: top left, top right, bottom right, bottom left."""
        left, top, width, height = self.window(corners, 2)
        steps = (np.arange(FINER) + .5) / FINER
        x = ((left + np.arange(width)[:, None] + steps) / SCALE).reshape(-1)
        y = ((top + np.arange(height)[:, None] + steps) / SCALE).reshape(-1)
        rows, columns = sheet.shape[:2]
        h = plane(corners, [(0, 0), (columns, 0), (columns, rows), (0, rows)])
        x, y = np.meshgrid(x, y)
        w = h[2, 0] * x + h[2, 1] * y + h[2, 2]
        u, v = (h[0, 0] * x + h[0, 1] * y + h[0, 2]) / w, (h[1, 0] * x + h[1, 1] * y + h[1, 2]) / w
        inside = (u >= 0) & (u < columns) & (v >= 0) & (v < rows)
        texel = sheet[np.clip(v, 0, rows - 1).astype(int), np.clip(u, 0, columns - 1).astype(int)]
        alpha = texel[..., 3:] * inside[..., None]
        shrink = lambda a: a.reshape(height, FINER, width, FINER, -1).mean((1, 3))
        cover = shrink(alpha)
        colour = shrink(texel[..., :3] * alpha) / np.maximum(cover, 1e-4)
        self.lay((slice(top, top + height), slice(left, left + width)), cover, colour, light)


def plane(source, target):
    """The projection that carries four points to four others."""
    rows = []
    for (x, y), (u, v) in zip(source, target):
        rows += [[x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]]
    rows = np.array(rows, float)
    return np.append(np.linalg.solve(rows[:, :8], rows[:, 8]), 1).reshape(3, 3)


def inside(shape, *outlines):
    """1 within OUTLINES (painting pixels) and 0 outside, for a picture of SHAPE."""
    sheet = Image.new('L', (shape[1] * FINER, shape[0] * FINER))
    pen = ImageDraw.Draw(sheet)
    for outline in outlines:
        pen.polygon([(x * SCALE * FINER, y * SCALE * FINER) for x, y in outline], fill=255)
    return np.asarray(sheet.resize((shape[1], shape[0]), Image.BOX), np.float32) / 255
