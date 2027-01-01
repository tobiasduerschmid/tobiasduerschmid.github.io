"""Brings every groom of the MetaHuman collection out of its .uasset as plain strands, and draws a picture of each on the archetype head.

    nice -n 15 python3 grooms_extract.py [Slot[/Name] …]        # default: everything

Writes  film/metahuman/export/grooms/<slot>/<Name>.npz   position (n,3) float32 cm, count (m,) int32, width (n,) float32 cm (or one value),
                                                          guide (m,) int8, group (m,) int16, root_uv (m,2) if present, color (n,3) if present.
Where index.json says curve = Cubic and basis = BsplineBasis the points are the control points of a clamped uniform cubic B-spline
(the strand runs from its first to its last point but only near the others); Linear = the points lie on the strand.
        film/metahuman/export/grooms/index.json           numbers for each
        film/crew-check/metahuman/grooms/<slot>/<Name>.jpg  front, three-quarter, side, back, top
Space of the points: Unreal's, centimetres, of the archetype head (export/shared/archetype/head.*): x = the person's left, y = forward (face looks to +y), z = up.
The archetype head in that space is (x, z, y) of the DNA positions in head.pos."""
import json, sys, time
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from hairdesc import read
HERE = Path(__file__).resolve().parent
FILM = HERE.parents[2]
SOURCE = Path('/Users/Shared/Epic Games/UE_5.9/Engine/Plugins/MetaHuman/MetaHumanCharacter/Content/Optional/Grooms/GroomAssets')
OUT = FILM / 'metahuman/export/grooms'
PICTURES = FILM / 'crew-check/metahuman/grooms'
ARCH = FILM / 'metahuman/export/shared/archetype/head'
def head():
    p = np.fromfile(f'{ARCH}.pos', '<f4').reshape(-1, 3)[:, [0, 2, 1]]
    raw = np.fromfile(f'{ARCH}.faces', '<u4'); tris = []; i = 0
    while i < len(raw):
        k = raw[i]; ids = raw[i + 1: i + 1 + 2 * k: 2]; i += 1 + 2 * k
        for j in range(1, k - 1): tris.append((ids[0], ids[j], ids[j + 1]))
    return p, np.array(tris)
VIEWS = {'front': 0, 'three-quarter': 35, 'side': 90, 'back': 180}
def basis(name):
    if name == 'top': return np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1.]])     # screen x, screen up, towards the camera
    a = np.radians(VIEWS[name]); c, s = np.cos(a), np.sin(a)
    return np.array([[c, -s, 0], [0, 0, 1], [s, c, 0.]])                      # camera goes round to the person's left
