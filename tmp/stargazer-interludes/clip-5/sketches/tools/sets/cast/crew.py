"""Build one editable MetaHuman, working in metres with the face looking along -Y."""
from dataclasses import dataclass
from pathlib import Path
import sys
import bpy

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0,str(HERE))
from cast_source import ARCHIVE, IDENTITIES
from meta_cast import read
from cast_rig import new_rig, rotate, turn, rest_arms


@dataclass
class CastMember:
    key: str
    group: object
    rig: object
    head: object
    body: object
    wardrobe: list

    @property
    def eyes(self):
        return tuple(self.rig.pose.bones['FACIAL_'+side+'_Eye'] for side in ('L','R'))

    def rest_arms(self,enabled=True):
        """Lower the arms and let the fingers bend, preserving the upper spine and face."""
        rest_arms(self.rig,enabled)

    def turn(self,yaw=0.,nod=0.,lean=0.):
        turn(self.rig,yaw,nod,lean)


def build(scene,key):
    """Build a single character at the origin. Position the whole cast member via its rig."""
    from cast_skin import make_skin
    from cast_cloth import dress
    name = IDENTITIES[key]
    if bpy.context.window.scene!=scene:
        bpy.context.window.scene = scene
    if bpy.context.mode!='OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT')
    group = bpy.data.collections.new(name)
    scene.collection.children.link(group)
    data = read(key)
    rig = new_rig(scene,group,name,data)
    skin = make_skin(group,name,key,rig,data)
    wardrobe = dress(group,name,key,rig,skin,data)
    bpy.context.view_layer.update()
    return CastMember(key,group,rig,skin.head,skin.body,wardrobe)

def load(scene,key,*,directory=ARCHIVE):
    """Append an editable copy of a completed neutral rig. No FBX files or SciPy required."""
    name = IDENTITIES[key]
    path = directory/(name+'.blend')
    with bpy.data.libraries.load(str(path),link=False) as (available,selected):
        if name not in available.collections:
            raise ValueError('Cast collection missing from '+str(path))
        selected.collections = [name]
    group, = selected.collections
    scene.collection.children.link(group)
    rig, = [item for item in group.objects if item.type=='ARMATURE']
    head, = [item for item in group.objects if item.get('part')=='Head']
    body, = [item for item in group.objects if item.get('part')=='Body']
    wardrobe = [item for item in group.objects if item not in (head,body,rig)]
    return CastMember(key,group,rig,head,body,wardrobe)
