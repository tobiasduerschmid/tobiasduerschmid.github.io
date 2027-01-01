"""The feelings' own shapes for today's rig: one shape for every MetaHuman control the score uses, solved by RigLogic.

The score of the lounge (sketches/js/film-lounge-score.mjs) is written in Epic's raw control names. The person's own
rig will evaluate them live. Until then each control is one shape of the head that is installed now, made by the same
evaluator and the same skinning as the speech bank, plus the corrective shapes Epic's rig adds when two controls act
together (`browDownL*browRaiseInL`, weight = product of both).

  VECLIB_MAXIMUM_THREADS=1 OMP_NUM_THREADS=2 nice -n 15 uv run --with scipy --with numpy --with pillow \
    python -B sketches/tools/sets/faces/act_bank.py [sophia mara malik captain] [--dest <folder>]

Writes faces/<key>-acts.{json,bin}. Nothing that exists is changed.
"""
import argparse, json, re, sys
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent/'cast')]
from performance_bank import wrinkles
from portrait_uv import OUTPUT
from articulation import LipContact
from tissues import clusters
from portrait_uv import smooth
from packet import xyz
from blink_interaction import corrections
from rig_driver import FaceRig
from rig_motion import Retarget
import sculpt

# What the vocabulary in js/crew/feelings.mjs uses; a new control there must be added here.
BOTH = '''browDown browLateral browRaiseIn browRaiseOuter eyeSquintInner eyeCheekRaise
noseWrinkle noseNostrilDilate noseNasolabialDeepen
mouthUpperLipRaise mouthLowerLipDepress mouthCornerPull mouthSharpCornerPull mouthStretch mouthDimple mouthCornerDepress
mouthLipsPress mouthLipsPurseU mouthLipsPurseD mouthLowerLipRollIn
jawChinRaiseD jawChinRaiseU jawChinCompress jawClench neckStretch'''.split()
ONE = '''jawOpen neckSwallowPh1 neckSwallowPh2 neckSwallowPh3 neckSwallowPh4'''.split()
SIDED = [n+s for n in BOTH for s in 'LR']
NAMES = SIDED+ONE
REGIONS = ['furrow', 'forehead', 'crow', 'folds']
FINE, PAIR = 12, .30        # micrometres a point must move to be kept; millimetres a pair must differ to earn a shape
FACE = 28295


def solve(rig, engine, rows):
    """rows: list of {control: value}; yields (index, displacement in metres, wrinkles) in small groups."""
    for i in range(0, len(rows), 48):
        part = rows[i:i+48]
        names = sorted({k for r in part for k in r})
        curves = {k: np.array([r.get(k, 0.) for r in part]) for k in names}
        delta, maps = rig.evaluate(curves, len(part))
        yield i, engine.motion(engine.affine(delta))[:, :FACE], wrinkles(rig, maps)


