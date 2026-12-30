"""Bake the optional pose coefficients without opening or changing the original templates."""
import json
from pathlib import Path
import sys
import bpy
import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parent))
from crew import IDENTITIES,load,read
from cast_source import ARCHIVE
from cast_seated import package,set_controls,correction
from assemble_cast import surface
from seat_solve import pose
from seat_contact import Fit


def contacts(member,marks,report):
    a,b = read(member.key)['seam'].T
    skin = surface(member.body)
    error = np.linalg.norm(surface(member.head)[a]-skin[b],axis=1).max()
    if error>.000005:
        raise ValueError('The seated shoulder join moved')
    clearance = np.min([list(Fit(item,marks).probe()) for item in [member.body,*member.wardrobe]],axis=0)
    report['clearance'] = clearance.tolist()
    report['wrist'] = []
    for side in 'lr':
        x,y,z = member.rig.pose.bones['hand_'+side].head
        report['wrist'].append([x,z+marks['origin'][1],-y])
    print(member.key,'seat, table, toe, heel (mm) by side',np.round(clearance*1000,2).tolist(),
          'shoulder gap',error,flush=True)
    if 'mug' in marks:
        x,y,z = marks['mug']
        floor = skin[:,2]+marks['origin'][1]
        skin_gap = np.hypot(skin[:,0]-x,skin[:,1]+z)-.045
        distance = np.min(skin_gap[(floor>y)&(floor<y+.111)])
        print(member.key,'mug gap in mm',distance*1000,flush=True)
        if not -.0001<=distance<=.001:
            raise ValueError('The fingers missed the cup wall')
    return clearance


def assemble(key,*,directory=ARCHIVE):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    actor = load(bpy.context.scene,key,directory=directory)
    bpy.context.view_layer.update()
    skull = surface(actor.head)
    bones,marks = pose(actor)
    set_controls(actor,bones)
    if np.max(np.abs(skull-surface(actor.head)))>.000005:
        raise ValueError('Seated limbs moved the head')
    meta = dict(bones=bones,contacts=[],marks=marks)
    arrays = {}
    for i,piece in enumerate([actor.body,*actor.wardrobe]):
        fit = Fit(piece,marks)
        adjust = fit.contact()
        if adjust is None:
            continue
        ids,offset = adjust
        arrays[f'i{i}'] = ids.astype('u2')
        arrays[f'd{i}'] = offset
        meta['contacts'].append(dict(piece=i,size=len(piece.data.vertices)))
        correction(piece,ids,offset)
    bpy.context.view_layer.update()
    clearance = contacts(actor,marks,marks)
    if np.max(np.abs(clearance))>.002:
        raise ValueError('A seated limb missed its support plane')
    destination = directory/'seated'
    destination.mkdir(exist_ok=True,parents=True)
    temporary = package(key,destination).with_suffix('.new.npz')
    np.savez_compressed(temporary,meta=json.dumps(meta,allow_nan=False),**arrays)
    temporary.replace(package(key,destination))
    print(key,len(bones),'joint rotations,',len(meta['contacts']),'contact patches',flush=True)


if __name__=='__main__':
    for key in sys.argv[1:] or IDENTITIES:
        assemble(key)
