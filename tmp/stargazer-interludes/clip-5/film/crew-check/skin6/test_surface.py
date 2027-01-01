"""Regressions for the material boundaries on Sophia's moving mesh."""
import json
import unittest

import numpy as np

from face_chart import FACES, regions
from recess import oral_region, nasal_region
from visibility import obscurance


class FilmSeparation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.head = json.loads((FACES / "sophia.json").read_text())
        uv = np.fromfile(FACES / "sophia-skin.bin", "<f4").reshape(-1, 4)
        cls.chart = uv[:, :2] * [1., -1.] + [0., 1.]
        cls.masks = regions()

    def samples(self, ids):
        n = self.masks[0].shape[0]
        x, y = (self.chart[ids]*n).astype(int).T
        return np.array([plane[y, x] for plane in self.masks])

    def test_skin_oil_stays_out_of_parted_lips_and_both_corners(self):
        ring = self.head["rings"][2]
        for row in self.head["aperture"] + [[ring[0], ring[len(ring)//2]]]:
            with self.subTest(vertices=row):
                self.assertLess(self.samples(row).max(), .01)

    def test_the_tip_and_the_two_cheeks_have_separate_responses(self):
        tip, right, left = 17088, 19578, 22591
        nasal, cheek, _, _ = self.samples([tip, right, left])
        self.assertGreater(nasal[0], .8)
        self.assertLess(cheek[0], .05)
        self.assertLess(max(nasal[1:]), .05)
        self.assertGreater(min(cheek[1:]), .7)

    def test_rest_occlusion_leaves_the_moving_central_roll_free(self):
        offset, count = self.head["position"]
        base = np.fromfile(FACES / "sophia.bin", "<f4", count, offset=offset)
        shape = np.fromfile(FACES / "sophia-form.bin", "<f4")
        points = (base+shape).reshape(-1, 3)*1000.
        ring = self.head["rings"][2]
        corner = oral_region(points, ring[0])
        self.assertLess((corner*nasal_region(points)).max(), .001)
        for row in self.head["aperture"]:
            self.assertEqual(corner[row[3]], 0.)
        self.assertGreater(min(corner[ring[0]], corner[ring[len(ring)//2]]), .75)


class TissueShadow(unittest.TestCase):
    def blocked(self, separation):
        # A tiny receiving site facing a square sheet of tissue.
        points = np.array([[0, 0, 0], [-8, -8, separation], [8, -8, separation],
                           [8, 8, separation], [-8, 8, separation]], dtype=float)
        sheet = np.array([[1, 2, 3], [1, 3, 4]])
        normals = np.zeros_like(points)
        normals[0, 2] = 1.
        return obscurance(points, sheet, normals, np.array([0]), radius=17.)[0]

    def test_shadow_diminishes_as_a_fold_opens(self):
        narrow, open_ = self.blocked(1.), self.blocked(8.)
        self.assertGreater(narrow, .9)
        self.assertTrue(.2 < open_ < .7)
        self.assertEqual(self.blocked(18.), 0.)
        self.assertEqual(self.blocked(-2.), 0.)


if __name__ == "__main__":
    unittest.main()
