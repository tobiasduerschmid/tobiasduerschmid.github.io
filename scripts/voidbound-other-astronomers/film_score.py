"""Fit the two orchestral performances and existing picture accents to Clip 4.

Times refer to the 387.09 s edit. Pass the original, opening edit and
“13 Picture accents and tails” as 48 kHz stereo float arrays to arrange().
Use mix_for_dialogue() on that result before combining the three stems.
There is no speech input to the music fader.
Every passage runs at recorded speed.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.signal import lfilter


RATE = 48_000
DURATION = 387.09

# Absolute time in the film, matching position in the original performance,
# duration of the overlap centred on that time. Keep the last part of the
# buildup intact so the whole flight can play without cutting or looping.
TRANSITIONS = (
    (34.000, 15.906, .240),          # held flute after the reef reveal
    (139.615, 125.135, .500),        # sustained strings under the prime count
    (156.706, 131.77667, .134),      # pickup before the downbeat on the ice
    (239.149333, 219.546104, .164),  # cello
    (258.133229, 248.87967, .274),   # sustained vocal
    (294.613563, 287.770, 1.360),    # low strings leading into the launch
)

# Broad dynamics of the recorded sections, in dB. The centre stays clear
# continuously, including through pauses and all the way across camera cuts.
LEVELS = (
    (0, -11.8), (11.1, -11.8), (16.8, -18.4), (22, -18.4), (32, -15.6),
    (48, -15.6), (57, -12.9), (68, -15.8), (80, -15.8), (94, -17.0),
    (109, -14.3), (122, -15.5), (139, -17.4), (152, -15.5), (166, -15.5),
    (193, -16.45), (259, -16.45), (274, -15.5), (286, -12.4), (297, -14.8),
    (310, -15.2), (329, -15.6), (342, -16.3), (346, -16.3), (357, -13.2),
    (375, -16.8), (DURATION, -16.8),
)


def sample(seconds):
    return round(seconds * RATE)


def fade(length):
    return np.sin(np.linspace(0, np.pi / 2, length))[:, None] ** 2


def crossfade(outgoing, incoming):
    """Avoid a bump when two takes share a held note or the same attack."""
    energy = np.sqrt(np.mean(outgoing ** 2) * np.mean(incoming ** 2))
    match = np.clip(np.mean(outgoing * incoming) / energy, 0, 1) if energy else 0
    theta = np.linspace(0, np.pi / 2, len(outgoing))[:, None]
    left, right = np.cos(theta), np.sin(theta)
    return (left * outgoing + right * incoming) / np.sqrt(1 + 2 * match * left * right)


def performance(original, opening):
    """Join complete phrases on the film clock, without cumulative offsets."""
    music = np.zeros((sample(DURATION), 2), dtype=np.float32)

    def phrase(source, start, stop, at, attack, release):
        part = source[sample(start):sample(stop)].copy()
        part[:sample(attack)] *= fade(sample(attack))
        part[-sample(release):] *= fade(sample(release))[::-1]
        music[sample(at):sample(at) + len(part)] += part

    # The plucks coincide. The held cello lets the flute wait for the reef.
    phrase(opening, 0, 10.92, 1.45, .18, .87)
    phrase(opening, 11.86, 29.65, 10.33, .60, .30)
    phrase(opening, 26.6144375, 30.6744375, 27.82, .30, 1.00)

    flute = sample(31.055)
    offset = sample(10.9320625) - flute
    entrance = fade(sample(.146))
    start = flute + len(entrance)
    music[flute:start] += entrance * original[flute + offset:start + offset]
    for at, source_at, overlap in TRANSITIONS:
        centre = sample(at)
        count = sample(overlap)
        left = centre - count // 2
        right = left + count
        following = sample(source_at) - centre
        music[start:left] += original[start + offset:left + offset]
        outgoing = original[left + offset:right + offset]
        incoming = original[left + following:right + following]
        music[left:right] = crossfade(outgoing, incoming)
        start, offset = right, following
    music[start:] = original[start + offset:len(music) + offset]
    tail = music[sample(384.0):]
    tail *= fade(len(tail))[::-1]
    return music


def arrange(original, opening, accents):
    """Carry the picture accents with their shots through the shortened count and longer flight."""
    for name, audio, seconds in (('performance', original, 382.44), ('opening', opening, 30.68),
                                 ('picture accents', accents, 387.74)):
        if audio.ndim != 2 or audio.shape[1] != 2 or len(audio) < sample(seconds):
            raise ValueError(f'Expected stereo {name} of at least {seconds} seconds at {RATE} Hz')
    music = performance(original, opening)

    # Split in silence on the old scoring cut. Keep the galaxy chord behind
    # the quiet plucks. Align the engine accent with the first light at the bell.
    for start, stop, shift, trim_db in (
        (0, 145, 0, 0),
        (145, 280, -8.6, 0),
        (280, 310, -8.6, -5.5),
        (310, 331, 318.967 - 325.542, 0),
        (331, 387.74, -.65, 0),
    ):
        part = accents[sample(start):sample(stop)]
        first = sample(start + shift)
        music[first:first + len(part)] += part * 10 ** (trim_db / 20)
    return music


def mix_for_dialogue(music):
    """A fixed broad bell in the centre leaves stereo ambience and attacks intact."""
    stereo = music.copy()
    angle = 2 * np.pi * 1680 / RATE
    alpha = np.sin(angle) / (2 * .55)
    gain = 10 ** (-2.6 / 40)
    numerator = [1 + alpha * gain, -2 * np.cos(angle), 1 - alpha * gain]
    denominator = [1 + alpha / gain, -2 * np.cos(angle), 1 - alpha / gain]
    centre = music.mean(axis=1)
    stereo += (lfilter(numerator, denominator, centre) - centre)[:, None]

    fader = PchipInterpolator(*np.transpose(LEVELS))
    for start in range(0, len(stereo), RATE * 10):
        block = stereo[start:start + RATE * 10]
        time = (start + np.arange(len(block))) / RATE
        block *= 10 ** (fader(time)[:, None] / 20)
    return stereo
