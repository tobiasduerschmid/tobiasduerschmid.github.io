"""Builds the Listeners' ship and writes it for the renderer: blend.sh light starship.py [window] [bay] … [--rough] [--master]

starship.bin holds the levels 0, 1 and 2 of everything, starship-master.bin the finest one for drawing offscreen. js/starship.mjs puts them together.
Every corner carries a tint (the root of its colour, and how worn it is) and a surface (how open it lies, how much of it is metal, how rough it is, how much it glows)."""
import json, subprocess, sys, tempfile, time
from pathlib import Path

import bpy
import numpy as np

from starship_field import Body, Polar, graded
from starship_plan import *
import starship_bay as bay
import starship_window as window

HERE = Path(__file__).resolve().parent; WORK = Path('/private/tmp/claude-501/s/495723590918/scratchpad/starship'); FAST = '--rough' in sys.argv
# colour, how much of it is metal, how rough it is
MATTER = { 'bronze':((.330, .178, .066), .95, .36), 'worn':((.80, .47, .165), 1., .21), 'pearl':((.62, .60, .53), .0, .26), 'thread':((.006, .018, .030), .0, .22) }


def simplified(points, normals, faces, edge, errors, dense=None):
    """The same skin with fewer triangles, once for each of ERRORS (metres, and the most triangles). DENSE(points) stretches space where detail matters more."""
    with tempfile.TemporaryDirectory(dir=WORK) as folder:
        folder = Path(folder); p = points if dense is None else dense(points); triangles = np.concatenate([faces[:, [0, 1, 2]], faces[:, [0, 2, 3]]]).astype(np.uint32); names = {}
        for name, values in (('points', p.astype(np.float32)), ('normals', normals.astype(np.float32)), ('faces', triangles), ('locked', edge.astype(np.uint8))): names[name] = str(folder/name); np.ascontiguousarray(values).tofile(folder/name)
        order = []
        for i, (error, most) in enumerate(errors): (folder/f'{i}.json').write_text(json.dumps({ **names, 'error':error, 'most':most, 'bend':min(.02, error*1.5) })); order += [str(folder/f'{i}.json'), str(folder/f'{i}.out')]
        done = subprocess.run(['node', str(HERE/'starship_simplify.mjs'), *order], capture_output=True, text=True); print(done.stdout+done.stderr[-2000:], flush=True); done.check_returncode()
        return [np.fromfile(folder/f'{i}.out', np.uint32).reshape(-1, 3) for i in range(len(errors))]


def solid(name, points, normals, faces, tint, surface):
    """A Blender object of triangles that looks as NORMALS say."""
    used, faces = np.unique(faces, return_inverse=True); faces = faces.reshape(-1, 3); p, n = points[used], normals[used]; turned = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).astype(np.float32)
    mesh = bpy.data.meshes.new(name); mesh.vertices.add(len(p)); mesh.vertices.foreach_set('co', turned(p).ravel()); mesh.loops.add(3*len(faces)); mesh.loops.foreach_set('vertex_index', faces.astype(np.int32).ravel()); mesh.polygons.add(len(faces)); mesh.polygons.foreach_set('loop_start', np.arange(0, 3*len(faces), 3, dtype=np.int32)); mesh.update(calc_edges=True); mesh.shade_smooth()
    for title, values in (('tint', tint), ('surface', surface)): mesh.color_attributes.new(title, 'FLOAT_COLOR', 'POINT').data.foreach_set('color', values[used].astype(np.float32).ravel())
    mesh.normals_split_custom_set_from_vertices(turned(n)); ob = bpy.data.objects.new(name, mesh); bpy.context.scene.collection.objects.link(ob); return ob


def looks(slice_, matter, bend, open_):
    """Tint and surface of every corner. Metal is rubbed bare where it sticks out and lies open; where hands hold it is polished."""
    rows = [MATTER[m] for m in slice_.matters]; colour, metal, rough = (np.array([r[i] for r in rows])[matter] for i in range(3)); hands = np.array([m == 'worn' for m in slice_.matters])[matter]
    worn = np.clip(ease(14., 95., bend)*(.25+.75*open_), 0, 1); worn = np.maximum(worn*(metal > .5), hands*.9); return np.c_[np.sqrt(colour), worn], np.c_[open_, metal, rough, 0*rough]


