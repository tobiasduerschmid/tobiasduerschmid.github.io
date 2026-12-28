"""Transfer the offline sculpture to the vertices of each online model.

    blender -b -t 3 --factory-startup --python-exit-code 1 \\
      -P scripts/voidbound-other-astronomers/web_surface.py -- CACHE
    python3 scripts/voidbound-other-astronomers/web_surface.py CACHE --overrides DIR

Writes internally gzipped NAME.bin files under CACHE/web or CACHE/web-edits.
Each contains a little-endian uint32 header length and a UTF-8 JSON index.
Offsets are absolute within the inflated file. Each channel starts with
one bit per control vertex, low bit first, followed by one little-endian
uint16 per set bit. Bits 0–4, 5–9 and 10–14 are signed XYZ corrections.
Scale each by the channel's step, add to float32 positions or unit normals
and renormalize changed normals. No topology or animation data is sent.
"""
import argparse
import gzip
import json
from pathlib import Path
import struct
import sys
from tempfile import TemporaryDirectory

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from master_files import sources
from master_geometry import area_vectors, preserve_winding, read_part, unit
from master_nacre import WALL, LIP
from master_surface import FAMILIES


# Give the close-ups extra precision. For the remaining models the smallest
# positional step corresponds to about a tenth of a pixel at full-frame 4K.
CLOSE_UPS = {'builder', 'recording-swimmer', 'recording-camera', 'suit',
             'deep-eye', 'glass-plate', 'builder-band', 'ship-pod'}
WEB_FAMILIES = sorted(FAMILIES-{'glass-world'})


def quantize(delta, step):
    # Keep edits within range. A large sculpt does not clip at the old maximum.
    extent = float(np.max(abs(delta)))
    if not np.isfinite(extent):
        raise ValueError('Cannot quantize a nonfinite vertex')
    scale = max(float(step), extent/15, 1e-15)
    return np.rint(delta/scale).astype(np.int16), scale


def ship_positions(p, delta):
    """The hull and pod keep padded, signed normalized int16 XYZ coordinates."""
    limit = 32767
    # Leave vertices outside the representable cube alone. Wrapping the
    # integer at a boundary would tear the ship in half.
    delta[(abs(p+delta) > 1).any(axis=1)] = 0
    step = max(1, int(np.ceil(float(np.max(abs(delta)))*limit/15)))
    scale = step/limit
    changes = np.rint(delta/scale).astype(np.int16)
    packed = np.rint(p.astype(np.float64)*limit).astype(np.int32)
    candidate = packed+changes.astype(np.int32)*step
    overflow = (abs(candidate) > limit).any(axis=1)
    changes[overflow] = 0
    candidate[overflow] = packed[overflow]
    return changes, scale, (candidate/limit).astype(np.float32)


def shape_delta(control, master, precision, family):
    """Preserve winding after the same rounding as the web vertex buffer."""
    p = control.positions
    delta = master.positions[:len(p)]-p
    if family in ('ship', 'ship-pod'):
        changes, scale, after = ship_positions(p, delta)
    else:
        changes, scale = quantize(delta, np.ptp(p, axis=0).max()*precision)
        after = (p+changes.astype(np.float64)*scale).astype(np.float32)
    if not changes.any():
        return changes, scale
    faces = control.faces
    copies = slice(None)
    if family == 'reef-life' and control.name.startswith('boulder-'):
        # A fine and a shadow mesh each have a split at their poles. If
        # any copy is fixed by the winding check, all of them must stay put.
        p, first, copies = np.unique(p, axis=0, return_index=True, return_inverse=True)
        disagree = (changes != changes[first][copies]).any(axis=1)
        after, changes = after[first], changes[first]
        after[copies[disagree]] = p[copies[disagree]]
        faces = copies[faces]
    # A compact asset can carry collapsed source triangles. Keep them
    # closed, including after quantization to signed normalized shorts.
    fixed = faces[~area_vectors(p, faces).any(axis=1)].ravel()
    after[fixed] = p[fixed]
    safe = preserve_winding(p, after, faces)
    changes[(safe == p).all(axis=1)] = 0
    return changes[copies], scale


def nacre_normals(control, master):
    """The compact dwelling still has solid walls underneath its separate doors.

    Match only nearby points of the same material. The new deep returns
    cannot displace a solid wall or turn a pearl toward the inside of a room.
    """
    base = unit(control.normals[:, :3].astype(np.float32))
    target = base.copy()
    for material in (WALL, LIP):
        low, high = [np.flatnonzero((part.layers['skin'][:, :2] == material).all(axis=1))
                     for part in (control, master)]
        if not len(low) or not len(high):
            continue
        points, copies = np.unique(control.positions[low], axis=0, return_inverse=True)
        surface = master.positions[high].astype(np.float64)
        radius2 = np.einsum('ij,ij->i', surface, surface)
        # Bound the distance matrix even when the whole city is resident.
        nearest = np.concatenate([
            np.argmin(radius2-2*points[i:i+128] @ surface.T, axis=1)
            for i in range(0, len(points), 128)
        ])
        match = high[nearest[copies]]
        delta = master.positions[match]-control.positions[low]
        weight = np.maximum(0, 1-(delta*delta).sum(axis=1)/.16**2)
        direction = master.normals[match]
        weight *= np.maximum(0, (direction*base[low]).sum(axis=1))
        target[low] += weight[:, None]*(direction-base[low])
    return unit(target)


