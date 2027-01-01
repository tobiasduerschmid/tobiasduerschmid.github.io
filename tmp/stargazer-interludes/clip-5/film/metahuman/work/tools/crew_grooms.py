"""Fits the chosen MetaHuman grooms (work/groom_choices.json; the first of each list is my recommendation) to each crew member's corrected head
and writes them in the form the hair-shape builder asked for.

    cd tmp/stargazer-interludes/clip-5 && VECLIB_MAXIMUM_THREADS=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=2 nice -n 15 \\
      uv run --with scipy --with numpy --with pillow python film/metahuman/work/tools/crew_grooms.py [key …]

Writes film/metahuman/export/<key>/groom/<slot>-<Name>.npz with
    points  (n, 3) float32   metres, the player's axes of the head packet (x = the person's left, y = up, z = forward), on form.corrected(key); root first
    counts  (m,)   int32     points per strand, in order
    width   (n,)   float32   metres (diameter), or one value for all
    guide   (m,)   int8      1 = Epic marked the strand as a guide
    group   (m,)   int16     Epic's group id (parts of a hairdo)
    root_uv (m, 2) float32   where present: place of the root in the MetaHuman head's UV layout as Epic stored it
    color   (n, 3) float32   where present: Epic's per-point colour attribute
    cubic   ()     bool      True: the points are control points of a clamped cubic B-spline (the strand only passes near them)
and film/crew-check/metahuman/crew/<key>-<slot>-<Name>.jpg (the groom on that person's head, five views)."""
import json, os, sys
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent; CLIP = HERE.parents[3]
os.chdir(CLIP)
sys.path.insert(0, str(HERE)); sys.path.insert(0, str(CLIP / 'sketches/tools/sets/likeness'))
import form
import grooms_extract as ge
from groom_fit import Warp
from scipy.spatial import cKDTree
CHOICES = json.loads((HERE.parent / 'groom_choices.json').read_text())
INDEX = json.loads((ge.OUT / 'index.json').read_text())
PICTURES = CLIP / 'film/crew-check/metahuman/crew'; PICTURES.mkdir(parents=True, exist_ok=True)
arch, tris = ge.head()                                   # archetype head in Unreal cm
for key in (sys.argv[1:] or CHOICES):
    report = {}
    head_m = np.asarray(form.corrected(key), np.float64)[:24049]      # metres, x left, y up, z forward
    head = head_m[:, [0, 2, 1]] * 100                                 # Unreal cm: x, forward, up
    lift = float(head[:, 2].max() - arch[:, 2].max())
    warp = Warp(arch, head, low=(-40, -40, 80), high=(40, 45, 185))
    tree = cKDTree(head)
    out = CLIP / 'film/metahuman/export' / key / 'groom'; out.mkdir(parents=True, exist_ok=True)
    for slot, names in CHOICES[key].items():
        for name in names:
            row = INDEX[f'{slot.capitalize()}/{name}']
            g = np.load(ge.OUT / row['file'])
            count = g['count']; start = np.r_[0, np.cumsum(count)[:-1]]; end = np.cumsum(count) - 1
            p = warp(g['position'])
            first, last = tree.query(p[start])[0], tree.query(p[end])[0]
            data = dict(points=(p[:, [0, 2, 1]] / 100).astype(np.float32), counts=count.astype(np.int32),
                        width=(g['width'] / 100).astype(np.float32), cubic=np.array('Cubic' in row.get('curve', [])))
            for k in ('guide', 'group', 'root_uv', 'color'):
                if k in g: data[k] = g[k]
            np.savez_compressed(out / f'{slot}-{name}.npz', **data)
            report[f'{slot}-{name}'] = dict(strands=int(len(count)), points=int(len(p)), made_on=row.get('made_on'),
                root_to_skin_mm=[round(float(np.median(first)) * 10, 2), round(float(np.percentile(first, 95)) * 10, 2)],
                tip_to_skin_mm=round(float(np.median(last)) * 10, 2), root_first=bool(np.median(first) <= np.median(last)), cubic=bool(data['cubic']),
                width_mm=[round(float(data['width'].min()) * 1000, 4), round(float(data['width'].max()) * 1000, 4)])
            frame = list(ge.FRAMES.get(slot.capitalize(), (17, 118, 172))); frame[1] += lift; frame[2] += lift
            if slot == 'hair' and p[:, 2].min() < frame[1]: frame = [22, float(p[:, 2].min()) - 2, frame[2]]
            ge.draw(p, count, head, tris, tuple(frame)).save(PICTURES / f'{key}-{slot}-{name}.jpg', quality=88)
            print(key, slot, name, report[f'{slot}-{name}'], flush=True)
            del g, p, data
    (out / 'index.json').write_text(json.dumps(report, indent=1))