def grown(body, polars, errors, dense=None, reach=.9, wide=.009):
    """The skin of one slice of BODY on one or more grids: for each of ERRORS (metres, most triangles, how far apart the skin is felt to see where it looks) points, normals, tint, surface and triangles."""
    slice_ = body.slice(0); out = [[] for _ in errors]
    for polar in polars:
        t = time.time(); grid = slice_.grid(polar); points, faces, edge = slice_.skin(polar, grid); normals, matter, bend, _ = slice_.about(points, .0012, wide); t1 = time.time()
        for parts, (_, _, step), triangles in zip(out, errors, simplified(points, normals, faces, edge, [e[:2] for e in errors], dense)):
            used, f = np.unique(triangles, return_inverse=True); p = points[used]; n = slice_.about(p, step)[0]; tint, surface = looks(slice_, matter[used], bend[used], slice_.open(p, normals[used], polar, grid, 40, reach)); p, n = slice_.bent(p, n); parts.append(((p, n, tint, surface), f.reshape(-1, 3)))
        print('grid', round(grid.size/1e6), 'M, skin', len(faces), 'faces,', round(t1-t, 1), 's; all', round(time.time()-t, 1), 's', flush=True)
    return out


def tubes(rows, sides=6):
    """Threads as plain thin tubes: points, normals, triangles."""
    P, N, F, first = [], [], [], 0
    for path, thick in rows:
        ahead = np.gradient(path, axis=0); ahead /= np.linalg.norm(ahead, axis=1, keepdims=True); side = np.cross(ahead, (0, 1., 0)); side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9); up = np.cross(side, ahead); a = np.arange(sides)*2*np.pi/sides
        n = (np.cos(a)[None, :, None]*side[:, None]+np.sin(a)[None, :, None]*up[:, None]); P.append((path[:, None]+n*thick).reshape(-1, 3)); N.append(n.reshape(-1, 3)); i = np.arange(len(path)-1)[:, None]*sides+np.arange(sides)[None]; j = np.arange(len(path)-1)[:, None]*sides+(np.arange(sides)[None]+1) % sides
        F.append(np.concatenate([np.stack([i, j, j+sides], -1).reshape(-1, 3), np.stack([i, j+sides, i+sides], -1).reshape(-1, 3)])+first); first += len(path)*sides
    return np.concatenate(P), np.concatenate(N), np.concatenate(F)


def window_parts(master):
    step = .010 if FAST else .0048 if master else .0062
    heights = np.r_[graded(-.30, 1.5, lambda y: step*(1. if y < .9 else 1.25))]; rs = graded(4.665, 9.16, lambda r: step*np.interp(r, [5.0, 6.7, 7.2, 9], [.9, 1., 1., 1.45])); angles = int(rad(30)*6.3/step)
    first = Polar(rs, heights, angles); inner = rs[rs > 8.05]; up = np.r_[heights[-2:], graded(heights[-1], BEGIN, lambda y: step*np.interp(y, [1.5, 2.2], [1.25, 1.9]))[1:]]; hold = float(wall(heights[-1])); second = Polar(inner-hold, up, angles, wall=wall); second.wall[0] = second.wall[1] = hold
    # The space side is never seen from near, and the pane is where the camera comes close.
    def dense(p): r = np.hypot(p[:, 0], p[:, 2]); k = np.interp(r, [5.8, 7.4, 8.4], [1., .72, .6]); y = np.where(p[:, 1] < -.03, -.03+(p[:, 1]+.03)*.35, p[:, 1]); return np.stack([p[:, 0]*k, y*k, p[:, 2]*k], 1) if False else np.stack([p[:, 0], y, p[:, 2]], 1)
    errors = [(.0006, 0, .0012)] if master else [(.0022, 0, .003), (.006, 0, .009), (.020, 0, .022)]
    levels = grown(window.metal(master), [first, second], errors, dense); shells = grown(window.pearl(), [Polar(graded(4.98, 5.42, lambda r: step*.8), graded(.02, .44, lambda y: step*.8), int(angles*1.2))], errors, dense)
    nerves = [thread(window.threads(), window.pearl().slice(0).bent), thread(bay.threads(6.0, BEGIN))]; plain = lambda part: (part[0], part[1])
    return { 'window':[joined([levels[i][0], shells[i][0], *([nerves[0]] if i < 2 else [])]) for i in range(len(errors))], 'root':[joined([levels[i][1], *([nerves[1]] if i < 2 else [])]) for i in range(len(errors))] }


