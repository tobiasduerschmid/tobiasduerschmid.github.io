"""Choose takes. Sophia's paced ones: heard exactly as written, nearest her target pace, liveliest when it matters.

Drama 3 has no speed control and copies pace from the voice's reference clip,
so pace varies from take to take. Rendering several takes and keeping the one
whose natural pace is nearest the target lets the mix change her speed by only
a few percent, which keeps the change of speed sounding like her.
"""
import hashlib
import json
from pathlib import Path

import numpy as np

from narration_speech.audio import RATE, decode, level, trim
from narration_speech.transcript import mismatch, transcribe, transcribe_words
from voidbound_feelings import REACH, VOICES, carries, measure
from voidbound_mix import close_breaths, close_gaps
from voidbound_names import keep_named, says_name, STRESS

TAKES = 6
# The mix may speed a take up by this much at most.
TRIM = 1.08


def natural_pace(samples, words):
    """Words per minute once long silences are shortened, as the mix will do."""
    return len(words.split()) * 60 * RATE / len(close_gaps(samples))


def liveliness(samples):
    """Spread of loudness across the speech, in decibels."""
    size = RATE // 50
    frames = samples[:len(samples) // size * size].reshape(-1, size)
    db = 20 * np.log10(np.sqrt(np.mean(frames ** 2, axis=1)) + 1e-9)
    return float(np.std(db[db > db.max() - 40]))


def median_pitch(samples):
    """Median fundamental of the voiced frames, in Hz, by autocorrelation (80 to 500 Hz)."""
    size, hop = RATE // 25, RATE // 100
    low, high = RATE // 500, RATE // 80
    pitches = []
    for start in range(0, len(samples) - size, hop):
        frame = samples[start:start + size] - samples[start:start + size].mean()
        energy = float(frame @ frame)
        if energy < 1e-4 * size:
            continue
        corr = np.correlate(frame, frame, 'full')[size - 1:]
        lag = low + int(np.argmax(corr[low:high]))
        if corr[lag] > .5 * corr[0]:
            pitches.append(RATE / lag)
    return float(np.median(pitches)) if pitches else 0.


def laugh_marks(samples):
    """Signs of a laugh or a breath in a take: sound before the first vowel, breathy bursts, pitch leaps.

    Returns the seconds of breathy sound before the first vowel, the seconds of
    unvoiced sound longer than a consonant, and the count of jumps of more than
    six semitones within 30 ms, as a laugh's "ha-ha" makes.
    """
    import librosa

    y = librosa.resample(samples.astype(np.float32), orig_sr=RATE, target_sr=16000)
    hop = 160
    rms = librosa.feature.rms(y=y, frame_length=480, hop_length=hop)[0]
    db = 20 * np.log10(rms / rms.max() + 1e-9)
    f0, voiced, _ = librosa.pyin(y, fmin=90, fmax=600, sr=16000, frame_length=1024, hop_length=hop)
    n = min(len(db), len(voiced))
    db, voiced, f0 = db[:n], voiced[:n], f0[:n]
    sounding = db > -30
    first_sound = int(np.argmax(sounding))
    first_vowel = int(np.argmax(voiced & (db > -12)))
    lead = max(0, first_vowel - first_sound) * hop / 16000
    burst, longest = 0, 0
    for loud, v in zip(sounding, voiced):
        burst = burst + 1 if loud and not v else 0
        longest = max(longest, burst)
    pitch = 12 * np.log2(np.where(voiced, f0, np.nan) / 100)
    jumps = int(np.sum(np.abs(pitch[3:] - pitch[:-3]) > 6))
    return dict(lead=round(lead, 2), unvoiced=round(longest * hop / 16000, 2), leaps=jumps)


def plain(take):
    """A take with no laugh: a clean start, no breathy burst longer than a consonant, no laughing leaps."""
    m = take.setdefault('laugh', laugh_marks(take['samples']))
    return m['lead'] <= .09 and m['unvoiced'] <= .16 and m['leaps'] <= 2


def choose(takes, words, target, emphatic, home=None):
    """The correct take whose pace the mix can reach; among those within reach, the liveliest if emphatic.

    With a home pitch, a take that climbs well above it loses to a warmer one of similar pace.
    """
    fewest = min(take['slips'] for take in takes)
    candidates = [take for take in takes if take['slips'] == fewest]
    for take in candidates:
        take['factor'] = target / natural_pace(take['samples'], words)
        take['climb'] = max(0., median_pitch(take['samples']) / home - 1.08) if home else 0.
    reach = [take for take in candidates if abs(np.log(take['factor'])) <= np.log(TRIM)]
    if emphatic and reach:
        return max(reach, key=lambda take: liveliness(take['samples']) - 20 * take['climb'])
    return min(candidates, key=lambda take: abs(np.log(take['factor'])) + take['climb'])


# The usual pitch of each voice that prefers its warmer takes.
HOME_PITCH = {'Fish Audio Drama 3, Sophia Ko': 241}


def played_key(identity, spoken, feelings):
    return hashlib.sha256(f"{identity}:{spoken}:{','.join(feelings)}:{TAKES}:played-1".encode()).hexdigest()[:20]


def played_speech(speaker, work, spoken, written, voice, feelings, retake, longest=0):
    """
    Samples of the correct take that carries its feelings best, one for each sentence. Cached like
    paced takes. A breath between two words lasts up to LONGEST seconds, or half a second.
    """
    import soundfile as sf

    key = played_key(speaker.identity, spoken, feelings)
    clip, note = Path(work) / f'played-{key}.wav', Path(work) / f'played-{key}.json'
    if clip.exists() and note.exists() and not retake:
        record = json.loads(note.read_text())
        return close_breaths(sf.read(clip, dtype='float32')[0], record['words'], max(.5, longest)), record
    takes = []
    for _ in range(TAKES):
        samples = trim(decode(speaker._synthesize(spoken)))
        heard, times = transcribe_words(samples)
        said = measure(samples, written, times, *REACH[voice])
        takes.append(dict(samples=samples, heard=heard, words=times, slips=mismatch(written, spoken, heard).rate,
                          carries=round(carries(said, feelings, VOICES[voice]), 2)))
    fewest = min(take['slips'] for take in takes)
    best = max((take for take in takes if take['slips'] == fewest), key=lambda take: take['carries'])
    samples = level(best['samples'])
    record = dict(heard=best['heard'], words=best['words'], slips=best['slips'], carries=best['carries'],
                  alternatives=sorted((take['carries'] for take in takes), reverse=True))
    sf.write(clip, samples, RATE, subtype='FLOAT')
    note.write_text(json.dumps(record))
    return close_breaths(samples, record['words'], max(.5, longest)), record


def named_speech(speaker, work, spoken, written, retake):
    """Six takes of a line that says the pilot's name; the best stressed, then the most typical length."""
    import soundfile as sf

    key = hashlib.sha256(f'{speaker.identity}:{spoken}:named-{STRESS}:{TAKES}'.encode()).hexdigest()[:20]
    clip, note = Path(work) / f'named-{key}.wav', Path(work) / f'named-{key}.json'
    if clip.exists() and note.exists() and not retake:
        return sf.read(clip, dtype='float32')[0], json.loads(note.read_text())
    takes = []
    for _ in range(TAKES):
        samples = trim(decode(speaker._synthesize(spoken)))
        heard = transcribe(samples)
        takes.append(dict(samples=samples, heard=heard, slips=mismatch(written, spoken, heard).rate))
    fewest = min(take['slips'] for take in takes)
    takes = keep_named([take for take in takes if take['slips'] == fewest])
    median = sorted(len(take['samples']) for take in takes)[len(takes) // 2]
    best = min(takes, key=lambda take: abs(len(take['samples']) - median))
    samples = level(best['samples'])
    record = dict(heard=best['heard'], slips=best['slips'], name=best['name'])
    sf.write(clip, samples, RATE, subtype='FLOAT')
    note.write_text(json.dumps(record))
    return samples, record


def paced_speech(speaker, work, spoken, written, target, emphatic, retake, plainly=False):
    """Samples of the chosen take, cached by speaker, spoken words, target pace and choice rule."""
    import soundfile as sf

    home = HOME_PITCH.get(speaker.name)
    rule = f':home{home}' if home else ''
    if says_name(written):
        rule += f':name-{STRESS}'
    if plainly:
        rule += ':plain'
    key = hashlib.sha256(f'{speaker.identity}:{spoken}:{target}:{emphatic}:{TAKES}{rule}'.encode()).hexdigest()[:20]
    clip, note = Path(work) / f'paced-{key}.wav', Path(work) / f'paced-{key}.json'
    if clip.exists() and note.exists() and not retake:
        return sf.read(clip, dtype='float32')[0], json.loads(note.read_text())
    takes = []
    for _ in range(TAKES):
        samples = trim(decode(speaker._synthesize(spoken)))
        heard = transcribe(samples)
        takes.append(dict(samples=samples, heard=heard, slips=mismatch(written, spoken, heard).rate))
    if plainly:
        # No laugh or breath comes before everything else, then the name, then pace.
        takes = [take for take in takes if plain(take)] or [min(takes, key=lambda take: sum(laugh_marks(take['samples']).values()))]
    if says_name(written):
        # How the pilot's name is said comes before pace.
        takes = keep_named(takes)
    best = choose(takes, written, target, emphatic, home)
    samples = level(best['samples'])
    record = dict(heard=best['heard'], slips=best['slips'], natural=round(natural_pace(samples, written), 1),
                  pitch=round(median_pitch(samples)),
                  name=best.get('name'),
                  laugh=best.get('laugh'),
                  target=target, alternatives=sorted(round(natural_pace(t['samples'], written)) for t in takes))
    sf.write(clip, samples, RATE, subtype='FLOAT')
    note.write_text(json.dumps(record))
    return samples, record
