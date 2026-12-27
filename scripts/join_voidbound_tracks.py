# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "imageio-ffmpeg"]
# ///
"""Join the opening effects and the later single-shot passages.

    uv run scripts/join_voidbound_tracks.py

The three English film masters have their own performances, listed in
stargazer-english.json. Never rebuild those from the archived shot MP3s.
See docs/stargazer-english.md for the recording and editing workflow.
"""
import json
import subprocess
from pathlib import Path

import numpy as np
from imageio_ffmpeg import get_ffmpeg_exe

ROOT = Path(__file__).resolve().parents[1]
RATE = 48_000
# What it is called in voidbound-clip-times.mjs, its file, its channels and its bit rate.
TRACKS = [('openingEffects', 'opening-effects', 2, '160k')]
# Seconds of fade at both ends of a part that was cut out of a longer recording.
FADE = .008


def times(*args):
    return subprocess.check_output(['node', 'scripts/voidbound-clip-times.mjs', *args], cwd=ROOT)


def decode(path, channels):
    raw = subprocess.run([get_ffmpeg_exe(), '-loglevel', 'error', '-i', path, '-map', '0:a', '-f', 'f32le', '-ar', str(RATE), '-ac', str(channels), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, '<f4').reshape(-1, channels)


def join(name, file, channels, rate, plan=None):
    plan = plan or json.loads(times(name))
    track = np.zeros((round(plan['end'] * RATE), channels), 'f4')
    for recording, start, stop, begins in plan['parts']:
        whole, first = decode(ROOT / f'assets/voidbound/{recording}.mp3', channels), round(start * RATE)
        # A scene keeps the breath after its last word. A part of a longer recording ends where the next one begins.
        last = len(whole) if recording.startswith('speech/') else round(stop * RATE)
        part, at, ramp = whole[first:last].copy(), round(begins * RATE), round(FADE * RATE)
        if first:
            part[:ramp] *= np.linspace(0, 1, ramp)[:, None]
        if last < len(whole):
            part[-ramp:] *= np.linspace(1, 0, ramp)[:, None]
        part = part[:len(track) - at]
        track[at:at + len(part)] += part
    assert np.abs(track).max() <= 1.05, f'{name}: two parts are too loud together'
    target = ROOT / f'assets/voidbound/film/{file}.m4a'
    subprocess.run([get_ffmpeg_exe(), '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', str(channels), '-i', '-',
                    '-c:a', 'aac', '-b:a', rate, '-movflags', '+faststart', target], input=track.tobytes(), check=True)
    print(f'{target.relative_to(ROOT)}: {target.stat().st_size // 1000} kB, {len(track) / RATE:.2f} s, peak {np.abs(track).max():.2f}')


for track in TRACKS:
    join(*track)
    times(track[0], '--sign')
for scene, plan in json.loads(times('passages')).items():
    join('passages', f'passage-{scene}', 1, '112k', plan)
times('passages', '--sign')
