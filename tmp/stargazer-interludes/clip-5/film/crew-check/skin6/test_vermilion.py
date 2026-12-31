"""Check pigment placement against the 3D lips, independently of the shader.

SOPHIA_TILE points at a staged packet. Otherwise inspect the installed map.
"""
import json
import os
from pathlib import Path
import unittest

import numpy as np
from PIL import Image

from vermilion import FACES, X, Y, W, H, SIZE
from head import PLACES


class LipPigment(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        packet = Path(os.environ.get('SOPHIA_TILE', FACES))
        files = json.loads((packet / 'sophia-skin.json').read_text())
        with Image.open(packet / files['vermilion']) as tile:
            cls.mask = np.asarray(tile.getchannel('A'), dtype=float) * (2./255) - 1
        cls.head = json.loads((FACES / 'sophia.json').read_text())
        chart = np.fromfile(FACES / files['chart'], '<f4').reshape(-1, 4)
        cls.texels = SIZE * (chart[:, :2] * [1, -1] + [0, 1]) - [X, Y]

    def coverage(self, vertices):
        x, y = self.texels[vertices].astype(int).T
        self.assertTrue(((x >= 0) & (x < W) & (y >= 0) & (y < H)).all())
        return self.mask[y, x]

    def test_tile_meets_the_face_without_a_second_red_edge(self):
        self.assertEqual(self.mask.shape, (H, W))
        self.assertLess(self.mask[[0, -1], :].max(), .01)
        self.assertLess(self.mask[:, [0, -1]].max(), .01)
        for name in ('lip_up', 'lip_low'):
            with self.subTest(border=name):
                border = self.coverage(PLACES['curves'][name])
                self.assertTrue(((border > .15) & (border < .9)).all())

    def test_both_rims_stay_inside_the_red_when_they_separate(self):
        for edge in self.head['aperture']:
            self.assertGreater(self.coverage(edge).min(), .95)

    def test_the_inward_roll_has_colour_between_the_rim_samples(self):
        # Head mask W is signed depth into the mouth. This band becomes
        # visible as a speaker pulls the lower lip down or bares the teeth.
        at, count = self.head['tint']
        data = np.fromfile(FACES / 'sophia.bin', '<f4', count, offset=at)
        inward = -data.reshape(-1, 4)[:self.head['teeth'][0], 3]
        roll = np.flatnonzero((inward > .32) & (inward < .48))
        self.assertGreater(len(roll), 0)
        self.assertGreater(np.percentile(self.coverage(roll), 5), .9)


if __name__ == '__main__':
    unittest.main()
