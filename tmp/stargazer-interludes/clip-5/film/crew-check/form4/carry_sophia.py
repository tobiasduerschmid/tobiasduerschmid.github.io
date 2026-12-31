"""Carry Sophia's own rig to a trial without writing to the live cast index.

Run with the local NumPy/SciPy interpreter, e.g. python form4/carry_sophia.py a13.
The existing compiler writes directly to the asset tree of the clip it is
inside, including people.json. Give it a temporary tree with only this head.
"""
import argparse
import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
CLIP = HERE.parents[2]
TOOLS = Path('sketches/tools/sets/rig')


def build(form):
    dump = 'sophia-' + form.name
    source = CLIP / 'film/crew-check/rig/dump' / dump
    target = form / 'rig'
    if not (form / 'sophia-form.bin').is_file():
        raise FileNotFoundError('Build the form packet first')
    if source.exists() or target.exists():
        raise FileExistsError('Use a fresh trial for the rig')
    subprocess.run([sys.executable, '-B', CLIP / TOOLS / 'carry_rig.py',
                    'film', 'sophia', form, dump], check=True)

    with TemporaryDirectory(dir=form) as tmp:
        stage = Path(tmp)
        compiler = stage / TOOLS / 'compile_rig.py'
        compiler.parent.mkdir(parents=True)
        shutil.copyfile(CLIP / TOOLS / compiler.name, compiler)
        shutil.copytree(source, stage / 'film/crew-check/rig/dump/sophia')
        subprocess.run([sys.executable, '-B', compiler, 'sophia'], check=True)
        packet = stage / 'sketches/assets/clip5/faces/rig'
        details = json.loads((packet / 'sophia.json').read_text())
        details['about'] += f' Carried to {form.relative_to(CLIP)} by carry_rig.py.'
        target.mkdir()
        (target / 'sophia.json').write_text(json.dumps(details, separators=(',', ':')))
        shutil.copyfile(packet / 'sophia.bin', target / 'sophia.bin')


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('trial')
    name = args.parse_args().trial
    if not name.isalnum():
        args.error('Use a trial folder under form4')
    build(HERE / name)
