"""The existing coral, sand, refraction and shafts with a changing tide."""
import math
from stagecraft import linked, group, rig, xyz
from animals import solo, school


def sun_track(shelf,layer,frames):
    """Local animation on the lamp. Keep the linked library read only."""
    for source in layer.objects:
        if source.type!='LIGHT' or source.data.type!='SUN':
            shelf.objects.link(source)
            continue
        lamp=rig(shelf,source.name,source.data.copy())
        lamp.rotation_mode='QUATERNION'
        scale=source.data.energy/frames[0]['keyPower']
        for row in frames:
            direction=xyz(row['toSun'])
            lamp.location=direction*source.location.length
            lamp.rotation_quaternion=direction.to_track_quat('Z','Y')
            lamp.data.energy=scale*row['keyPower']
            lamp.data.color=row['keyColour']
            for key in ('location','rotation_quaternion'):
                lamp.keyframe_insert(data_path=key,frame=row['f'])
            for key in ('color','energy'):
                lamp.data.keyframe_insert(data_path=key,frame=row['f'])


def bend_ray(ray,frames):
    from mathutils import Vector
    # Each unit cylinder ends at Z = 1. Keep that upper endpoint exactly
    # on the interface while the refracted shaft moves over the sand.
    rotation=ray.rotation_euler.to_quaternion()
    axis=rotation @ Vector((0.,0.,1.))
    anchor=ray.location+axis*ray.scale.z
    height=ray.scale.z*axis.z
    ray.rotation_mode='QUATERNION'
    for row in frames:
        direction=xyz(row['toSun']).normalized()
        ray.scale.z=height/direction.z
        ray.location=anchor-direction*ray.scale.z
        ray.rotation_quaternion=axis.rotation_difference(direction) @ rotation
        for key in ('rotation_quaternion','location','scale'):
            ray.keyframe_insert(data_path=key,frame=row['f'])


def reef(scene,take,creature):
    stock=linked('lagoon/17-day.blend',lambda name:int(name[:2])>=7)
    water=group(scene,'10 · Refracted light')
    frames=take['view']
    tracked='toSun' in frames[0]
    for name,layer in stock.items():
        if tracked and name.startswith('90 '):
            sun_track(water,layer,frames)
            continue
        if not name.startswith(('10 ','12 ')):
            scene.collection.children.link(layer)
            continue
        # In the linked master the refraction net and its physical shafts
        # each span many metres around camera. Wind advances this whole field.
        wave=name.startswith('10 ')
        body=rig(water,'Sliding meniscus' if wave else 'Rays in the water')
        if wave:
            body.instance_type='COLLECTION'
            body.instance_collection=layer
        else:
            # Preserve each shaft's tint when the nine positions travel.
            # Instancing their collection replaces Object Info colour.
            for source in layer.objects:
                ray=rig(water,source.name,source.data,body)
                ray.matrix_basis=source.matrix_basis
                if tracked: bend_ray(ray,frames)
                ray.display_type='WIRE'
                ray.color=(*[.84*v for v in source.color[:3]],1.)
        if tracked and not wave: continue
        for row in frames:
            t=row['f']/24.-181.50
            if wave:
                body.location=(.17*t,.036*t,.008*math.sin(2*t))
            else:
                body.location=(.098*math.sin(.83*t),.114*math.sin(1.21*t),0)
            body.keyframe_insert(data_path='location',frame=row['f'])
    for node in scene.world.node_tree.nodes:
        if node.type=='MIX_RGB':
            node.inputs[1].default_value=(.020,.14,.37,1.)
            node.inputs[2].default_value=(.003,.083,.141,1.)
    scene.view_settings.exposure=.15
    for i,pose in enumerate(take['view'][0]['swimmers']):
        if 'matrices' in pose:
            school(scene,take,i,'Gold school' if pose['bronze']>.5 else 'Silver school')
        else:
            solo(scene,take,i,'Copper' if pose['bronze']>.91 else 'Amber',creature)
    scene.frame_set(round(181.5*24))
