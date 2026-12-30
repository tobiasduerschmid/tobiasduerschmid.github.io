"""Observed lid margin in the calibrated front and oblique lenses.

The canthi anchor a shared displacement field. The two free rims project
onto the socket in millimetres, re-evaluating depth from the globe radius.
"""
import numpy as np
from scipy.spatial import cKDTree
from portrait_uv import smooth

# Seven samples for horizontal travel. Seven on the lower margin and five
# on the upper one share their end points at the two tendons.
ALIGNMENT = {"sophia":[[0.62543,0.64076,0.55279,0.40779,0.3947,0.54719,0.73411,-0.92202,-0.94445,-1.21172,-1.01443,-0.73328,-0.31748,-0.5123,-1.35736,-1.29513,-0.9118,-0.69011,-0.57329],[-0.09459,0.16074,0.29439,0.32308,0.40886,0.54127,0.609,-0.90982,-1.23844,-1.50352,-1.68378,-1.5769,-1.08067,-1.24115,-1.35801,-1.34089,-0.99214,-0.77493,-0.84853]],"mara":[[-0.08852,-0.26064,-0.31546,-0.22732,-0.08122,0.07283,0.24041,-0.18894,0.00689,-0.42583,-0.61335,-0.57166,-0.33964,-0.65854,-0.40569,-0.21922,-0.07444,-0.23896,-0.50544],[0.54261,0.34131,0.15535,0.02021,-0.06345,-0.14208,-0.23337,-0.28753,-0.27428,-0.50625,-0.76946,-0.67512,-0.34223,-0.67421,-0.15256,0.03034,0.07417,-0.16128,-0.47423]],"malik":[[0.16683,0.02441,-0.08042,-0.10813,-0.09947,-0.08654,-0.05248,-0.75644,-0.74596,-0.95528,-0.92421,-0.73496,-0.48615,-0.59941,-0.43182,-0.09315,0.02004,-0.16675,-0.43694],[0.23891,0.08026,-0.01675,-0.05474,-0.13557,-0.33334,-0.60234,-0.5505,-0.8469,-1.00934,-0.99327,-0.74037,-0.39418,-0.40513,-0.01167,0.29621,0.32374,0.14428,-0.12713]],"captain":[[0.19875,-0.02768,-0.16327,-0.21822,-0.23336,-0.18141,-0.04708,-0.66787,-0.77151,-0.94118,-0.88864,-0.77365,-0.64811,-0.79167,-0.54417,-0.39112,-0.30665,-0.38669,-0.58435],[0.06006,-0.06129,-0.10417,-0.10679,-0.15081,-0.23998,-0.3355,-0.43502,-0.75641,-0.91115,-0.92391,-0.79862,-0.58998,-0.57752,-0.18857,-0.10869,-0.1497,-0.23005,-0.35775]]}

def settle(key,points,centres,rings):
    skin=points[:24049]*1000.
    change=np.zeros_like(skin)
    samples=np.linspace(0.,1.,7)
    for side,(centre,ids) in enumerate(zip(centres,rings[:2])):
        sign=2*side-1
        x,d,h=((skin-centre)*[sign,-1.,1.]).T
        t=(x-x[ids].min())/np.ptp(x[ids])
        basis=np.exp(-.5*((np.clip(t,0.,1.)[:,None]-samples)/.141)**2)
        basis/=basis.sum(axis=1,keepdims=True)
        a=cKDTree(skin[np.r_[ids[0],ids[:29:-1]]]).query(skin)[0]
        b=cKDTree(skin[ids[:31]]).query(skin)[0]
        mix=smooth(-.77,.77,(b-a)/np.maximum(.41,a+b))
        fall=np.minimum(a,b)
        mask=np.exp(-.5*(fall/3.19)**2)*smooth(.12,4.21,d)
        mask*=smooth(-.19,.011,t)*smooth(1.193,.982,t)
        mask[ids]=1.
        c=np.asarray(ALIGNMENT[key][side])
        bottom=basis@c[7:14]
        top=basis@np.r_[c[7],c[14:],c[13]]
        u=.943*mask*(basis@c[:7])
        v=mask*((1.-mix)*bottom*.953+mix*top*.891)
        r=d*d-2.*x*u-u*u-2.*h*v-v*v
        depth=(np.sqrt(np.maximum(.01,r))-d)*smooth(1.6,8.3,d)
        change+=np.c_[u*sign,-np.clip(depth,-.653,.715),v]
    return change*.001
