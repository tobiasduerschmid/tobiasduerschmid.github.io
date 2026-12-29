"""The unfinished Cathedral and its working mirrors above the evening reef."""
import math
import bpy
import numpy as np
from mathutils import Matrix
from coordinates import UP, xyz
from atelier import place, section, unit, Surface
from cathedral import parts, skeleton, mirrors_open, triangle_mesh, solar_material, little_stars
from surface import palette
from night import galaxy


def late_panels(data):
    # Follow the front of construction on the actual sphere, including the
    # uneven edge in near-shell.mjs. No holes cut in screen coordinates.
    direction=unit(np.asarray([-.45,-.25,-.90]))
    centre=data[:,:9].reshape(-1,3,3).mean(axis=1)
    x,y,z=unit(centre).T
    uneven=.035*np.sin(5.1*x+2*y)*np.sin(4.3*z-x+1.)+.012*np.sin(y*23+x*17)*np.sin(z*19)
    installed=np.arccos(np.clip(unit(centre)@direction,-1,1))/math.pi+.24+uneven
    return installed


def mirrors(group,parent,data,action,early):
    open_shutters=mirrors_open(data)
    def panel(name,vertices):
        mesh=triangle_mesh(name,vertices)
        mesh.materials.append(bpy.data.materials['Night metal'])
        ob=place(group,mesh)
        ob.parent=parent
        return ob
    if early:
        front=lambda f: -.25+1.61*(.812+.0027*(f/24.-24.49))
        arrival=late_panels(data)
        first=action.track['start']
        panel('Laid before this visit',data[arrival<front(first),:9].reshape(-1,3))
        # Several rows catch up in the last seconds of this shot.
        for frame in range(first+3,action.track['end']+3,3):
            strip=data[(arrival>=front(frame-3))&(arrival<front(frame))]
            if not len(strip): continue
            obj=panel('Leading edge %05d'%frame,mirrors_open(strip))
            obj.shape_key_add(name='Before fitting')
            finish=obj.shape_key_add(name='Placed in the frame',from_mix=False)
            finish.data.foreach_set('co',strip[:,:9].copy().ravel())
            for at,value in [(frame-7,0.),(frame+3,1.)]:
                finish.value=value
                finish.keyframe_insert(data_path='value',frame=at)
        return
    obj=panel('The counting mirrors',open_shutters)
    obj.shape_key_add(name='Open')
    closed=obj.shape_key_add(name='Closed',from_mix=False)
    closed.data.foreach_set('co',data[:,:9].copy().ravel())
    for key in action.track['view']:
        closed.value=key['dim']
        closed.keyframe_insert(data_path='value',frame=key['f'])


def daylight(group,native,at,colour,power):
    source=bpy.data.lights.new('Sun through the water' if native else 'Last evening','SUN')
    source.energy=power
    source.color=colour
    source.angle=.13
    lamp=place(group,source)
    lamp.location=xyz(at)
    lamp.rotation_euler=lamp.location.to_track_quat('Z','Y').to_euler()


def observatory(scene,action,early):
    palette()
    header,models,panels=parts()
    parent_group=section('09 · Cathedral')
    parent=place(parent_group,None,'Cathedral · centre')
    at=(0.,0.,0.) if early else (-25.81,24.,-12.)
    radius=100. if early else 12.4
    parent.matrix_world=UP @ Matrix.Translation(at) @ Matrix.Scale(radius,4)
    skeleton(header,models,parent)
    mirrors(parent_group,parent,panels,action,early)
    photosphere=Surface()
    photosphere.bead([0.,0.,0.],header['starSize'],sides=244)
    star=photosphere.finish(parent_group,'The photosphere',solar_material().name)
    star.parent=parent
    star.visible_shadow=False
    # The hot granules drive a broad source at the centre, so the actual
    # load-bearing hoops cast their own shadows across the shell.
    core=bpy.data.lights.new('Core radiation','POINT')
    core.energy=radius*radius*(68 if early else 9)
    core.shadow_soft_size=radius*.28
    core.color=(1.,.56,.23)
    place(parent_group,core).location=xyz(at)
    if early:
        galaxy(scene.world,scene.camera)
        little_stars()
        scene.camera.data.clip_end=800000
        daylight(parent_group,True,(31.,28.,36.),(.37,.48,1.),.77)
    else:
        daylight(parent_group,False,(-18.,29.,-14.),(.919,.502,.82),1.84)
        daylight(parent_group,False,(26.,23.,11.),(.334,.51,1.),.65)
