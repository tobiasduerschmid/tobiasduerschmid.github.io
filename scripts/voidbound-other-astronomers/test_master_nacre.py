"""The ancient houses must stay closed and their four entrances must read at every grade."""
import unittest

import numpy as np

from master_geometry import Part, area_vectors, dot
from master_surface import model


class TestNacre(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # The city places these procedural shells by name and local origin.
        cls.houses = [model('reef-city', Part(name, None, {}), {})
                      for name in ('old-0', 'old-1', 'old-2')]

    def test_one_watertight_outward_facing_surface_including_the_turned_rims(self):
        for house in self.houses:
            with self.subTest(house=house.name):
                p, faces = house.positions, house.faces
                self.assertEqual(len(np.unique(p, axis=0)), len(p))
                a, b = faces[:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2).astype('i8').T
                forward = a*len(p)+b
                self.assertEqual(len(np.unique(forward)), len(forward))
                np.testing.assert_array_equal(np.sort(forward), np.sort(b*len(p)+a))
                self.assertEqual(len(p)-len(a)//2+len(faces), 2)
                area = area_vectors(p, faces)
                self.assertTrue((dot(area, house.normals[faces].mean(axis=1)) > 0).all())
                np.testing.assert_allclose(np.linalg.norm(house.normals, axis=1), 1., atol=1e-6)
                np.testing.assert_allclose([p[:, 1].min(), p[:, 1].max()], [-1., 3.4])

    def test_each_original_doorway_has_a_complete_bevel_and_a_recessed_room(self):
        for house in self.houses:
            x, y, z = house.positions.T
            kind, window = house.layers['skin'][:, :2].T
            for angle, height in ((.3, .848), (2.2, 1.288), (3.6, .672), (5.1, 1.552)):
                with self.subTest(house=house.name, angle=angle):
                    across = x*np.cos(angle)-z*np.sin(angle)
                    depth = x*np.sin(angle)+z*np.cos(angle)
                    distance = np.hypot(across, y-height)
                    facing = (depth > 0) & (distance < 1.)
                    opening = facing & (kind == 191)
                    lip = facing & (kind == 159) & (window == 0)
                    self.assertLess(distance[opening].min(), .02)
                    self.assertTrue(.4 < distance[opening].max() < .75)
                    center = depth[opening & (distance < .02)].mean()
                    self.assertGreater(depth[lip].mean()-center, .35)
                    turns = np.arctan2(y[lip]-height, across[lip])
                    bins, _ = np.histogram(turns, bins=24, range=(-np.pi, np.pi))
                    self.assertTrue((bins > 0).all())


if __name__ == '__main__':
    unittest.main()
