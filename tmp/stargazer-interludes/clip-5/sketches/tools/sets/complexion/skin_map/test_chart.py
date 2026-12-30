"""What the player relies on in the skin map's chart. Run: python3 -B -m unittest discover -s sketches/tools/sets/complexion/skin_map -p 'test_*.py'"""
import sys, unittest
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import Head, rasterize, SKIN_POINTS


class Chart(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.head = Head('sophia')
        cls.a, cls.b, cls.wrong = cls.head.point_uv_sets()

    def test_every_visible_triangle_is_whole_in_one_of_the_two_sets(self):
        # The fragment shader takes the set a triangle is not stretched in; a triangle right in neither would show as a streak.
        pocket = self.head.pockets()
        for corners, uv, hidden in zip(self.head.triangles, self.head.chart, pocket):
            if hidden: continue
            self.assertTrue(any(np.abs(s[corners] - uv).max() < 1e-5 for s in (self.a, self.b)))

    def test_points_off_the_cuts_have_one_place(self):
        differs = np.abs(self.a - self.b).max(1) > 1e-6
        self.assertLess(differs.sum(), 400)          # the cuts: back of the head, lip line, lid lines
        self.assertGreater(differs.sum(), 300)

    def test_the_two_halves_of_the_chart_mirror_each_other(self):
        # The bake makes tone equal on both halves and joins the cut at the back by flipping the map left to right.
        owner, _ = rasterize(self.head.chart, 256)
        covered = owner >= 0
        self.assertGreater((covered == covered[:, ::-1]).mean(), .995)

    def test_pockets_are_small_and_in_the_upper_corners(self):
        pocket = self.head.pockets()
        centre = self.head.chart[pocket].mean(1)
        self.assertLess(pocket.mean(), .12)
        self.assertTrue(((centre[:, 1] > .86) & ((centre[:, 0] < .12) | (centre[:, 0] > .88))).all())


if __name__ == '__main__':
    unittest.main()
