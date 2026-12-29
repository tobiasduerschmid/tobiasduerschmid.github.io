"""A local, keyable cast and camera over linked high-resolution set geometry."""

import os
from pathlib import Path

import bpy

from assemble import group
from choreography import move
from coordinates import local


def set_look(scene, source):
    scene.render.engine='CYCLES'
    scene.world=source.world
    for prop in ('view_transform','look','exposure'):
        setattr(scene.view_settings,prop,getattr(source.view_settings,prop))
    for prop in ('resolution_x','resolution_y','resolution_percentage','fps'):
        setattr(scene.render,prop,getattr(source.render,prop))
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGB'
    scene.render.image_settings.color_depth='16'
    for prop in ('samples','use_denoising','adaptive_threshold','max_bounces','diffuse_bounces',
                 'glossy_bounces','transparent_max_bounces','volume_bounces','sample_clamp_indirect',
                 'preview_samples','use_preview_denoising'):
        setattr(scene.cycles,prop,getattr(source.cycles,prop))
    if source.compositing_node_group:
        scene.use_nodes=True
        tree=source.compositing_node_group.copy()
        scene.compositing_node_group=tree
        for channel in tree.nodes:
            if channel.type=='R_LAYERS':channel.scene=scene


class Cast:
    """Retain collection names, parent-relative poses and per-instance indices."""

    def __init__(self,scene,master,accept=None,prefix='',setup=True):
        self.scene=scene
        self.parts={}
        self.ids={}
        self.instances={}
        with bpy.data.libraries.load(str(master),link=True) as (source,linked):
            linked.scenes=list(source.scenes)
        source=linked.scenes[0]
        if setup:set_look(scene,source)
        for collection in source.collection.children:
            subset=[o for o in collection.objects if not accept or accept(o)]
            if not subset:continue
            rack=group(scene,prefix+collection.name)
            for original in subset:
                if original not in self.parts:
                    body=original.copy()
                    if original.type in {'LIGHT','CAMERA'}:body.data=original.data.copy()
                    path=original.get('stage_id')
                    if path:self.ids[path]=body
                    if 'element' in original and original.parent:
                        key=original.parent.get('stage_id')
                        self.instances[key,original['element']]=body
                    self.parts[original]=body
                rack.objects.link(self.parts[original])
        for original,body in self.parts.items():
            if original.parent:body.parent=self.parts.get(original.parent)
        if setup and source.camera in self.parts:
            scene.camera=self.parts[source.camera]
        bpy.context.view_layer.update()

    def animate(self,rows):
        """Visibility is inherited in the player but applies per object in Cycles."""
        recorded=0
        for row in rows:
            body=self.ids.get(row['path'])
            if not body:continue
            transform(body,row)
            if not any(k in row for k in ('beam','pigment','wave','brineTime')):continue
            if not body.active_material:continue
            material=independent_material(body)
            for node in material.node_tree.nodes:
                if node.type=='VOLUME_PRINCIPLED' and row.get('beam'):
                    field=node.inputs['Emission Color']
                elif node.type=='EMISSION' and row.get('pigment'):
                    field=node.inputs['Color']
                elif node.type=='BSDF_PRINCIPLED' and row.get('pigment'):
                    field=node.inputs['Emission Color']
                else:continue
                if field.is_linked:continue
                for frame,*rgb in row.get('beam',row.get('pigment')):
                    put(field,frame,(*rgb,1.))
            if 'wave' in row:
                animate_spectrum(material,row['wave'])
                recorded+=1
            if 'brineTime' in row:animate_reflections(material,row)
        if recorded:print('Moving wave fields:',recorded)


def transform(body,row):
    for frame,*numbers in row.get('basis',[]):
        move(body,frame,local(numbers),scale=True)
    if row.get('visible'):
        affected=[body]+list(body.children_recursive)
        for frame,on in row['visible']:
            for obj in affected:
                obj.hide_render=obj.hide_viewport=not on
                obj.keyframe_insert('hide_render',frame=frame)
                obj.keyframe_insert('hide_viewport',frame=frame)
    if body.type=='LIGHT':
        for frame,power in row.get('power',[]):
            body.data.energy=power*body['watts per unit']
            body.data.keyframe_insert('energy',frame=frame)
        for frame,*colour in row.get('colour',[]):
            body.data.color=colour
            body.data.keyframe_insert('color',frame=frame)


def independent_material(body):
    slot=body.material_slots[0]
    material=slot.material.copy()
    slot.link='OBJECT'
    slot.material=material
    return material


def put(socket,frame,value):
    socket.default_value=value
    socket.keyframe_insert('default_value',frame=frame)


def animate_spectrum(material,values):
    """Drive the two envelopes already evaluated from path length on every ray."""
    nodes=material.node_tree.nodes
    by_label={n.label:n for n in nodes if n.label}
    front=by_label['Age of this ray'].inputs[0]
    colour=by_label['Change in the medium'].inputs[0]
    energy=by_label['Scattered light'].inputs['Strength'].links[0].from_node.inputs[0]
    # The other free subtraction with optical distance on its right is the
    # trailing front. Both distances are measured along this ray, in metres.
    tail=next(n for n in nodes if n.type=='MATH' and n.operation=='SUBTRACT'
              and not n.inputs[0].is_linked and n.inputs[0].default_value<0.
              and n.inputs[1].is_linked)
    tail.label='Age of the trailing edge'
    for frame,age,holds,melt,top,power,number,quiet in values:
        put(front,frame,age)
        put(tail.inputs[0],frame,age-holds)
        put(colour,frame,melt)
        put(energy,frame,top*power*(1.+number*(quiet-1.)))


def animate_reflections(material,row):
    tree=material.node_tree
    images=[n for n in tree.nodes if n.type=='TEX_IMAGE' and n.image
            and n.image.name.startswith('listeners-ripples')]
    for layer,image in enumerate(images):
        uv=image.inputs['Vector']
        if not uv.is_linked:continue
        current=tree.nodes.new('ShaderNodeVectorMath')
        current.operation='ADD'
        current.label='Drift of current '+str(layer+1)
        current.location=image.location.x-230,image.location.y+180
        tree.links.new(uv.links[0].from_socket,current.inputs[0])
        tree.links.new(current.outputs[0],uv)
        for frame,t in row['brineTime'][::len(row['brineTime'])-1]:
            put(current.inputs[1],frame,((-.006,.011,.014)[layer%3]*t,-.004*t,0))
    if 'flux' in row:
        for node in tree.nodes:
            if node.type!='BSDF_PRINCIPLED':continue
            strength=node.inputs['Emission Strength']
            if strength.is_linked:continue
            for frame,gain in row['flux']:put(strength,frame,.021+.94*gain)


def save_links(path):
    path=Path(path)
    path.parent.mkdir(parents=True,exist_ok=True)
    bpy.context.preferences.filepaths.save_version=0
    for library in bpy.data.libraries:
        source=bpy.path.abspath(library.filepath)
        library.filepath='//'+os.path.relpath(source,path.parent)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.region_3d.view_perspective='CAMERA'
                space.camera=bpy.context.scene.camera
                space.overlay.show_overlays=False
    bpy.ops.wm.save_as_mainfile(filepath=str(path),compress=True,relative_remap=False)
    print(path,round(path.stat().st_size/1048576,2),'MiB')
