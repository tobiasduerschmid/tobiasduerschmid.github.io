"""Resolve skinning joint names in the same order as the Blender exports."""
import json
from pathlib import Path
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "sets" / "cast"))
from cast_source import ARCHIVE, IDENTITIES


def palette(directory, key, actor):
    with np.load(directory / (key + "-hands.npz")) as motion:
        names = motion["joints"].tolist()
    # hand_take.build appends the fixed lower body to the mobile joints.
    with np.load(directory / (actor + ".npz")) as rest:
        original = json.loads(str(rest["meta"]))["bones"]
    return names + sorted(set(original) - set(names))


def palettes(directory):
    result = {key: palette(directory, key, actor) for key, actor in IDENTITIES.items()}
    with np.load(directory / "Carry.npz") as motion:
        result["carry"] = motion["joints"].tolist()
    return result


if __name__ == "__main__":
    print(json.dumps(palettes(ARCHIVE / "seated")))
