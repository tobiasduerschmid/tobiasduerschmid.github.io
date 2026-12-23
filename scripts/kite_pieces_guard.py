"""Whether replacing Kite's joining manifest would leave a line he can say without a voice. No dependencies.

A wording the old manifest joins and the new plan does not must already have a whole recording
(kite-<digest>.mp3, as js/voidbound/kite-clips.mjs names it); scripts/render_kite_voice.py records those.
"""
import re


def kite_clip(text):
    """kite-clips.mjs kiteClip: FNV-1a over the code points of `text`."""
    value = 0x811c9dc5
    for char in text:
        value ^= ord(char)
        value = (value * 0x01000193) & 0xffffffff
    return f'kite-{value:08x}'


def silenced(wordings, old_patterns, new_patterns, recorded):
    """The wordings an old pattern matches, no new pattern matches, and `recorded(clip)` has no whole recording for."""
    old = [re.compile(pattern) for pattern in old_patterns]
    new = [re.compile(pattern) for pattern in new_patterns]
    return [text for text in wordings
            if any(p.search(text) for p in old) and not any(p.search(text) for p in new) and not recorded(kite_clip(text))]
