"""Seat the outer two digits of each hand on the sides of a rounded palm.

In Blender, run this once after rebuilding the three original control meshes
(builder, recording-swimmer and suit), before control-meshes.mjs, the Blender
masters and web_surface.py. A finished set is safe to pass through again.

    blender -b --factory-startup --python-exit-code 1 -P sculpt_thumbs.py

Use -- SOURCE DESTINATION to prepare a separate set. The right and left
armatures share one rest pose, mirrored at the midline. Preserve the UVs,
vertex numbers, triangles, pad lengths and animation channels of every grade.
"""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import bpy
import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pack import MODELS


def step(a, b, x):
    t = np.clip((x-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def unit(v):
    return v/np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-12)


class Palm:
    """Measurements are in mm in the palm plane. Z points towards the fingertips."""

    def __init__(self, bones):
        wrist = bones[2]
        self.axes = np.array(wrist['axes']).T
        self.centre = np.array(wrist['at']) + wrist['long']*self.axes[:, 2]
        # These are the two contact solver pivots in the wrist frame.
        self.shift = {base: np.array(wrist['at']) + self.axes @ [side*.049, -.009, .077]
                      - np.array(bones[base]['at']) for base, side in ((3, -1), (18, 1))}

        self.spacing = np.array([-7.5, -2.5, 2.5, 7.5])
        self.rays = np.array([-.67, -.23, .21, .65])
        self.joints = np.array(self.local(np.array([b['at'] for b in bones]))).T
        for base, shift in self.shift.items():
            self.joints[base:base+3] += shift @ self.axes*1000

    def local(self, xyz):
        right = np.column_stack((abs(xyz[:, 0]), xyz[:, 1:]))
        return ((right-self.centre) @ self.axes*1000).T

    def rebind(self, bones):
        for base, shift in zip(FINGER_BASES, self.spacing):
            for joint in bones[base:base+3]:
                joint['at'] = np.round(np.array(joint['at'])+.001*shift*self.axes[:, 0], 8).tolist()
        for base, shift in self.shift.items():
            # A small part of the pad roll belongs to the resting thumb.
            angle = .22 if base == 3 else -.22
            c, s = np.cos(angle), np.sin(angle)
            roll = np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])
            for joint in bones[base:base+3]:
                joint['at'] = np.round(np.array(joint['at'])+shift, 8).tolist()
                joint['axes'] = np.round(roll @ joint['axes'], 8).tolist()