def thread(rows, bent=lambda p, n: (p, n)):
    """Threads of glass, dark, with a point of light here and there."""
    p, n, f = tubes(rows); p, n = bent(p, n); glow = (np.random.default_rng(4).random(len(p)//6) < .030).repeat(6)*.9; return (p, n, np.tile(np.r_[np.sqrt(MATTER['thread'][0]), 0], (len(p), 1)), np.c_[np.full(len(p), .8), np.zeros(len(p)), np.full(len(p), MATTER['thread'][2]), glow]), f


def bay_parts(master):
    step = .014 if FAST else .0065 if master else .0085; heights = np.linspace(BEGIN, BEGIN+BAY, int(BAY/step)+1); last = heights[1]-heights[0]
    polar = Polar(graded(-1.10, .02, lambda d: step), np.r_[BEGIN-last, heights], int(rad(30)*NAVE/step), wall=wall); polar.wall[:] = NAVE
    errors = [(.0008, 0, .0015)] if master else [(.003, 0, .004), (.008, 0, .012), (.026, 0, .028)]; out = []
    for i, (solid_,) in enumerate(grown(bay.metal(master), [polar], errors, wide=.012)):
        p, n, f, m = bay.gills(*(((46, 12), 8) if master else [((23, 3), 5), ((12, 2), 4), ((7, 1), 3)][i])); rows = [MATTER['pearl'], MATTER['bronze']]; pick = lambda c: np.array([r[c] for r in rows])[m]
        leaf = (p, n, np.c_[np.sqrt(pick(0)), .55*m], np.c_[np.clip(.45+.55*(np.hypot(p[:, 0], p[:, 2]) < NAVE-.3), 0, 1), pick(1), pick(2), 0*m]); out.append(joined([solid_, (leaf, f), *([thread(bay.threads())] if i < 2 else [])]))
    return { 'bay':out }


def joined(parts):
    first, faces = 0, []
    for arrays, f in parts: faces.append(f+first); first += len(arrays[0])
    return [np.concatenate(v) for v in zip(*(arrays for arrays, _ in parts))]+[np.concatenate(faces)]


if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); master = '--master' in sys.argv; WORK.mkdir(parents=True, exist_ok=True); objects = {}; begun = time.time()
    for name, levels in { **window_parts(master), **bay_parts(master) }.items():
        for level, (p, n, tint, surface, f) in zip((['master'] if master else [2, 1, 0]), levels): objects[f'{name}{level}'] = solid(f'{name}{level}', p, n, f, tint, surface)
    from pack import pack
    # The lenses go where the slow waves have bent their seats.
    here = lenses(); round_ = window.pearl().slice(0).bent(at(here[:, 0], here[:, 1], window.floor(here[:, 1]))); eyes = np.array([(*at(s*a, NAVE-.13, y), r) for a, y, r in bay.EYES for s in (-1, 1)])
    # starship.json says whether the finest level is there too: js/starship.mjs asks for it only then.
    pack('starship-master' if master else 'starship', objects, about={ 'master':(HERE.parents[1]/'assets/models/starship-master.bin').exists(), 'pane':PANE, 'rim':RIM, 'nave':NAVE, 'begin':BEGIN, 'bay':BAY, 'bays':BAYS, 'nose':NOSE, 'errors':{ 'window':[.020, .006, .0022, .0006], 'root':[.020, .006, .0022, .0006], 'bay':[.026, .008, .003, .0008] }, 'lenses':np.round(np.c_[round_, here[:, 2]], 4).tolist(), 'eyes':np.round(eyes, 4).tolist() }); print(round(time.time()-begun, 1), 's')
