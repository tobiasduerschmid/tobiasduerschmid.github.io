# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "imageio-ffmpeg"]
# ///
"""Cut the music of the clip after the first exercise from the delivered piece.

    uv run scripts/cut_voidbound_clip_music.py path/to/the/piece.mp3

The piece begins when the captain has said “cabins”. Before it one hears only the fans. In its
quiet beginning, where the sound stands almost still, it goes back by one bar at three places.
With the deep strike the star comes. Two bars later on are heard twice as well.
js/voidbound/clip-clock.mjs says where the joins are and what falls on which of its notes.
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from imageio_ffmpeg import get_ffmpeg_exe

ROOT = Path(__file__).resolve().parents[1]
RATE = 48_000


def edit():
    return json.loads(subprocess.check_output(['node', 'scripts/voidbound-clip-times.mjs', 'music'], cwd=ROOT))


def decode(path):
    raw = subprocess.run([get_ffmpeg_exe(), '-loglevel', 'error', '-i', path, '-map', '0:a', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, '<f4').reshape(-1, 2).astype(np.float64)


def loudness(sound):
    return np.sqrt((sound ** 2).mean())


def with_joins(piece, cut):
    """The piece with its joins.

    Both sides of a join have the same place in the bar, so the beat goes on. The sound passes
    over within a good second and stays equally loud, and what comes after it takes two seconds
    to find its own loudness again. The places were chosen by measuring: there the sound changes
    no more than it does by itself a few beats before.
    """
    sound = piece.copy()
    for source, back in reversed(cut['joins']):
        half = round(.6 * RATE)
        over = np.linspace(0, np.pi / 2, 2 * half)
        leave, enter = round(source * RATE), round(back * RATE)
        out, into = sound[leave - half:leave + half], sound[enter - half:enter + half]
        level = loudness(out) / loudness(into)
        settle = level ** (1 - np.clip((np.arange(len(sound) - enter + half) - 2 * half) / (2 * RATE), 0, 1))
        rest = sound[enter - half:] * settle[:, None]
        # Two sounds that run in step would add up to more than two that do not.
        alike = (out * into).sum() / np.sqrt((out ** 2).sum() * (into ** 2).sum())
        fade_out, fade_in = np.cos(over), np.sin(over)
        even = 1 / np.sqrt(1 + 2 * max(-.9, alike) * fade_out * fade_in)
        passing = (out * fade_out[:, None] + rest[:2 * half] * fade_in[:, None]) * even[:, None]
        sound = np.vstack([sound[:leave - half], passing, rest[2 * half:]])
        print(f'back from {source:.2f} to {back:.2f} s: level {20 * np.log10(level):+.1f} dB, in step {alike:.2f}')
    return sound


def stepping_back(samples, marks):
    """How loud the music is at every sample: from mark to mark of [time, decibels] without a corner."""
    times, levels = np.array(marks).T
    at = np.arange(samples) / RATE
    left = np.clip(np.searchsorted(times, at, 'right') - 1, 0, len(times) - 2)
    share = np.clip((at - times[left]) / (times[left + 1] - times[left]), 0, 1)
    share = share * share * (3 - 2 * share)
    return 10 ** ((levels[left] + (levels[left + 1] - levels[left]) * share) / 20)


def main():
    piece, cut = decode(sys.argv[1]), edit()
    mix = np.zeros((round((cut['end'] + .6) * RATE), 2), np.float64)
    begins = round(cut['begins'] * RATE)
    whole = with_joins(piece, cut)[:len(mix) - begins]
    mix[begins:begins + len(whole)] = whole
    mix *= stepping_back(len(mix), cut['quieter'])[:, None]
    # Nothing may stop hard if the clip ends before the music does.
    last = round(.5 * RATE)
    mix[-last:] *= np.linspace(1, 0, last)[:, None]
    path = ROOT / 'assets/voidbound/music/clip-1.mp3'
    subprocess.run([get_ffmpeg_exe(), '-loglevel', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-',
                    '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '176k', '-y', path], input=mix.astype('<f4').tobytes(), check=True)
    subprocess.check_call(['node', 'scripts/voidbound-clip-times.mjs', 'music', '--sign'], cwd=ROOT)
    print(f'{path.stat().st_size // 1024} KB, {len(mix) / RATE:.2f} s, the piece begins at {cut["begins"]:.2f} s, the strike falls on {cut["star"]:.2f} s')


if __name__ == '__main__':
    main()
