"""Packs the pod of clip 3 for quick loading: the same mesh and the same pictures as live/tools/hangar/live_pod.py has made them, squeezed, and the measurements together in one picture.

ship-pod.bin and .json; ship-pod-colour.webp (sRGB), -finish.webp (roughness, metal, height), -shine.webp (windows, amber lamps, white lamps)."""
import json
import sys
from pathlib import Path

sys.dont_write_bytecode = True; sys.path.insert(0, str(Path(__file__).resolve().parent))
import numpy as np
from PIL import Image

from ship_squeeze import MODELS, Squeezed

THEIRS = Path(__file__).resolve().parents[3]/'clip-3/live/assets/voidbound/film'; KINDS = {'float32': '<f4', 'int8 normalized': 'i1', 'uint16 normalized': '<u2', 'uint32': '<u4'}


def picture(name, size, mode): return Image.open(THEIRS/f'first-word-pod-{name}.webp').convert(mode).resize((size, size), Image.LANCZOS)

def main():
    about, data = json.loads((THEIRS/'first-word-pod.json').read_text()), (THEIRS/'first-word-pod.bin').read_bytes()
    read = lambda part: np.frombuffer(data, KINDS[part['type']], part['count']*part['size'], part['offset']).reshape(part['count'], part['size']); parts = {name: read(part) for name, part in about['parts'].items()}
    file = Squeezed(); file.mesh(parts['position'].astype(float), parts['normal'][:, :3]/127, parts['uv']/65535, [], parts['index'].reshape(-1, 3)); file.write('ship-pod', what=about['what'], frame=about['frame'], places=about['places'])
    textures = MODELS.parent/'textures'; picture('colour', 2048, 'RGB').save(textures/'ship-pod-colour.webp', quality=86, method=6); picture('shine', 1024, 'RGB').save(textures/'ship-pod-shine.webp', quality=84, method=6)
    Image.merge('RGB', [picture(name, 2048, 'L') for name in ('roughness', 'metal', 'height')]).save(textures/'ship-pod-finish.webp', quality=68, method=6)
    for file in textures.glob('ship-pod*'): print(file.name, file.stat().st_size//1024, 'KB')

if __name__ == '__main__': main()
