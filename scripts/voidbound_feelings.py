"""How each sentence of a take is spoken, and how well that carries a feeling.

Nobody can choose between six takes by one number for "lively". Joy is quick, high and full of
movement, but longing is slow, soft and nearly still, and a lively take of it is a wrong one. So a
line that is played names a feeling for each of its sentences, and the take wins whose voice went
furthest where that feeling takes a voice. FEELINGS follows the reviews of how emotion sounds in
speech (Juslin and Laukka 2003, Scherer 2003).
"""
import re

import numpy as np

# What is measured in every sentence. Up is more.
#   pitch   the middle of the voice, in semitones        span   how far it moves, in semitones
#   fall    the end against the beginning, in semitones  rate   words a minute while speaking
#   pause   silence inside the sentence, in seconds      loud   level, in dB
#   effort  bright against dark sound, in dB             clear  voice against breath, in dB
MEASURES = ('pitch', 'span', 'fall', 'rate', 'pause', 'loud', 'effort', 'clear')

FEELINGS = {
    'plain': {},
    'tense': dict(pitch=.5, rate=.6, clear=-.2),
    'hushed': dict(loud=-1, clear=-.8, effort=-.8, rate=-.5, pitch=-.2),
    'relief': dict(pitch=.4, span=.7, clear=-.4, fall=-.4, rate=-.3),
    'sinking': dict(fall=-1, loud=-.4, rate=-.4),
    'longing': dict(rate=-1, loud=-.6, clear=-.5, pause=.5, fall=-.3),
    'tender': dict(rate=-.7, loud=-.6, effort=-.6, clear=-.3),
    'unsettled': dict(rate=-.6, span=.4, loud=-.3, pause=.4, pitch=.1),
    'amazed': dict(pitch=.8, span=1, rate=.3, loud=.3),
    'awe': dict(rate=-.9, clear=-.6, span=.6, pitch=.3, loud=-.3),
    'glow': dict(pitch=.5, span=.9, loud=.1, rate=.1),
    'firm': dict(pitch=-.7, loud=.6, effort=.6, fall=-.6, rate=-.3),
    'dread': dict(pitch=-1, rate=-1, loud=-.4, span=-.2, pause=.4),
    'restless': dict(rate=.4, span=.7, pitch=.4),
    'spark': dict(pitch=.8, span=.9, rate=.6, loud=.5),
    'hope': dict(pitch=.6, span=.8, clear=-.2, fall=.3),
    'urgent': dict(rate=.7, loud=.6, effort=.6, pitch=.3),
}

# How each voice speaks when all its lines are taken together: the middle and the spread of every
# measure, in the order of MEASURES. Measured on 392 takes of the first story clip, December 2026.
VOICES = {
    'drama3-jules': ((0., 2.8), (9.4, 3.6), (-5.1, 2.6), (133, 33), (0., .33), (-18.7, 3.1), (-12.7, 3.8), (12., 3.)),
    'drama3-mara': ((14.6, 2.4), (9.4, 2.5), (-6.7, 3.3), (175, 39), (0., .13), (-18.9, 3.4), (-8., 3.3), (13., 2.9)),
    'drama3-pilot': ((1.7, 1.6), (9.7, 2.9), (-4.3, 2.8), (148, 37), (.16, .39), (-22., 1.3), (-14.9, 1.9), (13.3, 2.2)),
    'drama3-sophia': ((15.8, 2.4), (9.6, 2.9), (-3.5, 3.5), (166, 28), (.15, .2), (-21.5, 1.7), (-9.3, 3.3), (13.5, 2.2)),
}
# The lowest and the highest tone to look for in each voice, in Hz.
REACH = {'drama3-jules': (60, 380), 'drama3-pilot': (60, 380), 'drama3-mara': (110, 560), 'drama3-sophia': (110, 560)}


def sentences(text):
    return [part for part in re.split(r'(?<=[.!?])\s+', text.strip()) if part]


def _bare(word):
    return re.sub(r'[^a-z0-9]', '', word.lower().replace('’', "'"))


def sentence_times(written, heard, length):
    """Where each sentence begins and ends, in seconds. HEARD lists [word, start, end]."""
    parts, first, spans = sentences(written), 0, []
    if not heard:
        return [(length * i / len(parts), length * (i + 1) / len(parts)) for i in range(len(parts))]
    for i, part in enumerate(parts):
        start = heard[min(first, len(heard) - 1)][1]
        if i == len(parts) - 1:
            spans.append((start, length))
            break
        words = part.split()
        # A number can be fewer words on paper than in the mouth, so look for the last word itself.
        # If it is the number itself, the transcript still ends its sentence there.
        near = range(max(first, first + len(words) - 6), len(heard))
        ends = [j for j in near if _bare(heard[j][0]) == _bare(words[-1])] or [j for j in near if heard[j][0][-1:] in '.!?']
        last = ends[0] if ends else min(len(heard) - 2, first + len(words) - 1)
        spans.append((start, heard[last][2]))
        first = last + 1
    return spans