def build(key, rig, dest):
    with np.load(sculpt.CAST/(sculpt.NAMES[key]+'.npz')) as source:
        archive = dict(source)
    archive['head_v'] = sculpt.fit(key)[1]
    engine = Retarget(rig, archive)
    contact = LipContact(archive)
    single, lines = {}, {}
    for i, moved, crease in solve(rig, engine, [{n: 1.} for n in NAMES]):
        for j in range(len(moved)):
            single[NAMES[i+j]] = moved[j].copy()
            lines[NAMES[i+j]] = {r+s: round(float(crease[r+s][j]), 3) for r in REGIONS for s in 'LR' if crease[r+s][j] > .02}
    pairs = [(a, b) for i, a in enumerate(NAMES) for b in NAMES[i+1:] if not (a in SIDED and b in SIDED and a[-1] != b[-1])]
    kept = {}
    for i, moved, _ in solve(rig, engine, [{a: 1., b: 1.} for a, b in pairs]):
        for j in range(len(moved)):
            a, b = pairs[i+j]
            rest = moved[j]-single[a]-single[b]
            worst = 1000*np.linalg.norm(rest, axis=1).max()
            if worst > PAIR:
                kept[a+'*'+b] = rest.astype('f4')
    # While the lids shut, a control's own move of the two rims is taken back (as for the old marks), so that they meet.
    head = json.loads((OUTPUT/(key+'.json')).read_text())
    triangles = archive['head_tri'][archive['head_mat'] == 0]
    lidded = {n: m for n, m in {**single, **kept}.items() if re.search('brow|eye|noseW|noseN|mouthCornerPull|mouthSharp', n)}
    shut = corrections(archive['head_v'][:FACE], triangles, [np.array(r) for r in head['rings'][:2]], lidded)
    # One millimetre of opening at each of seven places between the lips: the player keeps them from passing through each other.
    lips = {}
    for i, field in enumerate(contact.field):
        move = np.zeros((FACE, 3), 'f4'); keep = contact.ids < FACE
        move[contact.ids[keep], 2] = .001*field[keep]; lips[f'lip{i}'] = move
    # One millimetre forward for the middle of each lip: a wide smile draws the lips back against teeth and gums, never into them.
    v = archive['head_v'].astype(float); w = clusters(archive)
    share = lambda *names: w@np.array([float(any(n in b for n in names)) for b in archive['bones']])
    under, over = share('LowerLip', 'LipLower'), share('UpperLip', 'LipUpper')
    x, d, h = ((v-(v[2905]+v[2883])*.5)*[1.e3, -1.e3, 1.e3]).T
    part = under/np.maximum(.001, under+over); low = np.where(under+over > .05, part, h < 0)
    front = smooth(17., 6., abs(x))*smooth(-26., -14., d)
    for name, field in (('pushU', front*(1-low)*smooth(17., 9., h)*smooth(-9., -3., h)), ('pushD', front*low*smooth(-19., -9., h)*smooth(9., 3., h))):
        move = np.zeros((FACE, 3), 'f4'); move[:24049, 1] = -.001*field[:24049]; lips[name] = move
    data, shapes = bytearray(), {}
    def pack(array, dtype):
        data.extend(bytes(-len(data) % 4))
        at = len(data); block = np.asarray(array, dtype=dtype); data.extend(block.tobytes())
        return [at, int(block.size)]
    for name, move in {**single, **kept, **shut, **lips}.items():
        q = np.rint(xyz(move)*1.e6)
        use = np.flatnonzero(abs(q).max(1) > FINE)
        if not len(use): continue
        if abs(q).max() > 36000: raise ValueError(name+' too large')
        q = q.clip(-32766, 32766)       # only the chin tip of a jaw at full opening, which no feeling uses
        shapes[name] = [pack(use, '<u2'), pack(q[use], '<i2')]
    meta = dict(name=key, shapes=shapes, lips=[contact.upper.tolist(), contact.lower.tolist()], creases={k: v for k, v in lines.items() if v})
    for ext, block in (('bin', bytes(data)), ('json', json.dumps(meta, separators=(',', ':')).encode())):
        tmp = dest/f'{key}-acts.{ext}.part'; tmp.write_bytes(block); tmp.replace(dest/f'{key}-acts.{ext}')
    print(key, len(single), 'controls,', len(kept), 'of', len(pairs), 'pairs,', round(len(data)/1e6, 1), 'MB; largest moves (mm):',
          {n: round(1000*float(np.linalg.norm(single[n], axis=1).max()), 1) for n in NAMES if n.endswith('L') or n in ONE}, flush=True)


if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('who', nargs='*', default=[]); p.add_argument('--dest', type=Path, default=OUTPUT)
    a = p.parse_args(); a.dest.mkdir(parents=True, exist_ok=True); rig = FaceRig()
    for key in a.who or ['sophia', 'mara', 'malik', 'captain']: build(key, rig, a.dest)
