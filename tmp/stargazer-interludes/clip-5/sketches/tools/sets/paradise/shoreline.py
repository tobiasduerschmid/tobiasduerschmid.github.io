"""At the horizon, star reflections and returning glider share one ocean."""
import json
from stagecraft import WORLD, group, knob, rig
from optics import Graph
from catalogue import stars
from constellations import to_points
from dusk import illumination, sky
from cloudbank import animate as evening_cloud
from animals import solo
from articulation import attach
from seamotion import swell, spray
from reflection import Ocean


def bay_mesh(source):
    """Keep the linked night library intact. Give the moving lens a horizon
    on a 4,700 km world instead of the reference study's 920 m stage.
    """
    import numpy as np
    mesh=source.copy()
    points=np.empty(len(mesh.vertices)*3,dtype=np.float32)
    mesh.vertices.foreach_get('co',points)
    p=points.reshape((-1,3))
    # In Blender the water is in XY. The same distant rings expand in
    # film-bay-optics.mjs and the wave shader never touches a shared buffer.
    r2=np.square(p[:,:2].astype(np.float64)).sum(axis=1)
    r=np.sqrt(r2)
    h=p[:,2]+r2/84000.
    extended=r+3200.*np.square(np.maximum(0.,(r-440.)/480.))
    p[:,:2]*=(extended/np.maximum(1.e-9,r))[:,None]
    d2=np.square(extended)
    p[:,2]=h*np.exp((r2-d2)*(.039/15.)**2)-d2/9400000.
    mesh.vertices.foreach_set('co',points)
    mesh.update()
    return mesh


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
    scene.cycles.volume_max_steps=172
    scene.cycles.volume_step_rate=1.1
    for node in scene.compositing_node_group.nodes:
        if node.type=='GLARE':
            node.inputs['Strength'].default_value=.285
            node.inputs['Size'].default_value=.49
    take=motion['sea']
    frames=take['view']
    meta=json.loads(WORLD.read_text())
    air=group(scene,'02 · Sky and sundown')
    stars(air,reservoir['02 · The sky'],frames=frames)
    sky(air,frames)
    evening_cloud(air,frames)
    illumination(air,frames)
    ocean=group(scene,'01 · Water')
    body=rig(ocean,'Sea of Paradise',bay_mesh(reservoir['01 · The sea'].objects[0].data))
    body.material_slots[0].link='OBJECT'
    body.material_slots[0].material=Ocean(frames).lens(motion['contacts'])
    attach(body,swell(meta,frames))
    glowing_tide(ocean,reservoir['03 · Life in the water'].objects[0],meta,frames)
    solo(scene,take,0,'Glider',creature)
    spray(group(scene,'04 · Two splashes'),take,meta['gravity'])
    for row in frames:
        scene.view_settings.exposure=.72-.65*row['twilight']
        scene.view_settings.keyframe_insert(data_path='exposure',frame=row['f'])
