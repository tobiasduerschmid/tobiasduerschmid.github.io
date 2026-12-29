"""Bring the player's lens and motions into Blender in metres and frames."""

import json
import math
import bpy
from coordinates import FILES, ROOT, UP, matrix

CROSSING = FILES / 'crossing'
SOURCE = CROSSING / '33 - Every way.blend'
FLAGS = {
    '11': [(102.854, 'To make it real')],
    '12': [(106.374,'First experiment'),(109.534,'Second experiment'),
           (113.304,'Breakthrough'),(115.42,'Incoming ray'),(116.81,'The answer')],
    '14': [(129.63,'Light'),(131.70,'Whisper'),(137.55,'Again'),
           (140.035,'One'),(141.435,'Four'),(142.935,'Nine')],
    '16': [(160.19,'Gravity'),(163.32,'Unlit'),(166.5,'The next trial'),(169.48,'Open'),(171.82,'Descent')],
    '13': [(121.344,'Doors close'), (123.854,'Look to the brine'), (127.33,'Darkness'),
           (127.93,'Beam'), (129.63,'Light')],
    '15': [(151.452,'Gravity'), (152.272,'Stars'), (154.152,'Sea')],
    '31': [(326.62,'Every'), (327.33,'Way'), (327.83,'Launch'), (332.12,'Among them'),
           (337.06,'Edge'), (338.92,'The lighted face'), (345.6,'The ship'), (348.32,'Through glass')],
    '34': [(358.61,'Pair'), (366.92,'Years'), (378.208,'Still little'),
           (381.738,'First eclipse'), (395.42,'Second eclipse'), (405.94,'In your hand')],
}


def motion(scene,key):
    data = json.loads((ROOT / 'study/keylight/architect' / (key+'-motion.json')).read_text())
    bpy.context.preferences.edit.keyframe_new_interpolation_type='LINEAR'
    scene.render.fps = data['fps']
    scene.frame_start = 1
    scene.frame_end = data['count']
    scene['Film start in seconds'] = data['from']
    scene['Film script'] = 'film-2'
    for seconds, name in FLAGS[key]:
        frame = 1+round((seconds-data['from'])*data['fps'])
        if frame <= scene.frame_end:
            scene.timeline_markers.new(name,frame=frame)
    return data


def frame_of(data,time):
    return 1+round((time-data['from'])*data['fps'])


def move(obj,frame,pose,scale=False):
    """Continuous quaternions avoid a full turn when crossing the branch cut."""
    location, rotation, size=pose.decompose()
    obj.rotation_mode='QUATERNION'
    if obj.rotation_quaternion.dot(rotation)<0:
        rotation.negate()
    obj.location=location
    obj.rotation_quaternion=rotation
    obj.keyframe_insert('location',frame=frame)
    obj.keyframe_insert('rotation_quaternion',frame=frame)
    if scale:
        obj.scale=size
        obj.keyframe_insert('scale',frame=frame)


def move_camera(eye,data):
    for frame,world,vertical,focus,pupil in data['lenses']:
        move(eye,frame,UP @ matrix(world))
        glass=eye.data
        glass.lens=glass.sensor_width*9/32/math.tan(math.radians(vertical)*.5)
        glass.keyframe_insert('lens',frame=frame)
        glass.dof.focus_distance=focus
        glass.dof.aperture_fstop=max(1.8,.91/max(.03,pupil))
        glass.dof.keyframe_insert('focus_distance',frame=frame)
        glass.dof.keyframe_insert('aperture_fstop',frame=frame)


def sky(scene,including_ship=False):
    start=1 if including_ship else 9
    with bpy.data.libraries.load(str(SOURCE),link=True) as (source,linked):
        linked.collections=[name for name in source.collections
                            if name[:2].isdigit() and int(name[:2])>=start and name[:2]!='07']
        if including_ship:
            linked.worlds=list(source.worlds)
            linked.meshes=[name for name in source.meshes if name.startswith(('Sail   ','Hull   '))]
    groups={int(c.name[:2]):c for c in linked.collections}
    for index,group in groups.items():
        if index>2:
            scene.collection.children.link(group)
    if including_ship:
        scene.world=linked.worlds[0]
    return groups


def save_crossing(path):
    """The local source set and its two motion files travel in one folder."""
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.file.pack_all()
    for library in bpy.data.libraries:
        if library.name==SOURCE.name:
            library.filepath='//'+SOURCE.name
    bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True,relative_remap=False)
    print(path,path.stat().st_size//(1024*1024),'MiB')