def fair(points, faces, influence, passes):
    """Smooth the welded skin across texture seams, then restore pad volume."""
    mesh = bpy.data.meshes.new('Thumb webs')
    mesh.from_pydata((points*1000).tolist(), [], faces.tolist())
    mesh.update()
    obj = bpy.data.objects.new('Thumb pads', mesh)
    bpy.context.collection.objects.link(obj)
    brush = obj.vertex_groups.new(name='Web and saddle')
    paint = np.rint(influence*255)
    for value in np.unique(paint):
        if value:
            brush.add(np.flatnonzero(paint == value).tolist(), float(value/255), 'REPLACE')

    def smooth(count):
        mod = obj.modifiers.new('Fair skin', 'CORRECTIVE_SMOOTH')
        mod.use_only_smooth = True
        mod.smooth_type = 'LENGTH_WEIGHTED'
        mod.use_pin_boundary = True
        mod.factor = .8
        mod.iterations = count
        mod.vertex_group = brush.name

    try:
        smooth(passes)
        pad = obj.modifiers.new('Thenar volume', 'DISPLACE')
        pad.direction = 'NORMAL'
        pad.strength = 4.83
        pad.mid_level = 0.
        pad.vertex_group = brush.name
        smooth(max(3, passes//3))
        result = np.empty_like(points, dtype=np.float32)
        current = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
        current.data.vertices.foreach_get('co', result.ravel())
        return points + (result/1000-points)*np.clip(influence[:, None]*5, 0, 1)
    finally:
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.meshes.remove(mesh)


def saddle(palm, points, faces, slots, held, passes):
    x, _, z = palm.local(points)
    side, x = np.sign(x), abs(x)
    forward = palm.axes[:, 2]
    across = palm.axes[:, 0]*np.where(points[:, :1] > 0, [1, 1, 1], [-1, 1, 1])
    # At the fingertips take the entire chain with the pivot. At its root
    # fall off across the web, leaving the heel and the next knuckle alone.
    seam = x-1.16*z
    seat = step(23, 92, x+.30*z)*step(-55, 12, z)*step(-22, 23, seam)
    distal = step(86, 128, np.hypot(x, z))
    thumb = ((slots >= 7) & (slots <= 9)) | (slots >= 22)
    move = seat*(1-distal) + (thumb*held).sum(1)/255*distal
    shift = np.where((side > 0)[:, None], palm.shift[18], palm.shift[3])
    shift[:, 0] *= np.sign(points[:, 0])
    skin = points + shift*move[:, None]
    heel = np.exp(-((x-70)/23)**2)*step(-42, 12, z)*step(65, 28, z)
    skin -= forward*(.005*heel)[:, None]
    # Recess the space between the two digits. Round the inner lip of each pad.
    outward = side[:, None]*across
    web = step(25, 64, z)*step(103, 81, z)*step(23, 60, x)*step(113, 78, x)
    skin -= (.013*web*np.exp(-((seam-3)/25)**2))[:, None]*(outward+.42*forward)
    rim = step(42, 82, x)*step(147, 108, x)*step(13, 51, z)*step(94, 68, z)
    skin += rim[:, None]*(.005*outward-.006*forward)
    brush = step(21, 53, x)*step(142, 83, x)*step(-67, -19, z)*step(89, 31, z)
    if passes:
        skin = fair(skin, faces, brush, passes)
    u, _, d = palm.local(skin)
    taper = step(25, 67, abs(u))*np.exp(-((d+30)/25)**2)*step(-67, -43, d)
    skin -= (.003*np.sign(u)*taper)[:, None]*across
    return skin, brush, (brush > 0) | ((move > .0001) & (move < .9999)) | (heel > 1e-5)


def normals(points, faces):
    a, b, c = points[faces].transpose(1, 0, 2)
    area = np.cross(b-a, c-a)
    total = np.zeros_like(points, dtype=float)
    for corner in faces.T:
        np.add.at(total, corner, area)
    return unit(total)


def diffuse(weights, skin, faces, mask, passes):
    """Exchange weights along skin edges only, never across a finger gap."""
    edges = faces[:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2)
    edges = np.unique(np.sort(edges, axis=1), axis=0)
    a, b = np.concatenate([edges, edges[:, ::-1]]).T
    k = 1/np.maximum(.003, np.linalg.norm(skin[a]-skin[b], axis=1))
    k /= np.bincount(a, weights=k, minlength=len(skin))[a]
    for _ in range(passes):
        mean = np.zeros_like(weights)
        np.add.at(mean, a, k[:, None]*weights[b])
        weights += .85*mask[:, None]*(mean-weights)


def web_weights(palm, points, skin, faces, slots, held, passes):
    count = len(points)
    weights = np.zeros((count, 25))
    rows = np.arange(count)
    for joint, share in zip(slots.T, held.T):
        weights[rows, joint] += share
    x, _, z = palm.local(points)
    mask = step(14, 40, abs(x))*step(-58, -14, z)*step(135, 77, abs(x))*step(116, 62, z)
    diffuse(weights, skin, faces, mask, passes)
    # Keep the centre of the membrane on the palm as its two edges turn.
    u, _, d = palm.local(skin)
    thumb = np.where(u > 0, 22, 7)
    adjacent = np.where(u > 0, 19, 10)
    u = abs(u)
    web = step(20, 54, u)*step(118, 81, u)*step(-31, 12, d)*step(95, 54, d)
    side = step(29, 126, u+.08*d)*step(-42, 3, d)*step(93, 30, d)
    front = step(26, 107, d+.12*u)*step(121, 44, u)
    support = np.zeros_like(weights)
    support[rows, thumb] = side
    support[rows, adjacent] = front
    support[:, 6] = np.maximum(0., 1-side-front)
    support /= support.sum(axis=1, keepdims=True)
    weights += web[:, None]*(255*support-weights)
    return weights, mask > 0


# Bones 3–5 and 18–20 are thumbs. Slots 0–6 carry the arm and wrist.
FINGER_BASES = (6, 9, 12, 15)


def finger_spacing(palm, skin, weights):
    """Leave clearance between the four fingers, even in a closed grasp."""
    x, _, z = palm.local(skin)
    radius, angle = np.hypot(x, z), np.arctan2(x, z)
    # Interpolate only across a web. Keep the skin on each independent shaft.
    along = np.clip((angle-palm.rays[0])/(palm.rays[1]-palm.rays[0]), 0, 3)
    lower = np.minimum(along.astype(int), 2)
    share = step(.1, .9, along-lower)
    web = step(22, 65, radius)*step(151, 103, radius)*step(.79, .61, abs(angle))
    digits = weights[:, 10:22].reshape(-1, 4, 3)
    row = np.arange(len(skin))
    total = digits.sum((1, 2))*web
    digits *= 1-web[:, None, None]
    digits[row, lower, 0] += total*(1-share)
    digits[row, lower+1, 0] += total*share

    # Carry each shaft with its knuckle. Flatten only the facing sides of
    # the lower phalanges, leaving the round ends of the pads untouched.
    support = digits.sum(2)/255
    move = (support @ palm.spacing)[:, None]*palm.axes[:, 0]
    lateral = np.array([np.cos(palm.rays), -np.sin(palm.rays)])
    distance = np.column_stack((x, z)) @ lateral
    falloff = step(45, 88, radius)*step(198, 113, radius)*step(.97, .78, abs(angle))
    inset = (support*distance) @ lateral.T @ palm.axes[:, [0, 2]].T
    move -= .1*falloff[:, None]*inset
    move[:, 0] *= np.sign(skin[:, 0])
    return skin+move*.001, (support.sum(1) > 0) | (web > 0)


def hinge_weights(palm, skin, weights):
    """Spread each fold over both sides of the hinge so its inside cannot invert."""
    local = np.array(palm.local(skin)).T
    touched = np.zeros(len(local), dtype=bool)
    for base in (3, *FINGER_BASES, 18):
        for i, length in enumerate((48., 36.)):
            joint = base+i
            slot = joint+4
            centre = palm.joints[joint+1]
            direction = centre-palm.joints[joint]
            at = (local-centre) @ (direction/np.linalg.norm(direction))
            total = weights[:, slot]+weights[:, slot+1]
            ramp = step(length+13, length, abs(at))*step(.93, 1., total/255)
            distal = weights[:, slot+1]
            distal += ramp*(total*step(-length, length, at)-distal)
            weights[:, slot] = total-distal
            touched |= ramp > 0
    return touched


def encode(weights, left):
    ids = np.argsort(-weights, axis=1, kind='stable')[:, :4]
    strongest = np.take_along_axis(weights, ids, axis=1)
    values = np.rint(255*strongest/strongest.sum(axis=1, keepdims=True)).astype(int)
    values[:, 0] += 255-values.sum(1)
    if np.any(values < 0) or np.any(values > 255):
        raise ValueError('Invalid skin weights')
    return np.where(values > 0, ids+25*left[:, None], 0), values

# Keep the smoothing radius comparable when the vertex spacing changes.
# The coarsest silhouettes and thin suit shells cannot lose any extra volume.
PASSES = {'near2': (12, 20), 'near1': (4, 7), 'near0': (0, 2),
          'far2': (0, 2), 'far1': (0, 1), 'far0': (0, 1),
          'operator': (40, 64), 'sleeve': (9, 18), 'other': (9, 18)}


def reshape(palm, spec, data):
    def read(desc):
        shape = (desc['count'], desc.get('size', 1))
        return np.ndarray(shape, dtype=desc['type'], buffer=data, offset=desc['offset'])

    smooth, spread = PASSES[spec['name']]
    layers = {k: read(v) for k, v in spec['attributes'].items()}
    pos, normal = layers['position'], layers['normal']
    joints, weights = layers['bones'], layers['held']
    # Use one point per position while sculpting. Restore every split corner.
    ids = np.flatnonzero(((joints % 25 >= 5) & (weights > 0)).any(1))
    points, first, lookup = np.unique(pos[ids], axis=0, return_index=True, return_inverse=True)
    lookup = lookup.ravel()
    merged = np.full(len(pos), -1)
    merged[ids] = lookup
    faces = merged[read(spec['index']).reshape(-1, 3)]
    faces = faces[(faces >= 0).all(1)]
    slots, held = joints[ids[first]] % 25, weights[ids[first]]
    skin, brush, changed = saddle(palm, points, faces, slots, held, smooth)
    values, paint = web_weights(palm, points, skin, faces, slots, held, spread)
    # Paint in bind space, before moving shafts laterally.
    paint |= hinge_weights(palm, skin, values)
    skin, fingers = finger_spacing(palm, skin, values)
    paint |= fingers
    changed |= fingers
    # Fair the web and its influences together. This keeps subdivision
    # from pulling a thin fold through the next face during a deep bend.
    if spec['name'] in ('near2', 'sleeve', 'other'):
        x, _, z = palm.local(skin)
        web = step(-59, -29, z)*step(150, 119, z)*step(137, 104, abs(x))
        coupled = np.column_stack((skin, values))
        diffuse(coupled, skin, faces, web*.60, 1)
        skin, values = coupled[:, :3], coupled[:, 3:]
        changed |= web > 0
        paint |= web > 0
    before, after = normals(points, faces), normals(skin, faces)
    shade = unit(unit(normal[ids[first], :3].astype(float))+after-before)
    blend = np.minimum(1, brush*1.7)[:, None]
    result = unit(shade*(1-blend) + after*blend)
    touched = changed[lookup]
    normal[ids[touched], :3] = np.rint(result[lookup[touched]]*127)
    pos[ids] = skin[lookup]
    rows = lookup[paint[lookup]]
    target = ids[paint[lookup]]
    joints[target], weights[target] = encode(values[rows], points[rows, 0] < 0)
    if not np.isfinite(pos[ids]).all() or np.any(weights[ids].sum(1) != 255):
        raise ValueError(f"Invalid hand in {spec['name']}")
    print(f"{spec['name']}  {len(points)} welded points, {len(target)} repainted corners")


def build(source, destination):
    meta = json.loads((source/'builder.json').read_text())
    palm = Palm(meta['bones'])
    if all(np.linalg.norm(v) < 1e-6 for v in palm.shift.values()):
        print('Both thumbs are already in their sockets.')
        return
    if any(not .02 < np.linalg.norm(v) < .04 for v in palm.shift.values()):
        raise ValueError('Expected both original outer digits in their spread bind pose')
    destination.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory(dir=destination) as directory:
        work = Path(directory)
        for name in ('builder', 'recording-swimmer', 'suit'):
            payload = bytearray((source/f'{name}.bin').read_bytes())
            spec = json.loads((source/f'{name}.json').read_text())
            for mesh in spec['meshes']:
                if mesh['name'] in PASSES:
                    reshape(palm, mesh, payload)
            (work/f'{name}.bin').write_bytes(payload)
        palm.rebind(meta['bones'])
        (work/'builder.json').write_text(json.dumps(meta, indent=1)+'\n')
        for asset in work.iterdir():
            asset.replace(destination/asset.name)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    if len(args) not in (0, 2):
        raise SystemExit('Use -- SOURCE DESTINATION or no arguments for the project assets')
    build(*map(Path, args) if args else (MODELS, MODELS))
