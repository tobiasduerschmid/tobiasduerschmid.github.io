"""Increase the edge density only where fabric crumples or a close lens can see it."""
import numpy as np
from cut_pose import cloth


# The remaining 16-bit vertex range is shared with turned hems and sewn trim.
ALLOWANCE = {'sophia':32100, 'captain':26800, 'mara':20500, 'malik':34600}


def stitch(faces,mid):
    """Reconnect a partial Loop subdivision. Every shared edge splits on both sides."""
    result = []
    split = (mid>=0).sum(1)
    result.append(faces[split==0])
    for count in [1,2,3]:
        f = faces[split==count]
        m = mid[split==count]
        if not len(f):
            continue
        # Rotate each triangle until the first marked edge runs from a to b.
        if count!=3:
            start = np.argmax(m>=0,axis=1) if count==1 else 1+np.argmax(m<0,axis=1)
            order = (start[:,None]+np.arange(3))%3
            f = np.take_along_axis(f,order,axis=1)
            m = np.take_along_axis(m,order,axis=1)
        a,b,c = f.T
        ab,bc,ca = m.T
        if count==1:
            result.extend([np.c_[a,ab,c],np.c_[ab,b,c]])
        if count==2:
            result.extend([np.c_[a,ab,c],np.c_[ab,b,bc],np.c_[ab,bc,c]])
        if count==3:
            result.extend([np.c_[a,ab,ca],np.c_[b,bc,ab],np.c_[c,ca,bc],np.c_[ab,bc,ca]])
    return np.concatenate(result)


def refine(dress,coat,arm):
    """Keep the lower drape and garment lengths, resolving bends and front seams."""
    v,f = coat.v,coat.f
    p = coat.rest
    count = len(v)
    t,d,length = arm
    sleeve = np.clip((.116-d)/.048,0.,1.)
    elbow = np.linalg.norm(dress.body.at('lowerarm_l')-dress.body.at('upperarm_l'))
    forearm = np.exp(-((t-elbow-.037)/.226)**2)
    depth = dress.body.at('neck_01')[2]-p[:,2]
    chest = np.clip((.4-depth)/.27,0.,1.)*np.clip((.06-p[:,1])/.09,0.,1.)
    priority = sleeve*(1.4+.41*forearm)+chest
    matrix,full = cloth.loop_step(count,f)
    # Loop labels each fresh midpoint by the directed edge of the source triangle.
    mid = full[-len(f):]-count
    scores = np.zeros(matrix.shape[0]-count)
    for j in range(3):
        a,b = f[:,j],f[:,(j+1)%3]
        distance = np.linalg.norm(p[a]-p[b],axis=1)
        scores[mid[:,j]] = (.12+np.maximum(priority[a],priority[b]))*np.minimum(distance,.009)
    maximum = min(ALLOWANCE[dress.key],len(scores))
    chosen = np.argsort(-scores,kind='stable')[:maximum]
    owner = np.full(len(scores),-1)
    owner[chosen] = count+np.arange(len(chosen))
    mapping = owner[mid]
    faces = stitch(f,mapping)
    border = np.unique(f[(mapping>=0).sum(1)<3])
    def refit(values):
        refined = matrix@values
        refined[border] = values[border]
        return np.concatenate((refined[:count],refined[count+chosen]))
    coat.rest = refit(coat.rest)
    coat.v = refit(v)
    coat.f = faces
    coat.n = cloth.normals(coat.v,faces)
    coat.tree = None


