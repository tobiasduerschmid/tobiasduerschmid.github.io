"""Soft-tissue support where the lips pass the canines, in local millimetres."""
import numpy as np

from portrait_uv import smooth


class DentalArch:
    """Approximate one outer row of crowns by a circular arc in the bite plane."""

    def __init__(self, points, mask, lower):
        self.lower = lower
        # Sampling one outermost point per direction avoids fitting to
        # the tongue side of the crowns or the denser parts of the mesh.
        crowns = 24049+np.flatnonzero(mask)
        angles = np.linspace(-1.37,1.37,81)
        rays = np.stack((np.sin(angles),-np.cos(angles)))
        landmarks = crowns[np.argmax(points[crowns,:2]@rays,axis=0)]
        arch = points[landmarks,:2]
        terms = np.column_stack((2.*arch[:,1],np.ones(len(arch))))
        center,intercept = np.linalg.lstsq(terms,np.sum(arch**2,axis=1),rcond=None)[0]
        radius = self.radius = np.sqrt(intercept+center**2)
        x,y,z = points[:24049].T
        distance = np.hypot(x,y-center)
        # Taper through the thickness of the lip. Do not pin the corner
        # of a smile or alter the central incisors' contact on F and V.
        wall = np.clip((radius+6.1-distance)/6.4,0.,1.)
        lateral = smooth(5.8,11.,abs(x))*smooth(22.4,15.7,abs(x))
        support = wall*lateral*smooth(9.,4.,abs(z))*smooth(21.,14.,y)
        ids = self.ids = np.flatnonzero(support>1.e-4)
        radial = np.column_stack((x[ids],y[ids]-center))
        self.normal = (radial/distance[ids,None]).astype('f4')
        self.strength = support[ids].astype('f4')
        self.rest_height = z[ids].astype('f4')
        if lower:
            # The maxilla stays fixed. For the mandible estimate motion
            # at the cutting edge from the solved rigid tooth row.
            self.teeth = np.unique(landmarks)
            sample = np.c_[points[self.teeth],np.ones(len(self.teeth))]
            self.fit = np.linalg.pinv(sample).astype('f4')
            edge = self.normal*radius+[0.,center]
            self.rim = np.c_[edge,np.zeros(len(ids)),np.ones(len(ids))].astype('f4')

    def setback(self, lateral):
        """Distance the cutting edge recedes from the central incisors."""
        return self.radius-np.sqrt(np.maximum(0.,self.radius**2-lateral**2))

    def pressure(self, motion):
        lip = motion[:,self.ids]
        if self.lower:
            jaw = self.fit@motion[:,self.teeth]
            lip -= self.rim@jaw
        lip *= 1000.
        height = self.rest_height+lip[:,:,2]
        if self.lower:
            height = -height
        # Once the lip clears the cutting edge the jaw may retreat.
        # Soften deep compression before it can fold the wet margin.
        inward = -np.einsum('ijk,jk->ij',lip[:,:,:2],self.normal)
        approach = np.maximum(0.,inward-.58*np.maximum(0.,-height-1.15))
        pressure = 3.35*np.tanh(approach/3.35)
        move = pressure*self.strength*smooth(-9.,-1.25,height)
        return move[:,:,None]*self.normal


class LabialSupport:
    """Resist inward motion while preserving vertical closure and sliding."""

    def __init__(self,vertices,tooth,height,depth):
        points = 1000.*(vertices-vertices[[2883,2905]].mean(0))
        self.upper = DentalArch(points,(tooth>.997)&(height<6.)&(depth<17.),lower=False)
        self.lower = DentalArch(points,(tooth<-.997)&(height<6.)&(depth<18.),lower=True)
        self.ids = np.union1d(self.upper.ids,self.lower.ids)
        self.upper_ids = np.searchsorted(self.ids,self.upper.ids)
        self.lower_ids = np.searchsorted(self.ids,self.lower.ids)

    def resolve(self, motion):
        move = np.zeros((len(motion),len(self.ids),2),'f4')
        move[:,self.upper_ids] = self.upper.pressure(motion)
        second = self.lower.pressure(motion)
        first = move[:,self.lower_ids]
        # The lips can meet both rows during closure. Apply only the
        # part of the lower reaction the upper row did not already supply.
        need = (second-first)*self.lower.normal
        amount = np.maximum(0.,need.sum(axis=2,keepdims=True))
        move[:,self.lower_ids] += amount*self.lower.normal
        motion[:,self.ids,:2] += .001*move
