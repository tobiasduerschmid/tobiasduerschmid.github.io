"""Bind the nail beds, knuckle folds and palm occlusion to the original hand vertices."""
from pathlib import Path
import sys
import bpy
import numpy as np

sys.path.insert(0,str(Path(__file__).resolve().parent))
from carry_blocking import travel
from carry_path import portable, PIN
from cast_seated import seated,set_controls
from cast_shade import visibility,solids
from cast_source import IDENTITIES, ARCHIVE
from costumes import Stream,OUTPUT,uv_corners,surface
from crew import load,read
from cut_pose import cloth
from hand_action import contact
from hand_relief import DIGITS, relief, pack


def smooth(values):
    s = np.clip(values,0.,1.)
    return s*s*(3.-2.*s)


def fingertips(data):
    points = data['body_v']
    names = list(data['bones'])
    normals = cloth.normals(points,data['body_tri'])
    shape = np.zeros((len(points),4))
    shape[:,0] = -2.
    pads = np.zeros(len(points))
    # Each of the four MetaHumans has a separate nail width and nail axis.
    # Work in the neutral distal bone, fitting against that actor's own pads.
    for side,sign in [('r',1.),('l',-1.)]:
        for finger in DIGITS:
            for i in (1,2,3):
                joint = names.index(f'{finger}_0{i}_{side}')
                rest = data['rest'][joint]
                ids = data['body_w_row'][data['body_w_col']==joint]
                axis = rest[:3,:3]*sign
                local = (points[ids]-rest[:3,3])@axis
                normal = normals[ids]@axis
                f = np.linalg.norm(local,axis=1)
                radius = .016 if i==1 else .012
                fold = np.exp(-((local[:,0]/(.42*radius))**2+(f/(1.44*radius))**4))
                shape[ids,3] = np.maximum(shape[ids,3],fold)
                if i!=3:
                    continue
                long = -local[:,0]
                distal = long>.011
                tip = long.max()
                pads[ids] = np.maximum(pads[ids],smooth(long/(.81*tip)))
                sidewall = local[distal,2]
                width = np.quantile(sidewall,.965)-np.quantile(sidewall,.035)
                crown = local[(long>.58*tip)&(normal[:,1]>.83),2]
                middle = np.median(crown)
                half = .259*tip if finger!='thumb' else .243*tip
                start = .687*tip if finger!='thumb' else .707*tip
                shape[ids,0] = (long-start)/half
                shape[ids,1] = (local[:,2]-middle)/(.381*width)
                shape[ids,2] = normal[:,1]
    return np.clip(shape,-2.,2.),pads


def grip(t):
    lamp = portable(t)
    root,yaw = travel(t,lamp)
    theta = np.linspace(-.14,np.pi+.14,120)
    h = .006+.065*np.sin(theta)
    line = np.column_stack([.062*np.cos(theta),1.3*h,h])
    line = (line@body_rotation(lamp.handle).T+PIN)@lamp.turn.T+lamp.point
    path = (line-root)@yaw
    tangent = np.gradient(path,axis=0)
    tangent /= np.linalg.norm(tangent,axis=1,keepdims=True)
    a = np.cross(tangent,(0.,1.,0.))
    a /= np.maximum(np.linalg.norm(a,axis=1,keepdims=True),1.e-8)
    b = np.cross(tangent,a)
    radius = np.full(len(path),.0035)
    radius[35:85] = .0057
    return tube(path,a,b,radius,12)


def body_rotation(t):
    c,s = np.cos(t),np.sin(t)
    return np.array([[1.,0.,0.],[0.,c,-s],[0.,s,c]])


def tube(path,a,b,radius,count):
    around = np.arange(count)*(2*np.pi/count)
    offset = a[:,None]*np.cos(around)[:,None]+b[:,None]*np.sin(around)[:,None]
    pts = path[:,None]+offset*radius[:,None,None]
    ids = np.arange(len(path)*count).reshape(-1,count)
    adjacent = np.roll(ids,-1,axis=1)
    faces = np.stack([ids[:-1],adjacent[:-1],adjacent[1:],ids[1:]],axis=2).reshape(-1,4)
    return pts.reshape(-1,3),faces[:,[0,1,2,0,2,3]].reshape(-1,3)


def mug(marks):
    x,y,z = marks['mug']
    d = y-marks['origin'][1]
    path = np.array([[x,-z,d],[x,-z,d+.108]])
    return tube(path,np.array([[1.,0.,0.]]*2),np.array([[0.,1.,0.]]*2),np.array([.045,.045]),72)


