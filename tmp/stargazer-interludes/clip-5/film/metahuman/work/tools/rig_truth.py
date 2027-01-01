"""python3 rig_truth.py <dna> <rig folder>: Epic's evaluator (tools/rig_truth) on a fixed set of control vectors, and the points that follow. Writes <rig folder>/truth/ (see INDEX.md)."""
import sys, json, subprocess, time
from pathlib import Path
import numpy as np
from rig_pose import Head
dna, folder = Path(sys.argv[1]), Path(sys.argv[2]); T = folder/'truth'; T.mkdir(exist_ok=True); head = Head(folder/'data'); r = head.r; raw, gui = r['raw_controls'], r['gui_controls']; here = Path(__file__).parent
face = [i for i, n in enumerate(raw) if n.startswith('CTRL_')]; rest = np.array([float(n.endswith('.qw')) for n in raw], 'f4')
def epic(values, name, *more): (T/name).with_suffix('.in').write_bytes(np.asarray(values, '<f4').tobytes()); print(subprocess.run([str(here/'rig_truth'), str(dna), str((T/name).with_suffix('.in')), str(len(values)), str(T/name), *more], check=True, capture_output=True, text=True).stdout.strip())
load = lambda name, k: np.fromfile(T/f'{name}.{k}', '<f4')
# Combinations in the artist-facing controls (the names of Epic's face board).
both = lambda n, v: {f'CTRL_L_{n}': v, f'CTRL_R_{n}': v}
def mix(*d): o = {}; [o.update(x) for x in d]; return o
C = dict(
    slight_closed_smile=mix(both('mouth_cornerPull.ty', .3), both('eye_cheekRaise.ty', .25), both('eye_squintInner.ty', .15)),
    smile_with_raised_cheeks=mix(both('mouth_cornerPull.ty', .8), both('eye_cheekRaise.ty', .8), both('nose_nasolabialDeepen.ty', .3)),
    broad_open_smile=mix(both('mouth_cornerPull.ty', 1), both('eye_cheekRaise.ty', .9), both('mouth_upperLipRaise.ty', .4), {'CTRL_C_jaw.ty': .25}),
    laugh=mix(both('mouth_cornerPull.ty', 1), both('eye_cheekRaise.ty', 1), both('mouth_upperLipRaise.ty', .5), both('mouth_lowerLipDepress.ty', .4), {'CTRL_C_jaw.ty': .6}),
    frown=mix(both('brow_down.ty', 1), both('brow_lateral.ty', 1)), scowl=mix(both('brow_down.ty', 1), both('brow_lateral.ty', 1), both('nose.ty', .6), both('eye_squintInner.ty', .7), both('mouth_cornerDepress.ty', .5)),
    jaw_open={'CTRL_C_jaw.ty': 1}, jaw_half_open={'CTRL_C_jaw.ty': .5}, jaw_open_smile=mix(both('mouth_cornerPull.ty', .7), {'CTRL_C_jaw.ty': .8}),
    lids_shut=both('eye_blink.ty', 1), lids_half_shut=both('eye_blink.ty', .5), lids_shut_looking_down=mix(both('eye_blink.ty', 1), both('eye.ty', -1)), lids_wide=both('eye_blink.ty', -1),
    look_left=both('eye.tx', 1), look_up_brows_up=mix(both('eye.ty', .8), both('brow_raiseIn.ty', .6), both('brow_raiseOut.ty', .6)),
    surprise=mix(both('brow_raiseIn.ty', 1), both('brow_raiseOut.ty', 1), both('eye_blink.ty', -.8), {'CTRL_C_jaw.ty': .45}),
    concern=mix(both('brow_raiseIn.ty', .8), both('brow_lateral.ty', .6), both('brow_down.ty', .3), both('mouth_cornerDepress.ty', .4), both('eye_squintInner.ty', .3)),
    grief=mix(both('brow_raiseIn.ty', 1), both('brow_lateral.ty', .8), both('mouth_cornerDepress.ty', .8), both('jaw_ChinRaiseD.ty', .7), both('eye_blink.ty', .3)),
    lips_pressed=mix({k: 1. for k in gui if 'mouth_lipsPress' in k or 'mouth_press' in k}), oo_purse=mix({k: .8 for k in gui if 'purse' in k.lower() or 'funnel' in k.lower()}, {'CTRL_C_jaw.ty': .2}))
missing = {n: [k for k in v if k not in gui] for n, v in C.items()}; assert not any(missing.values()), missing
rows = np.zeros((len(C), len(gui)), 'f4')
for i, v in enumerate(C.values()):
    for k, x in v.items(): rows[i, gui.index(k)] = x
epic(rows, 'combinations', 'gui'); combos = load('combinations', 'raw').reshape(len(C), len(raw))
# The table from artist-facing controls to raw ones, control by control over its range.
steps = [-1, -.75, -.5, -.25, .25, .5, .75, 1]; g = np.zeros((len(gui)*len(steps), len(gui)), 'f4'); g[np.arange(len(g)), np.repeat(np.arange(len(gui)), len(steps))] = np.tile(steps, len(gui)); epic(g, 'gui', 'gui')
V, names = [rest], ['rest']
for amount in (1., .5):
    for i in face: v = rest.copy(); v[i] = amount; V.append(v); names.append(f'{raw[i]} {amount:g}')
for n, v in zip(C, combos): V.append(v); names.append('combination ' + n)
rng = np.random.default_rng(5)
for i in range(50): v = rest.copy(); on = np.array(face)[rng.random(len(face)) < (.12 if i < 25 else .4)]; v[on] = rng.random(len(on)); V.append(v); names.append(f'random {i}')
for joint in ('neck_01', 'neck_02', 'head'):
    for axis in 'xyz':
        for deg in (-20, 20): v = rest.copy(); v[raw.index(f'{joint}.q{axis}')] = np.sin(np.radians(deg/2)); v[raw.index(f'{joint}.qw')] = np.cos(np.radians(deg/2)); V.append(v); names.append(f'{joint} turned {deg} about {axis} (what the rig adds; the turn itself is not in the points)')
V = np.array(V, 'f4'); epic(V, 'vectors'); n = len(V); J = len(r['joints']); jo = load('vectors', 'joints').reshape(n, J, 10); bl = load('vectors', 'blend').reshape(n, -1); t = time.time()
with open(T/'vectors.points', 'wb') as f, open(T/'vectors.world', 'wb') as w:
    for i in range(n): p, W = head.pose(jo[i], bl[i]); f.write(p.astype('<f4').tobytes()); w.write(W[:, :3].astype('<f4').tobytes()); moved = 0 if i else np.linalg.norm(p - np.concatenate([q['p'] for q in head.parts]), axis=1).max(); (i or print('rest: largest move', moved, 'cm'))
json.dump(dict(dna=dna.name, vectors=names, points=[dict(name=p['name'], at=p['at'], count=len(p['p'])) for p in head.parts], joints=J, combinations={k: v for k, v in C.items()}, gui_steps=steps, scale_changes=float(abs(jo[..., 7:]).max())), open(T/'truth.json', 'w'), indent=1)
for k in ("gui.joints", "gui.joints_euler", "gui.blend", "gui.maps", "gui.psd", "gui.neutral", "combinations.joints", "combinations.joints_euler", "combinations.blend", "combinations.maps", "combinations.psd", "combinations.neutral"): (T/k).unlink(missing_ok=True)      # only the table from artist-facing to raw controls is wanted of these two
print(n, 'vectors', head.points, 'points', f'{time.time() - t:.0f} s', 'largest scale change', abs(jo[..., 7:]).max())
