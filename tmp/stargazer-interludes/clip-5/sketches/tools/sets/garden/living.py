"""Editable action layered over the linked garden and city meshes."""
import bpy
from math import pi
import numpy as np
from coordinates import local
from performance import place,move


def copy_prop(group,name,template,*,editable=False):
    data = template.data
    if editable and data:
        data = data.copy()
    prop = bpy.data.objects.new(name,data)
    prop.matrix_basis = template.matrix_basis
    if template.type=='MESH':
        prop.visible_shadow = template.visible_shadow
    group.objects.link(prop)
    return prop


def key_visibility(ob,samples):
    previous = None
    for event in samples:
        on = event['on']
        if on==previous:
            continue
        previous = on
        ob.hide_render = not on
        ob.hide_viewport = not on
        for key in ('hide_render','hide_viewport'):
            ob.keyframe_insert(data_path=key,frame=event['f'])


def light(group,template,part):
    lamp = copy_prop(group,part['key'],template,editable=True)
    lamp['watts per unit'] = lamp.data['power_scale']
    place(lamp,part['keys'])
    if lamp.data.type=='SPOT':
        for key in part['keys']:
            lamp.data.spot_size = key['angle']*2.
            lamp.data.keyframe_insert(data_path='spot_size',frame=key['f'])


def bent(mesh,step,channel):
    block = mesh.data.shape_keys.key_blocks[channel]
    for key in step:
        if 'fold' not in key:
            continue
        block.value = key['fold'][channel-1]
        block.keyframe_insert(data_path='value',frame=key['f'])


def open_and_close(flower,step):
    if not flower.data.shape_keys:
        return
    bent(flower,step,1)
    bent(flower,step,2)


def field(group,template,models,tracks):
    """A single pair of opening keys drives all the linked heads of one cultivar."""
    shared = {}
    times = {part['key']:part['keys'] for part in tracks if part['type']=='field'}
    for pose in template.objects:
        key = pose['garden_model']
        if key not in shared:
            prop = copy_prop(group,key,models[key],editable=True)
            shared[key] = prop
            open_and_close(prop,times[key])
        else:
            prop = copy_prop(group,key,shared[key])
        prop.matrix_basis = pose.matrix_basis


def plant(group,specimen,part):
    flower = copy_prop(group,part['key'],specimen,editable=True)
    step = part['keys']
    for key in step:
        move(flower,key['f'],local(key['m']))
    key_visibility(flower,step)
    open_and_close(flower,step)


def fish(group,sample,part):
    item = copy_prop(group,part['key'],sample,editable=True)
    keys = part['keys']
    key_visibility(item,keys)
    item.shape_key_add(name='Straight')
    # Two quadrature samples of a bend. The wave increases in amplitude
    # from the gill to the trailing fin, exactly as in film-garden-shoals.
    points = np.empty((len(item.data.vertices),3),dtype='f4')
    item.data.vertices.foreach_get('co',points.ravel())
    x = np.maximum(0.,.31-points[:,0])
    for j,phase in enumerate((0.,pi/2.)):
        bend = item.shape_key_add(name=('Sweep','Recovery')[j],from_mix=False)
        bend.slider_min = -1.
        turn = points.copy()
        turn[:,1] -= .233*x*x*np.sin(phase+4.2*x)
        bend.data.foreach_set('co',turn.ravel())
        for step in keys:
            if step['on']:
                bend.value = step['fold'][j]
                bend.keyframe_insert(data_path='value',frame=step['f'])
    for step in keys:
        if step['on']:
            move(item,step['f'],local(step['m']))


def actor(group,template,part,player):
    """Copy the accessories locally and retain their calibrated offsets from the body."""
    cast = copy_prop(group,part['key'],template)
    place(cast,part['keys'])
    for child in template.children:
        active = child.name.startswith('Swimmer')
        copy = copy_prop(group,child.name,child,editable=active)
        copy.parent = cast
        if not active:
            continue
        if part['poses'][0]['block'][1] != len(copy.data.vertices)*6:
            raise ValueError(f'Body topology has changed for {cast.name}')
        player.bend(copy,part['poses'])
        copy['position source'] = 'Clip 5 vertex pose'


def families(group,people,parts):
    clusters = sorted((obj for obj in people.children if 'School' in obj.name),key=lambda obj:obj.name)
    members = {(i,k):ob for i,cluster in enumerate(clusters) for k,ob in enumerate(cluster.children)}
    for part in parts:
        if part['type']!='background':
            continue
        at = tuple(map(int,part['key'].split('-')))
        item = copy_prop(group,'Family '+part['key'],members[at])
        place(item,part['keys'])
