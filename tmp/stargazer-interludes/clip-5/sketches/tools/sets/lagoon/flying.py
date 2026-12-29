"""Build one glider, with editable swim and glide poses, plus a lighter shoal mesh."""
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent/'lounge')]
import bpy
import numpy as np
from studio import ROOT, Set
from pack import pack
from film_surface import polish
from glider_body import hull, scales, head, finishes
from glider_fins import fins


def swimming(obj):
    obj.shape_key_add(name='Soar')
    swim = obj.shape_key_add(name='Reef')
    vertices = np.empty((len(swim.data), 3), np.float32)
    swim.data.foreach_get('co', vertices.ravel())
    x, along, y = vertices.T
    r = np.maximum(0, np.abs(x)-.072)
    x[:] = x-np.sign(x)*(.86*r)
    along[:] -= .52*r
    y[:] -= .39*r
    swim.data.foreach_set('co', vertices.ravel())
    swim.value = 1


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    stage = Set()
    finishes(stage)
    stage.group('01 • Glider')
    hull(stage)
    head(stage)
    scales(stage)
    stage.group('02 • Flight surfaces')
    fins(stage)
    bpy.context.view_layer.update()
    pack('lagoon-glider', stage.objects, about=stage.layout)
    polish('lagoon-glider', [])
    for name,obj in stage.objects.items():
        if name.startswith('Wing'):
            swimming(obj)
    stage.group('03 • Photography')
    stage.scene.camera = stage.camera('Reef study', eye=(1.08,.18,-.52), aim=(0,.0,0), focus=1.21, fov=32, aperture=6)
    stage.light('Sun', (.69,.63,-.63),0xffedcf,18,3,.36,aim=(0,0,0))
    stage.light('Rim', (-.4,.29,.36),0x68dfff,12,1,.24,aim=(0,0,0))
    destination = ROOT/'film/blender/lagoon'
    destination.mkdir(exist_ok=True,parents=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(destination/'Glider.blend'), compress=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    small = Set()
    finishes(small)
    small.group('01 • Shoal')
    hull(small, True)
    fins(small, True)
    bpy.context.view_layer.update()
    pack('lagoon-glider-shoal', small.objects, about=small.layout)
    polish('lagoon-glider-shoal', [])


if __name__=='__main__':
    build()
