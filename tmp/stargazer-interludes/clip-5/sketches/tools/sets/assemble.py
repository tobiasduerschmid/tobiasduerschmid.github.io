"""Build the Blender master from full geometry. Run from the Clip 5 folder.

sketches/tools/models/blend.sh light sketches/tools/sets/assemble.py 16
"""
import argparse
import sys
from pathlib import Path
import bpy
from mathutils import Matrix, Vector

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
from coordinates import FILES, Stage, camera, local, columns, matrix, surface
from optics import coating, simple, swimmer
from constellations import catalogue, gas, meniscus
from lighting import lamp, look

NAMES={'08':'The old window','12':'The burst','14':'First light','14-whisper':'Afterglow',
       '16':'Trial pools','17-day':'Lagoon','17-night':'The shining sea','22':'Goodbye','26':'Afterwards'}
FINGERS=([1.33,7.56,11.18],[2.75,3.48,6.22])
LANDING=([-5.21,4.52,13.66],[-1.71,3.39,9.98])
REVERSE={'22':LANDING,'26':LANDING,'14':FINGERS,'14-whisper':FINGERS,'16':([1.54,4.86,3.19],[1.12,.69,.94])}


def group(scene,label):
    container=bpy.data.collections.new(label)
    scene.collection.children.link(container)
    return container


def title(item,info):
    if item.get('name'):return item['name']
    desc=info.get('kind',item['type'])
    if desc=='organ':
        return (info.get('faction') or 'Friends').capitalize()+' · School'
    return {'MeshBasicMaterial':'Filament','MeshStandardMaterial':'Ceramic','ShaderMaterial':'Prism',
            'MeshPhysicalMaterial':'Jewel','Object3D':'Pivot','Points':'Plankton'}.get(desc,desc.capitalize())


def classify(item,info,owner):
    if 'light' in item:return '90 · Lamps'
    if item.get('name')=='First light':return '03 · First light'
    if item.get('name')=='Still water':return '06 · Pool'
    if item.get('name')=='The old strand':return '07 · The old strand'
    if item.get('name')=='Three measures':return '03 · Three measures'
    if item.get('name')=='Woven crown':return '05 · Filigree'
    if item.get('name') in {'Small ponds','Test stars','Spiral'}:return '02 · Universes'
    if info.get('faction') or any((item.get('name') or '').startswith(s) for s in ['architects','listeners','skeptics','Friends']):
        return '01 · Builders'
    if owner:return owner
    if item['type']=='Points':return '08 · Suspended particles'
    return '04 · Architecture'


