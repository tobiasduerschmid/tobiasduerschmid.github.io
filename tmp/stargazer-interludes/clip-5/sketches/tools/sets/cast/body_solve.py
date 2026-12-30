"""Keep both wrists on their prescribed paths while the seated torso acts.

Work on an array of sample times. Every joint is a rotation in the actor's
rest axes until the final conversion into a local Blender quaternion. The
controller never scales a bone or moves the seat or either hand target.
"""
import numpy as np

X,Y,Z = np.eye(3)


def dot(a,b):
    return np.sum(a*b,axis=-1,keepdims=True)


def unit(v):
    return v/np.maximum(1.e-12,np.linalg.norm(v,axis=-1,keepdims=True))


def axis(v,degrees):
    v = unit(v)
    x,y,z = v
    cross = np.array([[0.,-z,y],[z,0.,-x],[-y,x,0.]])
    a = np.radians(degrees)[:,None,None]
    return np.eye(3)+np.sin(a)*cross+(1.-np.cos(a))*(cross@cross)


def bend(pitch,lean,turn):
    return axis(Z,turn)@axis(Y,lean)@axis(X,pitch)


def transposed(r):
    return r.swapaxes(-2,-1)


def rotate(orientation,relative):
    return orientation@relative if relative.ndim==1 else np.einsum('nij,nj->ni',orientation,relative)


def frame(v,n):
    a = unit(v)
    b = unit(n-dot(a,n)*a)
    return np.stack([a,b,np.cross(a,b)],axis=-1)


def rotation(quat):
    w,x,y,z = unit(quat).T
    return np.stack((1.-2.*(y*y+z*z),2.*(x*y-w*z),2.*(x*z+w*y),
                     2.*(x*y+w*z),1.-2.*(x*x+z*z),2.*(y*z-w*x),
                     2.*(x*z-w*y),2.*(y*z+w*x),1.-2.*(x*x+y*y)),1).reshape(-1,3,3)


def interpolate(knots,poses,times):
    i = np.clip(np.searchsorted(knots,times)-1,0,len(knots)-2)
    u = np.clip((times-knots[i])/(knots[i+1]-knots[i]),0.,1.)[:,None,None]
    return unit((1.-u)*poses[i]+u*poses[i+1])


def twist(relative,line):
    vector = np.stack((relative[:,2,1]-relative[:,1,2],relative[:,0,2]-relative[:,2,0],
                       relative[:,1,0]-relative[:,0,1]),axis=-1)
    return np.degrees(2.*np.arctan2(vector@unit(line),1.+np.trace(relative,axis1=1,axis2=2)))


def elbow(shoulder,base,wrist,upper,lower,margin):
    """Closest point on the exact two-bone circle with room for the folded sleeve."""
    d = wrist-shoulder
    full = np.linalg.norm(d,axis=1,keepdims=True)
    if np.any(full+1.e-5>=upper+lower):
        raise ValueError('Wrist out of reach by %.3f mm'%(1000.*(full.max()-upper-lower)))
    direction = d/full
    cut = (upper**2-lower**2+full**2)/(2.*full)
    center = shoulder+direction*cut
    radius = np.sqrt(np.maximum(0.,upper**2-cut**2))
    up = unit(Z-direction*dot(Z,direction))
    across = np.cross(direction,up)
    natural = unit(base-center-direction*dot(base-center,direction))
    # Let the elbow slide sideways, and lift it if a forward lean would
    # otherwise compress the cuff through the plane of the table.
    lowest = (base[:,2:3]+margin-center[:,2:3])/np.maximum(1.e-8,radius*up[:,2:3])
    c = np.clip(np.maximum(lowest,dot(natural,up)),-1.,1.)
    s = np.sqrt(np.maximum(0.,1.-c**2))*np.sign(dot(natural,across))
    return center+radius*(up*c+across*s)


