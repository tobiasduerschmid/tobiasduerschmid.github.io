# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["pocketsphinx==5.1.1", "num2words", "soundfile>=0.13", "scipy"]
# ///
"""Run uv run scripts/align-voidbound.py after rendering the crew and story.

Generate compact, audio-clocked facial animation keys for the speaking cast.
Only the resulting timing data ships. The player never needs a speech model.
"""
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
from typing import NamedTuple

from num2words import num2words
import numpy as np
from pocketsphinx import Decoder
from scipy.signal import resample_poly
import soundfile as sf

from voidbound_kept_cues import game_sources, kept_tracks, previous_tracks, still_spoken
from voidbound_voice_onsets import moved, with_pauses

ROOT = Path(__file__).resolve().parents[1]
TAKES = ROOT / 'assets/voidbound/speech'
ACTORS = {'drama3-mara', 'drama3-pilot', 'drama3-jules'}
PRONUNCIATIONS = {
    "kilometres": "K IH L AA M AH T ER Z",
    'queued': 'K Y UW D',
    'retries': 'R IY T R AY Z',
    'buoy': 'B UW IY',
    'minho': 'M IY N HH OW',
    "minho's": 'M IY N HH OW Z',
    "sophia's": 'S OW F IY AH Z',
    "buoy's": 'B OY Z',
    "probes'": 'P R OW B Z',
    'recalibrates': 'R IY K AE L AH B R EY T S',
    'synced': 'S IH NG K T',
    'ko': 'K OW',
    'idris': 'IH D R IH S',
    'lifeforms': 'L AY F F AO R M Z',
    'astrophysicist': 'AE S T R OW F IH Z IH S IH S T',
    'stargazer': 'S T AA R G EY Z ER',
    "scan's": 'S K AE N Z',
    "optical's": 'AA P T IH K AH L Z',
    'dyson': 'D AY S AH N',
    "spider's": 'S P AY D ER Z',
}

# Keep the spoken variant that best fits each take.
ALTERNATES = {
    "kilometres": "K IH L AH M IY T ER Z",
    'minho': 'M IH N HH OW',
    'buoy': 'B OY',
    "minho's": 'M IH N HH OW Z',
}

# How the cast says a word that the dictionary spells differently. These replace every entry of the dictionary.
SPOKEN = {
    'malik': ['M AH L IY K'],
    'kept': ['K EH P T'],
    'to': ['T AH', 'T UW'],
    'for': ['F AO R', 'F ER'],
    # Weak forms that the dictionary lacks. The search takes the one it hears.
    'at': ['AE T', 'AH T'],
    'as': ['AE Z', 'AH Z'],
    'had': ['HH AE D', 'HH AH D'],
    'from': ['F R AH M', 'F ER M'],
    'your': ['Y AO R', 'Y UH R', 'Y ER'],
}

# Words that the search puts in the wrong place, as heard in the recording: the first time a turn says the word.
# The sounds are in hundredths of a second. A SIL replaces the one that followed. The first entry is the start of the
# recording's hash: a new take has other times.
HEARD = {
    'intro-3-sophia': ('7db411e5571e', {'up': '554AH 577P 588SIL', 'we': '189W 196IY'}),
    'shipyard-3': ('d3302ffcb342', {'we': '479W 487IY'}),
}


class Turn(NamedTuple):
    key: str
    text: str
    samples: np.ndarray  # Mono, 16 kHz, relative to this turn's own start.
    recording: str  # The hash of the file that the turn is cut from.


def dialogue_turns(shot, take):
    """Cut dialogue from the delivered mix. Pauses belong to incoming lines."""
    path = TAKES / (shot['id'] + '.mp3')
    cues = shot['cues']
    starts = take['timing']['starts']
    duration = take['timing']['duration']
    if len(starts) != len(cues) or sha256(path.read_bytes()).hexdigest() != take['recording']:
        raise ValueError('Render the dialogue again before aligning ' + shot['id'])
    audio, rate = sf.read(path, dtype='float32')
    for i, cue in enumerate(cues):
        if cue['person'] in ('kite', 'tower'):
            continue
        end = starts[i + 1] - cues[i + 1]['pause'] if i + 1 < len(cues) else duration
        key = f"{shot['id']}-{i}"
        if not 0 <= starts[i] < end <= duration:
            raise ValueError('Invalid dialogue timing for ' + key)
        section = audio[round(starts[i] * rate):round(end * rate)]
        yield Turn(key, cue['words'], resample_poly(section, 16000, rate), take['recording'])


def crew_turn(line):
    path = TAKES / (line['id'] + '.mp3')
    audio, rate = sf.read(path, dtype='float32')
    return Turn(line['id'], line['words'], resample_poly(audio, 16000, rate), sha256(path.read_bytes()).hexdigest())


def words(text):
    text = re.sub(r'\bmin[-‐‑]ho\b', 'minho', text.lower().replace('’', "'"))
    text = re.sub(r'\d+', lambda m: num2words(int(m.group())), text)
    return re.findall("[a-z']+", text)


def listed(word):
    """The name of a word in the decoder's dictionary. An underscore marks our own pronunciation."""
    return word + '_' if word in SPOKEN else word


def plain(name):
    """The word behind a name in an alignment, without the number of its variant."""
    return name.partition('(')[0].rstrip('_')


