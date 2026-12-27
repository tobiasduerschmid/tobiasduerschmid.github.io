# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "imageio-ffmpeg"]
# ///
"""Reassemble the three dialogue masters from the edited English takes.

    uv run scripts/join_stargazer_english.py path/to/edited-wavs path/to/review

Always write into a review directory. A changed performance also needs new
mouth timing, an audition in context, and a check against the picture.
"""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

from imageio_ffmpeg import get_ffmpeg_exe
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RATE = 24_000


def film_lengths():
    source = """
        import { storyFilms } from './js/voidbound/story-films.mjs';
        console.log(JSON.stringify({
          opening: storyFilms.opening.length,
          'dead-air': storyFilms['dead-air'].length,
          'cold-plates': storyFilms['new-instrument'].length,
        }));
    """
    return json.loads(subprocess.check_output(['node', '--input-type=module', '-e', source], cwd=ROOT))


def assemble(directory, takes, duration):
    track = np.zeros(round(duration * RATE), dtype='<f4')
    end = 0
    for take in takes:
        path = directory / (take['clip'] + '.wav')
        pcm = subprocess.check_output([get_ffmpeg_exe(), '-loglevel', 'error', '-i', path,
                                       '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-'])
        samples = np.frombuffer(pcm, '<f4')
        start = round(take['start'] * RATE)
        if abs(len(samples) / RATE - take['seconds']) > .00051 or not len(samples):
            raise ValueError(f'{path} does not match the duration in stargazer-english.json')
        if start < end or start + len(samples) > len(track):
            raise ValueError(f'{path} overlaps another take or runs past the end of the film')
        end = start + len(samples)
        track[start:end] = samples
    if not np.isfinite(track).all() or np.max(np.abs(track)) >= 1:
        raise ValueError('Unusable or clipped dialogue')
    return track


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('takes', type=Path)
    parser.add_argument('review', type=Path)
    args = parser.parse_args()
    if args.review.resolve() == ROOT / 'assets/voidbound/film':
        parser.error('Choose a separate directory for review before replacing the film masters.')
    args.review.mkdir(exist_ok=True, parents=True)
    script = json.loads((ROOT / 'scripts/stargazer-english.json').read_text())
    hashes = {}
    for film, duration in film_lengths().items():
        samples = assemble(args.takes, script[film], duration)
        path = args.review / (film + '-voices.m4a')
        subprocess.run([get_ffmpeg_exe(), '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(RATE),
                        '-ac', '1', '-i', '-', '-c:a', 'aac', '-b:a', '112k', '-ar', '48000',
                        '-movflags', '+faststart', path], input=samples.tobytes(), check=True)
        hashes[film] = hashlib.sha256(path.read_bytes()).hexdigest()
    (args.review / 'film-recordings.mjs').write_text(
        '// SHA-256 of each English dialogue track. A new recording gets a new address.\n'
        'export const recordings = {\n'
        + ''.join(f'  "{film}": "{digest}",\n' for film, digest in hashes.items()) + '};\n')


if __name__ == '__main__':
    main()