class PerformanceRig:
    def __init__(self,rest,clearance=(0.,0.)):
        self.point = {key:value[:3,3] for key,value in rest.items()}
        self.frame = {key:unit(value[:3,:3].T).T for key,value in rest.items()}
        self.elbows = {}
        self.clearance = dict(zip('lr',clearance,strict=True))

    def arm(self,side,torso,basis,raw):
        clav,upper,lower,palm = [label+'_'+side for label in ('clavicle','upperarm','lowerarm','hand')]
        p = self.point
        a,b,c = p[upper],p[lower],p[palm]
        first,second = b-a,c-b
        span,length = np.linalg.norm(first),np.linalg.norm(second)
        target = torso+rotate(basis[clav],a-p[clav])
        original = {k:self.frame[k]@rotation(raw[k])@self.frame[k].T for k in (upper,lower,palm)}
        original[lower] = original[upper]@original[lower]
        original[palm] = original[lower]@original[palm]
        base = a+rotate(original[upper],first)
        wrist = base+rotate(original[lower],second)
        distance = dot(target-a,target-a)
        margin = self.clearance[side]*(1.-np.exp(-distance/.0032**2))
        hinge = elbow(target,base,wrist,span,length,margin)
        self.elbows[side] = (base,hinge)
        normal = np.cross(hinge-target,wrist-hinge)
        rest = np.cross(first,second)
        humerus = frame(hinge-target,normal)@frame(first,rest).T
        forearm = frame(wrist-hinge,normal)@frame(second,rest).T
        ru = transposed(basis[clav])@humerus
        rl = transposed(humerus)@forearm
        rh = transposed(forearm)@original[palm]
        basis[upper],basis[lower],basis[palm] = ru,rl,rh
        # Shoulder correctives swivel with the clavicle, never with the arm.
        basis['upperarm_correctiveRoot_'+side] = transposed(ru)
        for hand,label,line,rotation_delta in [
            (False,'upperarm_twist_',first,ru),(True,'lowerarm_twist_',second,rh)]:
            degrees = twist(rotation_delta,line)
            for index,share in enumerate((.68,.34) if hand else (-.64,-.28),1):
                basis[label+f'{index:02d}_'+side] = axis(line,degrees*share)

    def solve(self,actions,raw):
        pitch,lean,turn,lift,tilt,reach = actions.T
        waist = bend(.38*pitch,.51*lean,.35*turn)
        chest = bend(.31*pitch,.245*lean,.325*turn)
        low = waist@chest
        high = low@chest
        p = self.point
        back = p['spine_03']+rotate(waist,p['spine_04']-p['spine_03'])
        top = back+rotate(low,p['spine_05']-p['spine_04'])
        basis = {'spine_03':waist,'spine_04':chest,'spine_05':chest}
        for side,sign in [('l',1.),('r',-1.)]:
            name = 'clavicle_'+side
            delta = axis(Y,-sign*(lift+sign*tilt))@axis(Z,-sign*(reach-.13*sign*turn))
            basis[name] = high@delta
            anchor = top+rotate(high,p[name]-p['spine_05'])
            self.arm(side,anchor,basis,raw)
            basis[name] = delta
        return basis

    def performance(self,direction,knots,names,poses):
        from scipy.spatial.transform import Rotation
        times = direction.samples(knots)
        raw = dict(zip(names,interpolate(knots,poses,times).transpose((1,0,2)),strict=True))
        basis = self.solve(np.array([direction.motion(t) for t in times]),raw)
        for name,orientation in basis.items():
            b = self.frame[name]
            raw[name] = Rotation.from_matrix(b.T@orientation@b).as_quat()[:,[3,0,1,2]]
        for side,(base,elbows) in self.elbows.items():
            slide = np.linalg.norm(elbows-base,axis=1).max()
            drop = np.min((elbows-base)[:,2])
            print('Elbow',side,'travel %.1f mm, min clearance change %.3f mm'%(1000.*slide,1000.*drop))
        keys = sorted(raw)
        return times,keys,np.stack([raw[k] for k in keys],1)
