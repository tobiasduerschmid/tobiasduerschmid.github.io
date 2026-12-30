"""Small fittings of the survey bay. Metres, +Y up, +Z toward the dock."""
from pathlib import Path
import sys
import bpy
import bmesh
import numpy as np

HERE=Path(__file__).resolve().parent
SETS=HERE.parent
CLIP=HERE.parents[3]
OUTPUT=CLIP/'film/blender/homecoming'
MODELS=CLIP/'sketches/assets/clip5/homecoming'
CACHE=CLIP/'study/keylight/homecoming'
sys.path[:0]=[str(HERE),str(SETS),str(SETS/'lounge'),str(SETS.parent/'models')]
from studio import Set, colour, native, cells, UP, FORWARD, TAU
from assemble import fresh, save
from pack import pack


class Workshop(Set):
    def __init__(self, scene=None):
        self.scene=fresh() if scene is None else scene
        self.materials,self.objects,self.collections={},{},{}
        self.layout=dict(finishes={},groups={},lamps=[],cameras=[])

    def bar(self,name,material,center,size,*,radius=.004):
        part=super().bar(name,material,center,size,radius=radius)
        part.modifiers[0].segments=2 if radius<.012 else 4
        return part

    def channel(self,name,material,p,q,width,height,radius=.004):
        axis=np.asarray(q)-p
        center=.5*(np.asarray(p)+q)
        part=self.bar(name,material,[0,0,0],[width,height,np.linalg.norm(axis)],radius=radius)
        part.location=native(center)
        part.rotation_euler=native(axis).to_track_quat('-Y','Z').to_euler()
        return part

    def skin(self,name,material,points,closed=True):
        shape=np.asarray(points)
        return self.mesh(name,material,shape,cells(*shape.shape[:2],loop=closed))

    def weld_profiles(self):
        """Close revolved centres and the seam of each rolled section."""
        for part in self.objects.values():
            # Keep the original cage of every editable bevel intact.
            if part.modifiers:
                continue
            shape=bmesh.new()
            try:
                shape.from_mesh(part.data)
                bmesh.ops.remove_doubles(shape,verts=shape.verts[:],dist=.0000005)
                shape.normal_update()
                shape.to_mesh(part.data)
                part.data.update()
            finally:
                shape.free()

    def to_player(self,name):
        bpy.context.view_layer.update()
        pack(name,self.objects,self.layout,folder=MODELS)
