"""Sophia's detail maps. Run through heavy.py with a fresh output directory.

  python3 heavy.py 4 skin -- python3 skin6/surface.py form4/a19 OUT

Reads the original slope and reflection maps, the colour fit and the local
MetaHuman exports. Writes separate maps, leaving those inputs reusable.
"""
import argparse
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from face_chart import FACES, read, regions, save
from recess import visibility
from skin_folds import micro_tile, pigment, relief
from skin_pores import grooves


def layers(form, masks):
    """Repack regional weights in channels unused by the scanned response."""
    nose, cheek, chin, orbital = masks
    surface = read(FACES / "sophia-skin-surface.png")
    fine = read(FACES / "sophia-skin-fine.png", "RGB")
    size = fine.shape[0]
    if surface.shape[:2] != (size, size) or fine.shape[1] != size:
        raise ValueError("The surface and fine maps must share the same square chart")

    def channel(values):
        grid = Image.fromarray(np.float32(values)).resize((size, size), Image.Resampling.BILINEAR)
        return np.uint8(np.clip(np.asarray(grid)*255+.5, 0, 255))

    fine[..., 0] = channel(cheek)
    fine[..., 2] = channel(orbital)
    surface[..., 2] = channel(.5+.5*(nose-chin))
    alpha = visibility("sophia", form, size, with_mouth=True)
    return surface, np.dstack((fine, alpha))


def paired_maps(grain, slopes):
    """Keep registered pigment and relief on one texture unit in the master."""
    if grain.shape[:2] != slopes.shape[:2]:
        raise ValueError("Pigment and slopes must cover the same chart")
    opaque = np.full(grain.shape[:2], 255, dtype=np.uint8)
    # Keep slopes readable through decoders that premultiply with alpha.
    lower = slopes.copy()
    lower[..., 3] = 128 + (lower[..., 3] >> 1)
    return np.concatenate((np.dstack((grain, opaque)), lower))


def bake(form, output):
    cv2.setNumThreads(1)
    output.mkdir()
    masks = regions()
    surface, fine = layers(form, masks)
    save(output / "sophia-coat.png", surface)
    save(output / "sophia-folds.png", fine)
    save(output / "sophia-pores.png", micro_tile())
    save(output / "sophia-slope.png", relief(masks))
    detail = paired_maps(pigment(FACES / "skin-sophiaa13"), grooves(masks))
    save(output / "sophia-detail.png", detail)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("form", type=Path)
    parser.add_argument("output", type=Path)
    bake(**vars(parser.parse_args()))
