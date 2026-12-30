"""Performance timing and local lip contact constraints.

RigLogic already knows how to curl the lips, roll the tongue and move the
mandible and teeth. Keep those coupled. Only intervene in the last few mm
at the actual apposed lip margins, where a new sculpt can break the seal.
All distances are metres and times relative to the start of the recording.
"""
from dataclasses import dataclass
import re
import numpy as np
from scipy.interpolate import CubicSpline
from portrait_uv import smooth
from tissues import clusters


@dataclass(frozen=True)
class Phone:
    at: float
    end: float
    name: str
    closed: bool


def sounds(score,duration):
    onsets = []
    for token in score.split():
        m = re.fullmatch(r'(\d+)([A-Z]+)(\.)?(?:\*[.\d]+)?',token)
        if not m:
            raise ValueError(token)
        onsets.append((int(m[1])*.001,m[2],bool(m[3])))
    for i,(t,name,closed) in enumerate(onsets):
        end = onsets[i+1][0] if i+1<len(onsets) else duration
        yield Phone(t,end,name,closed)


def envelopes(t,phones,length):
    # The visual /p/ or /b/ is complete *before* the burst. /m/ stays
    # closed through the nasal. The teeth stay apart inside the seal.
    seal = np.zeros_like(t)
    speech = smooth(-.134,.021,t)*smooth(length+.154,length-.021,t)
    for i,phone in enumerate(phones):
        a,b = phone.at,phone.end
        if phone.name in ('P','B','M'):
            if i and phones[i-1].closed and phones[i-1].name==phone.name:
                continue
            hold = phone.closed or phone.name=='M'
            if not hold:
                a,b = a-.047,a
            # In a short plosive a single held sample can disappear between
            # exposures. Cover both sides of the contact on the source clock
            # and keep the release in the same breath as the burst.
            middle = .5*(a+b)-.006
            # Bracket the nearest 24 fps exposure including a 102 degree
            # shutter. The playback clock can start between source samples.
            left,right = np.searchsorted(t,[middle-.027,middle+.027])
            L = min(a+.006,t[min(len(t)-1,max(0,left-1))])
            R = max(b-.018,t[min(len(t)-1,right)])
            attack = min(L-.033,max(a-.07,L-.076))
            release = max(b+.038,R+.029)
            seal = np.maximum(seal,smooth(attack,L,t)*smooth(release,R,t))
        elif phone.name=='SIL':
            # Suppress hallucinated vowel motion in longer pauses. Respiration
            # marked IN/OUT is retained as part of the actual performance.
            if b-a>.145 or i==len(phones)-1:
                deep = 1. if i==len(phones)-1 else .92
                release = np.ones_like(t) if i==len(phones)-1 else smooth(b,b-.119,t)
                speech *= 1.-deep*smooth(a-.033,a+.131,t)*release
    return speech,seal


# MetaHuman solver bias in the upper face should not masquerade as emotion.
# In this archive *all* frames, including neutral holds, have both upper nose
# wrinkles at exactly one. Eye contact and lid closure belong to the eye rig.
def controls(channels):
    out = {}
    for name,values in channels.items():
        a = np.asarray(values,dtype='f4')
        if name.startswith(('eyeBlink','eyeLook','eyePupil')):
            continue
        if name.startswith('noseWrinkleUpper') and np.allclose(a,1.):
            continue
        if name.startswith('browRaise'):
            bias = .24 if 'In' in name else .17
            a = np.maximum(0,a-bias)*.61
        if name.startswith('eyeWiden'):
            a *= .59
        if name.startswith('nose'):
            a *= .72
        # The reads are intimate, with relatively little jaw excursion.
        # Keep precision of the consonants, lip roll and rounding. Limiting
        # the mandible alone would reveal the lower incisors on every vowel.
        if name=='jawOpen':
            a *= .864-.11*smooth(.29,.78,a)
        elif name.startswith(('jawBack','jawFwd','jawLeft','jawRight')):
            a *= .70
        elif name.startswith('mouthUpperLipRaise'):
            a *= .737
        elif name.startswith('mouthLowerLipDepress'):
            a *= .655
        elif name.startswith(('mouthCornerPull','mouthSharpCornerPull','mouthStretch','mouthDimple')):
            a *= .824
        elif name.startswith('tongue'):
            a = np.minimum(1.,1.129*a)
        out[name] = a
    return out


