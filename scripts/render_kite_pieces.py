# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "soundfile>=0.13", "pyloudnorm", "num2words", "mlx-whisper", "librosa", "pocketsphinx==5.1.1"]
# ///
"""Record the pieces Kite's joined lines are made of, and write the manifest the game joins them by.

scripts/kite-pieces-plan.mjs names the lines of Dead Air's board that are joined at runtime: per variant its fixed
text and its number slots. This records, in Kite's voice (render_kite_voice.py, treatment E):

- each variant once, said with the numbers of one of its reachable wordings; Whisper's word times locate the
  numbers, and the fixed pieces are cut between them at the quietest point near each boundary;
- each number unit inside a carrier sentence of its own kind ("We counted 24 ticks on the strip today." for a number
  with "ticks" in the middle of a sentence, "On the dial today, the value was 7." for a bare number at an end), cut
  out with the word after it the same way.

A whole sentence is matched to -23 LUFS before it is cut, so a piece keeps its level within the sentence. Each piece
is assets/voidbound/speech/kite-pieces/<id>.mp3: a 1 ms marker pulse, 0.2 s of silence, the piece and 0.2 s of
silence. A decoder may add or drop samples at the start of an MP3; the game finds the pulse's peak and counts from
there, so every decoder cuts at the same sample. js/voidbound/kite-pieces.mjs lists each piece's length, each
variant's pattern and parts, and the units; tests/fixtures/kite-pieces-check.json holds two decoded pieces for the
browsers' check.

  uv run scripts/render_kite_pieces.py --server http://127.0.0.1:8000 [--only-units] [--retake ID ...]
"""
import argparse
import base64
import difflib
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from narration_speech.audio import RATE, level, quicken, write_mp3  # noqa: E402
from narration_speech.transcript import transcribe  # noqa: E402
from render_kite_voice import KEPT, Speaker, choose, tagged, LOW, HIGH  # noqa: E402

OUT = ROOT / 'assets/voidbound/speech/kite-pieces'
MANIFEST = ROOT / 'js/voidbound/kite-pieces.mjs'
CHECK = ROOT / 'tests/fixtures/kite-pieces-check.json'
PULSE = 24                      # the marker: a 1 ms half sine, its peak at sample 12
GAP = round(.2 * RATE)          # silence after the marker and after the piece
LEAD = PULSE + GAP - PULSE // 2  # from the marker's peak to the piece's first sample
CARRIERS = {
    'ticks-mid': 'We counted {n} ticks on the strip today.',
    'ticks-final': 'On the strip today, we counted {n} ticks.',
    'watts-mid': 'The rails drew {n} watts on the last run.',
    'watts-final': 'On the last run, the rails drew {n} watts.',
    'tick-mid': 'We counted {n} tick on the strip today.',
    'tick-final': 'On the strip today, we counted {n} tick.',
    'watt-mid': 'The rails drew {n} watt on the last run.',
    'watt-final': 'On the last run, the rails drew {n} watt.',
    'minutes-mid': 'We spent {n} minutes on the first filter.',
    'minute-mid': 'We spent {n} minute on the first filter.',
    'parts-mid': 'We still have {n} parts to fill in.',
    'part-mid': 'We still have {n} part to fill in.',
    'bare-pause': 'The first value was {n}, and the next was larger.',
    'bare-mid': 'A value of {n} was on the dial today.',
    'bare-final': 'On the dial today, the value was {n}.',
}


def unit_clip(kind, value):
    return f"kiteu-{kind}-{str(value).replace('.', 'p')}"


def expand(word):
    """A word as plain lowercase tokens, numbers spelled out: "24" and "twenty-four" are both "twenty four"."""
    from num2words import num2words
    word = re.sub(r'(\d),(\d{3})', r'\1\2', word.lower().replace('’', "'").replace('-', ' '))
    word = re.sub(r'\d+(?:\.\d+)?', lambda m: ' ' + num2words(float(m.group()) if '.' in m.group() else int(m.group())).replace('-', ' ') + ' ', word)
    tokens = [token for token in (re.sub(r"[^a-z0-9']", '', part) for part in word.split()) if token]
    # Whisper hears "wait" and "weight" alike; only their place in the sentence matters here.
    return [SAME.get(token, token) for token in tokens]


SAME = {'weight': 'wait', 'weighted': 'waited', 'weights': 'waits'}


