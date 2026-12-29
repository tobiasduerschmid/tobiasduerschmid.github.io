"""At the horizon, star reflections and returning glider share one ocean."""
import json
from stagecraft import WORLD, group, knob, rig
from optics import Graph
from catalogue import stars
from constellations import to_points
from dusk import illumination, sky
from animals import solo
from articulation import attach
from seamotion import swell, spray
from reflection import Ocean


def glowing_tide(shelf,source,meta,frames):
    plankton=rig(shelf,'Bioluminescence',source.data)
    plankton.visible_shadow=plankton.visible_diffuse=False
    attach(plankton,swell(meta,frames,baked=False))
    g=Graph('Light from the plankton')
    night=knob(g.tree,'Fading daylight',frames,lambda row:1.82*(1.-row['twilight']))
    g.radiance(g.attribute('Spectrum'),night)
    material=g.finish()
    material.cycles.emission_sampling='NONE'
    to_points(plankton,material)


def surface(scene,motion,creature,reservoir):
    take=motion['sea']
    frames=take['view']
    meta=json.loads(WORLD.read_text())
    air=group(scene,'02 · Sky and sundown')
    stars(air,reservoir['02 · The sky'])
    sky(air,frames)
    illumination(air,frames)
    ocean=group(scene,'01 · Water')
    body=rig(ocean,'Sea of Paradise',reservoir['01 · The sea'].objects[0].data)
    body.material_slots[0].link='OBJECT'
    body.material_slots[0].material=Ocean(frames).lens(motion['contacts'])
    attach(body,swell(meta,frames))
    glowing_tide(ocean,reservoir['03 · Life in the water'].objects[0],meta,frames)
    solo(scene,take,0,'Glider',creature)
    spray(group(scene,'04 · Two splashes'),take,meta['gravity'])
    for row in frames:
        scene.view_settings.exposure=.72-.65*row['twilight']
        scene.view_settings.keyframe_insert(data_path='exposure',frame=row['f'])
