"""The grain of metal, leather and floor that the painting is too coarse to show."""
import numpy as np
from PIL import Image, ImageDraw

from drawing import SCALE
from enlarge import LUMA, blur, sample, ways


def fine(grain, width=1.6):
    """Only what is finer than a pixel of the painting, so that the picture keeps its tones."""
    grain = grain - blur(grain, width)
    return grain / grain.std()


def brushed(pixels, seed=5, reach=4):
    """Noise combed along the edges of each part, the way its metal was ground."""
    luminance = pixels @ LUMA
    across_x, across_y, sure, _ = ways(luminance, 1.5, 5)
    x = np.arange(luminance.shape[1], dtype=np.float32)[None]
    y = np.arange(luminance.shape[0], dtype=np.float32)[:, None]
    noise = np.random.default_rng(seed).standard_normal(luminance.shape).astype(np.float32)
    combed = np.zeros_like(noise)
    for step in range(-reach, reach + 1):
        combed += sample(noise, y + step * across_x, x - step * across_y)
    ground = np.minimum(1, sure / .3)
    # Without some grain across the strokes it would look like wood.
    return .72 * ground * fine(combed) + (.62 - .2 * ground) * fine(blur(noise, .6))


def leather(shape, seed=8, cell=4.4):
    """Pebbles with creases between them, lit from above. CELL is their size in fine pixels."""
    random = np.random.default_rng(seed)
    height, width = shape
    rows, columns = int(height / cell) + 3, int(width / cell) + 3
    seat = random.random((rows, columns, 2)).astype(np.float32)
    x = np.arange(width, dtype=np.float32)[None] / cell + 1
    y = np.arange(height, dtype=np.float32)[:, None] / cell + 1
    column, row = np.broadcast_to(x.astype(int), shape), np.broadcast_to(y.astype(int), shape)
    first = np.full(shape, 9, np.float32)
    second = first.copy()
    for down in (-1, 0, 1):
        for right in (-1, 0, 1):
            j, i = row + down, column + right
            place = seat[np.clip(j, 0, rows - 1), np.clip(i, 0, columns - 1)]
            away = np.hypot(i + place[..., 0] - x, j + place[..., 1] - y)
            second = np.where(away < first, first, np.minimum(second, away))
            first = np.minimum(first, away)
    pebble = blur(np.minimum(1, 2.2 * (second - first)), .6)
    slope = np.zeros_like(pebble)
    slope[1:] = pebble[1:] - pebble[:-1]
    return slope / slope.std()


def scratches(shape, eye, top, count=5200, seed=3):
    """Hairlines in the floor. Those that run towards the eye catch the light of the window.

    They are laid out on the floor itself and then seen in perspective. EYE is the point of the
    picture that straight lines into the distance run to. The floor begins at the height TOP.
    """
    random = np.random.default_rng(seed)
    height, width = shape
    finer = 2
    low = height / SCALE - eye[1]
    sheet = Image.new('L', (width * finer, height * finer))
    pen = ImageDraw.Draw(sheet)
    for _ in range(count):
        # Spread over the picture, not over the floor, or the far end would be full of them.
        distance = low / (top - eye[1] + (height / SCALE - top) * random.random())
        aside = (width / SCALE * random.random() - eye[0]) / low * distance
        turn, bend = random.normal(0, .42), random.normal(0, .15)
        reach = min(.16, random.exponential(.035))
        line = []
        for part in np.linspace(-1, 1, 6):
            away = distance + part * reach * np.cos(turn)
            beside = aside + part * reach * np.sin(turn) + bend * reach * part * part
            line.append(((eye[0] + low * beside / away) * SCALE * finer, (eye[1] + low / away) * SCALE * finer))
        pen.line(line, fill=int(60 + 195 * random.random() ** 2 * np.exp(-(turn / .5) ** 2)), width=1)
    return np.asarray(sheet, np.float32).reshape(height, finer, width, finer).mean((1, 3)) / 255


def trodden(shape, eye, seed=11):
    """Dull and polished patches of the floor, stretched towards the eye by the perspective."""
    height, width = shape
    x = np.arange(width, dtype=np.float32)[None] / SCALE - eye[0]
    y = np.maximum(12, np.arange(height, dtype=np.float32)[:, None] / SCALE - eye[1])
    random = np.random.default_rng(seed)
    total = np.zeros(shape, np.float32)
    for size, share in ((38, 1), (84, .8), (180, .6)):
        noise = blur(random.standard_normal((512, 512)).astype(np.float32), .8)
        u, v = x / y * size, 430 / y * size * .5
        total += share * sample(noise, *np.broadcast_arrays((v % 510).astype(np.float32), (u % 510).astype(np.float32)))
    return total / total.std()
