"""Match transcript sentence boundaries to the published interview recording."""
import re
from difflib import SequenceMatcher

from narration_speech.transcript import WHISPER, words

SENTENCE_END = re.compile(r"""[.!?]+[”’"')\]]*(?=\s|$)""")


def sentences(text):
    start = 0
    for boundary in SENTENCE_END.finditer(text):
        end = boundary.end()
        if text[start:end].strip():
            yield text[start:end], end
        start = end
    if text[start:].strip():
        yield text[start:], len(text)


def match_sentences(parts, heard):
    """Return [text end offset, audio start] pairs, or no map if alignment is unreliable."""
    expected = []
    boundaries = []
    for spoken, end in parts:
        boundaries.append((len(expected), end))
        expected.extend(words(spoken))
    actual, starts = [], []
    for token in heard:
        for word in words(token["word"]):
            actual.append(word)
            starts.append(token["start"])
    matching = {
        i + offset: starts[j + offset]
        for i, j, length in SequenceMatcher(None, expected, actual, autojunk=False).get_matching_blocks()
        for offset in range(length)
    }
    timing = []
    for index, (first, end) in enumerate(boundaries):
        last = boundaries[index + 1][0] if index + 1 < len(boundaries) else len(expected)
        # A match late in a sentence cannot tell us when the sentence began.
        candidates = [matching[word] for word in range(first, min(first + 2, last)) if word in matching]
        if not candidates or (timing and candidates[0] <= timing[-1][1]):
            return []
        timing.append([end, round(candidates[0], 3)])
    return timing


def align_file(path, parts):
    """Transcribe the final MP3, so edits to delivery or silence need no rescaling."""
    import mlx_whisper
    import soundfile as sf
    from math import gcd
    from scipy.signal import resample_poly

    samples, rate = sf.read(path, dtype="float32")
    divisor = gcd(rate, 16000)
    audio = resample_poly(samples, 16000 // divisor, rate // divisor).astype("float32")
    transcript = mlx_whisper.transcribe(audio, path_or_hf_repo=WHISPER, language="en",
                                       temperature=0.0, condition_on_previous_text=False, word_timestamps=True)
    return match_sentences(parts, [word for segment in transcript["segments"] for word in segment.get("words", [])])
