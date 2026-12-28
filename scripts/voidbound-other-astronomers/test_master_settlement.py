"""Sunlit and sheltered samples on the same strip of sand."""
import unittest

import numpy as np

from master_geometry import Part
from master_settlement import posed_tree, settle


class TestContact(unittest.TestCase):
    def test_light_is_blocked_only_where_the_posed_foundation_meets_the_floor(self):
        # A flat overhang lies at arm's length from the asset origin. The film
        # turns it 90 degrees, doubles its width, then places it in the city.
        canopy = Part('eave', np.array([[0, 1, 2], [2, 1, 3]]),
                      {'position': np.array([[x, .1, z] for x in (2., 3.) for z in (-.5, .5)])})
        transform = [0, 0, -2, 0, 0, 1, 0, 0, 2, 0, 0, 0, 10, 0, 20, 1]
        blockers = posed_tree([(canopy, [transform])])
        light = np.tile([160, 220, 255, 110], (4, 1)).astype(np.uint8)
        sand = Part('sand', None, {
            'position': np.array([[10, 0, 15], [11, 0, 15], [10, 0, 20], [2.5, 0, 0]]),
            'normal': np.tile([0., 1., 0.], (4, 1)), 'light': light.copy(),
        })
        settled = settle(sand, blockers, samples=64).layers['light']
        self.assertTrue(np.all(settled[0, :2] < .23*light[0, :2]))
        self.assertTrue(np.all(settled[1, :2] > .38*light[1, :2]))
        self.assertTrue(np.all(settled[1, :2] < .78*light[1, :2]))
        np.testing.assert_array_equal(settled[2:], light[2:])
        np.testing.assert_array_equal(settled[:, 2:], light[:, 2:])
        np.testing.assert_array_equal(sand.layers['light'], light)
