"""Gives the twenty maps that the cloud run stored in a character (export/<key>/skin/hires/stored_NN.png, in the order of Epic's
EFaceTextureType then EBodyTextureType) their names.   python3 name_hires.py <key> [absent name …]"""
import sys
from pathlib import Path
NAMES = ['face_basecolor', 'face_basecolor_animated_cm1', 'face_basecolor_animated_cm2', 'face_basecolor_animated_cm3', 'face_normal',
         'face_normal_animated_wm1', 'face_normal_animated_wm2', 'face_normal_animated_wm3', 'face_cavity',
         'body_basecolor', 'body_normal', 'body_cavity', 'body_underwear_basecolor', 'body_underwear_normal', 'body_underwear_mask',
         'chest_basecolor', 'chest_normal', 'chest_cavity', 'chest_underwear_basecolor', 'chest_underwear_normal']
folder = Path(__file__).resolve().parents[2] / 'export' / sys.argv[1] / 'skin' / 'hires'
files = sorted(folder.glob('stored_*.png'))
skip = sys.argv[2:]                      # names known to be absent from this character's file (the Captain: face_normal_animated_wm2)
NAMES = [n for n in NAMES if n not in skip]
if len(files) != len(NAMES): sys.exit(f'{len(files)} stored files, expected {len(NAMES)}: not renamed')
for f, n in zip(files, NAMES): f.rename(folder / f'{n}.png')
print('named', len(files))
