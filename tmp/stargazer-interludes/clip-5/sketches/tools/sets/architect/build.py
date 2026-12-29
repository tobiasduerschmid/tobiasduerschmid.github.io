"""Build the moving studies around the existing 12, 14 and 16 Blender sets."""

from pathlib import Path
import sys
import bpy
import numpy as np

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent),str(HERE.parent/'lab')]
from assemble import FINGERS, REVERSE, Workshop, fresh, save
from lab.build import Laboratory, reframe
from radiance import jewel, shaft
from firstlight import illuminate
from coordinates import FILES, Stage
from choreography import frame_of, motion, move_camera


class Specimens(Laboratory):
    def container(self,label):
        if getattr(self,'gallery',False):
            return Workshop.container(self,'11 · Working models in the glass')
        return super().container(label)

    def add(self,index,item):
        self.gallery=item['path'].startswith('s.31') and 'light' not in item
        super().add(index,item)
        self.gallery=False
        if item.get('name')=='Working models':
            # A Cycles point is an opaque ball. Spread its flux over a
            # slightly larger radius to match the live lens's soft glow.
            cloud=self.objects[index].data
            r=np.empty(len(cloud.vertices),dtype='f')
            tint=np.empty((len(r),4),dtype='f')
            radii=cloud.attributes['Radius'].data
            spectrum=cloud.color_attributes['Spectrum'].data
            radii.foreach_get('value',r)
            spectrum.foreach_get('color',tint.ravel())
            radii.foreach_set('value',np.minimum(.023,.0035+1.55*r))
            tint[:,:3]*=2.15
            spectrum.foreach_set('color',tint.ravel())


class Assembly(Workshop):
    def geometry(self,item,info,name):
        if 'beam' in info:
            return shaft(self.stage,item,self.data['meshes'][item['mesh']],'Light reaching the pool')
        return super().geometry(item,info,name)

    def build(self):
        scene=super().build()
        illuminate(self)
        for obj in scene.objects:
            if obj.name.startswith('Light reaching the pool'):
                obj.visible_shadow=False
                obj.display_type='BOUNDS'
        return scene


class Selecting(Workshop):
    def finish(self,item,info):
        if info['kind']=='ShaderMaterial' and item['path'] in {f's.{i}.5' for i in range(17,22)}:
            return jewel()
        return super().finish(item,info)


plans={
    '11': (Specimens,'The working models',100.4,'lab/11.blend',None),
    '13': (Assembly,'Enter the hall',125.1,'13-hall.blend',FINGERS),
    '15': (Selecting,'Three measures',152.44,'15-three-measures.blend',REVERSE['16']),
}


def build(key):
    kind,title,at,name,second=plans[key]
    workshop=kind(Stage(key),fresh())
    scene=workshop.build()
    scene.name=key+' · '+title
    if second:
        reverse=next(o for o in scene.objects if o.type=='CAMERA' and o!=scene.camera)
        reframe(reverse,*second,42.)
    scene.camera.name=scene.camera.data.name='A · Moving camera'
    track=motion(scene,key)
    move_camera(scene.camera,track)
    scene['Pose in seconds']=at
    scene.frame_set(frame_of(track,at))
    save(FILES/name)


if __name__=='__main__':
    for code in sys.argv[1:] or plans:
        build(code)
