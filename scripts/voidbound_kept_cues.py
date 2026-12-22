"""Mouth timing a rerun of scripts/align-voidbound.py keeps.

A turn can stop being recorded (the exercise rewords it) while its old recording stays on disk on purpose, and other
code still plays or tests that recording. The aligner then has no line for it, but its timing still describes the MP3,
so a rerun keeps the previous entry of every clip whose MP3 is still there. No dependencies, so tests can import it.
"""
import json
import re


def previous_tracks(text, name):
    """The entries of `export const <name> = { ... };` in a cue file the aligner wrote, in order."""
    block = re.search(r'^export const ' + re.escape(name) + r' = \{\n(.*?)^\};', text, re.M | re.S)
    if not block:
        return {}
    entries = {}
    for line in block.group(1).splitlines():
        found = re.match(r'  ("(?:[^"\\]|\\.)*"): (.*?),?$', line)
        if found:
            entries[json.loads(found.group(1))] = json.loads(found.group(2))
    return entries


def kept_tracks(previous, aligned, on_disk):
    """`aligned`, then each previous entry it lacks whose clip `on_disk(key)` still has a recording."""
    kept = dict(aligned)
    for key, value in previous.items():
        if key not in kept and on_disk(key):
            kept[key] = value
    return kept