def occlusion(obj,data,active,props=()):
    pts = surface(obj)
    index = np.full(len(pts),-1)
    index[active] = np.arange(active.sum())
    tri = data['body_tri']
    faces = index[tri[active[tri].all(1)]]
    tree = solids([(pts[active],faces),*props])
    value = np.full(len(pts),255,dtype='u1')
    value[active] = visibility(tree,pts[active],faces,count=40)
    return value


SETTLED = {'sophia':676.,'mara':12.5,'malik':530.,'captain':530.}
# Fine hair on the backs of hands and fingers: how strongly it shows against
# each person's skin, and its colour in linear light.
HAIR = {'sophia':(.10,(.20,.13,.09)),'mara':(.16,(.07,.045,.03)),
        'malik':(.5,(.012,.009,.008)),'captain':(.6,(.085,.066,.055))}


# How far above the wrist bare skin is seen, in metres along the arm.
FOREARM = {'mara':.36}


def keep(path):
    """Before a file is replaced, a copy goes beside it under before/ with the minute."""
    import shutil,time
    if path.is_file():
        folder = path.parent/'before'
        folder.mkdir(exist_ok=True)
        shutil.copy2(path,folder/(path.stem+'.'+time.strftime('%Y-%m-%d-%H%M')+path.suffix))


def finish(key,*,directory=ARCHIVE,output=OUTPUT,archive=None):
    folder = directory/'seated'
    archive = archive or folder
    bpy.ops.wm.read_factory_settings(use_empty=True)
    member = load(bpy.context.scene,key,directory=directory)
    marks = seated(member,directory=folder)
    # The fingers shade one another as they lie in the attitude each person
    # holds longest (sit_attitudes.py).
    contact(member,SETTLED[key],directory=folder)
    data = read(key)
    digits,pads = fingertips(data)
    x = np.abs(data['body_v'][:,0])
    wrist = abs(data['rest'][list(data['bones']).index('hand_r'),0,3])
    # One half from just above the wrist, one at the hand. A bare forearm takes
    # the skin's flecks, pores and fine hair at one half, up to the rolled sleeve.
    falloff = .5*smooth((x-(wrist-.076))/.026)+.5*smooth((x-(wrist-.05))/.026)
    if key in FOREARM:
        falloff = np.maximum(falloff,.5*smooth((x-(wrist-FOREARM[key]))/.05))
    live = x>wrist-.089
    props = [mug(marks)] if key=='mara' else []
    # The cuff keeps light off the wrist and the table off the pads that lie on it.
    from costumes import tabletop,triangles
    sleeves = lambda: [(surface(o),triangles(o)) for o in member.wardrobe
                       if any(w in o.name for w in ('cuff','Cuff',' · Jacket',' · Suit'))]
    props += sleeves()+[tabletop(marks)]
    table = occlusion(member.body,data,live,props)
    carry = table
    if key=='sophia':
        with np.load(folder/'Carry.npz') as action:
            # The lift keys omit the spine and clavicles. Restore the torso at
            # the handoff or the earlier table lean moves the hand into the loop.
            contact(member,float(action['start']),directory=folder)
            row = np.argmin(abs(action['track'][:,0]-3.54))
            set_controls(member,dict(zip(action['joints'],action['rotations'][row],strict=True)))
            carry = occlusion(member.body,data,live,[grip(action['track'][row,0]),*sleeves()])
    colour = np.column_stack((table,carry,pads*255,falloff*255))
    if not np.isfinite(digits).all():
        raise ValueError('Missing nail crown on '+key)
    tile = relief(key,data,digits)
    stream = Stream()
    order = uv_corners(data)[0][:,0].astype(int)
    mobile = np.flatnonzero(falloff[order]>0.)
    original = order[mobile]
    packet = dict(indices=stream.pack(mobile,'<u2'),
                  nail=stream.pack(np.rint(digits[original]*16380.),'<i2'),
                  tone=stream.pack(np.rint(colour[original]),'u1'),
                  relief=pack(tile,stream),hair=dict(zip(('amount','colour'),HAIR[key])))
    for name in (key+'-palms.bin',key+'-palms.json'):
        keep(output/'seated'/name)
    stream.write(key+'-palms',packet,output/'seated')
    archive.mkdir(exist_ok=True,parents=True)
    keep(archive/(key+'-palms.npz'))
    np.savez_compressed(archive/(key+'-palms.npz'),nail=digits.astype('f4'),
                        tone=np.rint(colour).astype('u1'),relief=tile)
    print(key,len(mobile),'hand points',len(stream.data),'bytes',flush=True)


if __name__=='__main__':
    for key in sys.argv[1:] or IDENTITIES:
        finish(key)