def engage(curves,pressure):
    # Move the mobile jaw and the opposed rolls into range *before* asking
    # the skin to touch. Preserve asymmetry, tongue, breath and articulation
    # of neighbouring sounds. Targets from the intact /p/ in “plates”.
    for name,a in curves.items():
        if name=='jawOpen':
            target,weight = np.minimum(a,.16),.76
        elif name.startswith(('mouthLipsPull','mouthLipsPurse')):
            target,weight = np.minimum(a,.22 if 'Pull' in name else .42),.79
        elif name.startswith('mouthLipsTogetherU'):
            target,weight = np.maximum(a,.38),.84
        elif name.startswith(('mouthLowerLipRollOut','mouthUpperLipRollOut','mouthFunnel')):
            target,weight = np.minimum(a,.16),.81
        elif name.startswith(('mouthLowerLipDepress','mouthUpperLipRaise')):
            target,weight = np.minimum(a,.018),.91
        else:
            continue
        curves[name] = a+(target-a)*pressure*weight
    return curves


class LipContact:
    """Resolve the soft inner margin at seven places spanning the mouth.

    The separation field is in sculpt space. A smooth continuation through
    the vermilion has compact support above the chin and below the nostrils.
    Teeth, gums and tongue keep their skeletal motion.
    """
    def __init__(self,data):
        v = data['head_v'].astype(float)
        w = clusters(data)
        def weights(a,b):
            return w@np.array([float(a in k or b in k) for k in data['bones']])
        lower = weights('LowerLip','LipLower')
        upper = weights('UpperLip','LipUpper')
        x,d,h = ((v-(v[2905]+v[2883])*.5)*[1.e3,-1.e3,1.e3]).T
        radius = abs(x[6135])
        knots = radius*np.linspace(-.69,.69,7)
        def edge(sign,weight):
            # The nearest vertex to the edge at this cross section, on the
            # right anatomical surface. Penalize a distant back-facing point.
            rows = []
            for left in knots:
                ids = np.flatnonzero((weight>.63)&(abs(x-left)<1.85)&(abs(h)<10.)&(d>-24.))
                score = sign*h[ids]+.23*(x[ids]-left)**2 + .017*(d[ids]+3.+7*(left/radius)**2)**2
                rows.append(ids[np.argmin(score)])
            return np.array(rows)
        self.upper,self.lower = edge(1,upper),edge(-1,lower)
        self.upper[3], self.lower[3] = 12415,12742
        self.neutral = v[self.upper,2]-v[self.lower,2]
        self.contact = np.maximum(-.00025,np.minimum(self.neutral,-.000075))
        ramp = smooth(1.04,.70,np.abs(x/radius))*smooth(18.,7.,abs(h))*smooth(-24.,-11.,d)
        r = lower/np.maximum(.001,lower+upper)
        roll = smooth(0.,.48,lower+upper)
        below = (1.-roll)*smooth(.6,-1.8,h)+roll*r
        # Distribute the correction over both lips, with most of the
        # excursion in the mobile lower one. Do not move the jaw itself.
        influence = (below-.31)*ramp
        influence[24049:] = 0.
        self.ids = np.flatnonzero(abs(influence)>.00005)
        spline = CubicSpline(knots,np.eye(len(knots)),bc_type='natural')
        basis = spline(np.clip(x,knots[0],knots[-1]))*influence[:,None]
        response = basis[self.upper]-basis[self.lower]
        self.field = (basis[self.ids]@np.linalg.inv(response)).astype('f4').T

    def rest(self,vertices):
        """Close the last fraction of a millimetre left by fitting a new muzzle.

        A relaxed lip can already overlap the other soft margin. Keep it
        there. Move only the unsealed portions and leave the bite untouched.
        """
        gap = np.minimum(0.,self.contact-self.neutral)
        vertices[self.ids,2] += gap@self.field

    def gaps(self,xyz):
        return self.neutral+xyz[:,self.upper,2]-xyz[:,self.lower,2]

    def resolve(self,motion,closure):
        gaps = self.gaps(motion)
        # Smooth unilateral limit to avoid jitter at the start of contact.
        stop = np.minimum(self.neutral-.00010,-.00035)
        sep = gaps-stop
        epsilon = .00010
        relaxed = np.where(abs(sep)<epsilon,(sep+epsilon)**2/(4.*epsilon),np.maximum(sep,0.))
        target = (relaxed+stop)*(1.-closure[:,None])+self.contact*closure[:,None]
        motion[:,self.ids,2] += (target-gaps).astype('f4')@self.field
        return np.max(abs(target-gaps),axis=1)
