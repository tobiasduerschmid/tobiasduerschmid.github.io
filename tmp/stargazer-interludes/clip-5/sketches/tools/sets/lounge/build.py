"""Build the editable lounge and the compact scene for both project cameras."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import bpy
from studio import Set
from film_surface import polish
from sophia import portrait, DISTANCE
from lounge import finishes, table, seat, window, handrail, wall, background
from lamp import lamp, CENTER, TABLE
from handles import prepare


def photography(stage):
    stage.group('02 • Photography')
    stage.scene.camera = stage.camera('A • Answering Mara',
        eye=[0, 1.40, DISTANCE], aim=[.048, 1.424, 0], focus=.742, fov=21.8, aperture=2.85)
    stage.camera('B • Across the lamp',
        eye=[.035, 1.388, DISTANCE+.032], aim=[.053, 1.414, 0], focus=.772, fov=22, aperture=2.85)
    world = bpy.data.worlds.new("Starlight")
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (.001, .002, .006, 1)
    stage.scene.world = world
    stage.scene.render.engine = 'CYCLES'
    stage.scene.cycles.samples = 96
    stage.scene.cycles.use_denoising = True
    stage.scene.render.resolution_x = 3840
    stage.scene.render.resolution_y = 2160
    stage.scene.render.resolution_percentage = 100
    stage.scene.view_settings.view_transform = 'Standard'
    stage.scene.render.fps = 24


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    stage = Set()
    finishes(stage)
    portrait(stage)
    photography(stage)
    lamp(stage)
    table(stage)
    seat(stage)
    window(stage)
    wall(stage)
    handrail(stage)
    for item in ('05 • Window', '07 • Pressure hull', '08 • Rail'):
        for obj in stage.collections[item].objects:
            obj.location.x += .291
    for lampSpec in stage.layout['lamps']:
        if lampSpec['name'] != 'Lamplight':
            lampSpec['at'][0] += .291
    background(stage)
    prepare(stage, {
        '01 • Sophia':[0, 1.40, 0], '03 • Portable lamp':[CENTER[0], TABLE, CENTER[2]],
        '04 • Table':[.689, TABLE, .298], '05 • Window':[.911, 1.74, -1.78],
        '06 • Seat':[-.047, .919, -.226], '07 • Pressure hull':[.861, 1.74, -1.87],
        '08 • Rail':[-.4, 1.65, -1.54], '09 • Outside':[2.14, 2.58, -9.25]
    })
    stage.export()
    polish('film-lounge', [])


if __name__ == '__main__':
    main()