def normal_delta(control, target, precision, limit=False):
    base = unit(control.normals[:, :3].astype(np.float32))
    delta = target[:len(base)]-base
    if limit:
        # A highlight on the lip of a chip covers a few millimetres in
        # the master. Limit how far it can turn a metre-wide web facet.
        size = np.linalg.norm(delta, axis=1, keepdims=True)
        delta *= .36/np.maximum(.36, size)
    # Preserve the original convention on light cards without a front face.
    delta[~base.any(axis=1)] = 0
    return quantize(delta, precision)


def append_channel(buffer, changes, scale):
    active = changes.any(axis=1)
    if not active.any():
        return None
    start = len(buffer)
    buffer.extend(np.packbits(active, bitorder='little').tobytes())
    x, y, z = changes[active].T & 31
    words = x | (y << 5) | (z << 10)
    buffer.extend(words.astype('<u2').tobytes())
    return dict(offset=start, bytes=len(buffer)-start, scale=scale)


def add_mesh(name, control, master, payload):
    """Most masters retain the control mesh's original vertex IDs at the start."""
    count = len(control.positions)
    if control.name != master.name or count > len(master.positions):
        raise ValueError(f'{name}/{control.name} has no matching master prefix')
    position, normal = ((.00001, .010) if name in CLOSE_UPS else (.000027, .025))
    # The web basalt stores duplicate vertices on the two sides of each
    # corner. Moving them to opposite lips of a real bevel would split it.
    beveled = name == 'reef-ground' and control.name != 'sand'
    house = name == 'reef-city' and control.name.startswith('old-')
    xyz = None if beveled or house else append_channel(payload, *shape_delta(control, master, position, name))
    stone = name == 'reef-ground' or (name == 'reef-life' and control.name.startswith('boulder-'))
    target = nacre_normals(control, master) if house else master.normals
    directions = append_channel(payload, *normal_delta(control, target, normal, stone or house))
    channels = {k: v for k, v in [('position', xyz), ('normal', directions)] if v}
    if channels:
        return dict(name=control.name, count=count, **channels)


def encode(meshes, payload):
    # Inserting absolute offsets can change the number of decimal digits in
    # the header. Repeat until the first payload byte no longer moves.
    channels = [(descriptor, descriptor['offset']) for mesh in meshes for key in ('position', 'normal')
                if (descriptor := mesh.get(key))]
    start = 0
    while True:
        for channel, offset in channels:
            channel['offset'] = start+offset
        header = json.dumps(dict(version=1, meshes=meshes), separators=(',', ':')).encode('utf-8')
        if start == 4+len(header):
            break
        start = 4+len(header)
    return gzip.compress(struct.pack('<I', len(header))+header+payload, compresslevel=9, mtime=0)


def sidecar(control, master):
    original = json.loads(control.read_text())
    compact = control.with_suffix('.bin').read_bytes()
    detailed = json.loads(master.read_text())
    models = master.with_suffix('.bin').read_bytes()
    payload = bytearray()
    meshes = []
    for low, high in zip(original['meshes'], detailed['meshes'], strict=True):
        shape = add_mesh(control.stem, read_part(low, compact), read_part(high, models), payload)
        if shape:
            meshes.append(shape)
    return encode(meshes, payload)


def master_path(cache, overrides, family):
    name = f'{family}.json'
    if overrides:
        path = overrides/'models'/name
        if path.exists() or path.with_suffix('.bin').exists():
            return path
    return cache/'models'/name


def export(cache, overrides=None):
    if overrides and not (overrides/'models').is_dir():
        raise FileNotFoundError(f'No edited model directory at {overrides}/models')
    controls = sources(cache)
    missing = set(WEB_FAMILIES)-controls.keys()
    if missing:
        raise FileNotFoundError(f'Run control-meshes.mjs first. Missing {", ".join(sorted(missing))}')
    folder = cache/('web-edits' if overrides else 'web')
    folder.mkdir(parents=True, exist_ok=True)
    total = 0
    with TemporaryDirectory(dir=folder) as work:
        for name in WEB_FAMILIES:
            data = sidecar(controls[name], master_path(cache, overrides, name))
            (Path(work)/f'{name}.bin').write_bytes(data)
            print(f'{name} {len(data):,} bytes', flush=True)
            total += len(data)
        for path in sorted(Path(work).iterdir()):
            path.replace(folder/path.name)
    print(f'Wrote {len(WEB_FAMILIES)} surface files to {folder}, {total:,} bytes total', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('cache', type=Path)
    parser.add_argument('--overrides', type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else None)
    export(args.cache, args.overrides)
