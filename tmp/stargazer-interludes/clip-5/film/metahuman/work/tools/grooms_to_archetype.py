"""Finds the head each groom was made on (the collection has three: MH_Groom_Head = today's archetype, and two older ones) and moves
every groom onto the archetype head, so that all files in export/grooms share one space. Rewrites the .npz files in place (once: index.json remembers),
redraws the pictures.   uv run --with scipy --with numpy --with pillow python grooms_to_archetype.py"""
import json
from pathlib import Path
import numpy as np
from groom_fit import Warp
import grooms_extract as ge
OUT = ge.OUT; HEADS = OUT / 'heads'
heads = {n: np.load(HEADS / f'{n}.raw.npy')[:24049].astype(np.float64) for n in ('MH_Groom_Head', 'SKM_Groom_Head_Legacy01', 'SKM_Groom_Head_Legacy02')}
index = json.loads((OUT / 'index.json').read_text())
hp, ht = ge.head()
warps = {}
from scipy.spatial import cKDTree
trees = {n: cKDTree(v) for n, v in heads.items()}
for key, row in index.items():
    if 'error' in row or row.get('space') == 'archetype': continue
    path = OUT / row['file']; g = dict(np.load(path))
    count = g['count']; roots = g['position'][np.r_[0, np.cumsum(count)[:-1]]]
    sample = roots[:: max(1, len(roots) // 3000)]
    dist = {n: float(np.median(t.query(sample)[0])) for n, t in trees.items()}
    made_on = min(dist, key=dist.get)
    row['made_on'] = made_on; row['root_distance_cm'] = {n: round(d, 3) for n, d in dist.items()}
    if made_on != 'MH_Groom_Head':
        if made_on not in warps: warps[made_on] = Warp(heads[made_on], heads['MH_Groom_Head'])
        g['position'] = warps[made_on](g['position'])
        np.savez_compressed(path, **g)
        p = g['position']; row['box_cm'] = [np.round(p.min(0), 1).tolist(), np.round(p.max(0), 1).tolist()]
    row['space'] = 'archetype'
    slot = key.split('/')[0]
    frame = ge.FRAMES.get(slot, (17, 118, 172))
    if slot == 'Hair' and g['position'][:, 2].min() < 118: frame = (22, max(96, float(g['position'][:, 2].min()) - 2), 172)
    ge.draw(g['position'], count, hp, ht, frame).save(ge.PICTURES / slot.lower() / f"{key.split('/')[1]}.jpg", quality=88)
    (OUT / 'index.json').write_text(json.dumps(index, indent=1))
    print(key, made_on, row['root_distance_cm'], flush=True)
