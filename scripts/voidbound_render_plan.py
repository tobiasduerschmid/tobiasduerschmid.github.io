"""Which new recordings a render of the Stargazer cast may create.

A render that only meant to retake one line once recorded every new line the cast had gained elsewhere. So the
renderer names the clips that do not exist yet before it records anything, and creates only those named with
--create. Existing clips are retaken as before. No dependencies, so tests can import it.

A cast line marked with `owner` is recorded by another pipeline (Kite's patch and verified lines by
scripts/render_kite_voice.py): this renderer and its check leave it, and its take record, as they are.
"""


def rendered(lines):
    """The cast lines this renderer records and checks: every line no other pipeline owns."""
    return [line for line in lines if not line.get('owner')]


def owned_elsewhere(lines):
    """The ids of cast lines another pipeline records, whose take records this renderer carries over unchanged."""
    return [line['id'] for line in lines if line.get('owner')]


def new_clips(lines, exists):
    """The ids of cast lines with no recording yet, in cast order."""
    return [line['id'] for line in lines if not exists(line['id'])]


def creatable(clip, requested):
    """Whether this render may create `clip`: it was named with --create, or every new clip was (--create all)."""
    return 'all' in requested or clip in requested
