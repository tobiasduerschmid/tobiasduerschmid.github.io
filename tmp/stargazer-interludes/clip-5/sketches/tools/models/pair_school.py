"""Places for the sixty of the whirl: assets/models/pair-school.json

    uv run --offline --no-project --with numpy --with scipy python pair_school.py

Starts from the rows of the scene (js/whirl-scene.mjs) and moves everybody by as little as it takes that nobody touches anybody, tilted into the turn as js/whirl-school.mjs has them.
All go round with the same speed, so what is free at one moment stays free; the room above and below a body is the room that its beating wings need."""
import json
import math
import subprocess
from pathlib import Path

import numpy as np

SKETCHES = Path(__file__).resolve().parents[2]

def frame(a, bank):
    """Side, back and tail-ward way of a being at the angle A, as columns: standing() in whirl-school.mjs."""
    nose = np.array([-math.sin(a), -.20, math.cos(a)]); nose /= np.linalg.norm(nose); inward = np.array([-math.cos(a), 0, -math.sin(a)]); back = np.array([0, math.cos(bank), 0]) + inward*math.sin(bank) - nose*nose[1]*math.cos(bank); back /= np.linalg.norm(back)
    return np.stack([np.cross(back, -nose), back, -nose], 1)

# A being as balls: body, wings (they beat, so they need room above and below), tail. x to the side, y up, z towards the tail.
BALLS = np.array([[0, 0, z, .22] for z in (-.95, -.55, -.15, .3, .75)] + [[s*x, .02, z, w] for s in (-1, 1) for x, z, w in ((.33, .02, .24), (.55, .22, .27), (.75, .48, .30), (.92, .72, .30))] + [[0, 0, z, .08] for z in (1.15, 1.5, 1.85, 2.2, 2.55)])
def balls(row): a, y, r, size, bank = row[:5]; return np.array([r*math.cos(a), y, r*math.sin(a)]) + (BALLS[:, :3]*size)@frame(a, bank).T, BALLS[:, 3]*size

def apart(rows, rounds=1500, spare=.06):
    rows = [list(r) for r in rows]; home = [r[:3] for r in rows]
    for k in range(rounds):
        sets = [balls(r) for r in rows]; worst, push = 0, np.zeros((len(rows), 3))
        for i in range(len(rows)):
            for j in range(i + 1, len(rows)):
                (p, rp), (q, rq) = sets[i], sets[j]
                if np.linalg.norm(p[2] - q[2]) > 7.5: continue
                d = p[:, None] - q[None]; far = np.linalg.norm(d, axis=2); deep = rp[:, None] + rq[None] + spare - far
                if deep.max() <= 0: continue
                worst = max(worst, deep.max()); f = (np.clip(deep, 0, None)[..., None]*d/np.maximum(far, 1e-6)[..., None]).sum((0, 1))/max(1, (deep > 0).sum()); push[i] += f; push[j] -= f
        if worst < .01: break
        for i, row in enumerate(rows):
            a, y, r = row[:3]; f = push[i]; out = np.array([math.cos(a), 0, math.sin(a)]); along = np.array([-math.sin(a), 0, math.cos(a)]); row[1] += .55*f[1]; row[2] += .35*(f@out); row[0] += .45*(f@along)/r
            # A thread holds it near its place in the approved picture, and nobody comes into the eye of the whirl.
            hold = .010 if k < rounds*.5 else .001; row[0] += hold*(home[i][0] - row[0]); row[1] += hold*(home[i][1] - row[1]); row[2] += hold*(home[i][2] - row[2]); row[1] = max(row[1], 4.6); row[2] = min(max(row[2], 4.45), 6.5)
    moved = [round(float(np.mean([abs(r[c] - h[c])*(5 if c == 0 else 1) for r, h in zip(rows, home)])), 2) for c in range(3)]; print('rounds', k + 1, 'deepest touch left', round(float(worst), 3), 'm; moved along, up, out by', moved, 'm on average'); return rows

if __name__ == '__main__':
    tell = 'import(process.argv[1]).then(m => console.log(JSON.stringify(m.school.rows)))'; rows = apart(json.loads(subprocess.run(['node', '-e', tell, str(SKETCHES/'js/whirl-scene.mjs')], capture_output=True, text=True, check=True).stdout)); path = SKETCHES/'assets/models/pair-school.json'
    path.write_text('{"about":"angle at second 0 (from +X towards +Z), height over the window, radius, half a wing span, bank into the turn, start and pace of the strokes, their strength, a lot",\n"rows":[\n' + ',\n'.join(json.dumps([round(v, 4) for v in row]) for row in rows) + '\n]}\n'); print(path, len(rows))
