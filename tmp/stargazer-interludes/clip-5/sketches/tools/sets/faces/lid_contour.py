"""Anatomical registration of the canthi and the lower palpebral margin.

A taper measured along the surface of each lid seats the delicate rim on
the sphere. This changes the resting aperture and disappears in a full
blink. All lengths are in millimetres.
"""
import numpy as np
from scipy.spatial import cKDTree
from lid_motion import arc_offset
from portrait_uv import smooth


# Rise at the lateral tendon, outer arc, nasal arc, lid dome and corner.
FORM={
    'sophia':(.239,.261,.269,.284,.167),
    'mara':(.284,.265,.264,.191,.108),
    'malik':(.051,.057,.087,.133,.034),
    'captain':(.132,.145,.141,.194,.071)
}



# Coefficients in millimetres for the curvature of the two lid arcs.
# Seven lateral controls, seven lower, five upper. Both share canthi.
CURVES = {"sophia":[[-1.36055,-1.4,-1.20589,-0.85515,-0.66087,-0.80205,-1.21256,0.84914,0.77102,0.83438,0.87792,0.75401,0.64993,0.79503,0.56269,-0.24941,-0.89162,-0.29896,0.39917],[-0.3034,-0.97213,-1.24646,-1.282,-1.31821,-1.39999,-1.4,0.94853,0.91298,1.09121,1.26492,1.21216,1.13055,1.12431,0.60836,-0.10348,-0.63962,-0.30015,0.36374]],"mara":[[-0.29466,-0.3413,-0.39401,-0.35415,-0.11231,0.48119,1.33716,0.53941,0.41103,0.19899,0.04317,-0.08684,-0.15756,-0.13247,-0.64852,-1.21108,-1.41838,-1.36438,-0.90805],[0.17863,0.11159,-0.02075,-0.25489,-0.55217,-0.87316,-1.15052,0.93501,0.50789,0.27238,0.2957,0.33732,0.36911,0.39919,-0.02528,-0.64867,-0.93663,-0.93553,-0.49856]],"malik":[[0.01102,-0.11762,-0.19806,-0.1458,0.06363,0.42216,0.86385,1.13612,1.27536,1.35535,1.43674,1.38965,1.03087,0.51008,0.68668,0.22174,-0.16236,-0.25157,0.03257],[1.08036,0.52767,-0.0546,-0.59334,-0.98717,-1.09546,-0.89724,1.18666,1.4749,1.46914,1.36798,1.16963,0.78837,0.33084,0.14342,-0.26873,-0.3624,-0.27668,-0.02305]],"captain":[[-0.14212,-0.55096,-0.70767,-0.5948,-0.30316,0.1694,0.77054,0.77269,0.91415,1.05481,1.12276,0.96006,0.63855,0.38094,0.30996,0.01188,-0.10207,-0.00337,0.20458],[0.3827,0.0297,-0.34775,-0.75152,-1.10713,-1.1874,-0.84567,0.77702,0.99917,1.1321,1.11026,0.88276,0.6392,0.60262,0.23352,-0.12941,-0.26354,-0.10555,0.25495]]}


def balance(t,coefficients):
    sites=np.linspace(0.,1.,7)
    basis=np.exp(-.5*((np.clip(t,0.,1.)[:,None]-sites)/.133)**2)
    return basis@coefficients/basis.sum(1)


def curve_lids(key,points,centres,rings,controls):
    rest=(points+controls['restLids'])[:24049]*1000.
    tendon,tail,ridge,crest,gain=FORM[key]
    strength=np.zeros_like(rest)
    for center,border in zip(centres,rings[:2]):
        x,d,h=((rest-center)*[np.sign(center[0]),-1.,1.]).T
        a,b=min(x[border]),max(x[border])
        t=(x-a)/(b-a)
        medial=np.exp(-.5*((t-.19)/.132)**2)
        lateral=np.exp(-.5*((t-.849)/.165)**2)
        bow=np.exp(-.5*((t-.57)/.227)**2)
        upper=np.r_[border[0],border[:29:-1]]
        lower=border[:31]
        high=cKDTree(rest[upper]).query(rest)[0]
        low=cKDTree(rest[lower]).query(rest)[0]
        lid=smooth(-.68,.68,(low-high)/np.maximum(.23,low+high))
        weight=np.exp(-.5*(np.minimum(high,low)/3.02)**2)
        weight*=smooth(1.2,6.2,d)*smooth(-.23,.05,t)*smooth(1.26,.94,t)
        # Tarsal bow and fold. Little lift directly beneath the pupil.
        end=tendon*np.exp(-.5*((t-1.)/.154)**2)
        rise=(end+(1.-lid)*(tail*lateral+ridge*medial-.154*bow)
              +lid*(crest*bow-.18*ridge*medial))*weight
        shift=(gain*medial+.121*end-.26*gain*lateral)*weight
        if key=='sophia':
            # A lowered outer margin with a narrow temporal crescent.
            rise+=(-.133*weight+.195*weight*medial-.39*lid*lateral*weight)
            shift+=(.539*medial-.619*lateral)*weight
        if key in CURVES:
            data=CURVES[key][int(center[0]>0.)]
            lateral_curve=balance(t,data[:7])
            lower_curve=balance(t,data[7:14])
            upper_curve=balance(t,[data[7],*data[14:],data[13]])
            nasal=np.exp(-.5*((t-.225)/.126)**2)
            # A narrow arch of exposed lacrimal tissue at the inner canthus
            # and a curved lower rim tangent to the globe, shared by both shots.
            arc=np.exp(-.5*((t-.52)/.198)**2)
            if key=='sophia':
                far=float(center[0]>0.)
                lower_lift=np.exp(-.5*((t-.46)/.174)**2)
                bottom=(.964*lower_curve+.141*lower_lift+.298*nasal
                        -.149*lateral+.209*far*lateral+.185*far*lower_lift)
                top=(.323*upper_curve+.088*arc+1.181*nasal+.349*lateral
                     +.414*far*lateral-.112*far*nasal-.083*far*bow)
                inner=-.514*nasal-.238*lateral+.479*(1.-far)*lateral
                width=.732
            elif key=='mara':
                bottom=.737*lower_curve+.089*bow-.1*lateral
                top=.764*upper_curve-.242*arc+.115*nasal
                inner=-.39*nasal
                width=.85
            else:
                bottom=.71*lower_curve+.071*bow
                top=.693*upper_curve-.115*bow
                inner=-.26*nasal
                width=.66
            rise+=weight*((1.-lid)*bottom+lid*top)
            shift+=weight*(width*lateral_curve*np.clip((d+2.)/6.,.38,1.)+inner)
        # Rotation about the centre of the eye conserves the existing
        # clearance on the curved part. Stop short of the canthal tendon.
        delta=d*d-2.*h*rise-rise*rise-2.*x*shift-shift*shift
        step=(np.sqrt(np.maximum(0.,delta))-d)*smooth(2.,8.,d)
        strength+=np.c_[shift*np.sign(center[0]),-np.clip(step,-.662,.561),rise]
    from palpebral_margin import settle
    delta=strength*.001
    opened=(points+controls['restLids'])[:len(rest)]
    delta+=settle(key,opened+delta,centres,rings)
    controls['restLids'][:len(rest)]+=delta
    controls['blink'][:len(rest)]-=delta
    from jaw_support import mentalis
    controls['chinRaise']=mentalis(points)
    controls['lidArc']=arc_offset(points+controls['restLids'],controls['blink'],centres*.001)
