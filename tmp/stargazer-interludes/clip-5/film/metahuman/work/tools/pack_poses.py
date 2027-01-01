"""python3 tools/pack_poses.py: Epic's own faces (Facial_Poses: stills; Expression_Loops, FaceROM, idle: performed, 60 a second) as raw controls 0…1 under the names of rig.json. -> export/poses/"""
import json
from pathlib import Path
import numpy as np
W = Path(__file__).resolve().parents[1]; OUT = W.parent/'export/poses'; OUT.mkdir(exist_ok=True); raw = [n[17:] for n in json.loads((W.parent/'export/sophia/rig/data/rig.json').read_text())['raw_controls'] if n.startswith('CTRL_')]; case = {n.lower(): n for n in raw}; D = json.loads((W/'performance/poses-raw.json').read_text()); still, index = {}, {}
for path, v in D.items():
    name = path.split('/')[-1].split('.')[0]; folder = path.split('TemplateAnimations/')[1].rsplit('/', 1)[0]; C = {}
    for n, (t, y) in v['curves'].items():
        k = n.lower().replace('ctrl_expressions_', '')
        if k in case: C[case[k]] = (np.array(t), np.clip(y, 0, 1))
    if not C: continue
    if v['frames'] <= 2: still[f"{folder.split('/')[-1].lower()} ({name})"] = {k: round(float(y[0]), 4) for k, (t, y) in C.items() if y[0] > .001}; continue
    n = v['frames'] + 1; T = np.arange(n)/60; curves = {k: [float(f'{x:.3g}') for x in np.interp(T, t, y)] for k, (t, y) in C.items() if y.max() > .002}
    f = f'{name}.json'; (OUT/f).write_text(json.dumps(dict(name=name, folder=folder, fps=60, frames=n, controls=curves), separators=(',', ':'))); index[f] = dict(folder=folder, seconds=round(v['length'], 2), controls=len(curves))
(OUT/'stills.json').write_text(json.dumps(still, indent=1)); (OUT/'index.json').write_text(json.dumps(index, indent=1)); print({k: len(v) for k, v in still.items()}, len(index))
