"""Contextual English mouth contacts on an articulated MetaHuman.

All timing comes from the aligned phones of a take. The actor's own teeth
and the original contact rig specify the bounds. No camera is involved.
"""
import numpy as np
from enamel import oral_tissues
from labial_support import LabialSupport
from portrait_uv import smooth
from tissues import clusters


def envelopes(time,phones,seal):
    """Overlapping gestures. A labial closure always has priority."""
    roll,edge,tip,unvoiced = np.zeros((4,len(time)))
    for p in phones:
        a,b = p.at,p.end
        width = b-a
        def shape(peak,plateau,lead,trail):
            start = a+peak*width
            end = a+plateau*width
            return smooth(start-lead,start,time)*smooth(end+trail,end,time)
        if p.name in ('TH','DH'):
            u = shape(.15,.58,.087,.081)
            tip = np.maximum(tip,u)
            if p.name=='TH':
                unvoiced = np.maximum(unvoiced,u)
        if p.name in ('F','V'):
            edge = np.maximum(edge,shape(.16,.62,.087,.073))
        if p.name=='W':
            roll = np.maximum(roll,shape(.05,.39,.108,.106))
        if p.name=='UW':
            roll = np.maximum(roll,shape(.24,.61,.116,.107))
        if p.name=='OW':
            roll = np.maximum(roll,.79*shape(.54,.89,.113,.094))
    free = 1.-smooth(.07,.78,seal)
    return (free*roll*(1.-edge)*(1.-tip),free*edge,free*tip*(1.-edge),free*unvoiced)


def shape_controls(curves,roll,tip,unvoiced):
    """Retain the inflection of the solved voice while engaging named muscles."""
    def toward(name,goal,u):
        v = curves.get(name,0.)
        curves[name] = v+(goal(v)-v)*u
    for vertical in ('U','D'):
        for side in ('L','R'):
            pair = vertical+side
            toward('mouthLipsPurse'+pair,lambda v:np.maximum(v,.91),roll)
            toward('mouthLipsPush'+pair,lambda v:np.maximum(v,.33),roll)
            toward('mouthLipsPull'+pair,lambda v:.27*v,roll)
    toward('jawOpen',lambda v:np.maximum(v,.222+.061*unvoiced),tip)
    toward('tongueOut',lambda v:np.maximum(v,.154),tip)
    toward('tongueIn',lambda v:.13*v,tip)
    for name,rest in [('tongueUp',.08),('tongueTipUp',.13),('tongueDown',.10),
                      ('tongueTipDown',.11),('tonguePress',.115)]:
        toward(name,lambda v:.16*v+.84*rest,tip)


def bite_controls(curves):
    for side in ('L','R'):
        for name,target in [('mouthLowerLipBite',.41),('mouthUpperLipRaise',.39)]:
            key = name+side
            curves[key] = np.maximum(target,curves.get(key,0.))


