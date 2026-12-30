"""Assemble each panel, hem and piece of hardware in the neutral pose."""
from collections import defaultdict
import numpy as np
from cut_pose import Tailor, cloth
from cast_collar import collar,fit_throat
from cast_denim import overshirt
from cast_boots import boot,tuck
from cast_finish import seams, panels
from cast_trims import cuffs, insignia
from cast_shoulder import shoulders
from cast_facings import front


class Dress:
    def __init__(self,key,data):
        self.key = key
        self.body = Tailor(key)
        self.head = data['head_v'][:24049]
        self.parts = defaultdict(list)

    def collect(self,label,material,points,faces):
        if not np.isfinite(points).all():
            raise ValueError(f'{self.key} {label} has invalid coordinates')
        if faces.shape[1]==4:
            faces = faces[:,[0,1,2,0,2,3]].reshape(-1,3)
        self.parts[label,material].append((points,faces))

    def sheet(self,label,material,grid,closed=False,reverse=None):
        points,faces = cloth.sheet(grid,closed)
        if reverse is None:
            # Open strips may run around either arm or shoulder. Find the garment's
            # outward side by measuring the first layer against the underlying body.
            normal = np.cross(np.gradient(grid,axis=0),np.gradient(grid,axis=1))
            _,index = self.surface.query(grid)
            outward = grid-self.skin[index]
            reverse = np.median((outward*normal).sum(2)[:,:2])<0.
        self.collect(label,material,points,faces[:,::-1] if reverse else faces)

    def cord(self,label,material,path,radius,closed):
        valid = np.linalg.norm(np.diff(path,axis=0),axis=1)>1.e-7
        line = path[np.r_[True,valid]]
        if closed and np.linalg.norm(line[0]-line[-1])<1.e-7:
            line = line[:-1]
        if len(line)<(3 if closed else 2):
            return
        sides = 5 if radius<.0014 else 6 if radius<.002 else 8
        p,f = cloth.tube(line,radius,closed,sides=sides)
        self.collect(label,material,p,f[:,::-1])

    def button(self,label,material,centre,radius):
        phi = np.linspace(0.,2.*np.pi,24,endpoint=False)
        out = np.column_stack((np.cos(phi),np.zeros_like(phi),np.sin(phi)))
        profile = ((.88,-.5),(1.,.19),(.90,.30),(.72,.30),(.64,.23),(.002,.23))
        rows = np.stack([centre+radius*(r*out+[0.,-z,0.]) for r,z in profile],1)
        self.sheet(label,material,rows,True,False)
        for sign in (-1.,1.):
            self.cord(label,'Stitch',centre+radius*np.array([[.18*sign,-.21,-.19],
                          [.18*sign,-.42,0.],[.18*sign,-.21,.19]]),.0006,False)

    def construct(self,reference,tree):
        self.skin,self.surface = reference,tree
        for part,pattern in self.body.uniform(self.key).items():
            trouser = part=='trousers'
            if part!='jacket':
                tuck(pattern.v)
                pattern.n = cloth.normals(pattern.v,pattern.f)
            seams(self,pattern,part)
            if not trouser:
                if self.key=='captain':
                    fit_throat(self,pattern)
                panels(self,pattern)
                if self.key=='sophia':
                    overshirt(self,pattern)
                else:
                    collar(self,pattern)
                    front(self,pattern)
                    shoulders(self,pattern)
                    insignia(self,pattern)
                cuffs(self,pattern)
            pattern.hems(.012,.0025)
            self.collect(part.title(),'Night' if trouser else 'Uniform',pattern.v,pattern.f)
        for side in 'lr':
            boot(self,side)
        for (label,material),items in self.parts.items():
            offsets = np.cumsum([0]+[len(v) for v,f in items[:-1]])
            vertices = np.concatenate([v for v,f in items])
            faces = np.concatenate([f+offset for (v,f),offset in zip(items,offsets)])
            yield label,material,vertices,faces
