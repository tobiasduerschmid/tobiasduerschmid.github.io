"""Boundaries between permanent skin pigment, lighting and relief."""
import unittest

import numpy as np

from dermal_weave import on_surface
from pigment_layers import portrait_signal


class RegisteredPigment(unittest.TestCase):
    def test_uniform_light_and_uniform_shadow_are_not_skin_marks(self):
        for brightness in (.24, .85):
            rgb = np.full((128, 128, 3), brightness, dtype='f4')
            spots, blush, _ = portrait_signal(rgb, 6.).transpose(2, 0, 1)
            self.assertLess(np.max(abs(blush)), .001)
            self.assertLess(np.max(spots), .001)

    def test_a_warm_point_registers_but_strands_and_glints_do_not(self):
        rgb = np.full((180, 180, 3), [.72, .5, .4], dtype='f4')
        pigment = [.56, .31, .24]
        rgb[40:43, 80:83] = pigment
        rgb[90:93, 40:140] = pigment
        rgb[140:143, 80:83] = [1., 1., 1.]
        spots = portrait_signal(rgb, 6.)[..., 0]
        self.assertGreater(spots[41, 81], .1)
        self.assertLess(np.max(spots[89:94]), .002)
        self.assertLess(np.max(spots[139:144]), .002)


class SurfaceRelief(unittest.TestCase):
    def setUp(self):
        self.field = np.full((80, 64, 4), 128, np.uint8)
        self.field[..., 3] = 213

    def test_a_flat_skin_patch_does_not_gain_relief(self):
        flat = np.full(self.field.shape[:2], -.01, dtype='f4')
        np.testing.assert_array_equal(on_surface(self.field, flat), self.field)

    def test_ridge_slopes_follow_the_upward_texture_axis_and_preserve_coverage(self):
        row, column = np.indices(self.field.shape[:2], dtype='f4')
        crease = ((column-31)**2 + (row-38)**2)*.00005
        red, green, depth, alpha = on_surface(self.field, crease).transpose(2, 0, 1)
        self.assertGreater(red[38, 19], red[38, 43])
        self.assertLess(green[26, 31], green[50, 31])
        self.assertLess(depth[38, 31], 128)
        np.testing.assert_array_equal(alpha, self.field[..., 3])
