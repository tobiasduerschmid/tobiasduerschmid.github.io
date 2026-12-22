"""Which new recordings a render of the Stargazer cast may create.

A render that only meant to retake one line once recorded every new line the cast had gained elsewhere. So the
renderer names the clips that do not exist yet before it records anything, and creates only those named with
--create. Existing clips are retaken as before. No dependencies, so tests can import it.
"""


def new_clips(lines, exists):
    """The ids of cast lines with no recording yet, in cast order."""
    return [line['id'] for line in lines if not exists(line['id'])]


def creatable(clip, requested):
    """Whether this render may create `clip`: it was named with --create, or every new clip was (--create all)."""
    return 'all' in requested or clip in requested
