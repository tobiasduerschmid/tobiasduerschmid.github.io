# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "soundfile>=0.13", "pyloudnorm", "num2words", "mlx-whisper", "librosa"]
# ///
"""Record Kite's lines in his chosen voice (treatment E of the 2026-12-22 voice lab), with no time stretch.

Each wording of scripts/kite-wordings.mjs becomes assets/voidbound/speech/kite-<digest>.mp3, recorded with the
voice drama3-kite (the Ren voice, cloned from two of Kite's own quick natural takes, so Drama 3 speaks at his pace).
Every sentence gets a short tag: the first "warm, quick", a question "curious, asking", the rest "clear, quick".
Three takes per line, three more when none is heard as written; Whisper hears each, and of the takes heard as
written the one nearest 175 words a minute while speaking is kept (a livelier pitch breaks near-ties). A line whose
best take is under 160 is taken three times more, every sentence "casual, quick"; one still under 160 is quickened by
at most 8 % and listed. Only silence is edited:
pauses over 0.35 s are shortened, both ends trimmed to 30 ms, the loudness matched to -23 LUFS.

The chosen takes are kept, unstretched, in ~/.cache/sebook-narration/kite-e/chosen, so a change of pace needs no model.

  uv run scripts/render_kite_voice.py --server http://127.0.0.1:8000 [--numbers] [--only CLIP ...] [--limit N]

Lines the game joins from recorded pieces (render_kite_pieces.py) are left out unless --joined is given. A line already recorded in this voice from the same
words is skipped; --retake CLIP records it again. Writes the clip, its take record in takes.json and its name in
js/voidbound/kite-clips.mjs (the block between the "Kite's voice" markers).
"""
import argparse
import hashlib
import json
import re
import subprocess
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from narration_speech.audio import RATE, decode, trim, level, quicken, write_mp3  # noqa: E402
from narration_speech.drama3_speaker import Drama3Voice  # noqa: E402
from narration_speech.transcript import mismatch, transcribe  # noqa: E402
from voidbound_mix import assistant_measure, ASSISTANT  # noqa: E402

VOICE = 'drama3-kite'
MEDIA = ROOT / 'assets/voidbound/speech'
KEPT = Path.home() / '.cache/sebook-narration/kite-e'
CLIPS = ROOT / 'js/voidbound/kite-clips.mjs'
BEGIN, END = "  // Kite's voice (scripts/render_kite_voice.py): begin", "  // Kite's voice: end"
TARGET, LOW, HIGH, SLOW, MOST = 175, 165, 185, 160, 1.08
RULE = 'kite-e-1'


# A word still being decided: a wording with it waits (--settled leaves it out), as do the lines of
# scripts/kite-unsettled.mjs, whose text will change.
UNSETTLED = re.compile(r'criterion|criteria', re.I)
_waiting = []


def settled(text):
    if not _waiting:
        _waiting.extend(re.compile(p) for p in json.loads(subprocess.check_output(['node', str(ROOT / 'scripts/kite-unsettled.mjs')], cwd=ROOT)))
    return not UNSETTLED.search(text) and not any(p.search(text) for p in _waiting)


def number_words(text):
    from num2words import num2words
    return re.sub(r'\d+(?:\.\d+)?', lambda m: num2words(float(m.group()) if '.' in m.group() else int(m.group())), text)


def sentences(text):
    parts = re.findall(r'.+?(?:[.!?]+[”’"]?(?=\s|$)|$)', text.strip())
    return [part.strip() for part in parts if part.strip()]


def tagged(text, brisk=False):
    """The words as Drama 3 is asked to say them: a short tag before every sentence, numbers as words."""
    out = []
    for i, sentence in enumerate(sentences(text)):
        tag = 'casual, quick' if brisk else 'curious, asking' if sentence.rstrip('”’"').endswith('?') else 'warm, quick' if i == 0 else 'clear, quick'
        out.append(f'[{tag}] {sentence}')
    # A unit after a number is said as a word: "250 ms" was heard as "250 miss".
    return number_words(re.sub(r'(\d) ms\b', r'\1 milliseconds', ' '.join(out)))


def pace(samples, words):
    return assistant_measure(level(samples), words)['wpm']


def spread(samples):
    """How far the pitch moves, in semitones (YIN over the frames loud enough to be voiced)."""
    import librosa
    f0 = librosa.yin(samples, fmin=70, fmax=400, sr=RATE, frame_length=1024, hop_length=256)
    rms = librosa.feature.rms(y=samples, frame_length=1024, hop_length=256)[0][:len(f0)]
    f0 = f0[:len(rms)][rms > rms.max() * .1]
    return float(np.std(12 * np.log2(f0 / np.median(f0)))) if len(f0) else 0.


