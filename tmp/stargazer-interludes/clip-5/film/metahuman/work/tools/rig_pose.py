"""Points of a MetaHuman head out of rig_export's plain arrays: shape deltas, then joints (linear blend). Epic's order of operations as in AnimNode_RigLogic.cpp (UpdateJoints).
A joint in its parent = translation (rest + change), rotation rest × change, scale (rest + change). DNA space, cm. Rest rotation: matrix Rz·Ry·Rx of the degrees in joints.rotation."""
import json
from pathlib import Path
import numpy as np
def quat(q):
    x, y, z, w = np.moveaxis(np.asarray(q, float), -1, 0); m = np.empty(x.shape + (3, 3)); m[..., 0, 0] = 1 - 2*(y*y + z*z); m[..., 0, 1] = 2*(x*y - z*w); m[..., 0, 2] = 2*(x*z + y*w); m[..., 1, 0] = 2*(x*y + z*w); m[..., 1, 1] = 1 - 2*(x*x + z*z); m[..., 1, 2] = 2*(y*z - x*w); m[..., 2, 0] = 2*(x*z - y*w); m[..., 2, 1] = 2*(y*z + x*w); m[..., 2, 2] = 1 - 2*(x*x + y*y); return m
def euler(d):
    a, b, c = np.moveaxis(np.radians(np.asarray(d, float)), -1, 0); X, Y, Z = [np.zeros(a.shape + (3, 3)) for _ in range(3)]
    for M, t, i, j in ((X, a, 1, 2), (Y, b, 2, 0), (Z, c, 0, 1)): k = 3 - i - j; M[..., k, k] = 1; M[..., i, i] = M[..., j, j] = np.cos(t); M[..., i, j] = -np.sin(t); M[..., j, i] = np.sin(t)
    return Z@Y@X
class Head:
    def __init__(self, folder):
        d = Path(folder); self.r = json.loads((d/'rig.json').read_text()); self.a = lambda k: np.fromfile(d/f"{k}.{self.r['arrays'][k]['type']}", self.r['arrays'][k]['type']).reshape(self.r['arrays'][k]['shape'])
        a = self.a; self.parent = a('joints.parent').astype(int); self.t = a('joints.translation').astype(float); self.R = euler(a('joints.rotation')); J = len(self.t)
        self.order = []; done = set()
        while len(self.order) < J:
            for j in range(J):
                if j not in done and (self.parent[j] == j or self.parent[j] in done): self.order.append(j); done.add(j)
        self.bind = self.world(np.zeros((J, 3)), np.broadcast_to(np.eye(3), (J, 3, 3)), np.zeros((J, 3))); self.inv = np.linalg.inv(self.bind)
        self.parts = []; at = 0
        for m in self.r['mesh']:
            n = m['name'] + '.'; p = a(n + 'position').astype(float); s = a(n + 'skin_at').astype(int); part = dict(name=m['name'], at=at, p=p, skin_at=s, joint=a(n + 'skin_joint').astype(int), weight=a(n + 'skin_weight').astype(float)); part['point'] = np.repeat(np.arange(len(p)), np.diff(s)); at += len(p)
            if m['targets']: part.update(channel=a(n + 'target_channel').astype(int), ta=a(n + 'target_at').astype(int), tp=a(n + 'target_point').astype(int), td=a(n + 'target_delta').astype(float))
            self.parts.append(part)
        self.points = at
    def world(self, dt, dR, ds):
        J = len(self.t); M = np.zeros((J, 4, 4)); M[:, 3, 3] = 1; M[:, :3, :3] = self.R@dR*(1 + ds)[:, None, :]; M[:, :3, 3] = self.t + dt
        for j in self.order:
            if self.parent[j] != j: M[j] = M[self.parent[j]]@M[j]
        return M
    def pose(self, joints, blend):
        """joints: 870 × 10 (translation, quaternion, scale changes), blend: 782 weights -> all points (cm) and the joints' world matrices."""
        j = np.asarray(joints, float).reshape(-1, 10); q = j[:, 3:7].copy(); W = self.world(j[:, :3], quat(q), j[:, 7:]); S = W@self.inv; out = np.empty((self.points, 3))
        for p in self.parts:
            x = p['p']
            if 'ta' in p:
                x = x.copy(); w = np.asarray(blend, float)[p['channel']]
                for k in np.flatnonzero(w): a, b = p['ta'][k:k + 2]; x[p['tp'][a:b]] += w[k]*p['td'][a:b]
            h = np.c_[x, np.ones(len(x))][p['point']]; v = np.einsum('nij,nj->ni', S[p['joint'], :3], h)*p['weight'][:, None]; out[p['at']:p['at'] + len(x)] = np.add.reduceat(v, p['skin_at'][:-1])
        return out, W