class Dentition:
    def __init__(self,data):
        v = self.rest = data['head_v'][:28295]
        x,y,z = (v-.5*(v[2883]+v[2905])).T*1000.
        center = abs(x)<5.8
        # Additional expressions can push the inside of a lip through a
        # tooth even after the voice made contact. Let the voice own the
        # contact surface. Keep the corner and front contour free to act.
        protect = (smooth(17.,7.3,abs(x))*smooth(15.,8.,abs(z))
                   *smooth(-2.7,1.7,y)*smooth(17.,11.,y))
        self.guard = (1.-protect[:24049]).astype('f4')
        incisor,lingual,height,depth = oral_tissues(data).T
        self.support = LabialSupport(v,incisor,height,depth)
        def group(mask):
            return 24049+np.flatnonzero(mask)
        near = center[24049:]&(height<3.55)
        self.upper = group(near&(incisor>.997)&(depth<2.52))
        self.lower = group(near&(incisor<-.997)&(depth<6.8))
        # The lateral incisors can stand higher than the central pair.
        lateral = x[24049:]
        outer = (incisor<-.997)&(height<3.55)&(depth<13.)&(abs(lateral)<11.5)
        self.sides = group(outer&(lateral<-5.8)),group(outer&(lateral>5.8))
        self.blade = group((lingual>.48)&(y[24049:]<36.))
        self.front = group((lingual>.82)&(y[24049:]<23.)&center[24049:])
        weights = clusters(data)
        def margin(half):
            use = [half+'Lip' in b or 'Lip'+half in b for b in data['bones']]
            return weights@np.asarray(use,float)
        lower = margin('Lower')
        self.lip = np.flatnonzero(center&(lower[:len(v)]>.58)&(abs(z)<9.1)&(y<14.5))
        self.targets = np.r_[self.upper,self.lip]
        self.weight = (smooth(29.,17.,y[self.blade])*smooth(12.,5.,abs(x[self.blade]))
                       *smooth(.43,.92,lingual[self.blade-24049]))
        self.arc = smooth(13.,7.75,abs(x[self.blade]))
        top = margin('Upper')
        strength = top[:len(v)]*smooth(19.,5.,abs(x))*smooth(16.,6.,abs(z))
        self.rim = np.flatnonzero(strength>.003)
        self.raise_lip = strength[self.rim]/max(.6,strength[12415])
        # At the cutting edge the labial surface may touch either the face
        # or the underside of the incisors. Measure both and the curved tip.
        a = np.linspace(.09,1.48,17)
        self.normals = np.column_stack((-np.cos(a),-np.sin(a)))

    def gaps(self,posed):
        points = (self.rest[self.targets,1:]+posed[:,:,1:])*1000.
        extreme = (points-self.rest[12415,1:]*1000.)@self.normals.T
        tooth = extreme[:,:len(self.upper)].max(axis=1)
        lip = extreme[:,len(self.upper):].min(axis=1)
        return (lip-tooth).max(axis=1)

    def touch(self,engine,curves,level,strength,motion):
        """Approach from the recorded motion until the first enamel contact.

        Each actor presents a different overbite. Use a second RigLogic
        evaluation for the approach. Search along that path, then attenuate
        it by the phonetic envelope. Existing contacts remain untouched.
        """
        active = np.flatnonzero(strength>.001)
        for i in range(0,len(active),32):
            ids = active[i:i+32]
            c = {key:value[ids] for key,value in curves.items()}
            bite_controls(c)
            delta,_ = engine.rig.evaluate(c,len(ids))
            goal = engine.motion(engine.affine(delta))[:,:len(self.rest)]*level
            start = motion[ids][:,self.targets]
            step = goal[:,self.targets]-start
            gain = np.zeros(len(ids))
            stop = np.ones(len(ids))
            for _ in range(8):
                middle = .5*(gain+stop)
                free = self.gaps(start+middle[:,None,None]*step)>.085
                gain = np.where(free,middle,gain)
                stop = np.where(free,stop,middle)
            motion[ids] += (gain*strength[ids])[:,None,None]*(goal-motion[ids])

    @staticmethod
    def narrow(motion,contact,purse):
        """Let the corners retain the delivery while gathering the aperture."""
        gaps = contact.gaps(motion)
        center = np.clip(gaps[:,3:4],.0026,.0037)
        goal = center*np.array([0.,.19,.66,1.,.66,.19,0.])
        difference = (goal-gaps)*(.74*purse[:,None])
        motion[:,contact.ids,2] += difference.astype('f4')@contact.field

    def uncover(self,motion,edge):
        """The lower lip tucks in. Leave clearance for its opposing margin."""
        ids = np.flatnonzero(edge>.001)
        if not len(ids):
            return
        lips = self.rest[[12415,12742],2]+motion[ids[:,None],[12415,12742],2]
        need = np.clip(.00162-(lips[:,0]-lips[:,1]),0.,.0014)
        motion[ids[:,None],self.rim,2] += (edge[ids]*need)[:,None]*self.raise_lip

    def dental(self,motion,tip,unvoiced):
        """Let the tip meet the central incisors, softening against the bite.

        Measure both moving cutting edges. A voiced dental stays just inside
        the bite, a sustained unvoiced one may touch its front. Compress only
        the part of the blade between the teeth. Leave its root unaltered.
        """
        ids = np.flatnonzero(tip>.001)
        if not len(ids):
            return
        def at(mask):
            return 1000.*(self.rest[mask]+motion[ids[:,None],mask])
        pressed = tip[ids,None]
        upper,lower = at(self.upper),at(self.lower)
        low = lower[:,:,2].max(1,keepdims=True)
        high = upper[:,:,2].min(1,keepdims=True)
        enamel = upper[:,:,1].min(1,keepdims=True)
        gap = np.maximum(.0,high-low)
        slit = high-.47*gap
        lead = at(self.front)
        front = lead[:,:,1].min(1,keepdims=True)
        mass = np.exp(-1.55*(lead[:,:,1]-front))
        mid = (lead[:,:,2]*mass).sum(1,keepdims=True)/mass.sum(1,keepdims=True)
        clearance = smooth(.41,1.84,gap)
        reach = enamel+4.1-(2.85+1.14*unvoiced[ids,None])*clearance
        shift = self.weight*np.clip(reach-front,-4.75,1.1)
        lift = self.weight*np.clip(slit-mid,-3.1,3.1)
        blade = at(self.blade)
        # The jaw is set back from the maxilla. Even when its tip is
        # visible, the underside of the tongue still sits on lower teeth.
        # Constrain both surfaces until they clear their own cutting edge.
        behind = lower[:,:,1].min(1,keepdims=True)
        depth = blade[:,:,1]+pressed*shift
        roof = high-.08+.38*np.maximum(0.,depth-enamel-2.5)
        # Each side of the blade rests on a different part of the arch.
        # Measure the clearance behind the local tooth, following jaw sway.
        lateral = lower[:,:,0]
        axis = .5*(lateral.min(1,keepdims=True)+lateral.max(1,keepdims=True))
        side = blade[:,:,0]-axis
        edge = behind+self.support.lower.setback(side)
        heights = [at(ids)[:,:,2].max(1,keepdims=True) for ids in self.sides]
        rise = np.maximum(0.,np.where(side<0.,*heights)-low)
        # The wider triangles along the sides of the tongue span the
        # cusp even when their vertices clear it. Allow an extra margin.
        cushion = .165
        flank = (rise+cushion)*smooth(3.,8.,abs(side))
        floor = low+cushion+flank-.43*np.maximum(0.,depth-edge-2.1)
        middle = .5*(roof+floor)
        space = np.maximum(.16,.5*(roof-floor))
        height = blade[:,:,2]+pressed*lift
        soft = middle+space*np.tanh((height-middle)/space)
        # Cushion the underside before the tip reaches full extension.
        pressure = (1.-(1.-pressed)**4)*smooth(.0,5.5,behind+14.-depth)*self.arc
        motion[ids[:,None],self.blade,1] += .001*pressed*shift
        motion[ids[:,None],self.blade,2] += .001*(pressed*lift+pressure*(soft-height))

    def finish(self,engine,curves,motion,level,contact,accents):
        purse,edge,tip,unvoiced = accents
        self.touch(engine,curves,level,edge,motion)
        self.uncover(motion,edge)
        self.narrow(motion,contact,purse)
        self.dental(motion,tip,unvoiced)
