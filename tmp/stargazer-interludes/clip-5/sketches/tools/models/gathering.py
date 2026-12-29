"""The council at the lantern: where everybody is and how each one lies in the water, ten times a second for the shot 'crowd'.

They come from three schools of thought. Many hang in the water around the lamp with their wings spread towards it: that is how they look at something.
The others circle outside. Then the ring opens, and each school leaves in its own direction. Nobody touches anybody.
Writes assets/models/gathering.bin (for each moment and each builder x y z in centimetres and a turn as four bytes) and gathering.json."""
import json
from pathlib import Path

import numpy as np

OUT = Path(__file__).resolve().parents[2]/'assets/models'
rng = np.random.default_rng(23)
MANY, RATE, LENGTH, STEP = 336, 10, 5.4, 1/40
LEAVES = np.array([[-.86, .30, .40], [.80, .16, .58], [.30, .80, -.50]]); LEAVES /= np.linalg.norm(LEAVES, axis=1, keepdims=True)
unit = lambda v: v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
ease = lambda a, b, x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a), 0, 1))

school = np.arange(MANY) % 3; looks = np.arange(MANY) % 12 < 6; size = rng.uniform(.95, 1.32, MANY); size[rng.random(MANY) < .07] = .62
def start():
    """Places in a flattened ball round the lamp, none closer than two wings to the next, the lookers inside."""
    placed = np.zeros((MANY, 3)); done = []
    for i in np.argsort(~looks, kind='stable'):
        for tries in range(4000):
            far = rng.uniform(11, 19) if looks[i] else 15+31*rng.random()**.9; angle = rng.uniform(0, 2*np.pi); high = rng.uniform(-.62, .85)*min(far, 24)*.85
            p = np.array([far*np.cos(angle), high, far*np.sin(angle)])
            if np.hypot(p[0], p[2]) < 9.5 or p[1] < -17 or p[1] > 25: continue
            if not done or np.linalg.norm(placed[done]-p, axis=1).min() > 2.7-.0002*tries: break
        placed[i] = p; done.append(i)
    return placed

at = start(); round_ = unit(np.c_[-at[:, 2], np.zeros(MANY), at[:, 0]]); pace = np.where(looks, rng.uniform(.10, .30, MANY), rng.uniform(1.9, 2.7, MANY)); speed = round_*pace[:, None]
sees = unit(rng.normal(0, .75, (MANY, 3))+[0, .55, 0]); wait = np.where(looks, rng.uniform(.4, 3.4, MANY), rng.uniform(-1.2, 1.4, MANY)); level = at[:, 1].copy(); turn = None; frames = []
stays = looks & (rng.random(MANY) < .30)

def lying(speed, push):
    """How a builder lies: its nose goes where it swims and it leans into its curve. Whoever looks shows the lamp its belly and both open wings."""
    outward = unit(at*[1, .75, 1]); nose_look = unit(sees-outward*np.sum(sees*outward, 1, keepdims=True)); nose_swim = unit(speed)
    k = np.where(looks, 1-ease(wait-.3, wait+1.5, now), 0)[:, None]; k = np.where(stays[:, None], 1, k)
    nose = unit(nose_look*k+nose_swim*(1-k)); side = push-nose_swim*np.sum(push*nose_swim, 1, keepdims=True); away = ease(wait, wait+2, now)[:, None]
    # A school that leaves curves away from the lamp, so its backs turn a little towards the city.
    back = unit((np.array([0, 1., 0])+side*.55+np.array([0, 0, .75])*away)*(1-k)+outward*k)
    back = unit(back-nose*np.sum(back*nose, 1, keepdims=True)); right = np.cross(back, -nose); return np.stack([right, back, -nose], 2)

