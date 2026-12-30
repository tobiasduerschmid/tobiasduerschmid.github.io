"""Key the operator, moving lantern, hands and wings at film time in Blender."""
import json
import math
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from coordinates import UP, camera, local, matrix, positions, xyz


def move(ob, at, basis):
    loc, q, scale = basis.decompose()
    if ob.rotation_mode == 'QUATERNION' and ob.rotation_quaternion.dot(q)<0:
        q.negate()
    ob.rotation_mode = 'QUATERNION'
    ob.location, ob.rotation_quaternion, ob.scale = loc,q,scale
    for channel in ('location','rotation_quaternion','scale'):
        ob.keyframe_insert(data_path=channel, frame=at)


def lens(scene, shelf, original, view, title):
    taking = camera(scene,shelf,original,title)
    data = taking.data
    for event in view:
        frame = event['f']
        move(taking,frame,UP @ matrix(event['world']))
        data.lens = 18 / (original['aspect']*math.tan(math.radians(event['fov'])/2))
        data.keyframe_insert(data_path='lens',frame=frame)
        data.dof.focus_distance = max(.05,event['focus'])
        data.dof.aperture_fstop = max(1.8,.91/max(.03,event['aperture']))
        data.dof.keyframe_insert(data_path='focus_distance',frame=frame)
        data.dof.keyframe_insert(data_path='aperture_fstop',frame=frame)
    scene.camera = taking
    return taking


def place(ob, sequence):
    previous = None
    for step in sequence:
        frame = step['f']
        if 'm' in step:
            pose = local(step['m'])
            if not step.get('on',True):
                pose = pose @ Matrix.Scale(.00001,4)
            if ob.type=='LIGHT' and ob.data.type=='SPOT':
                target = xyz(step['to'])
                if ob.parent:
                    target = ob.parent.matrix_world.inverted() @ target
                pose = Matrix.Translation(pose.translation) @ (target-pose.translation).to_track_quat('-Z','Y').to_matrix().to_4x4()
            if ob.type!='LIGHT' or ob.data.type!='SUN':
                move(ob,frame,pose)
        if 'instance' in step:
            move(ob.children[0],frame,local(step['instance']))
        if 'power' in step and ob.type=='LIGHT':
            ob.data.energy = step['power']*ob['watts per unit']
            ob.data.keyframe_insert(data_path='energy',frame=frame)
        if ('pulse' in step or 'coat' in step) and ob.type=='MESH':
            tree=ob.data.materials[0].node_tree
            for prop,title in [('pulse','Breath'),('grown','Growth front'),('coat','Juvenile coat')]:
                if prop not in step: continue
                node=tree.nodes.get(title)
                if not node: continue
                value = node.outputs[0]
                value.default_value = step[prop]
                value.keyframe_insert(data_path='default_value',frame=frame)


class Performance:
    def __init__(self, stage):
        self.stage = stage
        self.track = json.loads((stage.folder/'performance.json').read_text())
        self.path = stage.folder/'performance.bin'
        self.raw = np.memmap(self.path,mode='r',dtype='u1') if self.path.stat().st_size else None

    def position(self, record):
        offset, length = record['block']
        xyzs = np.frombuffer(self.raw,dtype='<i2',count=length//2,offset=offset)
        return positions(xyzs.astype('f4')/7400.)

    def bend(self, ob, states):
        # Remove the normals of the held pose, while retaining the tailored
        # skin UVs. Blender now recomputes surface normals after deformation.
        mesh=ob.data
        split=mesh.attributes.get('custom_normal')
        if split is not None: mesh.attributes.remove(split)
        for i,item in enumerate(states):
            frame=item['f']
            key=ob.shape_key_add(name='Pose %05d'%frame,from_mix=False)
            keys=mesh.shape_keys
            keys.use_relative=False
            key.interpolation='KEY_CARDINAL'
            key.data.foreach_set('co',self.position(item).ravel())
            keys.eval_time=key.frame
            keys.keyframe_insert(data_path='eval_time',frame=frame)
        ob['key poses']=len(states)

    def animate(self, workshop):
        scene=workshop.scene
        bpy.context.view_layer.update()
        refs={item['path']:workshop.objects[i] for i,item in enumerate(self.stage.info['items']) if i in workshop.objects}
        for path in self.track['parts']:
            ob=refs.get(path['path'])
            if ob is None: continue
            place(ob,path['keys'])
            if path.get('poses') and ob.type=='MESH':
                self.bend(ob,path['poses'])
        return self.cameras(scene,workshop.container('00 · Camera'))

    def cameras(self, scene, shelf):
        for frame,name in self.track['cues']:
            scene.timeline_markers.new(name,frame=frame)
        scene.render.fps=self.track['fps']
        scene.frame_start=self.track['start']
        scene.frame_end=self.track['end']
        cam=lens(scene,shelf,self.stage.info['lens'],self.track['view'],'Dolly · '+self.track['cues'][0][1])
        scene.frame_set(self.track['preview'])
        for screen in bpy.data.screens:
            for area in screen.areas:
                if area.type!='VIEW_3D': continue
                space=area.spaces.active
                space.region_3d.view_perspective='CAMERA'
                space.region_3d.view_camera_zoom=9
                space.overlay.show_overlays=False
                space.shading.color_type='MATERIAL'
                space.clip_end=max(1000,cam.data.clip_end)
        return cam
