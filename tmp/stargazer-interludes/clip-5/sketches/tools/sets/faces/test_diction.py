"""Physical checks on the published local MetaHuman takes, in millimetres."""
from unittest import TestCase, main
import numpy as np
from scipy.spatial import ConvexHull
from scipy.spatial.distance import cdist

from dialogue import DATA, load
from direction import PHONES
from articulation import sounds
from enamel import oral_tissues
from tissues import clusters
import sculpt


# The source topology keeps the same landmarks across all four sculpts.
FRONT = [2883,2905]
UPPER_RIM,LOWER_RIM = 12415,12742
ORAL_START = 24049


def crown_clearance(points,teeth,tissue):
    hull = ConvexHull(points[teeth]).equations
    return (points[tissue]@hull[:,:3].T+hull[:,3]).max(1).min()


class Take:
    """Play a native bank sample at the centre of an aligned sound."""
    def __init__(self,key,number):
        with np.load(DATA/(key+'-acting.npz')) as archive:
            self.names = archive['names'].tolist()
            self.shapes = archive['shapes']
        tracks = load(DATA/(key+'-acting.json'))
        self.line = next(q for q in tracks if q['n']==number)
        self.phones = list(sounds(PHONES[str(number)][2],self.line['end']-self.line['onset']))
        with np.load(sculpt.CAST/(sculpt.NAMES[key]+'.npz')) as head:
            data = dict(head)
        data['head_v'] = sculpt.fit(key)[1]
        self.rest = data['head_v'][:self.shapes.shape[1]]*1000.
        self.rest -= self.rest[FRONT].mean(0)
        x,y,z = self.rest.T
        tooth,tongue,height,depth = oral_tissues(data).T
        crown = (height<6.)&(depth<17.)
        self.maxilla = ORAL_START+np.flatnonzero(crown&(tooth>.997))
        self.mandible = ORAL_START+np.flatnonzero(crown&(tooth<-.997))
        central = abs(x[ORAL_START:])<5.
        self.teeth = ORAL_START+np.flatnonzero(central&(tooth>.99)&(height<4.)&(depth<3.5))
        self.lower = ORAL_START+np.flatnonzero(central&(tooth<-.99)&(height<4.)&(depth<7.))
        self.tip = ORAL_START+np.flatnonzero(central&(tongue>.8)&(depth<19.))
        lip = clusters(data)@np.array([float('LowerLip' in n or 'LipLower' in n)
                                       for n in data['bones']])
        self.lip = np.flatnonzero((lip[:len(x)]>.57)&(abs(x)<5.)&(abs(z)<9.)&(y<14.))

    def say(self,phone,index=0,**acting):
        q = [p for p in self.phones if p.name==phone][index]
        t = self.line['onset']+.5*(q.at+q.end)
        i = round((t-self.line['start'])*self.line['fps'])
        weights = {k:v[i] for k,v in self.line['channels'].items()}
        weights.update(acting)
        amplitudes = np.array([weights.get(n,0.) for n in self.names])
        return self.rest + np.einsum('i,ijk->jk',amplitudes,self.shapes)*.001


class TestDiction(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sophia = Take('sophia',6)  # Then you'll have to meet three friends first.

    def test_lips_clear_the_canines_under_a_smile(self):
        # Corresponding landmarks on the wet rolls next to the canines.
        # Check each moving tooth row independently of the fitted arcs.
        examples = [
            ('sophia',3,'K',1,.13,'maxilla',[12322,12321,12346,184,18142]),
            ('sophia',60,'V',0,.17,'maxilla',[316,12752,12618,12615,317]),
            ('sophia',58,'HA',1,.18,'maxilla',[21341,6756,18150,6670,6787]),
            ('mara',55,'EH',4,.22,'mandible',[3440,6758]),
            ('mara',55,'DH',3,.22,'mandible',[6809,21372,21373])
        ]
        for key,line,phone,index,lift,arch,roll in examples:
            with self.subTest(actor=key,line=line,phone=phone):
                a = Take(key,line)
                p = a.say(phone,index,liftL=lift,liftR=lift)
                gap = crown_clearance(p,getattr(a,arch),roll)
                self.assertGreaterEqual(gap,0.,'Lip crosses the tooth row')

    def test_sides_of_the_tongue_clear_the_moving_lower_incisors(self):
        # These landmarks span both sides of the lower surface of the
        # blade. The centre alone can clear the edge while a side clips it.
        examples = [
            ('captain',61,2,[27264,27268]),
            ('captain',57,0,[27264,27268]),
            ('mara',55,2,[27268,25146])
        ]
        for key,line,index,blade in examples:
            with self.subTest(actor=key,line=line):
                a = Take(key,line)
                p = a.say('DH',index)
                gap = crown_clearance(p,a.mandible,blade)
                self.assertGreaterEqual(gap,0.,'Tongue crosses the lower incisors')

    def test_then_and_three_place_the_tongue_between_the_incisors(self):
        a = self.sophia
        depths = {}
        for name,word in [('DH','then'),('TH','three')]:
            p = a.say(name)
            tip = p[a.tip][p[a.tip,1].argmin()]
            self.assertLess(tip[2],p[a.teeth,2].min(),'Tip crossed upper incisors on '+word)
            self.assertGreater(tip[2],p[a.lower,2].max(),'Tip crossed lower incisors on '+word)
            depths[name] = tip[1]-p[a.teeth,1].min()
        self.assertLess(abs(depths['TH']),1.,'The tongue must reach the front edge on three')
        self.assertGreater(depths['DH'],depths['TH'],'Then has a gentler dental contact')
        self.assertLess(depths['DH'],4.,'The tongue did not reach the incisors on then')

    def test_the_lower_lip_meets_the_upper_teeth_even_under_a_smile(self):
        a = self.sophia
        for name,index,word in [('V',0,'have'),('F',0,'friends'),('F',1,'first')]:
            for smile in (0.,.4):
                with self.subTest(word=word,smile=smile):
                    p = a.say(name,index,liftL=smile,liftR=smile)
                    teeth,lip = p[a.teeth],p[a.lip]
                    # The lip must come within a millimetre of the actual
                    # enamel surface, remaining outside its sagittal hull.
                    self.assertLess(cdist(teeth,lip).min(),1.,'Lip floats off the teeth')
                    edges = ConvexHull(teeth[:,1:]).equations
                    distances = lip[:,1:]@edges[:,:2].T + edges[:,2]
                    self.assertGreaterEqual(distances.max(1).min(),0.,'Lip enters the teeth')

    def test_rounded_words_extend_past_the_relaxed_profile_without_sealing(self):
        for key,line,phone,word in [('malik',4,'UW','universe'),('mara',59,'W','which'),
                                    ('captain',61,'OW','probe')]:
            with self.subTest(word=word,actor=key):
                p = Take(key,line).say(phone)
                # Neutral is the front plane of the lips. Local -Y is forward.
                self.assertLess(p[FRONT,1].mean(),0.,'Missing forward rounding')
                self.assertGreater(p[UPPER_RIM,2],p[LOWER_RIM,2],'Mouth sealed on the vowel')


if __name__=='__main__':
    main()
