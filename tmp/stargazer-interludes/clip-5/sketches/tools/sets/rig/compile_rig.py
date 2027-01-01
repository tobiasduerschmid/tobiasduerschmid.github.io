#!/usr/bin/env python3
"""Turns the plain arrays of dna_dump into the packet the browser loads for one person's own face rig.

  python3 compile_rig.py sophia            (after: film/crew-check/rig/bin/dna_dump <head.dna> film/crew-check/rig/dump/sophia)

Writes sketches/assets/clip5/faces/rig/<key>.json (names, counts, where each array lies) and <key>.bin.
Nothing is left out or fitted. The only change of a number: blend shape offsets are whole numbers of 1/32767 of that
shape's largest offset (at most .3 thousandths of a millimetre); everything else is Epic's 32-bit value.
Points: the nine meshes of the highest level of detail one after the other, as in faces/<key>.bin.  Centimetres, DNA space.
"""
import json, sys
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve(); CLIP = HERE.parents[4]
MESHES = 9

def compile_rig(key):
    src = CLIP/'film/crew-check/rig/dump'/key; out = CLIP/'sketches/assets/clip5/faces/rig'; out.mkdir(parents=True, exist_ok=True)
    dna = json.loads((src/'dna.json').read_text())
    a = lambda name: np.fromfile(src/(name+'.bin'), dna['array'][name][0])
    counts, raw = dna['counts'], len(dna['raw'])
    assert counts['networks'] == counts['twists'] == counts['swings'] == 0 and counts['rbfSolvers'] <= 1
    assert not a('joint.represent').any() and counts['rotationUnit'] == 0
    block = {}
    # Control board to raw controls, and animated maps: Epic's conditional tables as they are.
    for t in ('gui', 'map'):
        block[t+'.link'] = np.column_stack([a(t+'.in'), a(t+'.out')]).astype('<u2')
        block[t+'.range'] = np.column_stack([a(t+'.'+k) for k in ('from', 'to', 'slope', 'cut')]).astype('<f4')
    # Products of controls: one row of factors per output, weights multiplied.
    block['psd.link'] = np.column_stack([a('psd.row'), a('psd.col')]).astype('<u2'); block['psd.value'] = a('psd.value')
    if counts['rbfSolvers']:
        kind = a('rbf.kind'); assert tuple(kind[:5]) == (1, 1, 0, 0, 1), kind      # interpolative, quaternion distance, normalize above one, Gaussian, given radius
        block['rbf.in'], block['rbf.target'], block['rbf.scale'], block['rbf.weight'], block['rbf.out'], block['rbf.kind'] = a('rbf.in'), a('rbf.target'), a('rbf.scale'), a('rbf.weight'), a('rbf.out'), kind
        n = a('rbf.count').reshape(-1, 2); assert not n[:, 1].any(); block['rbf.count'] = n[:, 0].astype('<u2')
    # Joint tables, turned to one list per input: which of the 9 numbers of which joint it moves, and by how much.
    p = q = r = 0; rows, cols, vals = [], [], []
    for lod0, ni, no, nv in a('group.head').reshape(-1, 4):
        i, o, v = a('group.in')[p:p+ni], a('group.out')[q:q+no], a('group.value')[r:r+nv].reshape(no, ni) if nv else np.zeros((0, 0), 'f4')
        p += ni; q += no; r += nv
        if not nv: continue
        assert lod0 == no
        y, x = np.nonzero(v); rows.append(o[y]); cols.append(i[x]); vals.append(v[y, x])
    rows, cols, vals = map(np.concatenate, (rows, cols, vals)); order = np.lexsort((rows, cols))
    inputs = raw+counts['psd']+18*bool(counts['rbfSolvers']); assert max(cols.max(), a('shape.in').max()) < inputs
    block['joint.start'] = np.searchsorted(cols[order], np.arange(inputs+1)).astype('<u4'); block['joint.attr'] = rows[order].astype('<u2'); block['joint.value'] = vals[order].astype('<f4')
    block['joint.parent'], block['joint.t'], block['joint.r'] = a('joint.parent'), a('joint.t'), a('joint.r')
    assert (a('shape.out') == np.arange(len(dna['shape']))).all(); block['shape.in'] = a('shape.in')
    first, spans, position = 0, [], []; at, delta = [[] for _ in dna['shape']], [[] for _ in dna['shape']]; sc, sj, sw = [], [], []
    for m in range(MESHES):
        name = f'mesh{m}.'; pos = a(name+'position').reshape(-1, 3); position.append(pos); spans.append([first, len(pos)])
        sc.append(a(name+'skin.count')); sj.append(a(name+'skin.joint')); sw.append(a(name+'skin.weight')); k = 0
        ids, moves = a(name+'shape.at'), a(name+'shape.delta').reshape(-1, 3)
        for ch, n in zip(a(name+'shape.channel'), a(name+'shape.count')): at[ch].append(ids[k:k+n]+first); delta[ch].append(moves[k:k+n]); k += n
        first += len(pos)
    block['position'] = np.concatenate(position); block['skin.start'] = np.r_[0, np.cumsum(np.concatenate(sc))].astype('<u4')
    block['skin.joint'], block['skin.weight'] = np.concatenate(sj), np.concatenate(sw)
    join = lambda parts, empty: np.concatenate(parts) if parts else empty
    at = [join(v, np.zeros(0, 'u4')) for v in at]; delta = [join(v, np.zeros((0, 3), 'f4')) for v in delta]
    scale = np.array([abs(d).max()/32767 if len(d) else 0 for d in delta]); assert first < 65536
    block['shape.start'] = np.r_[0, np.cumsum([len(v) for v in at])].astype('<u4'); block['shape.scale'] = scale.astype('<f4')
    block['shape.at'] = np.concatenate(at).astype('<u2'); block['shape.delta'] = np.concatenate([np.rint(d/s) if len(d) else d for d, s in zip(delta, scale)]).astype('<i2')
    # The small parts nobody drew so far (tear line, shell over the globe, corner of the eye, lash cards, saliva): their faces as triangles over corners of their own (point, u, v).
    parts = {}
    for m in (2, 5, 6, 7, 8):
        name = f'mesh{m}.'; f, t, uv = a(name+'faces'), a(name+'facesUv'), a(name+'uv').reshape(-1, 2); corner, tri, k, c = {}, [], 0, 0
        while k < len(f):
            n = f[k]; ids = [corner.setdefault((int(f[k+1+j]), int(t[c+j])), len(corner)) for j in range(n)]; tri += [i for j in range(1, n-1) for i in (ids[0], ids[j], ids[j+1])]; k += n+1; c += n
        part = dna['mesh'][m].replace('_lod0_mesh', ''); parts[part] = m; keys = np.array(list(corner))
        block[f'part.{part}.point'] = (keys[:, 0]+spans[m][0]).astype('<u2'); block[f'part.{part}.uv'] = uv[keys[:, 1]].astype('<f4'); block[f'part.{part}.index'] = np.array(tri, '<u2')
    where, body = {}, bytearray()
    for name, v in block.items():
        body += b'\0'*(-len(body) % 8); v = np.ascontiguousarray(v)
        where[name] = [v.dtype.str[1:], len(body), v.size]; body += v.tobytes()
    strip = lambda n: n.removeprefix('CTRL_expressions.').removeprefix('CTRL_')
    meta = dict(about='Own MetaHuman face rig, from Epic\'s DNA file (tools/sets/rig/compile_rig.py). Epic content.', key=key, points=first, meshes=dict(zip(dna['mesh'], spans)), inputs=int(inputs),
        controls=[strip(n) for n in dna['raw']], board=[strip(n) for n in dna['gui']], joints=dna['joint'], shapes=dna['shape'], maps=dna['map'], parts=list(parts), block=where)
    (out/(key+'.json')).write_text(json.dumps(meta, separators=(',', ':'))); (out/(key+'.bin')).write_bytes(body)
    (out/'people.json').write_text(json.dumps(sorted(f.stem for f in out.glob('*.json') if f.stem in ('sophia', 'mara', 'malik', 'captain'))))
    print(key, first, 'points', f'{len(body)/1e6:.1f} MB', {k: f'{v.nbytes/1e6:.2f}' for k, v in block.items() if v.nbytes > 5e5}, 'shape step, largest, um', round(float(scale.max()*1e4), 3))

for k in sys.argv[1:] or ['sophia']: compile_rig(k)
