"""Decode the published web format independently from its NumPy encoder."""
import gzip
import json
from pathlib import Path
import struct
from tempfile import TemporaryDirectory
import unittest

import numpy as np

from master_files import publish
from master_geometry import Part
from web_surface import master_path, sidecar


def triangle():
    return Part('face', np.array([[0, 1, 2]], 'i4'), {
        'position': np.array([[0, 0, 0], [1, 0, 0], [0, 1, 0]], 'f4'),
        'normal': np.array([[0, 0, 1]]*3, 'f4'),
    }, dict(position=False, normal=False))


def channel_values(data, entry, count):
    start = entry['offset']
    cursor = start + (count+7)//8
    changes = np.zeros((count, 3))
    for vertex in range(count):
        if data[start+vertex//8] & (1 << (vertex % 8)):
            word, = struct.unpack_from('<H', data, cursor)
            cursor += 2
            for axis in range(3):
                value = (word >> (5*axis)) & 31
                changes[vertex, axis] = (value-32 if value >= 16 else value)*entry['scale']
    if cursor-start != entry['bytes']:
        raise ValueError('Malformed channel length')
    return changes


def round_trip(family, compact, master):
    with TemporaryDirectory() as root:
        paths = []
        for part, name in [(compact, 'control'), (master, 'master')]:
            folder = Path(root)/name
            publish(folder, family, {}, [part])
            paths.append(folder/'models'/f'{family}.json')
        data = gzip.decompress(sidecar(*paths))
    length, = struct.unpack_from('<I', data)
    metadata = json.loads(data[4:4+length].decode('utf-8'))
    if metadata['version'] != 1:
        raise ValueError('Unexpected decoder version')
    return data, metadata['meshes']


class TestWebSurface(unittest.TestCase):
    def test_sparse_signed_corrections_cross_byte_boundaries_and_ignore_subdivision_vertices(self):
        mesh = triangle()
        p = np.vstack([mesh.positions, np.zeros((8, 3), dtype='f4')])
        n = np.tile(mesh.normals[0], (len(p), 1))
        low = mesh.with_layers(position=p, normal=n)
        sculpted = np.vstack([p, np.array([[1., 1., 1.]], dtype='f4')])
        sculpted[0] = [-.015, .005, -.012]
        sculpted[9] = [.002, -.014, .015]
        normal = np.vstack([n, n[0]])
        normal[10] = [.12, -.16, np.sqrt(.96)]
        high = mesh.with_layers(position=sculpted, normal=normal)
        data, meshes = round_trip('builder', low, high)
        entry, = meshes
        self.assertEqual((entry['name'], entry['count']), ('face', len(p)))
        xyz = channel_values(data, entry['position'], len(p))
        adjustment = channel_values(data, entry['normal'], len(p))
        np.testing.assert_allclose(xyz+p, sculpted[:len(p)], atol=1e-6)
        np.testing.assert_allclose(adjustment+n, normal[:len(p)], atol=.006)

    def test_empty_packet_for_an_unchanged_family_or_invisible_deltas(self):
        mesh = triangle()
        edited = mesh.with_layers(position=mesh.positions+1e-8)
        for high in (mesh, edited):
            _, meshes = round_trip('deep-wall', mesh, high)
            self.assertEqual(meshes, [])

    def test_dwellings_transfer_only_nearby_shading_on_the_same_shell_surface(self):
        mesh = triangle()
        mesh.name = 'old-2'
        mesh.normalized['skin'] = True
        wall, lip, room = [159, 11, 112, 128], [159, 0, 112, 128], [191, 11, 112, 128]
        low = mesh.with_layers(skin=np.array([wall, lip, room], 'u1'))
        # Dense vertex order differs. The room has a new floor below it
        # and its side passes close to the old rim. Neither may move the wall.
        high = mesh.with_layers(
            position=np.array([[1, 0, 0], [0, .98, 0], [.01, 0, 0], [1.02, 0, 0]], 'f4'),
            normal=np.array([[0, .3, .954], [.2, 0, .98], [-.2, 0, .98], [0, -.2, .98]], 'f4'),
            skin=np.array([room, room, wall, lip], 'u1'))
        data, meshes = round_trip('reef-city', low, high)
        entry, = meshes
        self.assertNotIn('position', entry)
        delta = channel_values(data, entry['normal'], 3)
        np.testing.assert_allclose(delta[:, :2], [[-.2, 0], [0, -.2], [0, 0]], atol=.025)

    def test_a_sculpt_that_flips_the_control_face_is_suppressed(self):
        mesh = triangle()
        folded = mesh.positions.copy()
        folded[1, 0] = -1
        _, meshes = round_trip('suit', mesh, mesh.with_layers(position=folded))
        self.assertEqual(meshes, [])

    def test_online_rock_keeps_the_closed_corner_but_receives_worn_normals(self):
        mesh = triangle()
        points = mesh.positions.copy()
        points[0, 0] += .08
        normals = mesh.normals.copy()
        normals[0] = [.25, 0, np.sqrt(1-.25**2)]
        high = mesh.with_layers(position=points, normal=normals)
        data, meshes = round_trip('reef-ground', mesh, high)
        entry, = meshes
        self.assertNotIn('position', entry)
        delta = channel_values(data, entry['normal'], len(points))
        np.testing.assert_allclose(mesh.normals+delta, normals, atol=.013)

    def test_a_boulder_pole_fixed_by_a_collapsed_facet_holds_every_copy(self):
        original = triangle()
        p = original.positions[[0, 1, 2, 0, 0]]
        n = original.normals[[0, 1, 2, 0, 0]]
        low = Part('boulder-0-1', np.array([[0, 1, 2], [3, 4, 1]], 'i4'),
                   dict(position=p, normal=n), original.normalized)
        after = p.copy()
        after[[0, 3, 4], 1] += .05
        _, meshes = round_trip('reef-life', low, low.with_layers(position=after))
        self.assertEqual(meshes, [])

    def test_nearly_sideways_chip_normals_do_not_tip_the_entire_online_facet(self):
        low = triangle()
        tilted = low.normals.copy()
        tilted[0] = [1., 0., 0.]
        data, meshes = round_trip('reef-ground', low, low.with_layers(normal=tilted))
        entry, = meshes
        delta = channel_values(data, entry['normal'], len(tilted))
        direction = low.normals[0]+delta[0]
        self.assertGreater(direction[0], 0)
        self.assertGreater(direction[2]/np.linalg.norm(direction), .9)

    def test_a_coincident_control_face_cannot_open_in_the_web_version(self):
        mesh = triangle()
        flat = mesh.positions.copy()
        flat[1] = flat[0]
        _, meshes = round_trip('deep-eye', mesh.with_layers(position=flat), mesh)
        self.assertEqual(meshes, [])

    def test_ship_short_coordinates_round_trip_and_out_of_bounds_points_do_not_wrap(self):
        mesh = triangle()
        desired = mesh.positions.copy()
        desired[1, 0] = 1.2
        desired[2, 2] = -3.25/32767
        for family in ('ship', 'ship-pod'):
            data, meshes = round_trip(family, mesh, mesh.with_layers(position=desired))
            entry, = meshes
            changes = channel_values(data, entry['position'], 3)
            packed = np.floor((mesh.positions+changes)*32767+.5)
            np.testing.assert_array_equal(packed, [[0, 0, 0], [32767, 0, 0], [0, 32767, -3]])

    def test_edited_family_takes_precedence_and_unedited_family_uses_original(self):
        with TemporaryDirectory() as root:
            base, edited = Path(root)/'base', Path(root)/'edited'
            publish(base, 'suit', {}, [triangle()])
            publish(edited, 'builder', {}, [triangle()])
            self.assertEqual(master_path(base, edited, 'builder'), edited/'models/builder.json')
            self.assertEqual(master_path(base, edited, 'suit'), base/'models/suit.json')
