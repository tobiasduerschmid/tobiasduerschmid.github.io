"""Bake the 4096 colour source against Sophia's current head, leaving the live map and other trials alone.

Use heavy.py 5 from crew-check. The first run needs --draw for the new form.
"""
import argparse
from pathlib import Path
import resource
import sys

CHECK = Path(__file__).resolve().parents[1]
CLIP = CHECK.parents[1]
sys.path.insert(0, str(CLIP / 'sketches/tools/sets/complexion/skin_layers'))
import pigment


def rebuild(name, lights, port, draw):
    if not name.isalnum() or not name.islower() or not name.startswith('sophia'):
        raise ValueError('Choose a fresh lowercase trial beginning with sophia')
    if (pigment.FACES / ('skin-' + name)).exists():
        raise FileExistsError('This colour trial already exists')
    pigment.LIGHTS = lights.resolve()
    if draw:
        pigment.draw('sophia', 'try', port)
    pigment.bake('sophia', 'try', name)
    print(f'Peak RSS {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 2**30:.2f} GiB')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('name')
    parser.add_argument('lights', type=Path)
    parser.add_argument('--port', type=int, default=4804)
    parser.add_argument('--draw', action='store_true')
    args = parser.parse_args()
    rebuild(args.name, args.lights, args.port, args.draw)
