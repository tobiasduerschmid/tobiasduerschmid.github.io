"""Moves a groom from the head it was made on to another head with the same points (any MetaHuman head: same topology, same point order).

    uv run --with scipy --with numpy python groom_fit.py groom.npz source_head.npy target_head.npy out.npz

source_head, target_head: (n, 3) float arrays in the SAME space and unit as the groom's points (Unreal centimetres: x = left, y = forward, z = up)
and in the same point order as each other. The space around the heads is warped smoothly (thin-plate spline through 2000 well-spread
head points, sampled on a 1 cm grid), so roots stay on the skin and the shape of the hairdo follows the skull, as Unreal's groom binding does.
In Python:  from groom_fit import Warp;  warp = Warp(source_head, target_head);  moved = warp(points)   (one Warp serves every groom of that pair of heads)"""
import sys
import numpy as np
def spread(points, count, seed=0):
    """Farthest-point sample: indices of `count` points that cover the cloud evenly."""
    chosen = [seed]; d = np.linalg.norm(points - points[seed], axis=1)
    for _ in range(count - 1):
        i = int(d.argmax()); chosen.append(i); d = np.minimum(d, np.linalg.norm(points - points[i], axis=1))
    return np.array(chosen)
class Warp:
    """Smooth map of space that carries source_head onto target_head (thin-plate spline through `controls` well-spread head points),
    sampled once on a grid of `step` cm so that millions of strand points cost a table look-up."""
    def __init__(self, source_head, target_head, low=(-40, -40, 80), high=(40, 45, 185), step=1.0, controls=2000):
        from scipy.interpolate import RBFInterpolator
        source_head = np.asarray(source_head, np.float64); target_head = np.asarray(target_head, np.float64)
        pick = spread(source_head, min(controls, len(source_head)))
        rbf = RBFInterpolator(source_head[pick], target_head[pick] - source_head[pick], kernel='thin_plate_spline')
        self.low, self.step = np.asarray(low, np.float64), step
        axes = [np.arange(l, h + step, step) for l, h in zip(low, high)]
        self.shape = tuple(len(a) for a in axes)
        nodes = np.stack(np.meshgrid(*axes, indexing='ij'), -1).reshape(-1, 3)
        self.table = np.concatenate([rbf(nodes[a: a + 20000]) for a in range(0, len(nodes), 20000)]).reshape(*self.shape, 3).astype(np.float32)
    def __call__(self, points):
        g = (np.asarray(points, np.float64) - self.low) / self.step
        g = np.clip(g, 0, np.array(self.shape) - 1.001)
        i = g.astype(np.int64); f = (g - i).astype(np.float32)
        out = np.zeros((len(g), 3), np.float32)
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                    out += w[:, None] * self.table[i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz]
        return np.asarray(points, np.float32) + out
def fit(points, source_head, target_head, **options):
    return Warp(source_head, target_head, **options)(points)
if __name__ == '__main__':
    groom = dict(np.load(sys.argv[1])); src, dst = np.load(sys.argv[2]), np.load(sys.argv[3])
    groom['position'] = fit(groom['position'], src, dst)
    np.savez_compressed(sys.argv[4], **groom)
