"""Four pairs of practical deck boots. The last comes from each actor's standing foot."""
import numpy as np
from scipy.ndimage import gaussian_filter1d


def boot(dress,side):
    ankle = dress.body.at('foot_'+side)
    toe = dress.body.at('ball_'+side)
    length_axis = toe[:2]-ankle[:2]
    length_axis /= np.linalg.norm(length_axis)
    lateral_axis = np.array([-length_axis[1],length_axis[0]])
    basis = np.stack([length_axis,lateral_axis])
    foot = dress.skin[(dress.skin[:,0]*ankle[0]>0)&(dress.skin[:,2]<.242)]
    toes = (foot[:,:2]-ankle[:2])@basis.T
    phi = np.linspace(0.,2.*np.pi,72,endpoint=False)
    direction = np.column_stack((np.cos(phi),np.sin(phi)))
    def envelope(points,clear):
        # Intersect supporting half planes, then round the corners of the last.
        midpoint = (points.max(0)+points.min(0))*.5
        edge = ((points-midpoint)@direction.T).max(0)+clear
        limit = edge[None,:]/np.maximum(.000001,direction@direction.T)
        radius = gaussian_filter1d(limit.min(1),1.65,mode='wrap')
        return (midpoint+radius[:,None]*direction)@basis+ankle[:2]

    def loop(outline,z):
        return np.column_stack((outline,np.broadcast_to(z,len(outline))))

    fore = toes[foot[:,2]<.069]
    sole = envelope(fore,.014)
    leather = envelope(fore,.0105)
    welt = envelope(fore,.0165)
    mid = sole.mean(0)
    along = (sole-ankle[:2])@length_axis
    lift = .0037*np.clip((along-.125)/.067,0.,1.)**2
    lift += .0069*np.exp(-((along-.056)/.030)**2)
    floor = -.021 if dress.key in ('malik','mara') else -.018
    outer = [loop(mid+(sole-mid)*k,floor+lift+h)
             for k,h in [(.001,.003),(.63,0.),(.97,0.),(1.,.002),(1.,.007),(.999,.008)]]
    outer.extend([loop(welt,lift*.6-.007),loop(welt,lift*.5+.002),loop(sole,.005+lift*.4),
                  loop(leather,.006+lift*.4),loop(mid+(leather-mid)*.001,.006)])
    dress.sheet('Deck soles','Rubber',np.stack(outer,axis=1),True,False)
    dress.cord('Storm welt','Welt',outer[-3],.0019,True)
    shaft = [loop(leather,-.001+lift*.4),loop(leather,.016),loop(leather,.032)]
    for z in np.arange(.037,.203,.006):
        subset = toes[(foot[:,2]>z-.023)&(foot[:,2]<z+.022)]
        clearance = .012+.006*np.clip((z-.12)/.06,0.,1.)
        shaft.append(loop(envelope(subset,clearance),z))
    shell = gaussian_filter1d(np.stack(shaft,1),1.42,axis=1,mode='nearest')
    shell[:,0] = shaft[0]
    dress.sheet('Deck boots','Leather',shell,True,False)
    for i in (-2,-4,-9):
        trim = shell[:,i].copy()
        trim[:,:2] += direction@basis*.0017
        dress.cord('Boot bindings','Harness',trim,.0037,True)
    # A stitched toe cap and a ridged rubber bumper.
    j = np.flatnonzero(np.cos(phi)>.25)
    j = np.roll(j,len(j)//2)
    trim = shell[j,6].copy()
    trim[:,2] += .002
    dress.cord('Toe cap','Welt',trim,.00145,False)
    for i in (2,4):
        strip = shell[j,i].copy()
        strip[:,:2] += direction[j]@basis*.002
        dress.cord('Toe cap','Rubber',strip,.00275,False)


def tuck(points):
    """The lower edge disappears under the leather gaiter with a small break above the boot."""
    hem = points[:,2].min()
    u = np.clip((points[:,2]-hem)/.26,0.,1.)
    points[:,2] += (.138-hem)*(1.-u)**2
