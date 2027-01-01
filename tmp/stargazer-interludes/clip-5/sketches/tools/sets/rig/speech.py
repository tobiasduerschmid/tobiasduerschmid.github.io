#!/usr/bin/env python3
"""The recorded lines as MetaHuman controls, for people who are moved by their own rig.

  uv run -q --with scipy --with numpy python sketches/tools/sets/rig/speech.py        (clip-5 folder, a few seconds)

Epic's audio-driven solve of every line (film/assets/faces/expressions/<line>.json) goes through the same phonetic corrections as the
shapes voice00…79 (faces/articulation.py: solver bias, jaw, closing for M, B, P; faces/diction.py: W, UW, OW, TH), on the same clock and with the
same share as faces/dialogue.json. Nothing is evaluated here: the rig does that live.
Writes sketches/assets/clip5/faces/rig/speech.json: {line: {"voice:<control>": [values], lipSeal: [...], lipBite: [...], lipRound: [...]}}.
`voice:` makes the acting treat a control as it treats voice00…79 (same interpolation, same level of the line). lipSeal (lips together
on M, B, P), lipBite (lower lip under the teeth on F, V) and lipRound (the opening drawn together on W, UW, OW) run from 0 to 1 and are not scaled by the level: a closure is a closure.
On Sophia's third line, answer:<control> adds the smile response at the same times, independent of the speech gain.
"""
import json, sys
from pathlib import Path
import numpy as np
CLIP = Path(__file__).resolve().parents[4]; sys.path[:0] = [str(CLIP/'sketches/tools/sets/faces'), str(CLIP/'sketches/tools/sets/cast')]
from response import answer
import diction
from articulation import sounds, envelopes, controls, engage
from dialogue import film
GAIN, LEAD = .435, 6     # .503 is the share of the shapes; on Sophia's own rig .435 opens her mouth as far on average (rig/tools/lips.mjs)
FACES = CLIP/'sketches/assets/clip5/faces'
bank = {line['n']: line for line in json.loads((FACES/'dialogue.json').read_text())}
out = {}
for who, record in film():
    take, line = record.take, bank.get(record.number)
    if line is None: continue
    count, fps = take['count'], take['fps']; frames = count+16; assert frames == len(line['channels']['voice00']), record.number
    sec = (np.arange(frames)-LEAD)/fps+.021; phones = list(sounds(record.phones, record.length)); active, seal = envelopes(sec, phones, record.length)
    live = slice(LEAD, LEAD+count); curves = engage(controls(take['channels']), seal[live])
    purse, edge, tip, unvoiced = diction.envelopes(sec[live], phones, seal[live]); diction.shape_controls(curves, purse, tip, unvoiced)
    at = np.clip(np.arange(frames)-LEAD, 0, count-1); row = {}
    for name, values in curves.items():
        v = np.clip(values, 0, 1)[at]*active*GAIN
        if v.max() > .002: row['voice:'+name] = np.round(v.astype(float), 4).tolist()
    row['lipSeal'] = np.round((seal*active).astype(float), 4).tolist(); row['lipBite'] = np.round((edge[at]*active).astype(float), 4).tolist()
    row['lipRound'] = np.round((purse[at]*active).astype(float), 4).tolist()
    if who == 'sophia' and line['n'] == 3:
        row.update(answer(CLIP/'film/metahuman/work/performance', line))
    out[record.number] = row
(FACES/'rig').mkdir(exist_ok=True); (FACES/'rig/speech.json').write_text(json.dumps(out, separators=(',', ':')))
print(len(out), 'lines', sum(len(r) for r in out.values()), 'curves', round((FACES/'rig/speech.json').stat().st_size/1e6, 2), 'MB')
