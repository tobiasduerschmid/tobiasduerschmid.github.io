# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["numpy", "scipy", "mediapipe", "transformers==4.57.3", "torch", "torchvision", "pillow"]
# ///
"""Rebuild the crew atlas meshes and Hana’s science-deck portrait. Only the packed coordinates ship.

uv run scripts/fit-voidbound.py /path/to/face_landmarker.task
Use the MediaPipe Face Landmarker float16 v1 model from
https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task
and the Depth Anything V2 Small model hosted by its authors on Hugging Face.
The input atlas and its camera framing must match crew-geometry.mjs.
"""
from pathlib import Path
import argparse

import numpy as np
from scipy.ndimage import gaussian_filter, maximum_filter, map_coordinates
from scipy.interpolate import LinearNDInterpolator
from PIL import Image

ASSETS = Path(__file__).resolve().parents[1] / 'assets/voidbound'
SIZE = 724


def measure(task):
    import mediapipe as mp
    import torch
    from transformers import AutoImageProcessor, AutoModelForDepthEstimation

    options = mp.tasks.vision.FaceLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=str(task)),
        min_face_detection_confidence=.35, min_face_presence_confidence=.3)
    name = 'depth-anything/Depth-Anything-V2-Small-hf'
    processor = AutoImageProcessor.from_pretrained(name, use_fast=False)
    model = AutoModelForDepthEstimation.from_pretrained(name, use_safetensors=True).eval()
    atlas = Image.open(ASSETS / 'crew.webp').convert('RGB')
    with mp.tasks.vision.FaceLandmarker.create_from_options(options) as detector, torch.no_grad():
        portraits = [atlas.crop((SIZE*i, 0, SIZE*(i+1), SIZE)) for i in range(3)]
        portraits.append(Image.open(ASSETS / 'hana.webp').convert('RGB').resize((SIZE, SIZE)))
        for image in portraits:
            result = detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.array(image)))
            points = np.array([[p.x, p.y, -p.z] for p in result.face_landmarks[0]]) * SIZE
            inputs = processor(images=image, return_tensors='pt', size={'height': 728, 'width': 728})
            depth = model(**inputs).predicted_depth[0].numpy()
            yield points, depth


def pack(points, depth):
    """Sample a four-pixel lattice. Interpolate again at the dense lid and lip seams."""
    y, x = np.mgrid[0:SIZE+1:4, 0:SIZE+1:4]
    z = map_coordinates(depth, np.array([y, x])*depth.shape[0]/SIZE, mode='nearest')
    # Calibrate relative foreground distance at the interocular bridge.
    bridge = points[168]
    z *= 3.65 / z[round(bridge[1]/4), round(bridge[0]/4)]
    mask = np.clip((z-1.15)/1.3, 0, 1)
    weight = gaussian_filter(maximum_filter(mask, 5), 3.2)
    shell = gaussian_filter(np.clip((z-2.2)*80+9, -12, 175), 2.2)

    # The face detector includes the occluded temple. Retain the visible
    # surface on the far cheek and feather its boundary into the hair.
    visible = points[(points[:, 2] > -96)]
    face = LinearNDInterpolator(visible[:, :2], visible[:, 2]+135)(x, y)
    valid = np.isfinite(face)
    coverage = gaussian_filter(valid.astype(float), 2.1)
    surface = gaussian_filter(np.nan_to_num(face), 1.15)
    surface /= np.maximum(.001, gaussian_filter(valid.astype(float), 1.15))
    influence = np.clip((coverage-.13)*1.24, 0, 1)
    fit = shell + influence*(surface-shell)
    # Two unsigned 16-bit components per sample, height in 1/128 units
    # with a 64-unit bias and the fraction moving with the skull.
    return np.stack([(fit+64)*128, weight*65535], axis=-1).round().astype('<u2').tobytes()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('face_landmarker', type=Path)
    args = parser.parse_args()
    models = [pack(*actor) for actor in measure(args.face_landmarker)]
    (ASSETS / 'crew-depth.bin').write_bytes(b''.join(models[:3]))
    (ASSETS / 'hana-depth.bin').write_bytes(models[3])


if __name__ == '__main__':
    main()
