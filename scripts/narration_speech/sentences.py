"""Match transcript sentence boundaries to the published interview recording."""
import re
from difflib import SequenceMatcher

from narration_speech.transcript import WHISPER, words

SENTENCE_END = re.compile(r"""[.!?]+[”’"')\]]*(?=\s|$)""")
WRITTEN_WORD = re.compile(r"[^\W_]+(?:['’][^\W_]+)*")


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


def match_words(text, heard):
    """[text offset, audio start, audio end] for each written word the recording also has, in order.

    A face can then follow the voice word by word. Words the transcript spells differently are left out.
    """
    expected, offsets = [], []
    for written in WRITTEN_WORD.finditer(text):
        for word in words(written.group()):
            expected.append(word)
            offsets.append(written.start())
    actual, spans = [], []
    for token in heard:
        for word in words(token["word"]):
            actual.append(word)
            spans.append((token["start"], token["end"]))
    marks = []
    for i, j, length in SequenceMatcher(None, expected, actual, autojunk=False).get_matching_blocks():
        for step in range(length):
            offset, (start, end) = offsets[i + step], spans[j + step]
            # One mark per written word, and never back in time.
            if marks and (offset == marks[-1][0] or start < marks[-1][1]):
                continue
            marks.append([offset, round(start, 2), round(end, 2)])
    return marks


def heard_words(path):
    """Transcribe the final MP3, so edits to delivery or silence need no rescaling."""
    import soundfile as sf

    samples, rate = sf.read(path, dtype="float32")
    return words_in(samples, rate)


def words_in(samples, rate):
    """Whisper's words in mono `samples` at `rate`, each with its start and end in seconds."""
    import mlx_whisper
    from math import gcd
    from scipy.signal import resample_poly

    divisor = gcd(rate, 16000)
    audio = resample_poly(samples, 16000 // divisor, rate // divisor).astype("float32")
    transcript = mlx_whisper.transcribe(audio, path_or_hf_repo=WHISPER, language="en",
                                       temperature=0.0, condition_on_previous_text=False, word_timestamps=True)
    return [word for segment in transcript["segments"] for word in segment.get("words", [])]
