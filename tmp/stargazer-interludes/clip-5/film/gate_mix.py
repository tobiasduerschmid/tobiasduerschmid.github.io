"""Raise the Architect's gate strike in the drum stem and existing v3 mix.

Run gate_mix.py INPUT OUTPUT with separate directories. INPUT contains the
original drum stem and the post-banquet master, using the filenames below.
"""
import argparse
import hashlib
from pathlib import Path
import subprocess
import wave

import numpy as np

RATE = 48000
SECOND = 252
THEME_START = 44
DRUM = "1 Drums.wav"
MASTER = "Clip-5-dialogue-mix-v3.wav"


def cue(path, second, expected):
    with wave.open(str(path)) as src:
        if src.getparams()[:3] != (2, 2, RATE):
            raise ValueError("Expected stereo 16-bit PCM at 48 kHz")
        src.setpos(second * RATE)
        raw = src.readframes(RATE)
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f"Use the unboosted cue in {path} to avoid a second lift")
    return np.frombuffer(raw, "<i2").reshape(-1, 2).astype(float)


def print_track(path, dest, second, samples):
    if np.max(np.abs(samples)) >= 32767:
        raise ValueError(f"Gate strike would clip {path}")
    with wave.open(str(path)) as src, wave.open(str(dest), "wb") as out:
        out.setparams(src.getparams())
        out.writeframesraw(src.readframes(second * RATE))
        out.writeframesraw(samples.astype("<i2").tobytes())
        src.setpos((second + 1) * RATE)
        out.writeframes(src.readframes(src.getnframes()))


def render(original, directory):
    drum = cue(original / DRUM, SECOND - THEME_START,
               "9e38706d7b52eaa98eb63c92e9ac2833fe65ed6a4c79512a92e164136ea87df5")
    mix = cue(original / MASTER, SECOND,
              "b38a3fc23304f0b7d421fff5a7c1e0f0855fe4a5f8d517cc2b3bc5bb7289f8e8")
    # Open in the trough before 252.759. Ease out over this hit's decay.
    t = np.arange(RATE)[:, None] / RATE
    attack = np.clip((t - .746) / .012, 0, 1)
    release = np.clip((t - .860) / .126, 0, 1)
    envelope = .5 - .5 * np.cos(np.pi * (attack - release))
    lifted = np.rint(drum * 10 ** (3 * envelope / 20))
    # Add just the isolated difference at the existing -2.7 dB bed level.
    revised = np.rint(mix + (lifted - drum) * 10 ** (-2.7 / 20))
    directory.mkdir()
    print_track(original / DRUM, directory / DRUM, SECOND - THEME_START, lifted)
    print_track(original / MASTER, directory / MASTER, SECOND, revised)
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", directory / MASTER,
                    "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart",
                    directory / "ember-dialogue-v3.m4a"], check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original", type=Path)
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    render(args.original, args.directory)
