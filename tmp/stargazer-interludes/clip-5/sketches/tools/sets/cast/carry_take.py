"""Solve #75 once and write the same controls for native and browser shots."""
import sys
from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation
import bpy

sys.path.insert(0,str(Path(__file__).resolve().parent))
from carry_blocking import Action
from carry_lens import lens, star_size
from carry_path import START, END, FPS, stage
from carry_skin import skin, covered
from cast_seated import seated, set_controls
from cast_source import ARCHIVE
from crew import load, read
from costumes import Stream, OUTPUT


def continuous(quaternions):
    q = np.array(quaternions,float)
    for i in range(1,len(q)):
        sign = np.where(np.sum(q[i-1]*q[i],axis=-1)<0.,-1.,1.)
        q[i] *= np.asarray(sign)[...,None]
    return q


def transform(point,basis):
    x,y,z,w = Rotation.from_matrix(basis).as_quat()
    return np.r_[stage(point),x,z,-y,w]


def stage_keys(m):
    """Time, rig transform, lamp transform, loop hinge and brightness of the star."""
    lamp = m.lamp
    return np.r_[m.time,transform(m.root,m.yaw),transform(lamp.point,lamp.turn),
                 lamp.handle,star_size(m.time)]


def build(*,directory=ARCHIVE,output=OUTPUT):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    member = load(bpy.context.scene,'sophia',directory=directory)
    folder = directory/'seated'
    seated(member,directory=folder)
    marks,rotations = zip(*Action().take(member))
    names = sorted(set().union(*(p.keys() for p in rotations)))
    poses = continuous([[row.get(n,(1.,0.,0.,0.)) for n in names] for row in rotations])
    track = np.array([stage_keys(m) for m in marks])
    track[:,4:8] = continuous(track[:,4:8])
    track[:,11:15] = continuous(track[:,11:15])
    camera = np.array([lens(m.time,m.lamp) for m in marks])
    stream = Stream()
    set_controls(member,dict(zip(names,poses[0],strict=True)))
    capsule = skin(member,names,poses,stream,lift=True)
    capsule.update(start=START,duration=END,fps=FPS,track=stream.pack(track),
                   lens=stream.pack(camera),count=len(marks))
    stream.write('carry',capsule,output/'seated')
    np.savez_compressed(folder/'Carry.npz',track=track,camera=camera,
                        joints=names,rotations=poses,start=START,rate=FPS,
                        covered=np.flatnonzero(covered(read(member.key))))
    print('Carry •',len(names),'controls,',len(marks),'samples,',
          sum(p['index'][1] for p in capsule['parts']),'mobile vertices,',len(stream.data),'bytes')


if __name__=='__main__':
    build()
