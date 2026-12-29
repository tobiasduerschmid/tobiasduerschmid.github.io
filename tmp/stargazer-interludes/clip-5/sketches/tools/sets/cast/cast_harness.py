"""The upper harness returns to a utility belt around each flight suit."""
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree


class Belt:
    def __init__(self,dress,coat):
        self.dress = dress
        self.anchor = dress.body.at('spine_02').copy()
        self.anchor[2] += .019
        local = coat.v-self.anchor
        band = local[(np.abs(local[:,2])<.034)&(np.abs(local[:,0])<.217)]
        phi = np.arctan2(band[:,0],-band[:,1])
        radii = np.linalg.norm(band[:,:2],axis=1)
        unit = np.column_stack((np.sin(phi),-np.cos(phi)))
        angles = np.linspace(-np.pi,np.pi,178,endpoint=False)
        normal = np.column_stack((np.sin(angles),-np.cos(angles),np.zeros(len(angles))))
        nearest = cKDTree(unit).query(normal[:,:2],k=11)[1]
        radius = gaussian_filter1d(radii[nearest].max(1),2.8,mode='wrap')
        self.outer = normal
        self.path = self.anchor+normal*(radius+.009)[:,None]
        profile = [(-.024,-.009),(-.026,.001),(-.024,.003),(-.014,.0035),(.014,.0035),
                   (.024,.003),(.026,.001),(.024,-.009),(-.024,-.009)]
        shell = np.stack([self.path+[0.,0.,z]+normal*r for z,r in profile],axis=1)
        dress.sheet('Flight belt','Harness',shell,True,False)
        for i in (2,5):
            dress.cord('Flight belt','Welt',shell[:,i],.00145,True)
        self.clasp()

    def clasp(self):
        ids = np.flatnonzero((self.outer[:,1]<0)&(np.abs(self.path[:,0])<.043))
        rail = self.path[ids]+self.outer[ids]*.006
        grid = rail[:,None]+np.array([0.,0.,1.])*np.linspace(-.022,.022,8)[None,:,None]
        self.dress.sheet('Belt buckle','Oxide',grid,False,False)
        border = np.vstack([grid[:,0],grid[-1,1:-1],grid[::-1,-1],grid[0,-2:0:-1]])
        self.dress.cord('Belt buckle','Steel',border,.0023,True)
        for j in (len(ids)//2-1,len(ids)//2+1):
            self.dress.cord('Belt buckle','Steel',grid[j]+[0.,-.003,0.],.0032,False)

    def extend(self,xyz,normal):
        """Tailor both ends into the waistband and carry the strap layers down together."""
        def connect(row,which):
            back = which*self.outer[:,1]>.1
            target = self.path[back]
            order = target[:,0].argsort()
            x = row[:,0]*.91
            anchor = np.column_stack([np.interp(x,target[order,0],column[order])
                                      for column in target.T])
            n = anchor-self.anchor
            n /= np.linalg.norm(n,axis=1,keepdims=True)
            t = np.linspace(0.,1.,13,endpoint=False)[:,None,None]
            lead = anchor+.005*n
            p = (1.-t)*lead+t*row+np.sin(t*np.pi)*n*.003
            q = (1.-t)*n+t*normal[0 if which<0 else -1]
            return p,q
        chest,front_normal = connect(xyz[0],-1)
        back,rear_normal = connect(xyz[-1],1)
        return np.vstack((chest,xyz,back[::-1])),np.vstack((front_normal,normal,rear_normal[::-1]))
