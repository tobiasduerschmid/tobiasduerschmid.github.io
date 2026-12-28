"""Behaviour of topology-preserving edits, independent of Blender's user interface."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import numpy as np

from export_sculpt import check_paths, options
from master_files import publish
from master_geometry import Part, read_part
from master_sculpt import edited_part


def pair():
    """Two triangles in separate islands with custom normals and UVs."""
    layers = {
        'position': np.array([[0, 0, 0], [1, 0, 0], [0, 1, 0],
                              [2, 0, 0], [3, 0, 0], [2, 1, 0]], 'f4'),
        'normal': np.tile(np.array([.6, 0., .8], 'f4'), (6, 1)),
        'uv': np.arange(12, dtype='u2').reshape(6, 2),
    }
    flags = dict(position=False, normal=False, uv=True)
    return Part('islands', np.arange(6, dtype='i4').reshape(2, 3), layers, flags, (3, 6))


class TestSculpt(unittest.TestCase):
    def test_turning_one_face_preserves_the_original_shading_tilt_and_unedited_island(self):
        control = pair()
        points = control.positions.copy()
        points[2] = [0, 0, 1]
        result = edited_part(control, points, control.faces)
        np.testing.assert_allclose(result.normals[:3], [[.6, -.8, 0]]*3, atol=1e-6)
        np.testing.assert_array_equal(result.normals[3:], control.normals[3:])
        np.testing.assert_array_equal(result.layers['uv'], control.layers['uv'])
        np.testing.assert_array_equal(result.faces, control.faces)
        self.assertEqual(result.grades, (3, 6))

    def test_half_turn_has_a_finite_unit_normal_pointing_to_the_new_front(self):
        control = pair()
        points = control.positions.copy()
        points[2] = [0, -1, 0]
        result = edited_part(control, points, control.faces)
        np.testing.assert_allclose(np.linalg.norm(result.normals, axis=1), 1, atol=1e-6)
        np.testing.assert_allclose(result.normals[:3, 2], -.8, atol=1e-6)

    def test_rejects_remeshing_reordered_faces_invalid_vertices_and_collapsed_triangles(self):
        original = pair()
        points, faces = original.positions, original.faces
        collapsed = points.copy()
        collapsed[2] = points[1]
        missing = points.copy()
        missing[2, 2] = np.nan
        for xyz, indices in ((points[:-1], faces), (points, faces[::-1]), (points, faces[:, ::-1]),
                             (points, faces[:-1]), (collapsed, faces), (missing, faces)):
            with self.subTest(points=xyz, faces=indices), self.assertRaises(ValueError):
                edited_part(original, xyz, indices)

    def test_unedited_file_round_trips_without_rounding_its_packed_layers(self):
        with TemporaryDirectory() as work:
            source, target = Path(work)/'source', Path(work)/'target'
            metadata = {'high': 9.2}
            publish(source, 'test', metadata, [pair()])
            before = source/'models/test.json'
            data = json.loads(before.read_text())
            part = read_part(data['meshes'][0], before.with_suffix('.bin').read_bytes())
            restored = edited_part(part, part.positions.copy(), part.faces.copy())
            publish(target, 'test', data['source'], [restored])
            for suffix in ('.bin', '.json'):
                original = before.with_suffix(suffix)
                self.assertEqual(original.read_bytes(), (target/'models'/original.name).read_bytes())

    def test_checks_output_isolation_and_refuses_the_posed_camera_scene(self):
        with TemporaryDirectory() as work:
            root = Path(work)
            source = root/'cache'
            publish(source, 'sample', {}, [pair()])
            model, pose = root/'sample.blend', root/'camera-operator.blend'
            model.touch()
            pose.touch()
            target = root/'overrides'
            self.assertEqual(check_paths(options([str(source), str(target), str(model)])), target.resolve()/'models')
            invalid = [(source, model), (source/'models', model), (target, pose), (target, model, model)]
            for args in invalid:
                with self.subTest(args=args), self.assertRaises(ValueError):
                    check_paths(options([str(source), *map(str, args)]))
