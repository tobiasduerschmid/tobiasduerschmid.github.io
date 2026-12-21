"""One gapless dialogue master per shot. Retain internal breaths and actor timing."""
import io
from hashlib import sha256
import numpy as np
from scipy.signal import butter, sosfilt
from narration_speech.audio import RATE, level, quicken, rest, write_mp3


def close_gaps(samples):
    """Shorten every silence longer than 270 ms to 190 ms."""
    size = RATE // 100
    frames = samples[:len(samples) // size * size].reshape(-1, size)
    quiet = np.sqrt(np.mean(frames ** 2, axis=1)) < 0.002
    pauses = np.flatnonzero(np.diff(np.r_[False, quiet, False])).reshape(-1, 2)
    pieces, start = [], 0
    # Keep at least 90 ms either side of speech. Blend only within silence.
    for left, right in pauses:
        if right - left < 27:
            continue
        a, b = (left + 9) * size, (right - 10) * size
        fade = np.linspace(0, 1, size, dtype='float32')
        pieces.extend([samples[start:a], samples[a:a + size] * (1 - fade) + samples[b:b + size] * fade])
        start = b + size
    return np.concatenate([*pieces, samples[start:]])


def toward_pace(samples, words, target):
    """A take chosen for its natural pace, moved toward the target by at most 8 percent either way."""
    samples = close_gaps(samples)
    pace = target * len(samples) / (60 * RATE * len(words.split()))
    return level(quicken(samples, min(1.08, max(1 / 1.08, pace))))


def game_pace(samples, words, target, maximum=1.4):
    """Cut long silence first, then change tempo without shifting pitch."""
    trimmed = close_gaps(samples)
    pace = target * len(trimmed) / (60 * RATE * len(words.split()))
    return level(quicken(trimmed, min(maximum, max(1, pace))))


def character(samples, person, scene):
    """Separate the private channel and the onboard agent from voices on deck. Narration stays dry."""
    if person == 'hana' and scene == 'distress':
        radio = sosfilt(butter(2, [245, 3900], btype='bandpass', fs=RATE, output='sos'), samples)
        # Retain some dry signal so high consonants carry over the score.
        return level(.21 * samples + .79 * np.tanh(2 * radio) / 2)
    if person == 'kite':
        # Very short, quiet reflections from the two console speakers.
        wet = samples.copy()
        for delay, gain in [(15, .14), (29, .075)]:
            offset = RATE * delay // 1000
            wet[offset:] += samples[:-offset] * gain
        return level(wet)
    return samples


def master(key, cues, record):
    chunks, starts, fingerprints = [], [], []
    length = 0
    for i, cue in enumerate(cues):
        pause = cue['pause']
        if i:
            chunks[-1] = rest(chunks[-1], pause)
            length += round(pause * RATE)
        starts.append(round(length / RATE, 3))
        samples = record(f'{key}/{i+1}', cue)
        if 'parts' in cue:
            pass  # Each sentence was paced on its own when it was recorded.
        elif 'pace' in cue:
            samples = toward_pace(samples, cue.get('said', cue['words']), cue['pace'])
        elif 'tempo' in cue:
            # Minho gives short orders, often in two phrases. Clear excess
            # dead air before any pitch-preserving tempo adjustment.
            samples = game_pace(samples, cue['words'], cue['tempo'], maximum=1.30)
        else:
            stretch = len(samples) * 142 / (RATE * 60 * len(cue['words'].split()))
            if stretch > 1.08:
                samples = level(quicken(samples, min(1.13, stretch)))
        samples = character(samples, cue['person'], key)
        # MP3 frame boundaries and encoder history change when a nearby line
        # is retaken. Fingerprint the final line PCM before concatenation.
        fingerprints.append(sha256(np.asarray(samples, dtype='<f4').tobytes()).hexdigest())
        chunks.append(samples)
        length += len(samples)
    output = io.BytesIO()
    write_mp3(output, np.concatenate(chunks))
    return output.getvalue(), {'duration': round(length / RATE, 3), 'starts': starts}, fingerprints
