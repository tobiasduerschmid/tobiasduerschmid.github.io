"""Falling drops and overlapping capillary waves from the film's particle clock."""
import json
import bpy
import numpy as np
from workshop import CACHE, native, colour, cells
from coordinates import positions
from studio import surface
from optics import Graph


def water(drop):
    colour_code,rough,metal=(0x7395ad,.049,.29) if drop else (0x263744,.138,.31)
    g=Graph('Spray' if drop else 'Runoff',colour(colour_code),rough,metal)
    g.set('IOR',1.332)
    g.set('Coat Weight',1.)
    g.set('Coat Roughness',.039 if drop else .063)
    if drop:
        g.set('Transmission Weight',.52)
        side=g.node('LayerWeight').outputs['Facing']
        g.illuminate((.17,.32,.52),g.math('POWER',side,3.))
    return g.finish()


def trajectory(shelf,title,material,origin,entries,geometry,faces):
    first=geometry(entries[0])
    mesh=surface(title,first,faces)
    mesh.materials.append(material)
    obj=bpy.data.objects.new(title,mesh)
    shelf.objects.link(obj)
    obj.location=native(origin)
    basis=obj.shape_key_add(name='Receiver')
    keys=mesh.shape_keys
    keys.use_relative=False
    obj['First contact']=entries[0]['f']
    obj['Final contact']=entries[-1]['f']
    for i,entry in enumerate(entries):
        key=basis if not i else obj.shape_key_add(name='Exposure %05d'%entry['f'],from_mix=False)
        if i:
            points=positions(geometry(entry))
            key.data.foreach_set('co',np.ascontiguousarray(points.ravel(),dtype=np.float32))
        key.interpolation='KEY_LINEAR'
        keys.eval_time=key.frame
        keys.keyframe_insert(data_path='eval_time',frame=entry['f'])


def spray(shelf,title,origin,material,action):
    rows,sides=6,8
    elevation=np.linspace(np.pi/2,-np.pi/2,rows)
    yaw=np.arange(sides)*2*np.pi/sides
    pitch,azimuth=np.meshgrid(elevation,yaw,indexing='ij')
    drop=np.stack((np.cos(pitch)*np.cos(azimuth),np.sin(pitch),
                   np.cos(pitch)*np.sin(azimuth)),axis=2).reshape(-1,3)
    count=action['count']
    faces=cells(rows,sides)[None,:,:]+(rows*sides*np.arange(count))[:,None,None]
    def flight(frame):
        # One stable slot for each flight, including the secondary splash.
        active=frame['drops']
        events=np.zeros((count,6))
        events[:,1]=-2.
        if active: events[[int(i) for i in active]]=list(active.values())
        return (events[:,None,:3]+events[:,None,3:]*drop).reshape(-1,3)
    trajectory(shelf,title,material,origin,action['frames'],flight,faces.reshape(-1,4))


def jets(shelf,title,origin,material,frames,deck):
    # Older exposure caches represented the entire flow with drops.
    if not frames or 'streams' not in frames[0]:
        return
    first=frames[0]['streams']
    count,rows,sides=len(first),len(first[0]),14
    angles=np.arange(sides)*2*np.pi/sides
    ring=np.stack([np.cos(angles),np.zeros(sides),np.sin(angles)],axis=-1)
    # When a jet runs out it contracts into the water near its last impact.
    tips=np.array([next(f['streams'][i][-1][:3] for f in reversed(frames)
                        if f['streams'][i]) for i in range(count)])
    tips[:,1]=deck-.001
    def shape(frame):
        points=np.zeros((count,rows,4))
        for index,segments in enumerate(frame['streams']):
            if segments: points[index]=segments
            else: points[index,:,:3]=tips[index]
        return (points[:,:,None,:3]+ring*points[:,:,None,3:]).reshape(-1,3)
    faces=cells(rows,sides)[None,:,:]+(rows*sides*np.arange(count))[:,None,None]
    trajectory(shelf,title,material,origin,frames,shape,faces.reshape(-1,4))


def pool(shelf,title,origin,material,action,deck):
    rows,sides=79,208
    v,a=np.meshgrid(np.linspace(.00001,1.,rows),np.arange(sides)*2*np.pi/sides,indexing='ij')
    r=v*(1.+.033*np.sin(13*a)+.014*np.sin(31*a+.65)+.011*np.sin(55*a))
    x,z=1.417*r*np.cos(a),.22+1.118*r*np.sin(a)
    floor=deck+.00021*np.sin(27*a+16*v)*v+.00087*v**48
    def residue(frame):
        y=floor.copy()
        for u,w,radius,height in frame['waves']:
            dx,dz=x-u,z-w
            near=(abs(dx)<radius+.134)&(abs(dz)<radius+.134)
            wave=np.hypot(dx[near],dz[near])-radius
            y[near]+=height*.31*np.cos(185*wave)*np.exp(-41*np.abs(wave))
        return np.stack((x,y,z),axis=-1).reshape(-1,3)
    trajectory(shelf,title,material,origin,action['frames'],residue,cells(rows,sides))


def build(shelf,origins):
    movement=json.loads((CACHE/'gravity.json').read_text())
    droplets,pan=water(True),water(False)
    for i,(origin,action) in enumerate(zip(origins,movement['washes'],strict=True)):
        spray(shelf,'Water from probe %d'%(i+1),origin,droplets,action)
        jets(shelf,'Streams from probe %d'%(i+1),origin,droplets,action['frames'],movement['deck'])
        pool(shelf,'Reflections %d'%(i+1),origin,pan,action,movement['deck'])
