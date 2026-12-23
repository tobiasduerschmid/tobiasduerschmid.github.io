"""The parts of the bridge that are drawn anew over the sharpened painting."""
import numpy as np
from PIL import Image, ImageDraw, ImageFont

import places
import surfaces
from drawing import Canvas, inside
from enlarge import F, LUMA, blur, double, ways

EMBER = (.42, .13, .012)
AMBER = (1., .43, .035)
CORE = (1., .84, .28)
CYAN = (.13, .82, .95)
GLASS = (.004, .10, .135)


def mix(a, b, t):
    return np.asarray(a) + (np.asarray(b) - np.asarray(a)) * t


def cap(level):
    """One lit key seen from above, 24 x 24: a dark gap, a moulded rim and a lens with a bright core."""
    at = (np.arange(24) + .5) / 12 - 1
    x, y = np.meshgrid(at, at)
    round_ = np.maximum(np.abs(x), np.abs(y)) * .75 + .25 * np.hypot(x, y)
    lens = 1 - np.clip((round_ - .62) / .1, 0, 1)
    rim = (1 - np.clip((round_ - .8) / .08, 0, 1)) * (1 - lens)
    heart = np.exp(-(x / .44) ** 2 - ((y + .06) / .4) ** 2)
    glass = mix(mix(EMBER, AMBER, level), CORE, (np.minimum(1, 1.25 * heart) * level ** 1.4)[..., None])
    sheet = np.zeros((24, 24, 4), F)
    sheet[..., :3] = np.array([.035, .017, .007]) + rim[..., None] * mix(EMBER, AMBER, .12 + .3 * level) * (.75 - .45 * y[..., None])
    sheet[..., :3] = sheet[..., :3] * (1 - lens[..., None]) + glass * lens[..., None]
    sheet[..., 3] = 1
    return sheet


