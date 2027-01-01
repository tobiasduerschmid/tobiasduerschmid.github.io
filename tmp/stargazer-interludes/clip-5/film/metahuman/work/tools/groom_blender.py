"""Blender 5.x: loads a groom .npz from film/metahuman/export/grooms as a hair-curves object.

    /Applications/Blender.app/Contents/MacOS/Blender -b --python groom_blender.py -- groom.npz [out.blend] [every]
    or in a script:  from groom_blender import load;  obj = load('…/Hair_S_Updo.npz', every=1)

Space: the file is in Unreal centimetres (x = the person's left, y = forward, z = up). Blender gets metres with the face towards -Y and Z up,
as the crew's cast files have it: (x, -y, z) / 100. Radius = half the file's width. Attributes on the curves: 'guide' (int), 'group' (int), 'root_uv' if present.
Where film/metahuman/export/grooms/index.json says curve = Cubic the points are B-spline control points; this loader keeps them as plain points
(the difference is a slight rounding of the path)."""
import sys
import numpy as np
import bpy
def load(path, name=None, every=1, collection=None):
    g = np.load(path)
    count = g['count']; start = np.r_[0, np.cumsum(count)[:-1]]
    keep = np.arange(0, len(count), every)
    index = np.concatenate([np.arange(start[i], start[i] + count[i]) for i in keep])
    p = g['position'][index] * np.array([.01, -.01, .01], np.float32)
    curves = bpy.data.hair_curves.new(name or path.split('/')[-1][:-4])
    curves.add_curves([int(n) for n in count[keep]])
    curves.attributes['position'].data.foreach_set('vector', p.ravel())
    width = g['width'] if 'width' in g else np.array([.008], np.float32)
    radius = (np.full(len(p), float(width[0])) if len(width) == 1 else width[index]) * .005
    curves.attributes.new('radius', 'FLOAT', 'POINT').data.foreach_set('value', radius.astype(np.float32))
    for key in ('guide', 'group'):
        if key in g: curves.attributes.new(key, 'INT', 'CURVE').data.foreach_set('value', g[key][keep].astype(np.int32))
    if 'root_uv' in g: curves.attributes.new('root_uv', 'FLOAT2', 'CURVE').data.foreach_set('vector', g['root_uv'][keep].ravel())
    obj = bpy.data.objects.new(curves.name, curves)
    (collection or bpy.context.scene.collection).objects.link(obj)
    return obj
if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    obj = load(args[0], every=int(args[2]) if len(args) > 2 else 1)
    print('GROOM', obj.name, len(obj.data.curves), 'curves', len(obj.data.points), 'points', [round(v, 4) for v in obj.bound_box[0]], [round(v, 4) for v in obj.bound_box[6]])
    if len(args) > 1: bpy.ops.wm.save_as_mainfile(filepath=args[1])
