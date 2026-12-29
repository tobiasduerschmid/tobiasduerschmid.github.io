"""Shot 12. Run through sketches/tools/models/blend.sh light from clip-5."""

from pathlib import Path
import sys
import math

import bpy
import bmesh

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from assemble import Workshop, fresh, save
from blocking import export
from coordinates import FILES, Stage, xyz
from radiance import shaft, cavity, core_light, crystal, froth, jewel


RACK = ('Main winding', 'Return winding', 'Brace', 'Lower rail', 'Spokes',
        'Drops of mercury', 'Catch', 'Upper rim', 'Lower rim', 'Lens', 'Seed')
NEEDLE = ('Quartz', 'Silver heart', 'Socket', 'Collar', 'Collar', 'Collar', 'Collar',
          'Clip', 'Clip', 'Clip', 'Tip')
LABEL = {
    's.0': 'Ribs', 's.1': 'Pressed glass', 's.2': 'Violet cells',
    's.3': 'The instrument', 's.3.0': 'Upper winding', 's.3.1': 'Lower winding',
    's.17': 'The spark', 's.17.0': 'Incandescent core', 's.17.1': 'Bubble',
    's.17.2': 'Scattered light', 's.18': 'Light from the spark', 's.19': 'Violet return',
    's.21': 'Overhead', 's.22': 'Bubbles', 's.23': 'Pressure front', 's.24': 'Silt',
}
SHADERS = {
    's.17.1': cavity, 's.22': lambda: froth(False), 's.23': lambda: froth(True),
    's.3.0.5': jewel, 's.3.1.5': jewel, 's.5': crystal, 's.10': crystal, 's.3.2.0': crystal,
}
OPERATORS = {4, 9, 14, 15, 16}


def identify(item, info):
    """Label the nested parts without changing the path used for round trips."""
    path = item['path']
    if item.get('name'):
        return item['name']
    if path in LABEL:
        return LABEL[path]
    parts = [int(part) for part in path.split('.')[1:]]
    if not parts:
        return ''
    key = parts[0]
    last = parts[-1]
    if 'beam' in info:
        if key == 17:
            return f'Light in the wake   {last-2:02d}'
        return 'Blue ray' if last >= 62 else f'Focused ray   {last//2:02d}'
    if key == 3:
        if parts[1] < 2:
            return RACK[last]
        if parts[1] < 26:
            return f'Emitter   {last//2:02d}' if len(parts) == 2 else NEEDLE[last]
        return 'Support'
    if key in OPERATORS:
        return 'Sensory cups'
    if key in range(5, 14):
        return ('Switch glass', 'Clasp', 'Nacre', 'Stem')[(key-5) % 5]
    return ''


def department(item, info):
    path = item['path']
    if 'light' in item:
        return '90 · Lamps'
    if path.startswith('s.25'):
        return '10 · Instruments'
    if path == 's':
        return None
    member = int(path.split('.')[1])
    if member in OPERATORS:
        return '01 · Architects'
    if 'beam' in info:
        return '07 · Light from the spark' if member == 17 else '05 · Converging beams'
    if member == 3:
        return '03 · Upper and lower windings' if path.startswith(('s.3.0.', 's.3.1.')) else '04 · Twelve emitters'
    if member < 3:
        return '02 · Laboratory'
    if member == 17:
        return '06 · The burst'
    if member >= 22:
        return '08 · Water'
    return '09 · Controls'


def scatter_volume(name):
    mesh = bpy.data.meshes.new(name)
    body = bmesh.new()
    bmesh.ops.create_icosphere(body, subdivisions=4, radius=1.64)
    body.to_mesh(mesh)
    body.free()
    mesh.materials.append(core_light())
    return mesh


class Laboratory(Workshop):
    department = None

    def container(self, label):
        return super().container(self.department or label)

    def add(self, i, item):
        info = self.data['materials'][item['material']] if 'material' in item else {}
        self.department = department(item, info)
        try:
            super().add(i, dict(item, name=identify(item, info)))
        finally:
            self.department = None
        body = self.objects.get(i)
        if not body:
            return
        if 'beam' in info or item['path'] in {'s.17.0', 's.17.1', 's.17.2', 's.23'}:
            # The actual point light is inside the spark. None of the scattering
            # boundaries should block it on the way to the instruments or crew.
            body.visible_shadow = False
            body.visible_diffuse = False
        if item['path'] in {'s.17.2', 's.23'}:
            # The modeler can see the instruments through the closed volume.
            body.display_type = 'BOUNDS'
            body.display_bounds_type = 'SPHERE'

    def finish(self, item, info):
        special = SHADERS.get(item['path'])
        if special:
            key = item['material']
            if key not in self.coats:
                self.coats[key] = special()
            return self.coats[key]
        return super().finish(item, info)

    def geometry(self, item, info, name):
        if 'beam' in info:
            return shaft(self.stage, item, self.data['meshes'][item['mesh']], name)
        if item['path'] == 's.17.2':
            return scatter_volume(name)
        return super().geometry(item, info, name)

    def cameras(self, lens):
        super().cameras(lens)
        other = next(ob for ob in self.scene.objects if ob.type == 'CAMERA' and ob != self.scene.camera)
        other.name = other.data.name = 'B · Through the upper winding'
        reframe(other, (.53, 8.76, .19), (.01, 2.66, -2.44), 43.)
        other['pupil'] = .27


def reframe(camera, eye, target, angle):
    camera.location = xyz(eye)
    direction = xyz(target)-camera.location
    camera.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    camera.data.dof.focus_distance = direction.length
    camera.data.lens = 18 * 9 / 16 / math.tan(math.radians(angle) / 2)


def build():
    workshop = Laboratory(Stage('12'), fresh())
    scene = workshop.build()
    scene.name = '12 · The burst'
    scene.view_settings.exposure = .37
    save(FILES / 'lab/12.blend')
    export(scene)


if __name__ == '__main__':
    build()
