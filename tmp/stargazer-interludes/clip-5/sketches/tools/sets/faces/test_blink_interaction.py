"""Local numerical checks for contact around a fitted eyelid."""
import unittest

import numpy as np

from blink_interaction import corrections


class WetBorderTests(unittest.TestCase):
    def setUp(self):
        # One strip of eyelid and a separate patch of nearby skin.
        # Both have points arbitrarily close to the wet border in 3D.
        self.strip = np.array([[x, y, 0.] for x in [0., 1., 3., 5., 9.]
                               for y in [0., 1.]])
        other = np.array([[0., 0., .01], [0., 1., .01], [1., 0., .01]])
        self.points = np.vstack([self.strip, other]) / 1000.
        self.triangles = np.array([[i, i+1, i+2] for i in range(8)]
                                  + [[10, 11, 12]])
        self.rings = [[0], [1]]
        self.lift = np.tile([-.0007, .002, .0003], (len(self.points), 1))

    def make_shapes(self, **controls):
        return corrections(self.points, self.triangles, self.rings, controls)

    def test_acting_cannot_open_the_wet_seam_at_full_closure(self):
        right = self.lift * np.array([-1., .75, 1.])
        shapes = self.make_shapes(cheekL=self.lift, cheekR=right)
        for side, delta in [('L', self.lift), ('R', right)]:
            with self.subTest(side=side):
                corrected = delta + shapes['blink.cheek'+side]
                np.testing.assert_allclose(corrected[:2], 0., atol=1.e-9)
                partial = delta + .5*shapes['blink.cheek'+side]
                np.testing.assert_allclose(partial[:2], .5*delta[:2], atol=1.e-9)

    def test_taper_follows_the_skin_and_leaves_the_cheek_alone(self):
        shape = self.make_shapes(cheekR=self.lift)['blink.cheekR']
        for row in [0, 1]:
            with self.subTest(row=row):
                amount = np.linalg.norm(shape[row:10:2], axis=1)
                self.assertGreater(amount[1], amount[2])
                self.assertGreater(amount[2], amount[3])
                self.assertGreater(amount[3], 0.)
                self.assertEqual(amount[4], 0.)
        np.testing.assert_array_equal(shape[10:], 0.)

    def test_speech_and_irrelevant_muscles_are_excluded(self):
        far = np.zeros_like(self.lift)
        far[-1] = [.01, 0., 0.]
        self.assertEqual(self.make_shapes(voice23=self.lift, liftL=far), {})
        self.assertEqual(self.make_shapes(), {})


if __name__ == '__main__':
    unittest.main()
