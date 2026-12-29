"""The one thing that a builder wears: a band of dark metal with a small lens of glass, grown in the sea to the shape of its owner: assets/models/builder-band.*

    blend.sh light builder_band.py

arm: round the right forearm, above the wrist. tail: round the root of the tail. Both come in two parts, band and lens."""
import bpy
import numpy as np
import builder_form as form
from pack import pack

step = lambda a, b, t: (lambda t: t*t*(3 - 2*t))(np.clip((t - a)/(b - a), 0, 1))
AROUND, ALONG = 96, 22

def skin_at(origin, axis, out, reach=.09):
    """How far the skin lies from the axis, for many places at once."""
    low, high = np.zeros(len(out)), np.full(len(out), reach)
    for _ in range(18):
        half = (low + high)/2; inside = form.field(origin + axis + out*half[:, None]) < 0; low, high = np.where(inside, half, low), np.where(inside, high, half)
    return low

def band(place, axes, at, wide, seat):
    """A closed ring round the bone at AT, WIDE at its broad place. SEAT is the angle at which the lens sits."""
    angle = np.arange(AROUND)*2*np.pi/AROUND; loop = np.linspace(0, 2*np.pi, ALONG, endpoint=False); a, s = (v.ravel() for v in np.meshgrid(angle, loop, indexing='ij'))
    near = np.cos(a - seat); broad = wide*(.52 + .48*np.exp(-((a - seat + np.pi) % (2*np.pi) - np.pi)**2/.55) + .035*np.sin(3*a + 1)); thick = .0036 + .0030*step(.55, 1, near) + .0005*np.sin(5*a)
    across = np.sign(np.cos(s))*abs(np.cos(s))**.75*broad/2 + .003*np.sin(a*2 + .6); above = np.sin(s)*thick + thick*.55
    out = np.cos(a)[:, None]*axes[:, 0] + np.sin(a)[:, None]*axes[:, 1]; line = (at + across)[:, None]*axes[:, 2]; r = skin_at(place, line, out)
    # The metal rises round the lens like a lip and leaves a bowl for it.
    far = np.hypot(((a - seat + np.pi) % (2*np.pi) - np.pi)*r, across); lip = (.0030*np.exp(-((far - .0125)/.0028)**2) - .0022*step(.0115, .0085, far))*(np.sin(s) > 0)
    p = place + line + out*(r + above + lip)[:, None]; i, j = np.meshgrid(np.arange(AROUND), np.arange(ALONG), indexing='ij'); n = lambda i, j: (i % AROUND)*ALONG + j % ALONG
    faces = np.stack([n(i, j), n(i + 1, j), n(i + 1, j + 1), n(i, j + 1)], -1).reshape(-1, 4)
    direction = np.cos(seat)*axes[:, 0] + np.sin(seat)*axes[:, 1]; rise = skin_at(place, at*axes[:, 2][None], direction[None])[0]
    return p, faces, lens(place + at*axes[:, 2] + direction*(rise + .0052), direction, axes[:, 2])

def lens(middle, up, along, r=.0112, high=.0062):
    side = np.cross(up, along); turn, rings = 40, 9; points, faces = [middle + up*high], []
    for k in range(1, rings):
        t = k/(rings - 1)*1.75; q = np.arange(turn)*2*np.pi/turn; points += list(middle + r*np.sin(min(t, 1.571) if t < 1.571 else 1.571)*(np.cos(q)[:, None]*side + np.sin(q)[:, None]*along) + high*np.cos(t)*up)
    ring = lambda k, i: 1 + (k - 1)*turn + i % turn
    faces += [[0, ring(1, i), ring(1, i + 1)] for i in range(turn)] + [[ring(k, i), ring(k + 1, i), ring(k + 1, i + 1), ring(k, i + 1)] for k in range(1, rings - 1) for i in range(turn)]
    return np.array(points), faces

def thing(name, points, faces, bone):
    mesh = bpy.data.meshes.new(name); mesh.from_pydata(np.stack([points[:, 0], -points[:, 2], points[:, 1]], 1).tolist(), [], [list(map(int, f)) for f in faces]); mesh.update()
    for face in mesh.polygons: face.use_smooth = True
    ob = bpy.data.objects.new(name, mesh); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); ob.select_set(False)
    for title, value in (('bones', bone/255), ('held', 1)): mesh.color_attributes.new(title, 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.tile(np.array([value, 0, 0, 0], np.float32), len(points)))
    return ob

if __name__ == '__main__':
    objects = {}
    _, _, wrist, fore, _ = form.BONES[1]; root = np.array([0, np.interp(.92, np.linspace(form.Z0, form.Z1, form.ROWS), form.AXIS), .92]); tail = np.stack([[1, 0, 0], [0, 1, 0], [0, 0, 1]], 1).astype(float)
    # The lens on the arm sits on the outer side, where it is seen from above; the bone of the forearm is number 4.
    for name, place, axes, at, wide, seat, bone in (('arm', wrist, fore, .285, .052, 1.25, 4), ('tail', root, tail, 0., .046, 1.571, 0)):
        p, f, (lp, lf) = band(place, axes, at, wide, seat); objects[name] = thing(name, p, f, bone); objects[name + 'Lens'] = thing(name + 'Lens', lp, lf, bone)
    pack('builder-band', objects)