def quaternion(m):
    """Without a jump of sign or a weak spot: the largest of the four parts leads."""
    t = np.stack([1+m[:, 0, 0]-m[:, 1, 1]-m[:, 2, 2], 1-m[:, 0, 0]+m[:, 1, 1]-m[:, 2, 2], 1-m[:, 0, 0]-m[:, 1, 1]+m[:, 2, 2], 1+m[:, 0, 0]+m[:, 1, 1]+m[:, 2, 2]], 1)
    a, b, c = m[:, 2, 1]-m[:, 1, 2], m[:, 0, 2]-m[:, 2, 0], m[:, 1, 0]-m[:, 0, 1]; d, e, f = m[:, 0, 1]+m[:, 1, 0], m[:, 0, 2]+m[:, 2, 0], m[:, 1, 2]+m[:, 2, 1]
    whole = np.stack([np.stack(v, 1) for v in ((t[:, 0], d, e, a), (d, t[:, 1], f, b), (e, f, t[:, 2], c), (a, b, c, t[:, 3]))], 1); return unit(whole[np.arange(len(m)), t.argmax(1)])

nearest, calm = 9., np.zeros((MANY, 3)); settle = 6.
for n in range(int((LENGTH+settle)/STEP)):
    now = n*STEP-settle; goes = ease(wait, wait+1.6, now); goes[stays] = 0
    flat = at*[1, 0, 1]; far = np.linalg.norm(flat, axis=1, keepdims=True); tangent = unit(np.c_[-at[:, 2], np.zeros(MANY), at[:, 0]])
    wanted = tangent*pace[:, None]*(1-goes[:, None])+LEAVES[school]*(pace+goes*(3.7-pace))[:, None]*goes[:, None]
    wanted[:, 1] += (1-goes)*(level-at[:, 1])*.3; keep = np.where(looks, 14., 27.)[:, None]; wanted += unit(flat)*(1-goes[:, None])*np.clip((keep-far)*.012, -.2, .2)
    apart = at[:, None]-at[None]; d = np.linalg.norm(apart, axis=2); np.fill_diagonal(d, 99); nearest = min(nearest, d.min()) if now > 0 else nearest
    push = (apart/d[..., None]*((np.clip(4.6-d, 0, 4)**2*1.5+np.clip(3-d, 0, 2)*9))[..., None]).sum(1); same = (d < 8) & (school[:, None] == school[None]) & ~looks[None]
    follow = np.where(same.any(1)[:, None], (same[..., None]*speed[None]).sum(1)/np.maximum(same.sum(1), 1)[:, None]-speed, 0)*(~looks)[:, None]
    lamp = np.linalg.norm(at*[1, .8, 1], axis=1, keepdims=True); push += unit(at)*np.clip(11-lamp, 0, 6)*1.2
    force = (wanted-speed)*1.1+push+.35*follow; force = unit(force)*np.minimum(np.linalg.norm(force, axis=1, keepdims=True), 7)
    calm += (force-calm)*.10; speed = speed+calm*STEP; at = at+speed*STEP
    # A body turns slowly: it follows the way it wants to lie at most fifty degrees a second, and more gently when it is nearly there.
    q = quaternion(lying(speed, calm)); turn = q if turn is None else turn; q = q*np.where((q*turn).sum(1) < 0, -1, 1)[:, None]
    away = 2*np.arccos(np.clip((q*turn).sum(1), -1, 1)); share = np.minimum(1.6*STEP, np.radians(50)*STEP/np.maximum(away, 1e-6))[:, None]; turn = unit(turn*(1-share)+q*share)
    if now >= -1e-9 and round(now/STEP) % round(1/STEP/RATE) == 0:
        frames.append((at.copy(), turn))
places = np.stack([f[0] for f in frames]); turns = np.stack([f[1] for f in frames]); bend = np.degrees(2*np.arccos(np.clip(np.abs((turns[1:]*turns[:-1]).sum(2)), 0, 1)))*RATE
print(len(frames), 'moments, nearest', round(nearest, 2), 'm, fastest turn', round(bend.max()), 'degrees a second, extent', places.min((0, 1)).round(), places.max((0, 1)).round())
data = np.round(places*100).astype(np.int16).tobytes(); data += b'\0'*(-len(data) % 4)+np.round(turns*127).astype(np.int8).tobytes()
(OUT/'gathering.bin').write_bytes(data)
(OUT/'gathering.json').write_text(json.dumps({ 'many':MANY, 'moments':len(frames), 'rate':RATE, 'size':size.round(3).tolist(), 'school':school.tolist(), 'looks':looks.astype(int).tolist() })+'\n')