def measure(samples, written, heard, lowest, highest):
    """One dict of MEASURES for every sentence, or None for one that has hardly any voice in it."""
    import librosa
    from scipy.signal import resample_poly

    rate, hop = 16000, 160
    y = resample_poly(samples, 2, 3).astype('float32')
    f0, voiced, _ = librosa.pyin(y, fmin=lowest, fmax=highest, sr=rate, frame_length=1024, hop_length=hop)
    n = len(f0)
    rms = librosa.feature.rms(y=y, frame_length=480, hop_length=hop)[0][:n]
    power = np.abs(librosa.stft(y, n_fft=512, hop_length=hop))[:, :n] ** 2
    pitch_of = np.fft.rfftfreq(512, 1 / rate)
    dark = power[(pitch_of >= 80) & (pitch_of < 1000)].sum(0)
    bright = power[(pitch_of >= 1000) & (pitch_of < 5000)].sum(0)
    window = np.hanning(640)
    shape = np.correlate(window, window, 'full')[639:]

    def clearness(i):
        frame = y[max(0, i * hop - 320):i * hop + 320]
        if len(frame) < 640:
            return np.nan
        frame = (frame - frame.mean()) * window
        alike = np.correlate(frame, frame, 'full')[639:]
        alike = alike / alike[0] / (shape / shape[0] + 1e-9)
        lag = int(round(rate / f0[i]))
        share = min(.9999, max(.02, alike[max(1, lag - 3):lag + 4].max()))
        return 10 * np.log10(share / (1 - share))

    found = []
    for part, (start, end) in zip(sentences(written), sentence_times(written, heard, len(y) / rate)):
        a, b = int(start * 100), min(n, int(end * 100) + 1)
        inside = np.zeros(n, bool)
        inside[a:b] = True
        voice = inside & voiced & ~np.isnan(f0) & (rms > rms.max() * 10 ** (-32 / 20))
        if voice.sum() < 6:
            found.append(None)
            continue
        tones = 12 * np.log2(f0[voice] / 100)
        loud = rms[a:b] > rms.max() * 10 ** (-34 / 20)
        edges = np.flatnonzero(np.diff(np.r_[False, ~loud, False].astype(int))).reshape(-1, 2)
        gaps = [(q - p) / 100 for p, q in edges if p > 0 and q < b - a and q - p >= 15]
        sounding = np.flatnonzero(loud)
        speaking = (sounding[-1] - sounding[0] + 1) / 100 - sum(gaps)
        quarter = max(3, len(tones) // 4)
        found.append(dict(
            pitch=float(np.median(tones)),
            span=float(np.percentile(tones, 95) - np.percentile(tones, 5)),
            fall=float(np.median(tones[-quarter:]) - np.median(tones[:quarter])),
            rate=60 * len(part.split()) / max(.2, speaking),
            pause=float(sum(gaps)),
            loud=float(20 * np.log10(np.sqrt((rms[voice] ** 2).mean()) + 1e-9)),
            effort=float(10 * np.log10(bright[voice].sum() / dark[voice].sum())),
            clear=float(np.nanmedian([clearness(i) for i in np.flatnonzero(voice)[::3]]))))
    return found


def carries(said, feelings, usual):
    """How far a take goes where its feelings need it: about 0 for the usual voice, 1 for a strong reading.

    USUAL has the middle and the spread of each measure for this voice. What goes beyond any normal
    reading counts against a take, and a plain sentence is best close to the usual voice.
    """
    if len(said) != len(feelings) or any(sentence is None for sentence in said):
        return -9.
    scores = []
    for sentence, feeling in zip(said, feelings):
        off = {key: (sentence[key] - middle) / spread for key, (middle, spread) in zip(MEASURES, usual)}
        needs = FEELINGS[feeling]
        if not needs:
            scores.append(.45 - .15 * np.mean([abs(off[key]) for key in ('pitch', 'rate', 'loud')]))
            continue
        reached = sum(way * np.clip(off[key], -2, 2) for key, way in needs.items())
        beyond = sum(max(0., abs(off[key]) - 2.7) for key in needs)
        scores.append(reached / sum(abs(way) for way in needs.values()) - .5 * beyond)
    return float(np.mean(scores))
