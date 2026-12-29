"""Create the dressed neutral rig and verify a real 25-degree turn through the neck."""
from pathlib import Path
import sys
import bpy
import numpy as np
from mathutils import Quaternion

sys.path.insert(0,str(Path(__file__).resolve().parent))
from crew import build, IDENTITIES, ARCHIVE, read


def surface(obj):
    deps = bpy.context.evaluated_depsgraph_get()
    mesh = obj.evaluated_get(deps).data
    points = np.empty(len(mesh.vertices)*3,dtype='f4')
    mesh.vertices.foreach_get('co',points)
    return points.reshape(-1,3)


def check(member):
    data = read(member.key)
    a,b = data['seam'].T
    def gap():
        return np.linalg.norm(surface(member.head)[a]-surface(member.body)[b],axis=1).max()
    neutral = surface(member.head)
    error = np.abs(neutral-data['head_v']).max()
    if error>.00002 or gap()>.00001:
        raise ValueError(f'Neutral mismatch {error} or open seam {gap()}')
    member.turn(25.)
    bpy.context.view_layer.update()
    delta = np.linalg.norm(surface(member.head)-neutral,axis=1)
    joint = member.rig.pose.bones['head']
    delta_matrix = joint.matrix @ joint.bone.matrix_local.inverted()
    yaw = np.degrees(np.arctan2(delta_matrix[1][0],delta_matrix[0][0]))
    seam = gap()
    print(member.key,'rotation',yaw,'degrees, max travel',delta.max(),'m, shoulder gap',seam,'m',flush=True)
    if abs(yaw-25.)>.015 or not .02<delta.max()<.12 or seam>.00001:
        raise ValueError('Failed rotation or continuity check')
    member.turn()
    bpy.context.view_layer.update()


def portrait(member):
    """Open on the clothed character with the control layers one overlay toggle away."""
    head = member.rig.data.bones['head'].head_local
    if bpy.context.screen is None:
        return
    for area in bpy.context.screen.areas:
        if area.type!='VIEW_3D':
            continue
        space = area.spaces.active
        space.region_3d.view_rotation = Quaternion((1.,0.,0.),np.pi/2.)
        space.region_3d.view_location = (0.,-.02,head.z-.082)
        space.region_3d.view_distance = .89
        space.clip_start = .002
        space.overlay.show_overlays = False
        space.shading.color_type = 'MATERIAL'
        space.shading.show_cavity = True
        space.shading.light = 'STUDIO'
        space.shading.studio_light = 'paint.sl'


def assemble(key,*,directory=ARCHIVE):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = IDENTITIES[key]
    scene.unit_settings.system = 'METRIC'
    member = build(scene,key)
    check(member)
    wrist = member.rig.pose.bones['hand_l']
    raised = wrist.head.copy()
    member.rest_arms()
    if raised.x-wrist.head.x<.10:
        raise ValueError('Resting arm pose did not reach the wrist')
    check(member)
    member.rest_arms(False)
    portrait(member)
    filepath = directory/(IDENTITIES[key]+'.blend')
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(filepath),compress=True)
    print('Saved',filepath,flush=True)


if __name__=='__main__':
    for key in sys.argv[1:] or IDENTITIES:
        assemble(key)
