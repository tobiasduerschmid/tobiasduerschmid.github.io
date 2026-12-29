"""Carry the friends' opening theme into the change at the old window.

Run from clip-5 with draft/run.sh ../film/opening_mix.py.
The original mix has constant -13.5 dB underscoring here. Replace only that
bed in PCM, retaining the exact dialogue residual and every sample outside
the handoff. The Architects stay on the original clock through first light.
"""
import argparse
import subprocess
from pathlib import Path

import imageio_ffmpeg
import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
DRAFT = ROOT / "draft"
RATE = 48000
FIRST = 40 * RATE
OPTIONS = {
    "window": ("1", "3f", (52.25, 55.29), (52.36, 54.38)),
    "laboratory": ("1-lab", "3g", (93.26, 94.63), (93.42, 94.43)),
}


def section(file, last):
    samples, rate = sf.read(file, start=FIRST, stop=last, always_2d=True)
    if rate != RATE or samples.shape != (last - FIRST, 2):
        raise ValueError(f"Expected the original stereo 48 kHz source in {file}")
    return samples


def fade(last, start, end):
    seconds = np.arange(FIRST, last)[:, None] / RATE
    return np.sin(np.clip((seconds - start) / (end - start), 0, 1) * np.pi / 2)**2


def bed(last, fade_out, fade_in):
    opening = section(DRAFT / "music/part-1-early-flute.wav", last)
    # The supplied complete theme is already aligned to the film. Its old
    # piano tail ends at 45.5, well before the new fade-in starts.
    aligned = section(DRAFT / "music/architects-whole.wav", last)
    return 10**(-13.5 / 20) * (opening * (1 - fade(last, *fade_out)) + aligned * fade(last, *fade_in))


def print_mix(version, fade_out, fade_in):
    last = round(fade_out[1]*RATE)
    master = ROOT / f"film/sound-{version}.wav"
    old = DRAFT / "sound-4e.wav"
    previous = DRAFT / "sound-4e-music.wav"
    voice = section(old, last) - section(previous, last)
    replacement = voice + bed(last, fade_out, fade_in)
    if np.max(np.abs(replacement)) >= .97:
        raise ValueError("No headroom at the music change")
    with sf.SoundFile(old) as source, sf.SoundFile(master, 'w', RATE, 2, subtype="PCM_16") as output:
        output.write(source.read(FIRST, dtype="int16"))
        output.write(replacement)
        source.seek(last)
        for block in source.blocks(blocksize=RATE, dtype="int16"):
            output.write(block)
    return master


def export(master, version, picture):
    soundtrack = ROOT / f"sketches/assets/clip5/film-{version}.m4a"
    rough = DRAFT / f"draft-{picture}.mp4"
    ffmpeg = [imageio_ffmpeg.get_ffmpeg_exe(), "-loglevel", "error", "-y"]
    subprocess.run([*ffmpeg, "-ss", "37", "-t", "71", "-i", master, "-c:a", "aac", "-b:a", "256k",
                    "-movflags", "+faststart", DRAFT / f"draft-{picture}-opening.m4a"], check=True)
    subprocess.run([*ffmpeg, "-i", master, "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", soundtrack], check=True)
    subprocess.run([*ffmpeg, "-i", DRAFT / "draft-3e.mp4", "-i", soundtrack,
                    "-map", "0:v:0", "-map", "1:a:0", "-c", "copy",
                    "-movflags", "+faststart", rough], check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("where", choices=OPTIONS, default="window", nargs="?")
    version, picture, fade_out, fade_in = OPTIONS[parser.parse_args().where]
    export(print_mix(version, fade_out, fade_in), version, picture)
