"""The shallow pretarsal compartment rolls down from each lash root."""
import numpy as np

from portrait_uv import frame_axes, smooth


def pad_profile(position, eyes):
    """Local height in mm. Follow the canthi instead of a screen-space arc."""
    face=position[:24049]
    out=np.zeros((len(face),3))
    for centre in eyes:
        sign=np.sign(centre[0])
        x,d,y=((face-centre)*[sign,-1.,1.]).T
        # Inner canthus is slightly lower. Taper at the outer tendon.
        t=(x+.5)/13.6
        root=-3.72+1.16*t+1.68*t*t
        h=root-y
        gain=smooth(1.58,.78,abs(t))*smooth(3.,10.2,d)
        gain*=smooth(.15,1.36,h)*smooth(15.,9.,h)
        gain*=smooth(-1.22,-.62,t)
        rim=np.exp(-.5*((h-2.83-.18*t)/1.87)**2)
        fold=np.exp(-.5*((h-6.37-.37*t)/1.17)**2)
        trough=np.exp(-.5*((h-7.12)/3.53)**2)
        out+=gain[:,None]*np.c_[rim,fold,trough]
    return out


VOLUME={'sophia':(.733,.271),'mara':(.474,.24),'malik':(.451,.235),'captain':(.438,.20)}


def malar_band(key, points, mesh):
    # Maintain the measured thickness of the lid margin. Posterior skin
    # on the inside of the pocket does not participate in the bulge.
    eyes=frame_axes({'head_v':points, 'head_mat':mesh['head_mat'], 'head_tri':mesh['head_tri']})
    rim,fold,trough=pad_profile(points*1000.,eyes).T
    height,depth=VOLUME[key]
    points[:24049,1]-=.001*(height*rim-depth*fold+.24*trough)
    points[:24049,2]+=.000136*height*rim