def draw(points, counts, hp, ht, frame, size=(440, 560), limit=22000, tint=(74, 52, 38), thick=1):
    """One row of five views. frame = (half width, z low, z high) in cm."""
    rng = np.random.default_rng(1)
    starts = np.r_[0, np.cumsum(counts)[:-1]]
    pick = np.arange(len(counts)) if len(counts) <= limit else np.sort(rng.choice(len(counts), limit, replace=False))
    row = Image.new('RGB', (size[0] * 5, size[1]), (58, 60, 66))
    light = np.array([-.45, .55, .7]); light /= np.linalg.norm(light)
    S = 2
    for v, name in enumerate(list(VIEWS) + ['top']):
        B = basis(name); W, H = size[0] * S, size[1] * S
        half, low, high = frame
        scale = min(W / (2 * half), H / (high - low))
        if name == 'top':
            def to(q): return np.c_[W / 2 + q[:, 0] * scale, H / 2 - (q[:, 1] - 2) * scale]
        else:
            def to(q): return np.c_[W / 2 + q[:, 0] * scale, H - (q[:, 1] - low) * scale]
        im = Image.new('RGB', (W, H), (58, 60, 66)); d = ImageDraw.Draw(im)
        hv = hp @ B.T; a, b, c = hv[ht[:, 0]], hv[ht[:, 1]], hv[ht[:, 2]]
        n = np.cross(b - a, c - a); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
        if (n[:, 2] > 0).mean() < .5 and name == 'front': pass
        prims = []
        depth = (a[:, 2] + b[:, 2] + c[:, 2]) / 3
        shade = np.clip(np.abs(n @ light), 0, 1) * .75 + .25
        xy = to(hv)
        for i in np.argsort(depth):
            prims.append((depth[i], 0, i))
        hair = []
        for sidx in pick:
            s, k = starts[sidx], counts[sidx]
            q = points[s: s + k] @ B.T
            step = 6
            for j in range(0, k - 1, step):
                seg = q[j: j + step + 1]
                if len(seg) < 2: continue
                t = seg[-1] - seg[0]; t /= np.linalg.norm(t) + 1e-9
                lum = np.sqrt(max(0., 1 - float(t @ light) ** 2)) * .8 + .35
                hair.append((float(seg[:, 2].mean()) + .15, 1, (to(seg), lum)))
        order = sorted(prims + hair, key=lambda e: e[0])
        for _, kind, item in order:
            if kind == 0:
                t = ht[item]; g = shade[item]
                d.polygon([tuple(xy[t[0]]), tuple(xy[t[1]]), tuple(xy[t[2]])], fill=(int(196 * g), int(160 * g), int(140 * g)))
            else:
                pts, lum = item
                d.line([tuple(p) for p in pts], fill=tuple(int(min(255, ch * lum)) for ch in tint), width=thick * S // 2 + 1 if thick > 1 else 1)
        row.paste(im.resize(size, Image.LANCZOS), (v * size[0], 0))
    return row
FRAMES = {'Hair': (17, 118, 172), 'Eyebrows': (9, 140, 156), 'Eyelashes': (9, 142, 154), 'Beards': (12, 126, 152), 'Mustaches': (10, 132, 150), 'Peachfuzz': (14, 126, 166)}
def main():
    wanted = sys.argv[1:]
    hp, ht = head()
    index_path = OUT / 'index.json'
    index = json.loads(index_path.read_text()) if index_path.exists() else {}
    for slot_dir in sorted(SOURCE.iterdir()):
        for groom_dir in sorted(slot_dir.iterdir()):
            slot, full = slot_dir.name, groom_dir.name
            if wanted and not any(w in (slot, f'{slot}/{full}') for w in wanted): continue
            asset = groom_dir / f'{full}.uasset'
            if not asset.exists(): continue
            t0 = time.time()
            try: g = read(asset)
            except Exception as e:
                print(slot, full, 'FAILED', e); index[f'{slot}/{full}'] = dict(error=str(e)); continue
            p = np.ascontiguousarray(g['vertex']['position']); count = np.asarray(g['strand']['vertexcount'])
            width = g['vertex'].get('groom_width'); data = dict(position=p, count=count)
            if width is not None: data['width'] = width if np.ptp(width) > 0 else width[:1]
            if 'groom_guide' in g['strand']: data['guide'] = g['strand']['groom_guide'].astype(np.int8)
            if 'groom_group_id' in g['strand']: data['group'] = g['strand']['groom_group_id'].astype(np.int16)
            uv = g['strand'].get('groom_root_uv')
            if uv is not None and np.abs(uv).max() > 0: data['root_uv'] = uv
            col = g['vertex'].get('groom_color')
            if col is not None and np.abs(col).max() > 0: data['color'] = col
            (OUT / slot.lower()).mkdir(parents=True, exist_ok=True); (PICTURES / slot.lower()).mkdir(parents=True, exist_ok=True)
            np.savez_compressed(OUT / slot.lower() / f'{full}.npz', **data)
            length = np.add.reduceat(np.r_[np.linalg.norm(np.diff(p, axis=0), axis=1), 0], np.r_[0, np.cumsum(count)[:-1]]) - np.linalg.norm(p[np.cumsum(count) - 1] - p[np.minimum(np.cumsum(count), len(p) - 1)], axis=1) * (np.arange(len(count)) < len(count) - 1)
            index[f'{slot}/{full}'] = dict(file=f'{slot.lower()}/{full}.npz', strands=int(len(count)), points=int(len(p)),
                points_per_strand=[int(count.min()), int(count.max())], groups=sorted(set(g['strand'].get('groom_group_name', []))),
                group_ids=sorted(set(np.asarray(g['strand'].get('groom_group_id', [0])).tolist())),
                curve=sorted(set(g['strand'].get('groom_curve_type', ['Linear']))), basis=sorted(set(g['strand'].get('groom_basis_type', ['NoBasis']))),
                guides=int((np.asarray(g['strand'].get('groom_guide', [0])) > 0).sum()),
                width_cm=[float(np.min(width)), float(np.max(width))] if width is not None else None,
                length_cm=[round(float(np.percentile(length, 5)), 2), round(float(np.median(length)), 2), round(float(np.percentile(length, 95)), 2)],
                box_cm=[np.round(p.min(0), 1).tolist(), np.round(p.max(0), 1).tolist()], attributes={k: sorted(g[k]) for k in ('vertex', 'strand', 'groom')})
            frame = FRAMES.get(slot, (17, 118, 172))
            if slot == 'Hair' and p[:, 2].min() < 118: frame = (22, max(96, float(p[:, 2].min()) - 2), 172)
            draw(p, count, hp, ht, frame).save(PICTURES / slot.lower() / f'{full}.jpg', quality=88)
            index_path.write_text(json.dumps(index, indent=1))
            print(slot, full, len(count), 'strands', len(p), 'points', round(time.time() - t0, 1), 's', flush=True)
if __name__ == '__main__': main()
