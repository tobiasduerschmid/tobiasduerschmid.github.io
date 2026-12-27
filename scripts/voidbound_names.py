"""Check how a take says the pilot's name: which of its two syllables carries the stress.

Whisper's word timestamps locate the name. Inside it, the quietest point
between the two vowels (the L) splits the syllables. A take passes when the
second syllable is the stressed one: longer and not quieter than the first,
with a long vowel, as in muh-LEEK.
"""
import numpy as np

from narration_speech.audio import RATE

NAME = 'Malik'
# The one setting for how the crew says the name: 'second' is muh-LEEK,
# 'first' is MAL-ick. Takes that put the stress elsewhere are passed over.
STRESS = 'second'
# Seconds and decibels a second syllable needs to count as stressed and long.
LONG_VOWEL = .17
LEVEL_MARGIN = 1.5


def name_syllables(samples):
    """Lengths and peak levels of the name's two syllables, and what Whisper heard there."""
    import librosa
    import mlx_whisper

    y = librosa.resample(samples.astype(np.float32), orig_sr=RATE, target_sr=16000)
    result = mlx_whisper.transcribe(y, path_or_hf_repo='mlx-community/whisper-large-v3-turbo', word_timestamps=True)
    words = [w for segment in result['segments'] for w in segment['words']]
    found = [w for w in words if w['word'].strip(' ,.!?').lower().replace('-', '') in
             ('malik', 'maleek', 'malek', 'malick', 'mallick', 'muhleek', 'malique', 'maliq')]
    if not found:
        return {'heard': result['text'].strip(), 'found': False}
    word = found[0]
    a, b = int(word['start'] * 16000), int(word['end'] * 16000)
    segment = y[a:b]
    hop = 160
    rms = librosa.feature.rms(y=segment, frame_length=480, hop_length=hop)[0]
    db = 20 * np.log10(rms + 1e-9)
    voiced = np.flatnonzero(db > db.max() - 25)
    if len(voiced) < 6:
        return {'heard': word['word'].strip(), 'found': True, 'ok': False}
    first, last = voiced[0], voiced[-1]
    # The L: the quietest frame in the middle half of the sounding name.
    lo, hi = first + (last - first) // 4, last - (last - first) // 4
    dip = lo + int(np.argmin(db[lo:hi + 1]))
    s1, s2 = (dip - first) * hop / 16000, (last - dip) * hop / 16000
    l1, l2 = float(db[first:dip].max()), float(db[dip:last + 1].max())
    ok = (s2 > s1 and s2 >= LONG_VOWEL and l2 >= l1 - LEVEL_MARGIN) if STRESS == 'second' else (s1 >= s2 and l1 >= l2)
    return {'heard': word['word'].strip(), 'found': True, 'syllable1': round(s1, 2), 'syllable2': round(s2, 2),
            'level1': round(l1, 1), 'level2': round(l2, 1), 'ok': bool(ok)}


def says_name(written):
    return NAME.lower() in written.lower()


def stress_score(check):
    """How strongly a take leans to the wanted syllable: passing takes first, then by length and level."""
    if not check.get('found') or 'syllable1' not in check:
        return (0, -9.)
    lean = (check['syllable2'] - check['syllable1']) + (check['level2'] - check['level1']) / 20
    return (1 if check['ok'] else 0, lean if STRESS == 'second' else -lean)


def keep_named(takes):
    """Of takes saying the name, those with the best stress: every passing take, else the best one."""
    for take in takes:
        take['name'] = name_syllables(take['samples'])
    best = max(stress_score(take['name']) for take in takes)
    passing = [take for take in takes if stress_score(take['name'])[0] == 1]
    return passing or [take for take in takes if stress_score(take['name']) == best]
