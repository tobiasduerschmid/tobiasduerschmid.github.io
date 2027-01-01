#!/usr/bin/env python3
"""Installs finished trial maps: copies faces/skin-try/<key>-skin* over the installed maps in faces/.

  python3 sketches/tools/sets/complexion/skin_map/install.py sophia [mara ...]      (from the clip-5 folder)

The maps it replaces are kept in faces/skin-before/ (one generation), so `install.py --back sophia` undoes the last install.
Install only what cuts.py --try has shown to be at least as good as the old projection in every cut, and write the install into
film/crew-check/notes/requests.md.
"""
import shutil, sys
from pathlib import Path

FACES = Path(__file__).resolve().parents[5]/'sketches/assets/clip5/faces'
TRY, BEFORE = FACES/'skin-try', FACES/'skin-before'

def copy(key, source, target):
    target.mkdir(exist_ok=True)
    for file in source.glob(f'{key}-skin*'):
        if file.is_file(): shutil.copy2(file, target/file.name)

back = '--back' in sys.argv
for who in [a for a in sys.argv[1:] if not a.startswith('--')]:
    if back: copy(who, BEFORE, FACES)
    else:
        copy(who, FACES, BEFORE)
        copy(who, TRY, FACES)
    print(who, 'put back' if back else 'installed')
