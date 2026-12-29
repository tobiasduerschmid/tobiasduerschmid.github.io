"""Squeezes meshes for js/ship-file.mjs. Every number is stored as its difference from the one before it, column by column, because neighbours are alike and then nearly everything is small.
Of larger numbers all low bytes come first, then all high ones. An index is stored as its distance from the next corner that nobody has used yet, so 0 is a new corner."""
import gzip
import json
from pathlib import Path

import numpy as np

MODELS = Path(__file__).resolve().parents[2]/'assets/models'


class Squeezed:
    def __init__(self): self.blocks, self.meshes = [], []

    def _keep(self, a, kind):
        steps = np.diff(np.round(a).astype(np.int64).reshape(len(a), -1), axis=0, prepend=0).astype(kind).T.copy(); self.blocks.append(steps.tobytes() if kind == 'u1' else steps.view('u1').reshape(-1, 2).T.tobytes())

    def mesh(self, places, normals, flat, bytes_, triangles, **about):
        """FLAT lies between 0 and 1. BYTES_ is a list of further columns between 0 and 1, four at a time. Corners are put in the order in which the triangles need them."""
        used, first, index = np.unique(triangles.ravel(), return_index=True, return_inverse=True); order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); used, index = used[order], rank[index.ravel()]
        p = places[used]; middle = .5*(p.min(0)+p.max(0)); half = float(np.abs(p-middle).max()); self._keep((p-middle)/half*32767, '<u2'); self._keep(normals[used]*127, 'u1'); self._keep(flat[used]*65535, '<u2')
        for a in bytes_: self._keep(np.clip(a[used], 0, 1)*255, 'u1')
        fresh = np.concatenate([[0], np.maximum.accumulate(index)[:-1]+1]); back = fresh-index; assert back.max() < 65536; self.blocks.append(back.astype('<u2').view('u1').reshape(-1, 2).T.tobytes())
        self.meshes.append(dict(**about, middle=middle.round(4).tolist(), half=round(half, 5), corners=len(used), indices=len(index)))

    def write(self, name, **about):
        MODELS.mkdir(parents=True, exist_ok=True); (MODELS/f'{name}.bin').write_bytes(gzip.compress(b''.join(self.blocks), 9)); (MODELS/f'{name}.json').write_text(json.dumps(dict(**about, meshes=self.meshes))+'\n')
        count = lambda some: sum(m['indices'] for m in some)//3; print(f"{name}: {(MODELS/f'{name}.bin').stat().st_size/1e6:.2f} MB, {count(self.meshes)} triangles, {count(m for m in self.meshes if m.get('small'))} of them small, {len(self.meshes)} meshes", flush=True)
