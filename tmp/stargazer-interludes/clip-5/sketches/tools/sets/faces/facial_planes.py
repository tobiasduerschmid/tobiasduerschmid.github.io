"""Fit persistent soft-tissue volumes in the character's bind pose.

Shape and expression remain separate. Use the LOD0 facial solver for the
subject's resting tension. Apply secondary shape corrections in head
millimetres and let the original contacts close the inner lip margins.
"""
from functools import lru_cache

import numpy as np

from portrait_uv import smooth


# Left and right controls act on the sitter's own skin, with no dependence
# on the camera. A small asymmetric lift keeps the repose out of a frown.
REST = {
    'sophia': dict(mouthCornerUp=(.102,.132), mouthCornerNarrow=.243,
                   mouthCornerRounderU=.124, eyeCheekRaise=(.064,.074),
                   noseNostrilDepress=.281, noseNostrilDilate=.106),
    'mara': dict(mouthCornerUp=(.098,.070), mouthCornerNarrow=.147,
                 mouthCornerRounderU=.118, eyeCheekRaise=.041,
                 noseNostrilDepress=.266, noseNostrilDilate=.077),
    'malik': dict(mouthCornerUp=(.038,.065), mouthCornerNarrow=.091,
                  mouthCornerRounderU=.061, eyeCheekRaise=.039,
                  noseNostrilDepress=.172, noseNostrilDilate=.064),
    'captain': dict(mouthCornerUp=(.017,.013), mouthCornerNarrow=.064,
                    eyeCheekRaise=.026, noseNostrilDepress=.175,
                    noseNostrilDilate=.079)
}


@lru_cache(maxsize=1)
def face_rig():
    from rig_driver import FaceRig
    return FaceRig()


def activation(key, archive):
    from rig_motion import Retarget
    rig=face_rig()
    engine=Retarget(rig,archive)
    channels={}
    for stem, values in REST[key].items():
        pair = values if isinstance(values, tuple) else (values,values)
        for side,amount in zip('LR',pair):
            channels[stem+side]=[0.,amount]
    controls,_=rig.evaluate(channels,2)
    rest,pose=engine.motion(engine.affine(controls))
    return (pose-rest)[:24049]*1000.


# Projection of tip, eversion of the upper lip, support under the lower
# lip and the length of the soft chin pad, in millimetres.
PLANES = {
    'sophia': (-.91, -1.94, 2.45, 1.61),
    'mara': (-.77, -1.72, 2.26, .93),
    'malik': (-.64, -1.62, 2.31, .97),
    'captain': (-.47, -.82, 1.33, .46)
}


def gaussian(x, width):
    return np.exp(-.5*(x/width)**2)


def support(key, points, archive):
    """Modify skin only, before binding the eyes and resolving the oral seal."""
    tip,lip,shelf,length=PLANES[key]
    skin=points[:24049]*1000.
    x,front,y=((skin-skin[2883])*[1.,-1.,1.]).T.copy()
    chin=-y[16958]
    at_tip=y[17088]
    width=abs(x[11424])
    # The topological rows inside the mouth must not be advanced through
    # the teeth. Avoid both canines as well as the back of the septum.
    depth=front+.013*x*x
    outside=smooth(-.87,3.34,depth)
    jaw=smooth(-36.,-9.,front)
    column=gaussian(x,13.8)*smooth(35.,22.,abs(x))
    upper=outside*gaussian(y-7.42,5.23)*column
    lower=outside*gaussian(y+7.,4.52)*column
    # The fullness under the lip is continuous with the chin pad.
    # Its deepest point is measured from each actor's lip-to-chin span.
    crease=gaussian(y+.662*chin,.170*chin)*gaussian(x,13.1)
    fold=gaussian(y+.933*chin,.238*chin)*gaussian(x,14.6)
    lip_depth=lip*upper+.132*lower
    pad=jaw*(shelf*crease+.447*fold)
    shift=jaw*(.836*fold+.311*crease+.217*lower)*length
    field=activation(key,archive)
    # Support the cheek without pulling the lid away from the wet rim.
    limit=y[17088]+12.
    field *= (smooth(limit+21.,limit,y)*smooth(-35.,-12.,front))[:,None]
    skin+=field
    skin[:,1]-=lip_depth+pad
    skin[:,2]-=shift
    # Lateral roll around the aperture. Preserve the posterior wall and
    # lower the sill slightly instead of compressing the alar cliff.
    u=abs(x)/width
    h=y-at_tip
    d=front-front[17088]
    surround=smooth(.01,.36,u)*smooth(1.42,1.01,u)
    rim=surround*gaussian(h+4.7,3.62)*smooth(-21.,-10.,d)
    columella=gaussian(x,5.15)*gaussian(h+6.,3.97)*smooth(-14.,-6.,d)
    bridge=gaussian(x,6.57)*gaussian(h+1.,7.77)*smooth(-15.,-5.,d)
    root=smooth(-.25,.18,u)*smooth(1.21,.8,u)
    root*=gaussian(h+7.2,3.1)*gaussian(d+14.2,4.9)
    skin[:,1]-=tip*bridge+.37*columella+.52*rim
    skin[:,2]-=.228*bridge+.16*columella+.55*root
    skin[:,2]+=.29*rim
    # Gentle outward curvature of the alar wall, no change to the septum.
    skin[:,0]+=.24*np.tanh(x*.42)*rim
    points[:len(skin)]=skin*.001
