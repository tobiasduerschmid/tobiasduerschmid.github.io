"""Sculpts a figure of the Mars greenhouse, simulates its clothes, and packs both for the page: see README.md.

    python build.py man|woman [--only sculpt|clothes|pack] [--work FOLDER] [--out FOLDER]
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
SITE = HERE.parents[2] / "assets/stakeholder-interviews/scenes/living/residents-cooperative"
SHAPES = {"man": 12, "woman": 24}                   # how many shapes the folds are made of
CLOTH = ["6", ".03", "1.03"]                        # pull of the ground, stiffness against bending, looseness of the jacket
PIECES, LEAD = 6, 150                               # her round is simulated in pieces at the same time; poses before it starts


def run(*command, **options):
    subprocess.run([str(part) for part in command], check=True, **options)


def compile_tools(work):
    for name in ("simulate", "light"):
        run("clang", "-O3", "-ffast-math", HERE / f"{name}.c", "-o", work / name, "-lm")


def simulate_her(work):
    """Each piece starts early, so its folds have settled, and is faded into the one before it."""
    import numpy as np
    poses = len(json.loads((work / "cycle.json").read_text()))
    points = len(np.load(work / "cloth.npz")["V"])
    bounds = [LEAD + (poses - LEAD - 1) * k // PIECES for k in range(PIECES + 1)]
    running = [subprocess.Popen([work / "simulate", *CLOTH, str(start - LEAD), str(end + 61), f"piece{k}.out"], cwd=work, stdout=subprocess.DEVNULL)
               for k, (start, end) in enumerate(zip(bounds, bounds[1:]))]
    if any([piece.wait() for piece in running]):
        sys.exit("The simulation of the clothes failed.")

    def fade(value):
        value = np.clip(value, 0, 1)
        return value ** 2 * (3 - 2 * value)

    total = np.zeros((poses, points, 3), "f4")
    weight = np.zeros((poses, 1, 1), "f4")
    for k, (start, end) in enumerate(zip(bounds, bounds[1:])):
        part = np.fromfile(work / f"piece{k}.out", "f4").reshape(-1, points, 3)
        t = np.arange(start - LEAD, start - LEAD + len(part))
        share = (fade((t - (start - 5)) / 65.) if k else np.ones(len(t))) * (1 - fade((t - (end - 5)) / 65.) if k < PIECES - 1 else 1.)
        share = np.maximum(share, 0 if k else 1e-6)[:, None, None].astype("f4")
        total[t] += part * share
        weight[t] += share
        (work / f"piece{k}.out").unlink()
    (total / np.maximum(weight, 1e-6)).tofile(work / "cloth.out")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("who", choices=SHAPES)
    parser.add_argument("--only", choices=("sculpt", "clothes", "pack"), help="redo this step and the packing, with the rest as last built")
    parser.add_argument("--work", type=Path, default=Path(tempfile.gettempdir()) / "greenhouse-people", help="folder for everything in between")
    parser.add_argument("--out", type=Path, default=SITE, help="folder for the finished figure; the site's own if left out")
    options = parser.parse_args()
    who, work = options.who, options.work.resolve() / options.who
    work.mkdir(parents=True, exist_ok=True)
    env = {**os.environ, "WHO": who, "FIG": f"{work}/"}
    step = lambda name, *more: run(sys.executable, HERE / name, *more, env=env)

    compile_tools(work)
    run("node", HERE / "movement.mjs", who, work)
    if options.only in (None, "sculpt"):
        step("parts.py")
    if options.only in (None, "clothes"):
        step("garment.py")
        if who == "woman":
            simulate_her(work)
        else:
            run(work / "simulate", *CLOTH, cwd=work)
    step("pack.py", SHAPES[who])
    options.out.mkdir(parents=True, exist_ok=True)
    (options.out / f"{who}.fig").write_bytes((work / f"{who}.fig").read_bytes())
    print("written to", options.out / f"{who}.fig")


if __name__ == "__main__":
    main()
