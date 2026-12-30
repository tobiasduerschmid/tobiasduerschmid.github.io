"""Local cloth compression where a uniform or hand bears on a solid surface."""
import numpy as np
from scipy.sparse import csr_matrix,diags
from assemble_cast import surface


def smooth(x):
    q = np.clip(x,0.,1.)
    return q*q*(3.-2.*q)


def bind_space(piece,indices,offset):
    """Undo linear blend skinning at the few points affected by a contact patch."""
    joints = piece.parent.pose.bones
    transforms = []
    for group in piece.vertex_groups:
        bone = joints[group.name]
        delta = bone.matrix@bone.bone.matrix_local.inverted()
        transforms.append(np.asarray(delta.to_3x3()))
    matrices = np.zeros((len(indices),3,3))
    for row,index in enumerate(indices):
        for weight in piece.data.vertices[int(index)].groups:
            matrices[row] += transforms[weight.group]*weight.weight
    displacement = np.linalg.solve(matrices,offset[...,None])[...,0]
    if np.abs(displacement).max()>.22:
        raise ValueError(f'Unstable inverse skinning on {piece.name}')
    return displacement.astype('f4')


class Fit:
    def __init__(self,piece,marks):
        self.piece = piece
        self.skin = piece.get('part')=='Body'
        self.start = surface(piece)
        self.v = self.start.copy()
        self.v[:,2] += marks['origin'][1]
        self.x,self.back,self.z = self.v.T
        self.delta = np.zeros_like(self.v)
        self.marks = marks
        self.seat = marks['seat'][1]
        _,self.table,forward = marks['table']
        front = -self.back
        self.table_edge = np.hypot(self.x,front-forward)-marks['radius']
        self.seat_edge = np.maximum(abs(self.x)-.239,abs(front-marks['seat'][2])-.219)
        self.hands = (self.z>self.table-.092)&(front>.133)
        self.shin = (self.z<self.seat-.18)&(front>.288)

    def compress(self,mask,floor,width,edge):
        """Round a fold into a plane, easing it out immediately beyond the edge."""
        distance = self.z-floor
        broad = smooth((width-edge)/width)
        narrow = smooth((.013-distance)/.009)
        # Let the last millimetre of free cloth settle onto the support.
        sag = .0016*smooth((.013-distance)/.010)
        rise = .5*(np.hypot(distance-sag,.00052)-distance-sag)
        self.delta[:,2] += mask*broad*narrow*rise

    def cup_wall(self):
        """Settle the pads on the enamel. The film body uses a denser hand than the tailor."""
        if not self.skin or 'mug' not in self.marks:
            return
        x,level,z = self.marks['mug']
        radial = self.v[:,:2]-[x,-z]
        distance = np.linalg.norm(radial,axis=1)
        near = self.hands&(distance<.04535)&(self.z<level+.111)
        self.delta[near,:2] += radial[near]*(.04535/distance[near]-1.)[:,None]

    def shoulder_rest(self):
        # Distribute the pressure through all layers of the flight suit.
        # The patch fades out below the head seam and inside the armhole.
        left,right = self.marks['shoulder_padding']
        pad = np.where(self.x>0.,left,right)
        rear = smooth((self.back-.034)/.096)
        side = smooth((abs(self.x)-.081)/.075)
        upper = smooth((self.z-1.04)/.084)*smooth((1.266-self.z)/.058)
        self.delta[:,1] -= pad*rear*side*upper

    def ease_armholes(self):
        """Distribute the excess length where the raised sleeve pulls on the jacket."""
        # Ease only the strained edges. Work along the sewn pattern so a
        # fold near the breast cannot borrow points from the braid or cuff.
        edges = self.piece.data.edges
        indices = np.empty(2*len(edges),dtype='i4')
        edges.foreach_get('vertices',indices)
        a,b = indices.reshape(-1,2).T
        length = np.linalg.norm(self.v[a]-self.v[b],axis=1)
        tension = np.zeros(len(self.v))
        for end in (a,b):
            np.maximum.at(tension,end,length)
        links = csr_matrix((np.ones(len(a)),(a,b)),shape=(len(self.v),)*2)
        links += links.T
        average = diags(1./np.maximum(links.sum(axis=1).A1,1.))@links
        strain = smooth((tension-.012)/.015)
        for _ in range(5):
            strain = np.maximum(strain,.81*(average@strain))
        self.relax(average,strain)

    def relax(self,average,strain):
        # Stop below the shoulder boards, clear of the elbow and seat.
        span = smooth((abs(self.x)-.09)/.055)*smooth((.289-abs(self.x))/.069)
        depth = smooth((.079-self.back)/.064)*smooth((self.back+.22)/.081)
        height = smooth((self.z-.964)/.064)*smooth((1.24-self.z)/.071)
        amount = (.65*span*depth*height*strain)[:,None]
        points = self.v.copy()
        for _ in range(24):
            points += amount*((average@points)-points)
        self.delta += points-self.v

    def contact(self):
        self.cup_wall()
        if 'shoulder_padding' in self.marks:
            self.shoulder_rest()
        # The Captain's thicker wool moves down by 0.7 mm when he turns
        # a wrist at the rim. Keep that much pile on the compressed sleeve.
        wool = self.piece.active_material.get('crew_slot')=='Midnight wool'
        if wool and self.piece.name.endswith(' · Jacket'):
            self.ease_armholes()
        pile = .00091 if wool else .00012
        if self.skin and 'forearm_clearance' in self.marks:
            # The brass ring stands 0.9 mm above the table, 52 mm in
            # from the rim. Ease off before the heel of the hand.
            left,right = self.marks['forearm_clearance']
            pile += np.where(self.x>0.,left,right)*smooth((self.table_edge+.12)/.055)
        self.compress(self.hands,self.table+pile,.026,self.table_edge)
        self.compress(self.z>self.seat-.149,self.seat+(.006 if self.skin else .00014),.056,self.seat_edge)
        # The shoe's toe and heel blocks are separate patches on one plane.
        rail = self.marks['rail'][1]
        self.delta[self.shin,2] = np.maximum(rail+.00010-self.z[self.shin],0.)
        indices = np.flatnonzero(np.linalg.norm(self.delta,axis=1)>1.e-5)
        if not len(indices):
            return None
        return indices,bind_space(self.piece,indices,self.delta[indices])

    def probe(self):
        """Find the lowest visible point on each supporting surface, per side."""
        for sign in (1,-1):
            half = self.x*sign>0.
            def lowest(region,h):
                selected = half&region
                return np.min(self.z[selected],initial=4.)-h
            rail = self.marks['rail'][1]
            yield np.array([lowest(self.seat_edge<=.0,self.seat),
                            lowest(self.hands&(self.table_edge<=.0),self.table),
                            lowest(self.shin&(-self.back>.49),rail),
                            lowest(self.shin&(-self.back<.49),rail)])