def word_cues(decoder, segments, pad):
    """Interpolate articulations inside a word when the phone search fails."""
    phones, starts = [], {}
    for name, start, end in segments:
        if name[0].isalpha():
            starts.setdefault(plain(name), max(0, start - pad))
        units = (decoder.lookup_word(name) or 'SIL').split() if name[0].isalpha() else ['SIL']
        weights = [1.7 if unit[0] in 'AEIOU' else 1 for unit in units]
        for i, unit in enumerate(units):
            onset = start + round((end - start + 1) * sum(weights[:i]) / sum(weights))
            phones.append(f'{max(0, onset - pad)}{unit}')
    return [' '.join(phones), starts]


def align(decoder, turn, pad):
    samples = np.pad(turn.samples, (pad * 160, 3200))
    pcm = (np.clip(samples, -1, 1) * 32767).astype('<i2').tobytes()
    decoder.set_align_text(' '.join(map(listed, words(turn.text))))
    # First constrain the word boundaries. Then locate the individual
    # consonants and vowels within those words using the same waveform.
    for subwords in (False, True):
        if subwords:
            segments = [(w.word, w.start_frame, w.end_frame) for w in decoder.seg()]
            decoder.set_alignment()
        decoder.start_utt()
        decoder.process_raw(pcm, full_utt=True)
        try:
            decoder.end_utt()
        except RuntimeError:
            if not subwords or pad:
                raise
            print('Using word boundaries for', turn.key)
            return word_cues(decoder, segments, pad)
    phones, starts = [], {}
    for word in decoder.get_alignment():
        name = plain(word.name)
        if name[0].isalpha():
            starts.setdefault(name, max(0, word.start - pad))
        for phone in word:
            if phone.duration:
                phones.append(f'{max(0, phone.start - pad)}{phone.name}')
    if not phones or abs((phone.start + phone.duration) / 100 - len(samples) / 16000) > .1:
        raise ValueError('Incomplete alignment in ' + turn.key)
    return [' '.join(phones), starts]


def new_decoder(turn):
    # Rescoring can insert zero-length boundary words that leave no viable
    # path for individual phones, even on unsliced interview recordings.
    decoder = Decoder(loglevel='ERROR', frate=100, beam=1e-100, wbeam=1e-80, pbeam=1e-90, bestpath=False)
    for word in dict.fromkeys(words(turn.text)):
        if word in SPOKEN:
            for i, pronunciation in enumerate(SPOKEN[word], 1):
                decoder.add_word(listed(word) + (f'({i})' if i > 1 else ''), pronunciation)
            continue
        if not decoder.lookup_word(word):
            if word not in PRONUNCIATIONS:
                raise ValueError(f'Unknown pronunciation in {turn.key}: {word}')
            decoder.add_word(word, PRONUNCIATIONS[word])
        if word in ALTERNATES and not decoder.lookup_word(word + '(2)'):
            decoder.add_word(word + '(2)', ALTERNATES[word])
    return decoder


def heard_in(turn):
    """The corrected words of this very recording."""
    recording, words_heard = HEARD.get(turn.key, ('', {}))
    if words_heard and not turn.recording.startswith(recording):
        print('A new take: listen again to', ', '.join(words_heard), 'in', turn.key)
        return {}
    return words_heard


def align_turn(turn):
    print(turn.key, flush=True)
    # A word may land on the very last frame of a clipped take.
    # Vary the context before the first syllable if the search fails.
    for pad in (20, 10, 0):
        try:
            track, starts = align(new_decoder(turn), turn, pad)
            break
        except RuntimeError:
            if pad == 0:
                raise
    return list(with_pauses(*moved(track, starts, heard_in(turn)), turn.samples))


def export_tracks(name, cues):
    records = [f'  {json.dumps(key)}: {json.dumps(value, separators=(",", ":"))}' for key, value in cues.items()]
    return f'export const {name} = {{\n' + ',\n'.join(records) + '\n};\n'


def main():
    lines = json.loads(subprocess.check_output(['node', ROOT / 'scripts/voidbound-cast.mjs']))
    takes = json.loads((TAKES / 'takes.json').read_text())
    crew, dialogue = {}, {}
    for line in lines:
        if 'cues' in line:
            for turn in dialogue_turns(line, takes[line['id']]):
                dialogue[turn.key] = align_turn(turn)
        # A line shown with its speaker's face; the cast says so where the voice alone does not.
        elif line.get('face', line['voice'] in ACTORS):
            crew[line['id']] = align_turn(crew_turn(line))
    # A clip the cast no longer records keeps its timing while its MP3 is on disk and a module still names it
    # (voidbound_kept_cues.py); a retired wording's timing goes.
    cue_file = ROOT / 'js/voidbound/speech-cues.mjs'
    if cue_file.exists():
        previous = previous_tracks(cue_file.read_text(), 'performances')
        cast_ids, sources = {line['id'] for line in lines}, game_sources(ROOT)
        crew = kept_tracks(previous, crew, lambda key: (TAKES / (key + '.mp3')).is_file() and still_spoken(key, cast_ids, sources))
    header = '// Generated by scripts/align-voidbound.py. Phone and word starts in hundredths of a second.\n'
    output = header + export_tracks('performances', crew) + '\n' + export_tracks('openingPerformances', dialogue)
    (ROOT / 'js/voidbound/speech-cues.mjs').write_text(output)
    print('Aligned', len(crew), 'crew performances and', len(dialogue), 'dialogue turns')


if __name__ == '__main__':
    main()
