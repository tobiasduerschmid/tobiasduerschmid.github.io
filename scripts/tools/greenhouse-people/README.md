# The sculpted people of the Mars greenhouse

These scripts make `man.fig` and `woman.fig`, the figures of the Mars briefing's greenhouse shot. The page draws them with the modules in `js/stakeholder-interview/living-painting/scenes/residents-cooperative/people/`. Run them again after a change to the bones, the men's walk, or the woman's acts, because the clothes are simulated over exactly those movements.

```bash
python scripts/tools/greenhouse-people/build.py woman --out /tmp/figures
```

Without `--out` the site's own file is replaced. `man` takes about 30 seconds, `woman` one to two minutes. `--only sculpt`, `--only clothes` and `--only pack` redo one step, with the rest as last built. You need Python 3.12 with `numpy` and `scipy`, Node, and `clang`.

| Step | File | What it does |
| --- | --- | --- |
| 1 | `movement.mjs` | Reads the rest pose and every pose of the movement from the site's modules |
| 2 | `parts.py`, `head.py`, `sdf.py` | Sculpt heads, hair, hands, boots, belt and collar from distance fields |
| 3 | `garment.py`, `shapes.py` | Cut trousers and jacket from the body, with a tailor's allowance |
| 4 | `simulate.c` | Lets the clothes hang and fold over the moving body |
| 5 | `pack.py`, `light.c` | Measure how much sky each point sees, reduce the folds to a few shapes, and write one file |

## After a new build

- Run `node --test scripts/tests/stakeholder-interview-greenhouse-people.test.js`.
- Look at the figure large, through its whole movement. The numbers do not show a fold that sticks out.
- The shot's still, `scenes/opening/residents-cooperative/{3840,6400}.webp`, shows the scene at time zero. If the figure looks different there, take the still from the scene again, or it jumps when the animation starts.

## The figures on the site

`man.fig` is exactly what these scripts make. The clothes of `woman.fig` were simulated just before her last changes, which moved her arm by up to 9 cm between seconds 9 and 13 of her round. With that older movement the scripts make the same file, byte for byte. A new build follows the present movement, but shows a small bright fold under her raised arm at 10.6 seconds. Smooth that before you replace the file.