class Speaker:
    def __init__(self, server, voice=VOICE):
        self.voice = Drama3Voice.load(ROOT / 'scripts/narration_speech/voices' / voice)
        self.url = server.rstrip('/') + '/v1/audio/speech'
        self.work = KEPT / 'takes'
        self.work.mkdir(parents=True, exist_ok=True)

    def _one(self, spoken, index):
        base = hashlib.sha256(f'{self.voice.digest}|{spoken}'.encode()).hexdigest()[:20]
        wav = self.work / f'{base}-{index}.wav'
        if wav.exists():
            return sf.read(wav, dtype='float32')[0]
        request = urllib.request.Request(self.url, data=json.dumps(self.voice.request(spoken)).encode(),
                                         headers={'Content-Type': 'application/json'})
        with urllib.request.urlopen(request, timeout=900) as response:
            samples = trim(decode(response.read()))
        sf.write(wav, samples, RATE, subtype='FLOAT')
        return samples

    def synthesize(self, spoken, start, count):
        """Request takes `start` to `start + count` (cached as they arrive), for a line about to be heard."""
        with ThreadPoolExecutor(count) as pool:
            return list(pool.map(lambda i: self._one(spoken, i), range(start, start + count)))

    def takes(self, spoken, written, start, count):
        """Takes `start` to `start + count` of `spoken`, all requested at once, each with what Whisper heard."""
        sounds = self.synthesize(spoken, start, count)
        out = []
        for i, samples in zip(range(start, start + count), sounds):
            meta = self.work / (hashlib.sha256(f'{self.voice.digest}|{spoken}'.encode()).hexdigest()[:20] + f'-{i}.json')
            heard = json.loads(meta.read_text())['heard'] if meta.exists() else transcribe(samples)
            meta.write_text(json.dumps({'heard': heard}))
            out.append(dict(samples=samples, heard=heard, slip=mismatch(written, spoken, heard).rate, wpm=pace(samples, written),
                            spoken=spoken, index=i))
        return out


def choose(takes, written, target=TARGET, low=LOW, high=HIGH):
    """Of the takes closest to the script, the one nearest the target pace; a livelier pitch breaks near-ties."""
    fewest = min(take['slip'] for take in takes)
    good = [take for take in takes if take['slip'] == fewest]
    if 'malik' in written.lower():
        from voidbound_names import name_syllables
        for take in good:
            take['name_ok'] = bool(name_syllables(take['samples']).get('ok'))
        if any(take['name_ok'] for take in good):
            good = [take for take in good if take['name_ok']]
    # Pitch is measured only for the three takes nearest the pace, which keeps a render to the model's own time.
    near = sorted(good, key=lambda take: (0 if low <= take['wpm'] <= high else 1, abs(take['wpm'] - target)))[:3]
    for take in near:
        take['spread'] = spread(take['samples'])
    return min(near, key=lambda take: (0 if low <= take['wpm'] <= high else 1, abs(take['wpm'] - target) / 4 - take['spread']))


