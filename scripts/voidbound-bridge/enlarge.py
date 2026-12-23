"""Double the size of a painting and make its edges as thin as the finer pixels allow.

Nothing is invented here. Each step evens out an edge along its own direction, pulls its two
sides together, and then corrects the result until it shrinks back to the painting. Colours
never leave the range the painting has close by, so no light or dark lines appear beside edges.
"""
import numpy as np
from PIL import Image

F = np.float32
LUMA = np.array([.3, .59, .11], F)
STEPS = 12
# How much of an edge moves to its nearer side in one step.
PULL = .3
# The painting is as soft as if a blur of this many fine pixels lay over it.
SOFTNESS = .95


def shifted(length, axis, dimensions, start):
    part = [slice(None)] * dimensions
    part[axis] = slice(start, start + length)
    return tuple(part)


def padded(image, axis, by):
    return np.pad(image, [(by, by) if k == axis else (0, 0) for k in range(image.ndim)], mode='edge')


def blur(image, width):
    reach = max(1, int(np.ceil(3 * width)))
    weights = np.exp(-np.arange(-reach, reach + 1) ** 2 / (2 * width * width))
    weights /= weights.sum()
    for axis in (0, 1):
        wide, image = padded(image, axis, reach), np.zeros_like(image)
        for start, weight in enumerate(weights):
            image += F(weight) * wide[shifted(image.shape[axis], axis, image.ndim, start)]
    return image


def nearby(image, reach, choose):
    """The least or the greatest value (CHOOSE) within REACH pixels."""
    for axis in (0, 1):
        wide = padded(image, axis, reach)
        parts = [wide[shifted(image.shape[axis], axis, image.ndim, start)] for start in range(2 * reach + 1)]
        image = parts[0].copy()
        for part in parts[1:]:
            choose(image, part, out=image)
    return image


def halve(image):
    return .25 * (image[::2, ::2] + image[1::2, ::2] + image[::2, 1::2] + image[1::2, 1::2])


def double(image, how=Image.BICUBIC):
    if image.ndim == 3:
        return np.stack([double(image[..., i], how) for i in range(image.shape[2])], -1)
    height, width = image.shape
    return np.asarray(Image.fromarray(image.astype(F)).resize((width * 2, height * 2), how), F)


def sample(image, y, x):
    """IMAGE between its pixels, at the places Y and X."""
    height, width = image.shape[:2]
    y, x = np.clip(y, 0, height - 1.001), np.clip(x, 0, width - 1.001)
    row, column = y.astype(np.int32), x.astype(np.int32)
    down, right = (y - row).astype(F), (x - column).astype(F)
    if image.ndim == 3:
        down, right = down[..., None], right[..., None]
    flat, first = image.reshape(height * width, -1), row * width + column
    at = lambda place: np.take(flat, place, 0).reshape(y.shape + image.shape[2:])
    return ((at(first) * (1 - right) + at(first + 1) * right) * (1 - down)
            + (at(first + width) * (1 - right) + at(first + width + 1) * right) * down)


def ways(luminance, fine, broad):
    """The direction across the edge at each pixel, how clear that direction is, and how strong the edge."""
    smooth = blur(luminance, fine)
    down, right = np.zeros_like(smooth), np.zeros_like(smooth)
    down[1:-1] = .5 * (smooth[2:] - smooth[:-2])
    right[:, 1:-1] = .5 * (smooth[:, 2:] - smooth[:, :-2])
    a, b, c = blur(right * right, broad), blur(right * down, broad), blur(down * down, broad)
    turn = .5 * np.arctan2(2 * b, a - c)
    clear = np.sqrt((a - c) ** 2 + 4 * b * b) / (a + c + 2e-6)
    return np.cos(turn), np.sin(turn), clear ** 2, np.sqrt(a + c)


def enlarge(painting):
    fine = double(painting, Image.LANCZOS)
    plain = double(painting)
    lowest, highest = nearby(plain, 3, np.minimum), nearby(plain, 3, np.maximum)
    x = np.arange(fine.shape[1], dtype=F)[None]
    y = np.arange(fine.shape[0], dtype=F)[:, None]
    _, _, clear, strong = ways(fine @ LUMA, 1, 3.2)
    # Paint without edges is left almost alone, or its brush marks would turn into scales.
    edge = .25 + .75 * np.clip(1.6 * clear * np.clip(strong / .02, 0, 1), 0, 1)
    for step in range(STEPS):
        luminance = fine @ LUMA
        ax, ay, clear, strong = ways(luminance, .8, 1.6)
        if step < STEPS - 2:
            along = .5 * (sample(fine, y + 1.15 * ax, x - 1.15 * ay) + sample(fine, y - 1.15 * ax, x + 1.15 * ay))
            fine += (.55 * clear * np.clip(strong / .012, 0, 1))[..., None] * (along - fine)
        one, other = sample(fine, y + ay, x + ax), sample(fine, y - ay, x - ax)
        smooth = blur(luminance, .7)
        bend = sample(smooth, y + 1.2 * ay, x + 1.2 * ax) + sample(smooth, y - 1.2 * ay, x - 1.2 * ax) - 2 * smooth
        side = np.tanh(bend / .045)[..., None]
        darker = np.minimum(np.minimum(one, other) - fine, 0)
        lighter = np.maximum(np.maximum(one, other) - fine, 0)
        pull = PULL * edge * clear * np.clip(strong / .03 - .15, 0, 1)
        fine += pull[..., None] * np.where(side > 0, side * darker, -side * lighter)
        fine += .7 * edge[..., None] * double(painting - halve(blur(fine, SOFTNESS)))
        fine = np.clip(fine, lowest, highest)
    # Pulling leaves small steps in edges that lie nearly level. Smooth them, but only along the edge.
    ax, ay, clear, strong = ways(fine @ LUMA, 1, 1.8)
    line = (clear * np.clip(strong / .012, 0, 1))[..., None]
    for _ in range(2):
        along = sum(weight * (sample(fine, y + reach * ax, x - reach * ay) + sample(fine, y - reach * ax, x + reach * ay))
                    for reach, weight in ((1, .22), (2.2, .16), (3.6, .07)))
        fine += line * (along + .1 * fine - fine)
    return .7 * fine + .3 * blur(fine, .55)
