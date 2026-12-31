"""Lift the low strings on "new lights in the sky" and keep the original flute cutoff.

Run python film/banquet_mix.py ORIGINAL_V3.wav NEW_DIRECTORY from clip-5
with NumPy, SciPy and ffmpeg. Outputs match the master and player filenames.
"""
import argparse
import hashlib
from pathlib import Path
import subprocess
import wave

import numpy as np
from scipy.signal import butter, sosfiltfilt

STEMS = Path(__file__).resolve().parents[1] / "music/skeptics/stems"
RATE = 48000
START = 487
FRAMES = 9 * RATE  # Include filter handles on both sides of the cue.
THEME_ZERO = 406.100 - 32.5
ORIGINAL_CUE = "9ad97f420aa48294598a5457b85e8deda446380818aafa9f2a5beb1aa9c2601c"


def read_cue(source, start):
    if source.getparams()[:3] != (2, 2, RATE):
        raise ValueError("Expected stereo 16-bit PCM at 48 kHz")
    source.setpos(round(start * RATE))
    return source.readframes(FRAMES)


def reinforcement(stem, cutoff, lift_db):
    with wave.open(str(STEMS / stem)) as source:
        samples = read_cue(source, START - THEME_ZERO)
    stereo = np.frombuffer(samples, '<i2').reshape(FRAMES, 2)
    # Zero phase keeps the extra low register aligned with the existing bed.
    low = sosfiltfilt(butter(3, cutoff, fs=RATE, output='sos'), stereo, axis=0)
    return low * (10 ** (lift_db / 20) - 1)


def mix_cue(samples):
    if hashlib.sha256(samples).hexdigest() != ORIGINAL_CUE:
        raise ValueError("Use the unmodified v3 cue to avoid applying the lift twice")
    t = START + np.arange(FRAMES)[:, None] / RATE

    def rise(begin, end):
        return .5 - .5 * np.cos(np.pi * np.clip((t - begin) / (end - begin), 0, 1))

    envelope = rise(488.86, 489.91) * (1 - rise(491.49, 492.10))
    extra = reinforcement("5 Strings.wav", 342, 3.55) + reinforcement("2 Bass.wav", 460, 1.85)
    original = np.frombuffer(samples, '<i2').reshape(FRAMES, 2)
    mixed = np.rint(original + extra * envelope * 10 ** (-11.5 / 20))
    if np.max(np.abs(mixed)) >= 32768:
        raise ValueError("Banquet mix would clip")
    return mixed.astype('<i2').tobytes()


def render(original, directory):
    with wave.open(str(original)) as source:
        cue = mix_cue(read_cue(source, START))
        source.rewind()
        directory.mkdir()
        master = directory / "Clip-5-dialogue-mix-v3.wav"
        with wave.open(str(master), "wb") as output:
            output.setparams(source.getparams())
            output.writeframesraw(source.readframes(START * RATE))
            output.writeframesraw(cue)
            source.setpos(START * RATE + FRAMES)
            output.writeframesraw(source.readframes(source.getnframes()))
    subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-i", master, "-c:a", "aac",
                    "-b:a", "256k", "-movflags", "+faststart", directory / "ember-dialogue-v3.m4a"],
                   check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original", type=Path)
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    render(args.original, args.directory)
