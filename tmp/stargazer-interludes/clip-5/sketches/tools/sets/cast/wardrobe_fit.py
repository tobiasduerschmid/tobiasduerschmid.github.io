"""Fit an editable neutral uniform without disturbing an active lounge take.

The neutral player can display the new fitting on its reference camera while
the existing seated geometry, hands, animation packets and Blender master stay
together until their next rebuild.
"""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from assemble_cast import assemble
from cast_source import ROOT
from costumes import export

STUDIO = ROOT/'study/keylight/suits-preview'


def fit(key):
    STUDIO.mkdir(parents=True,exist_ok=True)
    assemble(key,directory=STUDIO)
    export(key,directory=STUDIO)


if __name__=='__main__':
    for key in sys.argv[1:]:
        fit(key)
