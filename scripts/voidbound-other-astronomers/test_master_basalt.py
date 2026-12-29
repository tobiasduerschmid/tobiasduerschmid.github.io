"""Checks for material seams, geological anchors and light-facing surfaces."""
import unittest

import numpy as np

from master_basalt import stone
from master_columns import Column
from master_geometry import Part, area_vectors, dot, shading, unit
from master_surface import model


def prism(hanging=True, distance=12):
    # A tilted crown with the first joint higher than its lowest corner.
    xz = np.array([[-.6, -.7], [-.6, .7], [.6, .7], [.6, -.7]])
    levels = [3., 2.95, 2.82, 2.8, 2.78, .05, .01 if hanging else -.8]
    rings = np.empty((len(levels), 4, 3))
    rings[:, :, [0, 2]] = xz
    rings[:, :, 1] = np.array(levels)[:, None]
    rings[:2, :, 1] += .84*xz[:, 0]
    light = np.full((*rings.shape[:2], 2), 120, dtype=np.uint8)
    return Column(rings, light, hanging, .07, distance, 37)


def flat_bed():
    x, z = np.meshgrid(np.arange(11), np.arange(9), indexing='ij')
    p = np.column_stack([x.ravel(), np.zeros(x.size), z.ravel()]).astype('f4')*.42
    first = np.arange(x.size).reshape(x.shape)[:-1, :-1].ravel()
    triangles = (first[:, None]+[0, 1, 10, 0, 10, 9]).reshape(-1, 3).astype('i4')
    return Part('sand', triangles, {'position': p, 'normal': shading(p, triangles)})


class TestBasalt(unittest.TestCase):
    def assert_closed(self, faces):
        edges = faces[:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2)
        directed = set(map(tuple, edges))
        self.assertEqual(len(directed), len(edges))
        self.assertEqual(directed, {(b, a) for a, b in directed})

    def test_bevels_and_inclined_joints_form_one_continuous_stone(self):
        for column in [prism(), prism(hanging=False, distance=42)]:
            with self.subTest(distance=column.distance):
                p, light, faces, prefix = stone(column)
                self.assert_closed(faces)
                self.assertEqual(len(light), len(p))
                self.assertEqual(len(np.unique(prefix)), len(prefix))
                self.assertEqual(len(np.unique(faces)), len(p))
                area = area_vectors(p, faces)
                facing = shading(p, faces)[faces].mean(axis=1)
                self.assertTrue((dot(area, facing)>0).all())
                np.testing.assert_allclose(p[prefix[0]], column.rings[0].mean(axis=0))
                if column.hanging:
                    np.testing.assert_allclose(p[prefix[5]], column.rings[-1].mean(axis=0))
                # A real bevel separates the two side vertices sharing each
                # corner by a few centimetres even outside the nearest field.
                n = (1+column.hanging)*5
                side = p[prefix[n:n+8]].reshape(4, 2, 3)
                width = np.linalg.norm(np.roll(side[:, 0], -1, axis=0)-side[:, 1], axis=1)
                self.assertTrue((width > .025).all())

    def test_close_and_distal_grades_have_matching_lid_anchors_and_real_cross_joints(self):
        near, far = prism(distance=12), prism(distance=44)
        p, _, faces, ids = stone(near)
        q, _, distant_faces, remote = stone(far)
        np.testing.assert_array_equal(p[ids[[0, 5]]], q[remote[[0, 5]]])
        self.assertGreater(len(faces), len(distant_faces))
        # Each of the four facets steps in at the first cooling break.
        sides = p[ids[10:]].reshape(len(near.rings), 8, 3)
        radius = np.linalg.norm(sides[:, :, [0, 2]], axis=2)
        self.assertTrue((radius[3] < np.minimum(radius[2], radius[4])-.005).all())

    def test_ripples_hold_the_shore_and_move_only_the_bed_height(self):
        original = flat_bed()
        bed = model('reef-ground', original, {})
        p = bed.positions[:len(original.positions)]
        np.testing.assert_array_equal(p[:, [0, 2]], original.positions[:, [0, 2]])
        heights = p[:, 1].reshape(11, 9)
        self.assertFalse(heights[[0, -1], :].any() or heights[:, [0, -1]].any())
        self.assertGreater(np.ptp(heights), .02)
        self.assertLess(np.max(abs(heights)), .06)
        self.assertTrue((area_vectors(bed.positions, bed.faces)[:, 1]>0).all())
        np.testing.assert_allclose(np.linalg.norm(bed.normals, axis=1), 1, atol=1e-5)

    def test_spalls_join_across_duplicated_boulder_seams(self):
        # A small octahedron with different corner attributes on each face.
        corners = np.vstack([np.eye(3), -np.eye(3)]).astype('f4')
        facets = np.array([[1, 0, 5], [1, 5, 3], [1, 3, 2], [1, 2, 0],
                           [4, 5, 0], [4, 3, 5], [4, 2, 3], [4, 0, 2]])
        p = corners[facets.ravel()]
        life = np.arange(len(p), dtype=np.uint8)[:, None]
        part = Part('boulder-2-0', np.arange(len(p), dtype=np.int32).reshape(-1, 3),
                    dict(position=p, normal=unit(p), life=life), {'life': True})
        worn = model('reef-life', part, {})
        _, ids = np.unique(worn.positions, axis=0, return_inverse=True)
        self.assert_closed(ids[worn.faces])
        np.testing.assert_array_equal(worn.layers['life'][:len(p)], life)
        np.testing.assert_array_equal(worn.positions[p[:, 1].argmin()], p[p[:, 1].argmin()])
        self.assertGreater(np.max(abs(worn.positions[:len(p)]-p)), .002)
