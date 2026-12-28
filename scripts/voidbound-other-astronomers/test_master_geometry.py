"""Run with python3 -m unittest discover -s scripts/voidbound-other-astronomers."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import unittest

import numpy as np

from master_files import publish
from master_geometry import Part, area_vectors, subdivide, unpack


def chart(points, faces, **layers):
    count = len(points)
    attributes = {
        'position': np.asarray(points, dtype='f4'),
        'normal': np.tile(np.array([0, 0, 1], 'f4'), (count, 1)),
        **layers,
    }
    return Part('chart', np.array(faces, 'i4'), attributes,
                {name: name in ('held', 'uv') for name in attributes}, (3, len(faces)*3))


class TestMasterGeometry(unittest.TestCase):
    def test_a_smooth_edge_bends_once_and_both_grades_use_the_same_midpoint(self):
        control = chart([[-1, 0, 0], [1, 0, 0], [0, 1, 0], [0, -1, 0]],
                        [[0, 1, 2], [1, 0, 3]])
        control.normals[:2] = [[-.6, 0, .8], [.6, 0, .8]]
        result = subdivide(control)
        np.testing.assert_array_equal(result.positions[:4], control.positions)
        self.assertEqual(result.grades, (12, 24))
        first = set(result.faces[:4].ravel())
        second = set(result.faces[4:].ravel())
        midpoints = list((first & second) - {0, 1})
        self.assertEqual(len(midpoints), 1)
        x, y, z = result.positions[midpoints[0]]
        self.assertAlmostEqual(x, 0)
        self.assertAlmostEqual(y, 0)
        self.assertGreater(z, 0)
        self.assertTrue((area_vectors(result.positions, result.faces)[:, 2] > 0).all())

    def test_uv_seams_remain_closed_even_with_independent_normals_and_material_ids(self):
        control = chart([[-1, 0, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0], [1, 0, 0], [0, -1, 0]],
                        [[0, 1, 2], [4, 3, 5]],
                        uv=np.array([[0, 0], [254, 0], [0, 1], [0, 100], [254, 100], [0, 101]], 'u2'),
                        surface=np.array([[1]]*3+[[5]]*3, 'u1'))
        control.normals[:2] = [[-.6, 0, .8], [.6, 0, .8]]
        result = subdivide(control)
        shared = np.flatnonzero((result.positions == 0).all(axis=1))
        self.assertEqual(len(shared), 2)
        self.assertEqual(set(map(tuple, result.layers['uv'][shared])), {(127, 0), (127, 100)})
        self.assertEqual(set(result.layers['surface'][shared, 0]), {1, 5})

    def test_joint_weights_follow_bone_ids_even_when_the_order_of_the_influences_changes(self):
        control = chart([[0, 0, 0], [2, 0, 0], [0, 1, 0]], [[0, 1, 2]],
                        bones=np.array([[7, 2, 4, 6], [4, 7, 5, 9], [1, 0, 0, 0]], 'u1'),
                        held=np.array([[120, 80, 50, 5], [120, 80, 50, 5], [255, 0, 0, 0]], 'u1'))
        result = subdivide(control)
        at = np.flatnonzero((result.positions == [1, 0, 0]).all(axis=1)).item()
        weights = dict(zip(result.layers['bones'][at], result.layers['held'][at]))
        self.assertEqual(set(weights), {7, 2, 4, 5})
        for bone, relative in [(7, 200), (4, 170), (2, 80), (5, 50)]:
            self.assertAlmostEqual(int(weights[bone]), 255*relative/500, delta=1)
        self.assertTrue((result.layers['held'].sum(axis=1) == 255).all())

    def test_unrepresentable_midpoints_do_not_leave_zero_area_facets_or_invalid_grades(self):
        high = np.nextafter(np.float32(1.), np.float32(2.))
        control = chart([[1, 1, 0], [high, 1, 0], [1, high, 0],
                         [0, 0, 0], [0, 2, 0], [-1, 0, 0]], [[0, 1, 2], [3, 4, 5]])
        result = subdivide(control)
        self.assertTrue((area_vectors(result.positions, result.faces)[:, 2] > 0).all())
        self.assertEqual(result.grades, (3, 15))

    def test_archive_preserves_grade_ranges_normals_alignment_and_empty_metadata(self):
        control = chart([[0, 0, 0], [1, 0, 0], [0, 1, 0]], [[0, 1, 2]])
        sampled = control.with_access(np.array([[20], [140], [255]], 'u1'))
        with TemporaryDirectory() as work:
            root = Path(work)
            publish(root, 'sample', {}, [sampled])
            archive = json.loads((root/'models/sample.json').read_text())
            self.assertEqual(archive['source'], {})
            mesh, = archive['meshes']
            self.assertEqual(mesh['index']['offset'] % 4, 0)
            self.assertTrue(mesh['attributes']['skyAccess']['normalized'])
            restored = unpack(mesh, (root/'models/sample.bin').read_bytes())
            self.assertEqual(restored.grades, control.grades)
            np.testing.assert_array_equal(restored.faces, control.faces)
            for key, values in sampled.layers.items():
                np.testing.assert_array_equal(restored.layers[key], values)
