"""The specular / roughness / metal / fuzz map that Epic's bake left empty on this Mac (all zero for head and body, every size), built from Epic's own numbers:
specular = .8 (base) x region x cavity, roughness = region x cavity (export/shared/materials.json, MI_skin_unified_MH_preset), regions blended as in the path-traced pictures (refkit.gloss), cavity = skin/hires/face_cavity.png.
uv run --with numpy --with scipy --with pillow python tools/srmf.py -> shoot/maps/T_{Head,Body}_SRMF_own.png"""
import re, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator
W = Path(__file__).resolve().parents[1]; X = W/'../export/sophia'; src = (W/'../../../sketches/tools/sets/reference/refkit.py').read_text()
G = {'np': np}; exec(src[src.index('REGIONS = dict('):src.index('GLOSS = {}')], G); GLOSS = G['REGIONS']['epic']
f = src[src.index('def gloss('):src.index('def to_blender')]; G['GLOSS'] = GLOSS; exec(f, G)
P = np.fromfile(X/'rig/truth/truth.points' if (X/'rig/truth/truth.points').exists() else X/'rig/truth/vectors.points', '<f4', count=33845*3).reshape(-1, 3)/100
corner = np.fromfile(X/'rig/data/head_lod0_mesh.corner.int32' if (X/'rig/data/head_lod0_mesh.corner.int32').exists() else next((X/'rig/data').glob('head_lod0_mesh.corner.*')), '<i4').reshape(-1, 3); uv = np.fromfile(next((X/'rig/data').glob('head_lod0_mesh.uv.*')), '<f4').reshape(-1, 2)
g = G['gloss'](P); lips = None
n = 1024; y, x = np.mgrid[0:n, 0:n]; q = np.stack([(x + .5)/n, 1 - (y + .5)/n], -1).reshape(-1, 2); _, first = np.unique(corner[:, 1], return_index=True); at = uv[corner[first, 1]]; v = corner[first, 0]
if '--flip' in sys.argv: q[:, 1] = 1 - q[:, 1]
def field(value):
    a = LinearNDInterpolator(at, value[v])(q); b = NearestNDInterpolator(at, value[v])(q); return np.where(np.isnan(a), b, a).reshape(n, n)
big = lambda a, s: np.asarray(Image.fromarray(a.astype('f4')).resize((s, s), Image.BICUBIC))
S = 4096; c = np.asarray(Image.open(X/'skin/hires/face_cavity.png').convert('RGB')).astype('f4')/255; mix = lambda m, k: 1 + (k - 1)*m
rest = np.median(c.reshape(-1, 3)[::97], 0); print('cavity medians', rest, 'means', c.mean((0, 1)))
spec = .72*big(field(g['strength']), S)*mix(c[..., 0], .6)*mix(c[..., 1], 1.2)*mix(c[..., 2], .6); rough = big(field(g['rough']), S)/.95*mix(c[..., 0], 1.1)*mix(c[..., 1], .85)
def put(name, s, r): Image.fromarray((np.clip(np.stack([s, r, np.zeros_like(s), np.zeros_like(s)], -1), 0, 1)*255 + .5).astype('u1')).save(W/f'shoot/maps/{name}.png'); print(name, 'specular', np.percentile(s, [5, 50, 95]).round(3), 'roughness', np.percentile(r, [5, 50, 95]).round(3))
put('T_Head_SRMF_own', spec, rough); put('T_Body_SRMF_own', np.full((512, 512), .6), np.full((512, 512), .7))
