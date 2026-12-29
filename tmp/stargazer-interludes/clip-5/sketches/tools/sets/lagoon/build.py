"""Build the Paradise lagoon as linked, editable 3D collections and two marks."""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]
import bpy
from coordinates import Stage, FILES, camera
from assemble import Workshop, fresh, save
from blocking import export
import tide
import reef
import fins
import sunlit

DAY = '17-day'
HERO = {11,17,23,24}
NAMES = {2:'Tidal bottom',11:'Amber • scales',17:'Copper • scales',
         23:'Gold school',24:'Silver school'}


def fish_part(slot):
    if not slot:
        return 'Scales'
    side = 'Right' if slot > 14 else 'Left'
    part = ((slot-1)%14)+1
    return side+' • '+{1:'sclera',2:'iris',3:'pupil',4:'catchlight',5:'gill',6:'lip',7:'fin'}.get(part,'fin ray')


def part_name(item, info):
    key = item.get('material')
    if item['type']=='DirectionalLight':return '90 • Sun', 'Lagoon sun'
    if key==2:return '08 • Sand',NAMES[key]
    if info.get('kind')=='living':
        name=reef.NAMES[info['species']]
        return '07 • Reef • '+name,name
    if key in (23,24):return '04 • Schools',NAMES[key]
    if item['path'].startswith(('s.59','s.60')):
        left = item['path'].startswith('s.59')
        name = 'Amber' if left else 'Copper'
        group = ('02 • ' if left else '01 • ')+name
        return group,name if item['type']=='Group' else name+' • '+fish_part(int(item['path'].split('.')[-1]))
    return '90 • Sun', 'Solar aim'


class Lagoon(Workshop):
    def __init__(self,stage,scene):
        super().__init__(stage,scene)
        self.department=None

    def container(self,label):
        return super().container(self.department or label)

    def add(self,i,item):
        info = self.data['materials'][item['material']] if 'material' in item else {}
        if item['type'] in ('Scene','Points','HemisphereLight') or info.get('kind')=='ShaderMaterial':
            return
        self.department, name = part_name(item,info)
        super().add(i,dict(item, name=name))
        self.department=None

    def finish(self,item,info):
        key=item['material']
        if key not in self.coats:
            if key==2: mat=tide.sand()
            elif info.get('kind')=='living': mat=reef.tissue(info)
            elif key in HERO: mat=fins.scales(key)
            else: mat=fins.eye_and_fin(key,info)
            self.coats[key]=mat
        return self.coats[key]

    def geometry(self,item,info,name):
        key=item['material']
        desc=self.data['meshes'][item['mesh']]
        if key==2: mesh=tide.bed_mesh(self.stage,desc)
        elif info.get('kind')=='living': mesh=reef.colony(self.stage,name,info,desc)
        elif key in HERO: mesh=fins.body(self.stage,name,key,desc)
        else: return super().geometry(item,info,name)
        mesh.materials.append(self.finish(item,info))
        return mesh

    def cameras(self,lens):
        rack=self.container('00 • Cameras')
        hero=camera(self.scene,rack,lens,'A • In the shallows')
        camera(self.scene,rack,dict(lens,fov=50.5),'B • Among the shoal',
               ([.536,.994,2.743],[.233,1.226,1.36]))
        bpy.context.view_layer.objects.active=hero
        hero.select_set(True)
        for screen in bpy.data.screens:
            for area in screen.areas:
                if area.type=='VIEW_3D':
                    space=area.spaces.active
                    space.overlay.show_overlays=False
                    space.region_3d.view_perspective='CAMERA'
                    space.region_3d.view_camera_zoom=10
                    space.shading.color_type='MATERIAL'

    def ocean(self):
        sun=next(o for o in self.objects.values() if o.type=='LIGHT' and o.data.type=='SUN')
        sun.data.energy *= 1.74
        sun['watts per unit'] *= 1.74
        sun.data.angle=.018
        where=sun.location.normalized()
        sunlit.free_surface(self.container('10 • Waves'),where)
        sunlit.seawater(self.container('11 • Water'))
        sunlit.light_paths(self.container('12 • Light shafts'),where)

    def build(self):
        super().build()
        self.ocean()
        self.scene.cycles.use_light_tree=False
        self.scene.cycles.max_bounces=3
        self.scene.cycles.diffuse_bounces=1
        self.scene.cycles.volume_max_steps=72
        self.scene.cycles.volume_step_rate=3.
        self.scene.render.use_simplify=True
        self.scene.cycles.texture_limit_render='2048'
        self.scene.view_settings.exposure=.15
        for material in bpy.data.materials:
            material.cycles.emission_sampling='NONE'
        return self.scene


if __name__=='__main__':
    scene=fresh()
    scene.name='Paradise • High sun'
    shop=Lagoon(Stage(DAY),scene)
    shop.build()
    export(scene)
    save(FILES/'lagoon'/'17-day.blend')
