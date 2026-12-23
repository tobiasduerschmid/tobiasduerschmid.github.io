"""Pauses that the aligner counts as part of the next sound.

PocketSphinx has no silence between two words unless it is sure of one. A short pause then belongs to the first sound
of the next word, and the mouth would stand open for a vowel before anybody says it. The recording itself shows where
the voice begins. Only numpy, so tests can import it.
"""
import re

import numpy as np

RATE = 16000
STEP = RATE // 200  # A level every 5 ms.
VOICED = {
    'AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY', 'IH', 'IY', 'OW', 'OY', 'UH', 'UW',
    'M', 'N', 'NG', 'L', 'R', 'W', 'Y', 'DH', 'V',
}
BREATHED = {'F', 'TH', 'S', 'SH', 'HH'}
# The breath after a P, T or K takes the voice out of these. That is no pause.
GLIDES = {'W', 'Y', 'R', 'L'}
SHORTEST = .08  # Seconds. A shorter hole is the closure of a stop.
RINGING = .07  # Seconds. The sound before the pause may still ring this long.
PHRASE_BREAK = .14  # Seconds, as `phraseBreak` in js/voidbound/articulation.mjs.
LEAST = .015  # Seconds that remain for the sound itself.


def levels(samples):
    """The level of the voice and of all sound, in dB, every 5 ms."""
    window = 320
    padded = np.pad(samples, (window // 2, window))
    at = np.arange(window) + STEP * np.arange(len(samples) // STEP + 1)[:, None]
    power = np.abs(np.fft.rfft(padded[at] * np.hanning(window), 512)) ** 2
    hertz = np.fft.rfftfreq(512, 1 / RATE)
    level = lambda heard: 10 * np.log10(power[:, heard].sum(1) + 1e-7)
    return level((hertz >= 70) & (hertz < 400)), level(hertz >= 70)


def split_pauses(phones, samples):
    """`phones` as [(seconds, sound)] in order, with every such pause as an SP of its own.

    SP rests the mouth. SIL, which the aligner is sure of, may also end a phrase of the acting.
    """
    voice, sound = levels(samples)
    voiced = voice > np.percentile(voice, 95) - 24
    audible = sound > np.percentile(sound, 95) - 38
    split = []
    ended = None  # Where the sound before already fell silent.
    for i, (start, phone) in enumerate(phones):
        end = phones[i + 1][0] if i + 1 < len(phones) else len(samples) / RATE
        heard = voiced if phone in VOICED else audible if phone in BREATHED else None
        aspirated = phone in GLIDES and i and phones[i - 1][1] in {'P', 'T', 'K'}
        pause = None if heard is None or aspirated else _pause(heard, start, end)
        if ended is not None and heard is not None:
            pause = ended, _begins(audible, start, end)
        if pause and i and phones[i - 1][1] == 'SIL':
            # The silence only gets longer. One that was too short to end a phrase still does not.
            if i > 1 and start - phones[i - 1][0] < PHRASE_BREAK <= pause[1] - phones[i - 1][0]:
                split[-1] = (phones[i - 1][0], 'SP')
        elif pause:
            split.append((pause[0], 'SP'))
        begins = pause[1] if pause else start
        split.append((begins, phone))
        following = phones[i + 1][1] if i + 1 < len(phones) else 'SIL'
        after = phones[i + 2][0] if i + 2 < len(phones) else len(samples) / RATE
        ended = _falls_silent(audible, begins, end, after) if {phone, following} <= VOICED else None
    return split


def _falls_silent(audible, start, end, after):
    """Where a voiced sound ends early, if the silence reaches the next sound and is long enough for a pause."""
    quiet = round(end * 200)
    while quiet > round((start + LEAST) * 200) and not audible[quiet - 1]:
        quiet -= 1
    return quiet / 200 if _begins(audible, end, after) - quiet / 200 >= SHORTEST and quiet / 200 < end else None


def _begins(audible, start, end):
    begins = round(start * 200)
    while begins < round((end - LEAST) * 200) and not audible[begins]:
        begins += 1
    return begins / 200


def _pause(heard, start, end):
    first, last = round(start * 200), round(end * 200)
    quiet = first
    while quiet < last and heard[quiet]:
        quiet += 1
    begins = quiet
    while begins < last and not heard[begins]:
        begins += 1
    if quiet - first >= RINGING * 200 or begins - quiet < SHORTEST * 200 or last - begins < LEAST * 200:
        return None
    return quiet / 200, begins / 200


def parse(track):
    """The sounds of a mouth track such as '0SIL 7S', as [(hundredths of a second, sound)]."""
    return [(int(at), phone) for at, phone in re.findall(r'(\d+)([A-Z]+)', track)]


def moved(track, starts, heard):
    """The track with the sounds of some words where `heard`, {word: track}, has them."""
    phones, starts = parse(track), dict(starts)
    for word, correction in heard.items():
        sounds = parse(correction)
        first = next(i for i, (at, _) in enumerate(phones) if at == starts[word])
        aligned = phones[first:first + len(sounds)]
        same = [phone for _, phone in aligned] == [phone for _, phone in sounds]
        if not same or any(abs(a - b) > 40 for (a, _), (b, _) in zip(aligned, sounds)):
            raise ValueError(f'The corrected place of "{word}" does not fit this recording. Listen to it again.')
        phones[first:first + len(sounds)] = sounds
        starts[word] = sounds[0][0]
    return written(phones), starts


def with_pauses(track, starts, samples):
    """The track and its word starts with the hidden pauses taken out of the words."""
    phones = parse(track)
    split = [(round(at * 100), phone) for at, phone in split_pauses([(at / 100, phone) for at, phone in phones], samples)]
    begins, rest = {}, iter(split)
    for at, phone in phones:
        begins[at] = next(new for new, sound in rest if new >= at and (sound == phone or (phone, sound) == ('SIL', 'SP')))
    return written(split), {word: begins.get(at, at) for word, at in starts.items()}


def written(phones):
    return ' '.join(f'{at}{phone}' for at, phone in phones)