def keypads(canvas, painting):
    warm = painting[..., 0] * np.clip((painting[..., 0] - painting[..., 2]) * 1.6, 0, 1)
    for corners, rows, columns in places.KEYPADS:
        a, b, c, d = (np.array(p) for p in corners)
        sheet = np.zeros((rows * 24, columns * 24, 4), F)
        for row in range(rows):
            for column in range(columns):
                u, v = (column + .5) / columns, (row + .5) / rows
                x, y = mix(mix(a, b, u), mix(d, c, u), v)
                near = warm[int(y) - 1:int(y) + 2, int(x) - 1:int(x) + 2]
                level = np.clip(near.mean() * 1.55 - .12, .06, 1)
                sheet[row * 24:row * 24 + 24, column * 24:column * 24 + 24] = cap(level)
        canvas.decal(corners, sheet)
    for x, y in places.KEYS:
        lean = -.32 if x < 836 else .32
        corners = [(x + side * 2.9 - lean * up * 2.1, y - up * 2.1) for side, up in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
        near = warm[int(y) - 1:int(y) + 2, int(x) - 1:int(x) + 2]
        canvas.decal(corners, cap(np.clip(near.mean() * 1.6 - .1, .1, 1)))


def bloom(pixels, before):
    """Let the redrawn keys throw the thin orange light on their surroundings that lamps have in the painting."""
    lit = np.maximum(0, pixels[..., 0] - .55) * (np.abs(pixels - before).sum(2) > .02)
    pixels += (1.1 * blur(lit, 2.2) + .7 * blur(lit, 5))[..., None] * np.array([1., .40, .07], F) * (1 - pixels)


def step_lamps(canvas):
    """A row of small lamps behind each slot in the steps. The painting ran them together."""
    for left, right, edge in places.STEP_LAMPS:
        middle = (left + right) / 2
        curve = np.polyfit([left, middle, right], edge, 2)
        outward = -1 if middle < 836 else 1
        top = lambda x: np.polyval(curve, x)
        tall = lambda x: 7.1 + 1.0 * (outward * (x - middle) / (right - middle))
        across = np.linspace(left - 1, right + 1, 40)
        slot = [(x, top(x) - .5) for x in across] + [(x, top(x) + tall(x) + .5) for x in across[::-1]]
        canvas.shape(slot, (.33, .105, .012))
        # The step turns away from us at its outer end, so the lamps stand closer there.
        turned = lambda t: t - .13 * outward * (t * t - t)
        count = 32
        ends = left + (right - left) * turned(np.arange(count + 1) / count)
        for one, (a, b) in enumerate(zip(ends[:-1], ends[1:])):
            a, b = a + .17 * (b - a), b - .17 * (b - a)
            box = lambda k, l: [(mix(a, b, k), top(a) + tall(a) * l), (mix(a, b, 1 - k), top(b) + tall(b) * l),
                                (mix(a, b, 1 - k), top(b) + tall(b) * (1 - l)), (mix(a, b, k), top(a) + tall(a) * (1 - l))]
            glow = .93 + .07 * np.sin(one * 2.4)
            canvas.shape(box(0, .04), (glow, .53 * glow, .075))
            canvas.shape(box(.13, .12), (1, .68 * glow, .17))
            canvas.shape(box(.26, .24), (1, .87 * glow, .42))


def sheet_of(width, height, paint):
    picture = Image.new('RGBA', (width, height), (0, 0, 0, 0))
    paint(ImageDraw.Draw(picture))
    return np.asarray(picture, F) / 255


def tint(colour, alpha=255):
    return tuple(int(255 * c) for c in colour) + (alpha,)


def readouts(canvas):
    """Columns of figures and bars. Each panel shows other values."""
    for number, corners in enumerate(places.READOUTS):
        random = np.random.default_rng(40 + number)

        def paint(pen):
            pen.rectangle((0, 0, 159, 239), fill=tint(GLASS))
            pen.rectangle((3, 3, 156, 236), outline=tint(mix(GLASS, CYAN, .45)), width=5)
            pen.rectangle((14, 14, 100, 34), fill=tint(mix(GLASS, CYAN, .9)))
            pen.rectangle((112, 14, 145, 34), fill=tint(mix(GLASS, CYAN, .5)))
            for row in range(6):
                y, value = 52 + row * 24, random.random()
                pen.rectangle((14, y, 34, y + 12), fill=tint(mix(GLASS, CYAN, .55)))
                pen.rectangle((44, y, 145, y + 12), fill=tint(mix(GLASS, CYAN, .22)))
                pen.rectangle((44, y, 44 + 101 * (.2 + .75 * value), y + 12), fill=tint(mix(CYAN, (.8, 1, 1), value * .5)))
            pen.rectangle((14, 204, 145, 224), fill=tint(mix(GLASS, CYAN, .3)))
            pen.rectangle((14 + int(random.random() * 80), 204, 118, 224), fill=tint(mix(CYAN, (1, 1, 1), .35)))
        canvas.decal(corners, sheet_of(160, 240, paint))


def glowing(sheet, edge):
    """Light the middle of a screen more than its corners, EDGE being what is left there."""
    rows, columns = sheet.shape[:2]
    y, x = np.meshgrid(np.linspace(-1, 1, rows), np.linspace(-1, 1, columns), indexing='ij')
    sheet[..., :3] *= (edge + (1 - edge) * np.exp(-1.6 * (x * x + y * y)))[..., None]
    return sheet


def screens(canvas):
    """What is printed on the glass. The film dims it and draws its radar and its waves over it."""
    font = ImageFont.load_default(42)

    def bearings(pen):
        pen.rectangle((0, 0, 1179, 599), fill=tint((.02, .40, .48)))
        for x in range(90, 1180, 100):
            pen.line((x, 0, x, 600), fill=tint((.05, .62, .72)), width=4)
        for y in range(50, 600, 100):
            pen.line((0, y, 1180, y), fill=tint((.05, .62, .72)), width=4)
        for turn in range(0, 360, 30):
            angle = np.radians(turn - 90)
            place = 590 + 268 * np.cos(angle), 300 + 196 * np.sin(angle)
            pen.text(place, f'{turn:03d}', font=font, fill=tint((.3, 1, 1)), anchor='mm', stroke_width=3)

    for corners in places.SCREENS:
        canvas.decal(corners, glowing(sheet_of(1180, 600, bearings), .7))
    for corners in places.SCOPES:
        blank = sheet_of(120, 60, lambda pen: pen.rectangle((0, 0, 119, 59), fill=tint((.06, .72, .80))))
        canvas.decal(corners, glowing(blank, .5))


def screws(canvas):
    """Small countersunk screws: a shadow above, a lit lower lip, and a slot."""
    under = canvas.pixels.copy()
    for number, (x, y) in enumerate(places.SCREWS + places.mirrored(places.SCREWS)):
        metal = under[int(y * 2) - 5:int(y * 2) + 6, int(x * 2) - 5:int(x * 2) + 6].mean((0, 1))
        canvas.disc((x, y), 1.75, metal * .45)
        canvas.disc((x, y + .28), 1.4, np.minimum(1, metal * 1.8 + .02))
        canvas.disc((x, y + .02), 1.22, metal * 1.05 + .008)
        turn = number * 2.1
        slot = [(x - .85 * np.cos(turn), y - .85 * np.sin(turn)), (x + .85 * np.cos(turn), y + .85 * np.sin(turn))]
        canvas.line(slot, .42, metal * .22)


def along(line, step):
    """Places every STEP painting pixels along LINE."""
    line = np.asarray(line, float)
    walked = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line, axis=0).T))])
    at = np.arange(0, walked[-1], step)
    return np.stack([np.interp(at, walked, line[:, i]) for i in (0, 1)], 1)