def bunch(body,key,p,arm):
    """Soft ridges radiating from the elbow, armpit and wrist fastening.

    Each fold has a broad rounded face and a narrow compressed side. Adjacent
    ridges fan apart on the outside of the elbow where the cloth is in tension.
    """
    t,d,length = arm
    shoulder = body.at('upperarm_l')
    elbow = body.at('lowerarm_l')
    wrist = body.at('hand_l')
    span = np.linalg.norm(elbow-shoulder)
    x = abs(p[:,0])
    side = np.sign(p[:,0])
    path = shoulder+(elbow-shoulder)*np.minimum(1.,t[:,None]/span)
    path += (wrist-elbow)*np.maximum(0.,(t[:,None]-span)/(length-span))
    around = np.arctan2(p[:,1]-path[:,1],x-path[:,0])
    upper = np.clip((x-shoulder[0]+.017)/.061,0.,1.)
    ease = np.clip((.141-d)/.044,0.,1.)*upper
    shape = np.zeros(len(t))
    # Position, bias, width, rise and break along each fold, in millimetres.
    def run(center,bias,width,rise,angle):
        along = np.cos(around+angle+.247*side)
        sag = 4.8*np.sin(around*2.+angle-.73*side)+2.7*side
        bend = (1000.*t-center-bias*along+sag)/width
        roll = np.exp(-(bend*.76)**2)-.61*np.exp(-((bend-.96)*1.94)**2)
        tension = np.clip(.67+.48*np.cos(around-angle-.51*side),.037,1.)
        return rise*roll*tension
    for a in [(68,19,10,3.1,2.2),(91,22,14,5.2,2.9),(127,31,13,4.3,3.6),
              (159,31,8,2.9,3.12),(181,13,15,3.6,.42)]:
        shape += run(*a)
    if key!='mara':
        for h,bias,width,rise,angle in [(-75,13,11,4.4,2.57),(-40,21,15,6.4,1.86),
             (-16,14,8,7.1,1.16),(9,17,10,6.9,.41),(36,19,10,5.5,1.58),
             (60,20,16,4.7,.18),(103,31,16,4.9,.8)]:
            shape += run(span*1000.+h,bias,width,rise,angle)
        for h,bias,width,rise,angle in [(-124,19,10,3.1,.83),(-91,16,16,4.1,.19),
                                        (-67,12,7,4.2,.58),(-49,7,8.3,3.5,1.67)]:
            shape += run(length*1000.+h,bias,width,rise,angle)
        ease *= np.clip((length-t-.031)/.05,0.,1.)
    shape *= {'sophia':1.16,'captain':.86,'malik':1.21,'mara':.86}[key]
    # Broad tension lines cross the breast below each armpit. Avoid the centre
    # fastening where the pressed cloth falls straight.
    depth = body.at('neck_01')[2]-p[:,2]
    chest = np.clip((x-.043)/.081,0.,1.)*np.clip((.211-x)/.04,0.,1.)
    chest *= np.clip((-p[:,1]+.013)/.074,0.,1.)
    breast = np.zeros_like(shape)
    for z,slope,w,h in [(.128,-.49,.013,3.6),(.181,-.79,.016,5.3),
                        (.242,-1.08,.011,3.7),(.268,-.31,.021,3.4)]:
        bend = (depth-z-slope*(x-.114)-.013*side-.006*np.sin(53*x))/w
        breast += h*(np.exp(-bend*bend)-.37*np.exp(-((bend+.96)*1.81)**2))
    scale = .41 if key=='captain' else .86
    return .001*(ease*shape+scale*chest*breast)


def shape_sleeve(body,points):
    """Taper the wool gently above the elbow without moving the shoulder board."""
    shoulder,elbow,wrist = [body.at(n+'_l') for n in ('upperarm','lowerarm','hand')]
    first,second = elbow-shoulder,wrist-elbow
    span,length = np.linalg.norm(first),np.linalg.norm(second)
    first,second = first/span,second/length
    outward = np.sign(points[:,0])
    p = points.copy()
    p[:,0] *= outward
    a,b = (p-shoulder)@first,(p-elbow)@second
    def fade(t):
        t = np.clip(t,0.,1.)
        return t*t*(3.-2.*t)
    # Overlap both tangents at the bend so the arm retains a continuous silhouette.
    blend = fade(.5+(a-span+b)/.252)
    station = a*(1.-blend)+(span+b)*blend
    axis = (shoulder+a[:,None]*first)*(1.-blend[:,None])+(elbow+b[:,None]*second)*blend[:,None]
    radial = p-axis
    radius = np.linalg.norm(radial,axis=1)
    amount = .244-.054*fade((station-.166)/.126)-.104*fade((station-span)/.125)
    amount *= fade((station-.017)/.090)*fade((span+length-.065-station)/.095)
    amount *= fade((p[:,0]-.199)/.093)*fade((.164-radius)/.041)
    radial[:,0] *= outward
    return points-amount[:,None]*radial
