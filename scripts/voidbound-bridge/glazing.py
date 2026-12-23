"""Take the painted sky out of the window, so that none of it shows beside the frame."""
import re

import numpy as np

from drawing import inside
from enlarge import F, blur

NIGHT = (.02, .035, .09)


def outline(code):
    """The points of glassOutline in the source CODE of bridge-glass.mjs."""
    text = re.search(r"glassOutline = `([^`]*)`", code).group(1)
    return [tuple(float(v) for v in point.split(',')) for point in re.findall(r'-?[\d.]+,-?[\d.]+', text)]


def clear(pixels, glass):
    """Let the frame run on under the glass, and leave the rest of the window dark.

    The film lays its own sky over the glass. Its soft edge must find the frame below it.
    """
    # The last pixels of the painted frame are already mixed with the painted sky.
    window = np.clip((blur(inside(pixels.shape, glass), 1.2) - .05) / .12, 0, 1)
    frame = np.where(window > 0, 0, 1).astype(F)
    spread = np.zeros_like(pixels)
    weight = np.full(window.shape, 1e-9, F)
    # Next to the frame its closest colour counts, farther away a wider mean.
    for width, share in ((.8, 1), (2, 1e-2), (6, 1e-4)):
        weight += share * blur(frame, width)
        spread += share * blur(pixels * frame[..., None], width)
    near = np.clip(blur(frame, 9) / .12, 0, 1)[..., None]
    beyond = near * spread / weight[..., None] + (1 - near) * np.array(NIGHT, F)
    return pixels + window[..., None] * (beyond - pixels)