def heard_words(samples):
    """Whisper's words as tokens with their times, in seconds (a word of several tokens shares its times)."""
    import mlx_whisper
    from scipy.signal import resample_poly
    y = resample_poly(samples, 2, 3).astype('float32')
    result = mlx_whisper.transcribe(y, path_or_hf_repo='mlx-community/whisper-large-v3-turbo', word_timestamps=True,
                                    language='en', temperature=0.0, condition_on_previous_text=False)
    # A number heard as one word ("1,500", "7.75") spans several written words: its time is shared among them in
    # proportion to their letters, so a cut can fall inside it (the quietest point near there refines it).
    out = []
    for segment in result['segments']:
        for w in segment['words']:
            tokens = expand(w['word'])
            total = sum(len(t) for t in tokens) or 1
            at = w['start']
            for token in tokens:
                share = (w['end'] - w['start']) * len(token) / total
                out.append(dict(word=token, start=at, end=at + share))
                at += share
    return out


_aligner = None


def sphinx_spans(samples, written):
    """Each written word's (start, end) from a forced alignment of the take to its words (the game's own aligner,
    scripts/align-voidbound.py): exact inside a number Whisper writes as one word ("7.5", "1,500"). None when the
    alignment fails."""
    global _aligner
    import importlib.util
    from scipy.signal import resample_poly
    if _aligner is None:
        spec = importlib.util.spec_from_file_location('align_voidbound', ROOT / 'scripts/align-voidbound.py')
        _aligner = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(_aligner)
    al = _aligner
    probe = al.Decoder(loglevel='ERROR')
    for word in al.words(written):
        if not probe.lookup_word(word) and word not in al.PRONUNCIATIONS and word not in getattr(al, 'SPOKEN', {}):
            base = word.removesuffix("'s")
            phones = probe.lookup_word(base)
            if phones and base != word:
                al.PRONUNCIATIONS[word] = phones + (' S' if phones.split()[-1] in ('P', 'T', 'K', 'F', 'TH') else ' Z')
    pad = 20
    y = np.pad(resample_poly(samples, 2, 3).astype('float32'), (pad * 160, 3200))
    try:
        decoder = al.new_decoder(al.Turn('unit', written, y, ''))
        decoder.set_align_text(' '.join(map(al.listed, al.words(written))))
        decoder.start_utt()
        decoder.process_raw((np.clip(y, -1, 1) * 32767).astype('<i2').tobytes(), full_utt=True)
        decoder.end_utt()
        segments = [(w.start_frame, w.end_frame) for w in decoder.seg() if w.word[0].isalpha()]
    except (RuntimeError, ValueError):
        return None
    spans, k = [], 0
    for word in written.split():
        n = len(al.words(word))
        part = segments[k:k + n]
        k += n
        spans.append(((part[0][0] - pad) / 100, (part[-1][1] + 1 - pad) / 100) if n and len(part) == n else None)
    return Forced(spans) if k == len(segments) and all(spans) else None


class Forced(list):
    """Word times from the forced alignment: exact, so a cut stays close to them."""


def word_spans(samples, written):
    """Each written word's (start, end): the forced alignment where it works, else Whisper's word times."""
    forced = sphinx_spans(samples, written)
    return forced if forced else whisper_spans(samples, written)


def whisper_spans(samples, written):
    """For each written word, the (start, end) Whisper heard it at, or None where the two do not line up."""
    heard = heard_words(samples)
    tokens, owner = [], []
    for index, word in enumerate(written.split()):
        for token in expand(word):
            tokens.append(token)
            owner.append(index)
    times = [None] * len(tokens)
    matcher = difflib.SequenceMatcher(a=tokens, b=[w['word'] for w in heard], autojunk=False)
    for block in matcher.get_matching_blocks():
        for k in range(block.size):
            times[block.a + k] = (heard[block.b + k]['start'], heard[block.b + k]['end'])
    spans = []
    for index in range(len(written.split())):
        mine = [times[k] for k in range(len(tokens)) if owner[k] == index and times[k]]
        spans.append((mine[0][0], mine[-1][1]) if mine else None)
    # Words Whisper wrote another way ("1 000" for "one thousand") share the time between their neighbours, in
    # proportion to their letters; the unit check that follows hears whether the cut was right.
    words = written.split()
    i = 0
    while i < len(spans):
        if spans[i] is not None:
            i += 1
            continue
        j = i
        while j < len(spans) and spans[j] is None:
            j += 1
        if i == 0 or j == len(spans):
            i = j
            continue
        start, end = spans[i - 1][1], spans[j][0]
        letters = [len(w) for w in words[i:j]]
        at = start
        for k, n in zip(range(i, j), letters):
            share = (end - start) * n / sum(letters)
            spans[k] = (at, at + share)
            at += share
        i = j
    return spans