class Workshop:
    def __init__(self,stage,scene):
        self.stage=stage
        self.data=stage.info
        self.scene=scene
        self.meshes={}
        self.coats={}
        self.objects={}
        self.groups={}
        self.containers={}

    def container(self,label):
        if label not in self.groups:
            self.groups[label]=group(self.scene,getattr(self,'prefix','')+label)
        return self.groups[label]

    def finish(self,item,info):
        key=item['material']
        if key not in self.coats:
            name=item.get('name')
            if name=='Open water':
                from other_shore import open_water
                mat=open_water(self.data['lens'])
            elif name=='Still water':
                from pond import still_water
                mat=still_water(active=self.stage.key=='14')
            elif 'wave' in info:
                from firstlight import spectrum
                mat=spectrum(info)
            elif name=='Small ponds': mat=meniscus()
            elif name=='Luminous gas': mat=gas()
            elif info['kind'] in {'nacre','bronze','rock','sand'}: mat=coating(info)
            elif info['kind']=='organ':mat=swimmer(self.stage,info)
            else:mat=simple(info,title(item,info))
            self.coats[key]=mat
        return self.coats[key]

    def geometry(self,item,info,name):
        index=item['mesh'],item['material']
        if index not in self.meshes:
            desc=self.data['meshes'][item['mesh']]
            proto=surface(self.stage,name,desc)
            if proto:
                if 'wave' in info:
                    from firstlight import path_layers
                    path_layers(proto,self.stage,desc)
                proto.materials.append(self.finish(item,info))
            self.meshes[index]=proto
        return self.meshes[index]

    def cluster(self,item,info,parent,collection):
        name=title(item,info)
        proto=self.geometry(item,info,name)
        if not proto:return
        desc=self.data['meshes'][item['mesh']]
        colours=item.get('colors') or desc.get('scaleOf')
        colours=self.stage.read(colours,3) if colours else []
        batch=bpy.data.objects.new(name+' · Array',None)
        batch.empty_display_type='PLAIN_AXES'
        batch.empty_display_size=.05
        collection.objects.link(batch)
        batch.parent=parent
        batch.matrix_basis=local(item['matrix'])
        for index,m in enumerate(self.stage.read(item['instances'],16)):
            if not any(m):continue
            part=bpy.data.objects.new(name+' '+str(index+1).zfill(3),proto)
            collection.objects.link(part)
            part.parent=batch
            part.matrix_basis=local(m)
            if len(colours)>index:
                part.color=(*colours[index],1)
            part['element']=index
        return batch

    def add(self,i,item):
        info=self.data['materials'][item['material']] if 'material' in item else {}
        name=title(item,info)
        owner=self.containers.get(item['parent'])
        if item['type']=='Scene' or name=='lamps':return
        if item['type']=='Points' and not self.data['meshes'][item['mesh']].get('diameter'):return
        parent=self.objects.get(item['parent'])
        label=classify(item,info,owner)
        self.containers[i]=label
        collection=self.container(label)
        if 'light' in item:
            obj=lamp(item,collection,parent)
        elif 'instances' in item:
            obj=self.cluster(item,info,parent,collection)
        elif item['type']=='Points':
            obj=catalogue(self.stage,self.data['meshes'][item['mesh']],name,collection)
        else:
            proto=self.geometry(item,info,name) if 'mesh' in item else None
            obj=bpy.data.objects.new(name,proto)
            if proto is None:obj.empty_display_size=.12
            collection.objects.link(obj)
        if not obj:return
        if 'light' not in item and 'instances' not in item:
            obj.parent=parent
            obj.matrix_basis=local(item['matrix'])
        if 'wave' in info:
            obj.visible_shadow=False
            obj.visible_diffuse=False
            obj.display_type='BOUNDS'
        obj['stage_id']=item['path']
        self.objects[i]=obj

    def add_set(self, label="Reef", accept=None):
        """Add live extras such as a crowd or town. Native lights and cameras stay untouched."""
        self.prefix = label+' · '
        for i,item in enumerate(self.data['items']):
            if 'light' in item:continue
            if accept and not accept(item):continue
            info=self.data['materials'][item['material']] if 'material' in item else {}
            # The water dome, mirror passes and projected lens effects have
            # their own native shaders. The geometry underneath is retained.
            if info.get('kind')=='ShaderMaterial' and item['type']!='Points':continue
            self.add(i,item)
        bpy.context.view_layer.update()
        return self.objects

    def build(self):
        for i,item in enumerate(self.data['items']): self.add(i,item)
        self.scene['study']=self.stage.key
        self.scene['format']='Stargazer · 36 mm · 24 fps'
        look(self.scene,self.stage)
        if self.stage.key in {'14','14-whisper'}:
            from firstlight import illuminate
            illuminate(self)
        if self.stage.key in {'22','26'}:
            for fixture in self.scene.objects:
                if fixture.type=='LIGHT' and fixture.data.energy>43.:
                    fixture.visible_glossy=False
                    fixture.visible_transmission=False
        if self.stage.key=='22':
            from other_shore import heaven
            heaven(self)
        lens=self.data['lens']
        self.cameras(lens)
        bpy.context.view_layer.update()
        for ob in self.scene.objects:
            ob['start']=columns(ob.matrix_basis)
        return self.scene

    def cameras(self,lens):
        rack=self.container('00 · Cameras')
        hero=camera(self.scene,rack,lens,'A · Story')
        eye=matrix(lens['world'])
        focus=lens.get('focus') or 6
        point=eye@Vector((0,0,-focus))
        side=eye@Vector((.55*focus,.086*focus,-.21*focus))
        reverse=REVERSE.get(self.stage.key,(side,point))
        camera(self.scene,rack,lens,'B · Across',reverse)
        for screen in bpy.data.screens:
            for area in screen.areas:
                if area.type!='VIEW_3D':continue
                space=area.spaces.active
                space.overlay.show_overlays=False
                space.region_3d.view_perspective='CAMERA'
                space.region_3d.view_camera_zoom=9
                space.shading.color_type='MATERIAL'
                space.shading.show_cavity=True
                space.shading.cavity_type='WORLD'
                space.clip_end=max(lens['far'],1000)
        bpy.context.view_layer.objects.active=hero
        hero.select_set(True)


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def save(filepath):
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.file.pack_all()
    filepath.parent.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(filepath),compress=True,relative_remap=True)
    print(filepath,filepath.stat().st_size//(1024*1024),'MiB')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('key',choices=list(NAMES))
    parser.add_argument('--study',action='store_true',help='Write an isolated rehearsal scene in the modelling cache')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else None)
    stage=Stage(args.key)
    scene=fresh()
    scene.name=args.key+' · '+NAMES[args.key]
    workshop=Workshop(stage,scene)
    workshop.build()
    name=args.key+'-'+NAMES[args.key].lower().replace(' ','-')+'.blend'
    save((stage.folder if args.study else FILES)/name)
