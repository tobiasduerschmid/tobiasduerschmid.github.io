#!/usr/bin/env python3
"""Epic's roughness and specular level per place for skin sets that were not baked by scan.py.

  uv run -q --with scipy --with numpy --with pillow python sketches/tools/sets/complexion/skin_layers/surface.py <key…|all> [--set <name>]      (clip-5 folder, under 2 GB)

faces/<key>-skin-surface.png (red roughness, green specular level; the material's value for each region of the face times what the person's
scanned cavity does to it, scan.py surface()), and the words "surface" and "variance" in the set's json. --set try|flat|… for faces/skin-<name>/."""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'skin_scan')); import scan
name = sys.argv[sys.argv.index('--set') + 1] if '--set' in sys.argv else None
keys = [a for a in sys.argv[1:] if a in ('sophia', 'mara', 'malik', 'captain')] or ['sophia', 'mara', 'malik', 'captain']
out = scan.FACES/f'skin-{name}' if name else scan.FACES
for key in keys:
    if not (out/f'{key}-skin.json').exists(): continue
    file = out/f'{key}-skin-surface.png'
    if not file.exists():
        cavity = np.asarray(Image.open(scan.CLIP/f'film/metahuman/export/{key}/skin/hires/face_cavity.png').convert('RGB'), np.float32)/255; none = np.zeros((scan.FULL, scan.FULL), np.float32)
        Image.fromarray((scan.surface(cavity, none, none)*255 + .5).astype(np.uint8)).save(file)
    listed = json.loads((out/f'{key}-skin.json').read_text()); listed.update(surface=file.name, variance=.0042); (out/f'{key}-skin.json').write_text(json.dumps(listed, indent=1))
    s = np.asarray(Image.open(file))[700:1500, 600:1450]/255; print(key, name or 'installed', 'rough, level: median', np.median(s[..., :2], (0, 1)).round(3), 'low, high', np.percentile(s[..., :2], [2, 98], (0, 1)).round(2).tolist())
