"""The change between two of Sophia's own takes of the same phrase.

The response is a separate set of paired controls. The speech solve
still owns the jaw, tongue and phonemes. The acting track owns the head,
gaze and blink. Store this layer on the film take's existing sample clock.
"""
import json
from pathlib import Path

import numpy as np

PAIR = ('mouthCornerPull', 'mouthDimple', 'noseNasolabialDeepen',
        'eyeCheekRaise', 'eyeSquintInner')
RATE = 50  # frames per second in work/scripts/voices.py


def _read(folder, mood):
    take = json.loads((folder/'raw'/f'line03-{mood}.json').read_text())
    if take['take'] != 'line03' or take['mood'] != mood.upper():
        raise ValueError('Unexpected performance take')
    keys = [name.removeprefix('CTRL_expressions_') for name in take['names']]
    curves = np.asarray(take['frames'], dtype=float)
    if (curves.shape[1] != len(keys) or len(set(keys)) != len(keys)
            or abs(curves.shape[0] - RATE*take['duration']) > 1):
        raise ValueError('Unexpected performance rate or layout')
    return {name: curves[:, keys.index(name)]
            for pair in PAIR for side in 'LR' for name in [pair + side]}


def _ramp(start, end, seconds):
    u = np.clip((seconds-start)/(end-start), 0., 1.)
    return u*u*(3.-2.*u)


def answer(folder: Path, line: dict) -> dict:
    """Support the involuntary smile just before and through 'Yes'."""
    if line['n'] != 3 or line['speaker'] != 'Sophia':
        raise ValueError('The response belongs only to Sophia on line 3')
    sync = json.loads((folder/'manifest.json').read_text())['line03']
    if abs(sync['film_start'] + sync['voice_at'] - line['onset']) > .001:
        raise ValueError('The voice has moved relative to the performance')
    neutral, bright = (_read(folder, mood) for mood in ('neutral', 'happiness'))
    frames = len(line['channels']['voice00'])
    seconds = line['start'] + np.arange(frames)/line['fps']
    at = (seconds - line['onset'] + sync['voice_at'])*RATE
    window = .70*_ramp(14.05, 14.46, seconds)*_ramp(16.28, 15.60, seconds)
    response = {}
    for name, values in neutral.items():
        change = bright[name] - values
        paired = np.interp(at, np.arange(len(change)), change, left=0., right=0.)
        response['answer:'+name] = np.round(window*paired, 5).tolist()
    return response