def tidy(samples, longest=.35, edge=.03):
    """Only silence is edited: pauses over `longest` shortened to it, both ends trimmed to `edge`, loudness matched."""
    samples = level(samples)
    size = RATE // 100
    frames = samples[:len(samples) // size * size].reshape(-1, size)
    silent = np.sqrt(np.mean(frames ** 2, axis=1)) < ASSISTANT['quiet']
    sound = np.flatnonzero(~silent)
    runs = np.flatnonzero(np.diff(np.r_[False, silent, False])).reshape(-1, 2)
    keep = round(longest * 100)
    pieces, start = [], sound[0] * size
    for a, b in runs:
        if a <= sound[0] or b > sound[-1] + 1 or b - a <= keep:
            continue
        pieces.append(samples[start:(a + keep // 2) * size])
        start = (b - keep // 2) * size
    pieces.append(samples[start:(sound[-1] + 1) * size])
    pad = np.zeros(round(edge * RATE), dtype='float32')
    return level(np.concatenate([pad, *pieces, pad]))


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def update_takes(clip, record):
    path = MEDIA / 'takes.json'
    takes = json.loads(path.read_text())
    takes[clip] = record
    temp = path.with_suffix('.json.tmp')
    temp.write_text(json.dumps(takes, indent=2, sort_keys=True) + '\n')
    temp.replace(path)


def update_list(clips):
    """The names recorded in this voice, in their own block of kite-clips.mjs's recordedKiteClips."""
    source = CLIPS.read_text()
    names = sorted(set(clips))
    rows = [', '.join(f"'{name}'" for name in names[i:i + 7]) + ',' for i in range(0, len(names), 7)]
    block = '\n'.join([BEGIN, *('  ' + row for row in rows), END])
    if BEGIN in source:
        source = re.sub(re.escape(BEGIN) + r'.*?' + re.escape(END), lambda _: block, source, flags=re.S)
    else:
        source = source.replace("const recordedKiteClips = new Set([\n", "const recordedKiteClips = new Set([\n" + block + '\n', 1)
    # A clip recorded in this voice is listed once, in the block.
    head, rest = source.split(BEGIN, 1)
    middle, tail = rest.split(END, 1)
    for name in names:
        tail = re.sub(rf"\s*'{name}',", '', tail)
    CLIPS.write_text(head + BEGIN + middle + END + tail)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--server', default='http://127.0.0.1:8000')
    parser.add_argument('--joined', action='store_true', help='also record whole the lines the game joins from pieces')
    parser.add_argument('--only', nargs='*', default=None)
    parser.add_argument('--retake', nargs='*', default=[])
    parser.add_argument('--limit', type=int, default=0)
    parser.add_argument('--from-list', help='a JSON list of { id, speaker, text } to record before the game holds those texts')
    parser.add_argument('--settled', action='store_true', help='leave out wordings whose terms may still change (UNSETTLED)')
    args = parser.parse_args()
    if args.from_list:
        # Final texts that reach the game later, recorded under the names the game will look them up by.
        from kite_pieces_guard import kite_clip
        wordings = [dict(clip=kite_clip(entry['text']), text=entry['text'], from_=entry['id'], numbers=False, joined=False)
                    for entry in json.loads(Path(args.from_list).read_text()) if entry['speaker'] == 'Kite']
        for item in wordings:
            item['from'] = 'final text ' + item.pop('from_')
    else:
        wordings = json.loads(subprocess.check_output(['node', str(ROOT / 'scripts/kite-wordings.mjs')], cwd=ROOT))
    wordings = [item for item in wordings if (args.joined or not item['joined']) and (args.only is None or item['clip'] in args.only)
                and (not args.settled or settled(item['text']))]
    speaker = Speaker(args.server)
    (KEPT / 'chosen').mkdir(parents=True, exist_ok=True)
    log_path = KEPT / 'log.json'
    log = json.loads(log_path.read_text()) if log_path.exists() else {}
    done = 0
    # The next line's first takes are requested while this one is heard and chosen.
    ahead = ThreadPoolExecutor(1)
    prefetched = None
    for item in wordings:
        clip, written = item['clip'], item['text']
        spoken = tagged(written)
        source = sha256(f'{RULE}/{VOICE}:{speaker.voice.digest}/{spoken}'.encode())
        takes_json = json.loads((MEDIA / 'takes.json').read_text())
        mp3 = MEDIA / f'{clip}.mp3'
        if clip not in args.retake and takes_json.get(clip, {}).get('source') == source and mp3.exists() \
                and takes_json[clip]['recording'] == sha256(mp3.read_bytes()):
            continue
        if prefetched and prefetched[0] == clip:
            prefetched[1].result()
        upcoming = next((other for other in wordings[wordings.index(item) + 1:] if other['clip'] not in log or other['clip'] in args.retake), None)
        prefetched = upcoming and (upcoming['clip'], ahead.submit(speaker.synthesize, tagged(upcoming['text']), 0, 3))
        # Three takes; three more when none is heard as written, and three with brisker tags when the best is slow.
        takes = speaker.takes(spoken, written, 0, 3)
        # A retake hears six new takes besides the cached ones.
        if clip in args.retake:
            takes += speaker.takes(spoken, written, 6, 6)
        best = choose(takes, written)
        if best['slip']:
            takes += speaker.takes(spoken, written, 3, 3)
            best = choose(takes, written)
        if best['wpm'] < SLOW:
            takes += speaker.takes(tagged(written, brisk=True), written, 0, 3)
            best = choose(takes, written)
        body = tidy(best['samples'])
        natural = assistant_measure(body, written)['wpm']
        stretch = min(MOST, 165 / natural) if natural < SLOW else 1.0
        final = tidy(quicken(body, stretch)) if stretch > 1 else body
        sf.write(KEPT / 'chosen' / f'{clip}.wav', best['samples'], RATE, subtype='FLOAT')
        out = MEDIA / f'{clip}.mp3'
        temp = out.with_suffix('.tmp.mp3')
        write_mp3(temp, final)
        temp.replace(out)
        encoded = out.read_bytes()
        update_takes(clip, dict(source=source, recording=sha256(encoded)))
        entry = dict(text=written, from_=item['from'], spoken=best['spoken'], take=best['index'], heard=best['heard'],
                     slip=round(best['slip'], 3), natural=round(natural), stretch=round(stretch, 3),
                     wpm=round(assistant_measure(final, written)['wpm']), seconds=round(len(final) / RATE, 2),
                     name_ok=best.get('name_ok'), takes=[dict(i=t['index'], slip=round(t['slip'], 3), wpm=round(t['wpm'])) for t in takes])
        (KEPT / 'chosen' / f'{clip}.json').write_text(json.dumps(entry, indent=1, ensure_ascii=False))
        log[clip] = entry
        log_path.write_text(json.dumps(log, indent=1, ensure_ascii=False))
        update_list([name for name, record in log.items() if name.startswith('kite-') and (MEDIA / f'{name}.mp3').exists()])
        flag = (' STRETCH ' + str(round(stretch, 3)) if stretch > 1 else '') + (' SLIP' if best['slip'] else '')
        print(f"{clip} {entry['natural']} wpm natural, {entry['wpm']} final{flag}: {written[:70]}", flush=True)
        done += 1
        if args.limit and done >= args.limit:
            break


if __name__ == '__main__':
    main()
