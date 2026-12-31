"""Geometric checks for Sophia's form layer, independently of light and hair.

SOPHIA_FORM may name an uninstalled packet. All comparisons use the same
paintings, measurements and camera poses as the browser bench.
"""
import json
import os
from pathlib import Path
import unittest

import numpy as np
from scipy.spatial.distance import pdist

from refine import BASE, head, alar_fit
from head import FACES, Model, posed


def max_and_mean_distance(points, polyline):
    """Distance to segments, including zero-length segments at repeated ids."""
    segments = np.diff(polyline, axis=0)
    offset = points[:, None] - polyline[:-1]
    length2 = np.square(segments).sum(axis=1)
    along = np.einsum('pki,ki->pk', offset, segments) / np.maximum(1.e-12, length2)
    closest = np.clip(along, 0., 1.)[:, :, None] * segments
    distances = np.linalg.norm(closest - offset, axis=-1).min(axis=1)
    return distances.max(), distances.mean()


class SophiaForm(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.folder = Path(os.environ.get('SOPHIA_FORM', FACES))
        cls.person = head('sophia')
        cls.meta = cls.person['meta']
        def position(folder):
            layer = np.fromfile(folder / 'sophia-form.bin', '<f4').reshape(-1, 3)
            return (cls.person['points'] + layer) * 1000
        cls.rest = position(cls.folder)
        cls.previous = position(BASE)
        bench = alar_fit.BENCH
        cls.marks = json.loads((bench / 'marks/sophia.json').read_text())
        settings = json.loads((bench / 'sittings.json').read_text())['sophia']
        cls.height = settings['face_mm']
        sittings = settings['sittings']
        jobs = [('sophia', sittings[v]['camera'], sittings[v]['pose'], cls.folder)
                for v in alar_fit.SITTINGS]
        cls.models = {v: Model('sophia', sittings[v], points=p)
                      for v, p in zip(alar_fit.SITTINGS, posed(jobs))}

    def test_wings_nostrils_and_lip_edges_follow_the_painted_curves(self):
        for view, model in self.models.items():
            for name, trace in self.marks[view]['curves'].items():
                if not name.startswith(('wing', 'nostril', 'lip_')):
                    continue
                curve = name[:-2] if name.startswith('lip_') and name.endswith(('_r', '_l')) else name
                with self.subTest(view=view, curve=name):
                    peak, mean = max_and_mean_distance(np.array(trace), model.curve(curve))
                    self.assertLessEqual(peak, .02 * self.height * model.per_mm)
                    self.assertLessEqual(mean, .01 * self.height * model.per_mm)

    def test_profile_ear_extremes_within_two_percent_of_face_height(self):
        for view, side in [('left', 'l'), ('right', 'r')]:
            with self.subTest(view=view):
                model = self.models[view]
                drawn = self.marks[view]['ear']
                np.testing.assert_allclose(model.ear(side), [drawn[k] for k in ('top', 'lobe', 'rear')],
                                           rtol=0, atol=.02 * self.height * model.per_mm)

    def test_closed_lip_margins_still_meet_around_the_central_dip(self):
        upper, lower = self.rest[self.meta['aperture']]
        gap = upper[:, 1] - lower[:, 1]
        self.assertLess(gap.max(), .1)
        self.assertGreater(gap.min(), -.7)
        # The tubercle is lower than its two neighbours on the painted seam.
        seam = (upper[:, 1] + lower[:, 1]) / 2
        center = len(seam)//2
        self.assertTrue(np.all(seam[[center-1, center+1]] > seam[center]))

    def test_incisors_clear_upper_lip_and_bite_stays_rigid(self):
        teeth = slice(*self.meta['teeth'])
        current = self.rest[teeth]
        offset, count = self.meta['tint']
        tissue = np.fromfile(FACES / 'sophia.bin', '<f4', count, offset=offset).reshape(-1, 4)[teeth]
        incisor = (tissue[:, 0] > .99) & (np.abs(current[:, 0]) < 6) & (current[:, 2] > 92)
        lip = self.rest[self.meta['aperture'][0][3]]
        edge = current[incisor, 1].min()
        self.assertLess(edge, lip[1])
        self.assertLess(lip[1] - edge, 2.)
        # A sample spanning both arches and the tongue, including incisors.
        sample = np.unique(np.r_[np.arange(0, len(current), 31), np.where(incisor)[0]])
        np.testing.assert_allclose(pdist(self.previous[teeth][sample]), pdist(current[sample]),
                                   rtol=0, atol=.001)

    def test_no_skin_triangle_turns_inside_out(self):
        def normals(points):
            a, b, c = points[self.person['parts'][0]].transpose(1, 0, 2)
            return np.cross(b - a, c - a)
        n = normals(self.previous)
        active = np.linalg.norm(n, axis=1) > 1.e-7
        self.assertTrue(np.all(np.einsum('ij,ij->i', n, normals(self.rest))[active] > 0))
