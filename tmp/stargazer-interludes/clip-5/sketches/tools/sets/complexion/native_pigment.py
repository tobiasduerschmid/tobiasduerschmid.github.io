"""Neutral AgX reflectance shared by the head, hands and exposed body.

The painted photographs carry their own shoulder curve. These channel gains
were measured under the four-panel neutral stage after removing exposure,
then bounded to preserve natural blue and green in a cool fill.
"""
from cast_source import TONE


GAIN = {
    'sophia': (1.018, .985, .962),
    'mara': (.941, .762, .691),
    'malik': (.694, .633, .595),
    'captain': (.749, .618, .548),
}


def albedo(key):
    return tuple(a*b for a, b in zip(TONE[key], GAIN[key]))
