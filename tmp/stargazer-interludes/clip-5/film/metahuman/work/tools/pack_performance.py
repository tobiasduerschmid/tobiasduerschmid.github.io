"""python3 tools/pack_performance.py: raw solves of scripts/voices.py (50 a second, as the model gives them) -> export/performance/<line>-<mood>.json at 60 a second, index.json. Formats: export/INDEX.md, "performance"."""
import json, sys
from pathlib import Path
import numpy as np
W = Path(__file__).resolve().parents[1]; OUT = W.parent/'export/performance'; OUT.mkdir(exist_ok=True); man = json.loads((W/'performance/manifest.json').read_text()); FPS = 60
def cubic(y, t):
    """Catmull-Rom through the frames (Y at whole T); kept between the neighbours' extremes, so that nothing overshoots."""
    n = len(y); i = np.clip(np.floor(t).astype(int), 0, n - 2); f = (t - i)[:, None]; g = lambda k: y[np.clip(i + k, 0, n - 1)]; a, b, c, d = g(-1), g(0), g(1), g(2)
    v = b + .5*f*(c - a + f*(2*a - 5*b + 4*c - d + f*(3*(b - c) + d - a))); return np.clip(v, np.minimum(b, c), np.maximum(b, c))
def quat(q): x, y, z, w = q.T; return np.stack([np.stack([1 - 2*(y*y + z*z), 2*(x*y - z*w), 2*(x*z + y*w)], -1), np.stack([2*(x*y + z*w), 1 - 2*(x*x + z*z), 2*(y*z - x*w)], -1), np.stack([2*(x*z - y*w), 2*(y*z + x*w), 1 - 2*(x*x + y*y)], -1)], 1)
index = {}
for f in sorted((W/'performance/raw').glob('*.json')):
    d = json.loads(f.read_text()); m = man[d['take']]; F = np.array(d['frames']); rate = 50 if abs(len(F)/d['duration'] - 50) < 1 else 30
    if rate != 50: print('skipped, not at 50 a second:', f.name); continue
    n = int(m['duration']*FPS); t = np.minimum(np.arange(n)/FPS*rate, len(F) - 1); G = cubic(F, t).round(4); names = [x.replace('CTRL_expressions_', '') for x in d['names']]
    controls = {k: [float(f'{v:.3g}') if v else 0 for v in G[:, i]] for i, k in enumerate(names) if G[:, i].max() > .002}
    out = dict(line=m['n'], speaker=m['speaker'], text=m['text'], mood=d['mood'], intensity=d['intensity'], fps=FPS, frames=n, film_start=m['film_start'], voice_at=m['voice_at'], voice_length=m['voice_length'], controls=controls)
    if d['head'] and d['head'][-1]:
        # Epic's head pose is a transform of the head mesh in a camera's space; here: the turn against the take's own middle pose, in the person's axes (Unreal: x forward of the pose, z up), as degrees.
        h = np.array(d['head']); R = quat(h[:, :4]); u, _, v = np.linalg.svd(R.mean(0)); mid = u@v; T = np.einsum('ji,njk->nik', mid, R); yaw = np.degrees(np.arctan2(T[:, 1, 0], T[:, 0, 0])); pitch = np.degrees(np.arcsin(np.clip(-T[:, 2, 0], -1, 1))); roll = np.degrees(np.arctan2(T[:, 2, 1], T[:, 2, 2]))
        out['head'] = {k: x.round(2).tolist() for k, x in zip(('a_yaw_about_up', 'b_about_side', 'c_about_front'), cubic(np.stack([yaw, pitch, roll], 1), t).T)}; out['head_raw_first'] = d['head'][0]
    (OUT/f.name).write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':'))); index.setdefault(f"{m['n']:02}", dict(speaker=m['speaker'], text=m['text'], film_start=m['film_start'], takes=[]))['takes'].append(f.name)
(OUT/'index.json').write_text(json.dumps(index, indent=1, ensure_ascii=False)); print(len(index), 'lines', sum(len(v['takes']) for v in index.values()), 'takes', round(sum(p.stat().st_size for p in OUT.glob('*.json'))/1e6, 1), 'MB')
