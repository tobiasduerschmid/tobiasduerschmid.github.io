"""The existing coral, sand, refraction and shafts with a changing tide."""
import math
from stagecraft import linked, group, rig
from animals import solo, school


def reef(scene,take,creature):
    stock=linked('lagoon/17-day.blend',lambda name:int(name[:2])>=7)
    water=group(scene,'10 · Refracted light')
    for name,layer in stock.items():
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
                ray.display_type='WIRE'
                ray.color=(*[.84*v for v in source.color[:3]],1.)
        for row in take['view']:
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
