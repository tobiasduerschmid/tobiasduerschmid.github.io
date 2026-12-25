"""One gapless dialogue master per shot. Retain internal breaths and actor timing."""
import io
from hashlib import sha256
import numpy as np
from scipy.signal import butter, sosfilt
from narration_speech.audio import RATE, level, quicken, rest, write_mp3


def close_gaps(samples, longest=.27, kept=.19):
    """Shorten every silence longer than LONGEST to KEPT, both in seconds."""
    size = RATE // 100
    frames = samples[:len(samples) // size * size].reshape(-1, size)
    quiet = np.sqrt(np.mean(frames ** 2, axis=1)) < 0.002
    pauses = np.flatnonzero(np.diff(np.r_[False, quiet, False])).reshape(-1, 2)
    pieces, start = [], 0
    before = round(kept * 100) // 2
    after = round(kept * 100) - before
    # Keep at least 90 ms either side of speech. Blend only within silence.
    for left, right in pauses:
        if right - left < round(longest * 100):
            continue
        a, b = (left + before) * size, (right - after) * size
        fade = np.linspace(0, 1, size, dtype='float32')
        pieces.extend([samples[start:a], samples[a:a + size] * (1 - fade) + samples[b:b + size] * fade])
        start = b + size
    return np.concatenate([*pieces, samples[start:]])


def close_ends(samples, before=.05, after=.15):
    """Leave BEFORE seconds of silence ahead of the first word and AFTER behind the last one."""
    silent, _ = _silences(samples, .002)
    sound = np.flatnonzero(~silent)
    if not len(sound):
        return samples
    size = RATE // 100
    first, last = max(0, sound[0] - round(before * 100)), min(len(silent), sound[-1] + 1 + round(after * 100))
    return samples[first * size:last * size]


def close_breaths(samples, heard, most=.5):
    """
    Where the actor takes a long breath between two words, keep MOST seconds: the end of it, right
    before the next word. HEARD is what was heard, as [word, start, end] in seconds.
    """
    _, runs = _silences(samples, .002)
    runs = [(a / 100, b / 100) for a, b in runs if b - a >= 8]
    cuts = []
    for (_, start, end), (_, following, _) in zip(heard, heard[1:]):
        inside = [(a, b) for a, b in runs if a > max(start, end - .05) and b < following + .12]
        if inside and inside[-1][1] - inside[0][0] > most:
            cuts.append((inside[0][0] + .08, inside[-1][1] - most + .08))
    fade = np.linspace(0, 1, round(.03 * RATE), dtype='float32')
    for a, b in reversed(cuts):
        left, right = round(a * RATE), round(b * RATE)
        joint = samples[left:left + len(fade)] * (1 - fade) + samples[right:right + len(fade)] * fade
        samples = np.concatenate([samples[:left], joint, samples[right + len(fade):]])
    return samples


def toward_pace(samples, words, target):
    """A take chosen for its natural pace, moved toward the target by at most 8 percent either way."""
    samples = close_gaps(samples)
    pace = target * len(samples) / (60 * RATE * len(words.split()))
    return level(quicken(samples, min(1.08, max(1 / 1.08, pace))))


# Kite speaks at a current voice assistant's pace: brisk while speaking, short pauses, no dead air at either end.
# The recordings check (render_voidbound.py --check) holds every Kite clip to these numbers.
ASSISTANT = dict(
    wpm=190,              # words a minute while speaking, pauses over `gap` left out
    wpm_range=(185, 195),  # what every clip must measure
    gap=.20,              # a silence longer than this is a pause
    pause=.22,            # the longest pause kept, between sentences; pauses inside them are shorter still
    pause_limit=.30,      # the longest pause a clip may have (a breath the encoder smooths can join two)
    edge=.03,             # silence added at either end (the encoder adds about 40 ms more at the start)
    end_limit=.08,        # the most silence a clip may have at either end
    quiet=.002,           # level below which a 10 ms frame is silent
    fastest=1.3,          # the most a take is quickened
    slowest=.9,           # the most a take that is already faster is slowed
)


def _silences(samples, quiet):
    """Runs of silent 10 ms frames as [start, end) frame pairs."""
    size = RATE // 100
    frames = samples[:len(samples) // size * size].reshape(-1, size)
    silent = np.sqrt(np.mean(frames ** 2, axis=1)) < quiet
    return silent, np.flatnonzero(np.diff(np.r_[False, silent, False])).reshape(-1, 2)


def assistant_measure(samples, words, rules=ASSISTANT):
    """Lead and tail silence, the pauses inside, and the words a minute while speaking."""
    size = RATE // 100
    silent, runs = _silences(samples, rules['quiet'])
    sound = np.flatnonzero(~silent)
    if not len(sound):
        return dict(lead=len(samples) / RATE, tail=0., pauses=[], wpm=0.)
    first, last = sound[0], sound[-1] + 1
    pauses = [(b - a) / 100 for a, b in runs if a > first and b < last and (b - a) / 100 > rules['gap']]
    speaking = (last - first) / 100 - sum(pauses)
    return dict(lead=first / 100, tail=(len(silent) - last) / 100 + (len(samples) % size) / RATE, pauses=pauses,
                wpm=len(words.split()) / speaking * 60)


def assistant_faults(samples, words, rate=RATE, rules=ASSISTANT):
    """What keeps a clip from Kite's pace: an end silence, a pause or a speaking rate outside `rules`."""
    if samples.ndim > 1:
        samples = samples.mean(axis=1)
    if rate != RATE:
        from scipy.signal import resample_poly
        samples = resample_poly(samples, RATE, rate).astype('float32')
    found = assistant_measure(samples, words, rules)
    faults = []
    for end in ('lead', 'tail'):
        if found[end] > rules['end_limit']:
            faults.append(f'{end} silence {found[end]:.2f} s')
    faults += [f'pause {pause:.2f} s' for pause in found['pauses'] if pause > rules['pause_limit']]
    low, high = rules['wpm_range']
    if not low <= found['wpm'] <= high:
        faults.append(f"{found['wpm']:.0f} words a minute")
    return faults


def _capped(samples, rules):
    """The sound from its first to its last frame, every pause inside shortened to `pause`."""
    size = RATE // 100
    silent, runs = _silences(samples, rules['quiet'])
    sound = np.flatnonzero(~silent)
    keep = round(rules['pause'] * 100)
    pieces, start = [], sound[0] * size
    for a, b in runs:
        if a <= sound[0] or b > sound[-1] + 1 or b - a <= keep:
            continue
        # Keep half the allowed pause on each side, so word ends and onsets stay whole.
        pieces.append(samples[start:(a + keep // 2) * size])
        start = (b - (keep - keep // 2)) * size
    pieces.append(samples[start:(sound[-1] + 1) * size])
    return np.concatenate(pieces)


def assistant_pace(samples, words, rules=ASSISTANT):
    """Shorten every pause to `pause`, quicken to `wpm` while speaking at the same pitch, and trim both ends to `edge`."""
    size = RATE // 100
    # Measure at the level the clip ships at, so the check finds the same pauses.
    samples = level(samples)
    silent, runs = _silences(samples, rules['quiet'])
    sound = np.flatnonzero(~silent)
    if not len(sound):
        return samples
    body = _capped(samples, rules)
    edge = np.zeros(round(rules['edge'] * RATE), dtype='float32')
    # Quicken toward the target, measuring the result each time: WSOLA does not shorten pauses and words alike.
    for _ in range(4):
        now = assistant_measure(body, words, rules)['wpm']
        if not now or abs(now - rules['wpm']) <= 2:
            break
        quick = level(quicken(body, min(rules['fastest'], max(rules['slowest'], rules['wpm'] / now))))
        # Quickening leaves a faded tail: trim to the sound again.
        silent, _ = _silences(quick, rules['quiet'])
        sound = np.flatnonzero(~silent)
        body = quick[sound[0] * size:(sound[-1] + 1) * size]
    # Slowing a fast take lengthens its pauses again: cap them once more.
    return np.concatenate([edge, _capped(body, rules), edge])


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
        elif 'feels' in cue:
            # The pauses and the pace belong to the acting. Only a silence that would stop the film gets shorter.
            samples = quicken(close_gaps(close_ends(samples), cue['longest'] + .02, cue['longest']), cue['quicker']) * 10 ** (cue['gain'] / 20)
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