def quiet_point(samples, start, end):
    """The quietest 10 ms in [start, end] seconds, as the sample at its middle."""
    size = RATE // 100
    a, b = max(0, int(start * RATE)), min(len(samples) - size, int(end * RATE))
    if b <= a:
        return int(start * RATE)
    frames = [np.sqrt(np.mean(samples[i:i + size] ** 2)) for i in range(a, b, size // 2)]
    return a + int(np.argmin(frames)) * (size // 2) + size // 2


def cut_between(samples, spans, k):
    """The sample between written word k - 1 and word k (k may be 0 or len(spans): the ends)."""
    if k == 0:
        return 0
    if k == len(spans):
        return len(samples)
    left, right = spans[k - 1], spans[k]
    if left is None or right is None:
        raise ValueError(f'Whisper did not hear the words around boundary {k}')
    # Whisper ends a spoken number early, so its cut may look a little into the next word; a forced alignment's may not.
    return quiet_point(samples, left[1] - .02, right[0] + (.015 if isinstance(spans, Forced) else .06))


def at_zero_crossings(samples, reach=48):
    """`samples` from their first zero crossing to their last, each looked for within `reach` samples (2 ms) of its
    end: a crossfade then starts and ends where the wave passes zero."""
    if len(samples) < 4 * reach:
        return samples
    sign = np.signbit(samples)
    head = np.flatnonzero(sign[1:reach + 1] != sign[:reach])
    tail = np.flatnonzero(sign[-reach:] != sign[-reach - 1:-1])
    start = int(head[0]) + 1 if len(head) else 0
    stop = len(samples) - reach + int(tail[-1]) if len(tail) else len(samples)
    return samples[start:stop]


# Units are said a little more slowly in their carriers than the same words inside a whole line: each is quickened by
# this much (within the 8 % Kite's voice allows), once.
UNIT_PACE = 1.06


def finished(name, samples, entry):
    """A piece as it is published: a unit at UNIT_PACE (noted in `entry`, so it is quickened once)."""
    if name.startswith('kiteu-') and entry.get('pace') != UNIT_PACE:
        original = len(samples)
        samples = quicken(samples, UNIT_PACE)[:round(original / UNIT_PACE)]
        entry['pace'] = UNIT_PACE
    return samples


def write_piece(name, samples):
    samples = at_zero_crossings(samples)
    pulse = (np.sin(np.linspace(0, np.pi, PULSE)) * .7).astype('float32')
    silence = np.zeros(GAP, dtype='float32')
    OUT.mkdir(parents=True, exist_ok=True)
    write_mp3(OUT / f'{name}.mp3', np.concatenate([pulse, silence, samples.astype('float32'), silence]))
    sf.write(KEPT / 'pieces' / f'{name}.wav', samples, RATE, subtype='FLOAT')
    return len(samples)


def best_recording(speaker, written, spoken=None):
    spoken = spoken or tagged(written)
    takes = speaker.takes(spoken, written, 0, 3)
    best = choose(takes, written)
    if best['slip']:
        takes += speaker.takes(spoken, written, 3, 3)
        best = choose(takes, written)
    return best, level(best['samples'])


def aligned_recording(speaker, written):
    """The best take whose every word Whisper places, so each cut has a word on either side."""
    spoken = tagged(written)
    takes = speaker.takes(spoken, written, 0, 3)
    for attempt in range(2):
        pool = list(takes)
        while pool:
            best = choose(pool, written)
            samples = level(best['samples'])
            spans = word_spans(samples, written)
            if all(spans):
                return best, samples, spans
            pool = [take for take in pool if take is not best]
        takes += speaker.takes(spoken, written, 3, 3)
    raise ValueError(f'No take of “{written}” where Whisper places every word')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--server', default='http://127.0.0.1:8000')
    parser.add_argument('--only-units', action='store_true')
    parser.add_argument('--settled', action='store_true', help='record only variants whose terms are settled (render_kite_voice.py UNSETTLED)')
    parser.add_argument('--retake', nargs='*', default=[], help='units or pieces to record again')
    parser.add_argument('--clear-boundary', nargs='*', default=[],
                        help='number units to record again from a carrier with a pause after the number')
    parser.add_argument('--refinish', action='store_true',
                        help='write every kept piece again (cut at zero crossings, units at UNIT_PACE) and the manifest; records nothing')
    args = parser.parse_args()
    args.retake += [name for name in args.clear_boundary if name not in args.retake]
    plan = json.loads(subprocess.check_output(['node', str(ROOT / 'scripts/kite-pieces-plan.mjs')], cwd=ROOT))
    # A line the current manifest joins and the new plan records whole must have its whole clip before the manifest is
    # replaced, or the game would fall silent on it until it is recorded.
    from kite_pieces_guard import silenced
    current = re.findall(r'"pattern": ("(?:[^"\\]|\\.)*")', MANIFEST.read_text()) if MANIFEST.exists() else []
    lost = silenced(plan['wordings'], [json.loads(found) for found in current], [v['pattern'] for v in plan['variants']],
                    lambda clip: (ROOT / 'assets/voidbound/speech' / f'{clip}.mp3').is_file())
    if lost:
        sys.exit('These lines would lose their joined voice and have no whole recording yet; run scripts/render_kite_voice.py first:\n  '
                 + '\n  '.join(lost))
    (KEPT / 'pieces').mkdir(parents=True, exist_ok=True)
    state_path = KEPT / 'pieces.json'
    state = json.loads(state_path.read_text()) if state_path.exists() else {}
    if args.refinish:
        for name, entry in state.items():
            kept = KEPT / 'pieces' / f'{name}.wav'
            if not kept.exists():
                continue
            samples, _ = sf.read(kept, dtype='float32')
            entry['length'] = write_piece(name, finished(name, samples, entry))
        state_path.write_text(json.dumps(state, indent=1, ensure_ascii=False))
        write_manifest(plan, state)
        return
    speaker = Speaker(args.server)
    report = []

    def save():
        state_path.write_text(json.dumps(state, indent=1, ensure_ascii=False))

    # With --settled, only the settled variants are recorded, and only the units they need.
    from render_kite_voice import settled
    recorded_variants = [v for v in plan['variants'] if not args.settled or settled(v['text'])]
    needed = {}
    for variant in recorded_variants:
        for kind, value in variant['units']:
            needed.setdefault(kind, [])
            if value not in needed[kind]:
                needed[kind].append(value)
    failed = []

    def record_unit(name, written, first, last):
        """Record unit `name`: the words first..last of the carrier sentence `written`."""
        clear = name in args.clear_boundary
        if clear:
            # A number whose last sound ran into the next word ("twenty-one left" heard as "twenty left") is recorded
            # with a pause after it, where its end is clearly cut; the pause is then trimmed.
            from num2words import num2words
            said = num2words(int(name.rsplit('-', 1)[1]))
            written = f'We counted {said}, and then a little more.'
            first, last = 2, 2 + len(said.split()) - 1
        words = written.split()
        spoken = tagged(written)
        # A retake asks for three new takes. Of all takes heard as written, the first in the usual order whose cut
        # unit Whisper also hears alone as its words is kept; when none is, the usual choice.
        takes = speaker.takes(spoken, written, 0, 3) + (speaker.takes(spoken, written, 6, 3) if name in args.retake else [])
        if name not in args.retake and choose(takes, written)['slip']:
            takes += speaker.takes(spoken, written, 3, 3)
        wanted = expand(' '.join(words[first:last + 1]))
        pool, chosen = list(takes), None
        while pool:
            best = choose(pool, written)
            samples = level(best['samples'])
            spans = word_spans(samples, written)
            if spans[first] and spans[last] and (first == 0 or spans[first - 1]) and (last + 1 == len(spans) or spans[last + 1]):
                start, end = cut_between(samples, spans, first), cut_between(samples, spans, last + 1)
                # Whisper writes "seven point" as "7.": a heard unit that ends on its point counts as heard.
                same = lambda a, b: a == b or (b and b[-1] == 'point' and a == b[:-1])
                # The cut, then cuts a little later at the end (a number's last sound often runs past its word time),
                # each at the quietest point near there; the first that Whisper hears alone as the unit's words is kept.
                heard = False
                for later in (0, .04, .08, .12):
                    stop = end if not later or end >= len(samples) else min(len(samples), quiet_point(samples, end / RATE + later - .02, end / RATE + later + .02))
                    piece = samples[start:stop]
                    alone = transcribe(np.concatenate([np.zeros(4800, 'float32'), piece, np.zeros(4800, 'float32')]))
                    candidate = (best, piece, alone)
                    chosen = chosen or candidate
                    if same(expand(alone), wanted):
                        chosen, heard = candidate, True
                        break
                if heard:
                    break
            pool = [take for take in pool if take is not best]
        if not chosen and name not in args.retake:
            # Three more takes before giving up on a unit.
            args.retake.append(name)
            try:
                return record_unit(name, written, first, last)
            finally:
                args.retake.remove(name)
        if not chosen:
            failed.append(name)
            print('FAILED unit', name, '| no take where Whisper places its words:', written, flush=True)
            return
        best, piece, alone = chosen
        if clear:
            # The pause after the number goes, but for 40 ms after its last sound.
            n = len(piece) // 240
            frames = 20 * np.log10(np.sqrt(np.mean(piece[:n * 240].reshape(n, 240) ** 2, axis=1)) + 1e-9)
            end = (np.flatnonzero(frames > frames.max() - 35)[-1] + 1) * 240
            piece = piece[:min(len(piece), end + int(.04 * RATE))]
            if piece[-1:].size:
                piece = piece * np.concatenate([np.ones(max(0, len(piece) - 240), 'float32'), np.linspace(1, 0, min(240, len(piece)), dtype='float32')])
        state[name] = dict(carrier=written, heard=best['heard'], slip=round(best['slip'], 3),
                           wpm=round(best['wpm']), alone=alone)
        state[name]['length'] = write_piece(name, finished(name, piece, state[name]))
        save()
        print('unit', name, round(len(piece) / RATE, 2), 's, heard alone:', alone, '| SLIP ' + best['heard'] if best['slip'] else '', flush=True)

    # The numbers first: every variant shares them.
    for kind, values in needed.items():
        for value in values:
            name = unit_clip(kind, value)
            if name in state and (OUT / f'{name}.mp3').exists() and name not in args.retake:
                continue
            written = CARRIERS[kind].format(n=value)
            first = next(i for i, w in enumerate(written.split()) if '{n}' in CARRIERS[kind].split()[i])
            last = first + (1 if kind.split('-')[0] in ('ticks', 'watts', 'tick', 'watt', 'minutes', 'minute', 'parts', 'part') else 0)
            record_unit(name, written, first, last)
    # Units the plan describes itself (exercise 2's names and composed numbers): a carrier sentence and the span of
    # the unit's words in it, all written out in words.
    todo = [spec for spec in plan.get('unitSpecs', [])
            if not (spec['id'] in state and (OUT / f"{spec['id']}.mp3").exists() and spec['id'] not in args.retake)]
    # The next unit's takes are requested while this one is heard and cut.
    from concurrent.futures import ThreadPoolExecutor
    ahead = ThreadPoolExecutor(1)
    upcoming = None
    for i, spec in enumerate(todo):
        if upcoming:
            upcoming.result()
        if i + 1 < len(todo):
            following = ' '.join(todo[i + 1]['words'])
            upcoming = ahead.submit(speaker.synthesize, tagged(following), 0, 3)
        record_unit(spec['id'], ' '.join(spec['words']), spec['from'], spec['to'] - 1)
    if not args.only_units:
        for variant in recorded_variants:
            names = [part['piece'] for part in variant['parts'] if 'piece' in part]
            if all(name in state and (OUT / f'{name}.mp3').exists() for name in names):
                continue
            # The carrier, or another sample of its values when no take of it has every word placed.
            choices = [(variant['carrier'], None)] + [(alt['carrier'], alt['counts']) for alt in variant.get('alternates') or []]
            recorded = None
            for written, counts in choices:
                try:
                    recorded = (written, counts, *aligned_recording(speaker, written))
                    break
                except ValueError as error:
                    print('variant', variant['id'], 'carrier failed:', error, flush=True)
            if not recorded:
                print('FAILED variant', variant['id'], flush=True)
                continue
            written, counts, best, samples, spans = recorded
            # Word positions of each part in the carrier: a fixed part's words, a slot's number (and its word).
            cuts, at, slot = [], 0, 0
            for part in variant['parts']:
                # Punctuation left after a unit's word (". None of ...") belongs to that word in the carrier.
                if 'fixed' in part:
                    count = len([w for w in part['fixed'].split() if re.search(r'\w', w)])
                else:
                    count = counts[slot] if counts else part.get('count', 2 if part['word'] else 1)
                    slot += 1
                cuts.append((at, at + count))
                at += count
            if at != len(written.split()):
                raise ValueError(f"{variant['id']}: the parts do not add up to the carrier's words")
            for part, (a, b) in zip(variant['parts'], cuts):
                if 'piece' not in part:
                    continue
                start, stop = cut_between(samples, spans, a), cut_between(samples, spans, b)
                # A piece that follows a number must not start on the number's last sound ("…eight of my minutes"):
                # while Whisper hears a word before the piece's own first word, the cut moves later, 40 ms at a time.
                own = expand(part['fixed'])
                if a and own:
                    for later in (0, .04, .08, .12, .16):
                        begin = start if not later else quiet_point(samples, start / RATE + later - .02, start / RATE + later + .02)
                        heard = expand(transcribe(np.concatenate([np.zeros(4800, 'float32'), samples[begin:stop], np.zeros(4800, 'float32')])))
                        if heard[:1] == own[:1]:
                            start = begin
                            break
                piece = samples[start:stop]
                state[part['piece']] = dict(length=write_piece(part['piece'], piece), carrier=written, variant=variant['id'],
                                            text=part['fixed'], heard=best['heard'], slip=round(best['slip'], 3), wpm=round(best['wpm']))
            save()
            print('variant', variant['id'], names, 'SLIP ' + best['heard'] if best['slip'] else '', flush=True)
    write_manifest(plan, state)


def voiced_level(samples):
    """The loudness (dB) of a piece's vowels: the 90th percentile of its voiced 10 ms frames, those within 25 dB of its
    loudest. A median would sink in a word made mostly of hiss ("six") and lift it far too much. The measure moves
    with the piece's gain. None when too few frames are voiced."""
    n = len(samples) // 240
    if n < 3:
        return None
    frames = 20 * np.log10(np.sqrt(np.mean(samples[:n * 240].reshape(n, 240) ** 2, axis=1)) + 1e-9)
    voiced = frames[frames > frames.max() - 25]
    return float(np.percentile(voiced, 90)) if len(voiced) >= 3 else None


def write_manifest(plan, state):
    used = {unit_clip(kind, value) for kind, values in plan['units'].items() for value in values}
    used |= {spec['id'] for spec in plan.get('unitSpecs', [])}
    used |= {part['piece'] for v in plan['variants'] for part in v['parts'] if 'piece' in part}
    pieces = {name: entry['length'] for name, entry in sorted(state.items()) if name in used and (OUT / f'{name}.mp3').exists()}
    # A piece no plan names any more (a wording that changed) leaves the site.
    for old in OUT.glob('*.mp3'):
        if old.stem not in used:
            old.unlink()
            print('removed', old.stem, flush=True)
    units = {kind: {value: unit_clip(kind, value) for value in values if unit_clip(kind, value) in pieces} for kind, values in plan['units'].items()}
    variants = [dict(id=v['id'], pattern=v['pattern'], parts=[part['piece'] if 'piece' in part else {'kind': part['kind']} for part in v['parts']])
                for v in plan['variants'] if all(part['piece'] in pieces for part in v['parts'] if 'piece' in part)]
    levels = {name: round(voiced_level(sf.read(KEPT / 'pieces' / f'{name}.wav', dtype='float32')[0]) or -23, 1) for name in pieces}
    body = ('// Generated by scripts/render_kite_pieces.py. The pieces of Kite\'s joined lines (kite-join.mjs).\n'
            '// rate: samples a second; lead: samples from the marker pulse\'s peak to a piece\'s first sample;\n'
            '// fade: the crossfade at a seam; levels: each piece\'s vowel loudness (dB), the 90th percentile of its voiced 10 ms frames.\n'
            f'export const kitePieces = {json.dumps(dict(rate=RATE, lead=LEAD, fade=round(.01 * RATE), pieces=pieces, levels=levels, units=units, variants=variants), indent=1, ensure_ascii=False)};\n')
    MANIFEST.write_text(body)
    # Two decoded pieces as the browsers' check reads them: 16-bit samples, base64.
    checks = {}
    for name in [n for n in pieces if n.startswith('kiteu-')][:1] + [n for n in pieces if n.startswith('kitep-')][:1]:
        samples, _ = sf.read(KEPT / 'pieces' / f'{name}.wav', dtype='float32')
        checks[name] = base64.b64encode((np.clip(samples[:9600], -1, 1) * 32767).astype('<i2').tobytes()).decode()
    CHECK.parent.mkdir(parents=True, exist_ok=True)
    CHECK.write_text(json.dumps(dict(rate=RATE, pieces=checks)) + '\n')
    print('manifest:', len(pieces), 'pieces,', len(variants), 'variants', flush=True)


if __name__ == '__main__':
    main()
