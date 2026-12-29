"""One Blender skeleton for the native FBX body, detailed head, and wardrobe."""
import math
import bpy
from mathutils import Matrix

# Blender draws a bone along local Y. Unreal's joints extend along local X.
_TO_BLENDER = Matrix.Rotation(-math.pi/2,4,'Z')
PRIMARY = {'root','pelvis','spine_01','spine_02','spine_03','spine_04','spine_05',
           'neck_01','neck_02','head'}
LIMBS = {'clavicle','upperarm','lowerarm','hand','thigh','calf','foot','ball'}
FACE = {'FACIAL_L_Eye','FACIAL_R_Eye','FACIAL_C_Jaw','FACIAL_C_FacialRoot'}


def bone_group(name):
    if name in PRIMARY or name[:-2] in LIMBS:
        return 'Body controls'
    if name in FACE:
        return 'Eyes and jaw'
    if name.startswith('FACIAL_'):
        return 'Facial joints'
    if name.startswith(('thumb_','index_','middle_','ring_','pinky_')):
        return 'Digits'
    return 'Body correctives'


def new_rig(scene,group,name,packet):
    bones = [str(s) for s in packet['bones']]
    data = bpy.data.armatures.new(name+' · Skeleton')
    rig = bpy.data.objects.new(name+' · Rig',data)
    group.objects.link(rig)
    scene.view_layers[0].objects.active = rig
    rig.select_set(True)
    rig.show_in_front = True
    data.display_type = 'STICK'
    data.show_names = False
    slots = {title:data.collections.new(title) for title in
             ('Body controls','Digits','Eyes and jaw','Facial joints','Body correctives')}
    bpy.ops.object.mode_set(mode='EDIT')
    try:
        edit = []
        for label,source in zip(bones,packet['rest']):
            item = data.edit_bones.new(label)
            lane = bone_group(label)
            span = {'Body controls':.066,'Digits':.016,'Eyes and jaw':.011,
                    'Facial joints':.002,'Body correctives':.013}[lane]
            item.head = (0.,0.,0.)
            item.tail = (0.,span,0.)
            item.matrix = Matrix(source) @ _TO_BLENDER
            item.length = span
            item.use_deform = True
            slots[lane].assign(item)
            edit.append(item)
        for child,index in enumerate(packet['parent']):
            if index>=0:
                edit[child].parent = edit[int(index)]
    finally:
        bpy.ops.object.mode_set(mode='OBJECT')
    for title,slot in slots.items():
        slot.is_visible = title=='Body controls'
    for item in rig.pose.bones:
        item.rotation_mode = 'QUATERNION'
    rig.select_set(False)
    return rig


def rotate(rig,joint,*,yaw=0.,nod=0.,lean=0.):
    """Set one joint from its neutral position in anatomical degrees, relative to its parent."""
    pose = rig.pose.bones[joint]
    basis = pose.bone.matrix_local.to_3x3().normalized()
    turns = Matrix.Rotation(math.radians(yaw),3,'Z')
    turns @= Matrix.Rotation(math.radians(lean),3,'Y')
    turns @= Matrix.Rotation(math.radians(nod),3,'X')
    pose.rotation_quaternion = (basis.transposed()@turns@basis).to_quaternion()


def rest_arms(rig,enabled=True):
    for joint in rig.pose.bones:
        q = joint.bone.get('resting_pose')
        if q is not None:
            joint.rotation_quaternion = q if enabled else (1.,0.,0.,0.)
    bpy.context.view_layer.update()


def turn(rig,yaw=0.,nod=0.,lean=0.):
    """Distribute a look across the two cervical joints and the cranium. Positive yaw faces +X."""
    for joint,share in (('neck_01',.27),('neck_02',.24),('head',.49)):
        rotate(rig,joint,yaw=yaw*share,nod=nod*share,lean=lean*share)
