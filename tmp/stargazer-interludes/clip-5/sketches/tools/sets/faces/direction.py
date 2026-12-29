"""Hand-blocked sight lines on the cut, with a 30 Hz MetaHuman performance.

Angles are degrees. A look starts at the eyes, continues through the upper
neck and settles at the shoulders. Work in movie time so a seek and a
continuous render always read the same exposure.
"""
import json
from pathlib import Path
import re
import sys

import numpy as np
from scipy.interpolate import PchipInterpolator

sys.path.insert(0,str(Path(__file__).resolve().parent))
from portrait_uv import ROOT, DATA, OUTPUT, smooth

ASSETS = ROOT/'sketches/assets/clip5'
BOARD = json.loads((ASSETS/'draft-4e-board.json').read_text())['lines']
PHONES = json.loads((ASSETS/'draft-4e-mouths.json').read_text())
FPS = 60

# Time relative to the first syllable, cranium yaw, pitch, roll, world gaze,
# shoulder yaw, smile, squint. Give the pause before 'Yes' its own small nod.
SOPHIA = [
    [-.32,-14,  9, -2, -18, 14,-5,.09,.04],
    [-.13,-13,  9, -2, -17, 14,-5,.10,.04],
    [-.04,-12,  8, -2,   0,  6,-5,.11,.05],
    [ .14, -9,  7, -1,   1,  5,-5,.11,.05],
    [ .35, -4,  5, -1,   1,  5,-4,.15,.06],
    [ .46, -1,  5, -1,  22, -4,-3,.16,.07],
    [ .55,  1,  4, -1,  23, -4,-3,.17,.07],
    [ .83, 14, -1,  1,  24, -4, 0,.19,.09],
    [1.13, 21, -3,  2,  24, -4, 3,.23,.12],
    [1.39, 20, -3,  2,  24, -4, 4,.26,.14],
    [1.60, 20, -3,  2,  25, -4, 4,.29,.14],
    [1.96, 19, -1,  3,  25, -4, 4,.27,.13],
    [2.18, 18,  1,  2,  25, -4, 4,.23,.14],
    [2.42, 19, -1,  1,  26, -4, 4,.29,.16],
    [2.60, 21, -4,  1,  26, -4, 4,.38,.21],
    [2.84, 21,  2,  1,  26, -4, 4,.36,.24],
    [3.07, 20, -2,  1,  26, -4, 4,.31,.20],
    [3.26, 19, -2,  1,  25, -4, 4,.27,.17],
    [3.70, 18,  0,  2,  25, -4, 4,.22,.16],
    [4.10, 18, -1,  2,  25, -4, 4,.24,.16]
]


def contact(line,seconds):
    # Keep closures on the recorded P, B and M attack, even when the
    # neural solve anticipates a coarticulated vowel.
    seal = np.zeros_like(seconds)
    for token in PHONES[str(line)][2].split():
        match = re.fullmatch(r'(\d+)([PBM])\.',token)
        if match:
            age = seconds-int(match[1])*.001
            seal = np.maximum(seal,smooth(-.053,.001,age)*smooth(.092,.044,age))
    return seal


def direct(n,keys,blinks,*,portrait_study=True):
    line = BOARD[n-1]
    t = np.arange(-.45,line['length']+.501,1./FPS)
    cues = np.asarray(keys)
    pose = PchipInterpolator(cues[:,0],cues[:,1:])(np.clip(t,cues[0,0],cues[-1,0]))
    yaw,nod,lean,look,pitch,body,smile,squint = pose.T
    track = json.loads((DATA/'performances'/f'{n:02}.json').read_text())
    def value(key):
        a = track['channels'][key]
        return np.interp(t*track['fps'],np.arange(len(a)),a)
    if n==3 and portrait_study:
        turn = smooth(.35,1.06,t)
        yaw += 6.8*turn
        look += 10.8*turn
        pitch -= .89*turn
        nod += 3.1
        smile += .19*turn
        squint += .082*turn
    blink = value('eyeBlink')
    for beat in blinks:
        blink = np.maximum(blink,smooth(-.078,0.,t-beat)*smooth(.148,.018,t-beat))
    blink = np.clip(blink*1.05,0.,1.)
    live = smooth(-.09,.038,t)*smooth(line['length']+.055,line['length']-.10,t)
    if n==3:
        # She draws breath very quietly and closes the mouth between clauses.
        live *= 1.-.95*smooth(2.11,2.29,t)*smooth(2.592,2.45,t)
    seal = contact(n,t)
    close = np.maximum(seal,smooth(.055,.31,value('mouthClose')))
    jaw = .74*live*value('jawOpen')*(1-seal*.8)
    out = dict(yaw=yaw-body,nod=nod,lean=lean,body=body,eyeYaw=look-yaw,
               eyeNod=pitch-nod,breath=.0014*np.sin((t+.2)*1.68),
               jaw=jaw,openTop=live*(1-close)*value('mouthUpperLipRaise')*.67,
               openBase=live*(1-close)*value('mouthLowerLipDepress')*.69,
               seal=jaw*close,press=close*.38,
               spread=live*value('mouthStretch')*.75,
               round=live*(value('mouthFunnel')*.61+value('mouthPucker')*.71),
               tongue=live*value('tongueTipUp')*.75,blink=blink,
               squint=(squint+value('eyeSquint')*.5)*(1-blink),
               wide=(value('eyeWiden')*.66-np.clip((pitch-nod)*.012,-.18,.16))*(1-blink))
    for side in ['L','R']:
        out['smile'+side] = smile*(1.08 if side=='R' else .93)+value('mouthCornerPull'+side)*.7
        out['frown'+side] = .52*value('mouthCornerDepress'+side)
        out['inner'+side] = .64*value('browRaiseIn'+side)-value('browDown')*.39
        out['arch'+side] = .65*value('browRaiseOuter'+side)-value('browDown')*.35
    return dict(start=round(line['start']+t[0],6),fps=FPS,
                channels={key:x.round(5).tolist() for key,x in out.items()})


if __name__=='__main__':
    OUTPUT.mkdir(exist_ok=True,parents=True)
    performance = direct(3,SOPHIA,[.447,2.235])
    (OUTPUT/'03.json').write_text(json.dumps(performance,separators=(',',':'),allow_nan=False))
