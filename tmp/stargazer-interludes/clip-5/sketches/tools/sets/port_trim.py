"""Flush fittings inside the observation window. All dimensions in window-local metres."""
from math import pi
from pathlib import Path
import sys
import numpy as np
import bpy

if __name__=='__main__':
    sys.path.insert(0,str(Path(__file__).resolve().parent/'lounge'))
from studio import cells, surface, pbr

COATS = {'Sill steel': (0x8494b0,.304,.80), 'Sill bronze': (0xab7d47,.363,.78),
         'Sill seating': (0x131a27,.561,.27)}


def positions():
    # Only the vertical returns, radiused shoulders and lintel take screws.
    # The entire bottom quarter remains free for the lamp and Sophia's hand.
    points=[(x,.757) for x in np.linspace(-.892,.892,15)]
    for side in (-1,1):
        points.extend((side*1.293,y) for y in np.linspace(-.363,.353,7))
        for a in np.linspace(.074,pi/2-.133,5):
            points.append((side*(.947+.346*np.cos(a)),.411+.346*np.sin(a)))
    return np.array(points)


def turned(name,profile,sides):
    places=positions()
    yaw=np.arange(sides)*2*pi/sides+np.arange(len(places))[:,None]*1.372
    circle=np.stack([np.cos(yaw),np.sin(yaw)],axis=-1)
    points=np.zeros((len(places),len(profile),sides,3))
    for j,(r,h) in enumerate(profile):
        points[:,j,:,:2]=places[:,None,:]+circle*r*.001
        points[:,j,:,2]=.086+h*.001
    faces=cells(len(profile),sides)
    faces=faces[None,:,:]+(len(profile)*sides*np.arange(len(places)))[:,None,None]
    return surface(name,points,faces.reshape(-1,4))


def hardware():
    yield 'Sill seating',turned('Counterseat',[(15,-.7),(14.9,.07),(13.5,.68),(9,.81),(.01,.79)],24)
    yield 'Sill bronze',turned('Ferrule',[(12.5,.4),(12.3,.85),(11.6,1.47),(10.4,1.44),(10.,.76)],24)
    yield 'Sill steel',turned('Tension bolt',[(8.8,.4),(8.8,2.),(7.8,3.1),(3.3,3.1),(2.9,1.)],18)
    yield 'Sill seating',turned('Hex socket',[(3.6,2.4),(3.6,3.14),(.01,3.15)],6)
    # Rolled wire sets a fine, discontinuous highlight inside the blue guide.
    path=[]
    for side in (-1,1):
        a=np.r_[np.full(2,0.),np.linspace(.025,pi/2,35)]
        y=np.array([-.46,.411]+[.411]*35)
        normal=np.stack([side*np.cos(a),np.sin(a),0*a],axis=-1)
        middle=np.stack([0*a+side*.947,y,0*a+.086],axis=-1)+.315*normal
        path.append((middle,normal))
    p,n=[np.concatenate([path[1][i],path[0][i][::-1]]) for i in (0,1)]
    t=np.arange(10)[:,None,None]*pi/5
    wire=p+.00213*(np.cos(t)*n+np.sin(t)*[0,0,1])
    faces=cells(len(p),10)
    yield 'Sill bronze',surface('Inlaid trim',wire.transpose(1,0,2),faces[:,::-1])


def install(shelf):
    handle=next(o for o in shelf.objects if o.type=='EMPTY' and o.name.startswith('Window'))
    if any(o.get('pressure fitting') for o in shelf.objects):
        return
    materials={}
    for key,mesh in hardware():
        if key not in materials:
            rgb,rough,metal=COATS[key]
            materials[key]=pbr(key,dict(color=rgb,rough=rough,metal=metal,grain=316,light=0,alpha=1))
        mesh.materials.append(materials[key])
        obj=bpy.data.objects.new(mesh.name,mesh)
        obj['pressure fitting']=True
        obj.parent=handle
        shelf.objects.link(obj)


def export(folder):
    from pack import pack
    props,materials,objects={},{},{}
    for key,mesh in hardware():
        rgb,rough,metal=COATS[key]
        materials[key]=dict(color=rgb,rough=rough,metal=metal)
        obj=bpy.data.objects.new(mesh.name,mesh)
        bpy.context.scene.collection.objects.link(obj)
        props[obj.name]=key
        objects[obj.name]=obj
    bpy.context.view_layer.update()
    pack('port-trim',objects,dict(groups={'Inside the frame':props},finishes=materials),folder=folder)


if __name__=='__main__':
    export(Path(__file__).resolve().parents[2]/'assets/clip5/homecoming')