def seat(canvas):
    pixels = canvas.pixels
    hide = blur(np.maximum(inside(pixels.shape, *places.SEAT_LEATHER),
                           inside(pixels.shape, *(places.mirrored(p) for p in places.SEAT_LEATHER))), 2)
    grain = surfaces.leather(pixels.shape[:2])
    worn = np.clip(.75 + .45 * surfaces.trodden(pixels.shape[:2], (836, 200), 21), .25, 1.7)
    luminance = blur(pixels @ LUMA, 3)
    strength = hide * worn * (.0085 + .085 * luminance)
    pixels += (strength * np.clip(grain, -2.5, 2.5))[..., None] * np.array([1.15, .95, .75], F)
    for seam in places.SEAT_SEAMS + [places.mirrored(s) for s in places.SEAT_SEAMS[:2]]:
        inward = 1.9 if np.mean([x for x, _ in seam]) < 836 else -1.9
        flat = seam[0][1] == seam[-1][1]
        aside = np.array([0, 2.]) if flat else np.array([inward, 0])
        stitches = along(np.asarray(seam) + aside, 1.45)
        for a, b in zip(stitches[::2], stitches[1::2]):
            lit = np.clip(1.15 - (a[1] - 510) / 230, .42, 1.1)
            canvas.line([a + (0, .35), b + (0, .35)], .6, (.012, .007, .004), .8)
            canvas.line([a, b], .42, np.array([.50, .30, .135]) * lit)


def floor(canvas, painting):
    pixels = canvas.pixels
    shape = pixels.shape[:2]
    feet = places.CONSOLE_FEET
    whole = feet + places.mirrored(feet)[::-1] + [(1672, 941), (0, 941)]
    seat_ = [(690, 690), (982, 690), (982, 790), (690, 790)]
    deck = blur(inside(shape, whole) * (1 - inside(shape, seat_)), 2)
    # Lamps mirrored in a rough floor are upright and soft. Only joints and steps have hard edges.
    soft = double(np.concatenate([painting, painting[-1:]]))[:shape[0]]
    upright = np.abs(ways(soft @ LUMA, 1.2, 4)[0])
    mirror = deck * np.clip((upright - .72) / .2, 0, 1)
    mirror *= 1 - blur(inside(shape, places.PLATFORM), 2)
    pixels += blur(mirror, 2)[..., None] * (blur(soft, .8) - pixels)
    luminance = blur(pixels @ LUMA, 1)
    lamps = np.clip((luminance - .5) / .2, 0, 1)
    shine = blur(luminance, 5) * (1 - lamps) * deck
    marks = surfaces.scratches(shape, places.EYE_LEVEL, 712)
    pixels += (shine * marks * .62)[..., None] * (.35 * np.array([1., .93, .85], F) + .65 * blur(pixels, 6) / (blur(luminance, 6)[..., None] + .02))
    pixels *= 1 + (deck * (1 - lamps) * .035 * np.clip(surfaces.trodden(shape, places.EYE_LEVEL), -2, 2))[..., None]
    return deck


def metal(canvas, deck):
    pixels = canvas.pixels
    luminance = blur(pixels @ LUMA, 1.2)
    # Light itself has no grain, and neither has glass.
    red, blue = blur(pixels[..., 0], 1), blur(pixels[..., 2], 1)
    lit = np.maximum(np.clip((red - blue - .42) / .2, 0, 1), np.clip((blue - red - .16) / .1, 0, 1))
    leather = inside(pixels.shape, *places.SEAT_LEATHER, *(places.mirrored(p) for p in places.SEAT_LEATHER))
    amount = (1 - lit) * (1 - leather) * (1 - .55 * deck) * (.003 + .043 * luminance * (1 - .5 * luminance))
    pixels += (amount * np.clip(surfaces.brushed(pixels), -2.6, 2.6))[..., None] * np.array([1.04, 1, .95], F)


def draw(pixels, painting):
    """PIXELS is the sharpened picture, PAINTING the one it was made from."""
    canvas = Canvas(pixels)
    deck = floor(canvas, painting)
    metal(canvas, deck)
    seat(canvas)
    screens(canvas)
    readouts(canvas)
    before = canvas.pixels.copy()
    keypads(canvas, painting)
    step_lamps(canvas)
    bloom(canvas.pixels, before)
    screws(canvas)
    return np.clip(canvas.pixels, 0, 1)
